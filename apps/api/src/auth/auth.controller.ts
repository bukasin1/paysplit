import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CurrentUser,
  EmailVerificationService,
  PasswordResetService,
  Public,
  SignInService,
} from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { hours, minutes, SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Role } from '../database/schema.js';
import type { User } from '../users/user.js';
import { CredentialsService } from './auth.providers.js';
import {
  accountEmail,
  type EmailDto,
  emailSchema,
  type ResetPasswordDto,
  resetPasswordSchema,
  type SignInDto,
  signInSchema,
  type SignUpDto,
  signUpSchema,
  type TokenDto,
  tokenSchema,
} from './auth.schemas.js';

const signInLimits = {
  default: { limit: 30, ttl: minutes(15) },
  account: { limit: 5, ttl: minutes(15) },
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly signInService: SignInService,
    private readonly emailVerification: EmailVerificationService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Public()
  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @Post('sign-up')
  async signUp(@Body({ schema: signUpSchema }) body: SignUpDto) {
    const { confirmPassword: _, ...input } = body;
    const user = await this.credentials.register(input);
    await this.signInService.signIn(user.id, { method: 'password' });
    await this.emailVerification.send(user);
    return user;
  }

  @Public()
  @Throttle(signInLimits)
  @Post('sign-in')
  @HttpCode(200)
  signIn(@Body({ schema: signInSchema }) body: SignInDto) {
    return this.signInAs('customer', body);
  }

  /** Separate entry point for the admin console; customers cannot sign in here and vice versa. */
  @Public()
  @Throttle(signInLimits)
  @Post('admin/sign-in')
  @HttpCode(200)
  adminSignIn(@Body({ schema: signInSchema }) body: SignInDto) {
    return this.signInAs('admin', body);
  }

  @Post('sign-out')
  @HttpCode(204)
  async signOut() {
    await this.signInService.signOut();
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    return user;
  }

  /** Called by the web page the email link opens (POST, so mail scanners can't spend the token). */
  @Public()
  @Post('email/verify')
  @HttpCode(200)
  async verifyEmail(@Body({ schema: tokenSchema }) body: TokenDto) {
    const verified = await this.emailVerification.verify(body.token);
    if (!verified) throw new BadRequestException('This link is invalid or has expired');
    return { email: verified.email, emailVerified: true };
  }

  @Throttle({ default: { limit: 3, ttl: minutes(15) } })
  @Post('email/resend')
  @HttpCode(202)
  async resendVerification(@CurrentUser() user: User) {
    if (user.emailVerified) throw new ConflictException('Email address already verified');
    await this.emailVerification.send(user);
  }

  /** Same answer, as fast, whether or not the address has an account. */
  @Public()
  @Throttle({
    default: { limit: 10, ttl: minutes(15) },
    account: { limit: 3, ttl: minutes(15), getTracker: accountEmail },
  })
  @Post('password/forgot')
  @HttpCode(202)
  forgotPassword(@Body({ schema: emailSchema }) body: EmailDto) {
    this.passwordReset.request(body.email);
  }

  /** Stores the new password and signs the user out everywhere else. */
  @Public()
  @Post('password/reset')
  @HttpCode(200)
  async resetPassword(@Body({ schema: resetPasswordSchema }) body: ResetPasswordDto) {
    const result = await this.passwordReset.reset(body.token, body.password);
    if (!result) throw new BadRequestException('This link is invalid or has expired');
    return { reset: true };
  }

  private async signInAs(role: Role, body: SignInDto) {
    const user = await this.credentials.verify(body.email, body.password);
    if (!user) throw new UnauthorizedException('Invalid email or password');
    if (!user.roles.includes(role)) {
      throw new ForbiddenException(role === 'admin' ? 'Not an admin account' : 'Use the admin console to sign in');
    }
    await this.signInService.signIn(user.id, { method: 'password' });
    return user;
  }
}
