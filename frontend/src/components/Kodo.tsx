'use client';

import { useId } from 'react';

// Blob body with two eye bumps, drawn in a 120x100 box.
export const KODO_BODY =
  'M22 94C10 92 6 78 8 64C9 52 13 44 17 39C12 30 15 16 27 12C37 9 46 14 48 22C55 20 65 20 72 22C74 14 83 9 93 12C105 16 108 30 103 39C107 44 111 52 112 64C114 78 110 92 98 94C80 97 40 97 22 94Z';
export const KODO_OUTLINE = '#33443a';

export interface FrogColors {
  body: string;
  /** Darker tone for the soft shade along the right and bottom edge. */
  shade: string;
}

export const KODO_GREEN: FrogColors = { body: '#addd9c', shade: '#8cc77c' };

interface KodoProps {
  className?: string;
  /** Accessible name. Omit when Kodo is decorative next to visible text. */
  title?: string;
  colors?: FrogColors;
  /** "closed" draws calm, relaxed eyes (used while breathing out). */
  eyes?: 'open' | 'closed';
  /** Hides the face, for locked collection silhouettes. */
  faceless?: boolean;
}

/** Kodo, the Ruang Pulih frog mascot. */
export function Kodo({ className, title, colors = KODO_GREEN, eyes = 'open', faceless = false }: KodoProps) {
  const clipId = `kodo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      viewBox="0 0 120 100"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={KODO_BODY} />
        </clipPath>
      </defs>
      {/* Darker base with the body shifted up-left on top leaves a soft shade along the right and bottom. */}
      <g clipPath={`url(#${clipId})`}>
        <rect width="120" height="100" fill={colors.shade} />
        <path d={KODO_BODY} fill={colors.body} transform="translate(-4 -3)" />
      </g>
      <path d={KODO_BODY} fill="none" stroke={KODO_OUTLINE} strokeWidth="2.5" strokeLinejoin="round" />

      {!faceless && (
        <>
          <ellipse cx="25" cy="43" rx="5.5" ry="3.2" fill="#f4b3b3" opacity="0.7" />
          <ellipse cx="95" cy="43" rx="5.5" ry="3.2" fill="#f4b3b3" opacity="0.7" />

          {eyes === 'open' ? (
            <g className="origin-center [transform-box:fill-box] motion-safe:animate-kodo-blink">
              <ellipse cx="36" cy="33" rx="5" ry="6" fill="#1f2a22" />
              <ellipse cx="84" cy="33" rx="5" ry="6" fill="#1f2a22" />
              <circle cx="37.7" cy="30.5" r="1.6" fill="#fff" />
              <circle cx="85.7" cy="30.5" r="1.6" fill="#fff" />
            </g>
          ) : (
            <g fill="none" stroke={KODO_OUTLINE} strokeWidth="2.4" strokeLinecap="round">
              <path d="M30 32c3 4 9 4 12 0" />
              <path d="M78 32c3 4 9 4 12 0" />
            </g>
          )}

          <path
            d="M53 37.5c1.2 3 4.6 3.4 7 .6 2.4 2.8 5.8 2.4 7-.6"
            fill="none"
            stroke={KODO_OUTLINE}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M29 54c-3.5 6-1.5 11.5 6.5 13" fill="none" stroke={KODO_OUTLINE} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M91 54c3.5 6 1.5 11.5-6.5 13" fill="none" stroke={KODO_OUTLINE} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
