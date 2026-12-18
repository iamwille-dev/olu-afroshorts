import 'reflect-metadata';
import { Users } from './users';
import { UsersController } from './users.controller';
import type { Request } from 'express';
import { AuditionsModule } from './auditions/auditions.module';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  AllowAnonymous,
  AuthModule,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { initAuth, port, trustedOrigins } from './auth';

@Controller()
class ApiController {
  @Get('health')
  @AllowAnonymous()
  health() {
    return { ok: true };
  }

  @Get('me')
  me(@Session() session: UserSession) {
    const { id, email, name } = session.user;
    return { id, email, name };
  }
}

async function bootstrap() {
  const { auth, users } = await initAuth();
  @Module({
    imports: [
      AuditionsModule,
      AuthModule.forRoot({ auth, bodyParser: { json: { limit: '300kb' } } }),
    ],
    providers: [{ provide: Users, useValue: users }],
    controllers: [ApiController, UsersController],
  })
  class AppModule {}
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.setGlobalPrefix('api/v1');
  // Better Auth validates its own endpoints. Enforce the app's exact origin
  // on cookie-authenticated writes to the Nest controllers too.
  const origins = new Set([
    ...trustedOrigins,
    'olu://',
    new URL(auth.options.baseURL).origin,
  ]);
  app.useGlobalGuards({
    canActivate(context) {
      const { method, headers } = context.switchToHttp().getRequest<Request>();
      if (!headers.cookie || ['GET', 'HEAD', 'OPTIONS'].includes(method))
        return true;
      return origins.has(headers.origin ?? '');
    },
  });
  app.enableShutdownHooks();
  await app.listen(port, process.env.HOST ?? '127.0.0.1');
  process.send?.({ url: await app.getUrl() });
}
void bootstrap();
