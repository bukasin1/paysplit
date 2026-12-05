import { z } from 'zod';

const password = z.string().min(8, 'Use at least 8 characters').max(128);

export const signUpSchema = z
  .object({
    firstName: z.string().trim().min(1).max(60),
    lastName: z.string().trim().min(1).max(60),
    email: z.email(),
    password,
    confirmPassword: z.string(),
  })
  .refine((body) => body.password === body.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });
export type SignUpDto = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});
export type SignInDto = z.infer<typeof signInSchema>;

export const emailSchema = z.object({ email: z.email() });
export type EmailDto = z.infer<typeof emailSchema>;

export const tokenSchema = z.object({ token: z.string().min(1) });
export type TokenDto = z.infer<typeof tokenSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password,
});
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

/** The address the request body names, normalised, or `''` (for the per-account throttler). */
export function accountEmail(req: { body?: { email?: unknown } }): string {
  const email = req.body?.email;
  return typeof email === 'string' ? email.trim().normalize('NFC').toLowerCase() : '';
}

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    password,
    confirmPassword: z.string(),
  })
  .refine((body) => body.password === body.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

export const accountSchema = z
  .object({
    firstName: z.string().trim().min(1).max(60),
    lastName: z.string().trim().min(1).max(60),
    phone: z
      .string()
      .trim()
      .regex(/^\+?\d{7,15}$/, 'Enter a valid phone number'),
  })
  .partial();
export type AccountDto = z.infer<typeof accountSchema>;
