// Port for identity verification (BVN/NIN lookup and selfie liveness/match).

export const KYC_PROVIDER = Symbol('KYC_PROVIDER');

export type IdType = 'bvn' | 'nin';

export interface IdentityRecord {
  firstName: string;
  lastName: string;
  middleName?: string;
  dateOfBirth?: string;
  phone?: string;
}

export interface SelfieResult {
  status: 'approved' | 'rejected' | 'pending_review';
  reference?: string;
  reason?: string;
}

export interface KycProvider {
  readonly name: string;
  /** The identity on record, or null when the number is not found. */
  lookupIdentity(idType: IdType, idNumber: string): Promise<IdentityRecord | null>;
  /** Liveness and face match of a selfie (base64 JPEG) against the ID's photo. */
  verifySelfie(idType: IdType, idNumber: string, selfieImage: string): Promise<SelfieResult>;
}
