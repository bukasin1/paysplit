import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller.js';

/** In-app notification inbox. Sending lives in the global NotificationsService. */
@Module({ controllers: [NotificationsController] })
export class NotificationsModule {}
