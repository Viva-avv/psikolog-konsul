import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import type { AuthTokenType, Role, User } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { signAccessToken, signTwoFactorChallenge, verifyTwoFactorChallenge } from '../../lib/jwt';
import { randomToken, sha256 } from '../../lib/crypto';
import { badRequest, conflict, forbidden, unauthorized } from '../../lib/errors';
import { audit } from '../../lib/audit';
import { logger } from '../../lib/logger';
import { notify, templates } from '../../lib/notifications';
import { getProfile } from '../users/users.service';
import { consumeSecondFactor } from './two-factor.service';
import type { LoginInput, RegisterInput } from './auth.schema';

const BCRYPT_COST = 12;
// Used to keep login timing constant when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-password', BCRYPT_COST);
// Concurrent refreshes (multi-tab) within this window are rejected without revoking the whole family.
const REUSE_GRACE_MS = 30_000;
const EMAIL_VERIFY_TTL_MS = 24 * 3_600_000;
const PASSWORD_RESET_TTL_MS = 30 * 60_000;

/** Psychologists and admins handle other people's data: shorter sessions and an idle timeout. */
export const isStaff = (role: Role) => role !== 'USER';

async function issueTokens(user: Pick<User, 'id' | 'role'>) {
  const refreshToken = randomToken();
  const refreshMaxAgeMs = isStaff(user.role)
    ? env.STAFF_REFRESH_TOKEN_TTL_HOURS * 3_600_000
    : env.REFRESH_TOKEN_TTL_DAYS * 86_400_000;
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + refreshMaxAgeMs),
    },
  });
  return { accessToken: signAccessToken({ sub: user.id, role: user.role }), refreshToken, refreshMaxAgeMs };
}

// ---------- One-time email links ----------

async function createAuthToken(userId: string, type: AuthTokenType, ttlMs: number) {
  // Only the newest link of each type works.
  await prisma.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } });
  const raw = randomToken(32);
  await prisma.authToken.create({
    data: { userId, type, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + ttlMs) },
  });
  return raw;
}

async function consumeAuthToken(raw: string, type: AuthTokenType) {
  const record = await prisma.authToken.findUnique({
    where: { tokenHash: sha256(raw) },
    include: { user: { select: { id: true, email: true, status: true, emailVerifiedAt: true } } },
  });
  if (!record || record.type !== type || record.usedAt || record.expiresAt < new Date()) return null;
  if (record.user.status !== 'ACTIVE') return null;
  const { count } = await prisma.authToken.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  return count ? record.user : null;
}

/** Links carry the token in the URL fragment so it never reaches server logs or Referer headers. */
const appLink = (path: string, token: string) => `${env.appUrl}${path}#token=${token}`;

async function sendEmailVerification(userId: string, email: string) {
  const raw = await createAuthToken(userId, 'EMAIL_VERIFY', EMAIL_VERIFY_TTL_MS);
  await notify(email, templates.emailVerification(appLink('/verify-email', raw)));
}

export async function resendEmailVerification(req: Request, userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, emailVerifiedAt: true } });
  if (user.emailVerifiedAt) throw conflict('Email sudah terverifikasi');
  await sendEmailVerification(userId, user.email);
  await audit(req, { action: 'auth.email_verification_sent' });
}

export async function verifyEmail(req: Request, token: string) {
  const user = await consumeAuthToken(token, 'EMAIL_VERIFY');
  if (!user) throw badRequest('Tautan verifikasi tidak valid atau sudah kedaluwarsa', 'INVALID_TOKEN');
  if (!user.emailVerifiedAt) {
    await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  }
  await audit(req, { action: 'auth.email_verified', actorId: user.id });
}

// ---------- Password reset ----------

/** Always succeeds from the caller's view; the work runs in the background so timing does not reveal accounts. */
export function requestPasswordReset(req: Request, email: string) {
  void (async () => {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, status: true } });
    if (!user || user.status !== 'ACTIVE') return;
    const raw = await createAuthToken(user.id, 'PASSWORD_RESET', PASSWORD_RESET_TTL_MS);
    await notify(user.email, templates.passwordReset(appLink('/reset-password', raw)));
    await audit(req, { action: 'auth.password_reset_requested', actorId: user.id });
  })().catch((err) => logger.error({ err }, 'Password reset request failed'));
}

/** Two-step verification stays on: the next login still asks for the authenticator code. */
export async function resetPassword(req: Request, token: string, password: string) {
  const user = await consumeAuthToken(token, 'PASSWORD_RESET');
  if (!user) throw badRequest('Tautan atur ulang tidak valid atau sudah kedaluwarsa. Minta tautan baru.', 'INVALID_TOKEN');

  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      // Receiving the link proves the mailbox is active.
      data: { passwordHash: await bcrypt.hash(password, BCRYPT_COST), emailVerifiedAt: user.emailVerifiedAt ?? now },
    }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } }),
    prisma.authToken.updateMany({ where: { userId: user.id, type: 'PASSWORD_RESET', usedAt: null }, data: { usedAt: now } }),
  ]);
  await audit(req, { action: 'auth.password_reset', actorId: user.id });
  void notify(user.email, templates.passwordChanged());
}

// ---------- Register / login ----------

export async function register(req: Request, input: RegisterInput) {
  const exists = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (exists) throw conflict('Email sudah terdaftar');

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: input.email,
        passwordHash: await bcrypt.hash(input.password, BCRYPT_COST),
        fullName: input.fullName,
        role: input.role,
      },
    });
    await tx.consent.create({
      data: { userId: created.id, type: 'TERMS_PRIVACY', policyVersion: env.POLICY_VERSION },
    });
    if (input.role === 'PSYCHOLOGIST') {
      await tx.psychologistProfile.create({ data: { userId: created.id } });
    }
    return created;
  });

  await audit(req, { action: 'auth.register', actorId: user.id, entityType: 'User', entityId: user.id });
  void sendEmailVerification(user.id, user.email).catch((err) => logger.error({ err }, 'Verification email failed'));
  const tokens = await issueTokens(user);
  return { ...tokens, user: await getProfile(user.id) };
}

export type LoginResult =
  | { twoFactorRequired: true; challengeToken: string }
  | (Awaited<ReturnType<typeof issueTokens>> & { twoFactorRequired?: undefined; user: Awaited<ReturnType<typeof getProfile>> });

export async function login(req: Request, input: LoginInput): Promise<LoginResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    await audit(req, { action: 'auth.login_failed', actorId: user?.id ?? null });
    throw unauthorized('Email atau kata sandi salah');
  }
  if (user.status !== 'ACTIVE') throw unauthorized('Akun tidak aktif');
  if (input.portal === 'PSYCHOLOGIST' && user.role !== 'PSYCHOLOGIST') {
    throw forbidden('Akun ini tidak terdaftar sebagai psikolog. Silakan masuk melalui halaman masuk umum.');
  }

  if (user.totpEnabledAt) {
    await audit(req, { action: 'auth.2fa_challenge', actorId: user.id });
    return { twoFactorRequired: true, challengeToken: signTwoFactorChallenge(user.id) };
  }

  await audit(req, { action: 'auth.login', actorId: user.id });
  const tokens = await issueTokens(user);
  return { ...tokens, user: await getProfile(user.id) };
}

export async function completeTwoFactorLogin(req: Request, challengeToken: string, code: string) {
  let userId: string;
  try {
    userId = verifyTwoFactorChallenge(challengeToken);
  } catch {
    throw unauthorized('Waktu verifikasi habis. Silakan masuk ulang.');
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== 'ACTIVE' || !user.totpEnabledAt) throw unauthorized('Waktu verifikasi habis. Silakan masuk ulang.');

  if (!(await consumeSecondFactor(req, user, code))) {
    await audit(req, { action: 'auth.2fa_failed', actorId: user.id });
    throw unauthorized('Kode verifikasi salah atau sudah dipakai');
  }

  await audit(req, { action: 'auth.login', actorId: user.id, metadata: { twoFactor: true } });
  const tokens = await issueTokens(user);
  return { ...tokens, user: await getProfile(user.id) };
}

export async function refresh(req: Request, rawToken: string | undefined) {
  if (!rawToken) throw unauthorized();

  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: sha256(rawToken) },
    include: { user: { select: { id: true, role: true, status: true } } },
  });
  if (!record) throw unauthorized();

  if (record.revokedAt) {
    if (Date.now() - record.revokedAt.getTime() > REUSE_GRACE_MS) {
      await prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await audit(req, { action: 'auth.refresh_reuse_detected', actorId: record.userId });
    }
    throw unauthorized();
  }
  if (record.expiresAt < new Date() || record.user.status !== 'ACTIVE') throw unauthorized();

  // Idle staff sessions end server-side too (closed tab, browser left open), not only via the UI lock.
  if (isStaff(record.user.role) && Date.now() - record.createdAt.getTime() > env.STAFF_IDLE_TIMEOUT_MINUTES * 60_000) {
    await prisma.refreshToken.updateMany({ where: { id: record.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(req, { action: 'auth.idle_timeout', actorId: record.userId });
    throw unauthorized('Sesi berakhir karena tidak aktif');
  }

  // Conditional update guards against two requests rotating the same token.
  const { count } = await prisma.refreshToken.updateMany({
    where: { id: record.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count !== 1) throw unauthorized();

  const tokens = await issueTokens(record.user);
  return { ...tokens, user: await getProfile(record.user.id) };
}

export async function logout(req: Request, rawToken: string | undefined) {
  if (!rawToken) return;
  const { count } = await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count) await audit(req, { action: 'auth.logout' });
}
