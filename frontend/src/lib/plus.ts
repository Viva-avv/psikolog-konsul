import { useAuth } from './auth-context';
import type { PriceBreakdown } from './types';

export const PLUS_NAME = 'Ruang Pulih Plus';
export const PLUS_PATH = '/profile/plus';
export const PLUS_BENEFIT = 'Bebas biaya admin konsultasi';

/** Rate used to explain the benefit (the admin fee may be a percentage, so it depends on the rate). */
export const EXAMPLE_RATE = 150_000;

/** True for a client whose Plus membership is active, per the signed-in user (the server re-checks on booking). */
export function usePlus() {
  const { user } = useAuth();
  return user?.role === 'USER' && Boolean(user.plus?.active);
}

/** A price as this client pays it: Plus members do not pay the admin fee; the psychologist's rate never changes. */
export function forClient<T extends PriceBreakdown>(price: T, plus: boolean): T {
  if (!plus || price.platformFee === 0) return price;
  return { ...price, platformFee: 0, platformFeeWaived: price.platformFee, total: price.sessionFee };
}

/** Lowest total this client pays for one session with a psychologist. */
export function fromPriceFor(p: { fromPrice: number | null; rates: PriceBreakdown[] }, plus: boolean) {
  if (!plus || !p.rates.length) return p.fromPrice;
  return Math.min(...p.rates.map((r) => forClient(r, true).total));
}

/** Monthly cost of admin fees without Plus versus the Plus price, for `sessions` consultations of the same fee. */
export function plusComparison(price: number, adminFee: number, sessions: number) {
  const withoutPlus = adminFee * sessions;
  return { sessions, withoutPlus, withPlus: price, saving: withoutPlus - price };
}
