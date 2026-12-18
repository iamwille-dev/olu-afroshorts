import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AuditionsService } from '../../dist/auditions/auditions.service.js'

const terms = { language: 'ig', termsVersion: '1', adult: true, accepted: true }
const upload = {
  packId: 'mother',
  lineId: '1',
  takeId: 'take-1',
  mode: 'audio',
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'olu-auditions-'))
  process.env.DATA_DIR = dir
  const service = new AuditionsService()
  t.after(() => {
    service.onModuleDestroy()
    rmSync(dir, { recursive: true })
  })
  return service
}

function clip(extension, frequency = 500) {
  const path = join(process.env.DATA_DIR, frequency + '.' + extension)
  const video =
    extension === 'mp4'
      ? ['-f', 'lavfi', '-i', 'color=c=blue:s=160x120', '-c:v', 'mpeg4']
      : []
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=' + frequency,
    ...video,
    '-t',
    '0.5',
    path,
  ])
  return { path, size: statSync(path).size }
}

test('enforces onboarding and preserves frozen per-user claim and rendered language', (t) => {
  const db = fixture(t)
  assert.throws(() => db.list('a'), { status: 403 })
  assert.throws(() => db.accept('a', { ...terms, adult: false }), {
    status: 400,
  })
  assert.throws(() => db.accept('a', { ...terms, termsVersion: '0' }), {
    status: 409,
  })
  db.accept('a', terms)
  assert.equal(db.profile('b').language, null)
  assert.equal(db.profile('a').language, 'ig')
  assert.throws(() => db.accept('a', { ...terms, language: 'en' }), {
    status: 409,
  })
  assert.throws(() => db.claim('a', 'missing'), { status: 404 })
  const pack = db.claim('a', 'mother')
  assert.equal(pack.lines[2].ig, 'Ị riela nri taa?')
  assert.deepEqual(db.claim('a', 'mother'), pack)
})

test('stores one durable account-scoped receipt after racing uploads and rejects changed content', async (t) => {
  const db = fixture(t)
  for (const id of ['a', 'b']) db.accept(id, terms)
  db.claim('a', 'mother')
  const file = clip('m4a')
  await assert.rejects(db.submit('b', upload, file), { status: 404 })
  const results = await Promise.all([
    db.submit('a', upload, file),
    db.submit('a', upload, file),
  ])
  assert.equal(results.filter((r) => r.stored).length, 1)
  assert.deepEqual(results[0].receipt, results[1].receipt)
  const reopened = new AuditionsService()
  t.after(() => reopened.onModuleDestroy())
  assert.deepEqual(reopened.receipts('a'), [results[0].receipt])
  assert.deepEqual(reopened.receipts('b'), [])
  await assert.rejects(db.submit('a', upload, clip('wav', 700)), {
    status: 409,
  })
  await assert.rejects(db.submit('a', { ...upload, takeId: 'take-2' }, file), {
    status: 409,
  })
  db.claim('b', 'mother')
  const other = await db.submit('b', upload, file)
  assert.notEqual(other.receipt.receiptId, results[0].receipt.receiptId)
})

test('refuses invalid media, wrong tracks and oversized audio, accepts real audio and video', async (t) => {
  const db = fixture(t)
  db.accept('a', terms)
  db.claim('a', 'mother')
  const path = join(process.env.DATA_DIR, 'invalid.m4a')
  writeFileSync(path, 'bad')
  await assert.rejects(db.submit('a', upload, { path, size: 3 }), {
    status: 422,
  })
  const wav = clip('wav')
  const video = { ...upload, mode: 'video' }
  await assert.rejects(db.submit('a', video, wav), { status: 422 })
  await assert.rejects(
    db.submit('a', upload, { ...wav, size: 17 * 1024 ** 2 }),
    { status: 413 },
  )
  assert.deepEqual(db.receipts('a'), [])
  await db.submit('a', video, clip('mp4'))
  await db.submit('a', { ...upload, lineId: '2', takeId: 'take-2' }, wav)
  assert.equal(db.receipts('a').length, 2)
})

test('production refuses to start without R2 credentials', async (t) => {
  const { openStorage } = await import('../../dist/auditions/r2.js')
  const prior = process.env.NODE_ENV
  const priorPath = process.env.OLU_R2_CONFIG_FILE
  try {
    process.env.NODE_ENV = 'production'
    delete process.env.OLU_R2_CONFIG_FILE
    assert.throws(openStorage, /OLU_R2_CONFIG_FILE/)
  } finally {
    if (prior === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = prior
    if (priorPath !== undefined) process.env.OLU_R2_CONFIG_FILE = priorPath
  }
})

test('R2 migration, replay, concurrent upload and failed readback against an S3 HTTP fixture', async (t) => {
  const { createServer } = await import('node:http')
  const { once } = await import('node:events')
  const { buffer } = await import('node:stream/consumers')
  const { readFileSync } = await import('node:fs')
  const { S3Client } = await import('@aws-sdk/client-s3')
  const { Originals } = await import('../../dist/auditions/r2.js')
  const { migrate } = await import('../../dist/migrate-r2.js')
  const objects = new Map()
  let corrupt = false
  let writes = 0
  const server = createServer(async (req, res) => {
    const key = req.url.split('?')[0]
    if (req.method === 'PUT') {
      writes++
      const data = await buffer(req)
      if (objects.has(key)) res.writeHead(412)
      else objects.set(key, data)
      res.end()
    } else if (req.method === 'GET' && req.headers.range) {
      const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range)
      const object = objects.get(key)
      res.writeHead(206, {
        'Content-Range': 'bytes ' + from + '-' + to + '/' + object.length,
        'Content-Length': Number(to) - Number(from) + 1,
      })
      res.end(object.subarray(Number(from), Number(to) + 1))
    } else if (req.method === 'GET')
      res.end(corrupt ? 'wrong bytes' : objects.get(key))
    else if (req.method === 'DELETE') {
      objects.delete(key)
      res.writeHead(204).end()
    } else res.writeHead(400).end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const storage = new Originals(
    'olu-recordings',
    new S3Client({
      region: 'auto',
      forcePathStyle: true,
      credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      endpoint: 'http://127.0.0.1:' + server.address().port,
    }),
  )
  t.after(() => storage.close())
  const service = fixture(t)
  service.accept('a', terms)
  service.claim('a', 'mother')
  const a = clip('wav')
  const { receipt } = await service.submit('a', upload, a)
  // Move the fixture into the same directory used by multipart intake.
  const { copyFileSync } = await import('node:fs')
  const asset = join(process.env.DATA_DIR, 'auditions', 'legacy')
  copyFileSync(a.path, asset)
  service.db.prepare('UPDATE receipts SET asset=?').run(asset)
  corrupt = true
  await assert.rejects(migrate(service.db, storage), /verification failed/)
  assert.equal(
    service.db.prepare('SELECT asset FROM receipts').get().asset,
    asset,
  )
  corrupt = false
  assert.deepEqual(await migrate(service.db, storage), {
    verified: 1,
    changed: 1,
  })
  assert.deepEqual(await migrate(service.db, storage), {
    verified: 1,
    changed: 0,
  })
  assert.equal(
    service.db.prepare('SELECT asset FROM receipts').get().asset,
    'r2://olu-recordings/originals/' + receipt.receiptId,
  )
  assert.deepEqual(
    objects.get('/olu-recordings/originals/' + receipt.receiptId),
    readFileSync(asset),
  )
  service.storage = storage
  assert.deepEqual((await service.submit('a', upload, a)).receipt, receipt)
  assert.equal(writes, 2)
  const video = clip('mp4')
  const body = { ...upload, mode: 'video', takeId: 'another', lineId: '2' }
  corrupt = true
  await assert.rejects(service.submit('a', body, video), { status: 503 })
  assert.equal(objects.size, 1)
  assert.equal(service.receipts('a').length, 1)
  corrupt = false
  const results = await Promise.all(
    [1, 2].map(() => service.submit('a', body, video)),
  )
  assert.deepEqual(results[0], results[1])
  assert.equal(results[0].stored, false)
  const partial = await storage.read(
    results[0].receipt,
    0,
    1,
    AbortSignal.timeout(3000),
  )
  assert.deepEqual(
    await buffer(partial),
    readFileSync(video.path).subarray(0, 2),
  )
  assert.equal(objects.size, 2)
  assert.equal(service.receipts('a').length, 2)
})

test('upgrades legacy receipt uniqueness with history and playback references intact', async (t) => {
  const service = fixture(t)
  service.accept('a', terms)
  service.claim('a', 'mother')
  const file = clip('wav')
  const { receipt } = await service.submit('a', upload, file)
  service.db.exec(`
    CREATE TABLE old_receipts (
      account TEXT NOT NULL, takeId TEXT NOT NULL, packId TEXT NOT NULL,
      lineId TEXT NOT NULL, mode TEXT NOT NULL, asset TEXT NOT NULL,
      metadata TEXT NOT NULL, response TEXT NOT NULL, PRIMARY KEY(account,takeId),
      UNIQUE(account,packId,lineId), FOREIGN KEY(account,packId) REFERENCES claims(account,packId)
    );
    INSERT INTO old_receipts SELECT * FROM receipts;
    DROP TABLE receipts;
    ALTER TABLE old_receipts RENAME TO receipts;
    CREATE UNIQUE INDEX receipt_ids ON receipts(json_extract(response,'$.receiptId'));
    CREATE TABLE decisions(receiptId TEXT PRIMARY KEY, status TEXT, reason TEXT, reviewedAt TEXT);
    INSERT INTO decisions SELECT json_extract(response,'$.receiptId'),'rejected','Slow down','2026-01-01' FROM receipts;
  `)
  const upgraded = new AuditionsService()
  t.after(() => upgraded.onModuleDestroy())
  assert.deepEqual(upgraded.receipts('a'), [receipt])
  assert.equal(upgraded.dashboard('a').items[0].reason, 'Slow down')
  assert.equal(
    upgraded.db.prepare('SELECT asset FROM receipts').get().asset,
    file.path,
  )
  const retry = {
    ...upload,
    takeId: 'retry',
    replacesReceiptId: receipt.receiptId,
  }
  const second = await upgraded.submit('a', retry, clip('wav', 800))
  const restarted = new AuditionsService()
  t.after(() => restarted.onModuleDestroy())
  assert.deepEqual(restarted.receipts('a'), [second.receipt, receipt])
  assert.equal(restarted.dashboard('a').estimatedKobo, 0)
})

test('each spoken language has its own first take, review, retry and estimate', async (t) => {
  const service = fixture(t)
  service.accept('a', terms)
  service.claim('a', 'mother')
  const file = clip('wav')
  const { receipt: ig } = await service.submit('a', upload, file)
  assert.equal(ig.spokenLanguage, 'ig-NG')
  // Simulate the prior production schema and a pre-language receipt.
  service.db.exec(`
    UPDATE receipts SET response=json_remove(response,'$.spokenLanguage');
    DROP INDEX receipt_language_attempts;
    CREATE UNIQUE INDEX receipt_attempts ON receipts(account,packId,lineId,coalesce(json_extract(response,'$.replacesReceiptId'),''));
    CREATE TABLE decisions(receiptId TEXT PRIMARY KEY, status TEXT, reason TEXT, reviewedAt TEXT);
    INSERT INTO decisions SELECT json_extract(response,'$.receiptId'),'approved',null,'2026-01-01' FROM receipts;
  `)
  const db = new AuditionsService()
  t.after(() => db.onModuleDestroy())
  const en = { ...upload, spokenLanguage: 'en-NG', takeId: 'english' }
  await assert.rejects(db.submit('a', { ...en, spokenLanguage: 'fr' }, file), {
    status: 400,
  })
  await assert.rejects(db.submit('a', { ...en, takeId: upload.takeId }, file), {
    status: 409,
  })
  await assert.rejects(
    db.submit('a', { ...en, spokenLanguage: 'ig-NG' }, file),
    { status: 409 },
  )
  const { receipt } = await db.submit('a', en, file)
  assert.equal(receipt.spokenLanguage, 'en-NG')
  assert.equal((await db.submit('a', en, file)).stored, false)
  await assert.rejects(db.submit('a', { ...en, takeId: 'duplicate' }, file), {
    status: 409,
  })
  db.db
    .prepare("INSERT INTO decisions VALUES (?,'rejected','Noise','2026-01-02')")
    .run(receipt.receiptId)
  const retry = { ...en, takeId: 'retry', replacesReceiptId: receipt.receiptId }
  await assert.rejects(
    db.submit('a', { ...retry, spokenLanguage: 'ig-NG' }, file),
    { status: 409 },
  )
  const next = await db.submit('a', retry, file)
  db.db
    .prepare("INSERT INTO decisions VALUES (?,'approved',null,'2026-01-03')")
    .run(next.receipt.receiptId)
  const dashboard = db.dashboard('a')
  assert.deepEqual(
    db
      .progress('a')
      .map((r) => r.spokenLanguage)
      .sort(),
    ['en-NG', 'ig-NG'],
  )
  assert.equal(dashboard.estimatedKobo, 40000)
  assert.deepEqual(
    dashboard.items.map((i) => i.spokenLanguage),
    ['en-NG', 'en-NG', 'ig-NG'],
  )
})
