import { strict as assert } from "node:assert";
import { fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

test(
  "private pilot login, identity continuity, role separation and withdrawal",
  { timeout: 30000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "olu-performers-"));
    const file = join(dir, "performers.json");
    const password = () => randomBytes(24).toString("hex");
    const secret = password();
    const a = { email: "ada@example.net", name: "Ada", password: password() };
    const b = { email: "obi@example.net", name: "Obi", password: password() };
    const admin = { email: "admin@example.net", password: password() };
    const adminFile = join(dir, "admin-password");
    writeFileSync(adminFile, admin.password, { mode: 0o600 });
    let server, url;
    async function stop() {
      if (server && server.exitCode === null && !server.signalCode) {
        const done = once(server, "exit");
        server.kill();
        await done;
      }
    }
    t.after(async () => {
      await stop();
      rmSync(dir, { recursive: true, force: true });
    });
    async function launch(performers) {
      await stop();
      writeFileSync(file, JSON.stringify(performers), { mode: 0o600 });
      server = fork("dist/main.js", {
        env: {
          PATH: process.env.PATH,
          OLU_ADMIN_EMAIL: admin.email,
          OLU_ADMIN_PASSWORD_FILE: adminFile,
          NODE_ENV: "test",
          DATA_DIR: dir,
          PORT: "0",
          BETTER_AUTH_SECRET: secret,
          BETTER_AUTH_URL: "http://localhost:4100",
          OLU_PERFORMERS_FILE: file,
        },
        stdio: ["ignore", "ignore", "inherit", "ipc"],
      });
      [{ url }] = await once(server, "message", {
        signal: AbortSignal.timeout(8000),
      });
    }
    const post = (path, body, token) =>
      fetch(url + "/api/" + path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "expo-origin": "olu://",
          ...(token && { authorization: "Bearer " + token }),
        },
        body: JSON.stringify(body),
      });
    const get = (path, token) =>
      fetch(url + "/api/v1/" + path, {
        headers: { authorization: "Bearer " + token },
      });
    async function login(actor) {
      const result = await post("auth/sign-in/email", actor);
      assert.equal(result.status, 200);
      return result.json();
    }
    await launch([a, b]);
    assert.equal(
      (await post("auth/sign-up/email", { ...a, email: "nobody@example.net" }))
        .status,
      404,
    );
    const studio = await login(admin);
    assert.equal(
      (await (await get("scripts", studio.token)).json()).role,
      "admin",
    );
    assert.equal((await get("reviews", studio.token)).status, 200);
    const ada = await login(a),
      obi = await login(b);
    assert.notEqual(ada.user.id, obi.user.id);
    for (const endpoint of ["scripts", "reviews", "auditions/packs"])
      assert.equal((await get(endpoint, ada.token)).status, 403);
    assert.equal(
      (
        await post(
          "v1/auditions/profile",
          { adult: true, accepted: true, language: "ig", termsVersion: "1" },
          ada.token,
        )
      ).status,
      201,
    );
    assert.equal(
      (
        await post(
          "v1/auditions/push/register",
          { environment: "production", token: "01".repeat(32), locale: "ig" },
          ada.token,
        )
      ).status,
      200,
    );
    await launch([b]);
    assert.equal((await login(admin)).user.id, studio.user.id);
    assert.equal((await get("me", ada.token)).status, 401);
    assert.equal((await post("auth/sign-in/email", a)).status, 403);
    assert.equal((await get("me", obi.token)).status, 200);
    assert.equal((await login(b)).user.id, obi.user.id);
    const db = new DatabaseSync(join(dir, "auditions", "auditions.sqlite"), {
      readOnly: true,
    });
    assert.equal(
      db.prepare("SELECT count(*) AS n FROM push_devices").get().n,
      0,
    );
    db.close();
  },
);

test("provisioning rejects reserved and duplicate identities without logging credentials", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "olu-pilot-invalid-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "performers.json");
  const person = {
    name: "Ada",
    email: "ada@example.net",
    password: randomBytes(24).toString("hex"),
  };
  for (const records of [
    [
      person,
      {
        ...person,
        email: "ADA@example.net",
        password: randomBytes(24).toString("hex"),
      },
    ],
    [{ ...person, email: "reviewer@example.net" }],
    [{ ...person, email: "editor@example.net" }],
    [{ ...person, email: "admin@example.net" }],
  ]) {
    writeFileSync(file, JSON.stringify(records), { mode: 0o600 });
    const child = fork("dist/main.js", {
      env: {
        PATH: process.env.PATH,
        DATA_DIR: dir,
        PORT: "0",
        BETTER_AUTH_URL: "http://localhost:4100",
        BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
        OLU_PERFORMERS_FILE: file,
        OLU_REVIEWER_EMAIL: "reviewer@example.net",
        OLU_ADMIN_EMAIL: "admin@example.net",
        OLU_EDITOR_EMAIL: "editor@example.net",
      },
      stdio: ["ignore", "ignore", "pipe", "ipc"],
      timeout: 5000,
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => (stderr += chunk));
    const [code] = await once(child, "exit");
    assert.equal(code, 1);
    assert.match(stderr, /Invalid or duplicate performer/);
    assert.ok(!stderr.includes(person.password));
  }
});
