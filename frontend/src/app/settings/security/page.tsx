'use client';

import Link from 'next/link';
import { RequireRole } from '@/components/RequireRole';
import { EmailVerificationCard, TwoFactorSettings } from '@/components/TwoFactorSettings';
import { useAuth } from '@/lib/auth-context';

export default function SecuritySettingsPage() {
  const { user } = useAuth();
  return (
    <RequireRole roles={['USER', 'PSYCHOLOGIST', 'ADMIN']}>
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-xl font-semibold">Keamanan akun</h1>
        <EmailVerificationCard />
        <TwoFactorSettings />
        {user?.role === 'USER' && (
          <p className="text-sm text-slate-600">
            Pengaturan persetujuan dan data pribadi ada di{' '}
            <Link href="/settings/privacy" className="text-teal-700 hover:underline">
              Privasi
            </Link>
            .
          </p>
        )}
      </div>
    </RequireRole>
  );
}
