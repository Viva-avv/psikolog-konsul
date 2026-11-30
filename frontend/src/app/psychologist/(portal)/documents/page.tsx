'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime, formatFullDate } from '@/lib/format';
import { DOCUMENT_INFO, REVIEW_STATUS, SERVICE_DOCUMENTS, SERVICE_INFO } from '@/lib/labels';
import type { DocumentType, OwnProfile, VerificationDocument } from '@/lib/types';

const TYPES = Object.keys(DOCUMENT_INFO) as DocumentType[];

function Requirements({ profile, docs }: { profile: OwnProfile; docs: VerificationDocument[] }) {
  if (!profile.requestedServices.length) {
    return (
      <p className="rounded-2xl bg-butter/60 p-3 text-sm text-slate-800">
        Pilih dulu layanan yang akan Anda berikan di{' '}
        <Link href="/psychologist/services" className="font-semibold underline">
          Layanan & Tarif
        </Link>{' '}
        agar kami tahu izin mana yang perlu diperiksa.
      </p>
    );
  }
  const stateOf = (types: DocumentType[]) => {
    const matching = docs.filter((d) => types.includes(d.type));
    if (matching.some((d) => d.status === 'APPROVED')) return REVIEW_STATUS.APPROVED;
    if (matching.some((d) => d.status === 'PENDING')) return { label: 'Sudah diunggah, menunggu pemeriksaan', className: 'bg-sky text-slate-800' };
    if (matching.length) return REVIEW_STATUS.REJECTED;
    return { label: 'Belum diunggah', className: 'bg-slate-100 text-slate-700' };
  };
  return (
    <div className="space-y-3">
      {profile.requestedServices.map((s) => (
        <div key={s.type} className="rounded-2xl border border-slate-200 p-3">
          <p className="text-sm font-semibold">{SERVICE_INFO[s.type].label}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {SERVICE_DOCUMENTS[s.type].map((r) => {
              const state = stateOf(r.anyOf);
              return (
                <li key={r.label} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{r.label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${state.className}`}>{state.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Documents() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [docs, setDocs] = useState<VerificationDocument[]>([]);
  const [type, setType] = useState<DocumentType>('STR_HIMPSI');
  const [errors, setErrors] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(() => {
    api<{ items: VerificationDocument[] }>('/psychologists/me/documents').then((r) => setDocs(r.items));
    api<{ profile: OwnProfile }>('/psychologists/me/profile').then((r) => setProfile(r.profile));
  }, []);
  useEffect(load, [load]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const file = (formEl.elements.namedItem('file') as HTMLInputElement).files?.[0];
    if (file && file.size > 5 * 1024 * 1024) return setErrors(['Ukuran file maksimal 5 MB']);
    setUploading(true);
    setErrors([]);
    try {
      await api('/psychologists/me/documents', { method: 'POST', body: new FormData(formEl) });
      formEl.reset();
      setType('STR_HIMPSI');
      load();
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.details?.length ? err.details.map((d) => d.message) : [err.message]);
      else setErrors(['Gagal mengunggah']);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <section className="card space-y-3">
          <h1 className="text-xl font-semibold">Dokumen izin</h1>
          {profile ? <Requirements profile={profile} docs={docs} /> : <p className="text-sm text-slate-500">Memuat...</p>}
          <p className="rounded-2xl bg-mint/70 p-3 text-xs text-slate-700">
            Kami <strong>tidak meminta salinan KTP</strong>. Tim kami memastikan Anda adalah orang yang tercantum di
            dokumen lewat panggilan video singkat atau kontak yang terdaftar di penerbit izin; yang disimpan hanya hasil
            pemeriksaannya. Nomor dokumen disimpan terenkripsi dan file hanya dapat dibuka admin verifikasi.
          </p>
        </section>

        <form onSubmit={onSubmit} className="card space-y-4">
          <h2 className="font-semibold">Unggah dokumen</h2>
          <label className="block text-sm">
            Jenis dokumen
            <select name="type" required value={type} onChange={(e) => setType(e.target.value as DocumentType)} className="input mt-1">
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {DOCUMENT_INFO[t].label}
                </option>
              ))}
            </select>
          </label>
          {type === 'SIPP' && (
            <p className="text-xs text-amber-800">
              SIPP lama hanya diterima selama masa transisi dan akan kami konfirmasi langsung ke penerbitnya.
            </p>
          )}
          <label className="block text-sm">
            Nomor dokumen
            <input name="number" required minLength={3} maxLength={64} className="input mt-1" />
          </label>
          <label className="block text-sm">
            Nama pemegang (persis seperti tertulis di dokumen)
            <input name="holderName" required minLength={2} maxLength={150} defaultValue={user?.fullName} className="input mt-1" />
          </label>
          <label className="block text-sm">
            Penerbit
            <input name="issuer" required minLength={2} maxLength={150} placeholder={DOCUMENT_INFO[type].issuerHint} className="input mt-1" />
          </label>
          {type === 'SIP' && (
            <label className="block text-sm">
              Tempat praktik yang tercantum di SIP
              <input name="practicePlace" required minLength={2} maxLength={200} placeholder="Nama & alamat fasilitas/tempat praktik" className="input mt-1" />
            </label>
          )}
          <label className="block text-sm">
            Berlaku hingga {type === 'STR_HIMPSI' || type === 'STR_KKI' ? '(kosongkan jika seumur hidup)' : ''}
            <input name="expiresAt" type="date" className="input mt-1" />
          </label>
          <label className="block text-sm">
            File (PDF/JPG/PNG, maks. 5 MB)
            <input name="file" type="file" required accept=".pdf,.jpg,.jpeg,.png" className="mt-1 block text-sm" />
          </label>
          {errors.length > 0 && (
            <ul role="alert" className="list-inside list-disc text-sm text-red-600">
              {errors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          <button type="submit" disabled={uploading} className="btn-primary">
            {uploading ? 'Mengunggah...' : 'Unggah'}
          </button>
        </form>
      </div>

      <section className="card self-start">
        <h2 className="mb-4 font-semibold">Dokumen terunggah</h2>
        {docs.length === 0 && <p className="text-sm text-slate-500">Belum ada dokumen.</p>}
        <ul className="space-y-3 text-sm">
          {docs.map((d) => (
            <li key={d.id} className="rounded-2xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <strong>{DOCUMENT_INFO[d.type].label}</strong>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${REVIEW_STATUS[d.status].className}`}>
                  {REVIEW_STATUS[d.status].label}
                </span>
              </div>
              <p className="text-slate-700">
                {d.number}
                {d.holderName && ` · a.n. ${d.holderName}`}
              </p>
              <p className="text-xs text-slate-500">
                {d.issuer && `${d.issuer} · `}
                {d.expiresAt ? `berlaku s.d. ${formatFullDate(d.expiresAt)}` : 'tanpa tanggal kedaluwarsa'}
                {d.practicePlace && ` · ${d.practicePlace}`}
              </p>
              <p className="text-xs text-slate-500">Diunggah {formatDateTime(d.createdAt)}</p>
              {d.reviewNote && <p className="mt-1 text-xs text-red-600">Catatan tim: {d.reviewNote}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function DocumentsPage() {
  return <Documents />;
}
