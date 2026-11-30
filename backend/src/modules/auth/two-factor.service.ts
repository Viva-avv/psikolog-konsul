import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import type { Request } from 'express';
import type { User } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { decrypt, encrypt, sha256 } from '../../lib/crypto';
import { audit } from '../../lib/audit';
import { badRequest, conflict, unauthorized } from '../../lib/errors';
import { notify, templates } from '../../lib/notifications';
import {
  generateRecoveryCodes,
  generateTotpSecret,
  normalizeRecoveryCode,
  otpauthUrl,
  verifyTotp,
} from '../../lib/totp';

type FactorUser = Pick<User, 'id' | 'totpSecretEnc' | 'totpEnabledAt' | 'recoveryCodeHashes'>;

const hashRecoveryCode = (code: string) => sha256(`recovery:${normalizeRecoveryCode(code)}`);

/**
 * Verifies an authenticator code (each time step usable once) or burns a recovery code.
 * Conditional updates make concurrent use of the same code succeed at most once.
 */
export async function consumeSecondFactor(req: Request | null, user: FactorUser, rawCode: string): Promise<boolean> {
  if (!user.totpEnabledAt || !user.totpSecretEnc) return false;
  const code = rawCode.replace(/\s/g, '');

  if (/^\d{6}$/.test(code)) {
    const step = verifyTotp(decrypt(user.totpSecretEnc), code);
    if (step === null) return false;
    const { count } = await prisma.user.updateMany({
      where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    return count === 1;
  }

  const hash = hashRecoveryCode(code);
  if (!user.recoveryCodeHashes.includes(hash)) return false;
  const { count } = await prisma.user.updateMany({
    where: { id: user.id, recoveryCodeHashes: { equals: user.recoveryCodeHashes } },
    data: { recoveryCodeHashes: user.recoveryCodeHashes.filter((h) => h !== hash) },
  });
  if (count === 1) {
    await audit(req, {
      action: 'auth.recovery_code_used',
      actorId: user.id,
      metadata: { remaining: user.recoveryCodeHashes.length - 1 },
    });
  }
  return count === 1;
}

async function loadUser(userId: string) {
  return prisma.user.findUniqueOrThrow({ where: { id: userId } });
}

function newRecoveryCodes() {
  const codes = generateRecoveryCodes();
  return { codes, hashes: codes.map(hashRecoveryCode) };
}

export async function startSetup(req: Request, userId: string) {
  const user = await loadUser(userId);
  if (user.totpEnabledAt) throw conflict('Verifikasi dua langkah sudah aktif');

  // A new secret each time setup is (re)started; it only takes effect after a correct code.
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { id: userId }, data: { totpSecretEnc: encrypt(secret), totpLastStep: null } });
  await audit(req, { action: 'auth.2fa_setup_started' });

  const url = otpauthUrl(secret, user.email);
  return { secret, otpauthUrl: url, qrDataUrl: await QRCode.toDataURL(url, { margin: 1, width: 220 }) };
}

export async function enable(req: Request, userId: string, code: string) {
  const user = await loadUser(userId);
  if (user.totpEnabledAt) throw conflict('Verifikasi dua langkah sudah aktif');
  if (!user.totpSecretEnc) throw badRequest('Mulai pengaturan verifikasi dua langkah terlebih dahulu');

  const step = verifyTotp(decrypt(user.totpSecretEnc), code);
  if (step === null) throw badRequest('Kode tidak cocok. Pastikan jam di ponsel Anda tepat, lalu coba lagi.', 'INVALID_CODE');

  const { codes, hashes } = newRecoveryCodes();
  await prisma.user.update({
    where: { id: userId },
    data: { totpEnabledAt: new Date(), totpLastStep: step, recoveryCodeHashes: hashes },
  });
  await audit(req, { action: 'auth.2fa_enabled' });
  void notify(user.email, templates.twoFactorChanged(true));
  return { recoveryCodes: codes };
}

export async function disable(req: Request, userId: string, password: string, code: string) {
  const user = await loadUser(userId);
  if (!user.totpEnabledAt) throw badRequest('Verifikasi dua langkah belum aktif');
  if (!(await bcrypt.compare(password, user.passwordHash))) throw unauthorized('Kata sandi salah');
  if (!(await consumeSecondFactor(req, user, code))) throw badRequest('Kode verifikasi salah atau sudah dipakai', 'INVALID_CODE');

  await prisma.user.update({
    where: { id: userId },
    data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, recoveryCodeHashes: [] },
  });
  await audit(req, { action: 'auth.2fa_disabled' });
  void notify(user.email, templates.twoFactorChanged(false));
}

export async function regenerateRecoveryCodes(req: Request, userId: string, code: string) {
  const user = await loadUser(userId);
  if (!user.totpEnabledAt) throw badRequest('Verifikasi dua langkah belum aktif');
  if (!(await consumeSecondFactor(req, user, code))) throw badRequest('Kode verifikasi salah atau sudah dipakai', 'INVALID_CODE');

  const { codes, hashes } = newRecoveryCodes();
  await prisma.user.update({ where: { id: userId }, data: { recoveryCodeHashes: hashes } });
  await audit(req, { action: 'auth.2fa_recovery_regenerated' });
  return { recoveryCodes: codes };
}

export async function status(userId: string) {
  const user = await loadUser(userId);
  return { enabled: Boolean(user.totpEnabledAt), enabledAt: user.totpEnabledAt, recoveryCodesLeft: user.recoveryCodeHashes.length };
}
