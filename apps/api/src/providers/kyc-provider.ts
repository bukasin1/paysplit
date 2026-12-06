// Ports for identity verification. Verification is regional: KycRouter picks the adapter from the
// user's country, and the rest of the app only ever sees one KycStatus.

export type KycRegion = 'nigeria' | 'international';

export type IdType = 'bvn' | 'nin';

export interface IdentityRecord {
  firstName: string;
  lastName: string;
  middleName?: string;
  dateOfBirth?: string;
  phone?: string;
}

export interface KycCheckResult {
  status: 'approved' | 'rejected' | 'pending_review' | 'in_progress';
  reference?: string;
  reason?: string;
}

/** The user enters a BVN/NIN, then sends a selfie for liveness + face match against the ID's photo. */
export interface IdNumberKycProvider {
  readonly name: string;
  readonly flow: 'id_number';
  /** The identity on record, or null when the number is not found. */
  lookupIdentity(idType: IdType, idNumber: string): Promise<IdentityRecord | null>;
  /** Liveness and face match of a selfie (base64 JPEG) against the ID's photo. */
  verifySelfie(idType: IdType, idNumber: string, selfieImage: string): Promise<KycCheckResult>;
}

export interface HostedSessionInput {
  userId: string;
  firstName: string;
  lastName: string;
  /** Where the provider sends the user back when they finish. */
  returnUrl: string;
}

/** The user completes ID document + liveness on the provider's hosted page; we read the result back. */
export interface HostedKycProvider {
  readonly name: string;
  readonly flow: 'hosted';
  createSession(input: HostedSessionInput): Promise<{ reference: string; url: string }>;
  getResult(reference: string): Promise<KycCheckResult>;
}

export type KycProvider = IdNumberKycProvider | HostedKycProvider;

/** Nigeria (NG, or no country yet) uses the Nigerian path; every other country the international one. */
export function kycRegion(country: string | null | undefined): KycRegion {
  return !country || country.toUpperCase() === 'NG' ? 'nigeria' : 'international';
}

export class KycRouter {
  constructor(private readonly providers: Record<KycRegion, KycProvider>) {}

  forCountry(country: string | null | undefined): KycProvider {
    return this.providers[kycRegion(country)];
  }
}
