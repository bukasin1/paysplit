import type { IdentityRecord } from '../providers/kyc-provider.js';

const words = (name?: string) =>
  (name ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z\s-]/g, '')
    .split(/[\s-]+/)
    .filter(Boolean);

/** Every word of the account's first and last name appears on the ID record (any order, accents ignored). */
export function namesMatch(record: IdentityRecord, user: { firstName: string; lastName: string }): boolean {
  const onRecord = new Set([...words(record.firstName), ...words(record.middleName), ...words(record.lastName)]);
  const given = [...words(user.firstName), ...words(user.lastName)];
  return given.length > 0 && given.every((word) => onRecord.has(word));
}

/** 22222222222 -> 222*****222 */
export const maskId = (idNumber: string) => `${idNumber.slice(0, 3)}*****${idNumber.slice(-3)}`;
