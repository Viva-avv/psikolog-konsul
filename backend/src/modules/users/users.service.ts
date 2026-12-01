import { prisma } from '../../lib/prisma';
import { forbidden, notFound } from '../../lib/errors';
import { getMembership } from '../plus/plus.service';

export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      createdAt: true,
      emailVerifiedAt: true,
      totpEnabledAt: true,
      psychologistProfile: { select: { id: true, verificationStatus: true } },
    },
  });
  if (!user) throw notFound('Pengguna tidak ditemukan');
  const { emailVerifiedAt, totpEnabledAt, ...rest } = user;
  return {
    ...rest,
    emailVerified: Boolean(emailVerifiedAt),
    twoFactorEnabled: Boolean(totpEnabledAt),
    // Clients only: decides which prices to show (Plus members pay no admin fee).
    plus: user.role === 'USER' ? await getMembership(userId) : null,
  };
}

export async function updateProfile(userId: string, data: { fullName?: string }) {
  if (data.fullName !== undefined) {
    const profile = await prisma.psychologistProfile.findUnique({ where: { userId }, select: { verificationStatus: true } });
    // The legal name was matched against licences during verification.
    if (profile?.verificationStatus === 'VERIFIED') {
      throw forbidden('Nama psikolog terverifikasi hanya bisa diubah melalui admin karena dicocokkan dengan dokumen izin');
    }
  }
  await prisma.user.update({ where: { id: userId }, data });
  return getProfile(userId);
}
