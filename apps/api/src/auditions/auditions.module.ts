import { ScriptsController } from './scripts.controller'
import { ReviewsController } from './reviews.controller'
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Module,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Session, type UserSession } from '@thallesp/nestjs-better-auth'
import { unlink } from 'node:fs/promises'
import { diskStorage } from 'multer'
import { AuditionsService } from './auditions.service'
import { maxBytes, mediaDirectory } from './media'

@Controller('auditions')
class AuditionsController {
  constructor(private readonly service: AuditionsService) {}

  @Post('push/register')
  @HttpCode(200)
  register(
    @Session() session: UserSession,
    @Body() body: Record<string, unknown>,
  ) {
    return this.service.push(session.user.id, body, true)
  }

  @Post('push/unregister')
  @HttpCode(200)
  unregister(
    @Session() session: UserSession,
    @Body() body: Record<string, unknown>,
  ) {
    return this.service.push(session.user.id, body, false)
  }

  @Get('profile')
  profile(@Session() session: UserSession) {
    return this.service.profile(session.user.id)
  }

  @Post('profile')
  accept(
    @Session() session: UserSession,
    @Body() body: Record<string, unknown>,
  ) {
    return this.service.accept(session.user.id, body)
  }

  @Get('packs')
  packs(@Session() session: UserSession) {
    return this.service.list(session.user.id)
  }

  @Post('packs/:id/claim')
  claim(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.claim(session.user.id, id)
  }

  @Get('dashboard')
  @Header('Cache-Control', 'private, no-store')
  dashboard(@Session() session: UserSession) {
    return this.service.dashboard(session.user.id)
  }

  @Get('takes')
  receipts(@Session() session: UserSession) {
    return this.service.receipts(session.user.id)
  }

  @Post('takes')
  @HttpCode(202)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_, __, cb) => cb(null, mediaDirectory()),
      }),
      limits: { files: 1, fileSize: maxBytes.video, fields: 8, fieldSize: 512 },
    }),
  )
  async submit(
    @Session() session: UserSession,
    @Body() body: Record<string, unknown>,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    let stored = false
    try {
      const result = await this.service.submit(session.user.id, body, file)
      stored = result.stored
      return result.receipt
    } finally {
      if (file && !stored) await unlink(file.path)
    }
  }
}

@Module({
  controllers: [AuditionsController, ReviewsController, ScriptsController],
  providers: [AuditionsService],
})
export class AuditionsModule {}
