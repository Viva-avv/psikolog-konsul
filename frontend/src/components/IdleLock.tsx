'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';

export const IDLE_LOCK_MINUTES = 10;
const IDLE_MS = IDLE_LOCK_MINUTES * 60_000;
const WARN_MS = 60_000;
// Shared across tabs: activity in any tab keeps the others open, and a lock in one tab locks them all.
const ACTIVITY_KEY = 'rp:last-activity';
const LOCK_KEY = 'rp:lock';
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart'] as const;

const store = (key: string, value: number) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Storage may be unavailable (private mode); the lock still works per tab.
  }
};

/**
 * Locks the session after inactivity: the refresh token is revoked server-side and the page is replaced by the lock
 * screen (client data is unmounted). The server also ends idle psychologist sessions on its own.
 */
export function IdleLock({ enabled = true }: { enabled?: boolean }) {
  const { user, lock } = useAuth();
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || !user) return;
    let last = Date.now();
    let lastStored = 0;
    const markActive = () => {
      last = Date.now();
      if (last - lastStored > 5_000) {
        lastStored = last;
        store(ACTIVITY_KEY, last);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTIVITY_KEY && e.newValue) last = Math.max(last, Number(e.newValue));
      if (e.key === LOCK_KEY) void lock();
    };
    markActive();
    EVENTS.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    window.addEventListener('storage', onStorage);
    const timer = setInterval(() => {
      const idle = Date.now() - last;
      if (idle >= IDLE_MS) {
        store(LOCK_KEY, Date.now());
        void lock();
      } else {
        setSecondsLeft(idle >= IDLE_MS - WARN_MS ? Math.ceil((IDLE_MS - idle) / 1000) : null);
      }
    }, 1_000);
    return () => {
      clearInterval(timer);
      EVENTS.forEach((ev) => window.removeEventListener(ev, markActive));
      window.removeEventListener('storage', onStorage);
      setSecondsLeft(null);
    };
  }, [enabled, user, lock]);

  if (secondsLeft === null) return null;
  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-label="Sesi akan dikunci"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-3xl bg-white p-4 shadow-lg ring-1 ring-slate-200"
    >
      <p className="text-sm text-slate-800">
        Tidak ada aktivitas. Sesi akan dikunci dalam <strong>{secondsLeft} detik</strong> untuk melindungi data klien.
      </p>
      <div className="mt-3 flex gap-2">
        {/* Any interaction, including this click, counts as activity and dismisses the warning. */}
        <button type="button" className="btn-primary" autoFocus>
          Tetap masuk
        </button>
        <button type="button" onClick={() => void lock()} className="btn-secondary">
          Kunci sekarang
        </button>
      </div>
    </div>
  );
}
