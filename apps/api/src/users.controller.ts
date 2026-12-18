import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Post,
} from "@nestjs/common";
import { Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { isAdmin } from "./auth";
import { Users } from "./users";

function admin(session: UserSession) {
  if (!isAdmin(session.user.id)) throw new ForbiddenException();
}

@Controller("users")
export class UsersController {
  constructor(private readonly users: Users) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Session() s: UserSession) {
    admin(s);
    return this.users.list();
  }

  @Post()
  invite(@Session() s: UserSession, @Body() body: Record<string, unknown>) {
    admin(s);
    return this.users.invite(body);
  }

  @Post(":id/reset-password")
  reset(@Session() s: UserSession, @Param("id") id: string) {
    admin(s);
    return this.users.reset(id);
  }
}
