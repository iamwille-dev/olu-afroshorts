import { Users } from "./users";
import { expo } from "@better-auth/expo";
import { APIError } from "better-auth/api";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { bearer } from "better-auth/plugins";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const port = Number(process.env.PORT ?? 4100);
export const demo = process.env.OLU_DEMO === "1";
const dataDir = process.env.DATA_DIR ?? ".data";

export const trustedOrigins = (process.env.TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
let revoked = new Set<string>();
export function withdrawnPerformers(): ReadonlySet<string> {
  return revoked;
}

let adminId: string | undefined;
export function isAdmin(id: string) {
  return !!adminId && id === adminId;
}
let editorId: string | undefined;
export function isEditor(id: string) {
  return !!editorId && id === editorId;
}
let reviewerId: string | undefined;
export function isReviewer(id: string) {
  return !!reviewerId && id === reviewerId;
}

function getSecret() {
  if (process.env.OLU_SECRET_FILE)
    return readFileSync(process.env.OLU_SECRET_FILE, "utf8").trim();
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET;
  if (!demo) throw new Error("Set BETTER_AUTH_SECRET");
  const path = join(dataDir, "local-secret");
  if (!existsSync(path))
    writeFileSync(path, randomBytes(48).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  return readFileSync(path, "utf8");
}

type Performer = { email: string; password: string; name: string };

function readPerformers(reserved: Set<string>): Performer[] {
  const file = process.env.OLU_PERFORMERS_FILE;
  if (!file || demo) return [];
  const raw = readFileSync(file, "utf8");
  let records: unknown;
  try {
    records = JSON.parse(raw);
  } catch {
    // A JSON parse error can include snippets of the credential file.
    throw Error("Invalid performer file JSON");
  }
  if (!Array.isArray(records)) throw Error("Expected a performer array");
  const emails = new Set<string>();
  const passwords = new Set<string>();
  return records.map((entry, index) => {
    const email =
      typeof entry?.email === "string" ? entry.email.trim().toLowerCase() : "";
    const name = typeof entry?.name === "string" ? entry.name.trim() : "";
    const password = entry?.password;
    if (
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
      email.endsWith("@olu.test") ||
      reserved.has(email) ||
      emails.has(email) ||
      !name ||
      name.length > 100 ||
      typeof password !== "string" ||
      password.trim() !== password ||
      password.length < 20 ||
      password.length > 128 ||
      passwords.has(password)
    )
      throw Error("Invalid or duplicate performer at index " + index);
    emails.add(email);
    passwords.add(password);
    return { email, name, password };
  });
}

export async function initAuth() {
  if (demo && process.env.NODE_ENV === "production")
    throw new Error("Demo credentials are forbidden in production");
  if (!demo && !process.env.BETTER_AUTH_URL)
    throw new Error("Set BETTER_AUTH_URL");
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(
    join(dataDir, demo ? "demo-auth.sqlite" : "auth.sqlite"),
  );
  database.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
  const {
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    APPLE_CLIENT_ID,
    APPLE_CLIENT_SECRET,
    APPLE_APP_BUNDLE_IDENTIFIER,
  } = process.env;
  const invitees = new Set(
    process.env.OLU_INVITE_EMAILS?.toLowerCase()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  // Optional single-owner pilot. Provision only from a server-mounted secret.
  const owner = process.env.OLU_OWNER_EMAIL?.trim().toLowerCase();
  if (owner && !demo) invitees.add(owner);
  const actors = ["actor@olu.test", "actor2@olu.test"];
  if (demo) actors.forEach((email) => invitees.add(email));
  const reviewer = demo
    ? "reviewer@olu.test"
    : process.env.OLU_REVIEWER_EMAIL?.trim().toLowerCase();
  if (reviewer) {
    if (reviewer === owner || (!demo && reviewer.endsWith("@olu.test")))
      throw Error("A separate reviewer identity is required");
    invitees.add(reviewer);
  }
  const editor = demo
    ? "editor@olu.test"
    : process.env.OLU_EDITOR_EMAIL?.trim().toLowerCase();
  if (editor) {
    if (
      editor === owner ||
      editor === reviewer ||
      (!demo && editor.endsWith("@olu.test"))
    )
      throw Error("A separate editor identity is required");
    invitees.add(editor);
  }
  const admin = demo
    ? "admin@olu.test"
    : process.env.OLU_ADMIN_EMAIL?.trim().toLowerCase();
  if (admin) {
    if (invitees.has(admin) || (!demo && admin.endsWith("@olu.test")))
      throw Error("A separate admin identity is required");
    invitees.add(admin);
  }
  const performers = readPerformers(invitees);
  const withdrawn = new Set<string>();
  const auth = betterAuth({
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            if (withdrawn.has(session.userId)) throw new APIError("FORBIDDEN");
          },
        },
      },
      user: {
        create: {
          before: async (user) =>
            invitees.has(user.email.toLowerCase()) ? { data: user } : false,
        },
      },
    },
    appName: "ÓLÚ",
    baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:" + port,
    basePath: "/api/auth",
    trustedOrigins: [
      "olu://",
      "https://appleid.apple.com",
      ...trustedOrigins,
      ...(demo ? ["exp://**", "http://10.0.2.2:" + port] : []),
    ],
    secret: getSecret(),
    database,
    advanced: { cookiePrefix: "olu" },
    account: { accountLinking: { enabled: false } },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 86400,
      cookieCache: { enabled: false },
    },
    socialProviders: {
      ...(GOOGLE_CLIENT_ID &&
        GOOGLE_CLIENT_SECRET && {
          google: {
            clientId: GOOGLE_CLIENT_ID,
            clientSecret: GOOGLE_CLIENT_SECRET,
          },
        }),
      ...(APPLE_CLIENT_ID &&
        APPLE_CLIENT_SECRET && {
          apple: {
            clientId: APPLE_CLIENT_ID,
            clientSecret: APPLE_CLIENT_SECRET,
            appBundleIdentifier: APPLE_APP_BUNDLE_IDENTIFIER,
          },
        }),
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: !demo,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    disabledPaths: ["/sign-up/email"],
    plugins: [bearer(), expo()],
  });
  await (await getMigrations(auth.options)).runMigrations();
  if (
    !demo &&
    owner &&
    !database.prepare("SELECT id FROM user WHERE email=?").get(owner)
  ) {
    const password = readFileSync(
      process.env.OLU_OWNER_PASSWORD_FILE!,
      "utf8",
    ).trim();
    if (password.length < 20 || owner.endsWith("@olu.test"))
      throw Error("Invalid pilot credentials");
    const result = await auth.api.signUpEmail({
      body: { email: owner, password, name: "ÓLÚ Pilot" },
    });
    database
      .prepare("UPDATE user SET emailVerified=1 WHERE id=?")
      .run(result.user.id);
  }
  if (demo) {
    for (const email of actors) {
      if (!database.prepare("SELECT id FROM user WHERE email=?").get(email)) {
        await auth.api.signUpEmail({
          body: {
            email,
            password: "OluDemo2026!",
            name: email === actors[0] ? "Chidinma" : "Ada",
          },
        });
      }
    }
  }
  // Grant by immutable identity, never by a user-controlled email alone.
  async function provision(
    role: "reviewer" | "editor" | "admin",
    email: string,
    passwordFile?: string,
  ) {
    const table = `studio_${role}s`;
    database.exec(
      `CREATE TABLE IF NOT EXISTS ${table} (email TEXT PRIMARY KEY, userId TEXT UNIQUE NOT NULL REFERENCES user(id))`,
    );
    const identity = database
      .prepare("SELECT id FROM user WHERE email=?")
      .get(email);
    if (identity) {
      const membership = database
        .prepare(`SELECT userId FROM ${table} WHERE email=?`)
        .get(email);
      if (membership?.userId !== identity.id)
        throw Error("Existing user cannot be promoted automatically");
      return String(identity.id);
    }
    const password = demo
      ? "OluDemo2026!"
      : readFileSync(passwordFile!, "utf8").trim();
    if (!demo && password.length < 20)
      throw Error(`Invalid ${role} credentials`);
    const { user } = await auth.api.signUpEmail({
      body: {
        email,
        password,
        name: `ÓLÚ ${role.charAt(0).toUpperCase()}${role.slice(1)}`,
      },
    });
    database.prepare("UPDATE user SET emailVerified=1 WHERE id=?").run(user.id);
    database.prepare(`INSERT INTO ${table} VALUES (?,?)`).run(email, user.id);
    return user.id;
  }
  adminId = admin
    ? await provision("admin", admin, process.env.OLU_ADMIN_PASSWORD_FILE)
    : undefined;
  reviewerId = reviewer
    ? await provision(
        "reviewer",
        reviewer,
        process.env.OLU_REVIEWER_PASSWORD_FILE,
      )
    : undefined;
  editorId = editor
    ? await provision("editor", editor, process.env.OLU_EDITOR_PASSWORD_FILE)
    : undefined;
  database.exec(`CREATE TABLE IF NOT EXISTS pilot_performers(
      userId TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE
    )`);
  if (!demo) {
    // Only provision new identities. Never attach a password to an existing
    // social, owner or Studio account, even after configuration changes.
    const managed = new Map<string, string>();
    for (const row of database
      .prepare("SELECT * FROM pilot_performers")
      .all()) {
      managed.set(String(row.email), String(row.userId));
      withdrawn.add(String(row.userId));
    }
    for (const performer of performers) {
      const { email } = performer;
      const existing = database
        .prepare("SELECT id FROM user WHERE email=?")
        .get(email);
      if (existing || managed.has(email)) {
        if (!existing || managed.get(email) !== existing.id)
          throw Error("Cannot provision a performer over another identity");
        withdrawn.delete(String(existing.id));
        continue;
      }
      invitees.add(email);
      const { user } = await auth.api.signUpEmail({ body: performer });
      invitees.delete(email);
      database
        .prepare("INSERT INTO pilot_performers(userId,email) VALUES (?,?)")
        .run(user.id, email);
      database
        .prepare("UPDATE user SET emailVerified=1 WHERE id=?")
        .run(user.id);
    }
    const revoke = database.prepare("DELETE FROM session WHERE userId=?");
    for (const id of withdrawn) revoke.run(id);
  }
  revoked = withdrawn;
  const users = new Users(
    database,
    (await auth.$context).password.hash,
    invitees,
    withdrawn,
    demo,
  );
  return { auth, users };
}
