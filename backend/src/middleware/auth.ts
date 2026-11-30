import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { verifyAccessToken } from '../lib/jwt';
import { prisma } from '../lib/prisma';
import { AppError, forbidden, unauthorized } from '../lib/errors';

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized());

  let payload;
  try {
    payload = verifyAccessToken(header.slice(7));
  } catch {
    return next(unauthorized('Token tidak valid atau kedaluwarsa'));
  }

  // Re-check status so suspensions/role changes take effect before token expiry.
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, role: true, status: true },
  });
  if (!user || user.status !== 'ACTIVE') return next(unauthorized('Akun tidak aktif'));

  req.user = { id: user.id, role: user.role };
  next();
}

/** Public routes that behave differently for signed-in users. A present but invalid token still yields 401. */
export function optionalAuthenticate(req: Request, res: Response, next: NextFunction) {
  if (!req.headers.authorization) return next();
  return authenticate(req, res, next);
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };

/**
 * Psychologists may sign in and complete their profile at any time, but client data only opens once the account is
 * approved for at least one service AND protected by two-step verification. Checked on every request, so a
 * rejection or disabling 2FA takes effect immediately.
 */
export async function assertClientDataClearance(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { totpEnabledAt: true, psychologistProfile: { select: { verificationStatus: true } } },
  });
  if (user?.psychologistProfile?.verificationStatus !== 'VERIFIED') {
    throw new AppError(403, 'VERIFICATION_REQUIRED', 'Data klien baru bisa dibuka setelah akun Anda disetujui');
  }
  if (!user.totpEnabledAt) {
    throw new AppError(403, 'TWO_FACTOR_REQUIRED', 'Aktifkan verifikasi dua langkah untuk membuka data klien');
  }
}

/** No-op for other roles; mount after `authenticate`. */
export async function requireClientDataClearance(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role === 'PSYCHOLOGIST') await assertClientDataClearance(req.user.id);
  next();
}
