'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, ApiError, homePathFor } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useFragmentToken } from '@/lib/use-fragment-token';

export default function VerifyEmailPage() {
  const token = useFragmentToken();
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState<'pending' | 'ok' | 'error'>('pending');
  const [message, setMessage] = useState<string | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (token === undefined || sent.current) return;
    sent.current = true;
    if (!token) {
      setState('error');
      setMessage('Tautan tidak lengkap. Buka tautan langsung dari email.');
      return;
    }
    api('/auth/email/verify', { method: 'POST', body: { token } })
      .then(() => {
        setState('ok');
        return refreshUser().catch(() => undefined);
      })
      .catch((err) => {
        setState('error');
        setMessage(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
      });
  }, [token, refreshUser]);

  return (
    <div className="card mx-auto max-w-md space-y-4">
      <h1 className="text-xl font-semibold">Verifikasi email</h1>
      {state === 'pending' && <p className="text-sm text-slate-500">Memverifikasi...</p>}
      {state === 'ok' && (
        <p role="status" className="text-sm text-teal-800">
          Email Anda sudah terverifikasi. Terima kasih!
        </p>
      )}
      {state === 'error' && (
        <p role="alert" className="text-sm text-red-600">
          {message} Anda bisa meminta tautan baru dari halaman Keamanan akun.
        </p>
      )}
      <Link href={user ? homePathFor(user.role) : '/login'} className="btn-primary w-full">
        {user ? 'Ke dashboard' : 'Masuk'}
      </Link>
    </div>
  );
}
