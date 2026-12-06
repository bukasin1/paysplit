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

export interface MonnifyConfig {
  baseUrl: string;
  apiKey: string;
  secretKey: string;
  contractCode: string;
  /** Disbursement wallet that funds outgoing transfers. */
  walletAccountNumber: string;
  /** Sandbox only: name returned when the sandbox name enquiry rejects an account (it rejects every account). */
  sandboxAccountName?: string;
}

interface MonnifyResponse<T> {
  requestSuccessful: boolean;
  responseMessage: string;
  responseCode: string;
  responseBody: T;
}

interface MonnifyTransfer {
  status: string;
  transactionReference?: string;
  transactionDescription?: string;
}

interface MonnifyWebhook {
  eventType: string;
  eventData: Record<string, any>;
}

class MonnifyError extends ProviderError {
  constructor(
    readonly httpStatus: number,
    readonly body: Partial<MonnifyResponse<unknown>>,
  ) {
    super(`Monnify ${httpStatus}: ${body.responseMessage ?? 'request failed'}`);
  }
}

// Monnify amounts are naira (decimals); PaySplit uses integer kobo everywhere.
const toNaira = (kobo: number) => kobo / 100;
const toKobo = (naira: number | string) => Math.round(Number(naira) * 100);

const STATUS: Record<string, Exclude<ProviderTransferStatus, 'not_found'>> = {
  SUCCESS: 'successful',
  COMPLETED: 'successful',
  FAILED: 'failed',
  EXPIRED: 'failed',
  REVERSED: 'reversed',
};
const toStatus = (status: string) => STATUS[status] ?? 'pending';

/** Monnify (https://developers.monnify.com): reserved accounts, payouts, bank lookup and webhooks. */
export class MonnifyPaymentProvider implements PaymentProvider {
  readonly name = 'monnify';
  private token?: { value: string; expiresAt: number };

  constructor(private readonly config: MonnifyConfig) {}

  async listBanks(): Promise<Bank[]> {
    const banks = await this.request<{ code: string; name: string }[]>('GET', '/api/v1/banks');
    return banks.map(({ code, name }) => ({ code, name }));
  }

  async resolveAccount(bankCode: string, accountNumber: string): Promise<string | null> {
    const query = new URLSearchParams({ accountNumber, bankCode });
    try {
      const account = await this.request<{ accountName: string }>(
        'GET',
        `/api/v2/disbursements/account/validate?${query}`,
      );
      return account.accountName || null;
    } catch (error) {
      if (error instanceof MonnifyError && error.httpStatus < 500) return this.sandboxAccountName() ?? null;
      throw error;
    }
  }

  private sandboxAccountName() {
    return this.config.baseUrl.includes('sandbox') ? this.config.sandboxAccountName : undefined;
  }

  async createSalaryAccount(input: CreateSalaryAccountInput): Promise<SalaryAccountDetails> {
    const body = await this.request<{
      accountReference: string;
      accounts: Record<string, string>[];
    }>('POST', '/api/v2/bank-transfer/reserved-accounts', {
      accountReference: input.reference,
      accountName: input.accountName,
      currencyCode: 'NGN',
      contractCode: this.config.contractCode,
      customerEmail: input.customerEmail,
      customerName: input.customerName,
      bvn: input.bvn,
      nin: input.nin,
      // Pinning `preferredBanks` makes the sandbox return 503; the first available bank is enough.
      getAllAvailableBanks: true,
    });
    const [account] = body.accounts;
    return {
      providerReference: body.accountReference,
      accountNumber: account.accountNumber,
      accountName: account.accountName,
      bankName: account.bankName,
      bankCode: account.bankCode,
    };
  }

  async initiateTransfer(input: TransferInput): Promise<TransferResult> {
    try {
      const transfer = await this.request<MonnifyTransfer>('POST', '/api/v2/disbursements/single', {
        amount: toNaira(input.amount),
        reference: input.reference,
        narration: input.narration,
        destinationBankCode: input.bankCode,
        destinationAccountNumber: input.accountNumber,
        destinationAccountName: input.accountName,
        currency: 'NGN',
        sourceAccountNumber: this.config.walletAccountNumber,
        async: true,
      });
      return this.toResult(transfer);
    } catch (error) {
      // A rejection may be a duplicate reference: the provider's record is the truth.
      if (!(error instanceof MonnifyError) || error.httpStatus >= 500) throw error;
      const existing = await this.getTransfer(input.reference);
      if (existing.status !== 'not_found') return existing;
      return {
        status: 'failed',
        failureReason: error.body.responseMessage ?? error.message,
      };
    }
  }

  async getTransfer(reference: string): Promise<TransferResult> {
    try {
      const query = new URLSearchParams({ reference });
      return this.toResult(await this.request<MonnifyTransfer>('GET', `/api/v2/disbursements/single/summary?${query}`));
    } catch (error) {
      if (error instanceof MonnifyError && error.httpStatus < 500) return { status: 'not_found' };
      throw error;
    }
  }

  simulateSalaryWebhook(input: TestPayinInput): SignedWebhook | null {
    if (!this.config.baseUrl.includes('sandbox')) return null;
    const providerReference = `MNFY|TEST|${Date.now()}|${randomUUID().slice(0, 8)}`;
    const amount = toNaira(input.amount);
    // Monnify timestamps are WAT (UTC+1) without a zone.
    const paidOn = new Date(Date.now() + 3_600_000).toISOString().replace('T', ' ').replace('Z', '');
    const rawBody = Buffer.from(
      JSON.stringify({
        eventType: 'SUCCESSFUL_TRANSACTION',
        eventData: {
          product: { type: 'RESERVED_ACCOUNT', reference: input.accountReference },
          transactionReference: providerReference,
          paymentReference: providerReference,
          paidOn,
          paymentDescription: input.narration,
          paymentSourceInformation: [{ accountName: input.senderName, amountPaid: amount }],
          amountPaid: amount,
          totalPayable: amount,
          paymentMethod: 'ACCOUNT_TRANSFER',
          currency: 'NGN',
          paymentStatus: 'PAID',
        },
      }),
    );
    const signature = createHmac('sha512', this.config.secretKey).update(rawBody).digest('hex');
    return { rawBody, headers: { 'monnify-signature': signature }, providerReference };
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): boolean {
    const signature = headers['monnify-signature'];
    if (typeof signature !== 'string') return false;
    const expected = createHmac('sha512', this.config.secretKey).update(rawBody).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(signature.toLowerCase());
    return a.length === b.length && timingSafeEqual(a, b);
  }

  parseWebhook(payload: unknown): PaymentEvent | null {
    const { eventType, eventData: data } = (payload ?? {}) as MonnifyWebhook;
    if (!data) return null;

    if (eventType === 'SUCCESSFUL_TRANSACTION' && data.product?.type === 'RESERVED_ACCOUNT') {
      return {
        type: 'salary_received',
        eventKey: `${eventType}:${data.transactionReference}`,
        providerReference: data.transactionReference,
        accountReference: data.product.reference,
        amount: toKobo(data.amountPaid),
        senderName: data.paymentSourceInformation?.[0]?.accountName,
        narration: data.paymentDescription,
        paidAt: parseDate(data.paidOn),
      };
    }

    const transferStatus: Record<string, 'successful' | 'failed' | 'reversed'> = {
      SUCCESSFUL_DISBURSEMENT: 'successful',
      FAILED_DISBURSEMENT: 'failed',
      REVERSED_DISBURSEMENT: 'reversed',
    };
    if (transferStatus[eventType]) {
      return {
        type: 'transfer_updated',
        eventKey: `${eventType}:${data.reference}`,
        reference: data.reference,
        status: transferStatus[eventType],
        failureReason: eventType === 'SUCCESSFUL_DISBURSEMENT' ? undefined : data.transactionDescription,
      };
    }
    return null;
  }

  private toResult(transfer: MonnifyTransfer): TransferResult {
    const status = toStatus(transfer.status);
    return {
      status,
      providerReference: transfer.transactionReference,
      failureReason: status === 'failed' || status === 'reversed' ? transfer.transactionDescription : undefined,
    };
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now()) return this.token.value;
    const basic = Buffer.from(`${this.config.apiKey}:${this.config.secretKey}`).toString('base64');
    const body = await this.send<{ accessToken: string; expiresIn: number }>(
      'POST',
      '/api/v1/auth/login',
      `Basic ${basic}`,
    );
    this.token = {
      value: body.accessToken,
      expiresAt: Date.now() + (body.expiresIn - 60) * 1000,
    };
    return body.accessToken;
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
    return this.send<T>(method, path, `Bearer ${await this.accessToken()}`, body);
  }

  private async send<T>(method: 'GET' | 'POST', path: string, authorization: string, body?: object): Promise<T> {
    const response = await fetch(`${this.config.baseUrl}${path}`, {
      method,
      headers: { authorization, 'content-type': 'application/json' },
      ...(body && method === 'POST' ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30_000),
    });
    const json = (await response.json().catch(() => ({}))) as Partial<MonnifyResponse<T>>;
    if (!response.ok || !json.requestSuccessful) throw new MonnifyError(response.ok ? 400 : response.status, json);
    return json.responseBody as T;
  }
}

/** Monnify sends "2021-11-17 11:28:42.615" or "30/08/2023 5:13:57 PM" (WAT). */
function parseDate(value: unknown): Date {
  if (typeof value !== 'string') return new Date();
  const iso = new Date(`${value.replace(' ', 'T')}+01:00`);
  if (!Number.isNaN(iso.getTime())) return iso;
  const m = value.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2}) (AM|PM)$/);
  if (!m) return new Date();
  const hour = (Number(m[4]) % 12) + (m[7] === 'PM' ? 12 : 0);
  return new Date(`${m[3]}-${m[2]}-${m[1]}T${String(hour).padStart(2, '0')}:${m[5]}:${m[6]}+01:00`);
}
