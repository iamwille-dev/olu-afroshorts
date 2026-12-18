import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Post,
} from '@nestjs/common'
import { Session, type UserSession } from '@thallesp/nestjs-better-auth'
import { isAdmin, isEditor, isReviewer } from '../auth'
import { AuditionsService } from './auditions.service'
import type { Body as Input } from './scripts'

function identify(session: UserSession) {
  const id = session.user.id
  if (isAdmin(id)) return { id, role: 'admin' } as const
  if (isEditor(id)) return { id, role: 'editor' } as const
  if (isReviewer(id)) return { id, role: 'reviewer' } as const
  throw new ForbiddenException()
}

@Controller('scripts')
export class ScriptsController {
  constructor(private readonly service: AuditionsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Session() s: UserSession) {
    return this.service.scripts.list(identify(s))
  }
  @Post()
  create(@Session() s: UserSession, @Body() body: Input) {
    return this.service.scripts.create(identify(s), body)
  }
  @Post('languages')
  cloneLanguage(@Session() s: UserSession, @Body() body: Input) {
    return this.service.scripts.cloneLanguage(identify(s), body)
  }
  @Post(':id')
  save(
    @Session() s: UserSession,
    @Param('id') id: string,
    @Body() body: Input,
  ) {
    return this.service.scripts.update(identify(s), id, body)
  }
  @Post(':id/:action')
  act(
    @Session() s: UserSession,
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: Input,
  ) {
    return this.service.scripts.update(identify(s), id, body, action)
  }
}
