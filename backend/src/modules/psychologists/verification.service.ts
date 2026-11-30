import type { Request } from 'express';
import type { DocumentCheckMethod, IdentityCheckMethod, Prisma, ServiceType } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { decrypt } from '../../lib/crypto';
import { audit } from '../../lib/audit';
import { badRequest, notFound } from '../../lib/errors';
import { notify, templates } from '../../lib/notifications';
import {
  type ApplicantFacts,
  canApproveService,
  documentApprovalError,
  namesMatch,
  overallStatus,
  serviceChecklist,
} from './verification';

type Db = Prisma.TransactionClient | typeof prisma;

export async function applicantFacts(db: Db, profileId: string): Promise<ApplicantFacts> {
  const p = await db.psychologistProfile.findUniqueOrThrow({
    where: { id: profileId },
    select: {
      identityCheckedAt: true,
      user: { select: { emailVerifiedAt: true } },
      documents: { select: { type: true, status: true, checkMethod: true, expiresAt: true, practicePlace: true } },
    },
  });
  return { emailVerified: Boolean(p.user.emailVerifiedAt), identityChecked: Boolean(p.identityCheckedAt), documents: p.documents };
}

/** Derives the account-level status from the per-service decisions. */
export async function recomputeStatus(db: Db, profileId: string, actorId?: string) {
  const [profile, services] = await Promise.all([
    db.psychologistProfile.findUniqueOrThrow({ where: { id: profileId }, select: { verificationStatus: true } }),
    db.psychologistService.findMany({ where: { psychologistId: profileId }, select: { status: true } }),
  ]);
  const next = overallStatus(services);
  if (next !== profile.verificationStatus) {
    await db.psychologistProfile.update({
      where: { id: profileId },
      data:
        next === 'VERIFIED'
          ? { verificationStatus: next, verifiedAt: new Date(), verifiedById: actorId ?? null }
          : { verificationStatus: next, verifiedAt: null },
    });
  }
  return next;
}

/** After a document or identity decision changes, approvals that no longer meet the rules go back to review. */
async function revalidateApprovedServices(db: Db, profileId: string) {
  const facts = await applicantFacts(db, profileId);
  const approved = await db.psychologistService.findMany({ where: { psychologistId: profileId, status: 'APPROVED' } });
  const lapsed = approved.filter((s) => !canApproveService(s.type, facts)).map((s) => s.type);
  if (lapsed.length) {
    await db.psychologistService.updateMany({
      where: { psychologistId: profileId, type: { in: lapsed } },
      data: { status: 'PENDING', reviewNote: 'Perlu ditinjau ulang: syarat izin tidak lagi terpenuhi' },
    });
  }
}

// ---------- Psychologist (self) ----------

export async function setOwnServices(req: Request, userId: string, types: ServiceType[]) {
  const profile = await prisma.psychologistProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw notFound('Profil psikolog tidak ditemukan');
  const wanted = [...new Set(types)];

  await prisma.$transaction(async (tx) => {
    await tx.psychologistService.deleteMany({ where: { psychologistId: profile.id, type: { notIn: wanted } } });
    await tx.psychologistService.createMany({
      data: wanted.map((type) => ({ psychologistId: profile.id, type })),
      skipDuplicates: true,
    });
    await recomputeStatus(tx, profile.id);
  });
  await audit(req, { action: 'psychologist.set_services', entityType: 'PsychologistProfile', entityId: profile.id, metadata: { types: wanted } });
}

// ---------- Admin ----------

export async function listForVerification(q: { status: 'PENDING' | 'VERIFIED' | 'REJECTED'; page: number; pageSize: number }) {
  // "Pending" is the work queue: also verified psychologists with a new service or document to review.
  const where: Prisma.PsychologistProfileWhereInput =
    q.status === 'PENDING'
      ? {
          OR: [
            { verificationStatus: 'PENDING' },
            { services: { some: { status: 'PENDING' } } },
            { documents: { some: { status: 'PENDING' } } },
          ],
        }
      : { verificationStatus: q.status };
  const [rows, total] = await prisma.$transaction([
    prisma.psychologistProfile.findMany({
      where,
      include: {
        user: { select: { fullName: true, email: true, status: true, emailVerifiedAt: true } },
        documents: { orderBy: { createdAt: 'desc' } },
        services: { orderBy: { type: 'asc' } },
      },
      orderBy: { createdAt: 'asc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.psychologistProfile.count({ where }),
  ]);
  const now = new Date();
  return {
    items: rows.map((p) => {
      const facts: ApplicantFacts = {
        emailVerified: Boolean(p.user.emailVerifiedAt),
        identityChecked: Boolean(p.identityCheckedAt),
        documents: p.documents,
      };
      return {
        id: p.id,
        fullName: p.user.fullName,
        email: p.user.email,
        emailVerified: facts.emailVerified,
        title: p.title,
        yearsExperience: p.yearsExperience,
        verificationStatus: p.verificationStatus,
        createdAt: p.createdAt,
        identity: p.identityCheckedAt
          ? { method: p.identityCheckMethod, note: p.identityCheckNote, checkedAt: p.identityCheckedAt }
          : null,
        services: p.services.map((s) => ({
          type: s.type,
          status: s.status,
          reviewNote: s.reviewNote,
          reviewedAt: s.reviewedAt,
          checklist: serviceChecklist(s.type, facts, now),
        })),
        documents: p.documents.map((d) => ({
          id: d.id,
          type: d.type,
          number: decrypt(d.numberEnc),
          holderName: d.holderName,
          nameMatches: namesMatch(p.user.fullName, d.holderName),
          issuer: d.issuer,
          practicePlace: d.practicePlace,
          expiresAt: d.expiresAt,
          expired: Boolean(d.expiresAt && d.expiresAt <= now),
          status: d.status,
          reviewNote: d.reviewNote,
          checkMethod: d.checkMethod,
          checkedAt: d.checkedAt,
          createdAt: d.createdAt,
        })),
      };
    }),
    total,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export async function getDocumentForAdmin(req: Request, documentId: string) {
  const doc = await prisma.verificationDocument.findUnique({ where: { id: documentId } });
  if (!doc) throw notFound('Dokumen tidak ditemukan');
  await audit(req, { action: 'admin.view_document', entityType: 'VerificationDocument', entityId: doc.id });
  return doc;
}

async function requireProfile(profileId: string) {
  const profile = await prisma.psychologistProfile.findUnique({ where: { id: profileId }, include: { user: { select: { email: true } } } });
  if (!profile) throw notFound('Psikolog tidak ditemukan');
  return profile;
}

/** Records that the account owner is the person on the licences. Only the method and result are kept. */
export async function recordIdentityCheck(req: Request, profileId: string, input: { method: IdentityCheckMethod; note?: string }) {
  await requireProfile(profileId);
  await prisma.psychologistProfile.update({
    where: { id: profileId },
    data: {
      identityCheckMethod: input.method,
      identityCheckNote: input.note || null,
      identityCheckedAt: new Date(),
      identityCheckedById: req.user!.id,
    },
  });
  await audit(req, {
    action: 'admin.identity_check',
    entityType: 'PsychologistProfile',
    entityId: profileId,
    metadata: { method: input.method },
  });
}

export async function reviewDocument(
  req: Request,
  documentId: string,
  input: { decision: 'APPROVED' | 'REJECTED'; checkMethod?: DocumentCheckMethod; note?: string },
) {
  const doc = await prisma.verificationDocument.findUnique({ where: { id: documentId } });
  if (!doc) throw notFound('Dokumen tidak ditemukan');
  if (input.decision === 'APPROVED') {
    const error = documentApprovalError(doc, input.checkMethod!);
    if (error) throw badRequest(error);
  }

  await prisma.$transaction(async (tx) => {
    await tx.verificationDocument.update({
      where: { id: doc.id },
      data:
        input.decision === 'APPROVED'
          ? { status: 'APPROVED', checkMethod: input.checkMethod, checkedAt: new Date(), checkedById: req.user!.id, reviewNote: input.note || null }
          : { status: 'REJECTED', checkMethod: null, checkedAt: new Date(), checkedById: req.user!.id, reviewNote: input.note },
    });
    await revalidateApprovedServices(tx, doc.psychologistId);
    await recomputeStatus(tx, doc.psychologistId, req.user!.id);
  });
  await audit(req, {
    action: 'admin.review_document',
    entityType: 'VerificationDocument',
    entityId: doc.id,
    metadata: { decision: input.decision, checkMethod: input.checkMethod ?? null },
  });
}

export async function reviewService(
  req: Request,
  profileId: string,
  type: ServiceType,
  input: { decision: 'APPROVED' | 'REJECTED'; note?: string },
) {
  const profile = await requireProfile(profileId);
  const service = await prisma.psychologistService.findUnique({ where: { psychologistId_type: { psychologistId: profileId, type } } });
  if (!service) throw notFound('Psikolog tidak mengajukan layanan ini');

  if (input.decision === 'APPROVED') {
    const missing = serviceChecklist(type, await applicantFacts(prisma, profileId)).filter((c) => !c.met);
    if (missing.length) throw badRequest(`Syarat belum terpenuhi: ${missing.map((m) => m.label).join('; ')}`, 'REQUIREMENTS_NOT_MET');
  }

  await prisma.$transaction(async (tx) => {
    await tx.psychologistService.update({
      where: { psychologistId_type: { psychologistId: profileId, type } },
      data: { status: input.decision, reviewNote: input.note || null, reviewedAt: new Date(), reviewedById: req.user!.id },
    });
    await recomputeStatus(tx, profileId, req.user!.id);
  });
  await audit(req, {
    action: 'admin.review_service',
    entityType: 'PsychologistProfile',
    entityId: profileId,
    metadata: { type, decision: input.decision },
  });
  void notify(profile.user.email, templates.verificationUpdated());
}

/** Rejects the whole application (e.g. identity cannot be confirmed). */
export async function rejectApplication(req: Request, profileId: string, note: string) {
  const profile = await requireProfile(profileId);
  const now = new Date();
  await prisma.$transaction([
    prisma.verificationDocument.updateMany({
      where: { psychologistId: profileId, status: 'PENDING' },
      data: { status: 'REJECTED', reviewNote: note, checkedAt: now, checkedById: req.user!.id },
    }),
    prisma.psychologistService.updateMany({
      where: { psychologistId: profileId },
      data: { status: 'REJECTED', reviewNote: note, reviewedAt: now, reviewedById: req.user!.id },
    }),
    prisma.psychologistProfile.update({
      where: { id: profileId },
      data: { verificationStatus: 'REJECTED', verifiedAt: null, verifiedById: req.user!.id },
    }),
  ]);
  await audit(req, { action: 'admin.reject_psychologist', entityType: 'PsychologistProfile', entityId: profileId });
  void notify(profile.user.email, templates.verificationUpdated());
}
