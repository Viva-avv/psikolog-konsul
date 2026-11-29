import type { SoundEffect } from '@/lib/game-sound';
import type { GameOverview } from '@/lib/games';

/** What every game receives from GameShell. */
export interface GameContext {
  play: (effect: SoundEffect) => void;
  /** Habit progress and support flag; null while loading or if it failed to load. */
  overview: GameOverview | null;
}
