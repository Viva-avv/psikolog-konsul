import { MOODS, formatShortDate, moodInfo } from '@/lib/mood';
import type { MoodSummary } from '@/lib/types';

const W = 640;
const H = 220;
const PAD = { left: 38, right: 12, top: 16, bottom: 26 };
const ICON = 24;
const MAX_TICKS = 7;

export function MoodChart({ series, average }: Pick<MoodSummary, 'series' | 'average'>) {
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (series.length > 1 ? (i * innerW) / (series.length - 1) : innerW / 2);
  const y = (mood: number) => PAD.top + ((5 - mood) * innerH) / 4;

  const points = series.flatMap((p, i) => (p.mood === null ? [] : [{ ...p, mood: p.mood, cx: x(i), cy: y(p.mood) }]));
  const step = Math.ceil(series.length / MAX_TICKS);
  const ticks = series.map((p, i) => ({ ...p, i })).filter(({ i }) => i % step === 0 || i === series.length - 1);
  const radius = series.length > 31 ? 3 : 5;

  if (!points.length) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-500">
        Belum ada catatan pada rentang ini.
      </div>
    );
  }

  return (
    // Fixed minimum width keeps labels legible on phones; narrow screens scroll horizontally.
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full min-w-[480px]"
        role="img"
        aria-label={`Grafik suasana hati ${series.length} hari terakhir: ${points.length} catatan${
          average !== null ? `, rata-rata ${average} (${moodInfo(average).label.toLowerCase()})` : ''
        }.`}
      >
        {MOODS.map((m) => (
          <g key={m.value}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(m.value)} y2={y(m.value)} className="stroke-slate-100" />
            <image href={m.icon} x={PAD.left - ICON - 8} y={y(m.value) - ICON / 2} width={ICON} height={ICON} />
          </g>
        ))}
        {ticks.map((t) => (
          <text key={t.date} x={x(t.i)} y={H - 6} textAnchor="middle" fontSize="11" className="fill-slate-500">
            {formatShortDate(t.date)}
          </text>
        ))}
        <polyline
          points={points.map((p) => `${p.cx},${p.cy}`).join(' ')}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          className="stroke-teal-600/60"
        />
        {points.map((p) => (
          <circle key={p.date} cx={p.cx} cy={p.cy} r={radius} fill={moodInfo(p.mood).color} stroke="white" strokeWidth={1.5}>
            <title>{`${formatShortDate(p.date)}: ${moodInfo(p.mood).label}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
