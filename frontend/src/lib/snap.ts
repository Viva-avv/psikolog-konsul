interface SnapCallbacks {
  onSuccess?: () => void;
  onPending?: () => void;
  onError?: () => void;
  onClose?: () => void;
}

declare global {
  interface Window {
    snap?: { pay: (token: string, callbacks: SnapCallbacks) => void };
  }
}

const SNAP_URL = process.env.NEXT_PUBLIC_MIDTRANS_SNAP_URL ?? 'https://app.sandbox.midtrans.com/snap/snap.js';
const CLIENT_KEY = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? '';

export const SNAP_NOT_CONFIGURED = 'Pembayaran belum dikonfigurasi (NEXT_PUBLIC_MIDTRANS_CLIENT_KEY).';
export const snapConfigured = () => Boolean(CLIENT_KEY);

let snapLoading: Promise<void> | null = null;

function loadSnap() {
  if (window.snap) return Promise.resolve();
  snapLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SNAP_URL;
    script.dataset.clientKey = CLIENT_KEY;
    script.onload = () => resolve();
    script.onerror = () => {
      snapLoading = null;
      reject(new Error('Gagal memuat Midtrans'));
    };
    document.body.appendChild(script);
  });
  return snapLoading;
}

/** Opens the Midtrans Snap popup for a transaction token. */
export async function openSnap(token: string, callbacks: SnapCallbacks) {
  await loadSnap();
  window.snap!.pay(token, callbacks);
}
