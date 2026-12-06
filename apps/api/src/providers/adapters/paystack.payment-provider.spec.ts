import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaystackPaymentProvider } from './paystack.payment-provider.js';

const config = { baseUrl: 'https://api.paystack.co', secretKey: 'sk_test_secret', dedicatedAccountBank: 'test-bank' };
const paystack = new PaystackPaymentProvider(config);
const sha512 = (key: string, data: string) => createHmac('sha512', key).update(data).digest('hex');

describe('PaystackPaymentProvider webhooks', () => {
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: {} }));

  it('verifies the legacy x-paystack-signature (HMAC-SHA512 of the body with the secret key)', () => {
    expect(paystack.verifyWebhook(body, { 'x-paystack-signature': sha512('sk_test_secret', body.toString()) })).toBe(
      true,
    );
    expect(paystack.verifyWebhook(body, {})).toBe(false);
    expect(paystack.verifyWebhook(body, { 'x-paystack-signature': 'abc' })).toBe(false);
    expect(paystack.verifyWebhook(body, { 'x-paystack-signature': sha512('other', body.toString()) })).toBe(false);
  });

  it('verifies the signed Paystack-Signature header with the signing secret', () => {
    const signed = new PaystackPaymentProvider({ ...config, webhookSecret: 'whsec_abc' });
    const header = (t: number, signature: string) => ({ 'paystack-signature': `t=${t},v1=whk_1:${signature}` });
    const now = Math.floor(Date.now() / 1000);
    const text = body.toString();

    expect(signed.verifyWebhook(body, header(now, sha512('whsec_abc', `${now}.${text}`)))).toBe(true);
    expect(signed.verifyWebhook(body, header(now, sha512('whsec_other', `${now}.${text}`)))).toBe(false);
    expect(signed.verifyWebhook(Buffer.from(`${text} `), header(now, sha512('whsec_abc', `${now}.${text}`)))).toBe(
      false,
    );
    const old = now - 600;
    expect(signed.verifyWebhook(body, header(old, sha512('whsec_abc', `${old}.${text}`)))).toBe(false);
  });

  it('normalises a dedicated-account charge into a salary event', () => {
    const event = paystack.parseWebhook({
      event: 'charge.success',
      data: {
        reference: 'T123',
        amount: 60000000,
        channel: 'dedicated_nuban',
        paid_at: '2026-12-01T09:00:00.000Z',
        customer: { customer_code: 'CUS_abc' },
        authorization: { sender_name: 'ACME LTD', narration: 'Salary' },
      },
    });
    expect(event).toEqual({
      type: 'salary_received',
      eventKey: 'charge.success:T123',
      providerReference: 'T123',
      accountReference: 'CUS_abc',
      amount: 60000000,
      senderName: 'ACME LTD',
      narration: 'Salary',
      paidAt: new Date('2026-12-01T09:00:00.000Z'),
    });
  });

  it('ignores card charges and unrelated events', () => {
    expect(paystack.parseWebhook({ event: 'charge.success', data: { channel: 'card', reference: 'x' } })).toBeNull();
    expect(paystack.parseWebhook({ event: 'subscription.create', data: {} })).toBeNull();
    expect(paystack.parseWebhook(null)).toBeNull();
  });

  it('normalises transfer outcomes', () => {
    const parse = (event: string) =>
      paystack.parseWebhook({ event, data: { reference: 'ps1', status: 'x', gateway_response: 'Account closed' } });
    expect(parse('transfer.success')).toMatchObject({
      status: 'successful',
      reference: 'ps1',
      failureReason: undefined,
    });
    expect(parse('transfer.failed')).toMatchObject({ status: 'failed', failureReason: 'Account closed' });
    expect(parse('transfer.reversed')).toMatchObject({ status: 'reversed', eventKey: 'transfer.reversed:ps1' });
  });

  it('simulates a signed salary webhook in test mode only', () => {
    const webhook = paystack.simulateSalaryWebhook({
      accountReference: 'CUS_abc',
      amount: 50000000,
      senderName: 'ACME LTD',
      narration: 'Salary',
    })!;
    expect(paystack.verifyWebhook(webhook.rawBody, webhook.headers)).toBe(true);
    expect(paystack.parseWebhook(JSON.parse(webhook.rawBody.toString()))).toMatchObject({
      type: 'salary_received',
      accountReference: 'CUS_abc',
      amount: 50000000,
      providerReference: webhook.providerReference,
    });

    const live = new PaystackPaymentProvider({ ...config, secretKey: 'sk_live_secret' });
    expect(
      live.simulateSalaryWebhook({ accountReference: 'CUS_abc', amount: 1, senderName: 'a', narration: 'b' }),
    ).toBe(null);
  });
});

describe('PaystackPaymentProvider API calls', () => {
  afterEach(() => vi.unstubAllGlobals());

  const respond = (...replies: [number, object][]) => {
    const fetch = vi.fn();
    for (const [status, json] of replies) fetch.mockResolvedValueOnce(new Response(JSON.stringify(json), { status }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };

  it('creates a recipient, then a kobo transfer under our reference', async () => {
    const fetch = respond(
      [200, { status: true, data: { recipient_code: 'RCP_1' } }],
      [200, { status: true, data: { status: 'pending', reference: 'ps1', transfer_code: 'TRF_1' } }],
    );
    const result = await paystack.initiateTransfer({
      reference: 'ps1',
      amount: 10000000,
      bankCode: '058',
      accountNumber: '0123456789',
      accountName: 'Ada Obi',
      narration: 'Mum',
    });
    expect(result).toEqual({ status: 'pending', providerReference: 'TRF_1', failureReason: undefined });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({
      source: 'balance',
      amount: 10000000,
      recipient: 'RCP_1',
      reference: 'ps1',
    });
  });

  it('trusts the existing transfer when a retry is rejected as a duplicate', async () => {
    respond(
      [200, { status: true, data: { recipient_code: 'RCP_1' } }],
      [400, { status: false, message: 'Duplicate Transaction Reference' }],
      [200, { status: true, data: { status: 'success', reference: 'ps1', transfer_code: 'TRF_1' } }],
    );
    const result = await paystack.initiateTransfer({
      reference: 'ps1',
      amount: 1,
      bankCode: '058',
      accountNumber: '0123456789',
      accountName: 'Ada Obi',
      narration: 'Mum',
    });
    expect(result.status).toBe('successful');
  });

  it('reports unknown transfers as not_found and maps failed ones', async () => {
    respond([404, { status: false, message: 'Transfer not found' }]);
    expect(await paystack.getTransfer('ps404')).toEqual({ status: 'not_found' });
    respond([200, { status: true, data: { status: 'failed', reference: 'ps2', reason: 'Insufficient balance' } }]);
    expect(await paystack.getTransfer('ps2')).toMatchObject({
      status: 'failed',
      failureReason: 'Insufficient balance',
    });
  });

  it('creates a customer and a dedicated account keyed by the customer code', async () => {
    respond(
      [200, { status: true, data: { customer_code: 'CUS_abc' } }],
      [
        200,
        {
          status: true,
          data: {
            account_number: '9930000902',
            account_name: 'PaySplit/Ada Obi',
            bank: { name: 'Test Bank', slug: 'test-bank' },
          },
        },
      ],
    );
    const account = await paystack.createSalaryAccount({
      reference: 'PS-1',
      accountName: 'PaySplit Ada Obi',
      customerName: 'Ada Obi',
      customerEmail: 'ada@example.com',
    });
    expect(account).toEqual({
      providerReference: 'CUS_abc',
      accountNumber: '9930000902',
      accountName: 'PaySplit/Ada Obi',
      bankName: 'Test Bank',
      bankCode: 'test-bank',
    });
  });

  it('returns null for an account number that does not resolve', async () => {
    respond([422, { status: false, message: 'Could not resolve account name' }]);
    expect(await paystack.resolveAccount('058', '0000000000')).toBeNull();
  });

  it('pages through banks and drops inactive or duplicate codes', async () => {
    respond(
      [200, { status: true, data: [{ code: '058', name: 'GTBank', active: true }], meta: { next: 'c2' } }],
      [
        200,
        {
          status: true,
          data: [
            { code: '058', name: 'GTBank dup', active: true },
            { code: '999', name: 'Closed', active: false },
            { code: '044', name: 'Access', active: true },
          ],
          meta: { next: null },
        },
      ],
    );
    expect(await paystack.listBanks()).toEqual([
      { code: '058', name: 'GTBank' },
      { code: '044', name: 'Access' },
    ]);
  });
});
