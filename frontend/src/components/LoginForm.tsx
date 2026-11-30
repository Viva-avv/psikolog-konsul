'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { ApiError, type User } from '@/lib/api';

interface LoginFormProps {
  /** Psychologist portal: other roles are refused by the API. */
  portal?: 'PSYCHOLOGIST';
  /** Lock screen: the email is fixed to the account that was locked. */
  lockedEmail?: string;
  submitLabel?: string;
  onSuccess: (user: User) => void;
}

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');

export function LoginForm({ portal, lockedEmail, submitLabel = 'Masuk', onSuccess }: LoginFormProps) {
  const { login, verifyTwoFactor } = useAuth();
  const [challenge, setChallenge] = useState<string | null>(null);
  const [useRecovery, setUseRecovery] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function run(fn: () => Promise<void>) {
    setSubmitting(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSubmitting(false);
    }
  }

  function onCredentials(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => {
      const outcome = await login(lockedEmail ?? String(form.get('email')), String(form.get('password')), portal);
      if ('challengeToken' in outcome) setChallenge(outcome.challengeToken);
      else onSuccess(outcome.user);
    });
  }

  function onCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') ?? '').trim();
    void run(async () => {
      try {
        onSuccess(await verifyTwoFactor(challenge!, code));
      } catch (err) {
        // An expired challenge cannot be retried: go back to the password step.
        if (err instanceof ApiError && err.message.includes('Waktu verifikasi habis')) setChallenge(null);
        throw err;
      }
    });
  }

  if (challenge) {
    return (
      <form onSubmit={onCode} className="space-y-4" aria-labelledby="twofa-title">
        <div>
          <h2 id="twofa-title" className="font-bold text-slate-900">
            Verifikasi dua langkah
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {useRecovery
              ? 'Masukkan salah satu kode cadangan Anda. Setiap kode hanya bisa dipakai sekali.'
              : 'Buka aplikasi autentikator lalu masukkan kode 6 digit untuk Ruang Pulih.'}
          </p>
        </div>
        <label className="block text-sm">
          {useRecovery ? 'Kode cadangan' : 'Kode verifikasi'}
          <input
            key={useRecovery ? 'recovery' : 'totp'}
            name="code"
            required
            autoFocus
            autoComplete="one-time-code"
            inputMode={useRecovery ? 'text' : 'numeric'}
            pattern={useRecovery ? '[A-Za-z0-9-]{8,9}' : '\\d{6}'}
            maxLength={useRecovery ? 9 : 6}
            placeholder={useRecovery ? 'abcd-efgh' : '123456'}
            className="input mt-1 text-center font-mono text-lg tracking-[0.3em]"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting} className="btn-primary w-full">
          {submitting ? 'Memeriksa...' : 'Verifikasi'}
        </button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <button type="button" onClick={() => setUseRecovery((v) => !v)} className="text-teal-700 hover:underline">
            {useRecovery ? 'Pakai kode autentikator' : 'Tidak bisa membuka autentikator? Pakai kode cadangan'}
          </button>
          <button type="button" onClick={() => setChallenge(null)} className="text-slate-500 hover:underline">
            Kembali
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={onCredentials} className="space-y-4">
      <label className="block text-sm">
        Email
        <input
          name="email"
          type="email"
          required
          autoComplete="username"
          defaultValue={lockedEmail}
          readOnly={Boolean(lockedEmail)}
          className="input mt-1 read-only:bg-slate-50"
        />
      </label>
      <div className="text-sm">
        <div className="flex items-center justify-between">
          <label htmlFor="password">Kata sandi</label>
          <Link href="/forgot-password" className="text-teal-700 hover:underline">
            Lupa kata sandi?
          </Link>
        </div>
        <div className="relative mt-1">
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            required
            autoFocus={Boolean(lockedEmail)}
            autoComplete="current-password"
            className="input pr-20"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-3 my-auto h-7 rounded-full px-2 text-xs font-semibold text-slate-600 hover:bg-mint"
          >
            {showPassword ? 'Sembunyikan' : 'Tampilkan'}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="submit" disabled={submitting} className="btn-primary w-full">
        {submitting ? 'Memproses...' : submitLabel}
      </button>
    </form>
  );
}
