import { ProviderError } from '../provider-error.js';
import type { HostedKycProvider, HostedSessionInput, KycCheckResult } from '../kyc-provider.js';

export interface DiditConfig {
  baseUrl: string;
  apiKey: string;
  /** The console workflow to run, e.g. ID document + liveness + face match. */
  workflowId: string;
}

/**
 * Didit hosted verification (https://docs.didit.me). The user verifies on Didit's page and is sent back
 * to `returnUrl`; we then read the decision, so no public webhook URL is needed.
 */
export class DiditKycProvider implements HostedKycProvider {
  readonly name = 'didit';
  readonly flow = 'hosted';

  constructor(private readonly config: DiditConfig) {}

  async createSession(input: HostedSessionInput) {
    const session = await this.request<{ session_id: string; url: string }>('POST', '/v3/session/', {
      workflow_id: this.config.workflowId,
      vendor_data: input.userId,
      callback: input.returnUrl,
      // Didit flags a name that differs from the document.
      expected_details: { first_name: input.firstName, last_name: input.lastName },
    });
    return { reference: session.session_id, url: session.url };
  }

  async getResult(reference: string): Promise<KycCheckResult> {
    const decision = await this.request<{ status: string }>(
      'GET',
      `/v3/session/${encodeURIComponent(reference)}/decision/`,
    );
    return { reference, ...diditResult(decision.status) };
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
    const response = await fetch(`${this.config.baseUrl}${path}`, {
      method,
      headers: { 'x-api-key': this.config.apiKey, 'content-type': 'application/json' },
      ...(body && method === 'POST' ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new ProviderError(`Didit ${method} ${path} failed: ${response.status}`);
    return (await response.json()) as T;
  }
}

/** Didit session statuses (https://docs.didit.me/integration/verification-statuses). */
export function diditResult(status: string): Omit<KycCheckResult, 'reference'> {
  switch (status.toLowerCase()) {
    case 'approved':
      return { status: 'approved' };
    case 'in review':
      return { status: 'pending_review' };
    case 'declined':
      return { status: 'rejected', reason: "We couldn't verify your ID document or liveness check. Try again." };
    case 'abandoned':
    case 'expired':
    case 'kyc expired':
      return { status: 'rejected', reason: 'Your verification session expired. Start again.' };
    default:
      // Not Started, In Progress, Awaiting User, Resubmitted
      return { status: 'in_progress' };
  }
}
