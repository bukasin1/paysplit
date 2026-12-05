import './auth-types.js';
import { Global, Module } from '@nestjs/common';
import { UsersRepository } from '../users/users.repository.js';
import { AuthController } from './auth.controller.js';
import {
  AdminSeeder,
  CredentialsService,
  EmailVerificationMailer,
  PasswordResetMailer,
  SessionAuth,
} from './auth.providers.js';
import { DrizzleAuthenticationStore } from './drizzle-authentication.store.js';
import { AdminGuard, CustomerGuard, VerifiedCustomerGuard } from './guards.js';

@Global()
@Module({
  controllers: [AuthController],
  providers: [
    DrizzleAuthenticationStore,
    UsersRepository,
    SessionAuth,
    CredentialsService,
    EmailVerificationMailer,
    PasswordResetMailer,
    AdminSeeder,
    AdminGuard,
    CustomerGuard,
    VerifiedCustomerGuard,
  ],
  exports: [UsersRepository, AdminGuard, CustomerGuard, VerifiedCustomerGuard],
})
export class AuthModule {}
