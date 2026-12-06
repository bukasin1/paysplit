import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export * from './auth.schema.js';

// Money is always integer minor units (kobo). `mode: 'number'` is safe up to 2^53 kobo.
const money = () => bigint({ mode: 'number' });
const at = () => timestamp({ withTimezone: true, mode: 'date' });
const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => at().notNull().defaultNow();
const updatedAt = () =>
  at()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export type Role = 'customer' | 'admin';
export type KycStatus =
  | 'not_started'
  | 'in_progress'
  | 'pending_review'
  | 'action_required'
  | 'approved'
  | 'rejected'
  | 'reverification_required';

export interface NotificationPreferences {
  email: boolean;
  inApp: boolean;
}

export const users = pgTable('users', {
  id: id(),
  email: text().notNull().unique(),
  passwordHash: text(),
  emailVerified: boolean().notNull().default(false),
  role: text().$type<Role>().notNull().default('customer'),
  firstName: text().notNull(),
  lastName: text().notNull(),
  country: text(),
  phone: text(),
  kycStatus: text().$type<KycStatus>().notNull().default('not_started'),
  employerName: text(),
  monthlySalary: money(),
  expectedPayDay: integer(),
  onboardedAt: at(),
  notificationPreferences: jsonb().$type<NotificationPreferences>().notNull().default({ email: true, inApp: true }),
  disabledAt: at(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const kycVerifications = pgTable(
  'kyc_verifications',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    /** `document` for hosted checks, where the user picks the ID on the provider's page. */
    idType: text().$type<'bvn' | 'nin' | 'document'>().notNull(),
    idNumberMasked: text(),
    provider: text().notNull(),
    providerReference: text(),
    status: text().$type<KycStatus>().notNull(),
    step: text().$type<'identity' | 'liveness' | 'hosted' | 'done'>().notNull(),
    matchedName: text(),
    failureReason: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

export const salaryAccounts = pgTable('salary_accounts', {
  id: id(),
  userId: uuid()
    .notNull()
    .unique()
    .references(() => users.id),
  provider: text().notNull(),
  providerReference: text().notNull().unique(),
  accountNumber: text().notNull(),
  accountName: text().notNull(),
  bankName: text().notNull(),
  bankCode: text(),
  currency: text().notNull().default('NGN'),
  status: text().$type<'active' | 'pending' | 'failed'>().notNull(),
  createdAt: createdAt(),
});

export const wallets = pgTable(
  'wallets',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    name: text().notNull(),
    category: text().notNull(),
    description: text(),
    color: text(),
    targetAmount: money(),
    currency: text().notNull().default('NGN'),
    archivedAt: at(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId)],
);

export const beneficiaries = pgTable(
  'beneficiaries',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    accountName: text().notNull(),
    accountNumber: text().notNull(),
    bankCode: text().notNull(),
    bankName: text().notNull(),
    nickname: text(),
    category: text().notNull(),
    narration: text(),
    archivedAt: at(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId)],
);

export type RuleMethod = 'fixed' | 'percentage';

export const splitRules = pgTable(
  'split_rules',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    walletId: uuid().references(() => wallets.id),
    beneficiaryId: uuid().references(() => beneficiaries.id),
    name: text(),
    method: text().$type<RuleMethod>().notNull(),
    // Fixed: amount in kobo. Percentage: basis points (1% = 100).
    value: money().notNull(),
    priority: integer().notNull(),
    active: boolean().notNull().default(true),
    deletedAt: at(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index().on(t.userId),
    uniqueIndex()
      .on(t.walletId)
      .where(sql`${t.deletedAt} is null`),
    uniqueIndex()
      .on(t.beneficiaryId)
      .where(sql`${t.deletedAt} is null`),
    check('split_rules_one_destination', sql`num_nonnulls(${t.walletId}, ${t.beneficiaryId}) = 1`),
    check('split_rules_priority', sql`${t.priority} between 1 and 10`),
    check('split_rules_value', sql`${t.value} > 0`),
  ],
);

export const payins = pgTable(
  'payins',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    salaryAccountId: uuid()
      .notNull()
      .references(() => salaryAccounts.id),
    provider: text().notNull(),
    providerReference: text().notNull(),
    amount: money().notNull(),
    currency: text().notNull().default('NGN'),
    senderName: text(),
    narration: text(),
    paidAt: at().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex().on(t.provider, t.providerReference), index().on(t.userId, t.createdAt)],
);

export type SplitRunStatus = 'pending' | 'successful' | 'partially_completed' | 'failed';

export const splitRuns = pgTable(
  'split_runs',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    payinId: uuid().references(() => payins.id),
    trigger: text().$type<'automatic' | 'manual'>().notNull(),
    // Manual runs are deduplicated by the client's Idempotency-Key.
    idempotencyKey: text().notNull().unique(),
    status: text().$type<SplitRunStatus>().notNull(),
    baseAmount: money().notNull(),
    availableAmount: money().notNull(),
    allocatedAmount: money().notNull(),
    remainderAmount: money().notNull(),
    createdAt: createdAt(),
    completedAt: at(),
  },
  (t) => [index().on(t.userId, t.createdAt), uniqueIndex().on(t.payinId)],
);

export type SplitItemStatus = 'completed' | 'pending' | 'failed' | 'skipped';

export interface RuleSnapshot {
  method: RuleMethod;
  value: number;
  priority: number;
  destinationName: string;
}

export const splitItems = pgTable(
  'split_items',
  {
    id: id(),
    runId: uuid()
      .notNull()
      .references(() => splitRuns.id),
    ruleId: uuid()
      .notNull()
      .references(() => splitRules.id),
    walletId: uuid().references(() => wallets.id),
    beneficiaryId: uuid().references(() => beneficiaries.id),
    rule: jsonb().$type<RuleSnapshot>().notNull(),
    requestedAmount: money().notNull(),
    amount: money().notNull(),
    status: text().$type<SplitItemStatus>().notNull(),
    reason: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.runId), index().on(t.walletId), index().on(t.beneficiaryId)],
);

export type TransferStatus = 'pending' | 'successful' | 'failed' | 'reversed';

export const transfers = pgTable(
  'transfers',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    beneficiaryId: uuid()
      .notNull()
      .references(() => beneficiaries.id),
    splitItemId: uuid().references(() => splitItems.id),
    // Our idempotency key, sent to the provider as the transfer reference.
    reference: text().notNull().unique(),
    provider: text().notNull(),
    providerReference: text(),
    amount: money().notNull(),
    currency: text().notNull().default('NGN'),
    narration: text(),
    status: text().$type<TransferStatus>().notNull(),
    failureReason: text(),
    attempts: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId, t.createdAt), index().on(t.status)],
);

// Double-entry ledger. Entries are append-only; balances are sums of entries.
export type LedgerAccountType = 'salary' | 'wallet' | 'in_transit' | 'external';

export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: id(),
    userId: uuid().references(() => users.id),
    walletId: uuid().references(() => wallets.id),
    type: text().$type<LedgerAccountType>().notNull(),
    currency: text().notNull().default('NGN'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex().on(t.walletId),
    uniqueIndex()
      .on(t.userId, t.type)
      .where(sql`${t.walletId} is null`),
  ],
);

export type LedgerTransactionType =
  | 'salary_payin'
  | 'wallet_allocation'
  | 'transfer_out'
  | 'transfer_settled'
  | 'transfer_reversed'
  | 'wallet_withdrawal';

export const ledgerTransactions = pgTable(
  'ledger_transactions',
  {
    id: id(),
    userId: uuid().references(() => users.id),
    type: text().$type<LedgerTransactionType>().notNull(),
    // Natural key of the movement (e.g. "payin:<id>"): posting twice is a no-op.
    reference: text().notNull().unique(),
    description: text().notNull(),
    payinId: uuid().references(() => payins.id),
    splitItemId: uuid().references(() => splitItems.id),
    transferId: uuid().references(() => transfers.id),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: id(),
    transactionId: uuid()
      .notNull()
      .references(() => ledgerTransactions.id),
    accountId: uuid()
      .notNull()
      .references(() => ledgerAccounts.id),
    // Signed: positive increases the account's balance, negative decreases it.
    amount: money().notNull(),
    currency: text().notNull().default('NGN'),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.accountId), index().on(t.transactionId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    type: text().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    link: text(),
    readAt: at(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: id(),
    actorId: uuid().references(() => users.id),
    actorRole: text().notNull(),
    action: text().notNull(),
    targetType: text(),
    targetId: text(),
    metadata: jsonb().$type<Record<string, unknown>>(),
    ip: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.createdAt), index().on(t.actorId)],
);

export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: id(),
    provider: text().notNull(),
    eventKey: text().notNull(),
    eventType: text().notNull(),
    payload: jsonb().notNull(),
    status: text().$type<'received' | 'processed' | 'ignored' | 'failed'>().notNull(),
    error: text(),
    createdAt: createdAt(),
    processedAt: at(),
  },
  (t) => [uniqueIndex().on(t.provider, t.eventKey)],
);

export const appSettings = pgTable('app_settings', {
  key: text().primaryKey(),
  value: jsonb().notNull(),
  updatedBy: uuid().references(() => users.id),
  updatedAt: updatedAt(),
});

/** Admin-initiated sandbox salary payments, matched to their pay-in by provider reference. */
export const testPayins = pgTable(
  'test_payins',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    adminId: uuid()
      .notNull()
      .references(() => users.id),
    amount: money().notNull(),
    providerReference: text().notNull().unique(),
    narration: text(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.createdAt)],
);
