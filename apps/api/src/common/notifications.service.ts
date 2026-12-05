import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { actionEmail } from '../auth/auth.emails.js';
import type { Env } from '../config/env.js';
import type { Database } from '../database/database.js';
import { notifications, users } from '../database/schema.js';
import { EMAIL_PROVIDER, type EmailProvider } from '../providers/email-provider.js';

export interface NotificationInput {
  type: string;
  title: string;
  body: string;
  /** Web app path the notification opens, e.g. "/transactions". */
  link?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async list(userId: string) {
    const [items, [{ unread }]] = await Promise.all([
      this.db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt))
        .limit(50),
      this.db
        .select({ unread: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
    ]);
    return { items, unread };
  }

  /** Marks one notification, or all of them, as read. */
  async markRead(userId: string, id?: string): Promise<void> {
    await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(eq(notifications.userId, userId), isNull(notifications.readAt), id ? eq(notifications.id, id) : undefined),
      );
  }

  /** In-app and/or email, per the user's preferences. Never throws: a failed email must not undo a money movement. */
  async notify(userId: string, input: NotificationInput): Promise<void> {
    try {
      const [user] = await this.db
        .select({
          email: users.email,
          preferences: users.notificationPreferences,
        })
        .from(users)
        .where(eq(users.id, userId));
      if (!user) return;
      if (user.preferences.inApp) await this.db.insert(notifications).values({ userId, ...input });
      if (user.preferences.email) {
        const url = `${this.config.get('APP_URL', { infer: true })}${input.link ?? '/dashboard'}`;
        await this.email.send({
          to: user.email,
          ...actionEmail({
            subject: input.title,
            intro: input.body,
            action: 'Open PaySplit',
            url,
            outro: 'You can choose which emails you get in Settings.',
          }),
        });
      }
    } catch (error) {
      this.logger.warn(`Notification ${input.type} for ${userId} failed: ${(error as Error).message}`);
    }
  }
}
