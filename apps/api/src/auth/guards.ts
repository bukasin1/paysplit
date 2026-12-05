import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { User } from '../users/user.js';

/** Set on the request by the global authentication guard, which runs first. */
function userOf(context: ExecutionContext): User {
  const user = context.switchToHttp().getRequest<{ user?: User }>().user;
  if (!user) throw new UnauthorizedException();
  return user;
}

/** `@UseGuards(AdminGuard)`: only admins. Runs after the global authentication guard. */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (!userOf(context).roles.includes('admin')) throw new ForbiddenException('Admins only');
    return true;
  }
}

/** `@UseGuards(CustomerGuard)`: customers with a verified email (onboarding, KYC). */
@Injectable()
export class CustomerGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    this.check(userOf(context));
    return true;
  }

  protected check(user: User) {
    if (!user.roles.includes('customer')) throw new ForbiddenException('Customers only');
    if (!user.emailVerified)
      throw new ForbiddenException({
        error: 'email_unverified',
        message: 'Verify your email first',
      });
  }
}

/**
 * `@UseGuards(VerifiedCustomerGuard)`: money movement also needs approved KYC.
 * Enforced on the backend whatever the UI shows.
 */
@Injectable()
export class VerifiedCustomerGuard extends CustomerGuard {
  protected override check(user: User) {
    super.check(user);
    if (user.kycStatus !== 'approved') {
      throw new ForbiddenException({
        error: 'kyc_required',
        message: 'Complete identity verification first',
      });
    }
  }
}
