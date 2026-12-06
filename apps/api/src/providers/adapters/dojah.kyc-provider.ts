import { ProviderError } from '../provider-error.js';
import type { IdentityRecord, IdNumberKycProvider, IdType, KycCheckResult } from '../kyc-provider.js';

interface DojahEntity {
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  date_of_birth?: string;
  phone_number?: string;
  phone_number1?: string;
  selfie_verification?: { confidence_value: number; match: boolean };
}

/** Below Dojah's match threshold but close enough for a human to review. */
const REVIEW_CONFIDENCE = 70;

/** Dojah KYC (https://docs.dojah.io). Sandbox: NIN 70123456789, BVN 22222222222. */
export class DojahKycProvider implements IdNumberKycProvider {
  readonly name = 'dojah';
  readonly flow = 'id_number';

  constructor(
    private readonly baseUrl: string,
    private readonly appId: string,
    private readonly secretKey: string,
  ) {}

  async lookupIdentity(idType: IdType, idNumber: string): Promise<IdentityRecord | null> {
    const path = idType === 'bvn' ? `/api/v1/kyc/bvn/full?bvn=${idNumber}` : `/api/v1/kyc/nin?nin=${idNumber}`;
    const entity = await this.request('GET', path);
    if (!entity?.first_name) return null;
    return {
      firstName: entity.first_name,
      lastName: entity.last_name ?? '',
      middleName: entity.middle_name,
      dateOfBirth: entity.date_of_birth,
      phone: entity.phone_number ?? entity.phone_number1,
    };
  }

  async verifySelfie(idType: IdType, idNumber: string, selfieImage: string): Promise<KycCheckResult> {
    const entity = await this.request('POST', `/api/v1/kyc/${idType}/verify`, {
      [idType]: idNumber,
      selfie_image: selfieImage.replace(/^data:image\/\w+;base64,/, ''),
    });
    const result = entity?.selfie_verification;
    if (!result) return { status: 'rejected', reason: 'Identity not found' };
    if (result.match) return { status: 'approved' };
    if (result.confidence_value >= REVIEW_CONFIDENCE) {
      return {
        status: 'pending_review',
        reason: `Selfie match ${result.confidence_value.toFixed(1)}%`,
      };
    }
    return {
      status: 'rejected',
      reason: 'Selfie did not match the photo on record',
    };
  }

  /** The response `entity`, or null when Dojah reports the identity as not found. */
  private async request(method: 'GET' | 'POST', path: string, body?: object): Promise<DojahEntity | null> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: this.secretKey,
        AppId: this.appId,
        'content-type': 'application/json',
      },
      ...(body && method === 'POST' ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 400 || response.status === 404) return null;
    if (!response.ok) throw new ProviderError(`Dojah ${method} ${path.split('?')[0]} failed: ${response.status}`);
    const json = (await response.json()) as { entity?: DojahEntity };
    return json.entity ?? null;
  }
}
