'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email'));
    setSubmitting(true);
    setError(null);
    try {
      await api('/auth/password/forgot', { method: 'POST', body: { email } });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card mx-auto max-w-md">
      <h1 className="mb-2 text-xl font-semibold">Lupa kata sandi</h1>
      {sent ? (
        <div className="space-y-3 text-sm text-slate-700">
          <p role="status">
            Jika email tersebut terdaftar, kami sudah mengirim tautan untuk mengatur ulang kata sandi. Tautan berlaku 30
            menit dan hanya bisa dipakai sekali.
          </p>
          <p>Tidak menerima email? Periksa folder spam, atau coba lagi beberapa menit kemudian.</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="text-sm text-slate-600">Masukkan email akun Anda. Kami akan mengirim tautan atur ulang.</p>
          <label className="block text-sm">
            Email
            <input name="email" type="email" required autoComplete="email" className="input mt-1" />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Mengirim...' : 'Kirim tautan'}
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-slate-600">
        <Link href="/login" className="text-teal-700 hover:underline">
          Kembali ke halaman masuk
        </Link>
      </p>
    </div>
  );
}
