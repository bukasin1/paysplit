import type {
  Beneficiary,
  KycStatus,
  RuleList,
  SalaryAccount,
  SplitRun,
  SplitRunDetail,
  SplitRunStatus,
  TransferStatus,
  Wallet,
} from './types';

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminUserRow extends Person {
  phone: string | null;
  country: string | null;
  emailVerified: boolean;
  kycStatus: KycStatus;
  disabledAt: string | null;
  createdAt: string;
  monthlySalary: number | null;
  expectedPayDay: number | null;
  accountNumber: string | null;
  bankName: string | null;
  salaryAccountStatus: string | null;
  totalSalary: number;
  testPayinBlocker: string | null;
}

export interface AdminPayin {
  id: string;
  amount: number;
  providerReference: string;
  senderName: string | null;
  narration: string | null;
  paidAt: string | null;
  createdAt: string;
  user: Person;
  runId: string | null;
  runStatus: SplitRunStatus | null;
  allocatedAmount: number | null;
  remainderAmount: number | null;
  isTest: boolean;
}

export interface AdminUserDetail extends Person {
  phone: string | null;
  country: string | null;
  employerName: string | null;
  monthlySalary: number | null;
  expectedPayDay: number | null;
  emailVerified: boolean;
  kycStatus: KycStatus;
  disabledAt: string | null;
  createdAt: string;
  testPayinBlocker: string | null;
  kyc: {
    id: string;
    idType: 'bvn' | 'nin' | null;
    idNumberMasked: string | null;
    provider: string;
    status: KycStatus;
    step: string;
    matchedName: string | null;
    failureReason: string | null;
    createdAt: string;
  }[];
  salaryAccount: SalaryAccount | null;
  wallets: { items: Wallet[]; totalBalance: number };
  beneficiaries: Beneficiary[];
  rules: RuleList;
  payins: AdminPayin[];
  runs: SplitRun[];
}

export interface Overview {
  users: { total: number; verified: number; pendingVerification: number };
  salary: { total: number; count: number; recipients: number };
  recentUsers: AdminUserRow[];
  recentPayins: AdminPayin[];
}

export type TestPayinStatus = 'submitted' | 'confirmed' | SplitRunStatus;

export interface TestPayin {
  id: string;
  amount: number;
  narration: string | null;
  providerReference: string;
  createdAt: string;
  user: Person;
  admin: Omit<Person, 'email'>;
  payinId: string | null;
  confirmedAmount: number | null;
  runId: string | null;
  runStatus: SplitRunStatus | null;
  status: TestPayinStatus;
  run?: SplitRunDetail | null;
}

export interface AdminTransfer {
  transfer: {
    id: string;
    reference: string;
    providerReference: string | null;
    amount: number;
    status: TransferStatus;
    failureReason: string | null;
    createdAt: string;
  };
  user: Person;
  beneficiary: { accountName: string; bankName: string; accountNumber: string };
}

export interface AuditEntry {
  log: {
    id: string;
    actorRole: string;
    action: string;
    targetType: string | null;
    targetId: string | null;
    metadata: Record<string, unknown> | null;
    ip: string | null;
    createdAt: string;
  };
  actor: Omit<Person, 'id'> | null;
}
