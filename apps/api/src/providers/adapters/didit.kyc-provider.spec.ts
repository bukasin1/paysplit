import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderError } from '../provider-error.js';
import { DiditKycProvider, diditResult } from './didit.kyc-provider.js';

const didit = new DiditKycProvider({ baseUrl: 'https://didit.test', apiKey: 'sk_test_key', workflowId: 'wf-1' });

function mockFetch(status: number, body: unknown) {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('DiditKycProvider', () => {
  it('creates a hosted session for the workflow and returns its id and URL', async () => {
    const fetch = mockFetch(201, { session_id: 'sess-1', url: 'https://verify.didit.me/s/abc', status: 'Not Started' });

    const session = await didit.createSession({
      userId: 'user-1',
      firstName: 'Ada',
      lastName: 'Obi',
      returnUrl: 'http://localhost:3000/verify-identity',
    });

    expect(session).toEqual({ reference: 'sess-1', url: 'https://verify.didit.me/s/abc' });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://didit.test/v3/session/');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('sk_test_key');
    expect(JSON.parse(init.body as string)).toEqual({
      workflow_id: 'wf-1',
      vendor_data: 'user-1',
      callback: 'http://localhost:3000/verify-identity',
      expected_details: { first_name: 'Ada', last_name: 'Obi' },
    });
  });

  it('reads the session decision', async () => {
    const fetch = mockFetch(200, { session_id: 'sess-1', status: 'Approved' });

    expect(await didit.getResult('sess-1')).toEqual({ reference: 'sess-1', status: 'approved' });
    expect((fetch.mock.calls[0] as unknown as [string])[0]).toBe('https://didit.test/v3/session/sess-1/decision/');
  });

  it('throws a ProviderError when Didit fails', async () => {
    mockFetch(401, { detail: 'Invalid API key' });
    await expect(didit.getResult('sess-1')).rejects.toBeInstanceOf(ProviderError);
  });

  it('maps every Didit status onto the shared verification result', () => {
    expect(diditResult('Approved').status).toBe('approved');
    expect(diditResult('APPROVED').status).toBe('approved');
    expect(diditResult('In Review').status).toBe('pending_review');
    expect(diditResult('Declined').status).toBe('rejected');
    expect(diditResult('Expired').status).toBe('rejected');
    expect(diditResult('Abandoned').status).toBe('rejected');
    expect(diditResult('Not Started').status).toBe('in_progress');
    expect(diditResult('In Progress').status).toBe('in_progress');
    expect(diditResult('Awaiting User').status).toBe('in_progress');
  });
});
