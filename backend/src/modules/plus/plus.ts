/*
 * Ruang Pulih Plus. A membership is a chain of prepaid 30-day periods; there is no auto-renewal, so nobody is charged
 * without choosing to. Benefits: no admin fee on consultations ("Bebas biaya admin konsultasi"; the psychologist's
 * rate is unchanged) and extra "Hias toples" decorations. Writing and reading gratitude notes never needs Plus.
 */
export const PLUS_PERIOD_DAYS = 30;
const PERIOD_MS = PLUS_PERIOD_DAYS * 86_400_000;

/** Trial price (IDR) until the average sessions per member and transaction costs support a permanent one. */
export const PLUS_DEFAULT_PRICE = 15_000;
export const PLUS_MIN_PRICE = 1_000;
export const PLUS_MAX_PRICE = 500_000;

/** How long a Plus checkout stays payable in Midtrans Snap. */
export const PLUS_CHECKOUT_MINUTES = 60;
export const PLUS_ORDER_PREFIX = 'PLUS-';

export const isPlusOrder = (orderId: string) => orderId.startsWith(PLUS_ORDER_PREFIX);

export interface PlusPeriod {
  startsAt: Date;
  endsAt: Date;
}

export interface Membership {
  active: boolean;
  /** End of the current period plus any period already paid to follow it; null when not a member. */
  activeUntil: Date | null;
}

/** Active when a paid period covers `now`; periods that follow it without a gap extend `activeUntil`. */
export function membership(periods: PlusPeriod[], now = new Date()): Membership {
  const sorted = [...periods].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  let until: Date | null = null;
  for (const p of sorted) {
    if (p.endsAt <= now) continue;
    if (!until) {
      if (p.startsAt > now) break;
      until = p.endsAt;
    } else if (p.startsAt <= until) {
      if (p.endsAt > until) until = p.endsAt;
    } else {
      break;
    }
  }
  return { active: until !== null, activeUntil: until };
}

/** The period a newly settled payment buys: it starts when the current membership ends (or now) and lasts 30 days. */
export function nextPeriod(activeUntil: Date | null, now = new Date()): PlusPeriod {
  const startsAt = activeUntil && activeUntil > now ? activeUntil : now;
  return { startsAt, endsAt: new Date(startsAt.getTime() + PERIOD_MS) };
}

/** Members can pay ahead for at most one more period, so months are never bought by accident. */
export const canExtend = (activeUntil: Date | null, now = new Date()) =>
  !activeUntil || activeUntil.getTime() - now.getTime() <= PERIOD_MS;
