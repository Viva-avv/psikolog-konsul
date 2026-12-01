import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { prisma } from '../../lib/prisma';
import { audit } from '../../lib/audit';
import { decrypt, decryptJson } from '../../lib/crypto';
import { unauthorized } from '../../lib/errors';

/** UU PDP right of access: everything stored about the user, decrypted, in one JSON document. */
export async function exportData(req: Request, userId: string) {
  const [user, consents, bookings, assessments, summaries, selfTests, moodEntries, relaxSessions, gratitudeNotes, jarDecor, wardrobe, plusPurchases, conversations, sentMessages, sessionSummaries] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, fullName: true, role: true, createdAt: true, emailVerifiedAt: true, totpEnabledAt: true },
    }),
    prisma.consent.findMany({
      where: { userId },
      select: { type: true, scopeRef: true, policyVersion: true, grantedAt: true, revokedAt: true },
    }),
    prisma.booking.findMany({
      where: { userId },
      select: {
        id: true,
        status: true,
        mode: true,
        price: true,
        sessionFee: true,
        platformFee: true,
        platformFeeWaived: true,
        service: true,
        createdAt: true,
        slot: { select: { startAt: true, endAt: true } },
        psychologist: { select: { user: { select: { fullName: true } } } },
        payment: { select: { status: true, amount: true, paidAt: true } },
      },
    }),
    prisma.assessment.findMany({ where: { userId } }),
    prisma.assessmentSummary.findMany({ where: { userId } }),
    prisma.selfTestResult.findMany({ where: { userId } }),
    prisma.moodEntry.findMany({ where: { userId }, orderBy: { entryDate: 'asc' } }),
    prisma.relaxSession.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    prisma.gratitudeNote.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
    prisma.gratitudeJarDecor.findUnique({ where: { userId }, select: { theme: true, motif: true, lid: true, updatedAt: true } }),
    prisma.frogWardrobe.findUnique({ where: { userId } }),
    prisma.plusPurchase.findMany({
      where: { userId },
      select: { amount: true, status: true, paymentType: true, startsAt: true, endsAt: true, paidAt: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.aiConversation.findMany({ where: { userId }, include: { messages: { orderBy: { createdAt: 'asc' } } } }),
    prisma.chatMessage.findMany({ where: { senderId: userId }, orderBy: { createdAt: 'asc' } }),
    // Summaries psychologists shared with the user (internal clinical notes are not the user's to export).
    prisma.sessionNote.findMany({
      where: { booking: { userId }, sharedAt: { not: null } },
      select: { bookingId: true, sharedAt: true, clientSummaryEnc: true },
      orderBy: { sharedAt: 'asc' },
    }),
  ]);

  await audit(req, { action: 'user.export', entityType: 'User', entityId: userId });

  return {
    exportedAt: new Date().toISOString(),
    user,
    consents,
    bookings: bookings.map((b) => ({
      id: b.id,
      status: b.status,
      mode: b.mode,
      price: b.price,
      sessionFee: b.sessionFee,
      platformFee: b.platformFee,
      platformFeeWaived: b.platformFeeWaived,
      service: b.service,
      createdAt: b.createdAt,
      startAt: b.slot.startAt,
      endAt: b.slot.endAt,
      psychologist: b.psychologist.user.fullName,
      payment: b.payment,
    })),
    assessments: assessments.map((a) => ({ type: a.type, createdAt: a.createdAt, ...decryptJson<object>(a.resultEnc) })),
    assessmentSummaries: summaries.map((s) => ({ createdAt: s.createdAt, ...decryptJson<object>(s.contentEnc) })),
    selfTestResults: selfTests.map((r) => ({ type: r.type, createdAt: r.createdAt, ...decryptJson<object>(r.resultEnc) })),
    moodEntries: moodEntries.map((m) => ({
      date: m.entryDate.toISOString().slice(0, 10),
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      ...decryptJson<object>(m.contentEnc),
    })),
    relaxSessions: relaxSessions.map((r) => ({ createdAt: r.createdAt, ...decryptJson<object>(r.contentEnc) })),
    gratitudeNotes: gratitudeNotes.map((g) => ({ createdAt: g.createdAt, ...decryptJson<object>(g.contentEnc) })),
    gratitudeJarDecor: jarDecor,
    frogWardrobe: wardrobe,
    plusPurchases,
    aiConversations: conversations.map((c) => ({
      id: c.id,
      status: c.status,
      createdAt: c.createdAt,
      messages: c.messages.map((m) => ({ role: m.role, content: decrypt(m.contentEnc), createdAt: m.createdAt })),
    })),
    sessionMessagesSent: sentMessages.map((m) => ({
      bookingId: m.bookingId,
      content: decrypt(m.contentEnc),
      createdAt: m.createdAt,
    })),
    sessionSummariesFromPsychologist: sessionSummaries.map((s) => ({
      bookingId: s.bookingId,
      sharedAt: s.sharedAt,
      summary: s.clientSummaryEnc ? decrypt(s.clientSummaryEnc) : '',
    })),
  };
}

/**
 * UU PDP right to erasure. Personal and health data are deleted; booking/payment records and paid Ruang Pulih Plus
 * periods are kept (anonymised) for financial record-keeping obligations. Remaining Plus time ends with the account.
 */
export async function deleteAccount(req: Request, userId: string, password: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(password, user.passwordHash))) throw unauthorized('Password salah');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const request = await tx.dataDeletionRequest.create({ data: { userId } });

    const upcoming = await tx.booking.findMany({
      where: { userId, status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] }, slot: { startAt: { gt: now } } },
      select: { id: true, slotId: true },
    });
    for (const b of upcoming) {
      await tx.booking.update({ where: { id: b.id }, data: { status: 'CANCELLED', holdExpiresAt: null, sharedSummaryId: null } });
      await tx.availabilitySlot.update({ where: { id: b.slotId }, data: { status: 'AVAILABLE' } });
      await tx.payment.updateMany({ where: { bookingId: b.id, status: 'SETTLED' }, data: { refundRequired: true } });
      await tx.payment.updateMany({ where: { bookingId: b.id, status: 'PENDING' }, data: { status: 'FAILED' } });
    }

    await tx.aiConversation.deleteMany({ where: { userId } });
    await tx.assessmentSummary.deleteMany({ where: { userId } });
    await tx.assessment.deleteMany({ where: { userId } });
    await tx.selfTestResult.deleteMany({ where: { userId } });
    await tx.moodEntry.deleteMany({ where: { userId } });
    await tx.relaxSession.deleteMany({ where: { userId } });
    await tx.gratitudeNote.deleteMany({ where: { userId } });
    await tx.gratitudeJarDecor.deleteMany({ where: { userId } });
    await tx.frogWardrobe.deleteMany({ where: { userId } });
    await tx.plusPurchase.updateMany({ where: { userId, status: 'PENDING' }, data: { status: 'FAILED' } });
    await tx.chatMessage.deleteMany({ where: { senderId: userId } });
    await tx.refreshToken.deleteMany({ where: { userId } });
    await tx.authToken.deleteMany({ where: { userId } });
    await tx.consent.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.crisisIncident.updateMany({ where: { userId }, data: { userId: null } });

    await tx.user.update({
      where: { id: userId },
      data: {
        email: `deleted+${userId}@deleted.invalid`,
        fullName: 'Pengguna terhapus',
        passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 4),
        emailVerifiedAt: null,
        totpSecretEnc: null,
        totpEnabledAt: null,
        totpLastStep: null,
        recoveryCodeHashes: [],
        status: 'DELETED',
        deletedAt: now,
      },
    });
    await tx.dataDeletionRequest.update({ where: { id: request.id }, data: { status: 'COMPLETED', completedAt: now } });
  });

  await audit(req, { action: 'user.delete_account', actorId: userId, entityType: 'User', entityId: userId });
}
