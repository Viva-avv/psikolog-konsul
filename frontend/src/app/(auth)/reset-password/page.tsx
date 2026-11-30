'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';
import { useFragmentToken } from '@/lib/use-fragment-token';

export default function ResetPasswordPage() {
  const token = useFragmentToken();
  const [done, setDone] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get('password'));
    if (password !== String(form.get('confirm'))) return setErrors(['Konfirmasi kata sandi tidak sama']);
    setSubmitting(true);
    setErrors([]);
    try {
      await api('/auth/password/reset', { method: 'POST', body: { token, password } });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.details?.length ? err.details.map((d) => d.message) : [err.message]);
      else setErrors(['Tidak dapat terhubung ke server']);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card mx-auto max-w-md">
      <h1 className="mb-4 text-xl font-semibold">Atur ulang kata sandi</h1>
      {token === undefined ? (
        <p className="text-sm text-slate-500">Memuat...</p>
      ) : done ? (
        <div role="status" className="space-y-3 text-sm text-slate-700">
          <p>Kata sandi berhasil diubah dan semua sesi masuk lain telah dikeluarkan.</p>
          <p>Jika verifikasi dua langkah aktif, Anda tetap perlu memasukkan kode autentikator saat masuk.</p>
          <Link href="/login" className="btn-primary w-full">
            Masuk
          </Link>
        </div>
      ) : !token ? (
        <p className="text-sm text-red-600">
          Tautan tidak lengkap. Buka tautan langsung dari email, atau{' '}
          <Link href="/forgot-password" className="underline">
            minta tautan baru
          </Link>
          .
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block text-sm">
            Kata sandi baru
            <input name="password" type="password" required minLength={10} autoComplete="new-password" className="input mt-1" />
            <span className="mt-1 block text-xs text-slate-500">Minimal 10 karakter, mengandung huruf dan angka.</span>
          </label>
          <label className="block text-sm">
            Ulangi kata sandi baru
            <input name="confirm" type="password" required minLength={10} autoComplete="new-password" className="input mt-1" />
          </label>
          {errors.length > 0 && (
            <ul role="alert" className="list-inside list-disc text-sm text-red-600">
              {errors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Menyimpan...' : 'Simpan kata sandi'}
          </button>
        </form>
      )}
    </div>
  );
}
