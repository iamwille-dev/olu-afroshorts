import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { fork, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test(
  'Expo intake, private reviewer playback, independent decisions and replay',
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
    const credentials = { email: 'actor@olu.test', password: 'OluDemo2026!' };
    const dashboard = async (auth) => {
      const response = await request(api + '/dashboard', 200, {
        headers: auth,
      });
      assert.match(response.headers.get('cache-control'), /private, no-store/);
      return response.json();
    };
    await request(api + '/dashboard', 401);
    await request(api + '/profile', 401);
    await request(
      url + '/api/auth/sign-up/email',
      404,
      post({ ...credentials, email: 'outsider@olu.test', name: 'Someone' }),
    );
    await request(
      url + '/api/auth/sign-in/email',
      401,
      post({ ...credentials, password: 'wrong-pass' }),
    );
    const login = await request(
      url + '/api/auth/sign-in/email',
      200,
      post(credentials),
    );
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.match(cookie, /^olu\.session_token=/);
    const headers = { authorization: 'Bearer ' + (await login.json()).token };
    const profile = await request(api + '/profile', 200, {
      headers: { cookie },
    });
    assert.deepEqual(await profile.json(), {
      language: null,
      termsVersion: null,
    });
    await request(api + '/dashboard', 403, { headers });
    await request(api + '/packs', 403, { headers });
    const device = {
      token: 'ab'.repeat(32),
      environment: 'sandbox',
      locale: 'en',
    };
    const push = api + '/push/register';
    await request(push, 401, post(device));
    await request(push, 403, post(device, headers));
    const agreement = {
      language: 'ig',
      termsVersion: '1',
      accepted: true,
      adult: true,
    };
    await request(
      api + '/profile',
      400,
      post({ ...agreement, adult: false }, headers),
    );
    await request(
      api + '/profile',
      403,
      post(agreement, { cookie, origin: 'https://untrusted.test' }),
    );
    await request(
      api + '/profile',
      201,
      post(agreement, { cookie, origin: 'olu://' }),
    );
    const voice = api + '/voice-permissions';
    const offer = await (await request(voice, 200, { headers })).json();
    assert.equal(offer.enabled, false);
    assert.equal(offer.grantId, null);
    await request(voice, 403, post({
      ...offer, action: 'grant', accepted: true, adult: true, earlier: false,
    }, headers));
    await request(push, 400, post({ ...device, token: 'bad' }, headers));
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(
        await (await request(push, 200, post(device, headers))).json(),
        { registered: true, configured: false },
      );
    }
    const pack = await (
      await request(api + '/packs/mother/claim', 201, post({}, headers))
    ).json();
    assert.deepEqual(await dashboard(headers), { estimatedKobo: 0, items: [] });
    assert.equal(pack.lines[2].ig, 'Ị riela nri taa?');
    const wave = execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=1',
      '-f',
      'wav',
      'pipe:1',
    ]);
    const upload = () => {
      const body = new FormData();
      for (const [key, value] of Object.entries({
        packId: pack.id,
        lineId: '3',
        takeId: 'take-2',
        mode: 'audio',
      }))
        body.set(key, value);
      body.set('file', new Blob([wave], { type: 'audio/wav' }), 'take.wav');
      return { method: 'POST', body, headers: { cookie, origin: 'olu://' } };
    };
    const one = await (await request(api + '/takes', 202, upload())).json();
    assert.ok(one.receiptId);
    assert.deepEqual(
      await (await request(api + '/takes', 202, upload())).json(),
      one,
    );
    assert.deepEqual(
      await (await request(api + '/takes', 200, { headers })).json(),
      [one],
    );

    const retake = (takeId, replacesReceiptId, lineId = '3') => {
      const form = upload();
      form.body.set('takeId', takeId);
      form.body.set('lineId', lineId);
      if (replacesReceiptId !== undefined)
        form.body.set('replacesReceiptId', replacesReceiptId);
      return form;
    };
    await request(api + '/takes', 409, retake('premature', one.receiptId));
    const pending = await dashboard({ cookie });
    assert.equal(pending.estimatedKobo, 0);
    assert.equal(pending.items.length, 1);
    const item = pending.items[0];
    assert.deepEqual(item, {
      receiptId: one.receiptId,
      takeId: one.takeId,
      packId: pack.id,
      lineId: '3',
      spokenLanguage: 'ig-NG',
      title: pack.title,
      role: pack.role,
      ig: pack.lines[2].ig,
      en: pack.lines[2].en,
      direction: pack.lines[2].direction,
      receivedAt: one.receivedAt,
      mode: 'audio',
      seconds: item.seconds,
      reviewedAt: null,
      status: 'pending',
      reason: null,
      rateKobo: pack.rateKobo,
      earnedKobo: 0,
    });
    assert.ok(item.seconds > 0);
    const queue = url + '/api/v1/reviews';
    const media = queue + '/' + one.receiptId + '/media';
    const decision = queue + '/' + one.receiptId + '/decision';
    await request(queue, 401);
    await request(queue, 403, { headers });
    await request(media, 403, { headers });
    await request(decision, 403, post({ status: 'approved' }, headers));
    const reviewer = await request(
      url + '/api/auth/sign-in/email',
      200,
      post(
        { ...credentials, email: 'reviewer@olu.test' },
        { origin: 'https://studio.test' },
      ),
    );
    const studio = {
      cookie: reviewer.headers.get('set-cookie').split(';')[0],
      origin: 'https://studio.test',
    };
    const list = async () =>
      (await request(queue, 200, { headers: studio })).json();
    const [take] = await list();
    assert.equal(take.ig, pack.lines[2].ig);
    assert.equal(take.status, 'pending');
    assert.equal(take.receiptId, one.receiptId);
    assert.equal(take.asset, undefined);
    assert.equal(take.account, undefined);
    assert.ok(take.seconds > 0);
    // Exercise untagged data streams before a valid audio track.
    const db = new DatabaseSync(join(dir, 'auditions', 'auditions.sqlite'));
    db.prepare(
      `UPDATE receipts SET metadata=json_insert(metadata,'$.streams[#]',json('{"codec_type":"data"}'))`,
    ).run();
    db.exec(
      `UPDATE receipts SET metadata=json_set(metadata,'$.streams',json_array(json_extract(metadata,'$.streams[1]'),json_extract(metadata,'$.streams[0]')))`,
    );
    db.close();
    const full = await request(media, 200, { headers: studio });
    assert.equal(full.headers.get('content-type'), 'audio/wav');
    assert.match(full.headers.get('cache-control'), /no-store/);
    assert.deepEqual(Buffer.from(await full.arrayBuffer()), wave);
    const head = await request(media, 200, { method: 'HEAD', headers: studio });
    assert.equal(head.headers.get('content-length'), String(wave.length));
    for (const [range, start, end] of [
      ['bytes=0-1', 0, 1],
      ['bytes=-2', wave.length - 2, wave.length - 1],
      ['bytes=30-', 30, wave.length - 1],
    ]) {
      const part = await request(media, 206, { headers: { ...studio, range } });
      assert.equal(
        part.headers.get('content-range'),
        'bytes ' + start + '-' + end + '/' + wave.length,
      );
      assert.deepEqual(
        Buffer.from(await part.arrayBuffer()),
        wave.subarray(start, end + 1),
      );
    }
    await request(media, 416, {
      headers: { ...studio, range: 'bytes=999999999-' },
    });
    await request(
      decision,
      403,
      post({ status: 'approved' }, { ...studio, origin: 'https://bad.test' }),
    );
    await request(
      decision,
      400,
      post({ status: 'rejected', reason: '  ' }, studio),
    );
    await request(
      decision,
      201,
      post({ status: 'rejected', reason: '  Background noise  ' }, studio),
    );
    await request(decision, 409, post({ status: 'approved' }, studio));
    const [reviewed] = await list();
    assert.equal(reviewed.status, 'rejected');
    assert.equal(reviewed.reason, 'Background noise');
    assert.ok(reviewed.reviewedAt);

    const adminLogin = await request(
      url + '/api/auth/sign-in/email',
      200,
      post(
        { ...credentials, email: 'admin@olu.test' },
        { origin: studio.origin },
      ),
    );
    const admin = {
      ...studio,
      cookie: adminLogin.headers.get('set-cookie').split(';')[0],
    };
    const feedback = queue + '/' + one.receiptId + '/feedback';
    const edit = { previous: reviewed.reason, reason: 'Turn off the fan' };
    await request(feedback, 403, post(edit, studio));
    await request(feedback, 403, post(edit, headers));
    await request(feedback, 400, post({ ...edit, reason: '  ' }, admin));
    await request(feedback, 201, post(edit, admin));
    await request(feedback, 409, post(edit, admin));
    await request(decision, 409, post({ status: 'approved' }, admin));
    assert.equal((await list())[0].reviewedAt, reviewed.reviewedAt);

    const second = upload();
    second.body.set('lineId', '2');
    second.body.set('takeId', 'other');
    const two = await (await request(api + '/takes', 202, second)).json();
    const approve = () =>
      fetch(
        queue + '/' + two.receiptId + '/decision',
        post({ status: 'approved' }, studio),
      ).then((r) => r.status);
    assert.deepEqual(
      (await Promise.all([approve(), approve()])).sort(),
      [201, 409],
    );
    assert.equal((await list())[0].status, 'approved');
    await request(api + '/profile', 201, post(agreement, studio));
    await request(api + '/packs/mother/claim', 201, post({}, studio));
    const own = await (
      await request(api + '/takes', 202, { ...upload(), headers: studio })
    ).json();
    assert.equal((await list()).length, 2);
    // The second account submitted the same pack, line and take ID.
    const other = await dashboard(studio);
    assert.equal(other.items.length, 1);
    assert.equal(other.items[0].receiptId, own.receiptId);
    assert.equal(other.items[0].reason, null);
    assert.equal(other.estimatedKobo, 0);
    const history = await dashboard(headers);
    assert.equal(history.estimatedKobo, pack.rateKobo);
    assert.equal(history.items.length, 2);
    const [approved, rejected] = history.items;
    assert.equal(approved.receiptId, two.receiptId);
    assert.equal(approved.status, 'approved');
    assert.ok(approved.reviewedAt);
    assert.equal(approved.earnedKobo, pack.rateKobo);
    assert.equal(approved.reason, null);
    assert.deepEqual(rejected, {
      ...item,
      status: 'rejected',
      reason: edit.reason,
      reviewedAt: reviewed.reviewedAt,
    });
    // Replacement must belong to this performer and the same rejected line.
    await request(api + '/takes', 409, {
      ...retake('foreign', one.receiptId),
      headers: studio,
    });
    await request(
      api + '/takes',
      409,
      retake('wrong-line', one.receiptId, '1'),
    );
    await request(api + '/takes', 409, retake('closed', two.receiptId, '2'));
    await request(api + '/takes', 409, retake('missing'));
    await request(api + '/takes', 400, retake('malformed', ''));
    const attempts = await Promise.all(
      ['retry1', 'retry2'].map((id) =>
        fetch(api + '/takes', retake(id, one.receiptId)),
      ),
    );
    assert.deepEqual(attempts.map((r) => r.status).sort(), [202, 409]);
    const next = await attempts.find((r) => r.status === 202).json();
    assert.equal(next.replacesReceiptId, one.receiptId);
    assert.notEqual(next.receiptId, one.receiptId);
    assert.deepEqual(
      await (
        await request(api + '/takes', 202, retake(next.takeId, one.receiptId))
      ).json(),
      next,
    );
    assert.deepEqual(
      await (await request(api + '/takes', 202, upload())).json(),
      one,
    );
    await request(api + '/takes', 409, retake('stale', one.receiptId));
    const pendingRetry = await dashboard(headers);
    assert.equal(pendingRetry.items[0].replacesReceiptId, one.receiptId);
    assert.equal(pendingRetry.items[0].status, 'pending');
    assert.equal(pendingRetry.items[0].reason, null);
    assert.equal(pendingRetry.estimatedKobo, pack.rateKobo);
    assert.deepEqual(pendingRetry.items.slice(1), history.items);
    assert.deepEqual(
      (await list()).map((r) => r.status),
      ['pending', 'approved', 'rejected'],
    );
    await request(media, 200, { headers: studio });
    await request(queue + '/' + next.receiptId + '/media', 200, {
      headers: studio,
    });
    await request(
      queue + '/' + next.receiptId + '/decision',
      201,
      post({ status: 'rejected', reason: 'Too quiet' }, studio),
    );
    await request(api + '/takes', 409, retake('outdated', one.receiptId));
    const last = await (
      await request(api + '/takes', 202, retake('final', next.receiptId))
    ).json();
    await request(
      queue + '/' + last.receiptId + '/decision',
      201,
      post({ status: 'approved' }, studio),
    );
    assert.equal((await dashboard(headers)).estimatedKobo, 2 * pack.rateKobo);
    await request(api + '/takes', 409, retake('already-paid', last.receiptId));
    // Simulate a rate frozen at claim time differing from the live catalog.
    const fixture = new DatabaseSync(
      join(dir, 'auditions', 'auditions.sqlite'),
    );
    const jobs = fixture
      .prepare('SELECT kind,feedback FROM push_jobs ORDER BY id')
      .all();
    assert.deepEqual(
      jobs.map((row) => row.kind),
      ['rejected', 'approved', 'rejected', 'approved'],
    );
    assert.equal(jobs[0].feedback, edit.reason);
    await request(api + '/push/unregister', 200, post(device, headers));
    assert.equal(
      fixture.prepare('SELECT COUNT(*) n FROM push_jobs').get().n,
      0,
    );
    const rate = fixture.prepare(
      "UPDATE claims SET manifest=json_set(manifest,'$.rateKobo',?)",
    );
    rate.run(12345);
    assert.equal((await dashboard(headers)).estimatedKobo, 2 * 12345);
    rate.run(-1);
    await request(api + '/dashboard', 503, { headers });
    fixture.close();
    const ownUrl = queue + '/' + own.receiptId;
    await request(ownUrl + '/media', 404, { headers: studio });
    await request(
      ownUrl + '/decision',
      404,
      post({ status: 'approved' }, studio),
    );
    await request(url + '/api/auth/sign-out', 200, post({}, headers));
    await request(api + '/takes', 401, { headers });
  },
);
