import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MonnifyPaymentProvider } from './monnify.payment-provider.js';

const monnify = new MonnifyPaymentProvider({
  baseUrl: 'https://sandbox.monnify.com',
  apiKey: 'key',
  secretKey: 'secret',
  contractCode: '123',
  walletAccountNumber: '0000000000',
});

describe('MonnifyPaymentProvider webhooks', () => {
  const body = Buffer.from(JSON.stringify({ eventType: 'SUCCESSFUL_TRANSACTION', eventData: {} }));
  const signature = createHmac('sha512', 'secret').update(body).digest('hex');

  it('accepts a valid HMAC-SHA512 signature of the raw body', () => {
    expect(monnify.verifyWebhook(body, { 'monnify-signature': signature })).toBe(true);
  });

  it('rejects missing, wrong or tampered signatures', () => {
    expect(monnify.verifyWebhook(body, {})).toBe(false);
    expect(monnify.verifyWebhook(body, { 'monnify-signature': 'abc' })).toBe(false);
    expect(
      monnify.verifyWebhook(Buffer.from(`${body.toString()} `), {
        'monnify-signature': signature,
      }),
    ).toBe(false);
  });

  it('normalises a reserved-account payment into kobo', () => {
    const event = monnify.parseWebhook({
      eventType: 'SUCCESSFUL_TRANSACTION',
      eventData: {
        product: { reference: 'user-1', type: 'RESERVED_ACCOUNT' },
        transactionReference: 'MNFY|04|20211117112842|000170',
        paidOn: '2021-11-17 11:28:42.615',
        paymentDescription: 'Salary',
        paymentSourceInformation: [{ accountName: 'Acme Ltd', amountPaid: 600000.5 }],
        amountPaid: 600000.5,
      },
    });
    expect(event).toEqual({
      type: 'salary_received',
      eventKey: 'SUCCESSFUL_TRANSACTION:MNFY|04|20211117112842|000170',
      providerReference: 'MNFY|04|20211117112842|000170',
      accountReference: 'user-1',
      amount: 60_000_050,
      senderName: 'Acme Ltd',
      narration: 'Salary',
      paidAt: new Date('2021-11-17T10:28:42.615Z'),
    });
  });

  it('normalises disbursement outcomes and ignores other events', () => {
    expect(
      monnify.parseWebhook({
        eventType: 'FAILED_DISBURSEMENT',
        eventData: {
          reference: 'tr-1',
          status: 'FAILED',
          transactionDescription: 'Invalid account',
        },
      }),
    ).toEqual({
      type: 'transfer_updated',
      eventKey: 'FAILED_DISBURSEMENT:tr-1',
      reference: 'tr-1',
      status: 'failed',
      failureReason: 'Invalid account',
    });
    expect(monnify.parseWebhook({ eventType: 'SETTLEMENT', eventData: {} })).toBeNull();
    expect(monnify.parseWebhook(null)).toBeNull();
  });
});

describe('MonnifyPaymentProvider account lookup', () => {
  afterEach(() => vi.unstubAllGlobals());

  const lookup = (baseUrl: string, sandboxAccountName?: string) => {
    const reply = (status: number, json: unknown) => new Response(JSON.stringify(json), { status });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(reply(200, { responseBody: { accessToken: 't', expiresIn: 3600 } }))
        .mockResolvedValueOnce(reply(404, { responseMessage: 'Invalid account details supplied' })),
    );
    const provider = new MonnifyPaymentProvider({
      baseUrl,
      apiKey: 'key',
      secretKey: 'secret',
      contractCode: '123',
      walletAccountNumber: '0000000000',
      sandboxAccountName,
    });
    return provider.resolveAccount('058', '0123456789');
  };

  it('returns null for an unknown account', async () => {
    await expect(lookup('https://sandbox.monnify.com')).resolves.toBeNull();
  });

  it('uses the sandbox fallback name only on the sandbox', async () => {
    await expect(lookup('https://sandbox.monnify.com', 'John Doe')).resolves.toBe('John Doe');
    await expect(lookup('https://api.monnify.com', 'John Doe')).resolves.toBeNull();
  });
});
