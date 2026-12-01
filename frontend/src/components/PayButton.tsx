'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { openSnap, SNAP_NOT_CONFIGURED, snapConfigured } from '@/lib/snap';
import type { ClientBooking } from '@/lib/types';

export function PayButton({ bookingId, onUpdate }: { bookingId: string; onUpdate: (b: ClientBooking) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sync() {
    try {
      const r = await api<{ booking: ClientBooking }>(`/payments/bookings/${bookingId}/sync`, { method: 'POST' });
      onUpdate(r.booking);
    } catch {
      // Webhook will still update the booking; ignore sync errors here.
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!snapConfigured()) return setError(SNAP_NOT_CONFIGURED);
    setBusy(true);
    setError(null);
    try {
      const { token } = await api<{ token: string }>(`/payments/bookings/${bookingId}/snap`, { method: 'POST' });
      await openSnap(token, {
        onSuccess: sync,
        onPending: sync,
        onClose: sync,
        onError: () => {
          setError('Pembayaran gagal, silakan coba metode lain.');
          setBusy(false);
        },
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Gagal memulai pembayaran');
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2">
      <button onClick={pay} disabled={busy} className="btn-primary w-full">
        {busy ? 'Memproses...' : 'Bayar sekarang'}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <p className="text-xs text-slate-500">Pembayaran diproses oleh Midtrans (mode sandbox).</p>
    </div>
  );
}
