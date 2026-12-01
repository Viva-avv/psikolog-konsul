'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { homePathFor, loginPathFor } from '@/lib/api';
import { Kodo } from '@/components/Kodo';

const navLink =
  'rounded-full px-3 py-1.5 text-slate-700 transition duration-200 hover:-translate-y-0.5 hover:bg-mint hover:text-slate-900 motion-reduce:hover:translate-y-0';

export function Navbar() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  return (
    <header className="border-b border-sage/70 bg-cream/90">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
        <Link href="/" className="group flex items-center gap-2 rounded-full py-1 pr-2 text-lg font-extrabold text-slate-800">
          <Kodo className="h-10 w-10 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:-rotate-6 motion-reduce:transition-none" />
          Ruang Pulih
        </Link>
        {!loading && (
          <div className="flex flex-wrap items-center gap-1 text-sm font-semibold">
            <Link href="/discover" className={navLink}>
              Temukan Dirimu
            </Link>
            <Link href="/psychologists" className={navLink}>
              Psikolog
            </Link>
            {user ? (
              <>
                <Link href={homePathFor(user.role)} className={navLink}>
                  Dashboard
                </Link>
                {user.role === 'USER' && (
                  <Link href="/profile" className={navLink}>
                    Profil
                  </Link>
                )}
                <span className="hidden max-w-40 truncate px-2 font-normal text-slate-500 md:inline">{user.fullName}</span>
                <button
                  onClick={async () => {
                    const target = loginPathFor(user.role);
                    await logout();
                    router.push(target);
                  }}
                  className="rounded-full px-3 py-1.5 text-slate-700 transition duration-200 hover:bg-blush hover:text-red-700"
                >
                  Keluar
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className={navLink}>
                  Masuk
                </Link>
                <Link href="/register" className="btn-primary px-4 py-1.5">
                  Daftar
                </Link>
              </>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
