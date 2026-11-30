'use client';

import { useState } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { REVIEW_STATUS, SERVICE_INFO } from '@/lib/labels';
import type { OwnProfile, ServiceType } from '@/lib/types';

const SERVICES: ServiceType[] = ['NON_CLINICAL', 'CLINICAL'];

/**
 * The chosen services decide which licences are checked; only approved services are offered to clients.
 * Removing a service also removes its rates (existing bookings keep their prices).
 */
export function ServicesForm({ profile, onSaved }: { profile: OwnProfile; onSaved: (p: OwnProfile) => void }) {
  const [selected, setSelected] = useState<ServiceType[]>(profile.requestedServices.map((s) => s.type));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const requested = new Map(profile.requestedServices.map((s) => [s.type, s]));

  async function save() {
    const dropped = profile.requestedServices.filter((s) => !selected.includes(s.type) && s.activeRates > 0);
    if (dropped.length && !confirm('Layanan yang dihapus beserta tarifnya tidak bisa dipesan lagi. Pemesanan yang sudah ada tidak terpengaruh. Lanjutkan?')) return;
    setSaving(true);
    setMessage(null);
    try {
      const r = await api<{ profile: OwnProfile }>('/psychologists/me/services', { method: 'PUT', body: { types: selected } });
      onSaved(r.profile);
      setMessage({ ok: true, text: 'Pilihan layanan tersimpan' });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : 'Gagal menyimpan' });
    } finally {
      setSaving(false);
    }
  }

  const unchanged = selected.length === profile.requestedServices.length && selected.every((t) => requested.has(t));

  return (
    <section className="card space-y-4" aria-labelledby="services-title">
      <div>
        <h2 id="services-title" className="font-semibold">
          Layanan yang akan Anda berikan
        </h2>
        <p className="text-sm text-slate-600">
          Pilihan ini menentukan izin yang kami periksa, bukan sekadar label. Klien hanya melihat layanan yang sudah
          disetujui.
        </p>
      </div>
      {SERVICES.map((type) => {
        const info = SERVICE_INFO[type];
        const current = requested.get(type);
        const checked = selected.includes(type);
        return (
          <div key={type} className={`rounded-2xl border p-4 ${checked ? 'border-teal-300 bg-mint/50' : 'border-slate-200'}`}>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1"
                checked={checked}
                onChange={(e) => setSelected((s) => (e.target.checked ? [...s, type] : s.filter((t) => t !== type)))}
              />
              <span className="flex-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                  {info.label}
                  {current && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${REVIEW_STATUS[current.status].className}`}>
                      {REVIEW_STATUS[current.status].label}
                    </span>
                  )}
                </span>
                <span className="block text-sm text-slate-600">{info.desc}</span>
                <span className="mt-1 block text-xs text-slate-500">Izin yang diperiksa: {info.needs}</span>
              </span>
            </label>
            {current && current.status !== 'APPROVED' && (
              <ul className="mt-3 space-y-1 pl-7 text-sm">
                {current.checklist.map((c) => (
                  <li key={c.key} className={c.met ? 'text-teal-800' : 'text-slate-600'}>
                    <span aria-hidden>{c.met ? '✓' : '○'}</span> {c.label}
                    <span className="sr-only">{c.met ? ' (terpenuhi)' : ' (belum)'}</span>
                  </li>
                ))}
              </ul>
            )}
            {current?.reviewNote && <p className="mt-2 pl-7 text-sm text-red-700">Catatan tim: {current.reviewNote}</p>}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/psychologist/documents" className="text-sm text-teal-700 hover:underline">
          Unggah dokumen izin →
        </Link>
        <button type="button" onClick={save} disabled={saving || !selected.length || unchanged} className="btn-primary">
          Simpan pilihan layanan
        </button>
      </div>
      {message && <p className={`text-sm ${message.ok ? 'text-teal-700' : 'text-red-600'}`}>{message.text}</p>}
    </section>
  );
}
