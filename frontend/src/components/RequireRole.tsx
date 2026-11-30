'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { loginPathFor, type Role } from '@/lib/api';
import { Kodo } from '@/components/Kodo';
import { LoginForm } from '@/components/LoginForm';
import { IDLE_LOCK_MINUTES } from '@/components/IdleLock';

/** Shown in place of the page after an idle lock; the page remounts (and reloads its data) once unlocked. */
function LockScreen() {
  const { locked, clearLock } = useAuth();
  const router = useRouter();
  if (!locked) return null;
  return (
    <div className="card mx-auto max-w-md">
      <Kodo eyes="closed" className="h-14 w-16" />
      <h1 className="mt-3 text-xl font-semibold">Sesi dikunci</h1>
      <p className="mt-1 mb-6 text-sm text-slate-600">
        Untuk melindungi data klien, sesi dikunci setelah {IDLE_LOCK_MINUTES} menit tanpa aktivitas. Masukkan kata sandi
        untuk melanjutkan, {locked.fullName}.
      </p>
      <LoginForm
        lockedEmail={locked.email}
        portal={locked.role === 'PSYCHOLOGIST' ? 'PSYCHOLOGIST' : undefined}
        submitLabel="Buka kunci"
        onSuccess={() => undefined}
      />
      <button
        type="button"
        onClick={() => {
          clearLock();
          router.replace(loginPathFor(locked.role));
        }}
        className="mt-4 w-full text-center text-sm text-slate-500 hover:underline"
      >
        Bukan Anda? Masuk dengan akun lain
      </button>
    </div>
  );
}

// UX guard only; the API enforces RBAC on every request.
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading, locked } = useAuth();
  const router = useRouter();
  const loginPath = roles.length === 1 ? loginPathFor(roles[0]) : '/login';

  useEffect(() => {
    if (!loading && !user && !locked) router.replace(loginPath);
  }, [loading, user, locked, router, loginPath]);

  if (!user && locked) return <LockScreen />;
  if (loading || !user) return <p className="p-8 text-center text-sm text-slate-500">Memuat...</p>;
  if (!roles.includes(user.role)) {
    return <p className="p-8 text-center text-sm text-red-600">Anda tidak memiliki akses ke halaman ini.</p>;
  }
  return <>{children}</>;
}
