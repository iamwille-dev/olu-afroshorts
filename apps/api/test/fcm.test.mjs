import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { JWT } from 'google-auth-library';
import { PushQueue } from '../dist/auditions/push.js';
import { fcm } from '../dist/auditions/fcm.js';

test('Android queue sends Expo tap data and feedback, retries outages and drops unregistered devices', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'olu-fcm-'));
  const db = new DatabaseSync(':memory:');
  const path = join(dir, 'credentials.json');
  const original = process.env.OLU_FCM_CREDENTIALS_FILE;
  process.env.OLU_FCM_CREDENTIALS_FILE = path;
  t.after(() => {
    if (original) process.env.OLU_FCM_CREDENTIALS_FILE = original;
    else delete process.env.OLU_FCM_CREDENTIALS_FILE;
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  writeFileSync(path, '{}');
  assert.equal(fcm(), undefined);
  writeFileSync(
    path,
    JSON.stringify({
      type: 'service_account',
      project_id: 'olu-push-test',
      client_email: 'test@olu-push-test.iam.gserviceaccount.com',
      private_key: generateKeyPairSync('rsa', {
        modulusLength: 2048,
      }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
    }),
  );
  const sent = [];
  let error;
  t.mock.method(JWT.prototype, 'request', async function (opts) {
    sent.push({ ...opts, scopes: this.scopes });
    if (error) throw error;
    return { data: { name: 'projects/olu-push-test/messages/test' } };
  });
  db.exec(`CREATE TABLE script_versions(id,action,snapshot);
    CREATE TABLE decisions(receiptId,status,reason);
    CREATE TABLE receipts(account,packId,lineId,response);
    CREATE TABLE claims(account,packId,manifest);
    INSERT INTO claims VALUES ('actor','call','{"title":"Call"}');
    INSERT INTO receipts VALUES ('actor','call','1','{"receiptId":"take","spokenLanguage":"en-NG"}');`);
  const queue = new PushQueue(db);
  t.after(() => queue.close());
  queue.start();
  const device = {
    token: 'cB8_-test:' + 'MiXeD'.repeat(26),
    environment: 'fcm',
    locale: 'en',
  };
  assert.throws(() =>
    queue.device('actor', { ...device, token: device.token + ' ' }, true),
  );
  assert.throws(() =>
    queue.device('actor', { ...device, environment: 'production' }, true),
  );
  assert.deepEqual(queue.device('actor', device, true), {
    registered: true,
    configured: true,
  });
  db.exec(`INSERT INTO script_versions VALUES('call','publish','{"title":"Call"}');
  INSERT INTO decisions VALUES('take','rejected','Smile');`);
  await queue.flush();
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0].scopes, [
    'https://www.googleapis.com/auth/firebase.messaging',
  ]);
  assert.equal(
    sent[0].url,
    'https://fcm.googleapis.com/v1/projects/olu-push-test/messages:send',
  );
  assert.deepEqual(JSON.parse(sent[0].data.message.data.body), {
    kind: 'published',
    packId: 'call',
  });
  const { notification, android, data, token } = sent[1].data.message;
  assert.equal(token, device.token);
  assert.equal(android.notification.channel_id, 'auditions');
  assert.equal(android.restricted_package_name, 'com.afroshorts.olu');
  assert.deepEqual(notification, {
    title: 'Take rejected',
    body: 'Call · Nigerian English · Line 1\nSmile',
  });
  assert.deepEqual(JSON.parse(data.body), {
    kind: 'rejected',
    receiptId: 'take',
    lineId: '1',
    packId: 'call',
  });
  error = { response: { status: 503 } };
  db.exec("INSERT INTO decisions VALUES('take','approved',NULL)");
  await queue.flush();
  assert.equal(db.prepare('SELECT attempts FROM push_jobs').get().attempts, 1);
  db.exec('UPDATE push_jobs SET due=0');
  error = {
    response: {
      status: 404,
      data: {
        error: {
          details: [
            {
              '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
              errorCode: 'UNREGISTERED',
            },
          ],
        },
      },
    },
  };
  await queue.flush();
  assert.equal(db.prepare('SELECT COUNT(*) n FROM push_devices').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM push_jobs').get().n, 0);
});
