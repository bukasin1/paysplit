import type { User } from '../users/user.js';

// Tells @nestjs/authentication our user type, so CurrentUser/AuthenticationContext are typed.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
  }
}
