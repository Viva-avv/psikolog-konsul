import Image from 'next/image';
import { moodInfo } from '@/lib/mood';

interface MoodFrogProps {
  /** Mood level 1-5; fractional averages use the nearest level. */
  value: number;
  /** Rendered size in px; also bounds the optimized image width. */
  size?: number;
  /** Use when the mood label is already visible next to the icon. */
  decorative?: boolean;
  className?: string;
}

/** Frog sticker for a mood level, in the same style as the Kodo mascot. */
export function MoodFrog({ value, size = 32, decorative = false, className }: MoodFrogProps) {
  const mood = moodInfo(value);
  return (
    <Image
      src={mood.icon}
      alt={decorative ? '' : mood.label}
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 select-none ${className ?? ''}`}
    />
  );
}
