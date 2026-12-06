import { describe, expect, it } from 'vitest';
import { type HostedKycProvider, type IdNumberKycProvider, KycRouter, kycRegion } from './kyc-provider.js';

const nigeria = { name: 'dojah', flow: 'id_number' } as IdNumberKycProvider;
const international = { name: 'didit', flow: 'hosted' } as HostedKycProvider;
const router = new KycRouter({ nigeria, international });

describe('KycRouter', () => {
  it('routes Nigeria (and users without a country yet) to the Nigerian adapter', () => {
    expect(router.forCountry('NG')).toBe(nigeria);
    expect(router.forCountry('ng')).toBe(nigeria);
    expect(router.forCountry(null)).toBe(nigeria);
    expect(kycRegion(undefined)).toBe('nigeria');
  });

  it('routes every other country to the international adapter', () => {
    expect(router.forCountry('GB')).toBe(international);
    expect(router.forCountry('KE')).toBe(international);
    expect(kycRegion('US')).toBe('international');
  });
});
