import { TtsStore } from './tts'
import { withdrawnPerformers } from '../auth'
import { PushQueue } from './push'
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from '@nestjs/common'
import { openStorage } from './r2'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { inspect, mediaDirectory, type Upload } from './media'
import { ScriptStore } from './scripts'
import { packs, type Pack } from './packs'

// Before bilingual capture all recordings used the Igbo prompt.
const languageSql =
  "coalesce(json_extract(response,'$.spokenLanguage'),'ig-NG')"
const termsVersion = '1'
type Body = Record<string, unknown>

@Injectable()
export class AuditionsService implements OnModuleDestroy {
  private readonly storage = openStorage()
  originals() {
    return this.storage
  }
  private readonly db = new DatabaseSync(
    join(mediaDirectory(), 'auditions.sqlite'),
  )

  private readonly notifications = new PushQueue(this.db)
  onApplicationBootstrap() {
    this.notifications.start()
    // Before the first delivery tick, drop devices and cascade queued jobs.
    const remove = this.db.prepare('DELETE FROM push_devices WHERE account=?')
    for (const id of withdrawnPerformers()) remove.run(id)
  }

  push(user: string, body: Body, register: boolean) {
    if (register) this.requireAgreement(user)
    return this.notifications.device(user, body, register)
  }

  readonly tts: TtsStore
  readonly scripts: ScriptStore

  constructor() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS agreements (
        account TEXT NOT NULL, version TEXT NOT NULL, language TEXT NOT NULL,
        acceptedAt TEXT NOT NULL, PRIMARY KEY(account,version)
      );
      CREATE TABLE IF NOT EXISTS claims (
        account TEXT NOT NULL, packId TEXT NOT NULL, manifest TEXT NOT NULL,
        claimedAt TEXT NOT NULL, PRIMARY KEY(account,packId)
      );
    `)
    this.initializeReceipts()
    this.tts = new TtsStore(this.db)
    this.scripts = new ScriptStore(this.db)
  }

  private initializeReceipts() {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      // SQLite cannot drop the old inline UNIQUE(account,packId,lineId).
      // Rebuild in one transaction, preserving rowids for history ordering.
      const legacy = this.db
        .prepare("SELECT 1 FROM pragma_index_list('receipts') WHERE origin='u'")
        .get()
      if (legacy) this.db.exec('ALTER TABLE receipts RENAME TO receipts_legacy')
      this.db.exec(`
      CREATE TABLE IF NOT EXISTS receipts (
        account TEXT NOT NULL, takeId TEXT NOT NULL, packId TEXT NOT NULL,
        lineId TEXT NOT NULL, mode TEXT NOT NULL, asset TEXT NOT NULL,
        metadata TEXT NOT NULL, response TEXT NOT NULL,
        PRIMARY KEY(account,takeId),
        FOREIGN KEY(account,packId) REFERENCES claims(account,packId)
      );
      `)
      if (legacy)
        this.db.exec(`
        INSERT INTO receipts(rowid,account,takeId,packId,lineId,mode,asset,metadata,response)
        SELECT rowid,account,takeId,packId,lineId,mode,asset,metadata,response FROM receipts_legacy;
        DROP TABLE receipts_legacy;
      `)
      // One initial receipt per line and language and one successor per rejected receipt.
      // Concurrent writers race on this constraint even across R2 uploads.
      this.db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS receipt_ids ON receipts(json_extract(response,'$.receiptId'));
        DROP INDEX IF EXISTS receipt_attempts;
        CREATE UNIQUE INDEX IF NOT EXISTS receipt_language_attempts ON receipts(
          account, packId, lineId, ${languageSql}, coalesce(json_extract(response,'$.replacesReceiptId'),'')
        );
        COMMIT;
      `)
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  onModuleDestroy() {
    this.notifications.close()
    this.storage?.close()
    this.db.close()
  }

  profile(user: string) {
    return (
      this.db
        .prepare(
          'SELECT language,version AS termsVersion FROM agreements WHERE account=? AND version=?',
        )
        .get(user, termsVersion) ?? { language: null, termsVersion: null }
    )
  }

  accept(user: string, body: Body) {
    if (
      body?.adult !== true ||
      body.accepted !== true ||
      (body.language !== 'en' && body.language !== 'ig')
    ) {
      throw new BadRequestException('Language and adult agreement required')
    }
    if (body.termsVersion !== termsVersion)
      throw new ConflictException('Terms have changed')
    this.db
      .prepare(
        'INSERT INTO agreements VALUES (?,?,?,?) ON CONFLICT(account,version) DO NOTHING',
      )
      .run(user, termsVersion, body.language, new Date().toISOString())
    const profile = this.profile(user)
    if (profile.language !== body.language)
      throw new ConflictException('Already accepted in another language')
    return profile
  }

  voice(user: string, body?: Body) {
    this.requireAgreement(user)
    const lang = this.profile(user).language === 'ig' ? 'ig' : 'en'
    return body === undefined
      ? this.tts.state(user, lang)
      : this.tts.decide(user, lang, body)
  }

  private requireAgreement(user: string) {
    if (!this.profile(user).termsVersion)
      throw new ForbiddenException('Complete onboarding first')
  }

  private claimed(user: string, packId: string): Pack | undefined {
    const row = this.db
      .prepare('SELECT manifest FROM claims WHERE account=? AND packId=?')
      .get(user, packId)
    return row && JSON.parse(String(row.manifest))
  }

  list(user: string, allLanguages = true) {
    this.requireAgreement(user)
    return [...this.scripts.published(), ...packs]
      .filter((p: Pack) => allLanguages || !p.language)
      .map((pack) => this.claimed(user, pack.id) ?? pack)
  }

  claim(user: string, packId: string) {
    this.requireAgreement(user)
    const pack =
      this.claimed(user, packId) ??
      this.scripts.published(packId)[0] ??
      packs.find((p) => p.id === packId)
    if (!pack) throw new NotFoundException()
    this.db
      .prepare(
        'INSERT INTO claims VALUES (?,?,?,?) ON CONFLICT(account,packId) DO NOTHING',
      )
      .run(user, packId, JSON.stringify(pack), new Date().toISOString())
    return this.claimed(user, packId)
  }

  progress(user: string) {
    this.requireAgreement(user)
    return this.db
      .prepare(
        `
      SELECT DISTINCT packId, lineId, ${languageSql} AS spokenLanguage
      FROM receipts WHERE account=?
    `,
      )
      .all(user)
  }

  receipts(user: string) {
    this.requireAgreement(user)
    return this.db
      .prepare(
        'SELECT response FROM receipts WHERE account=? ORDER BY rowid DESC',
      )
      .all(user)
      .map((row) => JSON.parse(String(row.response)))
  }

  dashboard(user: string, allLanguages = true) {
    this.requireAgreement(user)
    // Only rejected receipts can be replaced. Approval closes only that language.
    const rows = this.db
      .prepare(
        `
      SELECT r.response, c.manifest, json_extract(r.metadata,'$.seconds') AS seconds,
        d.status, d.reason, d.reviewedAt, f.amountKobo, f.paidAt,
        EXISTS(SELECT 1 FROM tts_coverage t
          WHERE t.receiptId=json_extract(r.response,'$.receiptId')) AS covered
      FROM receipts r
      JOIN claims c USING (account, packId)
      LEFT JOIN decisions d ON d.receiptId=json_extract(r.response,'$.receiptId')
      LEFT JOIN tts_fees f ON f.receiptId=d.receiptId
      WHERE r.account=? AND (? OR json_extract(c.manifest, '$.language') IS NULL) ORDER BY r.rowid DESC
    `,
      )
      .all(user, Number(allLanguages))
    let estimatedKobo = 0
    const items = rows.map((row) => {
      const {
        receiptId,
        replacesReceiptId,
        takeId,
        packId,
        lineId,
        spokenLanguage = 'ig-NG',
        mode,
        receivedAt,
      } = JSON.parse(String(row.response))
      const { title, role, lines, rateKobo, language, languageName }: Pack =
        JSON.parse(String(row.manifest))
      const line = lines.find((l) => l.id === lineId)
      if (
        !line ||
        !Number.isSafeInteger(rateKobo) ||
        rateKobo < 0 ||
        rateKobo > 100_000_000
      )
        throw new ServiceUnavailableException('Invalid claimed audition')
      const status = row.status ?? 'pending'
      const earnedKobo = status === 'approved' ? rateKobo : 0
      estimatedKobo += earnedKobo
      if (!Number.isSafeInteger(estimatedKobo))
        throw new ServiceUnavailableException('Invalid estimate')
      return {
        receiptId,
        replacesReceiptId,
        takeId,
        packId,
        lineId,
        spokenLanguage,
        title,
        role,
        ...(language
          ? { language, languageName, translation: line.translation }
          : { ig: line.ig }),
        en: line.en,
        direction: line.direction,
        mode,
        seconds: row.seconds,
        receivedAt,
        reviewedAt: row.reviewedAt,
        status,
        reason: status === 'rejected' ? row.reason : null,
        rateKobo,
        earnedKobo,
        ...(row.covered && status === 'pending' ? { ttsPending: true } : {}),
        ...(row.amountKobo
          ? { ttsFee: { amountKobo: row.amountKobo, paidAt: row.paidAt } }
          : {}),
      }
    })
    return { estimatedKobo, items }
  }

  async submit(user: string, body: Body, file?: Upload) {
    this.requireAgreement(user)
    const {
      packId,
      lineId,
      mode,
      takeId,
      replacesReceiptId,
      spokenLanguage = 'ig-NG',
    } = body ?? {}
    if (typeof spokenLanguage !== 'string')
      throw new BadRequestException('Unsupported spoken language')
    if (
      !file ||
      typeof packId !== 'string' ||
      typeof lineId !== 'string' ||
      typeof takeId !== 'string' ||
      !/^[A-Za-z0-9_.:-]{1,128}$/.test(takeId) ||
      (mode !== 'audio' && mode !== 'video')
    ) {
      throw new BadRequestException(
        'Expected file, packId, lineId, takeId and mode',
      )
    }
    if (
      replacesReceiptId !== undefined &&
      (typeof replacesReceiptId !== 'string' ||
        !/^[0-9a-f-]{36}$/.test(replacesReceiptId))
    )
      throw new BadRequestException('Invalid replacesReceiptId')
    const pack = this.claimed(user, packId)
    const line = pack?.lines.find((line) => line.id === lineId)
    if (!pack || !line) throw new NotFoundException()
    const prompt = pack.language
      ? spokenLanguage === pack.language && line.translation
      : spokenLanguage === 'ig-NG'
        ? line.ig
        : spokenLanguage === 'en-NG' && line.en
    if (!prompt || !prompt.trim())
      throw new BadRequestException('Missing prompt in this language')
    const media = await inspect(file, mode)
    const receipt = {
      receiptId: randomUUID(),
      ...(replacesReceiptId && { replacesReceiptId }),
      takeId,
      spokenLanguage,
      lineId,
      packId,
      mode,
      status: 'received',
      receivedAt: new Date().toISOString(),
      sha256: media.sha256,
      bytes: media.bytes,
    }
    const existing = () => {
      const row = this.db
        .prepare('SELECT response FROM receipts WHERE account=? AND takeId=?')
        .get(user, takeId)
      if (!row) return
      const first = JSON.parse(String(row.response))
      if (
        first.replacesReceiptId !== replacesReceiptId ||
        first.packId !== packId ||
        first.lineId !== lineId ||
        (first.spokenLanguage ?? 'ig-NG') !== spokenLanguage ||
        first.mode !== mode ||
        first.sha256 !== media.sha256
      )
        throw new ConflictException('Take ID reused with different content')
      return { receipt: first, stored: false }
    }
    const replay = existing()
    if (replay) return replay

    const latest = this.db
      .prepare(
        `
      SELECT json_extract(response,'$.receiptId') AS id FROM receipts
      WHERE account=? AND packId=? AND lineId=? AND ${languageSql}=? ORDER BY rowid DESC LIMIT 1
    `,
      )
      .get(user, packId, lineId, spokenLanguage)
    if (
      latest?.id !== replacesReceiptId ||
      (replacesReceiptId &&
        !this.db
          .prepare(
            "SELECT 1 FROM decisions WHERE receiptId=? AND status='rejected'",
          )
          .get(replacesReceiptId))
    ) {
      throw new ConflictException(
        'Only the latest rejected take can be replaced',
      )
    }

    // Each contender owns a fresh object. Never hold a SQLite lock during R2 I/O.
    let committed = false
    try {
      if (this.storage) {
        try {
          await this.storage.put(file.path, receipt)
        } catch (error) {
          console.error(
            'R2 recording write failed',
            receipt.receiptId,
            (error as Error).name,
          )
          throw new ServiceUnavailableException('Recording storage unavailable')
        }
      }
      receipt.receivedAt = new Date().toISOString()
      const insert = this.db
        .prepare(
          'INSERT INTO receipts VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
        )
        .run(
          user,
          takeId,
          packId,
          lineId,
          mode,
          this.storage?.uri(receipt) ?? file.path,
          JSON.stringify({
            ...media,
            ttsGrant:
              mode === 'audio' && !pack.language
                ? this.tts.grant(user, body.ttsGrant)
                : undefined,
          }),
          JSON.stringify(receipt),
        )
      if (insert.changes) {
        committed = true
        // Only local mode retains the multipart file.
        return { receipt, stored: !this.storage }
      }
      const winner = existing()
      if (!winner) throw new ConflictException('Retry submission')
      return winner
    } finally {
      if (this.storage && !committed) {
        await this.storage
          .discard(receipt)
          .catch(() => console.error('R2 cleanup required', receipt.receiptId))
      }
    }
  }
}
