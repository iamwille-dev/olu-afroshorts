import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { execFileSync, fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test(
  'Script authoring, independent approval and mobile publication',
  { timeout: 30000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'olu-http-'));
    const child = fork('dist/main.js', {
      env: {
        PATH: process.env.PATH,
        OLU_DEMO: '1',
        DATA_DIR: dir,
        PORT: '0',
        TRUSTED_ORIGINS: 'https://studio.test',
        BETTER_AUTH_URL: 'http://localhost:4100',
      },
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    t.after(async () => {
      if (child.exitCode === null) {
        const exit = once(child, 'exit');
        child.kill();
        await exit;
      }
      rmSync(dir, { recursive: true, force: true });
    });
    const [{ url }] = await once(child, 'message', {
      signal: AbortSignal.timeout(10000),
    });
    const api = url + '/api/v1/auditions';
    const request = async (path, status, opts = {}) => {
      const res = await fetch(path, opts);
      assert.equal(res.status, status, path);
      return res;
    };
    const post = (body, headers = {}) => ({
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'expo-origin': 'olu://',
        ...headers,
      },
      body: JSON.stringify(body),
    });
    const base = url + '/api/v1/scripts';
    const origin = 'https://studio.test';
    async function login(name) {
      const r = await request(
        url + '/api/auth/sign-in/email',
        200,
        post(
          { email: name + '@olu.test', password: 'OluDemo2026!' },
          { origin },
        ),
      );
      return { origin, cookie: r.headers.get('set-cookie').split(';')[0] };
    }
    const actor = await login('actor'),
      editor = await login('editor'),
      reviewer = await login('reviewer');
    const get = async (path, headers) =>
      (await request(path, 200, { headers })).json();
    const write = async (path, body, headers, status = 201) =>
      (await request(base + path, status, post(body, headers))).json();
    await request(
      api + '/profile',
      201,
      post(
        { language: 'ig', adult: true, accepted: true, termsVersion: '1' },
        actor,
      ),
    );
    const packs = () => get(api + '/packs', actor);
    const before = await packs();
    const old = await request(
      api + '/packs/mother/claim',
      201,
      post({}, actor),
    );
    const oldPack = await old.json();
    await request(base, 401);
    await request(base, 403, { headers: actor });
    await request(url + '/api/v1/reviews', 403, { headers: editor });
    await write('', {}, actor, 403);
    await write('', {}, reviewer, 403);
    await write('', {}, { ...editor, origin: 'https://fake.test' }, 403);
    const draft = await write('', { title: 'Homecoming' }, editor);
    const path = '/' + draft.id;
    assert.equal(draft.version, 1);
    assert.deepEqual(await get(base, editor), {
      role: 'editor',
      scripts: [draft],
    });
    assert.deepEqual(await get(base, reviewer), {
      role: 'reviewer',
      scripts: [],
    });
    await write(path + '/submit', { version: 1 }, editor, 400);
    await write(path, { version: 1, rateKobo: -100 }, editor, 400);
    await write(path, { version: 1, lines: Array(51).fill({}) }, editor, 400);
    await request(api + '/packs' + path + '/claim', 404, post({}, actor));
    const lines = [
      { en: 'Are you home?', ig: 'Ị lọtala?', direction: 'Sound relieved.' },
      { en: 'Have you eaten?', ig: 'Ị riela nri?', direction: 'Ask gently.' },
    ];
    const body = {
      version: 1,
      lines,
      description: 'Someone arrives late.',
      role: 'Father',
      rateKobo: 20000,
    };
    const attempts = await Promise.all(
      [1, 2].map(() =>
        fetch(base + path, post(body, editor)).then((r) => r.status),
      ),
    );
    assert.deepEqual(attempts.sort(), [201, 409]);
    const submitted = await write(path + '/submit', { version: 2 }, editor);
    assert.equal(submitted.status, 'submitted');
    assert.deepEqual((await get(base, reviewer)).scripts, [submitted]);
    await write(path + '/approve', { version: 3 }, editor, 403);
    await write(path + '/publish', { version: 3 }, editor, 409);
    await write(
      path + '/return',
      { version: 3, feedback: '   ' },
      reviewer,
      400,
    );
    const feedback = 'Soften the last line.';
    const changes = await write(
      path + '/return',
      { version: 3, feedback },
      reviewer,
    );
    assert.equal(changes.feedback, feedback);
    assert.equal(changes.status, 'changes');
    lines[1].direction = 'Lower your voice.';
    await write(path, { version: 4, lines }, editor);
    await write(path + '/submit', { version: 5 }, editor);
    await write(path + '/approve', { version: 3 }, reviewer, 409);
    const approved = await write(path + '/approve', { version: 6 }, reviewer);
    assert.equal(approved.status, 'approved');
    await write(path, { version: 7, title: 'unreviewed' }, editor, 409);
    await write(path + '/publish', { version: 7 }, reviewer, 403);
    assert.deepEqual(await packs(), before);
    const published = await write(path + '/publish', { version: 7 }, editor);
    assert.equal(published.status, 'published');
    await write(path + '/publish', { version: 7 }, editor, 409);
    const [added, ...rest] = await packs();
    assert.deepEqual(rest, before);
    assert.deepEqual(added, {
      id: draft.id,
      title: draft.title,
      description: body.description,
      role: body.role,
      rateKobo: body.rateKobo,
      lines: lines.map((l, i) => ({ ...l, id: String(i + 1) })),
    });
    const claim = async (id) =>
      (
        await request(api + '/packs/' + id + '/claim', 201, post({}, actor))
      ).json();
    assert.deepEqual(await claim(draft.id), added);
    assert.deepEqual(await claim('mother'), oldPack);
    const db = new DatabaseSync(join(dir, 'auditions', 'auditions.sqlite'), {
      readOnly: true,
    });
    const snapshots = db
      .prepare('SELECT snapshot FROM script_versions ORDER BY version')
      .all();
    assert.equal(snapshots.length, 8);
    assert.deepEqual(JSON.parse(snapshots[0].snapshot), draft);
    db.close();

    const admin = await login('admin');
    const shared = await write('', { title: 'Shared draft' }, editor);
    const library = await get(base, admin);
    assert.equal(library.role, 'admin');
    assert.deepEqual(library.scripts[0], shared);
    await write('/' + shared.id, body, admin);
    await write('/' + shared.id + '/submit', { version: 2 }, editor);
    await write('/' + shared.id + '/approve', { version: 3 }, admin);
    await write('/' + shared.id + '/publish', { version: 4 }, admin);
    await write('/' + shared.id, { version: 5 }, admin, 409);
    const own = await write('', { ...body, title: 'Admin draft' }, admin);
    await write('/' + own.id, body, editor, 403);
    await write('/' + own.id + '/submit', { version: 1 }, admin);
    await write('/' + own.id + '/approve', { version: 2 }, admin);

    const clone = (language, user = editor, status) =>
      write('/languages', { language }, user, status);
    await clone('yo', reviewer, 403);
    for (const code of ['ig', 'eng', 'yo-NG', 'zzz', 'und'])
      await clone(code, editor, 400);
    const visible = await packs();
    const { drafts } = await clone('YO');
    assert.equal(drafts.length, 2);
    const copy = drafts.find((s) => s.sourceId === published.id);
    assert.equal(copy.status, 'draft');
    assert.equal(copy.version, 1);
    assert.equal(copy.language, 'yo');
    assert.equal(copy.feedback, null);
    assert.equal(copy.rateKobo, body.rateKobo);
    assert.deepEqual(copy.lines, lines.map(({ en, direction }) =>
      ({ en, direction, translation: '' })));
    const target = '/' + copy.id;
    await write(target + '/submit', { version: 1 }, editor, 400);
    const saved = await write(target, {
      version: 1, language: 'ig',
      lines: copy.lines.map(line => ({ ...line, translation: 'Báwo?' })),
    }, editor);
    assert.equal(saved.language, 'yo');
    assert.equal((await clone('yo')).drafts.length, 0);
    assert.equal((await clone('yo', admin)).drafts.length, 1);
    assert.equal((await clone('ha', admin)).drafts.length, 3);
    const updated = (await get(base, editor)).scripts;
    assert.deepEqual(updated.find(s => s.id === copy.id), saved);
    assert.deepEqual(updated.find(s => s.id === published.id), published);
    assert.equal(updated.filter(s => s.language === 'ha').length, 2);
    await write(target + '/submit', { version: 2 }, editor);
    await write(target + '/approve', { version: 3 }, reviewer);
    const catalog = () => get(api + '/packs?languages=all', actor);
    assert.deepEqual(await catalog(), visible);
    await write(target + '/publish', { version: 4 }, editor);
    assert.deepEqual(await packs(), visible);
    const [yoruba, ...originals] = await catalog();
    assert.deepEqual(originals, visible);
    assert.equal(yoruba.language, 'yo');
    assert.equal(yoruba.languageName, 'Yoruba');
    assert.equal(yoruba.lines[0].translation, 'Báwo?');
    assert.equal(yoruba.lines[0].ig, undefined);
    assert.deepEqual(await claim(copy.id), yoruba);
    const wave = execFileSync('ffmpeg', [
      '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1',
      '-f', 'wav', 'pipe:1',
    ]);
    async function upload(code, status) {
      const form = new FormData();
      form.set('file', new Blob([wave]), 'test.wav');
      form.set('packId', copy.id);
      form.set('lineId', '1');
      form.set('mode', 'audio');
      form.set('takeId', 'translation');
      form.set('spokenLanguage', code);
      form.set('ttsGrant', 'not-covered');
      return (await request(api + '/spoken-takes', status, {
        method: 'POST', headers: actor, body: form,
      })).json();
    }
    await upload('ig-NG', 400);
    await upload('en-NG', 400);
    await upload('ha', 400);
    const receipt = await upload('yo', 202);
    assert.equal(receipt.spokenLanguage, 'yo');
    const [entry] = (await get(api + '/dashboard?languages=all', actor)).items;
    assert.equal(entry.translation, 'Báwo?');
    assert.equal(entry.languageName, 'Yoruba');
    assert.equal(entry.ttsPending, undefined);
    assert.deepEqual((await get(api + '/dashboard', actor)).items, []);
    const [take] = await get(url + '/api/v1/reviews', reviewer);
    assert.equal(take.translation, 'Báwo?');
    assert.equal(take.spokenLanguage, 'yo');
    assert.equal(take.en, lines[0].en);
  },
);
