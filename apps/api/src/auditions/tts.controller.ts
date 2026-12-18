import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  ServiceUnavailableException,
  StreamableFile,
} from '@nestjs/common'
import { Session, type UserSession } from '@thallesp/nestjs-better-auth'
import { isAdmin } from '../auth'
import { AuditionsService } from './auditions.service'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { buffer } from 'node:stream/consumers'
import { mediaDirectory, maxBytes } from './media'

function admin(s: UserSession) {
  if (!isAdmin(s.user.id)) throw new ForbiddenException()
  return s.user.id
}
@Controller('tts')
export class TtsController {
  constructor(private readonly service: AuditionsService) {}
  @Post('fees/:id/paid')
  record(
    @Session() s: UserSession,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.service.tts.payment(admin(s), id, body ?? {})
  }
  @Get('dataset')
  @Header('Cache-Control', 'private, no-store')
  dataset(@Session() s: UserSession) {
    admin(s)
    return this.service.tts.dataset()
  }
  @Get('revocations')
  @Header('Cache-Control', 'private, no-store')
  revocations(@Session() s: UserSession) {
    admin(s)
    return this.service.tts.revocations()
  }
  @Get('manifest')
  @Header('Cache-Control', 'private, no-store')
  manifest(@Session() s: UserSession) {
    admin(s)
    return this.service.tts.eligible().map((r) => r.entry)
  }
  @Post('audio/:id')
  @Header('Cache-Control', 'private, no-store')
  async audio(
    @Session() s: UserSession,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    const operator = admin(s)
    const take = this.service.tts.eligible(id)[0]
    if (!take || body?.grantId !== take.entry.grantId)
      throw new NotFoundException()
    const { entry, asset } = take
    if (!(entry.bytes > 0 && entry.bytes <= maxBytes.audio))
      throw new NotFoundException()
    const store = this.service.originals()
    let data: Buffer
    if (store && store.uri(entry) === asset) {
      data = await buffer(
        await store.read(entry, 0, entry.bytes - 1, AbortSignal.timeout(60000)),
      )
    } else if (!store && dirname(asset) === mediaDirectory()) {
      data = await readFile(asset)
    } else throw new NotFoundException()
    if (
      data.length !== entry.bytes ||
      createHash('sha256').update(data).digest('hex') !== entry.sha256
    )
      throw new ServiceUnavailableException('Audio integrity check failed')
    // Permission may have been withdrawn during the storage read.
    if (this.service.tts.eligible(id)[0]?.entry.grantId !== entry.grantId)
      throw new NotFoundException()
    this.service.tts.audit(operator, id, entry.grantId, body.run)
    return new StreamableFile(data, {
      type: 'application/octet-stream',
      length: data.length,
    })
  }
}
