'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RequireRole } from '@/components/RequireRole';
import { AdminNav } from '@/components/AdminNav';
import { api, apiBlob, ApiError } from '@/lib/api';
import { formatDateTime, formatFullDate } from '@/lib/format';
import { DOCUMENT_INFO, REVIEW_STATUS, SERVICE_INFO } from '@/lib/labels';
import type { ChecklistItem, DocumentType, Paginated, ReviewStatus, ServiceType, VerificationStatus } from '@/lib/types';

const HIMPSI_DIRECTORY = 'https://himpsi.or.id/cari-psikolog';
const CLINICAL_REFERENCE =
  'https://www.ipkindonesia.or.id/media/2026/05/SE_Dirjen_SDMK_No_1596_Thn_2026_ttg_Penyelenggaraan_Registrasi_dan_Perizinan_Bagi_Psikolog_Klinis.pdf';

type IdentityMethod = 'VIDEO_CALL' | 'REGISTERED_CONTACT' | 'EKYC_PROVIDER';
type CheckMethod = 'REGISTRY_LOOKUP' | 'ISSUER_CONFIRMATION';

const IDENTITY_METHODS: Record<IdentityMethod, string> = {
  VIDEO_CALL: 'Panggilan video: identitas resmi ditunjukkan langsung (tidak disalin/difoto)',
  REGISTERED_CONTACT: 'Konfirmasi lewat kontak yang terdaftar di penerbit (HIMPSI/KKI)',
  EKYC_PROVIDER: 'Layanan e-KYC tersertifikasi (hanya hasil yang disimpan)',
};

const CHECK_METHODS: Record<CheckMethod, string> = {
  REGISTRY_LOOKUP: 'Dicocokkan di direktori/registri penerbit',
  ISSUER_CONFIRMATION: 'Dikonfirmasi langsung ke penerbit',
};

interface ApplicantDocument {
  id: string;
  type: DocumentType;
  number: string;
  holderName: string | null;
  nameMatches: boolean;
  issuer: string | null;
  practicePlace: string | null;
  expiresAt: string | null;
  expired: boolean;
  status: ReviewStatus;
  reviewNote: string | null;
  checkMethod: CheckMethod | null;
  checkedAt: string | null;
  createdAt: string;
}

interface Applicant {
  id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  title: string | null;
  yearsExperience: number;
  verificationStatus: VerificationStatus;
  createdAt: string;
  identity: { method: IdentityMethod; note: string | null; checkedAt: string } | null;
  services: Array<{ type: ServiceType; status: ReviewStatus; reviewNote: string | null; reviewedAt: string | null; checklist: ChecklistItem[] }>;
  documents: ApplicantDocument[];
}

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Gagal memproses');

async function openDocument(id: string) {
  const blob = await apiBlob(`/admin/documents/${id}/file`);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function StatusPill({ status }: { status: ReviewStatus }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${REVIEW_STATUS[status].className}`}>{REVIEW_STATUS[status].label}</span>;
}

function IdentityCheck({ a, run }: { a: Applicant; run: (fn: () => Promise<unknown>) => void }) {
  const [editing, setEditing] = useState(!a.identity);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(() =>
      api(`/admin/psychologists/${a.id}/identity`, {
        method: 'POST',
        body: { method: f.get('method'), nameMatches: f.get('nameMatches') === 'on', note: String(f.get('note') ?? '') || undefined },
      }),
    );
  };
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-bold">1. Identitas pemohon</h3>
      <p className="text-xs text-slate-500">
        Pastikan pemilik akun adalah orang yang tercantum di dokumen. Jangan meminta atau menyimpan salinan KTP; catat hanya
        cara dan hasil pemeriksaannya.
      </p>
      {a.identity && !editing ? (
        <p className="text-sm">
          ✓ Dicek {formatDateTime(a.identity.checkedAt)}: {IDENTITY_METHODS[a.identity.method]}
          {a.identity.note && <span className="text-slate-600"> · {a.identity.note}</span>}{' '}
          <button type="button" onClick={() => setEditing(true)} className="text-teal-700 hover:underline">
            Perbarui
          </button>
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-2 rounded-2xl bg-slate-50 p-3 text-sm">
          <select name="method" required defaultValue={a.identity?.method ?? 'VIDEO_CALL'} className="input">
            {Object.entries(IDENTITY_METHODS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <label className="flex items-start gap-2">
            <input name="nameMatches" type="checkbox" required className="mt-1" />
            <span>
              Nama di identitas resmi sama dengan nama akun (<strong>{a.fullName}</strong>) dan nama di dokumen profesi
            </span>
          </label>
          <input name="note" maxLength={300} placeholder="Catatan singkat (jangan tulis NIK/nomor identitas)" className="input" />
          <button type="submit" className="btn-secondary">
            Catat pemeriksaan identitas
          </button>
        </form>
      )}
    </section>
  );
}

function DocumentRow({ d, accountName, run }: { d: ApplicantDocument; accountName: string; run: (fn: () => Promise<unknown>) => void }) {
  const legacy = d.type === 'SIPP';
  const [method, setMethod] = useState<CheckMethod>(legacy ? 'ISSUER_CONFIRMATION' : 'REGISTRY_LOOKUP');
  const [note, setNote] = useState('');
  const review = (decision: 'APPROVED' | 'REJECTED') =>
    run(() =>
      api(`/admin/documents/${d.id}/review`, {
        method: 'POST',
        body: decision === 'APPROVED' ? { decision, checkMethod: method, note: note || undefined } : { decision, note },
      }),
    );
  const himpsi = d.type === 'STR_HIMPSI' || d.type === 'SILP' || legacy;

  return (
    <li className="space-y-2 rounded-2xl border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{DOCUMENT_INFO[d.type].label}</p>
          <p className="text-slate-700">
            No. {d.number} · {d.issuer ?? 'penerbit tidak diisi'}
          </p>
          <p className={d.nameMatches ? 'text-teal-800' : 'font-semibold text-amber-800'}>
            Nama di dokumen: {d.holderName ?? '—'} {d.nameMatches ? '✓ cocok dengan akun' : `⚠ beda dengan nama akun (${accountName})`}
          </p>
          {d.practicePlace && <p className="text-slate-600">Tempat praktik: {d.practicePlace}</p>}
          <p className={d.expired ? 'font-semibold text-red-700' : 'text-slate-500'}>
            {d.expiresAt ? `Berlaku s.d. ${formatFullDate(d.expiresAt)}${d.expired ? ' (kedaluwarsa)' : ''}` : 'Tanpa tanggal kedaluwarsa'}
          </p>
          {d.checkMethod && d.checkedAt && (
            <p className="text-xs text-slate-500">
              {CHECK_METHODS[d.checkMethod]} · {formatDateTime(d.checkedAt)}
            </p>
          )}
          {d.reviewNote && <p className="text-xs text-red-700">Catatan: {d.reviewNote}</p>}
        </div>
        <span className="flex flex-col items-end gap-1">
          <StatusPill status={d.status} />
          <button type="button" onClick={() => openDocument(d.id).catch(() => undefined)} className="text-teal-700 hover:underline">
            Lihat file
          </button>
          {himpsi && (
            <a href={HIMPSI_DIRECTORY} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline">
              Direktori HIMPSI ↗
            </a>
          )}
        </span>
      </div>
      {d.status !== 'APPROVED' && (
        <div className="flex flex-wrap items-center gap-2">
          <select value={method} onChange={(e) => setMethod(e.target.value as CheckMethod)} disabled={legacy} aria-label="Cara pemeriksaan" className="input max-w-xs">
            {Object.entries(CHECK_METHODS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => review('APPROVED')} disabled={d.expired} className="btn-primary px-3 py-1.5">
            Setujui dokumen
          </button>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Alasan jika ditolak" aria-label="Alasan penolakan dokumen" className="input max-w-xs" />
          <button
            type="button"
            onClick={() => review('REJECTED')}
            disabled={note.trim().length < 5}
            className="rounded-full border border-red-300 px-3 py-1.5 text-red-700 disabled:opacity-50"
          >
            Tolak
          </button>
          {legacy && <p className="w-full text-xs text-amber-800">SIPP lama dalam masa transisi wajib dikonfirmasi langsung ke penerbit.</p>}
        </div>
      )}
    </li>
  );
}

function ServiceReview({ a, s, run }: { a: Applicant; s: Applicant['services'][number]; run: (fn: () => Promise<unknown>) => void }) {
  const [note, setNote] = useState('');
  const ready = s.checklist.every((c) => c.met);
  const review = (decision: 'APPROVED' | 'REJECTED') =>
    run(() =>
      api(`/admin/psychologists/${a.id}/services/${s.type}/review`, {
        method: 'POST',
        body: decision === 'APPROVED' ? { decision } : { decision, note },
      }),
    );
  return (
    <li className="space-y-2 rounded-2xl border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{SERVICE_INFO[s.type].label}</p>
        <StatusPill status={s.status} />
      </div>
      <ul className="space-y-0.5">
        {s.checklist.map((c) => (
          <li key={c.key} className={c.met ? 'text-teal-800' : 'text-slate-600'}>
            {c.met ? '✓' : '✗'} {c.label}
          </li>
        ))}
      </ul>
      {s.type === 'CLINICAL' && (
        <p className="text-xs text-slate-500">
          Layanan klinis tidak boleh disetujui hanya berdasarkan SILP.{' '}
          <a href={CLINICAL_REFERENCE} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline">
            SE Dirjen SDMK tentang psikolog klinis ↗
          </a>
        </p>
      )}
      {s.reviewNote && <p className="text-xs text-red-700">Catatan: {s.reviewNote}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {s.status !== 'APPROVED' && (
          <button type="button" onClick={() => review('APPROVED')} disabled={!ready} className="btn-primary px-3 py-1.5">
            Setujui layanan
          </button>
        )}
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Alasan penolakan" aria-label="Alasan penolakan layanan" className="input max-w-xs" />
        <button
          type="button"
          onClick={() => review('REJECTED')}
          disabled={note.trim().length < 5}
          className="rounded-full border border-red-300 px-3 py-1.5 text-red-700 disabled:opacity-50"
        >
          {s.status === 'APPROVED' ? 'Cabut persetujuan' : 'Tolak layanan'}
        </button>
      </div>
    </li>
  );
}

function ApplicantCard({ a, onDone }: { a: Applicant; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejectNote, setRejectNote] = useState('');

  const run = (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    fn()
      .then(onDone)
      .catch((e) => setError(errorText(e)))
      .finally(() => setBusy(false));
  };

  return (
    <article className={`card space-y-5 ${busy ? 'opacity-70' : ''}`} aria-busy={busy}>
      <header className="flex flex-wrap justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{a.fullName}</h2>
          <p className="text-sm text-slate-500">
            {a.email} · {a.emailVerified ? 'email terverifikasi ✓' : 'email belum terverifikasi'} · {a.title ?? 'tanpa gelar'} ·{' '}
            {a.yearsExperience} th
          </p>
        </div>
        <span className="text-xs text-slate-500">Daftar {formatDateTime(a.createdAt)}</span>
      </header>

      <IdentityCheck a={a} run={run} />

      <section className="space-y-2">
        <h3 className="text-sm font-bold">2. Dokumen izin</h3>
        {a.documents.length === 0 ? (
          <p className="text-sm text-slate-500">Belum mengunggah dokumen.</p>
        ) : (
          <ul className="space-y-2">
            {a.documents.map((d) => (
              <DocumentRow key={d.id} d={d} accountName={a.fullName} run={run} />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-bold">3. Layanan yang diajukan</h3>
        {a.services.length === 0 ? (
          <p className="text-sm text-slate-500">Belum memilih layanan.</p>
        ) : (
          <ul className="space-y-2">
            {a.services.map((s) => (
              <ServiceReview key={s.type} a={a} s={s} run={run} />
            ))}
          </ul>
        )}
      </section>

      {a.verificationStatus !== 'REJECTED' && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <input
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            maxLength={500}
            placeholder="Alasan menolak seluruh pengajuan (mis. identitas tidak bisa dipastikan)"
            aria-label="Alasan menolak seluruh pengajuan"
            className="input max-w-md"
          />
          <button
            type="button"
            disabled={rejectNote.trim().length < 5}
            onClick={() => run(() => api(`/admin/psychologists/${a.id}/reject`, { method: 'POST', body: { note: rejectNote } }))}
            className="rounded-full border border-red-300 px-4 py-2 text-sm text-red-700 disabled:opacity-50"
          >
            Tolak seluruh pengajuan
          </button>
        </footer>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </article>
  );
}

function VerificationQueue() {
  const [status, setStatus] = useState<VerificationStatus>('PENDING');
  const [data, setData] = useState<Paginated<Applicant> | null>(null);

  const load = useCallback(() => {
    api<Paginated<Applicant>>(`/admin/psychologists?status=${status}`).then(setData);
  }, [status]);
  useEffect(load, [load]);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Verifikasi psikolog</h1>
        <select value={status} onChange={(e) => setStatus(e.target.value as VerificationStatus)} aria-label="Filter status" className="input max-w-56">
          <option value="PENDING">Perlu ditinjau</option>
          <option value="VERIFIED">Terverifikasi</option>
          <option value="REJECTED">Ditolak</option>
        </select>
      </div>
      <p className="mb-6 text-sm text-slate-600">
        Pastikan dua hal: pemilik akun adalah orang di dokumen, dan ia berwenang memberi layanan yang diajukan. Email
        terverifikasi atau ijazah saja tidak cukup.{' '}
        <a href={HIMPSI_DIRECTORY} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline">
          Direktori HIMPSI ↗
        </a>
      </p>
      {data?.items.length === 0 && <p className="text-sm text-slate-500">Tidak ada data.</p>}
      <div className="space-y-4">
        {data?.items.map((a) => <ApplicantCard key={a.id} a={a} onDone={load} />)}
      </div>
    </div>
  );
}

export default function AdminVerificationPage() {
  return (
    <RequireRole roles={['ADMIN']}>
      <AdminNav />
      <VerificationQueue />
    </RequireRole>
  );
}
