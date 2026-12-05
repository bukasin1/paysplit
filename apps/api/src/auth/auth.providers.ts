import { ConflictException, Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthenticationRegistry,
  EmailVerificationHandler,
  type EmailVerificationLink,
  PasswordHasher,
  PasswordResetHandler,
  type PasswordResetLink,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import type { Env } from '../config/env.js';
import { EMAIL_PROVIDER, type EmailProvider } from '../providers/email-provider.js';
import type { User } from '../users/user.js';
import { UsersRepository } from '../users/users.repository.js';
import { actionEmail } from './auth.emails.js';

/** Reads the session cookie; a deleted or disabled user loses access on the next request. */
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate(session: SessionRecord) {
    const user = await this.users.findById(session.userId);
    return user && !user.disabled ? user : null;
  }
}

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async register(input: { email: string; password: string; firstName: string; lastName: string }): Promise<User> {
    const { password, ...profile } = input;
    if (await this.users.findCredentials(input.email)) {
      throw new ConflictException('An account with this email already exists');
    }
    return this.users.create({
      ...profile,
      passwordHash: await this.hasher.hash(password),
    });
  }

  /** False when the current password is wrong. */
  async changePassword(user: User, current: string, next: string): Promise<boolean> {
    if (!(await this.verify(user.email, current))) return false;
    await this.users.updatePasswordHash(user.id, await this.hasher.hash(next));
    return true;
  }

  /** The user, or null when the email or password is wrong. Constant-time for unknown emails. */
  async verify(email: string, password: string): Promise<User | null> {
    const found = await this.users.findCredentials(email);
    const valid = await this.hasher.verify(password, found?.passwordHash);
    if (!valid || !found?.passwordHash || found.user.disabled) return null;
    if (this.hasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(found.user.id, await this.hasher.hash(password));
    }
    return found.user;
  }
}

@Injectable()
export class EmailVerificationMailer extends EmailVerificationHandler {
  constructor(
    private readonly users: UsersRepository,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  async send(link: EmailVerificationLink) {
    await this.email.send({
      to: link.email,
      ...actionEmail({
        subject: 'Verify your PaySplit email',
        intro: 'Confirm your email address to finish setting up your PaySplit account.',
        action: 'Verify email',
        url: link.url,
        outro: "This link expires in 24 hours. If you didn't create an account, ignore this email.",
      }),
    });
  }

  markVerified(userId: string, email: string) {
    return this.users.markEmailVerified(userId, email);
  }
}

@Injectable()
export class PasswordResetMailer extends PasswordResetHandler {
  constructor(
    private readonly users: UsersRepository,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  async findUser(email: string) {
    const found = await this.users.findCredentials(email);
    return (
      found && {
        id: found.user.id,
        email: found.user.email,
        passwordHash: found.passwordHash,
      }
    );
  }

  async send(link: PasswordResetLink) {
    await this.email.send({
      to: link.email,
      ...actionEmail({
        subject: 'Reset your PaySplit password',
        intro: 'Someone asked to reset the password of your PaySplit account.',
        action: 'Choose a new password',
        url: link.url,
        outro: "The link works once, for an hour. If it wasn't you, ignore this email.",
      }),
    });
  }

  updatePassword(userId: string, passwordHash: string) {
    return this.users.updatePasswordHash(userId, passwordHash);
  }
}

/** Creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD at startup. */
@Injectable()
export class AdminSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminSeeder.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap() {
    const email = this.config.get('ADMIN_EMAIL', { infer: true });
    const password = this.config.get('ADMIN_PASSWORD', { infer: true });
    if (!email || !password) return;
    await this.users.upsertAdmin(email, await this.hasher.hash(password));
    this.logger.log(`Admin account ready: ${email}`);
  }
}
