import type { FrogColors } from '@/components/Kodo';

/** "Dandani Kodo" dress-up game. Item rules live on the server (games/wardrobe.catalog.ts). */
export type Category = 'body' | 'face' | 'outfit' | 'hat' | 'accessory' | 'scene' | 'theme';

export interface CatalogItem {
  code: string;
  category: Category;
  name: string;
  price: number;
  starter?: boolean;
  vip?: boolean;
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

export interface WardrobeState {
  seeds: number;
  owned: string[];
  outfit: Outfit;
  today: { giftClaimed: boolean; checkIn: boolean; journal: boolean; relax: number };
}

export interface WardrobeView extends WardrobeState {
  todayMood: number | null;
  firstVisit: boolean;
  welcomeBack: boolean;
  catalog: CatalogItem[];
  rewards: { welcome: number; checkIn: number; journal: number; relax: number; gift: number; relaxPerDay: number };
}

export interface GiftResult {
  gift: { type: 'item'; item: string } | { type: 'seeds'; seeds: number };
  wardrobe: WardrobeState;
}

export const MOOD_BODY = 'mood';

// Mirrors the backend limits (wardrobe.catalog.ts).
const LIMITS = { face: 3, accessories: 3, scene: 4 } as const;

/** Body colors; the first five match the mood stickers in public/mood/. */
export const BODY_COLORS: Record<string, FrogColors> = {
  lavender: { body: '#b9aee3', shade: '#9a8ccf' },
  biru: { body: '#9fc6e0', shade: '#7eaccd' },
  kuning: { body: '#f3d68a', shade: '#dfba5f' },
  hijau: { body: '#aed697', shade: '#8dc176' },
  pink: { body: '#f6aaa4', shade: '#e48982' },
  mint: { body: '#c6eddb', shade: '#98d2b8' },
  persik: { body: '#f9d3b2', shade: '#e8ad80' },
  lilac: { body: '#e8ccf1', shade: '#c9a2d8' },
};

/** Body color of each mood level's sticker (index 0 = mood 1). */
const MOOD_COLOR = ['lavender', 'biru', 'kuning', 'hijau', 'pink'];

export function bodyColors(body: string, mood: number | null): FrogColors {
  const code = body === MOOD_BODY ? (mood ? MOOD_COLOR[mood - 1] : 'hijau') : body;
  return BODY_COLORS[code] ?? BODY_COLORS.hijau;
}

export const TABS: Array<{ key: string; label: string; icon: string; categories: Category[] }> = [
  { key: 'warna', label: 'Warna', icon: '🎨', categories: ['body'] },
  { key: 'wajah', label: 'Wajah', icon: '😊', categories: ['face'] },
  { key: 'baju', label: 'Baju', icon: '👕', categories: ['outfit'] },
  { key: 'topi', label: 'Topi', icon: '👒', categories: ['hat'] },
  { key: 'aksesori', label: 'Aksesori', icon: '🎀', categories: ['accessory'] },
  { key: 'latar', label: 'Latar', icon: '🪷', categories: ['scene', 'theme'] },
];

const toggleIn = (list: string[], code: string, max: number) =>
  list.includes(code) ? list.filter((c) => c !== code) : [...list, code].slice(-max);

/** Puts an item on, or takes it off if it is already worn. Multi-item slots drop the oldest item when full. */
export function toggleItem(outfit: Outfit, item: CatalogItem): Outfit {
  switch (item.category) {
    case 'body':
      return { ...outfit, body: item.code };
    case 'face':
      return { ...outfit, face: toggleIn(outfit.face, item.code, LIMITS.face) };
    case 'accessory':
      return { ...outfit, accessories: toggleIn(outfit.accessories, item.code, LIMITS.accessories) };
    case 'scene':
      return { ...outfit, scene: toggleIn(outfit.scene, item.code, LIMITS.scene) };
    default: {
      const slot = item.category;
      return { ...outfit, [slot]: outfit[slot] === item.code ? null : item.code };
    }
  }
}

export function wornCodes(outfit: Outfit): string[] {
  return [
    ...(outfit.body === MOOD_BODY ? [] : [outfit.body]),
    ...outfit.face,
    ...(outfit.outfit ? [outfit.outfit] : []),
    ...(outfit.hat ? [outfit.hat] : []),
    ...outfit.accessories,
    ...outfit.scene,
    ...(outfit.theme ? [outfit.theme] : []),
  ];
}

export const isWorn = (outfit: Outfit, code: string) => outfit.body === code || wornCodes(outfit).includes(code);

export const sameOutfit = (a: Outfit, b: Outfit) => JSON.stringify(a) === JSON.stringify(b);

// Gentle lines from Kodo. They talk about feelings and comfort, never about how anyone looks.
const LINES: Record<Category, string[]> = {
  body: ['Kodo suka warna ini, kamu juga?', 'Warnanya lembut. Semoga harimu juga terasa lembut.'],
  face: ['Hihi, Kodo jadi ikut tersenyum.', 'Terima kasih sudah memanjakan Kodo hari ini.'],
  outfit: ['Nyaman sekali. Kamu sendiri sudah merasa nyaman hari ini?', 'Kodo suka bajunya, kamu juga?'],
  hat: ['Kodo senang mencoba topi baru bersamamu.', 'Siap jalan-jalan santai di sekitar kolam.'],
  accessory: ['Kodo suka pilihanmu. Kamu juga?', 'Sentuhan kecil yang bikin Kodo senang.'],
  scene: ['Kolamnya terasa makin hangat.', 'Tempat yang tenang untuk beristirahat sebentar.'],
  theme: ['Ini pratinjau tema VIP. Semua item gratis tetap bisa kamu nikmati sepenuhnya.'],
};

const SPECIAL_LINES: Record<string, string> = {
  [MOOD_BODY]: 'Warna Kodo sekarang mengikuti suasana hatimu hari ini.',
  pajama: 'Hari ini pakai piyama? Istirahat juga bagian dari merawat diri.',
  raincoat: 'Siap menghadapi hujan. Pelan-pelan saja, ya.',
  scarf: 'Hangat sekali. Jangan lupa jaga dirimu juga, ya.',
  beanie: 'Hangat dan nyaman, cocok untuk hari yang ingin dilalui pelan-pelan.',
  lantern: 'Lenteranya menemani, sekalipun malam terasa panjang.',
};

export function lineFor(item: Pick<CatalogItem, 'code' | 'category'>) {
  const lines = LINES[item.category];
  return SPECIAL_LINES[item.code] ?? lines[Math.floor(Math.random() * lines.length)];
}

export const MOOD_GREETINGS: Record<number, string> = {
  1: 'Hari ini terasa berat, ya. Kodo menemanimu pelan-pelan.',
  2: 'Kodo di sini. Tidak apa-apa kalau hari ini kurang baik.',
  3: 'Hari yang biasa saja juga tetap berharga.',
  4: 'Senang mendengar harimu baik!',
  5: 'Kodo ikut senang hari ini terasa sangat baik!',
};

interface Suggestion {
  title: string;
  line: string;
  outfit: string[];
  hat: string[];
  accessories: string[];
}

const SUGGESTIONS: Record<'cozy' | 'calm' | 'bright', Suggestion> = {
  cozy: {
    title: 'Dandanan hangat dan nyaman',
    line: 'Yang hangat dan nyaman dulu, ya. Istirahat juga penting.',
    outfit: ['pajama', 'cardigan'],
    hat: ['beanie'],
    accessories: ['scarf'],
  },
  calm: {
    title: 'Dandanan santai',
    line: 'Santai saja hari ini, tidak perlu terburu-buru.',
    outfit: ['cardigan', 'tee'],
    hat: ['straw', 'lotus'],
    accessories: ['glasses'],
  },
  bright: {
    title: 'Dandanan ceria',
    line: 'Ayo rayakan hal-hal baik kecil hari ini.',
    outfit: ['dress', 'raincoat', 'tee'],
    hat: ['flower-crown', 'straw', 'lotus'],
    accessories: ['butterfly', 'bow'],
  },
};

/**
 * A mood-matched outfit. Owned items come first; otherwise the first idea is shown as a try-on preview, which the
 * user can exchange seeds for or simply take off.
 */
export function suggestionFor(mood: number, current: Outfit, owned: Set<string>) {
  const s = mood <= 2 ? SUGGESTIONS.cozy : mood === 3 ? SUGGESTIONS.calm : SUGGESTIONS.bright;
  const pick = (codes: string[]) => codes.find((c) => owned.has(c)) ?? codes[0];
  const outfit: Outfit = {
    ...current,
    body: MOOD_BODY,
    outfit: pick(s.outfit),
    hat: pick(s.hat),
    accessories: [pick(s.accessories)],
    theme: null,
  };
  return { title: s.title, line: outfit.outfit === 'pajama' ? SPECIAL_LINES.pajama : s.line, outfit };
}
