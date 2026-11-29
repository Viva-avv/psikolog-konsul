'use client';

import { RequireRole } from '@/components/RequireRole';
import { gameBySlug, type GameSlug } from '@/lib/games';
import { BreathingGame } from './BreathingGame';
import { ColoringGame } from './ColoringGame';
import { GameShell } from './GameShell';
import { HideSeekGame } from './HideSeekGame';
import { PondGame } from './PondGame';

const COMPONENTS = {
  'napas-tenang': BreathingGame,
  'rawat-kolam': PondGame,
  'cari-katak': HideSeekGame,
  'warnai-katak': ColoringGame,
} satisfies Record<GameSlug, unknown>;

export function GamePlayer({ slug }: { slug: GameSlug }) {
  const Game = COMPONENTS[slug];
  return (
    <RequireRole roles={['USER']}>
      <GameShell game={gameBySlug(slug)!}>{(ctx) => <Game {...ctx} />}</GameShell>
    </RequireRole>
  );
}
