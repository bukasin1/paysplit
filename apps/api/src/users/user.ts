import type { KycStatus, Role } from '../database/schema.js';

/** The signed-in principal. Never carries the password hash. */
export interface User {
  id: string;
  email: string;
  emailVerified: boolean;
  roles: Role[];
  firstName: string;
  lastName: string;
  /** ISO 3166-1 alpha-2; picks the KYC region. Null until onboarding. */
  country: string | null;
  kycStatus: KycStatus;
  onboarded: boolean;
  disabled: boolean;
}

export const normalizeEmail = (email: string) => email.trim().normalize('NFC').toLowerCase();
