import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PushQueue } from '../dist/auditions/push.js';
import { ScriptStore } from '../dist/auditions/scripts.js';

test('push fanout, retry, user isolation and registration turnover', async (t) => {
  const db = new DatabaseSync(':memory:');
  const store = new ScriptStore(db);
  db.exec(`CREATE TABLE decisions(receiptId,status,reason);
    CREATE TABLE receipts(account,packId,lineId,response);
    CREATE TABLE claims(account,packId,manifest);
    INSERT INTO claims VALUES ('a','mother','{"title":"Mother"}');
    INSERT INTO receipts VALUES ('a','mother','3','{"receiptId":"take"}');`);
  let outcome = 'accepted';
  const sends = [];
  const queue = new PushQueue(db, {
    configured: () => true,
    async send({ token }, payload, id) {
      sends.push({ token, payload: JSON.parse(payload), id });
      return outcome;
    },
    close() {},
  });
  t.after(() => {
    queue.close();
    db.close();
  });
  queue.start();
  const a = { token: 'aa'.repeat(32), environment: 'sandbox', locale: 'en' };
  const b = { ...a, token: 'bb'.repeat(32), locale: 'ig' };
  queue.device('a', a, true);
  queue.device('b', b, true);
  const editor = { id: 'editor', role: 'editor' };
  const script = store.create(editor, {
    title: 'Script',
    description: 'description',
    role: 'actor',
    lines: [{ ig: 'ig', en: 'en', direction: 'direction' }],
  });
  store.update(editor, script.id, { version: 1 }, 'submit');
  store.update(
    { id: 'reviewer', role: 'reviewer' },
    script.id,
    { version: 2 },
    'approve',
  );
  await queue.flush();
  assert.equal(sends.length, 0);
  store.update(editor, script.id, { version: 3 }, 'publish');
  await queue.flush();
  assert.equal(sends.length, 2);
  assert.deepEqual(
    new Set(sends.map((s) => s.payload.aps.alert.title)),
    new Set(['New audition', 'Nnwale ọhụrụ']),
  );
  const decision = db.prepare(
    "INSERT INTO decisions VALUES('take','rejected',?)",
  );
  decision.run('Try again');
  outcome = 'retry';
  await queue.flush();
  assert.equal(sends.length, 3);
  assert.equal(sends[2].token, a.token);
  assert.equal(sends[2].payload.aps.alert.body, 'Mother · Igbo · Line 3\nTry again');
  db.exec('UPDATE push_jobs SET due=0');
  outcome = 'accepted';
  await queue.flush();
  assert.equal(sends[2].id, sends[3].id);
  decision.run('private');
  queue.device('b', a, true);
  await queue.flush();
  assert.equal(sends.length, 4);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM push_jobs').get().n, 0);

  queue.device('b', { ...b, languages: 'all' }, true);
  db.exec(`INSERT INTO script_versions VALUES ('translation',1,'editor','editor','publish',
    '{"title":"Home","language":"yo","languageName":"Yoruba"}')`);
  await queue.flush();
  assert.equal(sends.length, 5);
  assert.equal(sends[4].token, b.token);
  assert.equal(sends[4].payload.aps.alert.body, 'Home · Yoruba');
});
