import { z } from "zod";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { parseEnv } from "node:util";

function mailer(demo: boolean) {
  if (demo) return;
  if (process.env.OLU_SES_FILE && !existsSync(process.env.OLU_SES_FILE)) return;
  const env = process.env.OLU_SES_FILE
    ? parseEnv(readFileSync(process.env.OLU_SES_FILE, "utf8"))
    : process.env;
  const {
    AWS_SES_ACCESS_KEY: accessKeyId,
    AWS_SES_SECRET_KEY: secretAccessKey,
    AWS_SES_REGION: region,
    EMAIL_FROM,
  } = env;
  if (!accessKeyId || !secretAccessKey || !region || !EMAIL_FROM) return;
  const client = new SESv2Client({
    region,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
  });
  const address = EMAIL_FROM.match(/<([^>]+)>/)?.[1] ?? EMAIL_FROM;
  return async (email: string, password: string, reset: boolean) => {
    const subject = reset ? "Your new ÓLÚ password" : "You're invited to ÓLÚ";
    const message = [
      reset
        ? "An administrator reset your ÓLÚ password. Your previous password no longer works."
        : "Your performer account is ready.",
      "Open the ÓLÚ app and sign in with these details.",
      "Email: " + email + "\nPassword: " + password,
      "Keep your password private. If you weren’t expecting this email, contact your ÓLÚ administrator.",
    ].join("\n\n");
    const { MessageId } = await client.send(
      new SendEmailCommand({
        FromEmailAddress: "OLU <" + address + ">",
        Destination: { ToAddresses: [email] },
        Content: {
          Simple: {
            Subject: { Data: subject, Charset: "UTF-8" },
            Body: { Text: { Data: message, Charset: "UTF-8" } },
          },
        },
      }),
      { abortSignal: AbortSignal.timeout(15000) },
    );
    console.info("SES accepted", reset ? "password reset" : "invitation", MessageId);
  };
}

type Performer = { id: string; email: string; name: string };

export class Users {
  private readonly send;
  private readonly pending = new Set<string>();
  constructor(
    private readonly db: DatabaseSync,
    private readonly hash: (password: string) => Promise<string>,
    private readonly reserved: ReadonlySet<string>,
    private readonly withdrawn: ReadonlySet<string>,
    demo: boolean,
  ) {
    this.send = mailer(demo);
    db.exec(`CREATE TABLE IF NOT EXISTS invited_performers(
      userId TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE
    )`);
  }

  list(id?: string) {
    const rows = this.db
      .prepare(
        `SELECT u.id,u.email,u.name FROM user u
      JOIN (SELECT userId,email FROM invited_performers UNION SELECT userId,email FROM pilot_performers) p
      ON p.userId=u.id AND p.email=u.email
      WHERE (? IS NULL OR u.id=?) ORDER BY u.name COLLATE NOCASE,u.email`,
      )
      .all(id ?? null, id ?? null) as Performer[];
    return rows.filter((row) => !this.withdrawn.has(row.id));
  }

  invite(body: Record<string, unknown>) {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (
      !name ||
      name.length > 100 ||
      email.length > 254 ||
      !z.email().safeParse(email).success ||
      email.endsWith("@olu.test")
    )
      throw new BadRequestException("Enter a name and a valid email address.");
    if (
      this.reserved.has(email) ||
      this.db
        .prepare("SELECT 1 FROM user WHERE email=? COLLATE NOCASE")
        .get(email)
    )
      throw new ConflictException("This email is already in use or reserved.");
    return this.issue(
      { id: randomBytes(16).toString("hex"), name, email },
      false,
    );
  }

  reset(id: string) {
    const user = this.list(id)[0];
    if (!user) throw new NotFoundException("Active performer not found.");
    return this.issue(user, true);
  }

  private async issue(user: Performer, reset: boolean) {
    const { id, email, name } = user;
    if (!this.send)
      throw new ServiceUnavailableException(
        "Email delivery is disabled. Check the API mail settings.",
      );
    if (this.pending.has(email))
      throw new ConflictException(
        "An email is already being sent to this address.",
      );
    this.pending.add(email);
    try {
      const password = randomBytes(18).toString("base64url");
      const hash = await this.hash(password);
      // Leave the existing login intact if SES rejects the request.
      try {
        await this.send(email, password, reset);
      } catch {
        throw new ServiceUnavailableException(
          "Email delivery could not be confirmed. No account changes were made.",
        );
      }
      const now = new Date().toISOString();
      this.db.exec("BEGIN IMMEDIATE");
      try {
        if (reset) {
          const result = this.db
            .prepare(
              "UPDATE account SET password=?,updatedAt=? WHERE userId=? AND providerId='credential'",
            )
            .run(hash, now, id);
          if (result.changes !== 1)
            throw new ConflictException("Credential unavailable.");
          this.db.prepare("DELETE FROM session WHERE userId=?").run(id);
        } else {
          // Create the verified identity and credential together without opening public signup or starting a session.
          this.db
            .prepare(
              "INSERT INTO user(id,email,name,emailVerified,createdAt,updatedAt) VALUES(?,?,?,1,?,?)",
            )
            .run(id, email, name, now, now);
          this.db
            .prepare(
              "INSERT INTO account(id,accountId,userId,providerId,password,createdAt,updatedAt) VALUES(?,?,?,'credential',?,?,?)",
            )
            .run(randomBytes(16).toString("hex"), id, id, hash, now, now);
          this.db
            .prepare("INSERT INTO invited_performers(userId,email) VALUES(?,?)")
            .run(id, email);
        }
        this.db.exec("COMMIT");
      } catch (error) {
        this.db.exec("ROLLBACK");
        throw error;
      }
      return user;
    } finally {
      this.pending.delete(email);
    }
  }
}
