'use client';

import { useEffect, useRef, useState } from 'react';
import type { Outfit } from '@/lib/dandan';
import { DressedFrog } from './DressedFrog';
import { renderPhoto } from './photo';

const FILE_NAME = 'kodo-ruang-pulih.png';

interface PhotoDialogProps {
  open: boolean;
  outfit: Outfit;
  mood: number | null;
  onClose: () => void;
}

/** Photo mode: save or share the dressed-up Kodo as an image. */
export function PhotoDialog({ open, outfit, mood, onClose }: PhotoDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frogRef = useRef<HTMLDivElement>(null);
  // Kodo's face reflects today's mood, so it stays out of shared photos unless the user opts in.
  const [withMood, setWithMood] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let url: string | null = null;
    setPhoto(null);
    setError(null);
    renderPhoto(frogRef.current!)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPhoto({ blob, url });
        const file = new File([blob], FILE_NAME, { type: 'image/png' });
        setCanShare(typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }));
      })
      .catch(() => !cancelled && setError('Gagal membuat foto. Coba lagi, ya.'));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, withMood, outfit, mood]);

  async function share() {
    if (!photo) return;
    try {
      await navigator.share({
        files: [new File([photo.blob], FILE_NAME, { type: 'image/png' })],
        title: 'Kodo-ku',
        text: 'Lihat Kodo yang kudandani di Ruang Pulih 🐸',
      });
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') setError('Gagal membagikan foto.');
    }
  }

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed top-0 -left-[9999px] w-[540px]">
        <DressedFrog ref={frogRef} outfit={outfit} mood={withMood ? mood : null} />
      </div>
      <dialog
        ref={dialogRef}
        aria-labelledby="photo-title"
        onClose={onClose}
        onClick={(e) => e.target === dialogRef.current && onClose()}
        className="m-auto w-[min(92vw,26rem)] rounded-[28px] border border-slate-100 bg-white p-0 shadow-xl backdrop:bg-slate-900/40"
      >
        <div className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="photo-title" className="text-lg font-extrabold text-slate-900">
                Mode foto 📸
              </h2>
              <p className="text-sm text-slate-600">Simpan atau bagikan Kodo yang sudah kamu dandani.</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Tutup mode foto" className="rounded-full px-2 text-xl text-slate-500 hover:bg-mint">
              ×
            </button>
          </div>

          <div className="grid aspect-square place-items-center overflow-hidden rounded-3xl bg-cream">
            {photo ? (
              <img src={photo.url} alt="Foto Kodo yang sudah didandani" className="h-full w-full" />
            ) : (
              <p role="status" className="text-sm text-slate-500">
                {error ?? 'Menyiapkan foto...'}
              </p>
            )}
          </div>

          {mood !== null && (
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={withMood} onChange={(e) => setWithMood(e.target.checked)} className="mt-1 accent-teal-600" />
              <span>
                Sertakan ekspresi Kodo hari ini. Ekspresi ini mengikuti suasana hatimu, jadi pilih hanya jika kamu
                nyaman membagikannya.
              </span>
            </label>
          )}
          {photo && error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex flex-wrap gap-2">
            {photo && (
              <a href={photo.url} download={FILE_NAME} className="btn-primary">
                Simpan gambar
              </a>
            )}
            {photo && canShare && (
              <button type="button" className="btn-secondary" onClick={share}>
                Bagikan
              </button>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
