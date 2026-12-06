import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  Bank,
  CreateSalaryAccountInput,
  PaymentEvent,
  PaymentProvider,
  ProviderTransferStatus,
  SalaryAccountDetails,
  SignedWebhook,
  TestPayinInput,
  TransferInput,
  TransferResult,
} from '../payment-provider.js';
import { ProviderError } from '../provider-error.js';

export interface PaystackConfig {
  baseUrl: string;
  /** sk_test_... in test mode, sk_live_... in live mode. */
  secretKey: string;
  /** Bank slug for dedicated accounts: "test-bank" in test mode, e.g. "wema-bank" live. */
  dedicatedAccountBank: string;
  /** Webhook signing secret (whsec_...). Without it, the legacy x-paystack-signature is verified. */
  webhookSecret?: string;
}

interface PaystackResponse<T> {
  status: boolean;
  message: string;
  data: T;
  meta?: { next?: string | null };
}

interface PaystackTransfer {
  status: string;
  reference: string;
  transfer_code?: string;
  reason?: string;
  gateway_response?: string | null;
  failures?: unknown;
}

interface PaystackDedicatedAccount {
  account_number: string;
  account_name: string;
  bank: { name: string; slug?: string; id?: number };
}

interface PaystackWebhook {
  event: string;
  data: Record<string, any>;
}

class PaystackError extends ProviderError {
  constructor(
    readonly httpStatus: number,
    readonly body: Partial<PaystackResponse<unknown>>,
  ) {
    super(`Paystack ${httpStatus}: ${body.message ?? 'request failed'}`);
  }
}

const SIGNATURE_TOLERANCE_SECONDS = 300;

// Paystack amounts are already kobo, like PaySplit's.
const STATUS: Record<string, Exclude<ProviderTransferStatus, 'not_found'>> = {
  success: 'successful',
  failed: 'failed',
  abandoned: 'failed',
  blocked: 'failed',
  rejected: 'failed',
  reversed: 'reversed',
};
const toStatus = (status: string) => STATUS[status] ?? 'pending';

/** Paystack (https://paystack.com/docs): dedicated virtual accounts, transfers, bank lookup and webhooks. */
export class PaystackPaymentProvider implements PaymentProvider {
  readonly name = 'paystack';

  constructor(private readonly config: PaystackConfig) {}

  async listBanks(): Promise<Bank[]> {
    const banks = new Map<string, Bank>();
    let next: string | null | undefined;
    do {
      const query = new URLSearchParams({ country: 'nigeria', currency: 'NGN', perPage: '100', use_cursor: 'true' });
      if (next) query.set('next', next);
      const page = await this.send<{ code: string; name: string; active: boolean }[]>('GET', `/bank?${query}`);
      for (const { code, name, active } of page.data) if (active && !banks.has(code)) banks.set(code, { code, name });
      next = page.meta?.next;
    } while (next);
    return [...banks.values()];
  }

  async resolveAccount(bankCode: string, accountNumber: string): Promise<string | null> {
    const query = new URLSearchParams({ account_number: accountNumber, bank_code: bankCode });
    try {
      const account = await this.request<{ account_name: string }>('GET', `/bank/resolve?${query}`);
      return account.account_name || null;
    } catch (error) {
      if (error instanceof PaystackError && error.httpStatus < 500) return null;
      throw error;
    }
  }

  /** The Paystack customer code is the account reference: charge webhooks carry it. */
  async createSalaryAccount(input: CreateSalaryAccountInput): Promise<SalaryAccountDetails> {
    const [firstName, ...rest] = input.customerName.trim().split(/\s+/);
    const customer = await this.request<{ customer_code: string }>('POST', '/customer', {
      email: input.customerEmail,
      first_name: firstName,
      last_name: rest.join(' ') || firstName,
      metadata: { paysplit_reference: input.reference },
    });
    const account = await this.request<PaystackDedicatedAccount>('POST', '/dedicated_account', {
      customer: customer.customer_code,
      preferred_bank: this.config.dedicatedAccountBank,
    }).catch(async (error) => {
      // Already assigned (e.g. a retry after a timeout): reuse the existing account.
      if (!(error instanceof PaystackError) || error.httpStatus >= 500) throw error;
      const existing = await this.request<{ dedicated_account?: PaystackDedicatedAccount | null }>(
        'GET',
        `/customer/${customer.customer_code}`,
      );
      if (!existing.dedicated_account) throw error;
      return existing.dedicated_account;
    });
    return {
      providerReference: customer.customer_code,
      accountNumber: account.account_number,
      accountName: account.account_name,
      bankName: account.bank.name,
      bankCode: account.bank.slug,
    };
  }

  async initiateTransfer(input: TransferInput): Promise<TransferResult> {
    try {
      // Paystack returns the existing recipient when the same account is added again.
      const recipient = await this.request<{ recipient_code: string }>('POST', '/transferrecipient', {
        type: 'nuban',
        name: input.accountName,
        account_number: input.accountNumber,
        bank_code: input.bankCode,
        currency: 'NGN',
      });
      const transfer = await this.request<PaystackTransfer>('POST', '/transfer', {
        source: 'balance',
        amount: input.amount,
        recipient: recipient.recipient_code,
        reference: input.reference,
        reason: input.narration,
        currency: 'NGN',
      });
      return this.toResult(transfer);
    } catch (error) {
      // A rejection may be a duplicate reference: the provider's record is the truth.
      if (!(error instanceof PaystackError) || error.httpStatus >= 500) throw error;
      const existing = await this.getTransfer(input.reference);
      if (existing.status !== 'not_found') return existing;
      return { status: 'failed', failureReason: error.body.message ?? error.message };
    }
  }

  async getTransfer(reference: string): Promise<TransferResult> {
    try {
      return this.toResult(
        await this.request<PaystackTransfer>('GET', `/transfer/verify/${encodeURIComponent(reference)}`),
      );
    } catch (error) {
      if (error instanceof PaystackError && error.httpStatus < 500) return { status: 'not_found' };
      throw error;
    }
  }

  simulateSalaryWebhook(input: TestPayinInput): SignedWebhook | null {
    if (!this.config.secretKey.startsWith('sk_test_')) return null;
    const providerReference = `ps_test_${Date.now()}_${randomUUID().slice(0, 8)}`;
    const paidAt = new Date().toISOString();
    const rawBody = Buffer.from(
      JSON.stringify({
        event: 'charge.success',
        data: {
          reference: providerReference,
          amount: input.amount,
          currency: 'NGN',
          status: 'success',
          channel: 'dedicated_nuban',
          paid_at: paidAt,
          customer: { customer_code: input.accountReference },
          authorization: { channel: 'dedicated_nuban', sender_name: input.senderName, narration: input.narration },
        },
      }),
    );
    return { rawBody, headers: this.sign(rawBody), providerReference };
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): boolean {
    const signed = headers['paystack-signature'];
    if (this.config.webhookSecret && typeof signed === 'string') {
      return verifySignedHeader(rawBody, signed, this.config.webhookSecret);
    }
    const legacy = headers['x-paystack-signature'];
    if (typeof legacy !== 'string') return false;
    return safeEqualHex(hmac(this.config.secretKey, rawBody), legacy.toLowerCase());
  }

  parseWebhook(payload: unknown): PaymentEvent | null {
    const { event, data } = (payload ?? {}) as PaystackWebhook;
    if (!data) return null;

    if (event === 'charge.success' && data.channel === 'dedicated_nuban' && data.customer?.customer_code) {
      return {
        type: 'salary_received',
        eventKey: `${event}:${data.reference}`,
        providerReference: data.reference,
        accountReference: data.customer.customer_code,
        amount: Number(data.amount),
        senderName: data.authorization?.sender_name ?? undefined,
        narration: data.authorization?.narration ?? undefined,
        paidAt: data.paid_at ? new Date(data.paid_at) : new Date(),
      };
    }

    const transferStatus: Record<string, 'successful' | 'failed' | 'reversed'> = {
      'transfer.success': 'successful',
      'transfer.failed': 'failed',
      'transfer.reversed': 'reversed',
    };
    if (transferStatus[event]) {
      const status = transferStatus[event];
      return {
        type: 'transfer_updated',
        eventKey: `${event}:${data.reference}`,
        reference: data.reference,
        status,
        failureReason: status === 'successful' ? undefined : failureReason(data as PaystackTransfer),
      };
    }
    return null;
  }

  /** Sandbox signing: the new signed header when a signing secret is set, else the legacy one. */
  private sign(rawBody: Buffer): Record<string, string> {
    if (!this.config.webhookSecret) return { 'x-paystack-signature': hmac(this.config.secretKey, rawBody) };
    const t = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha512', this.config.webhookSecret).update(`${t}.`).update(rawBody).digest('hex');
    return { 'paystack-signature': `t=${t},v1=whk_paysplit_test:${signature}` };
  }

  private toResult(transfer: PaystackTransfer): TransferResult {
    const status = toStatus(transfer.status);
    return {
      status,
      providerReference: transfer.transfer_code,
      failureReason: status === 'failed' || status === 'reversed' ? failureReason(transfer) : undefined,
    };
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
    return (await this.send<T>(method, path, body)).data;
  }

  private async send<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<PaystackResponse<T>> {
    const response = await fetch(`${this.config.baseUrl}${path}`, {
      method,
      headers: { authorization: `Bearer ${this.config.secretKey}`, 'content-type': 'application/json' },
      ...(body && method === 'POST' ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30_000),
    });
    const json = (await response.json().catch(() => ({}))) as Partial<PaystackResponse<T>>;
    if (!response.ok || !json.status) throw new PaystackError(response.ok ? 400 : response.status, json);
    return json as PaystackResponse<T>;
  }
}

const hmac = (key: string, rawBody: Buffer) => createHmac('sha512', key).update(rawBody).digest('hex');

function safeEqualHex(expected: string, actual: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** `Paystack-Signature: t=<unix>,v1=<key id>:<hex>[,v1=...]`, signed over `${t}.${rawBody}`. */
function verifySignedHeader(rawBody: Buffer, header: string, secret: string): boolean {
  let t: string | undefined;
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key === 't') t = value;
    if (key === 'v1' && value.includes(':')) signatures.push(value.slice(value.indexOf(':') + 1));
  }
  if (!t || !/^\d+$/.test(t) || Math.abs(Date.now() / 1000 - Number(t)) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = createHmac('sha512', secret).update(`${t}.`).update(rawBody).digest('hex');
  return signatures.some((signature) => safeEqualHex(expected, signature));
}

function failureReason(transfer: PaystackTransfer): string {
  return transfer.gateway_response || transfer.reason || 'Transfer failed';
}
