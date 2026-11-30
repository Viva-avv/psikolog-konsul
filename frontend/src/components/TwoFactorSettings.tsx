'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime } from '@/lib/format';

interface Status {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
}

interface Setup {
  secret: string;
  otpauthUrl: string;
  qrDataUrl: string;
}

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Terjadi kesalahan');

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const download = () => {
    const blob = new Blob([`Kode cadangan Ruang Pulih (sekali pakai)\n\n${codes.join('\n')}\n`], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kode-cadangan-ruang-pulih.txt';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-3 rounded-2xl bg-butter/60 p-4">
      <p className="text-sm font-semibold text-slate-900">Simpan kode cadangan ini sekarang</p>
      <p className="text-sm text-slate-700">
        Pakai salah satu kode jika ponsel Anda hilang. Setiap kode hanya berlaku sekali dan tidak akan ditampilkan lagi.
      </p>
      <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
        {codes.map((c) => (
          <li key={c} className="rounded-lg bg-white px-3 py-1.5 text-center">
            {c}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={download} className="btn-secondary">
          Unduh .txt
        </button>
        <button type="button" onClick={() => void navigator.clipboard?.writeText(codes.join('\n'))} className="btn-secondary">
          Salin
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        Saya sudah menyimpan kode cadangan di tempat aman
      </label>
      <button type="button" disabled={!saved} onClick={onDone} className="btn-primary">
        Selesai
      </button>
    </div>
  );
}

/** Two-step verification (authenticator app) for any role. Required for psychologists to open client data. */
export function TwoFactorSettings() {
  const { user, refreshUser } = useAuth();
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [mode, setMode] = useState<'idle' | 'disable' | 'regenerate'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Status>('/users/me/2fa').then(setStatus).catch((e) => setError(errorText(e)));
  }, []);
  useEffect(load, [load]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const start = () => run(async () => setSetup(await api<Setup>('/users/me/2fa/setup', { method: 'POST' })));

  const confirm = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code')).trim();
    void run(async () => {
      const r = await api<{ recoveryCodes: string[] }>('/users/me/2fa/enable', { method: 'POST', body: { code } });
      setSetup(null);
      setCodes(r.recoveryCodes);
      await refreshUser();
      load();
    });
  };

  const disable = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      await api('/users/me/2fa/disable', { method: 'POST', body: { password: f.get('password'), code: f.get('code') } });
      setMode('idle');
      await refreshUser();
      load();
    });
  };

  const regenerate = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code')).trim();
    void run(async () => {
      const r = await api<{ recoveryCodes: string[] }>('/users/me/2fa/recovery-codes', { method: 'POST', body: { code } });
      setMode('idle');
      setCodes(r.recoveryCodes);
      load();
    });
  };

  const isPsychologist = user?.role === 'PSYCHOLOGIST';

  return (
    <section className="card space-y-4" aria-labelledby="twofa-heading">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="twofa-heading" className="text-lg font-semibold">
            Verifikasi dua langkah
          </h2>
          <p className="text-sm text-slate-600">
            Setelah kata sandi, Anda diminta kode 6 digit dari aplikasi autentikator (mis. Google Authenticator, Microsoft
            Authenticator, atau Aegis).
            {isPsychologist && ' Wajib bagi psikolog untuk membuka data klien.'}
          </p>
        </div>
        {status && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${status.enabled ? 'bg-teal-100 text-teal-900' : 'bg-butter text-amber-900'}`}
          >
            {status.enabled ? 'Aktif' : 'Belum aktif'}
          </span>
        )}
      </div>

      {codes && <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />}

      {status && !status.enabled && !setup && !codes && (
        <button type="button" onClick={start} disabled={busy} className="btn-primary">
          Aktifkan verifikasi dua langkah
        </button>
      )}

      {setup && (
        <form onSubmit={confirm} className="space-y-4">
          <ol className="list-inside list-decimal space-y-1 text-sm text-slate-700">
            <li>Pindai kode QR ini dengan aplikasi autentikator.</li>
            <li>Masukkan kode 6 digit yang muncul untuk memastikan semuanya tersambung.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-4">
            <img src={setup.qrDataUrl} alt="Kode QR untuk aplikasi autentikator" width={176} height={176} className="rounded-xl bg-white p-2 ring-1 ring-slate-200" />
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <p className="text-slate-600">Tidak bisa memindai? Masukkan kunci ini secara manual:</p>
              <code className="block break-all rounded-lg bg-slate-50 px-3 py-2 font-mono tracking-wider">
                {setup.secret.match(/.{1,4}/g)?.join(' ')}
              </code>
              <a href={setup.otpauthUrl} className="text-teal-700 hover:underline">
                Buka di aplikasi autentikator (ponsel)
              </a>
            </div>
          </div>
          <label className="block max-w-xs text-sm">
            Kode 6 digit
            <input
              name="code"
              required
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              autoComplete="one-time-code"
              className="input mt-1 text-center font-mono text-lg tracking-[0.3em]"
            />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="btn-primary">
              Aktifkan
            </button>
            <button type="button" onClick={() => setSetup(null)} className="btn-secondary">
              Batal
            </button>
          </div>
        </form>
      )}

      {status?.enabled && !codes && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-700">
            Aktif sejak {status.enabledAt ? formatDateTime(status.enabledAt) : '-'} · sisa {status.recoveryCodesLeft} kode
            cadangan
          </p>
          {mode === 'idle' && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setMode('regenerate')} className="btn-secondary">
                Buat ulang kode cadangan
              </button>
              <button type="button" onClick={() => setMode('disable')} className="rounded-full px-4 py-2 text-red-700 hover:bg-blush">
                Nonaktifkan
              </button>
            </div>
          )}
          {mode === 'regenerate' && (
            <form onSubmit={regenerate} className="flex flex-wrap items-end gap-2">
              <label className="block">
                Kode autentikator
                <input name="code" required inputMode="numeric" maxLength={6} autoComplete="one-time-code" className="input mt-1 w-40" />
              </label>
              <button type="submit" disabled={busy} className="btn-primary">
                Buat kode baru
              </button>
              <button type="button" onClick={() => setMode('idle')} className="btn-secondary">
                Batal
              </button>
            </form>
          )}
          {mode === 'disable' && (
            <form onSubmit={disable} className="space-y-2 rounded-2xl bg-blush/40 p-4">
              {isPsychologist && (
                <p className="font-semibold text-red-700">
                  Tanpa verifikasi dua langkah, data klien langsung terkunci sampai Anda mengaktifkannya lagi.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <input name="password" type="password" required placeholder="Kata sandi" autoComplete="current-password" className="input max-w-xs" />
                <input name="code" required placeholder="Kode autentikator / cadangan" autoComplete="one-time-code" className="input max-w-xs" />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700">
                  Nonaktifkan
                </button>
                <button type="button" onClick={() => setMode('idle')} className="btn-secondary">
                  Batal
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}

export function EmailVerificationCard() {
  const { user } = useAuth();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  async function resend() {
    setBusy(true);
    setMessage(null);
    try {
      await api('/users/me/email/resend-verification', { method: 'POST' });
      setMessage({ ok: true, text: `Tautan verifikasi dikirim ke ${user!.email}.` });
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold">Email</h2>
        <p className="text-sm text-slate-600">
          {user.email} · {user.emailVerified ? 'terverifikasi' : 'belum terverifikasi'}
        </p>
        {message && <p className={`mt-1 text-sm ${message.ok ? 'text-teal-700' : 'text-red-600'}`}>{message.text}</p>}
      </div>
      {!user.emailVerified && (
        <button type="button" onClick={resend} disabled={busy} className="btn-secondary">
          Kirim ulang tautan verifikasi
        </button>
      )}
    </section>
  );
}
