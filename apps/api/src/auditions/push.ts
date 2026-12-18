import { BadRequestException } from '@nestjs/common'
import type { DatabaseSync } from 'node:sqlite'
import { apns, type Destination, type Transport } from './apns'
import { fcm } from './fcm'

function transports(): Transport | undefined {
  const ios = apns()
  const android = fcm()
  if (!ios && !android) return
  const select = (environment: Destination['environment']) =>
    environment === 'fcm' ? android : ios
  return {
    configured: (environment) =>
      select(environment)?.configured(environment) ?? false,
    async send(device, payload, collapse, expires) {
      return (
        select(device.environment)?.send(device, payload, collapse, expires) ??
        'retry'
      )
    },
    close() {
      ios?.close()
      android?.close()
    },
  }
}

type Job = Destination & {
  id: number
  device: number
  locale: string
  attempts: number
  expires: number
  kind: 'published' | 'approved' | 'rejected'
  title: string
  packId: string
  receiptId: string | null
  lineId: string | null
  feedback: string | null
}

function notification(job: Job) {
  const { kind, packId, receiptId, lineId, feedback } = job
  const ig = job.locale === 'ig'
  const title = {
    published: ig ? 'Nnwale ọhụrụ' : 'New audition',
    approved: ig ? 'A kwadoro ndekọ gị' : 'Take approved',
    rejected: ig ? 'Ajụrụ ndekọ gị' : 'Take rejected',
  }[kind]
  const context = lineId
    ? job.title + ' · ' + (ig ? 'Ahịrị ' : 'Line ') + lineId
    : job.title
  const render = (body: string) =>
    JSON.stringify({
      aps: { alert: { title, body }, sound: 'default' },
      kind,
      packId,
      ...(receiptId && { receiptId, lineId }),
    })
  const body = feedback ? context + '\n' + feedback : context
  const payload = render(body)
  // Escaped control characters can make even 1000 characters exceed APNs limits.
  if (Buffer.byteLength(payload) <= 4096) return payload
  return render(Array.from(body).slice(0, 500).join('') + '…')
}

export class PushQueue {
  private running = false
  private stopped = false
  private timer?: NodeJS.Timeout
  constructor(
    private db: DatabaseSync,
    private transport: Transport | undefined = transports(),
  ) {}
  start() {
    // Triggers make the event and all its recipients atomic with Studio's write.
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS push_devices(
        device INTEGER PRIMARY KEY AUTOINCREMENT,token TEXT NOT NULL,
        environment TEXT NOT NULL,account TEXT NOT NULL, locale TEXT NOT NULL,
        UNIQUE(token,environment)
      );
    `)
    if (
      !this.db
        .prepare(
          "SELECT 1 FROM pragma_table_info('push_devices') WHERE name='allLanguages'",
        )
        .get()
    )
      this.db.exec(
        'ALTER TABLE push_devices ADD COLUMN allLanguages INTEGER NOT NULL DEFAULT 0',
      )
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS push_owner ON push_devices(account);
      CREATE TABLE IF NOT EXISTS push_jobs(
        id INTEGER PRIMARY KEY AUTOINCREMENT,device INTEGER NOT NULL REFERENCES push_devices(device) ON DELETE CASCADE,
        kind TEXT NOT NULL,packId TEXT NOT NULL,title TEXT NOT NULL,
        receiptId TEXT,lineId TEXT,feedback TEXT, attempts INTEGER DEFAULT 0,
        due INTEGER DEFAULT (unixepoch()), expires INTEGER DEFAULT (unixepoch()+86400)
      );
      CREATE INDEX IF NOT EXISTS push_due ON push_jobs(due);
      CREATE INDEX IF NOT EXISTS push_device ON push_jobs(device);
      DROP TRIGGER IF EXISTS notify_publish;
      CREATE TRIGGER IF NOT EXISTS notify_language_publish AFTER INSERT ON script_versions WHEN NEW.action='publish'
      BEGIN
        INSERT INTO push_jobs(device,kind,packId,title)
        SELECT device,'published',NEW.id,json_extract(NEW.snapshot,'$.title') ||
          coalesce(' · ' || json_extract(NEW.snapshot,'$.languageName'),'')
        FROM push_devices WHERE allLanguages OR json_extract(NEW.snapshot,'$.language') IS NULL;
      END;
      DROP TRIGGER IF EXISTS notify_decision;
      DROP TRIGGER IF EXISTS notify_spoken_decision;
      CREATE TRIGGER IF NOT EXISTS notify_language_decision AFTER INSERT ON decisions
      BEGIN
        INSERT INTO push_jobs(device,kind,packId,title,receiptId,lineId,feedback)
        SELECT p.device,NEW.status,r.packId,
          json_extract(c.manifest,'$.title') || ' · ' ||
          CASE json_extract(r.response,'$.spokenLanguage')
            WHEN 'en-NG' THEN 'Nigerian English' ELSE coalesce(json_extract(c.manifest,'$.languageName'),'Igbo') END,
          NEW.receiptId,r.lineId,NEW.reason
        FROM receipts r JOIN claims c USING(account,packId) JOIN push_devices p ON p.account=r.account
        WHERE json_extract(r.response,'$.receiptId')=NEW.receiptId
          AND (p.allLanguages OR json_extract(c.manifest,'$.language') IS NULL);
      END;
    `)
    if (this.transport) {
      this.timer = setInterval(
        () => this.flush().catch(() => console.error('Push queue unavailable')),
        2000,
      )
      this.timer.unref()
    }
  }
  close() {
    this.stopped = true
    clearInterval(this.timer)
    this.transport?.close()
  }
  device(account: string, body: Record<string, unknown>, register: boolean) {
    const { token, environment, locale } = body ?? {}
    if (
      typeof token !== 'string' ||
      (environment !== 'sandbox' &&
        environment !== 'production' &&
        environment !== 'fcm') ||
      (environment === 'fcm'
        ? !/^[A-Za-z0-9_:-]{32,4096}$/.test(token)
        : !/^(?:[0-9a-f]{2}){16,256}$/i.test(token))
    )
      throw new BadRequestException('Invalid push registration')
    const key = environment === 'fcm' ? token : token.toLowerCase()
    if (register) {
      if (locale !== 'en' && locale !== 'ig')
        throw new BadRequestException('Invalid locale')
      this.db.exec('BEGIN IMMEDIATE')
      try {
        // A shared phone changing accounts must never inherit prior queued feedback.
        this.db
          .prepare(
            'DELETE FROM push_devices WHERE token=? AND environment=? AND account<>?',
          )
          .run(key, environment, account)
        this.db
          .prepare(
            'INSERT INTO push_devices(token,environment,account,locale,allLanguages) VALUES(?,?,?,?,?) ON CONFLICT(token,environment) DO UPDATE SET locale=excluded.locale,allLanguages=excluded.allLanguages',
          )
          .run(
            key,
            environment,
            account,
            locale,
            Number(body.languages === 'all'),
          )
        this.db.exec('COMMIT')
      } catch (error) {
        this.db.exec('ROLLBACK')
        throw error
      }
    } else
      this.db
        .prepare(
          'DELETE FROM push_devices WHERE token=? AND environment=? AND account=?',
        )
        .run(key, environment, account)
    return {
      registered: register,
      configured: this.transport?.configured(environment) ?? false,
    }
  }
  async flush() {
    if (this.running || !this.transport) return
    this.running = true
    try {
      this.db.prepare('DELETE FROM push_jobs WHERE expires<=unixepoch()').run()
      // Skip unconfigured environments until restart. Their jobs retain their
      // original expiry and never consume attempts or block configured devices.
      const nextJob = this.db.prepare(`
          SELECT * FROM push_jobs JOIN push_devices USING(device)
          WHERE due<=unixepoch() AND environment IN (?,?,?) ORDER BY due,id LIMIT 1
        `)
      const sandbox = this.transport.configured('sandbox') ? 'sandbox' : null
      const production = this.transport.configured('production')
        ? 'production'
        : null
      const android = this.transport.configured('fcm') ? 'fcm' : null
      for (let i = 0; i < 100 && !this.stopped; i++) {
        const job = nextJob.get(sandbox, production, android) as Job | undefined
        if (!job) break
        const lease = this.db
          .prepare(
            'UPDATE push_jobs SET due=unixepoch()+30 WHERE id=? AND due<=unixepoch()',
          )
          .run(job.id)
        if (!lease.changes) continue
        const outcome = await this.transport
          .send(job, notification(job), 'olu-' + job.id, job.expires)
          .catch(() => 'retry')
        if (this.stopped) return
        if (outcome === 'retry') {
          const delay = Math.min(3600, 60 * 2 ** job.attempts)
          this.db
            .prepare(
              'UPDATE push_jobs SET due=unixepoch()+?,attempts=attempts+1 WHERE id=?',
            )
            .run(delay, job.id)
          console.warn('Push delivery deferred', job.environment, job.id)
        } else if (outcome === 'invalid') {
          this.db
            .prepare('DELETE FROM push_devices WHERE device=?')
            .run(job.device)
        } else {
          if (outcome === 'failed')
            console.warn('Push rejected payload', job.environment, job.id)
          this.db.prepare('DELETE FROM push_jobs WHERE id=?').run(job.id)
        }
      }
    } finally {
      this.running = false
    }
  }
}
