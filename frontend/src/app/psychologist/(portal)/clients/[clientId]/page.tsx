'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ClientDataGate } from '@/components/psychologist/ClientDataGate';
import { ConfirmationBadge, modeLabel } from '@/components/psychologist/SessionControls';
import { api, ApiError } from '@/lib/api';
import { formatDateTime, formatTime } from '@/lib/format';
import { PROGRESS_LABEL } from '@/lib/labels';
import type { ClientDetail } from '@/lib/types';

function ClientProfile() {
  const { clientId } = useParams<{ clientId: string }>();
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [goals, setGoals] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ client: ClientDetail }>(`/psychologists/me/clients/${clientId}`)
      .then((r) => {
        setClient(r.client);
        setGoals(r.client.goals);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Gagal memuat klien'));
  }, [clientId]);

  async function saveGoals() {
    setSaving(true);
    setMessage(null);
    try {
      const r = await api<{ goals: string; goalsUpdatedAt: string }>(`/psychologists/me/clients/${clientId}/goals`, {
        method: 'PUT',
        body: { goals },
      });
      setClient((c) => (c ? { ...c, goals: r.goals, goalsUpdatedAt: r.goalsUpdatedAt } : c));
      setMessage({ ok: true, text: 'Tujuan konseling tersimpan' });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof ApiError ? e.message : 'Gagal menyimpan' });
    } finally {
      setSaving(false);
    }
  }

  if (!client) return <p className="text-sm text-slate-500">{error ?? 'Memuat...'}</p>;
  const consent = client.serviceConsent;

  return (
    <div className="space-y-6">
      <Link href="/psychologist/clients" className="text-sm text-teal-700 hover:underline">
        ← Klien saya
      </Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-6">
          <section className="card space-y-2">
            <h1 className="text-xl font-semibold">{client.fullName}</h1>
            {client.accountDeleted && <p className="text-sm text-slate-500">Klien telah menghapus akunnya; rekam sesi tetap tersimpan.</p>}
            <p className="text-sm">
              <span className="text-slate-500">Persetujuan layanan: </span>
              {consent && !consent.revokedAt ? (
                <span className="text-teal-800">diberikan {formatDateTime(consent.grantedAt)}</span>
              ) : consent?.revokedAt ? (
                <span className="font-semibold text-red-700">dicabut {formatDateTime(consent.revokedAt)}</span>
              ) : (
                <span className="font-semibold text-amber-800">belum ada</span>
              )}
            </p>
          </section>

          <section className="card space-y-3" aria-labelledby="goals-title">
            <h2 id="goals-title" className="font-semibold">
              Tujuan konseling
            </h2>
            <p className="text-xs text-slate-500">Tujuan yang disepakati bersama klien. Hanya terlihat oleh Anda.</p>
            <textarea
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              maxLength={3000}
              rows={5}
              aria-labelledby="goals-title"
              placeholder="Mis. mengelola kecemasan sebelum presentasi; tidur lebih teratur"
              className="input"
            />
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs ${message?.ok === false ? 'text-red-600' : 'text-slate-500'}`}>
                {message?.text ?? (client.goalsUpdatedAt ? `Diperbarui ${formatDateTime(client.goalsUpdatedAt)}` : '')}
              </span>
              <button type="button" onClick={saveGoals} disabled={saving || goals === client.goals} className="btn-primary">
                Simpan
              </button>
            </div>
          </section>
        </div>

        <section className="card" aria-labelledby="history-title">
          <h2 id="history-title" className="mb-1 font-semibold">
            Riwayat sesi dengan Anda
          </h2>
          <p className="mb-3 text-xs text-slate-500">Sesi klien dengan psikolog lain tidak pernah ditampilkan.</p>
          <ul className="divide-y divide-slate-100">
            {client.sessions.map((s) => (
              <li key={s.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/psychologist/sessions/${s.id}`} className="font-semibold hover:underline">
                    {formatDateTime(s.startAt)}–{formatTime(s.endAt)} WIB
                  </Link>
                  <span className="flex flex-wrap items-center gap-1">
                    <ConfirmationBadge status={s.status} acceptedAt={s.acceptedAt} />
                    {s.note && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                        Catatan {s.note.status === 'FINAL' ? 'final' : 'draf'}
                        {s.note.sharedAt && ' · ringkasan dibagikan'}
                      </span>
                    )}
                  </span>
                </div>
                <p className="text-sm text-slate-500">
                  {modeLabel(s.mode)}
                  {s.hasSharedSummary && ' · pra-asesmen dibagikan'}
                  {s.note?.progress && ` · ${PROGRESS_LABEL[s.note.progress]}`}
                </p>
                {s.note?.followUp && (
                  <p className="mt-1 line-clamp-2 text-sm text-slate-700">
                    <span className="text-slate-500">Tindak lanjut: </span>
                    {s.note.followUp}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export default function ClientPage() {
  return (
    <ClientDataGate>
      <ClientProfile />
    </ClientDataGate>
  );
}
