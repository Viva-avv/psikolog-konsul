import type {
  DocumentCheckMethod,
  DocumentStatus,
  DocumentType,
  ReviewStatus,
  ServiceType,
  VerificationStatus,
} from '@prisma/client';

/*
 * Professional verification rules (Indonesia). Two things must hold before a service is approved:
 * 1. the account owner is the person named on the documents (email verified + identity check, no ID copy kept), and
 * 2. they hold the licences required for that specific service, checked against the issuer.
 */

export const SERVICE_TYPES = ['NON_CLINICAL', 'CLINICAL'] as const satisfies readonly ServiceType[];
export const DOCUMENT_TYPES = ['STR_HIMPSI', 'SILP', 'SIPP', 'STR_KKI', 'SIP'] as const satisfies readonly DocumentType[];

/** Each entry must be satisfied by one approved document of any of the listed types. */
export const SERVICE_REQUIREMENTS: Record<ServiceType, Array<{ label: string; anyOf: DocumentType[] }>> = {
  NON_CLINICAL: [
    { label: 'STR dari HIMPSI', anyOf: ['STR_HIMPSI'] },
    { label: 'SILP, atau SIPP lama yang sudah dikonfirmasi ke penerbit (masa transisi)', anyOf: ['SILP', 'SIPP'] },
  ],
  // Clinical practice is regulated as a health profession: a SILP never qualifies.
  CLINICAL: [
    { label: 'STR Psikolog Klinis dari Konsil Kesehatan Indonesia', anyOf: ['STR_KKI'] },
    { label: 'SIP yang sesuai dengan tempat praktik', anyOf: ['SIP'] },
  ],
};

export const documentTypesFor = (type: ServiceType) => SERVICE_REQUIREMENTS[type].flatMap((r) => r.anyOf);

export interface DocumentFacts {
  type: DocumentType;
  status: DocumentStatus;
  checkMethod: DocumentCheckMethod | null;
  expiresAt: Date | null;
  practicePlace: string | null;
}

/** Why a document cannot be approved with this check method, or null when it can. */
export function documentApprovalError(
  doc: Pick<DocumentFacts, 'type' | 'expiresAt' | 'practicePlace'>,
  method: DocumentCheckMethod,
  now = new Date(),
): string | null {
  if (doc.expiresAt && doc.expiresAt <= now) return 'Dokumen sudah kedaluwarsa';
  if (doc.type === 'SIPP' && method !== 'ISSUER_CONFIRMATION') {
    return 'SIPP lama dalam masa transisi harus dikonfirmasi langsung ke penerbit';
  }
  if (doc.type === 'SIP' && !doc.practicePlace) return 'SIP harus mencantumkan tempat praktik';
  return null;
}

/** A document counts toward a service only when approved after a registry/issuer check and still valid. */
export function documentCounts(doc: DocumentFacts, now = new Date()) {
  return doc.status === 'APPROVED' && doc.checkMethod !== null && documentApprovalError(doc, doc.checkMethod, now) === null;
}

export interface ApplicantFacts {
  emailVerified: boolean;
  identityChecked: boolean;
  documents: DocumentFacts[];
}

export interface ChecklistItem {
  key: string;
  label: string;
  met: boolean;
}

export function serviceChecklist(type: ServiceType, facts: ApplicantFacts, now = new Date()): ChecklistItem[] {
  return [
    { key: 'email', label: 'Email aktif sudah diverifikasi', met: facts.emailVerified },
    {
      key: 'identity',
      label: 'Pemilik akun cocok dengan nama di dokumen profesi (tanpa menyimpan salinan KTP)',
      met: facts.identityChecked,
    },
    ...SERVICE_REQUIREMENTS[type].map((req, i) => ({
      key: `licence-${i}`,
      label: req.label,
      met: facts.documents.some((d) => req.anyOf.includes(d.type) && documentCounts(d, now)),
    })),
  ];
}

export const canApproveService = (type: ServiceType, facts: ApplicantFacts, now = new Date()) =>
  serviceChecklist(type, facts, now).every((item) => item.met);

/** Verified as soon as one service is approved; rejected only when every requested service is. */
export function overallStatus(services: Array<{ status: ReviewStatus }>): VerificationStatus {
  if (services.some((s) => s.status === 'APPROVED')) return 'VERIFIED';
  if (services.length > 0 && services.every((s) => s.status === 'REJECTED')) return 'REJECTED';
  return 'PENDING';
}

const HONORIFICS = /^(prof|dr|drs|dra|ir|hj|h|apt)\.?\s+/;

/** Hint for the admin only: ignores case, punctuation, honorifics, and degrees written after a comma. */
export function namesMatch(accountName: string, documentName: string | null) {
  if (!documentName) return false;
  const norm = (s: string) => {
    let n = s.toLowerCase().split(',')[0].trim();
    while (HONORIFICS.test(n)) n = n.replace(HONORIFICS, '');
    return n.replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
  };
  return norm(accountName) !== '' && norm(accountName) === norm(documentName);
}

/** Identity notes must never hold an NIK (16 digits); the check result is enough. */
export const containsNik = (text: string) => /\d{16}/.test(text.replace(/[\s.-]/g, ''));
