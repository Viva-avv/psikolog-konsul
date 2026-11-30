'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { CrisisPanel } from '@/components/CrisisPanel';
import { api, ApiError } from '@/lib/api';
import { formatWeekdayDate } from '@/lib/format';
import {
  MAX_GRATITUDE_CHARS,
  PAPER_COLORS,
  PAPER_SHAPES,
  paperColor,
  prefersReducedMotion,
  randomPaper,
  shapeLabel,
} from '@/lib/gratitude';
import { useConsents } from '@/lib/use-consents';
import type {
  CrisisInfo,
  GratitudeJar as Jar,
  GratitudeNote,
  GratitudeSaveResult,
  PaperColor,
  PaperShape,
} from '@/lib/types';
import { GratitudeJar } from './GratitudeJar';
import { PaperArt } from './PaperArt';

const QUESTION = 'Hal kecil apa yang kamu syukuri hari ini?';
const INVITE = 'Kalau ada momen kecil yang ingin kamu simpan, toples ini siap menjaganya.';
/** Fold animation in the composer before the paper drops into the jar. */
const FOLD_MS = 950;
/** Papers the jar can show at once (see JAR_BASE + JAR_TOP). */
const JAR_VISIBLE = 35;

type Paper = { shape: PaperShape; color: PaperColor };
type Phase = 'idle' | 'consent' | 'writing' | 'folding';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Lined paper in the chosen colour: the composer's writing slip and the opened note share it. */
function Slip({ paper, className = '', children }: { paper: Paper; className?: string; children: ReactNode }) {
  const c = paperColor(paper.color);
  return (
    <div
      className={`relative rounded-3xl border-2 p-4 pr-12 shadow-sm ${className}`}
      style={{
        backgroundColor: c.fill,
        borderColor: c.edge,
        backgroundImage: 'repeating-linear-gradient(transparent 0 27px, rgb(74 93 79 / 0.12) 27px 28px)',
        backgroundPosition: '0 14px',
      }}
    >
      <PaperArt shape={paper.shape} color={paper.color} className="absolute top-3 right-3 h-7 w-7" />
      {children}
    </div>
  );
}

function ConsentStep({ onAccept, onCancel }: { onAccept: () => Promise<void>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3 rounded-3xl bg-white/80 p-4 text-sm text-slate-700">
      <p className="font-bold text-slate-900">Sebelum mulai menulis</p>
      <ul className="list-inside list-disc space-y-1">
        <li>Isi toples disimpan terenkripsi dan hanya bisa kamu baca, tidak oleh psikolog maupun admin.</li>
        <li>
          Toples ini memakai persetujuan yang sama dengan jurnal <em>Pantau Suasana Hati</em>. Kamu bisa menghapus satu
          kenangan kapan saja, atau semuanya dengan mencabut persetujuan &quot;Simpan jurnal&quot; di halaman{' '}
          <Link href="/settings/privacy" className="text-teal-700 underline">
            Privasi
          </Link>
          .
        </li>
        <li>Jika tulisanmu menunjukkan risiko keselamatan, kami menampilkan kontak bantuan. Admin hanya menerima catatan insiden tanpa isi tulisan.</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className="btn-primary"
          onClick={async () => {
            setBusy(true);
            setError(null);
            await onAccept()
              .catch(() => setError('Gagal menyimpan persetujuan, coba lagi.'))
              .finally(() => setBusy(false));
          }}
        >
          Saya setuju, mulai menulis
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Nanti saja
        </button>
      </div>
      {error && <p className="text-red-600">{error}</p>}
    </div>
  );
}

interface ComposerProps {
  text: string;
  paper: Paper;
  folding: boolean;
  onText: (text: string) => void;
  onPaper: (paper: Paper) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

function Composer({ text, paper, folding, onText, onPaper, onSubmit, onCancel }: ComposerProps) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => textRef.current?.focus(), []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (text.trim() && !folding) onSubmit();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="relative">
        <Slip paper={paper} className={folding ? 'motion-safe:animate-paper-fold' : ''}>
          <label htmlFor="gratitude-text" className="sr-only">
            Tulis satu hal kecil yang kamu syukuri
          </label>
          <textarea
            ref={textRef}
            id="gratitude-text"
            value={text}
            onChange={(e) => onText(e.target.value)}
            maxLength={MAX_GRATITUDE_CHARS}
            rows={3}
            readOnly={folding}
            placeholder="Misalnya: Tadi pagi sempat sarapan bareng Ibu."
            className="block w-full resize-none bg-transparent text-base leading-7 text-slate-800 placeholder:text-slate-500 focus:outline-none"
          />
        </Slip>
        {folding && (
          <PaperArt
            shape={paper.shape}
            color={paper.color}
            className="absolute inset-0 m-auto h-14 w-14 motion-safe:animate-pop-in motion-safe:[animation-delay:450ms]"
          />
        )}
        <p className="mt-1 text-right text-xs text-slate-500" aria-live="polite">
          {text.length > MAX_GRATITUDE_CHARS - 40 ? `${text.length}/${MAX_GRATITUDE_CHARS}` : ''}
        </p>
      </div>

      <fieldset disabled={folding} className="space-y-2">
        <legend className="mb-1 text-sm font-bold text-slate-800">Pilih kertasnya</legend>
        <div className="flex flex-wrap gap-2">
          {PAPER_SHAPES.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={paper.shape === s.key}
              onClick={() => onPaper({ ...paper, shape: s.key })}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/70 py-1 pr-3 pl-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white aria-pressed:border-teal-500 aria-pressed:bg-white aria-pressed:ring-2 aria-pressed:ring-teal-200"
            >
              <PaperArt shape={s.key} color={paper.color} className="h-6 w-6" />
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PAPER_COLORS.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={paper.color === c.key}
              aria-label={c.label}
              title={c.label}
              onClick={() => onPaper({ ...paper, color: c.key })}
              className="h-9 w-9 rounded-full border-2 border-white shadow-sm transition aria-pressed:scale-110 aria-pressed:ring-2 aria-pressed:ring-offset-2"
              style={{ backgroundColor: c.fill, ['--tw-ring-color' as string]: c.edge }}
            />
          ))}
          <button type="button" onClick={() => onPaper(randomPaper(paper))} className="btn-secondary px-3 py-1.5 text-xs">
            <span aria-hidden>🎲</span> Pilih acak
          </button>
        </div>
        <p className="text-xs text-slate-600">
          Kertas {shapeLabel(paper.shape).toLowerCase()}, warna {paperColor(paper.color).label.toLowerCase()}.
        </p>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!text.trim() || folding} className="btn-primary">
          {folding ? 'Melipat kertas...' : 'Masukkan ke toples'}
        </button>
        <button type="button" disabled={folding} onClick={onCancel} className="btn-secondary">
          Batal
        </button>
      </div>
    </form>
  );
}

interface NoteDialogProps {
  note: GratitudeNote | null;
  canDrawAnother: boolean;
  busy: boolean;
  onClose: () => void;
  onAnother: () => void;
  onDelete: () => void;
}

function NoteDialog({ note, canDrawAnother, busy, onClose, onAnother, onDelete }: NoteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (note && !dialog.open) dialog.showModal();
    if (!note && dialog.open) dialog.close();
  }, [note]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="gratitude-note-title"
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      className="m-auto w-[min(92vw,28rem)] rounded-[28px] border border-slate-100 bg-cream p-0 shadow-xl backdrop:bg-slate-900/40"
    >
      {note && (
        <div key={note.id} className="space-y-4 p-5 motion-safe:animate-pop-in">
          <div className="flex items-start justify-between gap-3">
            <h2 id="gratitude-note-title" className="text-lg font-extrabold text-slate-900">
              Kenangan dari toples
            </h2>
            <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-full px-2 text-xl text-slate-500 hover:bg-mint">
              ×
            </button>
          </div>
          <Slip paper={note}>
            <p className="text-base leading-7 break-words whitespace-pre-wrap text-slate-800">{note.text}</p>
          </Slip>
          <p className="text-sm text-slate-600">Ditulis {formatWeekdayDate(note.createdAt)}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onClose} className="btn-primary">
              Kembalikan ke toples
            </button>
            {canDrawAnother && (
              <button type="button" disabled={busy} onClick={onAnother} className="btn-secondary">
                Ambil kenangan lain
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onDelete}
              className="ml-auto rounded-full px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Hapus
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** "Toples Bersyukur" on the user's home: a private jar of small daily gratitudes. No goals, no streaks. */
export function GratitudeJarCard() {
  const { has, grant, loading: consentLoading } = useConsents();
  const [jar, setJar] = useState<Jar | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [text, setText] = useState('');
  const [paper, setPaper] = useState<Paper>(() => ({ shape: 'heart', color: 'peach' }));
  const [dropping, setDropping] = useState<{ id: string; key: number } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [crisis, setCrisis] = useState<CrisisInfo | null>(null);
  const [note, setNote] = useState<GratitudeNote | null>(null);
  const [busy, setBusy] = useState(false);
  const jarRef = useRef<HTMLDivElement>(null);
  const writeRef = useRef<HTMLButtonElement>(null);
  const lastShown = useRef<string | null>(null);

  const loadJar = useCallback(async () => {
    try {
      setJar(await api<Jar>('/gratitude/jar'));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    loadJar();
  }, [loadJar]);

  const total = jar?.total ?? 0;

  function startWriting() {
    setStatus(null);
    setError(null);
    setCrisis(null);
    if (!has('STORE_JOURNAL')) {
      setPhase('consent');
      return;
    }
    setPaper((p) => randomPaper(p));
    setPhase('writing');
  }

  function backToIdle() {
    setPhase('idle');
    requestAnimationFrame(() => writeRef.current?.focus());
  }

  async function save() {
    setPhase('folding');
    setError(null);
    try {
      const [result] = await Promise.all([
        api<GratitudeSaveResult>('/gratitude/notes', { method: 'POST', body: { text, ...paper } }),
        wait(prefersReducedMotion() ? 0 : FOLD_MS),
      ]);
      // On small screens the jar may have scrolled away while writing.
      const box = jarRef.current?.getBoundingClientRect();
      if (box && (box.top < 0 || box.bottom > window.innerHeight)) {
        jarRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
      }
      setJar((j) => ({ total: result.note.position + 1, notes: [...(j?.notes ?? []), result.note] }));
      setDropping((d) => ({ id: result.note.id, key: (d?.key ?? 0) + 1 }));
      setText('');
      // A reward line would feel out of place next to crisis resources.
      const seeds =
        result.seedsEarned > 0 && !result.crisis ? ` Kamu mendapat ${result.seedsEarned} biji teratai untuk Kodo 🌱` : '';
      setStatus(`Satu kenangan kecil sudah masuk ke toples.${seeds}`);
      setCrisis(result.crisis ?? null);
      backToIdle();
    } catch (err) {
      setPhase('writing');
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan, coba lagi.');
    }
  }

  async function show(load: () => Promise<{ note: GratitudeNote }>) {
    setBusy(true);
    setError(null);
    try {
      const { note: opened } = await load();
      lastShown.current = opened.id;
      setNote(opened);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membuka kenangan, coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  const openPaper = (id: string) => show(() => api(`/gratitude/notes/${id}`));
  const drawRandom = () =>
    show(() => api(`/gratitude/notes/random${lastShown.current ? `?exclude=${lastShown.current}` : ''}`));

  async function deleteNote() {
    if (!note || !confirm('Hapus kenangan ini dari toples? Tulisannya tidak bisa dikembalikan.')) return;
    setBusy(true);
    try {
      await api(`/gratitude/notes/${note.id}`, { method: 'DELETE' });
      setNote(null);
      lastShown.current = null;
      setStatus('Kenangan itu sudah dihapus dari toples.');
      await loadJar();
    } catch {
      setError('Gagal menghapus kenangan, coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  const writing = phase === 'writing' || phase === 'folding';

  return (
    <section
      aria-labelledby="gratitude-title"
      className="rounded-[32px] border border-white/70 bg-linear-to-br from-cream via-butter/70 to-blush/60 p-6 shadow-sm sm:p-8"
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:items-center md:gap-10">
        <div ref={jarRef} className="mx-auto w-48 pt-6 sm:w-56 md:w-60">
          <GratitudeJar
            papers={jar?.notes ?? []}
            label={total ? `Toples berisi ${total} kenangan. Ketuk kertas untuk membacanya.` : 'Toples masih kosong'}
            onOpen={(p) => openPaper(p.id)}
            dropping={dropping}
          />
        </div>

        <div className="space-y-4">
          <div>
            <p className="text-sm font-extrabold tracking-wide text-teal-800 uppercase">Toples Bersyukur</p>
            <h2 id="gratitude-title" className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
              {QUESTION}
            </h2>
            {!writing && phase !== 'consent' && (
              <p className="mt-2 text-sm text-slate-700">
                {loadError
                  ? 'Toples belum bisa dimuat. Coba muat ulang halaman sebentar lagi.'
                  : !jar
                    ? 'Membuka toples...'
                    : total === 0
                      ? INVITE
                      : `${total} kenangan kecil tersimpan di sini. Ketuk kertas mana saja untuk membukanya.${
                          total > JAR_VISIBLE ? ' Sebagian sudah tertumpuk di dalam; ambil satu untuk membacanya lagi.' : ''
                        }`}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-600">
              <span aria-hidden>🔒</span> Hanya kamu yang bisa membacanya.
            </p>
          </div>

          {phase === 'idle' && (
            <div className="flex flex-wrap gap-2">
              <button ref={writeRef} type="button" onClick={startWriting} disabled={consentLoading} className="btn-primary">
                Tulis rasa syukur
              </button>
              {total > 0 && (
                <button type="button" onClick={drawRandom} disabled={busy} className="btn-secondary">
                  Ambil satu kenangan
                </button>
              )}
            </div>
          )}

          {phase === 'consent' && (
            <ConsentStep
              onAccept={async () => {
                await grant('STORE_JOURNAL');
                setPaper((p) => randomPaper(p));
                setPhase('writing');
              }}
              onCancel={backToIdle}
            />
          )}

          {writing && (
            <Composer
              text={text}
              paper={paper}
              folding={phase === 'folding'}
              onText={setText}
              onPaper={setPaper}
              onSubmit={save}
              onCancel={backToIdle}
            />
          )}

          {status && (
            <p role="status" className="text-sm font-semibold text-teal-800">
              {status}
            </p>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      </div>

      {crisis && (
        <div className="mt-6">
          <CrisisPanel crisis={crisis} />
        </div>
      )}

      <NoteDialog
        note={note}
        canDrawAnother={total > 1}
        busy={busy}
        onClose={() => setNote(null)}
        onAnother={drawRandom}
        onDelete={deleteNote}
      />
    </section>
  );
}
