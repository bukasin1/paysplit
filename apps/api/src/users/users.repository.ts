import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import { type Database, isUniqueViolation } from '../database/database.js';
import { type Role, users } from '../database/schema.js';
import { normalizeEmail, type User } from './user.js';

type UserRow = typeof users.$inferSelect;

export interface NewUser {
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  role?: Role;
  emailVerified?: boolean;
}

/** Only `User` objects leave this class: password hashes stay inside. */
@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async create(input: NewUser): Promise<User> {
    try {
      const [row] = await this.db
        .insert(users)
        .values({ ...input, email: normalizeEmail(input.email) })
        .returning();
      return toUser(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('An account with this email already exists');
      throw error;
    }
  }

  /** Creates the admin, or resets its password and role if the email exists. */
  async upsertAdmin(email: string, passwordHash: string): Promise<void> {
    await this.db
      .insert(users)
      .values({
        email: normalizeEmail(email),
        passwordHash,
        role: 'admin',
        emailVerified: true,
        firstName: 'PaySplit',
        lastName: 'Admin',
      })
      .onConflictDoUpdate({
        target: users.email,
        set: { passwordHash, role: 'admin', emailVerified: true },
      });
  }

  async findById(id: string): Promise<User | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row ? toUser(row) : null;
  }

  async findCredentials(email: string): Promise<{ user: User; passwordHash: string | null } | null> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, normalizeEmail(email)));
    return row ? { user: toUser(row), passwordHash: row.passwordHash } : null;
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.db.update(users).set({ passwordHash }).where(eq(users.id, id));
  }

  /** Only if `email` is still the user's address: a link sent to an old one verifies nothing. */
  async updateProfile(id: string, profile: { firstName?: string; lastName?: string; phone?: string }): Promise<void> {
    await this.db.update(users).set(profile).where(eq(users.id, id));
  }

  async markEmailVerified(id: string, email: string): Promise<boolean> {
    const rows = await this.db
      .update(users)
      .set({ emailVerified: true })
      .where(and(eq(users.id, id), eq(users.email, normalizeEmail(email))))
      .returning({ id: users.id });
    return rows.length > 0;
  }
}

export const toUser = (row: UserRow): User => ({
  id: row.id,
  email: row.email,
  emailVerified: row.emailVerified,
  roles: [row.role],
  firstName: row.firstName,
  lastName: row.lastName,
  country: row.country,
  kycStatus: row.kycStatus,
  onboarded: row.onboardedAt !== null,
  disabled: row.disabledAt !== null,
});
