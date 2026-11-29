import crypto from 'crypto';

export const CATEGORIES = ['body', 'face', 'outfit', 'hat', 'accessory', 'scene', 'theme'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface CatalogItem {
  code: string;
  category: Category;
  name: string;
  /** Price in lotus seeds ("biji teratai"). */
  price: number;
  /** Owned by everyone from the start. */
  starter?: boolean;
  /** VIP themes are previews only for now: they can be tried on but not bought or saved. */
  vip?: boolean;
}

/** Body color that follows today's mood check-in. */
export const MOOD_BODY = 'mood';

export const MAX_FACE = 3;
export const MAX_ACCESSORIES = 3;
export const MAX_SCENE = 4;

/** Items at or below this price can arrive as the free daily gift. */
export const GIFT_MAX_PRICE = 6;

export const SEED_REWARDS = {
  welcome: 15,
  checkIn: 5,
  journal: 3,
  relax: 3,
  /** Given instead of an item once every gift-pool item is owned. */
  gift: 4,
} as const;
export const MAX_RELAX_REWARDS_PER_DAY = 2;

export const CATALOG: CatalogItem[] = [
  // Body colors: the five mood-sticker colors are free; three extra pastels can be unlocked.
  { code: 'hijau', category: 'body', name: 'Hijau daun', price: 0, starter: true },
  { code: 'lavender', category: 'body', name: 'Lavender', price: 0, starter: true },
  { code: 'biru', category: 'body', name: 'Biru langit', price: 0, starter: true },
  { code: 'kuning', category: 'body', name: 'Kuning mentega', price: 0, starter: true },
  { code: 'pink', category: 'body', name: 'Merah muda', price: 0, starter: true },
  { code: 'mint', category: 'body', name: 'Mint', price: 8 },
  { code: 'persik', category: 'body', name: 'Persik', price: 8 },
  { code: 'lilac', category: 'body', name: 'Lilac', price: 8 },

  { code: 'blush', category: 'face', name: 'Pipi merona', price: 0, starter: true },
  { code: 'freckles', category: 'face', name: 'Bintik pipi', price: 5 },
  { code: 'star-sticker', category: 'face', name: 'Stiker bintang', price: 4 },
  { code: 'heart-sticker', category: 'face', name: 'Stiker hati', price: 4 },
  { code: 'eyeshadow', category: 'face', name: 'Eyeshadow pastel', price: 6 },
  { code: 'lashes', category: 'face', name: 'Bulu mata lentik', price: 6 },

  { code: 'tee', category: 'outfit', name: 'Kaus garis', price: 0, starter: true },
  { code: 'cardigan', category: 'outfit', name: 'Cardigan pastel', price: 10 },
  { code: 'pajama', category: 'outfit', name: 'Piyama bintang', price: 10 },
  { code: 'raincoat', category: 'outfit', name: 'Jas hujan kuning', price: 12 },
  { code: 'dress', category: 'outfit', name: 'Gaun merah muda', price: 12 },

  { code: 'lotus', category: 'hat', name: 'Topi daun teratai', price: 0, starter: true },
  { code: 'beanie', category: 'hat', name: 'Beanie hangat', price: 8 },
  { code: 'straw', category: 'hat', name: 'Topi jerami', price: 10 },
  { code: 'mushroom', category: 'hat', name: 'Topi jamur', price: 10 },
  { code: 'flower-crown', category: 'hat', name: 'Mahkota bunga', price: 12 },

  { code: 'bow', category: 'accessory', name: 'Pita', price: 0, starter: true },
  { code: 'flower', category: 'accessory', name: 'Bunga di kepala', price: 4 },
  { code: 'butterfly', category: 'accessory', name: 'Kupu-kupu kecil', price: 6 },
  { code: 'glasses', category: 'accessory', name: 'Kacamata bulat', price: 8 },
  { code: 'scarf', category: 'accessory', name: 'Syal rajut', price: 8 },
  { code: 'pearls', category: 'accessory', name: 'Kalung mutiara', price: 10 },

  { code: 'pond', category: 'scene', name: 'Kolam teratai', price: 0, starter: true },
  { code: 'plants', category: 'scene', name: 'Tanaman ilalang', price: 6 },
  { code: 'lantern', category: 'scene', name: 'Lentera', price: 8 },
  { code: 'bench', category: 'scene', name: 'Bangku kayu', price: 8 },

  { code: 'sakura', category: 'theme', name: 'Tema Taman Sakura', price: 0, vip: true },
  { code: 'fireflies', category: 'theme', name: 'Tema Malam Kunang-kunang', price: 0, vip: true },
];

const BY_CODE = new Map(CATALOG.map((i) => [i.code, i]));
export const itemByCode = (code: string) => BY_CODE.get(code);

const STARTER = CATALOG.filter((i) => i.starter).map((i) => i.code);

/** Starter items plus acquired ones that still exist in the catalog. */
export function ownedCodes(acquired: string[]): Set<string> {
  return new Set([...STARTER, ...acquired.filter((c) => BY_CODE.has(c) && !BY_CODE.get(c)!.vip)]);
}

export interface Outfit {
  /** Body color code, or "mood" to follow today's check-in. */
  body: string;
  face: string[];
  outfit: string | null;
  hat: string | null;
  accessories: string[];
  scene: string[];
  theme: string | null;
}

export const DEFAULT_OUTFIT: Outfit = {
  body: MOOD_BODY,
  face: ['blush'],
  outfit: null,
  hat: 'lotus',
  accessories: [],
  scene: ['pond'],
  theme: null,
};

type Problem = { code: string; reason: 'unknown' | 'category' | 'vip' | 'not-owned' };

function check(code: string, category: Category, owned: Set<string>): Problem | null {
  const item = BY_CODE.get(code);
  if (!item) return { code, reason: 'unknown' };
  if (item.category !== category) return { code, reason: 'category' };
  if (item.vip) return { code, reason: 'vip' };
  if (!owned.has(code)) return { code, reason: 'not-owned' };
  return null;
}

/** Validates a requested outfit; returns the normalised outfit or the first problem found. */
export function validateOutfit(input: Outfit, owned: Set<string>): { outfit: Outfit } | { problem: Problem } {
  const unique = (codes: string[]) => [...new Set(codes)];
  const outfit: Outfit = {
    body: input.body,
    face: unique(input.face),
    outfit: input.outfit,
    hat: input.hat,
    accessories: unique(input.accessories),
    scene: unique(input.scene),
    theme: input.theme,
  };
  const checks: Array<[string | null, Category]> = [
    [outfit.body === MOOD_BODY ? null : outfit.body, 'body'],
    [outfit.outfit, 'outfit'],
    [outfit.hat, 'hat'],
    [outfit.theme, 'theme'],
    ...outfit.face.map((c): [string, Category] => [c, 'face']),
    ...outfit.accessories.map((c): [string, Category] => [c, 'accessory']),
    ...outfit.scene.map((c): [string, Category] => [c, 'scene']),
  ];
  for (const [code, category] of checks) {
    const problem = code === null ? null : check(code, category, owned);
    if (problem) return { problem };
  }
  return { outfit };
}

/** Drops anything no longer valid (e.g. removed from the catalog) from a stored outfit. */
export function sanitizeOutfit(stored: unknown, owned: Set<string>): Outfit {
  const s = (stored ?? {}) as Partial<Record<keyof Outfit, unknown>>;
  const keep = (code: unknown, category: Category) =>
    typeof code === 'string' && !check(code, category, owned) ? code : null;
  const keepAll = (codes: unknown, category: Category, max: number) =>
    (Array.isArray(codes) ? codes : []).filter((c): c is string => keep(c, category) !== null).slice(0, max);
  return {
    body: s.body === MOOD_BODY ? MOOD_BODY : keep(s.body, 'body') ?? MOOD_BODY,
    face: keepAll(s.face, 'face', MAX_FACE),
    outfit: keep(s.outfit, 'outfit'),
    hat: keep(s.hat, 'hat'),
    accessories: keepAll(s.accessories, 'accessory', MAX_ACCESSORIES),
    scene: keepAll(s.scene, 'scene', MAX_SCENE),
    theme: keep(s.theme, 'theme'),
  };
}

/**
 * Today's free gift: a small item the user does not own yet, picked deterministically per user and day so
 * reloading never rerolls it. Null once every gift-pool item is owned (the gift is seeds instead).
 */
export function giftFor(userId: string, date: string, owned: Set<string>): CatalogItem | null {
  const pool = CATALOG.filter((i) => !i.vip && !i.starter && i.price <= GIFT_MAX_PRICE && !owned.has(i.code));
  if (!pool.length) return null;
  const hash = crypto.createHash('sha256').update(`${userId}:${date}`).digest();
  return pool[hash.readUInt32BE(0) % pool.length];
}
