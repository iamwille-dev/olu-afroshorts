import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync, fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

test(
  'commercial TTS requires current explicit scope, approved audio and verified fees',
  { timeout: 30000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'olu-tts-'))
    const child = fork('dist/main.js', {
      env: {
        PATH: process.env.PATH,
        DATA_DIR: dir,
        OLU_DEMO: '1',
        OLU_TTS_LICENSE: 'tts-1',
        BETTER_AUTH_URL: 'http://localhost:4100',
        PORT: '0',
      },
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    })
    t.after(async () => {
      if (child.exitCode === null) {
        const done = once(child, 'exit')
        child.kill()
        await done
      }
      rmSync(dir, { recursive: true, force: true })
    })
    const [{ url }] = await once(child, 'message', {
      signal: AbortSignal.timeout(10000),
    })
    const cookies = {}
    for (const who of ['actor', 'actor2', 'reviewer', 'admin']) {
      const login = await fetch(url + '/api/auth/sign-in/email', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'expo-origin': 'olu://',
        },
        body: JSON.stringify({
          email: who + '@olu.test',
          password: 'OluDemo2026!',
        }),
      })
      assert.equal(login.status, 200)
      cookies[who] = login.headers.get('set-cookie').split(';')[0]
    }
    async function req(who, path, body, status = 200) {
      const multipart = body instanceof FormData
      const r = await fetch(url + '/api/v1/' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          origin: 'olu://',
          ...(who ? { cookie: cookies[who] } : {}),
          ...(multipart ? {} : { 'Content-Type': 'application/json' }),
        },
        body: multipart ? body : JSON.stringify(body),
      })
      assert.equal(r.status, status, path + ' ' + who)
      if (r.headers.get('content-type')?.includes('application/octet-stream'))
        return Buffer.from(await r.arrayBuffer())
      return r.json()
    }
    const consent = 'auditions/voice-permissions'
    const read = () => req('actor', consent)
    const dataset = async () => (await req('admin', 'tts/dataset')).rows
    await req(null, 'tts/dataset', undefined, 401)
    const manifest = () => req('admin', 'tts/manifest')
    await req(null, consent, undefined, 401)
    await req('actor', consent, undefined, 403)
    for (const who of ['actor', 'actor2']) {
      await req(
        who,
        'auditions/profile',
        {
          language: who === 'actor' ? 'en' : 'ig',
          adult: true,
          accepted: true,
          termsVersion: '1',
        },
        201,
      )
      await req(who, 'auditions/packs/mother/claim', {}, 201)
    }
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
    ])
    async function send(who, lineId, spokenLanguage, ttsGrant) {
      const form = new FormData()
      for (const [k, v] of Object.entries({
        packId: 'mother',
        takeId: lineId + spokenLanguage,
        lineId,
        spokenLanguage,
        mode: 'audio',
        ttsGrant,
      }))
        if (v) form.set(k, v)
      form.set('file', new Blob([wave]), 'take.wav')
      return (await req(who, 'auditions/spoken-takes', form, 202)).receiptId
    }
    const approve = (id, status = 'approved') =>
      req(
        'reviewer',
        'reviews/' + id + '/decision',
        { status, reason: status === 'rejected' ? 'Retry' : undefined },
        201,
      )
    const old = await send('actor', '1', 'ig-NG')
    await approve(old)
    const offer = await read()
    assert.equal(offer.action, null)
    assert.equal(offer.previous[0].receiptId, old)
    const grant = (
      { version, hash, language, revision, snapshot },
      earlier = false,
    ) => ({
      action: 'grant',
      accepted: true,
      adult: true,
      version,
      hash,
      language,
      revision,
      earlier,
      snapshot,
    })
    for (const [changes, status] of [
      [{ accepted: false }, 400],
      [{ adult: false }, 400],
      [{ earlier: 'true' }, 400],
      [{ version: 'bad' }, 409],
      [{ hash: 'bad' }, 409],
      [{ language: 'ig' }, 409],
      [{ earlier: true, snapshot: 'bad' }, 409],
    ]) {
      await req('actor', consent, { ...grant(offer), ...changes }, status)
    }
    const declined = await req('actor', consent, {
      ...grant(offer),
      action: 'decline',
    })
    assert.equal(declined.grantId, null)
    await req('actor', consent, grant(offer), 409)
    const first = await req('actor', consent, grant(declined))
    assert.ok(first.grantId)
    assert.equal(first.earlier, false)
    const stale = await send('actor', '2', 'ig-NG')
    await approve(stale)
    assert.equal(await send('actor', '2', 'ig-NG', first.grantId), stale)
    const wrong = await send('actor2', '1', 'en-NG', first.grantId)
    await approve(wrong)
    const ig = await send('actor', '3', 'ig-NG', first.grantId)
    const en = await send('actor', '3', 'en-NG', first.grantId)
    const rejected = await send('actor', '4', 'en-NG', first.grantId)
    await approve(ig)
    await approve(en)
    await approve(rejected, 'rejected')
    const ledger = async () =>
      (await req('actor', 'auditions/dashboard')).items.filter((x) => x.ttsFee)
    assert.deepEqual(
      (await ledger()).map((x) => x.receiptId),
      [en, ig],
    )
    assert.equal(
      (await req('actor2', 'auditions/dashboard')).items[0].ttsFee,
      undefined,
    )
    const fee = (id) => 'tts/fees/' + id + '/paid'
    const amountKobo = offer.previous[0].rateKobo
    assert.equal(
      (await dataset()).find((r) => r.receiptId === ig).training,
      'Unpaid',
    )
    const payment = { amountKobo, reference: 'bank-123' }
    assert.deepEqual(await manifest(), [])
    for (const who of ['reviewer', 'actor']) {
      await req(who, 'tts/dataset', undefined, 403)
      await req(who, 'tts/manifest', undefined, 403)
      await req(who, fee(ig), payment, 403)
    }
    await req('admin', fee(old), payment, 409)
    await req('admin', fee(ig), { ...payment, amountKobo: 1 }, 409)
    await req('admin', fee(ig), payment, 201)
    await req('admin', fee(en), payment, 409)
    await req('admin', fee(en), { ...payment, reference: 'bank-456' }, 201)
    const rows = await dataset()
    const byId = (id) => rows.find((r) => r.receiptId === id)
    assert.equal(byId(old).training, 'No license')
    assert.equal(byId(old).prompt, null)
    assert.equal(byId(rejected).training, 'Rejected')
    assert.equal(byId(ig).training, 'Ready')
    assert.equal(byId(en).payment, 'Paid')
    assert.equal(byId(en).prompt, 'Have you eaten today?')
    assert.equal(byId(en).speaker, byId(ig).speaker)
    assert.ok(byId(en).sampleRateHz > 0)
    assert.ok(
      rows.every(
        (r) =>
          !r.account && !r.asset && !r.reference && !r.grantId && !r.reason,
      ),
    )
    const entries = await manifest()
    assert.deepEqual(
      entries.map((e) => [e.locale, e.text]),
      [
        ['ig-NG', 'Ị riela nri taa?'],
        ['en-NG', 'Have you eaten today?'],
      ],
    )
    assert.ok(
      entries.every(
        (e) => !e.account && !e.asset && e.grantId === first.grantId,
      ),
    )
    const fetchAudio = { grantId: first.grantId, run: 'run-1' }
    await req('actor', 'tts/audio/' + ig, fetchAudio, 403)
    assert.deepEqual(
      await req('admin', 'tts/audio/' + ig, fetchAudio, 201),
      wave,
    )
    assert.deepEqual(await req('admin', 'tts/revocations'), [])
    const withdrawn = await req('actor', consent, {
      action: 'withdraw',
      revision: first.revision,
    })
    assert.deepEqual(await manifest(), [])
    await req('admin', 'tts/audio/' + ig, fetchAudio, 404)
    assert.equal((await ledger()).length, 2)
    assert.deepEqual(await req('admin', 'tts/revocations'), [
      { run: 'run-1', receiptId: ig, grantId: first.grantId },
    ])
    assert.ok(
      (await dataset()).every(
        (r) => r.training !== 'Ready' && r.prompt === null,
      ),
    )
    const queued = await send('actor', '5', 'ig-NG', first.grantId)
    await approve(queued)
    assert.equal((await ledger()).length, 2)
    await req('actor', consent, grant(withdrawn, true), 409)
    const fresh = await read()
    assert.equal(fresh.previous.length, 5)
    const again = await req('actor', consent, grant(fresh, true))
    assert.notEqual(again.grantId, first.grantId)
    assert.equal((await ledger()).length, 5)
    await req('admin', 'tts/audio/' + ig, fetchAudio, 404)
    await req('admin', fee(old), { ...payment, reference: 'bank-789' }, 201)
    assert.equal((await manifest()).length, 3)
    const db = new DatabaseSync(join(dir, 'auditions/auditions.sqlite'), {
      readOnly: true,
    })
    assert.equal(db.prepare('SELECT count(*) n FROM tts_exports').get().n, 1)
    assert.equal(db.prepare('SELECT count(*) n FROM tts_events').get().n, 4)
    db.close()
  },
)

test('restoring an account never revives a withdrawn license', async (t) => {
  const { TtsStore } = await import('../dist/auditions/tts.js')
  const { withdrawnPerformers } = await import('../dist/auth.js')
  const db = new DatabaseSync(':memory:')
  const previous = process.env.OLU_TTS_LICENSE
  t.after(() => {
    db.close()
    withdrawnPerformers().delete('former')
    if (previous === undefined) delete process.env.OLU_TTS_LICENSE
    else process.env.OLU_TTS_LICENSE = previous
  })
  db.exec('CREATE TABLE receipts(metadata TEXT,response TEXT)')
  process.env.OLU_TTS_LICENSE = 'tts-1'
  const store = new TtsStore(db)
  const { licenseHash } = await import('../dist/auditions/tts-license.js')
  const grant = store.decide('former', 'en', {
    action: 'grant',
    version: 'tts-1',
    revision: null,
    hash: licenseHash,
    language: 'en',
    accepted: true,
    adult: true,
    earlier: false,
  })
  assert.ok(grant.grantId)
  withdrawnPerformers().add('former')
  new TtsStore(db)
  withdrawnPerformers().delete('former')
  assert.equal(new TtsStore(db).grant('former', grant.grantId), undefined)
  assert.equal(
    db
      .prepare("SELECT COUNT(*) AS n FROM tts_events WHERE action='withdraw'")
      .get().n,
    1,
  )
})
