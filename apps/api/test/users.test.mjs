import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { json } from "node:stream/consumers";
import { test } from "node:test";

test("admin invites and resets a performer through SES", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "olu-users-"));
  const password = "test-only-long-password-123";
  const adminEmail = "admin@example.org";
  writeFileSync(join(dir, "admin"), password);
  writeFileSync(
    join(dir, "ses.env"),
    `AWS_SES_REGION=ca-central-1
AWS_SES_ACCESS_KEY=test
AWS_SES_SECRET_KEY=test
EMAIL_FROM="Studio <studio@example.org>"
`,
  );
  const messages = [];
  let reject = false;
  const ses = createServer(async (req, res) => {
    const mail = await json(req);
    if (reject) {
      res.writeHead(400);
      res.end("{}");
      return;
    }
    messages.push(mail);
    res.end('{"MessageId":"test"}');
  });
  ses.listen(0, "127.0.0.1");
  await once(ses, "listening");
  const child = fork("dist/main.js", {
    env: {
      PATH: process.env.PATH,
      PORT: "0",
      DATA_DIR: dir,
      BETTER_AUTH_URL: "http://localhost:4100",
      BETTER_AUTH_SECRET: "test-only-secret-for-olu-user-management-2026",
      OLU_ADMIN_EMAIL: adminEmail,
      OLU_ADMIN_PASSWORD_FILE: join(dir, "admin"),
      AWS_ENDPOINT_URL: "http://127.0.0.1:" + ses.address().port,
      OLU_SES_FILE: join(dir, "ses.env"),
    },
    stdio: ["ignore", "ignore", "inherit", "ipc"],
  });
  t.after(async () => {
    ses.close();
    if (child.exitCode === null) {
      const exit = once(child, "exit");
      child.kill();
      await exit;
    }
    rmSync(dir, { recursive: true, force: true });
  });
  const [{ url }] = await once(child, "message", {
    signal: AbortSignal.timeout(10000),
  });
  const users = "/api/v1/users";
  async function request(path, status, token, body) {
    const response = await fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: {
        "expo-origin": "olu://",
        "content-type": "application/json",
        ...(token && { authorization: "Bearer " + token }),
      },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, status, path);
    return response.json();
  }
  const login = (email, password, status = 200) =>
    request("/api/auth/sign-in/email", status, null, { email, password });
  const { token: admin, user } = await login(adminEmail, password);
  const email = "performer@example.org";
  const invite = { name: "Ada", email: email.toUpperCase() };
  await request(users, 401);
  await request(users + "/" + user.id + "/reset-password", 404, admin, {});
  await request(users, 400, admin, { ...invite, email: "bad" });
  reject = true;
  await request(users, 503, admin, invite);
  assert.deepEqual(await request(users, 200, admin), []);
  reject = false;
  const created = await request(users, 201, admin, invite);
  assert.deepEqual(created, { id: created.id, name: "Ada", email });
  assert.deepEqual(await request(users, 200, admin), [created]);
  await request(users, 409, admin, { ...invite, email });
  assert.equal(messages.length, 1);
  function credential() {
    const mail = messages.at(-1);
    assert.deepEqual(mail.Destination.ToAddresses, [email]);
    return mail.Content.Simple.Body.Text.Data.match(/Password: ([\w-]{24})/)[1];
  }
  const first = credential();
  const { token } = await login(email, first);
  const reset = users + "/" + created.id + "/reset-password";
  await request(users, 403, token);
  await request(users, 403, token, invite);
  await request(reset, 403, token, {});
  reject = true;
  await request(reset, 503, admin, {});
  await request("/api/v1/me", 200, token);
  await login(email, first);
  reject = false;
  assert.deepEqual(await request(reset, 201, admin, {}), created);
  assert.equal(messages.length, 2);
  await request("/api/v1/me", 401, token);
  await login(email, first, 401);
  assert.equal((await login(email, credential())).user.id, created.id);
});
