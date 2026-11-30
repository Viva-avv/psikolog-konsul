'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { OwnProfile, Specialization } from '@/lib/types';

const MAX_SPECS = 5;

function LegalName({ verified }: { verified: boolean }) {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.fullName ?? '');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  if (!user) return null;

  async function save() {
    setMessage(null);
    try {
      await api('/users/me', { method: 'PATCH', body: { fullName: name } });
      await refreshUser();
      setMessage({ ok: true, text: 'Nama tersimpan' });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : 'Gagal menyimpan' });
    }
  }

  return (
    <section className="card max-w-2xl space-y-2">
      <h2 className="font-semibold">Nama sesuai identitas resmi</h2>
      <p className="text-xs text-slate-500">
        Dicocokkan dengan nama di STR dan izin praktik. {verified ? 'Setelah terverifikasi, perubahan nama melalui admin.' : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          readOnly={verified}
          minLength={2}
          maxLength={100}
          aria-label="Nama sesuai identitas resmi"
          className="input max-w-sm read-only:bg-slate-50"
        />
        {!verified && (
          <button type="button" onClick={save} disabled={name.trim().length < 2 || name === user.fullName} className="btn-secondary">
            Simpan nama
          </button>
        )}
      </div>
      {message && <p className={`text-sm ${message.ok ? 'text-teal-700' : 'text-red-600'}`}>{message.text}</p>}
    </section>
  );
}

function ProfileForm() {
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [specs, setSpecs] = useState<Specialization[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ profile: OwnProfile }>('/psychologists/me/profile').then((r) => {
      setProfile(r.profile);
      setSelected(r.profile.specializations.map((s) => s.id));
    });
    api<{ items: Specialization[] }>('/specializations').then((r) => setSpecs(r.items));
  }, []);

  function toggle(id: number) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < MAX_SPECS ? [...prev, id] : prev,
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSaving(true);
    setMessage(null);
    try {
      const r = await api<{ profile: OwnProfile }>('/psychologists/me/profile', {
        method: 'PUT',
        body: {
          title: String(form.get('title') ?? ''),
          bio: String(form.get('bio') ?? ''),
          yearsExperience: Number(form.get('yearsExperience')),
          specializationIds: selected,
        },
      });
      setProfile(r.profile);
      setMessage({ ok: true, text: 'Profil tersimpan' });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof ApiError ? err.message : 'Gagal menyimpan' });
    } finally {
      setSaving(false);
    }
  }

  if (!profile) return <p className="text-sm text-slate-500">Memuat...</p>;

  return (
    <div className="space-y-6">
      <LegalName verified={profile.verificationStatus === 'VERIFIED'} />
      <form onSubmit={onSubmit} className="card max-w-2xl space-y-4">
        <h1 className="text-xl font-semibold">Profil profesional</h1>
        <label className="block text-sm">
          Gelar / sebutan profesi
          <input name="title" defaultValue={profile.title ?? ''} maxLength={100} placeholder="M.Psi., Psikolog" className="input mt-1" />
        </label>
        <label className="block text-sm">
          Bio singkat
          <textarea name="bio" defaultValue={profile.bio ?? ''} maxLength={2000} rows={5} className="input mt-1" />
        </label>
        <label className="block max-w-xs text-sm">
          Pengalaman (tahun)
          <input name="yearsExperience" type="number" min={0} max={60} required defaultValue={profile.yearsExperience} className="input mt-1" />
        </label>
        <p className="text-sm text-slate-600">
          Layanan yang Anda berikan dan tarifnya diatur di{' '}
          <Link href="/psychologist/services" className="text-teal-700 hover:underline">
            Layanan & Tarif
          </Link>
          .
        </p>
        <fieldset>
          <legend className="mb-2 text-sm">Spesialisasi (maks. {MAX_SPECS})</legend>
          <div className="flex flex-wrap gap-2">
            {specs.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => toggle(s.id)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  selected.includes(s.id) ? 'border-teal-300 bg-sage font-bold text-slate-900' : 'border-slate-300'
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </fieldset>
        {message && <p className={`text-sm ${message.ok ? 'text-teal-700' : 'text-red-600'}`}>{message.text}</p>}
        <button type="submit" disabled={saving} className="btn-primary">
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>
      </form>
    </div>
  );
}

export default function PsychologistProfilePage() {
  return <ProfileForm />;
}
