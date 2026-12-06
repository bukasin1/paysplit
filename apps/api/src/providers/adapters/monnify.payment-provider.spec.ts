import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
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
