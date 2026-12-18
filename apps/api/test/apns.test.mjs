import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http2 from 'node:http2';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { apns } from '../dist/auditions/apns.js';
import { PushQueue } from '../dist/auditions/push.js';

test('isolates APNs credentials and skips unavailable environments without losing jobs', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'olu-apns-'));
  const db = new DatabaseSync(':memory:');
  const prefix = 'OLU_APNS_';
  const original = Object.entries(process.env).filter(([k]) =>
    k.startsWith(prefix),
  );
  const reset = () => {
    for (const key of Object.keys(process.env))
      if (key.startsWith(prefix)) delete process.env[key];
  };
  t.after(() => {
    reset();
    Object.assign(process.env, Object.fromEntries(original));
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  reset();
  process.env.OLU_APNS_TEAM_ID = 'TESTTEAM01';
  function configure(name, kid) {
    const { privateKey, publicKey } = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });
    const file = join(dir, kid);
    writeFileSync(file, privateKey.export({ format: 'pem', type: 'pkcs8' }), {
      mode: 0o600,
    });
    process.env[name + 'KEY_ID'] = kid;
    process.env[name + 'KEY_FILE'] = file;
    return publicKey;
  }
  const sent = [];
  t.mock.method(http2, 'connect', (host) => {
    const client = new EventEmitter();
    client.setTimeout = client.destroy = () => {};
    client.request = (headers) => {
      sent.push({ host, headers });
      const stream = new EventEmitter();
      stream.setEncoding = () => {};
      stream.end = () => {
        stream.emit('response', { ':status': 200 });
        stream.emit('end');
        stream.emit('close');
      };
      return stream;
    };
    return client;
  });
  db.exec(
    'CREATE TABLE script_versions(id,action,snapshot); CREATE TABLE decisions(receiptId,status,reason)',
  );
  const sandbox = configure(prefix, 'TESTSAND01');
  configure(prefix + 'PRODUCTION_', 'TESTBAD001');
  writeFileSync(process.env.OLU_APNS_PRODUCTION_KEY_FILE, 'invalid');
  const queue = new PushQueue(db);
  queue.start();
  const device = { token: 'aa'.repeat(32), locale: 'ig' };
  assert.deepEqual(
    queue.device('a', { ...device, environment: 'production' }, true),
    { registered: true, configured: false },
  );
  assert.deepEqual(
    queue.device('a', { ...device, environment: 'sandbox' }, true),
    { registered: true, configured: true },
  );
  db.exec(
    `INSERT INTO script_versions VALUES('p','publish','{"title":"Synthetic"}')`,
  );
  await queue.flush();
  queue.close();
  assert.equal(sent.length, 1);
  assert.equal(db.prepare('SELECT attempts FROM push_jobs').get().attempts, 0);
  const prod = configure(prefix + 'PRODUCTION_', 'TESTPROD01');
  process.env.OLU_APNS_PRODUCTION_TEAM_ID = 'TESTTEAM02';
  process.env.OLU_APNS_PRODUCTION_TOPIC = 'com.example.olu.beta';
  const both = apns();
  assert.ok(both.configured('production') && both.configured('sandbox'));
  const restarted = new PushQueue(db, both);
  restarted.start();
  await restarted.flush();
  restarted.close();
  assert.equal(sent.length, 2);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM push_jobs').get().n, 0);
  for (const [idx, expectedHost, kid, key] of [
    [0, 'https://api.sandbox.push.apple.com', 'TESTSAND01', sandbox],
    [1, 'https://api.push.apple.com', 'TESTPROD01', prod],
  ]) {
    const { host, headers } = sent[idx];
    assert.equal(host, expectedHost);
    assert.equal(headers['apns-topic'], idx ? 'com.example.olu.beta' : 'com.afroshorts.olu');
    const [header, claims, signature] = headers.authorization
      .slice('bearer '.length)
      .split('.');
    assert.equal(JSON.parse(Buffer.from(header, 'base64url')).kid, kid);
    assert.equal(
      JSON.parse(Buffer.from(claims, 'base64url')).iss,
      idx ? 'TESTTEAM02' : 'TESTTEAM01',
    );
    assert.ok(
      verify(
        'sha256',
        Buffer.from(header + '.' + claims),
        { key, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signature, 'base64url'),
      ),
    );
  }
  delete process.env.OLU_APNS_KEY_FILE;
  delete process.env.OLU_APNS_KEY_ID;
  const onlyProduction = apns();
  assert.equal(onlyProduction.configured('sandbox'), false);
  assert.equal(
    await onlyProduction.send(
      { ...device, environment: 'sandbox' },
      '{}',
      'test',
      123,
    ),
    'retry',
  );
  assert.equal(sent.length, 2);
  onlyProduction.close();
});
