'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoginForm } from '@/components/LoginForm';
import { homePathFor } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();

  return (
    <div className="card mx-auto max-w-md">
      <h1 className="mb-6 text-xl font-semibold">Masuk</h1>
      <LoginForm onSuccess={(user) => router.push(homePathFor(user.role))} />
      <p className="mt-4 text-center text-sm text-slate-600">
        Belum punya akun?{' '}
        <Link href="/register" className="text-teal-700 hover:underline">
          Daftar
        </Link>
      </p>
      <p className="mt-2 text-center text-sm text-slate-600">
        Anda psikolog?{' '}
        <Link href="/psychologist/login" className="text-teal-700 hover:underline">
          Masuk lewat Portal Psikolog
        </Link>
      </p>
    </div>
  );
}
