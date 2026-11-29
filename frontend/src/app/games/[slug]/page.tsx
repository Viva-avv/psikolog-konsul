import { notFound } from 'next/navigation';
import { GamePlayer } from '@/components/games/GamePlayer';
import { GAMES, gameBySlug } from '@/lib/games';

export const dynamicParams = false;

export function generateStaticParams() {
  return GAMES.map((g) => ({ slug: g.slug }));
}

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const game = gameBySlug((await params).slug);
  if (!game) notFound();
  return <GamePlayer slug={game.slug} />;
}
