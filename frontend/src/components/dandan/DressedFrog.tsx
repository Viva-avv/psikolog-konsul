'use client';

import type { Ref } from 'react';
import type { FrogColors } from '@/components/Kodo';
import { bodyColors, wornCodes, type Outfit } from '@/lib/dandan';
import { DefaultBackdrop, FrogBody, FrogFace, FrogFront, ITEM_ART, STAGE, STAGE_VIEWBOX, Z, type Layer } from './art';

type KeyedLayer = Layer & { key: string };

function frogLayers(colors: FrogColors, mood: number | null): KeyedLayer[] {
  return [
    { key: 'frog-body', z: Z.body, svg: <FrogBody colors={colors} /> },
    { key: 'frog-front', z: Z.front, svg: <FrogFront /> },
    { key: 'frog-face', z: Z.face, svg: <FrogFace mood={mood} /> },
  ];
}

const byZ = (a: KeyedLayer, b: KeyedLayer) => a.z - b.z;

function stageLayers(outfit: Outfit, mood: number | null): KeyedLayer[] {
  const layers = frogLayers(bodyColors(outfit.body, mood), mood);
  if (!outfit.theme) layers.push({ key: 'backdrop', z: Z.backdrop, svg: <DefaultBackdrop /> });
  for (const code of wornCodes(outfit)) {
    ITEM_ART[code]?.layers.forEach((layer, i) => layers.push({ ...layer, key: `${code}-${i}` }));
  }
  return layers.sort(byZ);
}

interface DressedFrogProps {
  outfit: Outfit;
  /** Today's mood (1-5) drives Kodo's expression and the "follow my mood" color. */
  mood: number | null;
  /** Accessible description; omit when decorative. */
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
}

/**
 * Kodo built from same-size transparent layers stacked with absolute positioning. Each layer is either a PNG
 * (public/dandan/) or an SVG with the shared stage viewBox; photo mode draws them in the same DOM order.
 */
export function DressedFrog({ outfit, mood, label, className, ref }: DressedFrogProps) {
  return (
    <div
      ref={ref}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`relative aspect-square overflow-hidden ${className ?? ''}`}
    >
      {stageLayers(outfit, mood).map((layer) =>
        'src' in layer ? (
          <img
            key={layer.key}
            data-layer=""
            src={layer.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full select-none"
          />
        ) : (
          <svg
            key={layer.key}
            data-layer=""
            viewBox={STAGE_VIEWBOX}
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden
            focusable="false"
          >
            {layer.svg}
          </svg>
        ),
      )}
    </div>
  );
}

/** Small preview of one item, cropped to where it sits on Kodo. */
export function ItemThumb({ code, colors }: { code: string; colors: FrogColors }) {
  const art = ITEM_ART[code];
  if (!art) return null;
  const layers = [
    ...(art.onFrog ? frogLayers(colors, null) : []),
    ...art.layers.map((layer, i) => ({ ...layer, key: `${code}-${i}` })),
  ].sort(byZ);
  return (
    <svg viewBox={art.box} className="h-full w-full" aria-hidden focusable="false">
      {layers.map((layer) =>
        'src' in layer ? (
          <image key={layer.key} href={layer.src} x={STAGE.x} y={STAGE.y} width={STAGE.size} height={STAGE.size} />
        ) : (
          <g key={layer.key}>{layer.svg}</g>
        ),
      )}
    </svg>
  );
}
