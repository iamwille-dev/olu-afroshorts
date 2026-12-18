import { TtsStore } from './tts'
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common'
import { Session, type UserSession } from '@thallesp/nestjs-better-auth'
import type { Request, Response } from 'express'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pipeline } from 'node:stream/promises'
import { isAdmin, isReviewer } from '../auth'
import { mediaDirectory } from './media'
import type { Pack } from './packs'
import { openStorage, type Recording } from './r2'

type Receipt = Recording & {
  packId: string
  lineId: string
  spokenLanguage?: string
  mode: 'video' | 'audio'
  receivedAt: string
}
const receiptId = "json_extract(r.response,'$.receiptId')"

function authorize(session: UserSession) {
  const id = session.user.id
  if (!isReviewer(id) && !isAdmin(id))
    throw new ForbiddenException('Reviewer access required')
  return id
}

@Controller('reviews')
export class ReviewsController implements OnModuleInit, OnModuleDestroy {
  private readonly db = new DatabaseSync(
    join(mediaDirectory(), 'auditions.sqlite'),
  )
  private readonly storage = openStorage()
  onModuleInit() {
    this.db.exec(`
   PRAGMA busy_timeout=5000;
   CREATE TABLE IF NOT EXISTS decisions (
    receiptId TEXT PRIMARY KEY, reviewer TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('approved','rejected')),
    reason TEXT, reviewedAt TEXT NOT NULL,
    CHECK(status!='rejected' OR (reason IS NOT NULL AND length(trim(reason))>0))
   );
   CREATE TABLE IF NOT EXISTS feedback_edits (
    receiptId TEXT NOT NULL REFERENCES decisions(receiptId),
    admin TEXT NOT NULL, previous TEXT NOT NULL, reason TEXT NOT NULL, editedAt TEXT NOT NULL
   );
  `)
    TtsStore.initializeDecisions(this.db)
  }
  onModuleDestroy() {
    this.db.close()
    this.storage?.close()
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Session() session: UserSession) {
    const id = authorize(session)
    return this.db
      .prepare(
        `SELECT r.response,r.metadata,r.account,c.manifest,d.status,d.reason,d.reviewedAt,f.amountKobo,f.paidAt
   FROM receipts r JOIN claims c USING(account,packId)
   LEFT JOIN decisions d ON d.receiptId=${receiptId}
   LEFT JOIN tts_fees f ON f.receiptId=d.receiptId
   WHERE r.account<>? ORDER BY r.rowid DESC`,
      )
      .all(id)
      .map((row) => {
        const r: Receipt = JSON.parse(String(row.response))
        const pack: Pack = JSON.parse(String(row.manifest))
        const line = pack.lines.find((l) => l.id === r.lineId)!
        return {
          receiptId: r.receiptId,
          packId: r.packId,
          title: pack.title,
          role: pack.role,
          lineId: r.lineId,
          spokenLanguage: r.spokenLanguage ?? 'ig-NG',
          ...(pack.language
            ? { translation: line.translation }
            : { ig: line.ig }),
          en: line.en,
          direction: line.direction,
          mode: r.mode,
          receivedAt: r.receivedAt,
          seconds: JSON.parse(String(row.metadata)).seconds,
          bytes: r.bytes,
          ...(isAdmin(id) && row.amountKobo
            ? { ttsFee: { amountKobo: row.amountKobo, paidAt: row.paidAt } }
            : {}),
          participant:
            'Speaker ' +
            createHash('sha256')
              .update(String(row.account))
              .digest('hex')
              .slice(0, 8)
              .toUpperCase(),
          status: row.status ?? 'pending',
          reason: row.reason,
          reviewedAt: row.reviewedAt,
        }
      })
  }

  private take(session: UserSession, id: string) {
    const reviewer = authorize(session)
    const row = this.db
      .prepare(
        `SELECT asset,metadata,response FROM receipts r WHERE ${receiptId}=? AND account<>?`,
      )
      .get(id, reviewer)
    if (!row) throw new NotFoundException()
    return {
      asset: String(row.asset),
      metadata: JSON.parse(String(row.metadata)),
      receipt: JSON.parse(String(row.response)) as Receipt,
    }
  }

  @Post(':id/decision')
  decision(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    this.take(session, id)
    const { status, reason } = body ?? {}
    if (status !== 'approved' && status !== 'rejected')
      throw new BadRequestException('Choose approve or reject')
    if (reason != null && typeof reason !== 'string')
      throw new BadRequestException('Invalid reason')
    const note = reason?.trim() || null
    if (status === 'rejected' && !note)
      throw new BadRequestException('Give a reason for rejection')
    if (note && note.length > 1000)
      throw new BadRequestException('Limit reason to 1000 characters')
    const reviewedAt = new Date().toISOString()
    const result = this.db
      .prepare(
        'INSERT INTO decisions(receiptId,reviewer,status,reason,reviewedAt) VALUES(?,?,?,?,?) ON CONFLICT(receiptId) DO NOTHING',
      )
      .run(id, session.user.id, status, note, reviewedAt)
    if (!result.changes) throw new ConflictException('Take already reviewed')
    return { receiptId: id, status, reason: note, reviewedAt }
  }

  @Post(':id/feedback')
  feedback(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    if (!isAdmin(session.user.id)) throw new ForbiddenException()
    this.take(session, id)
    const { previous, reason } = body ?? {}
    const note = typeof reason === 'string' ? reason.trim() : ''
    if (typeof previous !== 'string' || !note || note.length > 1000)
      throw new BadRequestException(
        'Provide rejection feedback of 1 to 1000 characters',
      )
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = this.db
        .prepare(
          "UPDATE decisions SET reason=? WHERE receiptId=? AND status='rejected' AND reason=?",
        )
        .run(note, id, previous)
      if (!result.changes)
        throw new ConflictException('Refresh the review before editing')
      this.db
        .prepare(
          'INSERT INTO feedback_edits(receiptId,admin,previous,reason,editedAt) VALUES(?,?,?,?,?)',
        )
        .run(id, session.user.id, previous, note, new Date().toISOString())
      this.db
        .prepare('UPDATE push_jobs SET feedback=? WHERE receiptId=?')
        .run(note, id)
      this.db.exec('COMMIT')
      return { receiptId: id, reason: note }
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  @Get(':id/media')
  async media(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { asset, metadata, receipt: r } = this.take(session, id)
    // iPhone MOV files can include timed metadata with no codec name.
    const wav =
      r.mode === 'audio' &&
      metadata.streams.some(
        (s: { codec_type: string; codec_name?: string }) =>
          s.codec_type === 'audio' && s.codec_name?.startsWith('pcm_'),
      )
    const mime =
      r.mode === 'video' ? 'video/mp4' : wav ? 'audio/wav' : 'audio/mp4'
    res.set({
      'Cache-Control': 'private, no-store',
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    })
    const range = req.range(r.bytes)
    if (
      range !== undefined &&
      (typeof range === 'number' ||
        range.type !== 'bytes' ||
        range.length !== 1)
    ) {
      res
        .status(416)
        .set('Content-Range', 'bytes */' + r.bytes)
        .end()
      return
    }
    const { start, end } = range?.[0] ?? { start: 0, end: r.bytes - 1 }
    const abort = new AbortController()
    res.once('close', () => abort.abort())
    try {
      const stream =
        req.method === 'HEAD'
          ? undefined
          : this.storage && asset === this.storage.uri(r)
            ? await this.storage.read(r, start, end, abort.signal)
            : !this.storage && dirname(asset) === mediaDirectory()
              ? createReadStream(asset, { start, end })
              : null
      if (stream === null) throw new Error('Invalid asset location')
      if (range)
        res.status(206).set('Content-Range', `bytes ${start}-${end}/${r.bytes}`)
      res.set({
        'Content-Length': String(end - start + 1),
        'Content-Type': mime,
      })
      if (!stream) {
        res.end()
        return
      }
      await pipeline(stream, res)
    } catch {
      if (!res.destroyed && !res.headersSent)
        throw new ServiceUnavailableException('Media unavailable')
      if (!res.destroyed) res.destroy()
    }
  }
}
