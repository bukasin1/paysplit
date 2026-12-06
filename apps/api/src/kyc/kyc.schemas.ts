import { z } from 'zod';

export const identitySchema = z.object({
  idType: z.enum(['bvn', 'nin']),
  idNumber: z.string().regex(/^\d{11}$/, 'Enter the 11-digit number'),
});
export type IdentityDto = z.infer<typeof identitySchema>;

export const selfieSchema = identitySchema.extend({
  /** Base64 JPEG, with or without a data: URL prefix. */
  selfieImage: z.string().min(100).max(5_500_000).meta({ description: 'JPEG or PNG, base64 or data URL, up to 4 MB' }),
});
export type SelfieDto = z.infer<typeof selfieSchema>;
