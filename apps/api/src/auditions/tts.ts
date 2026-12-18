import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { withdrawnPerformers } from '../auth'
import { digest, license, licenseHash, licenseVersion } from './tts-license'
import type { Pack } from './packs'

type Input = Record<string, unknown>
const enabled = () => process.env.OLU_TTS_LICENSE === licenseVersion

const audioSql = `SELECT r.account, json_extract(r.response,'$.receiptId') AS receiptId,
          json_extract(c.manifest,'$.rateKobo') AS rateKobo,
          json_extract(c.manifest,'$.title') AS title, r.lineId,
          coalesce(json_extract(r.response,'$.spokenLanguage'),'ig-NG') AS locale
        FROM receipts r JOIN claims c USING(account,packId)
        WHERE r.mode='audio' AND coalesce(json_extract(r.metadata,'$.previewOnly'),0)=0
          AND json_type(c.manifest,'$.rateKobo')='integer'
          AND json_extract(c.manifest,'$.rateKobo') BETWEEN 1 AND 100000000
          AND coalesce(json_extract(r.response,'$.spokenLanguage'),'ig-NG') IN ('ig-NG','en-NG')`
export class TtsStore {
  private readonly db: DatabaseSync
  constructor(db: DatabaseSync) {
    this.db = db
    db.exec(`
      CREATE TABLE IF NOT EXISTS tts_events(
        seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, account TEXT NOT NULL,
        action TEXT NOT NULL CHECK(action IN ('grant','decline','withdraw')), version TEXT NOT NULL,
        hash TEXT NOT NULL, language TEXT NOT NULL, terms TEXT NOT NULL,
        earlier INTEGER NOT NULL, createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS tts_account ON tts_events(account,seq DESC);
      CREATE TABLE IF NOT EXISTS tts_coverage(
        receiptId TEXT NOT NULL, grantId TEXT NOT NULL REFERENCES tts_events(id),
        source TEXT NOT NULL, rateKobo INTEGER NOT NULL CHECK(rateKobo>0),
        PRIMARY KEY(receiptId,grantId)
      );
      CREATE TABLE IF NOT EXISTS tts_fees(
        receiptId TEXT PRIMARY KEY, grantId TEXT NOT NULL, amountKobo INTEGER NOT NULL, earnedAt TEXT NOT NULL,
        paidAt TEXT, paidBy TEXT, reference TEXT UNIQUE,
        FOREIGN KEY(receiptId,grantId) REFERENCES tts_coverage(receiptId,grantId)
      );
      CREATE TABLE IF NOT EXISTS tts_exports(
        receiptId TEXT NOT NULL, grantId TEXT NOT NULL, operator TEXT NOT NULL,
        exportedAt TEXT NOT NULL, run TEXT NOT NULL,
        FOREIGN KEY(receiptId,grantId) REFERENCES tts_coverage(receiptId,grantId)
      );
      CREATE VIEW IF NOT EXISTS tts_current AS
        SELECT * FROM tts_events e WHERE action='grant' AND seq=(
          SELECT MAX(seq) FROM tts_events WHERE account=e.account
        );
      CREATE TRIGGER IF NOT EXISTS tts_new_take AFTER INSERT ON receipts
        WHEN json_type(NEW.metadata,'$.ttsGrant')='text'
        BEGIN
          INSERT INTO tts_coverage
          SELECT a.receiptId,g.id,'new',a.rateKobo FROM (${audioSql}) a JOIN tts_current g USING(account)
          WHERE a.receiptId=json_extract(NEW.response,'$.receiptId') AND g.id=json_extract(NEW.metadata,'$.ttsGrant');
        END;
    `)
    // Restoring a removed pilot account must never restore its old permission.
    const revoke = db.prepare(`INSERT INTO tts_events
      (id,account,action,version,hash,language,terms,earlier,createdAt)
      SELECT ?,account,'withdraw',version,hash,language,terms,0,?
      FROM tts_current WHERE account=?`)
    for (const account of withdrawnPerformers()) {
      revoke.run(randomUUID(), new Date().toISOString(), account)
    }
  }
  // Both approval and retrospective enrollment can earn the same fee. Never pay twice.
  static initializeDecisions(db: DatabaseSync) {
    db.exec(`
      CREATE TRIGGER IF NOT EXISTS tts_approved AFTER INSERT ON decisions WHEN NEW.status='approved' BEGIN
        INSERT INTO tts_fees(receiptId,grantId,amountKobo,earnedAt)
        SELECT c.receiptId,c.grantId,c.rateKobo,NEW.reviewedAt FROM tts_coverage c
        WHERE c.receiptId=NEW.receiptId ORDER BY c.rowid LIMIT 1
        ON CONFLICT(receiptId) DO NOTHING;
      END;
      CREATE TRIGGER IF NOT EXISTS tts_previous AFTER INSERT ON tts_coverage BEGIN
        INSERT INTO tts_fees(receiptId,grantId,amountKobo,earnedAt)
        SELECT NEW.receiptId,NEW.grantId,NEW.rateKobo,g.createdAt FROM decisions d
        JOIN tts_current g ON g.id=NEW.grantId WHERE d.receiptId=NEW.receiptId AND d.status='approved'
        ON CONFLICT(receiptId) DO NOTHING;
      END;
    `)
  }
  private last(account: string) {
    return this.db
      .prepare(
        'SELECT * FROM tts_events WHERE account=? ORDER BY seq DESC LIMIT 1',
      )
      .get(account)
  }
  grant(account: string, id: unknown) {
    if (
      !enabled() ||
      typeof id !== 'string' ||
      withdrawnPerformers().has(account)
    )
      return
    const event = this.last(account)
    if (
      event?.action === 'grant' &&
      event.id === id &&
      event.hash === licenseHash
    )
      return id
  }
  private prior(account: string) {
    return this.db
      .prepare(
        `SELECT a.receiptId,a.title,a.lineId,a.locale,a.rateKobo,d.status,f.paidAt,f.earnedAt
      FROM (${audioSql}) a LEFT JOIN decisions d USING(receiptId) LEFT JOIN tts_fees f USING(receiptId)
      WHERE a.account=? AND (d.status IS NULL OR d.status='approved') ORDER BY a.receiptId`,
      )
      .all(account)
  }
  state(account: string, language: 'ig' | 'en') {
    const event = this.last(account)
    const current = event?.hash === licenseHash
    const active = event?.action === 'grant'
    const previous = enabled() && !active ? this.prior(account) : []
    return {
      enabled: enabled(),
      version: licenseVersion,
      hash: licenseHash,
      language,
      license: license[language],
      revision: event?.id ?? null,
      action: active ? 'grant' : current ? event?.action : null,
      grantId: this.grant(account, event?.id) ?? null,
      grantedAt: active ? event.createdAt : null,
      acceptedTerms: active ? JSON.parse(String(event.terms)) : null,
      earlier: active && event.earlier === 1,
      previous,
      snapshot: digest(previous),
    }
  }
  decide(account: string, language: 'ig' | 'en', body: Input) {
    const {
      action,
      version,
      hash,
      revision,
      earlier,
      accepted,
      adult,
      snapshot,
    } = body ?? {}
    if (action !== 'grant' && action !== 'decline' && action !== 'withdraw')
      throw new BadRequestException('Choose a voice permission')
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const last = this.last(account)
      if ((last?.id ?? null) !== revision)
        throw new ConflictException('Voice permissions changed. Refresh first.')
      if (action === 'withdraw') {
        if (last?.action !== 'grant')
          throw new ConflictException('No active license')
      } else {
        if (!enabled() || withdrawnPerformers().has(account))
          throw new ForbiddenException()
        if (
          last?.action === 'grant' ||
          version !== licenseVersion ||
          hash !== licenseHash ||
          body.language !== language
        )
          throw new ConflictException('Reload the license first')
      }
      const prior =
        action === 'grant' && earlier === true ? this.prior(account) : []
      if (action === 'grant') {
        if (accepted !== true || adult !== true || typeof earlier !== 'boolean')
          throw new BadRequestException('Explicit adult consent required')
        if (earlier && (!prior.length || digest(prior) !== snapshot))
          throw new ConflictException(
            'Earlier takes changed. Review them again.',
          )
      }
      const id = randomUUID()
      this.db
        .prepare(
          `INSERT INTO tts_events(id,account,action,version,hash,language,terms,earlier,createdAt)
        VALUES(?,?,?,?,?,?,?,?,?)`,
        )
        .run(
          id,
          account,
          action,
          licenseVersion,
          licenseHash,
          language,
          JSON.stringify(license[language]),
          Number(action === 'grant' && earlier === true),
          new Date().toISOString(),
        )
      const cover = this.db.prepare(
        "INSERT INTO tts_coverage VALUES(?,?,'earlier',?)",
      )
      for (const row of prior)
        cover.run(String(row.receiptId), id, Number(row.rateKobo))
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return this.state(account, language)
  }
  payment(operator: string, id: string, body: Input) {
    const { amountKobo, reference } = body ?? {}
    if (
      !Number.isSafeInteger(amountKobo) ||
      typeof reference !== 'string' ||
      !/^[A-Za-z0-9_.:-]{3,128}$/.test(reference)
    )
      throw new BadRequestException(
        'Provide the exact amount and unique payment reference',
      )
    const paidAt = new Date().toISOString()
    const result = this.db
      .prepare(
        `UPDATE OR IGNORE tts_fees SET paidAt=?,paidBy=?,reference=?
      WHERE receiptId=? AND paidAt IS NULL AND amountKobo=? AND NOT EXISTS(
        SELECT 1 FROM tts_events WHERE id=tts_fees.grantId AND account=?
      )`,
      )
      .run(paidAt, operator, reference, id, Number(amountKobo), operator)
    if (!result.changes)
      throw new ConflictException(
        'Check the fee, recipient and payment reference',
      )
    return { receiptId: id, paidAt }
  }
  eligible(id?: string) {
    if (!enabled()) return []
    const rows = this.db
      .prepare(
        `SELECT r.account,r.asset,r.response,r.metadata,c.manifest,g.id AS grantId,g.createdAt
      FROM tts_current g JOIN tts_coverage t ON t.grantId=g.id
      JOIN tts_fees f ON f.receiptId=t.receiptId AND f.amountKobo=t.rateKobo AND f.paidAt IS NOT NULL
      JOIN decisions d ON d.receiptId=t.receiptId AND d.status='approved'
      JOIN receipts r ON json_extract(r.response,'$.receiptId')=t.receiptId AND r.account=g.account
      JOIN claims c ON c.account=r.account AND c.packId=r.packId
      WHERE g.hash=? AND g.version=? AND r.mode='audio'
        AND (? IS NULL OR t.receiptId=?) ORDER BY r.rowid`,
      )
      .all(licenseHash, licenseVersion, id ?? null, id ?? null)
    return rows.flatMap((row) => {
      const account = String(row.account)
      const r = JSON.parse(String(row.response))
      const locale = r.spokenLanguage ?? 'ig-NG'
      const meta = JSON.parse(String(row.metadata))
      const pack: Pack = JSON.parse(String(row.manifest))
      const line = pack.lines.find((l) => l.id === r.lineId)
      const text =
        locale === 'ig-NG' ? line?.ig : locale === 'en-NG' ? line?.en : null
      if (
        withdrawnPerformers().has(account) ||
        !text?.trim() ||
        meta.previewOnly ||
        r.mode !== 'audio' ||
        r.sha256 !== meta.sha256
      )
        return []
      return [
        {
          asset: String(row.asset),
          entry: {
            receiptId: String(r.receiptId),
            speaker: digest(['tts', account]),
            locale,
            text,
            bytes: Number(r.bytes),
            sha256: String(r.sha256),
            seconds: meta.seconds,
            grantId: String(row.grantId),
            licenseVersion,
            licenseHash,
          },
        },
      ]
    })
  }
  // Operational metadata is separate from permission to use a recording.
  // Select individual fields so the response cannot leak paths, accounts,
  // feedback, transfer references or the rest of the frozen script.
  dataset() {
    const ready = new Map(
      this.eligible().map(({ entry }) => [entry.receiptId, entry]),
    )
    const receipts = this.db
      .prepare(
        `
      SELECT r.account, r.packId, r.lineId, r.mode,
        json_extract(r.response,'$.receiptId') AS receiptId,
        json_extract(r.response,'$.receivedAt') AS receivedAt,
        coalesce(json_extract(r.response,'$.spokenLanguage'),'ig-NG') AS locale,
        json_extract(c.manifest,'$.title') AS title,
        json_extract(r.metadata,'$.seconds') AS seconds,
        json_extract(r.metadata,'$.streams') AS streams,
        coalesce(d.status,'pending') AS review,
        f.paidAt, f.amountKobo, g.id AS active
      FROM receipts r JOIN claims c USING(account,packId)
      LEFT JOIN decisions d ON d.receiptId=json_extract(r.response,'$.receiptId')
      LEFT JOIN tts_fees f ON f.receiptId=d.receiptId
      LEFT JOIN tts_current g ON g.account=r.account AND g.hash=? AND EXISTS(
        SELECT 1 FROM tts_coverage t WHERE t.grantId=g.id AND t.receiptId=json_extract(r.response,'$.receiptId')
      )
      ORDER BY r.rowid DESC
    `,
      )
      .all(licenseHash)
    const rows = receipts.map((row) => {
      const account = String(row.account)
      const entry = ready.get(String(row.receiptId))
      const streams: {
        codec_type: string
        codec_name: string
        sample_rate?: string
        channels?: number
      }[] = JSON.parse(String(row.streams ?? '[]'))
      const audio = streams.find((s) => s.codec_type === 'audio')
      const licensed = !!row.active && !withdrawnPerformers().has(account)
      const training = entry
        ? 'Ready'
        : row.mode !== 'audio'
          ? 'Video'
          : row.review === 'rejected'
            ? 'Rejected'
            : !licensed
              ? 'No license'
              : row.review !== 'approved'
                ? 'In review'
                : !row.paidAt
                  ? 'Unpaid'
                  : 'Unavailable'
      return {
        receiptId: row.receiptId,
        speaker: digest(['tts', account]),
        packId: row.packId,
        title: row.title,
        lineId: row.lineId,
        locale: row.locale,
        mode: row.mode,
        seconds: row.seconds,
        codec: audio?.codec_name ?? null,
        sampleRateHz: Number(audio?.sample_rate) || null,
        channels: audio?.channels ?? null,
        receivedAt: row.receivedAt,
        review: row.review,
        payment: row.paidAt ? 'Paid' : row.amountKobo ? 'Due' : null,
        training,
        prompt: entry?.text ?? null,
      }
    })
    return { asOf: new Date().toISOString(), rows }
  }
  revocations() {
    const eligible = new Set(
      this.eligible().map(({ entry }) => entry.grantId + ':' + entry.receiptId),
    )
    return this.db
      .prepare('SELECT DISTINCT run,receiptId,grantId FROM tts_exports')
      .all()
      .filter(
        (row) =>
          !eligible.has(String(row.grantId) + ':' + String(row.receiptId)),
      )
  }
  audit(operator: string, id: string, grantId: string, run: unknown) {
    if (typeof run !== 'string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(run))
      throw new BadRequestException('Provide a training run ID')
    const inserted = this.db
      .prepare(
        `INSERT INTO tts_exports SELECT t.receiptId,t.grantId,?,?,?
      FROM tts_coverage t JOIN tts_current g ON g.id=t.grantId WHERE t.receiptId=? AND t.grantId=? AND g.hash=?`,
      )
      .run(operator, new Date().toISOString(), run, id, grantId, licenseHash)
    if (!inserted.changes) throw new NotFoundException()
  }
}
