import { z } from 'zod';

// Response bodies, for the OpenAPI document only (nothing is validated against them at runtime).
// Money is always an integer in kobo (₦1 = 100 kobo); timestamps are ISO 8601 strings.

const id = z.uuid();
const timestamp = z.iso.datetime({ offset: true });
const money = z.number().int().meta({ description: 'Kobo (₦1 = 100)', example: 25_000_000 });
const nullable = <T extends z.ZodType>(schema: T) => schema.nullable();

const kycStatus = z.enum([
  'not_started',
  'in_progress',
  'pending_review',
  'action_required',
  'approved',
  'rejected',
  'reverification_required',
]);
const runStatus = z.enum(['pending', 'successful', 'partially_completed', 'failed']);
const transferStatus = z.enum(['pending', 'successful', 'failed', 'reversed']);
const ruleMethod = z.enum(['fixed', 'percentage']);
const ledgerType = z.enum([
  'salary_payin',
  'wallet_allocation',
  'transfer_out',
  'transfer_settled',
  'transfer_reversed',
  'wallet_withdrawal',
]);
const ruleValue = z.number().int().meta({ description: 'Fixed: kobo. Percentage: basis points (10000 = 100%)' });
const person = z.object({ id, firstName: z.string(), lastName: z.string(), email: z.email() });
const paged = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), total: z.number().int(), page: z.number().int(), pageSize: z.number().int() });

// --- Account ---------------------------------------------------------------------------------------

export const userResponse = z
  .object({
    id,
    email: z.email(),
    emailVerified: z.boolean(),
    roles: z.array(z.enum(['customer', 'admin'])),
    firstName: z.string(),
    lastName: z.string(),
    country: nullable(z.string()).meta({ description: 'ISO 3166-1 alpha-2; picks the KYC provider' }),
    kycStatus,
    onboarded: z.boolean(),
    disabled: z.boolean(),
  })
  .meta({ id: 'User' });

export const preferencesResponse = z.object({ email: z.boolean(), inApp: z.boolean() }).meta({ id: 'Preferences' });

export const profileResponse = userResponse
  .extend({
    phone: nullable(z.string()),
    employerName: nullable(z.string()),
    monthlySalary: nullable(money),
    expectedPayDay: nullable(z.number().int().min(1).max(31)),
    notificationPreferences: preferencesResponse,
    createdAt: timestamp,
  })
  .meta({ id: 'Profile' });

export const emailVerifiedResponse = z.object({ email: z.email(), emailVerified: z.literal(true) });
export const passwordResetResponse = z.object({ reset: z.literal(true) });
export const passwordChangedResponse = z.object({ changed: z.literal(true) });

// --- Salary account and KYC ------------------------------------------------------------------------

const salaryAccountFields = z.object({
  id,
  userId: id,
  provider: z.string().meta({ example: 'monnify' }),
  providerReference: z.string(),
  accountNumber: z.string().meta({ example: '6000123456' }),
  accountName: z.string(),
  bankName: z.string(),
  bankCode: nullable(z.string()),
  currency: z.string().meta({ example: 'NGN' }),
  status: z.enum(['active', 'pending', 'failed']),
  createdAt: timestamp,
});
export const salaryAccountResponse = salaryAccountFields.meta({ id: 'SalaryAccount' });
export const salaryAccountWithBalanceResponse = salaryAccountFields
  .extend({ balance: money })
  .meta({ id: 'SalaryAccountWithBalance' });

export const kycStateResponse = z
  .object({
    status: kycStatus,
    flow: z.enum(['id_number', 'hosted']).meta({
      description: '`id_number`: BVN/NIN then selfie (Nigeria). `hosted`: ID and liveness on the provider page.',
    }),
    provider: z.string().meta({ example: 'dojah' }),
    step: z.enum(['identity', 'liveness', 'hosted', 'done']),
    idType: nullable(z.enum(['bvn', 'nin', 'document'])),
    idNumberMasked: nullable(z.string()).meta({ example: '*******8901' }),
    reason: nullable(z.string()).meta({ description: 'Why the last attempt needs action' }),
  })
  .meta({ id: 'KycState' });

export const kycIdentityResponse = z.object({
  status: kycStatus,
  step: z.enum(['identity', 'liveness']).meta({ description: '`liveness`: send the selfie next' }),
  reason: nullable(z.string()),
});
export const kycSessionResponse = z.object({
  url: z.url().meta({ description: "Send the user to the provider's page" }),
});
export const kycResultResponse = z.object({
  status: kycStatus,
  reason: nullable(z.string()),
  salaryAccount: nullable(salaryAccountResponse).meta({ description: 'Opened when the status is `approved`' }),
});

// --- Wallets ---------------------------------------------------------------------------------------

const walletFields = z.object({
  id,
  userId: id,
  name: z.string().meta({ example: 'Rent' }),
  category: z.string().meta({ example: 'Housing' }),
  description: nullable(z.string()),
  color: nullable(z.string()).meta({ example: '#2563EB' }),
  targetAmount: nullable(money),
  currency: z.string(),
  archivedAt: nullable(timestamp),
  createdAt: timestamp,
  updatedAt: timestamp,
  balance: money,
});
export const walletResponse = walletFields.meta({ id: 'Wallet' });
export const walletListResponse = z
  .object({ items: z.array(walletResponse), totalBalance: money })
  .meta({ id: 'WalletList' });
export const walletDetailResponse = walletFields
  .extend({
    activity: z.array(
      z.object({
        id,
        type: ledgerType,
        description: z.string(),
        amount: money.meta({ description: 'Kobo; negative when money left the wallet' }),
        createdAt: timestamp,
      }),
    ),
  })
  .meta({ id: 'WalletDetail' });

// --- Beneficiaries ---------------------------------------------------------------------------------

export const bankResponse = z
  .object({ code: z.string().meta({ example: '058' }), name: z.string() })
  .meta({ id: 'Bank' });
export const accountLookupResponse = z.object({
  accountName: z.string().meta({ description: 'From the bank, never from the client' }),
  accountNumber: z.string(),
  bankCode: z.string(),
  bankName: z.string(),
});
export const beneficiaryResponse = z
  .object({
    id,
    userId: id,
    accountName: z.string(),
    accountNumber: z.string(),
    bankCode: z.string(),
    bankName: z.string(),
    nickname: nullable(z.string()),
    category: z.string(),
    narration: nullable(z.string()),
    archivedAt: nullable(timestamp),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .meta({ id: 'Beneficiary' });

// --- Rules -----------------------------------------------------------------------------------------

const ruleFields = z.object({
  id,
  userId: id,
  walletId: nullable(id),
  beneficiaryId: nullable(id),
  name: nullable(z.string()),
  method: ruleMethod,
  value: ruleValue,
  priority: z.number().int().min(1).max(10).meta({ description: '1 runs first' }),
  active: z.boolean(),
  deletedAt: nullable(timestamp),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export const ruleResponse = ruleFields.meta({ id: 'Rule' });
export const ruleListResponse = z
  .object({
    items: z.array(
      ruleFields.extend({
        destination: z.object({
          type: z.enum(['wallet', 'beneficiary']),
          id,
          name: z.string(),
          bankName: nullable(z.string()).optional(),
        }),
      }),
    ),
    totalPercentage: z.number().int().meta({ description: 'Active percentage rules, in basis points' }),
    totalFixed: money.meta({ description: 'Active fixed rules, in kobo' }),
  })
  .meta({ id: 'RuleList' });

// --- Splits ----------------------------------------------------------------------------------------

export const splitPreviewResponse = z
  .object({
    availableAmount: money,
    allocatedAmount: money,
    remainderAmount: money.meta({ description: 'Stays in the salary account' }),
    items: z.array(
      z.object({
        ruleId: id,
        destinationType: z.enum(['wallet', 'beneficiary']),
        destinationName: z.string(),
        method: ruleMethod,
        value: ruleValue,
        priority: z.number().int(),
        requestedAmount: money,
        amount: money,
        status: z.enum(['allocated', 'skipped']).meta({ description: '`skipped`: a fixed amount no longer fits' }),
      }),
    ),
  })
  .meta({ id: 'SplitPreview' });

const splitRunFields = z.object({
  id,
  userId: id,
  payinId: nullable(id),
  trigger: z.enum(['automatic', 'manual']),
  idempotencyKey: z.string(),
  status: runStatus,
  baseAmount: money.meta({ description: 'What percentages are taken from' }),
  availableAmount: money,
  allocatedAmount: money,
  remainderAmount: money,
  createdAt: timestamp,
  completedAt: nullable(timestamp),
});
export const splitRunResponse = splitRunFields.meta({ id: 'SplitRun' });
export const splitRunDetailResponse = splitRunFields
  .extend({
    items: z.array(
      z.object({
        id,
        runId: id,
        ruleId: id,
        walletId: nullable(id),
        beneficiaryId: nullable(id),
        rule: z.object({
          method: ruleMethod,
          value: ruleValue,
          priority: z.number().int(),
          destinationName: z.string(),
        }),
        requestedAmount: money,
        amount: money,
        status: z.enum(['completed', 'pending', 'failed', 'skipped']),
        reason: nullable(z.string()),
        createdAt: timestamp,
        updatedAt: timestamp,
        transfer: nullable(
          z.object({ id, reference: z.string(), status: transferStatus, failureReason: nullable(z.string()) }),
        ),
      }),
    ),
  })
  .meta({ id: 'SplitRunDetail' });

// --- Transactions and notifications ----------------------------------------------------------------

const transactionFields = z.object({
  id,
  type: ledgerType,
  reference: z.string(),
  description: z.string(),
  createdAt: timestamp,
  amount: money,
  direction: z.enum(['in', 'out', 'internal']),
  status: z.string().meta({ description: "The transfer's status for `transfer_out`, otherwise `completed`" }),
  payin: nullable(
    z.object({ id, senderName: nullable(z.string()), narration: nullable(z.string()), providerReference: z.string() }),
  ),
  transfer: nullable(
    z.object({
      id,
      reference: z.string(),
      providerReference: nullable(z.string()),
      status: transferStatus,
      failureReason: nullable(z.string()),
      narration: nullable(z.string()),
    }),
  ),
  beneficiary: nullable(
    z.object({
      id,
      accountName: z.string(),
      nickname: nullable(z.string()),
      bankName: z.string(),
      accountNumber: z.string(),
      category: z.string(),
    }),
  ),
  wallet: nullable(z.object({ id, name: z.string(), category: z.string() })),
});
export const transactionResponse = transactionFields.meta({ id: 'Transaction' });
export const transactionPageResponse = z
  .object({
    items: z.array(transactionResponse),
    nextCursor: nullable(z.string()).meta({ description: 'Pass back as `cursor` for the next page; null on the last' }),
  })
  .meta({ id: 'TransactionPage' });
export const transactionDetailResponse = transactionFields
  .extend({
    entries: z.array(
      z.object({
        amount: money.meta({ description: 'Signed kobo: positive increases the account' }),
        account: z.enum(['salary', 'wallet', 'in_transit', 'external']),
        walletName: nullable(z.string()),
      }),
    ),
  })
  .meta({ id: 'TransactionDetail' });

export const notificationListResponse = z.object({
  items: z.array(
    z
      .object({
        id,
        userId: id,
        type: z.string().meta({ example: 'split_completed' }),
        title: z.string(),
        body: z.string(),
        link: nullable(z.string()).meta({ description: 'Web app path to open' }),
        readAt: nullable(timestamp),
        createdAt: timestamp,
      })
      .meta({ id: 'Notification' }),
  ),
  unread: z.number().int(),
});

// --- Admin -----------------------------------------------------------------------------------------

const adminUserRow = person
  .extend({
    phone: nullable(z.string()),
    country: nullable(z.string()),
    emailVerified: z.boolean(),
    kycStatus,
    disabledAt: nullable(timestamp),
    createdAt: timestamp,
    monthlySalary: nullable(money),
    expectedPayDay: nullable(z.number().int()),
    accountNumber: nullable(z.string()),
    bankName: nullable(z.string()),
    salaryAccountStatus: nullable(z.enum(['active', 'pending', 'failed'])),
    totalSalary: money,
    testPayinBlocker: nullable(z.string()).meta({ description: "Why a test pay-in can't be sent; null when it can" }),
  })
  .meta({ id: 'AdminUserRow' });

const adminPayin = z
  .object({
    id,
    amount: money,
    providerReference: z.string(),
    senderName: nullable(z.string()),
    narration: nullable(z.string()),
    paidAt: timestamp,
    createdAt: timestamp,
    user: person,
    runId: nullable(id),
    runStatus: nullable(runStatus),
    allocatedAmount: nullable(money),
    remainderAmount: nullable(money),
    isTest: z.boolean(),
  })
  .meta({ id: 'AdminPayin' });

export const adminOverviewResponse = z.object({
  users: z.object({
    total: z.number().int(),
    verified: z.number().int(),
    pendingVerification: z.number().int(),
  }),
  salary: z.object({ total: money, count: z.number().int(), recipients: z.number().int() }),
  recentUsers: z.array(adminUserRow),
  recentPayins: z.array(adminPayin),
});
export const adminUsersResponse = paged(adminUserRow);
export const adminPayinsResponse = paged(adminPayin);

export const adminUserDetailResponse = person.extend({
  phone: nullable(z.string()),
  country: nullable(z.string()),
  employerName: nullable(z.string()),
  monthlySalary: nullable(money),
  expectedPayDay: nullable(z.number().int()),
  emailVerified: z.boolean(),
  kycStatus,
  disabledAt: nullable(timestamp),
  createdAt: timestamp,
  testPayinBlocker: nullable(z.string()),
  kyc: z.array(
    z.object({
      id,
      userId: id,
      idType: z.enum(['bvn', 'nin', 'document']),
      idNumberMasked: nullable(z.string()),
      provider: z.string(),
      providerReference: nullable(z.string()),
      status: kycStatus,
      step: z.enum(['identity', 'liveness', 'hosted', 'done']),
      matchedName: nullable(z.string()),
      failureReason: nullable(z.string()),
      createdAt: timestamp,
      updatedAt: timestamp,
    }),
  ),
  salaryAccount: nullable(salaryAccountWithBalanceResponse),
  wallets: walletListResponse,
  beneficiaries: z.array(beneficiaryResponse),
  rules: ruleListResponse,
  payins: z.array(adminPayin),
  runs: z.array(splitRunResponse),
});

const testPayin = z.object({
  id,
  amount: money,
  narration: nullable(z.string()),
  providerReference: z.string(),
  createdAt: timestamp,
  user: person,
  admin: person.omit({ email: true }),
  payinId: nullable(id),
  confirmedAmount: nullable(money),
  runId: nullable(id),
  runStatus: nullable(runStatus),
  status: z
    .enum(['submitted', 'confirmed', 'pending', 'successful', 'partially_completed', 'failed'])
    .meta({ description: 'submitted → confirmed (provider event received) → the split run status' }),
});
export const testPayinListResponse = paged(testPayin);
export const testPayinResponse = testPayin.extend({ run: nullable(splitRunDetailResponse) });

export const adminTransfersResponse = paged(
  z.object({
    transfer: z.object({
      id,
      userId: id,
      beneficiaryId: id,
      splitItemId: nullable(id),
      reference: z.string(),
      provider: z.string(),
      providerReference: nullable(z.string()),
      amount: money,
      currency: z.string(),
      narration: nullable(z.string()),
      status: transferStatus,
      failureReason: nullable(z.string()),
      attempts: z.number().int(),
      createdAt: timestamp,
      updatedAt: timestamp,
    }),
    user: person,
    beneficiary: z.object({ accountName: z.string(), bankName: z.string(), accountNumber: z.string() }),
  }),
);
export const reconcileResponse = z.object({ queued: z.literal(true) });

export const auditLogResponse = z.object({
  items: z.array(
    z.object({
      log: z.object({
        id,
        actorId: nullable(id),
        actorRole: z.string(),
        action: z.string().meta({ example: 'rule.created' }),
        targetType: nullable(z.string()),
        targetId: nullable(z.string()),
        metadata: nullable(z.record(z.string(), z.unknown())),
        ip: nullable(z.string()),
        createdAt: timestamp,
      }),
      actor: nullable(person.omit({ id: true })),
    }),
  ),
  page: z.number().int(),
  pageSize: z.number().int(),
});

export const webhookAckResponse = z.object({ received: z.literal(true) });
export const splitRunListResponse = z.array(splitRunResponse);
export const beneficiaryListResponse = z.array(beneficiaryResponse);
export const bankListResponse = z.array(bankResponse);
export const csvResponse = z
  .string()
  .meta({ example: 'Date,Reference,Type,Description,Direction,Amount (NGN),Status' });
