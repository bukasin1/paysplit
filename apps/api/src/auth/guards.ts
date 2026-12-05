import { type CanActivate, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import type { User } from '../users/user.js';

/** `@UseGuards(AdminGuard)`: only admins. Runs after the global authentication guard. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly auth: AuthenticationContext) {}

  canActivate() {
    if (!(this.auth.requireUser() as User).roles.includes('admin')) throw new ForbiddenException('Admins only');
    return true;
  }
}

/**
 * `@UseGuards(VerifiedCustomerGuard)`: money movement needs a verified email and approved KYC.
 * Enforced on the backend whatever the UI shows.
 */
@Injectable()
export class VerifiedCustomerGuard implements CanActivate {
  constructor(private readonly auth: AuthenticationContext) {}

  canActivate() {
    const user = this.auth.requireUser() as User;
    if (!user.roles.includes('customer')) throw new ForbiddenException('Customers only');
    if (!user.emailVerified) throw new ForbiddenException({ error: 'email_unverified', message: 'Verify your email first' });
    if (user.kycStatus !== 'approved') {
      throw new ForbiddenException({ error: 'kyc_required', message: 'Complete identity verification first' });
    }
    return true;
  }
}
