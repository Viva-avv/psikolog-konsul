'use client';

import { useId } from 'react';
import { paperColor } from '@/lib/gratitude';
import type { PaperColor, PaperMotif, PaperShape } from '@/lib/types';

// Folded papers drawn in a 100 x 100 box.
const HEART =
  'M50 88C44 84 10 63 9 37C8 21 19 11 31.5 11C40 11 46.5 16 50 23C53.5 16 60 11 68.5 11C81 11 92 21 91 37C90 63 56 84 50 88Z';
const STAR = 'M50 10L61.2 38.6L91.8 40.4L68.1 59.9L75.9 89.6L50 73L24.1 89.6L31.9 59.9L8.2 40.4L38.8 38.6Z';
const LEAF = 'M50 6C77 22 88 52 72 76C65 86 57 92 50 94C43 92 35 86 28 76C12 52 23 22 50 6Z';
const SQUARE = 'M14 20Q14 14 20 14H62L86 38V80Q86 86 80 86H20Q14 86 14 80Z';

const CREASES: Record<PaperShape, string> = {
  heart: 'M50 25V84',
  star: 'M50 54L50 14M50 54L88 41M50 54L74 86M50 54L26 86M50 54L12 41',
  leaf: 'M50 14V88M50 40L65 30M50 56L68 46M50 72L64 66M50 40L35 30M50 56L32 46M50 72L36 66',
  square: 'M20 80L56 44',
};
const OUTLINES: Record<PaperShape, string> = { heart: HEART, star: STAR, leaf: LEAF, square: SQUARE };

/** Diagonal lines both ways across the 100 x 100 box, `offset` units apart from the base grid. */
const lattice = (offset: number) =>
  Array.from({ length: 11 }, (_, i) => {
    const o = i * 20 - 100 + offset;
    return `M${o} 0L${o + 100} 100M${o + 100} 0L${o} 100`;
  }).join('');
// Origami paper print ("Hias toples", Plus): a diamond lattice with a lighter one woven between it.
const LATTICE = lattice(0);
const LATTICE_LIGHT = lattice(10);

interface PaperArtProps {
  shape: PaperShape;
  color: PaperColor;
  motif?: PaperMotif;
  className?: string;
}

/** One folded gratitude paper. Decorative: callers label the control around it. */
export function PaperArt({ shape, color, motif = 'plain', className }: PaperArtProps) {
  const c = paperColor(color);
  const clipId = `paper-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden focusable="false">
      <path d={OUTLINES[shape]} fill={c.fill} />
      {motif === 'origami' && (
        <>
          <clipPath id={clipId}>
            <path d={OUTLINES[shape]} />
          </clipPath>
          <g clipPath={`url(#${clipId})`} fill="none">
            <path d={LATTICE_LIGHT} stroke="#ffffff" strokeOpacity="0.75" strokeWidth="2.5" />
            <path d={LATTICE} stroke={c.edge} strokeOpacity="0.45" strokeWidth="2" />
          </g>
        </>
      )}
      <path d={CREASES[shape]} fill="none" stroke={c.fold} strokeWidth="3.5" strokeLinecap="round" />
      {shape === 'square' && (
        <path d="M62 14V32Q62 38 68 38H86Z" fill={c.fold} stroke={c.edge} strokeWidth="4" strokeLinejoin="round" />
      )}
      <path d={OUTLINES[shape]} fill="none" stroke={c.edge} strokeWidth="4.5" strokeLinejoin="round" />
    </svg>
  );
}
