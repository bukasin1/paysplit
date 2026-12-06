import type { KycStatus, RuleMethod, SplitRunStatus, TransferStatus } from '@paysplit/shared';

export type { KycStatus, RuleMethod, SplitRunStatus, TransferStatus };

export interface Me {
  id: string;
  email: string;
  emailVerified: boolean;
  roles: ('customer' | 'admin')[];
  firstName: string;
  lastName: string;
  kycStatus: KycStatus;
  onboarded: boolean;
  disabled: boolean;
}

export interface Profile extends Me {
  country: string | null;
  phone: string | null;
  employerName: string | null;
  monthlySalary: number | null;
  expectedPayDay: number | null;
  notificationPreferences: { email: boolean; inApp: boolean } | null;
  createdAt: string;
}

export interface SalaryAccount {
  id: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  status: 'active' | 'pending' | 'failed';
  balance: number;
  createdAt: string;
}

export interface Wallet {
  id: string;
  name: string;
  category: string;
  description: string | null;
  color: string | null;
  targetAmount: number | null;
  balance: number;
  createdAt: string;
}

export interface WalletDetail extends Wallet {
  activity: { id: string; type: LedgerType; description: string; amount: number; createdAt: string }[];
}

export interface Beneficiary {
  id: string;
  accountName: string;
  accountNumber: string;
  bankCode: string;
  bankName: string;
  nickname: string | null;
  category: string;
  narration: string | null;
  createdAt: string;
}

export interface Bank {
  code: string;
  name: string;
}

export interface Rule {
  id: string;
  name: string | null;
  method: RuleMethod;
  value: number;
  priority: number;
  active: boolean;
  walletId: string | null;
  beneficiaryId: string | null;
  createdAt: string;
  updatedAt: string;
  destination: { type: 'wallet' | 'beneficiary'; id: string; name: string; bankName?: string | null };
}

export interface RuleList {
  items: Rule[];
  totalPercentage: number;
  totalFixed: number;
}

export interface SplitPreview {
  availableAmount: number;
  allocatedAmount: number;
  remainderAmount: number;
  items: {
    ruleId: string;
    destinationType: 'wallet' | 'beneficiary';
    destinationName: string;
    method: RuleMethod;
    value: number;
    priority: number;
    requestedAmount: number;
    amount: number;
    status: string;
  }[];
}

export interface SplitRun {
  id: string;
  userId: string;
  payinId: string | null;
  trigger: 'automatic' | 'manual';
  status: SplitRunStatus;
  baseAmount: number;
  availableAmount: number;
  allocatedAmount: number;
  remainderAmount: number;
  createdAt: string;
  completedAt: string | null;
}

export interface SplitRunDetail extends SplitRun {
  items: {
    id: string;
    rule: { method: RuleMethod; value: number; priority: number; destinationName: string };
    walletId: string | null;
    beneficiaryId: string | null;
    requestedAmount: number;
    amount: number;
    status: string;
    reason: string | null;
    transfer: { id: string; reference: string; status: TransferStatus; failureReason: string | null } | null;
  }[];
}

export type LedgerType =
  | 'salary_payin'
  | 'wallet_allocation'
  | 'transfer_out'
  | 'transfer_settled'
  | 'transfer_reversed'
  | 'wallet_withdrawal';

export interface Transaction {
  id: string;
  type: LedgerType;
  reference: string;
  description: string;
  createdAt: string;
  amount: number;
  direction: 'in' | 'out' | 'internal';
  status: string;
  payin: { id: string; senderName: string | null; narration: string | null; providerReference: string } | null;
  transfer: {
    id: string;
    reference: string;
    providerReference: string | null;
    status: TransferStatus;
    failureReason: string | null;
    narration: string | null;
  } | null;
  beneficiary: {
    id: string;
    accountName: string;
    nickname: string | null;
    bankName: string;
    accountNumber: string;
    category: string;
  } | null;
  wallet: { id: string; name: string; category: string } | null;
}

export interface TransactionDetail extends Transaction {
  entries: { amount: number; account: string; walletName: string | null }[];
}

export interface Page<T> {
  items: T[];
  total?: number;
  page?: number;
  pageSize?: number;
  nextCursor?: string | null;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface KycState {
  status: KycStatus;
  /** id_number: BVN/NIN + selfie (Nigeria). hosted: ID document + liveness on the provider's page. */
  flow: 'id_number' | 'hosted';
  provider: string;
  step: 'identity' | 'liveness' | 'hosted' | 'done';
  idType: 'bvn' | 'nin' | 'document' | null;
  idNumberMasked: string | null;
  reason: string | null;
}

export interface KycResult {
  status: KycStatus;
  reason: string | null;
  salaryAccount?: SalaryAccount | null;
}
