'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CrisisPanel } from '@/components/CrisisPanel';
import { MoodFrog } from '@/components/MoodFrog';
import { api, ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import {
  EMOTIONS,
  FACTORS,
  JOURNAL_PROMPTS,
  MAX_BACKFILL_DAYS,
  MAX_NOTE_CHARS,
  MAX_TAGS,
  MOODS,
  addDays,
  todayLocal,
} from '@/lib/mood';
import type { CrisisInfo, Emotion, MoodEntry, MoodFactor, MoodSaveResult } from '@/lib/types';

function TagPicker<K extends string>({
  legend,
  options,
  selected,
  onToggle,
}: {
  legend: string;
  options: Array<{ key: K; label: string }>;
  selected: K[];
  onToggle: (key: K) => void;
}) {
  const full = selected.length >= MAX_TAGS;
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">
        {legend} <span className="font-normal text-slate-500">(opsional, maks. {MAX_TAGS})</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = selected.includes(o.key);
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => onToggle(o.key)}
              className={`rounded-full border px-3 py-1 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                on ? 'border-teal-300 bg-sage font-bold text-slate-900' : 'border-slate-300 hover:bg-mint'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const toggle = <K,>(list: K[], key: K) =>
  list.includes(key) ? list.filter((k) => k !== key) : list.length >= MAX_TAGS ? list : [...list, key];

interface Props {
  date: string;
  onDateChange: (date: string) => void;
  /** Bumped by the parent when the entry may have changed elsewhere (e.g. deleted from the list). */
  reloadKey: number;
  onSaved: () => void;
}

export function MoodCheckIn({ date, onDateChange, reloadKey, onSaved }: Props) {
  const today = todayLocal();
  const [loaded, setLoaded] = useState(false);
  const [exists, setExists] = useState(false);
  const [mood, setMood] = useState<number | null>(null);
  const [emotions, setEmotions] = useState<Emotion[]>([]);
  const [factors, setFactors] = useState<MoodFactor[]>([]);
  const [note, setNote] = useState('');
  const [promptIndex, setPromptIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [crisis, setCrisis] = useState<CrisisInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    setSaved(null);
    setError(null);
    setCrisis(null);
    api<{ entry: MoodEntry | null }>(`/mood/entries/${date}`)
      .then(({ entry }) => {
        if (cancelled) return;
        setExists(Boolean(entry));
        setMood(entry?.mood ?? null);
        setEmotions(entry?.emotions ?? []);
        setFactors(entry?.factors ?? []);
        setNote(entry?.note ?? '');
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setError('Gagal memuat catatan');
      });
    return () => {
      cancelled = true;
    };
  }, [date, reloadKey]);

  const prompts = JOURNAL_PROMPTS[mood ?? 3];
  const prompt = prompts[promptIndex % prompts.length];

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!mood) return;
    setBusy(true);
    setSaved(null);
    setError(null);
    try {
      const r = await api<MoodSaveResult>(`/mood/entries/${date}`, {
        method: 'PUT',
        body: { mood, emotions, factors, note },
      });
      const base = exists ? 'Catatan diperbarui.' : 'Catatan tersimpan. Terima kasih sudah meluangkan waktu untuk dirimu.';
      // A reward line would feel out of place next to crisis resources.
      const seeds = r.seedsEarned > 0 && !r.crisis ? ` Kamu mendapat ${r.seedsEarned} biji teratai untuk Kodo 🌱` : '';
      setSaved(base + seeds);
      setExists(true);
      setCrisis(r.crisis ?? null);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan catatan');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {date === today ? 'Bagaimana perasaanmu hari ini?' : `Catatan ${formatDate(date)}`}
        </h2>
        <input
          type="date"
          value={date}
          min={addDays(today, -MAX_BACKFILL_DAYS)}
          max={today}
          onChange={(e) => e.target.value && onDateChange(e.target.value)}
          aria-label="Tanggal catatan"
          className="input w-auto"
        />
      </div>

      {!loaded ? (
        <p className="text-sm text-slate-500">{error ?? 'Memuat...'}</p>
      ) : (
        <form onSubmit={save} className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Suasana hati</legend>
            <div className="grid grid-cols-5 gap-2">
              {MOODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={mood === m.value}
                  onClick={() => setMood(m.value)}
                  className={`group flex flex-col items-center rounded-xl border px-1 py-2 text-xs transition ${
                    mood === m.value
                      ? 'border-teal-600 bg-teal-50 text-teal-900 ring-2 ring-teal-600/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <MoodFrog
                    value={m.value}
                    size={48}
                    decorative
                    className="h-10 w-10 transition-transform duration-200 group-hover:-translate-y-0.5 group-aria-pressed:scale-110 motion-reduce:transition-none sm:h-12 sm:w-12"
                  />
                  <span className="mt-1 text-center leading-tight">{m.label}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <TagPicker
            legend="Emosi yang kamu rasakan"
            options={EMOTIONS}
            selected={emotions}
            onToggle={(k) => setEmotions((l) => toggle(l, k))}
          />
          <TagPicker
            legend="Apa yang memengaruhi harimu?"
            options={FACTORS}
            selected={factors}
            onToggle={(k) => setFactors((l) => toggle(l, k))}
          />

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="journal" className="text-sm font-medium">
                Jurnal <span className="font-normal text-slate-500">(opsional)</span>
              </label>
              <button
                type="button"
                onClick={() => setPromptIndex((i) => i + 1)}
                className="text-xs text-teal-700 hover:underline"
              >
                Pertanyaan lain
              </button>
            </div>
            <p className="mb-2 rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-900">{prompt}</p>
            <textarea
              id="journal"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={MAX_NOTE_CHARS}
              rows={5}
              placeholder="Tulis apa saja yang ingin kamu ceritakan..."
              className="input resize-y"
            />
            <p className="mt-1 text-right text-xs text-slate-400">
              {note.length}/{MAX_NOTE_CHARS}
            </p>
          </div>

          <button type="submit" disabled={!mood || busy} className="btn-primary w-full">
            {busy ? 'Menyimpan...' : exists ? 'Perbarui catatan' : 'Simpan catatan'}
          </button>
          {saved && (
            <p role="status" className="text-sm text-teal-700">
              {saved}
            </p>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </form>
      )}

      {crisis && <CrisisPanel crisis={crisis} />}
    </section>
  );
}
