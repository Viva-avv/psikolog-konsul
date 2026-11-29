import type { FrogColors } from '@/components/Kodo';

export type GameSlug = 'napas-tenang' | 'rawat-kolam' | 'cari-katak' | 'warnai-katak';

export interface GameInfo {
  slug: GameSlug;
  title: string;
  tagline: string;
  benefit: string;
  tone: string;
  recommended?: boolean;
}

export const GAMES: GameInfo[] = [
  {
    slug: 'napas-tenang',
    title: 'Katak Napas Tenang',
    tagline: 'Ikuti katak menggembung dan mengempis dengan ritme napas 4-4-6.',
    benefit: 'Napas lambat membantu menenangkan tubuh saat cemas.',
    tone: 'bg-sky',
    recommended: true,
  },
  {
    slug: 'rawat-kolam',
    title: 'Rawat Kolam Katak',
    tagline: 'Beri makan, elus katak, dan siram bunga teratai di kolam.',
    benefit: 'Rutinitas ringan dan rasa pencapaian kecil.',
    tone: 'bg-mint',
  },
  {
    slug: 'cari-katak',
    title: 'Cari Katak Sembunyi',
    tagline: 'Temukan katak di balik daun dan dengarkan pesan kecilnya.',
    benefit: 'Mengalihkan fokus dari pikiran berulang dan melatih perhatian pada saat ini.',
    tone: 'bg-butter',
  },
  {
    slug: 'warnai-katak',
    title: 'Warnai Katak',
    tagline: 'Pilih warna pastel lalu warnai katak sesukamu.',
    benefit: 'Aktivitas kreatif yang menenangkan, tanpa target.',
    tone: 'bg-blush',
  },
];

export const gameBySlug = (slug: string) => GAMES.find((g) => g.slug === slug);

export const SESSION_HINT_SEC = 60;
export const SESSION_MAX_SEC = 180;

export const FROG_PALETTE: Record<string, FrogColors & { name: string }> = {
  hijau: { name: 'hijau', body: '#addd9c', shade: '#8cc77c' },
  lavender: { name: 'lavender', body: '#d3caf0', shade: '#ada0dd' },
  biru: { name: 'biru langit', body: '#c0dcef', shade: '#94bddb' },
  kuning: { name: 'kuning mentega', body: '#f9e5a6', shade: '#e6c772' },
  pink: { name: 'merah muda', body: '#f9cbc6', shade: '#e99f98' },
  persik: { name: 'persik', body: '#f9d3b2', shade: '#e8ad80' },
  mint: { name: 'mint', body: '#c6eddb', shade: '#98d2b8' },
  lilac: { name: 'lilac', body: '#e8ccf1', shade: '#c9a2d8' },
};

export interface GameProgress {
  checkIns: number;
  notes: number;
  gratitude: number;
  sessions: number;
}

export interface GameOverview {
  progress: GameProgress;
  support: boolean;
}

export interface PondFrog {
  key: string;
  name: string;
  color: keyof typeof FROG_PALETTE;
  /** Cumulative counts only, so a missed day never takes a frog away. */
  requires: { habit: keyof GameProgress; target: number } | null;
  hint: string;
}

export const POND_FROGS: PondFrog[] = [
  { key: 'kodo', name: 'Kodo', color: 'hijau', requires: null, hint: 'Teman pertamamu di kolam.' },
  { key: 'lavi', name: 'Lavi', color: 'lavender', requires: { habit: 'checkIns', target: 1 }, hint: 'Catat suasana hatimu untuk pertama kali.' },
  { key: 'biru', name: 'Biru', color: 'biru', requires: { habit: 'sessions', target: 1 }, hint: 'Selesaikan satu sesi game relaksasi.' },
  { key: 'mentari', name: 'Mentari', color: 'kuning', requires: { habit: 'notes', target: 1 }, hint: 'Tulis jurnal pertamamu.' },
  { key: 'sakura', name: 'Sakura', color: 'pink', requires: { habit: 'gratitude', target: 3 }, hint: 'Pilih perasaan "Bersyukur" saat check-in sebanyak 3 kali.' },
  { key: 'persik', name: 'Persik', color: 'persik', requires: { habit: 'checkIns', target: 7 }, hint: 'Catat suasana hati 7 kali, tidak harus berturut-turut.' },
  { key: 'embun', name: 'Embun', color: 'mint', requires: { habit: 'sessions', target: 5 }, hint: 'Selesaikan 5 sesi game relaksasi.' },
  { key: 'lila', name: 'Lila', color: 'lilac', requires: { habit: 'notes', target: 7 }, hint: 'Tulis 7 jurnal.' },
];

export const isUnlocked = (frog: PondFrog, progress: GameProgress | null) =>
  !frog.requires || (progress?.[frog.requires.habit] ?? 0) >= frog.requires.target;

export const ENCOURAGEMENTS = [
  'Kamu sudah berusaha sejauh ini, dan itu sudah cukup berarti.',
  'Pelan-pelan juga tetap maju.',
  'Perasaanmu valid. Kamu tidak sendirian.',
  'Tarik napas sebentar. Kamu aman di sini.',
  'Beristirahat bukan berarti menyerah.',
  'Satu langkah kecil hari ini tetap layak dirayakan.',
  'Kamu pantas diperlakukan dengan lembut, termasuk oleh dirimu sendiri.',
  'Hari yang berat tidak membuatmu jadi orang yang lemah.',
  'Tidak apa-apa kalau hari ini cukup dengan bertahan.',
  'Ada hal-hal baik kecil yang menunggumu, seperti katak ini.',
];

export const FROG_FACTS = [
  'Kebanyakan katak tidak minum lewat mulut. Mereka menyerap air lewat kulitnya.',
  'Saat menelan, katak menurunkan bola matanya untuk membantu mendorong makanan.',
  'Dalam bahasa Inggris, sekelompok katak disebut "an army of frogs".',
  'Katak kaca punya kulit perut tembus pandang, jadi jantungnya bisa terlihat berdetak.',
  'Di Kalimantan ada katak tanpa paru-paru, Barbourula kalimantanensis. Ia bernapas lewat kulit.',
  'Salah satu katak terkecil di dunia, Paedophryne amauensis dari Papua Nugini, panjangnya hanya sekitar 7,7 mm.',
  'Leluhur katak sudah ada sejak zaman dinosaurus, lebih dari 200 juta tahun lalu.',
  'Beberapa jenis katak bisa melompat sejauh lebih dari 20 kali panjang tubuhnya.',
];

/** Soft fill colors for the coloring game. */
export const COLORING_PALETTE = [
  { name: 'hijau daun', value: '#addd9c' },
  { name: 'mint', value: '#c6eddb' },
  { name: 'biru langit', value: '#c0dcef' },
  { name: 'biru', value: '#a9c9e8' },
  { name: 'lavender', value: '#d3caf0' },
  { name: 'lilac', value: '#e8ccf1' },
  { name: 'merah muda', value: '#f9cbc6' },
  { name: 'blush', value: '#f4d3d3' },
  { name: 'persik', value: '#f9d3b2' },
  { name: 'kuning mentega', value: '#f9e5a6' },
  { name: 'sage', value: '#cfe3c8' },
  { name: 'putih', value: '#ffffff' },
];
