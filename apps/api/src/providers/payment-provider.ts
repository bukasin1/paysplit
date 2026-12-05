// Port for the payments provider (virtual accounts, bank lookup, payouts, webhooks).
// Core code depends on this interface only; adapters live next to it.

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export interface Bank {
  code: string;
  name: string;
}

export interface CreateSalaryAccountInput {
  /** Our stable reference for the account (one per user). */
  reference: string;
  accountName: string;
  customerName: string;
  customerEmail: string;
  bvn?: string;
  nin?: string;
}

export interface SalaryAccountDetails {
  providerReference: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  bankCode?: string;
}

export interface TransferInput {
  /** Idempotency key: retrying with the same reference never pays twice. */
  reference: string;
  amount: number;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  narration: string;
}

export type ProviderTransferStatus = 'pending' | 'successful' | 'failed' | 'reversed' | 'not_found';

export interface TransferResult {
  status: ProviderTransferStatus;
  providerReference?: string;
  failureReason?: string;
}

/** Provider webhooks, normalised. */
export type PaymentEvent =
  | {
      type: 'salary_received';
      /** Unique per event; used to deduplicate deliveries. */
      eventKey: string;
      providerReference: string;
      accountReference: string;
      amount: number;
      senderName?: string;
      narration?: string;
      paidAt: Date;
    }
  | {
      type: 'transfer_updated';
      eventKey: string;
      reference: string;
      status: Exclude<ProviderTransferStatus, 'not_found'>;
      failureReason?: string;
    };

export interface PaymentProvider {
  readonly name: string;
  listBanks(): Promise<Bank[]>;
  /** The account holder's name, or null when the account does not exist. */
  resolveAccount(bankCode: string, accountNumber: string): Promise<string | null>;
  createSalaryAccount(input: CreateSalaryAccountInput): Promise<SalaryAccountDetails>;
  initiateTransfer(input: TransferInput): Promise<TransferResult>;
  /** Source of truth for uncertain transfers; always checked before a retry. */
  getTransfer(reference: string): Promise<TransferResult>;
  /**
   * Sandbox only: a salary-received webhook for the given salary account, signed exactly as the
   * provider signs it, so test pay-ins run through the real webhook path. Null against a live provider.
   */
  simulateSalaryWebhook(input: TestPayinInput): SignedWebhook | null;
  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): boolean;
  /** Null for events PaySplit does not handle. */
  parseWebhook(payload: unknown): PaymentEvent | null;
}

export interface TestPayinInput {
  accountReference: string;
  /** Kobo. */
  amount: number;
  senderName: string;
  narration: string;
}

export interface SignedWebhook {
  rawBody: Buffer;
  headers: Record<string, string>;
  providerReference: string;
}
