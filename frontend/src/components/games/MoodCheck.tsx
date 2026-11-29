'use client';

import { useState } from 'react';
import { MoodFrog } from '@/components/MoodFrog';
import { MOODS } from '@/lib/mood';

interface Props {
  title: string;
  subtitle?: string;
  confirmLabel: string;
  onConfirm: (mood: number) => void;
  onSkip: () => void;
}

/** Quick before/after mood check with the frog mood stickers. */
export function MoodCheck({ title, subtitle, confirmLabel, onConfirm, onSkip }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <section className="card mx-auto max-w-xl space-y-5 text-center">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      <div role="group" aria-label={title} className="grid grid-cols-5 gap-2">
        {MOODS.map((m) => (
          <button
            key={m.value}
            type="button"
            aria-pressed={selected === m.value}
            onClick={() => setSelected(m.value)}
            className={`group flex flex-col items-center rounded-2xl border px-1 py-2 text-xs transition ${
              selected === m.value
                ? 'border-teal-600 bg-teal-50 font-bold text-teal-900 ring-2 ring-teal-600/20'
                : 'border-slate-200 bg-white hover:bg-mint'
            }`}
          >
            <MoodFrog
              value={m.value}
              size={56}
              decorative
              className="h-11 w-11 transition-transform duration-200 group-hover:-translate-y-0.5 group-aria-pressed:scale-110 motion-reduce:transition-none sm:h-14 sm:w-14"
            />
            <span className="mt-1 leading-tight">{m.label}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-primary" disabled={selected === null} onClick={() => selected && onConfirm(selected)}>
          {confirmLabel}
        </button>
        <button type="button" className="btn-secondary" onClick={onSkip}>
          Lewati
        </button>
      </div>
    </section>
  );
}
