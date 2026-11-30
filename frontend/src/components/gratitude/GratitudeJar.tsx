'use client';

import type { CSSProperties } from 'react';
import { JAR_HEIGHT, JAR_WIDTH, PAPER_SIZE, paperSpot, shapeLabel } from '@/lib/gratitude';
import { formatDate } from '@/lib/format';
import type { GratitudePaper } from '@/lib/types';
import { PaperArt } from './PaperArt';

// Clear glass jar in a 200 x 240 box: neck, rounded shoulders, and a flat base with soft corners.
const JAR =
  'M60 36V48C60 58 22 62 22 86V204Q22 228 46 228H154Q178 228 178 204V86C178 62 140 58 140 48V36Z';
const GLASS_EDGE = '#86aebd';

type JarPaper = Pick<GratitudePaper, 'id' | 'position' | 'shape' | 'color'> & { createdAt?: string };

interface GratitudeJarProps {
  papers: JarPaper[];
  /** Accessible name of the jar, e.g. how many notes it holds. */
  label: string;
  /** Makes each paper a button that opens its note. Without it the jar is a picture (landing page sample). */
  onOpen?: (paper: JarPaper) => void;
  /** The paper that is falling in right now; `key` changes on every drop so the lid lifts again. */
  dropping?: { id: string; key: number } | null;
  className?: string;
}

function spotStyle(paper: JarPaper): CSSProperties {
  const s = paperSpot(paper);
  return {
    left: `${((s.x - PAPER_SIZE / 2) / JAR_WIDTH) * 100}%`,
    top: `${((s.y - PAPER_SIZE / 2) / JAR_HEIGHT) * 100}%`,
    width: `${(PAPER_SIZE / JAR_WIDTH) * 100}%`,
    height: `${(PAPER_SIZE / JAR_HEIGHT) * 100}%`,
    transform: `rotate(${s.tilt}deg)`,
    ['--tilt' as string]: `${s.tilt}deg`,
    ['--drop-x' as string]: `${s.dropX}%`,
    ['--drop-y' as string]: `${s.dropY}%`,
  };
}

/**
 * The jar with its folded papers behind the glass: shapes and colours show, the writing never does
 * (the text is not even loaded until a note is opened).
 */
export function GratitudeJar({ papers, label, onOpen, dropping, className = '' }: GratitudeJarProps) {
  const sorted = [...papers].sort((a, b) => a.position - b.position);
  return (
    <div role="group" aria-label={label} className={`relative aspect-[5/6] ${className}`}>
      <svg viewBox={`0 0 ${JAR_WIDTH} ${JAR_HEIGHT}`} aria-hidden focusable="false" className="absolute inset-0 h-full w-full overflow-visible">
        <ellipse cx="100" cy="233" rx="80" ry="6" fill="#4a5d4f" opacity="0.12" />
        <path d={JAR} fill="#eaf5f8" fillOpacity="0.75" />
        <path d="M30 210Q100 222 170 210" fill="none" stroke={GLASS_EDGE} strokeOpacity="0.25" strokeWidth="2" />
      </svg>

      {sorted.map((p) => {
        const falling = dropping?.id === p.id;
        const fall = falling ? 'motion-safe:animate-paper-drop' : '';
        const art = <PaperArt shape={p.shape} color={p.color} className="h-full w-full drop-shadow-[0_1px_1px_rgb(74_93_79/0.2)]" />;
        return onOpen ? (
          <button
            key={p.id}
            type="button"
            onClick={() => onOpen(p)}
            aria-label={`Buka kenangan ${p.createdAt ? formatDate(p.createdAt) : ''} (${shapeLabel(p.shape).toLowerCase()})`}
            className={`group absolute rounded-xl ${fall}`}
            style={spotStyle(p)}
          >
            <span className="block h-full w-full transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110 motion-reduce:transition-none">
              {art}
            </span>
          </button>
        ) : (
          <span key={p.id} aria-hidden className={`absolute ${fall}`} style={spotStyle(p)}>
            {art}
          </span>
        );
      })}

      {/* Front glass over the papers; it lets taps through to them. */}
      <svg
        viewBox={`0 0 ${JAR_WIDTH} ${JAR_HEIGHT}`}
        aria-hidden
        focusable="false"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        <path d={JAR} fill="#ffffff" fillOpacity="0.14" stroke={GLASS_EDGE} strokeWidth="3" strokeLinejoin="round" />
        <path d="M36 98C31 132 31 172 38 204" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="7" strokeLinecap="round" />
        <path d="M50 104C48 120 48 134 49 144" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
        <path d="M165 118C168 148 168 176 163 198" fill="none" stroke="#fff" strokeOpacity="0.5" strokeWidth="4" strokeLinecap="round" />
        {/* Ribbon around the neck. */}
        <path d="M60 41H140V48H60Z" fill="#f4c4c4" stroke="#d99a9a" strokeWidth="2" strokeLinejoin="round" />
        <path d="M140 44C150 36 156 40 150 45C156 50 150 54 140 46" fill="#f4c4c4" stroke="#d99a9a" strokeWidth="2" strokeLinejoin="round" />
        <g
          key={dropping?.key ?? 0}
          className={`origin-bottom-left [transform-box:fill-box] ${dropping ? 'motion-safe:animate-lid-lift' : ''}`}
        >
          <rect x="54" y="16" width="92" height="22" rx="7" fill="#b9dfaa" stroke="#5f8f53" strokeWidth="3" />
          <path d="M70 21V33M85 21V33M100 21V33M115 21V33M130 21V33" stroke="#8fc77f" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="57" y="34" width="86" height="7" rx="3" fill="#a9d99a" stroke="#5f8f53" strokeWidth="2.5" />
        </g>
      </svg>
    </div>
  );
}
