import { describe, expect, it } from 'vitest';
import {
  CATALOG,
  DEFAULT_OUTFIT,
  GIFT_MAX_PRICE,
  giftFor,
  ownedCodes,
  sanitizeOutfit,
  validateOutfit,
} from '../../src/modules/games/wardrobe.catalog';

describe('Dandani Kodo wardrobe rules', () => {
  const starter = ownedCodes([]);

  it('accepts owned items in the right slot and rejects unowned, misplaced, or VIP items', () => {
    const ok = validateOutfit({ ...DEFAULT_OUTFIT, face: ['blush', 'blush'], outfit: 'tee' }, starter);
    expect(ok).toEqual({ outfit: { ...DEFAULT_OUTFIT, face: ['blush'], outfit: 'tee' } });

    expect(validateOutfit({ ...DEFAULT_OUTFIT, hat: 'straw' }, starter)).toEqual({
      problem: { code: 'straw', reason: 'not-owned' },
    });
    expect(validateOutfit({ ...DEFAULT_OUTFIT, outfit: 'lotus' }, starter)).toEqual({
      problem: { code: 'lotus', reason: 'category' },
    });
    // VIP themes cannot be owned even if the code ends up in the acquired list.
    expect(validateOutfit({ ...DEFAULT_OUTFIT, theme: 'sakura' }, ownedCodes(['sakura']))).toEqual({
      problem: { code: 'sakura', reason: 'vip' },
    });
  });

  it('drops anything invalid from a stored outfit instead of failing', () => {
    const stored = { body: 'neon', face: ['blush', 'nope'], hat: 'straw', outfit: 'tee', scene: 'pond', theme: 'sakura' };
    expect(sanitizeOutfit(stored, starter)).toEqual({
      body: 'mood',
      face: ['blush'],
      outfit: 'tee',
      hat: null,
      accessories: [],
      scene: [],
      theme: null,
    });
  });

  it('picks the same small unowned gift all day and gives seeds once the pool is owned', () => {
    const gift = giftFor('user-1', '2026-11-29', starter);
    expect(gift).toEqual(giftFor('user-1', '2026-11-29', starter));
    expect(gift!.starter || gift!.vip).toBeFalsy();
    expect(gift!.price).toBeLessThanOrEqual(GIFT_MAX_PRICE);

    const pool = CATALOG.filter((i) => !i.starter && !i.vip && i.price <= GIFT_MAX_PRICE).map((i) => i.code);
    expect(giftFor('user-1', '2026-11-29', ownedCodes(pool.filter((c) => c !== gift!.code)))).toEqual(gift);
    expect(giftFor('user-1', '2026-11-29', ownedCodes(pool))).toBeNull();
  });
});
