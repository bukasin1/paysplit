import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

/** A positive amount in kobo. */
export const kobo = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER)
  .meta({ description: 'Kobo (₦1 = 100)', example: 500_000 });

/** Validates a client-supplied Idempotency-Key header (unique per click; retries reuse it). */
export function idempotencyKey(key: string | undefined): string {
  if (!key || !/^[\w-]{8,100}$/.test(key)) {
    throw new BadRequestException('Send an Idempotency-Key header (8-100 letters, digits, - or _)');
  }
  return key;
}

/** Postgres unique-constraint violation, whether or not the driver error is wrapped. */
export function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === '23505' || e?.cause?.code === '23505';
}
