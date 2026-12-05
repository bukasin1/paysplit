import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { CustomerGuard } from '../auth/guards.js';
import { NotificationsService } from '../common/notifications.service.js';
import type { User } from '../users/user.js';

@ApiTags('notifications')
@UseGuards(CustomerGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** Latest 50, plus the unread count for the bell badge. */
  @Get()
  list(@CurrentUser() user: User) {
    return this.notifications.list(user.id);
  }

  @Post('read-all')
  @HttpCode(204)
  readAll(@CurrentUser() user: User) {
    return this.notifications.markRead(user.id);
  }

  @Post(':id/read')
  @HttpCode(204)
  read(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(user.id, id);
  }
}
