import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('Email tidak valid').max(254);

export const passwordSchema = z
  .string()
  .min(10, 'Kata sandi minimal 10 karakter')
  .max(128)
  .regex(/[A-Za-z]/, 'Kata sandi harus mengandung huruf')
  .regex(/\d/, 'Kata sandi harus mengandung angka');

export const registerSchema = z.object({
  email,
  password: passwordSchema,
  fullName: z.string().trim().min(2).max(100),
  role: z.enum(['USER', 'PSYCHOLOGIST']).default('USER'),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'Anda harus menyetujui syarat & kebijakan privasi' }),
  }),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
  // Set by the psychologist portal: other roles are refused there.
  portal: z.enum(['PSYCHOLOGIST']).optional(),
});

/** A 6-digit authenticator code or a recovery code ("abcd-efgh"). */
export const secondFactorCode = z.string().trim().min(6).max(20);

export const twoFactorLoginSchema = z.object({
  challengeToken: z.string().min(10).max(2000),
  code: secondFactorCode,
});

export const forgotPasswordSchema = z.object({ email });

const oneTimeToken = z.string().regex(/^[A-Za-z0-9_-]{20,128}$/, 'Tautan tidak valid');

export const resetPasswordSchema = z.object({ token: oneTimeToken, password: passwordSchema });

export const verifyEmailSchema = z.object({ token: oneTimeToken });

export const totpCodeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Kode harus 6 digit') });

export const disableTwoFactorSchema = z.object({ password: z.string().min(1).max(128), code: secondFactorCode });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
