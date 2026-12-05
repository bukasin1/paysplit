/** A third-party provider (payments, KYC, email) failed or is unreachable. Mapped to HTTP 502. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
