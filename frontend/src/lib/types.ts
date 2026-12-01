export interface Specialization {
  id: number;
  slug: string;
  name: string;
}

export type ServiceType = 'NON_CLINICAL' | 'CLINICAL';
export type DocumentType = 'STR_HIMPSI' | 'SILP' | 'SIPP' | 'STR_KKI' | 'SIP';
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Psychologist {
  id: string;
  fullName: string;
  title: string | null;
  bio: string | null;
  yearsExperience: number;
  specializations: Specialization[];
  /** Approved services only. */
  services: ServiceType[];
  /** Bookable rates with what the client pays; total = sessionFee + platformFee. */
  rates: PublicRate[];
  /** Lowest total a client pays, or null when no rate is set. */
  fromPrice: number | null;
}

export interface PriceBreakdown {
  /** Psychologist's rate. */
  sessionFee: number;
  /** Shown to clients as "Biaya admin". */
  platformFee: number;
  total: number;
  /** Admin fee a Ruang Pulih Plus member does not pay. */
  platformFeeWaived?: number;
}

export interface PublicRate extends PriceBreakdown {
  id: string;
  service: ServiceType;
  mode: 'CHAT' | 'VIDEO';
  durationMinutes: number;
}

export interface FeeSettings {
  /** Basis points: 500 = 5%. */
  feePercentBps: number;
  feeFlat: number;
}

export interface OwnRate extends PriceBreakdown {
  id: string;
  mode: 'CHAT' | 'VIDEO';
  durationMinutes: number;
  active: boolean;
  updatedAt: string;
}

export interface OwnRates {
  fee: FeeSettings;
  /** Open slots in the next 14 days, by length in minutes. */
  openSlotsByDuration: Record<string, number>;
  services: Array<{ type: ServiceType; status: ReviewStatus; rates: OwnRate[] }>;
}

export type VerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface ChecklistItem {
  key: string;
  label: string;
  met: boolean;
}

export interface RequestedService {
  type: ServiceType;
  status: ReviewStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  activeRates: number;
  checklist: ChecklistItem[];
}

export interface PracticeHours {
  sessionMinutes: number;
  breakMinutes: number;
  /** weekday: 0 = Minggu ... 6 = Sabtu; times in WIB. */
  windows: Array<{ weekday: number; start: string; end: string }>;
}

export interface OwnProfile extends Psychologist {
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  identityChecked: boolean;
  practiceHours: PracticeHours | null;
  requestedServices: RequestedService[];
}

export interface Slot {
  id: string;
  startAt: string;
  endAt: string;
  status?: 'AVAILABLE' | 'HELD' | 'BOOKED' | 'BLOCKED';
  bookingId?: string | null;
}

export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';

export interface Booking {
  id: string;
  mode: 'CHAT' | 'VIDEO';
  /** Null for bookings made before per-service rates existed. */
  service: ServiceType | null;
  status: BookingStatus;
  /** Psychologist's rate, as booked. */
  sessionFee: number;
  durationMinutes: number;
  startAt: string;
  endAt: string;
  sessionOpensAt: string;
  sessionClosesAt: string;
  holdExpiresAt: string | null;
  acceptedAt: string | null;
  rescheduledAt: string | null;
  createdAt: string;
  payment: { status: 'PENDING' | 'SETTLED' | 'FAILED' | 'EXPIRED' | 'REFUNDED'; refundRequired: boolean } | null;
  hasSharedSummary: boolean;
  /** A psychologist shared a session summary with the client. */
  hasSessionSummary: boolean;
  psychologist: { id: string; fullName: string; title: string | null };
  client?: { id: string; fullName: string };
  /** Only on single-booking responses. */
  serviceConsent?: { grantedAt: string; revokedAt: string | null } | null;
}

/** The client's own booking, with the whole bill (psychologists only see their rate). */
export interface ClientBooking extends Booking {
  /** Snapshot at booking time: total the client pays = sessionFee + platformFee. */
  price: number;
  platformFee: number;
  /** Admin fee not charged because the client was a Ruang Pulih Plus member when booking. */
  platformFeeWaived: number;
}

export interface VerificationDocument {
  id: string;
  type: DocumentType;
  number: string;
  holderName: string | null;
  issuer: string | null;
  practicePlace: string | null;
  expiresAt: string | null;
  status: ReviewStatus;
  reviewNote: string | null;
  createdAt: string;
}

// ---------- Psychologist workspace ----------

export type NoteProgress = 'IMPROVING' | 'STABLE' | 'NEEDS_ATTENTION';

export interface AgendaItem {
  id: string;
  startAt: string;
  endAt: string;
  sessionOpensAt: string;
  sessionClosesAt: string;
  mode: 'CHAT' | 'VIDEO';
  status: BookingStatus;
  acceptedAt: string | null;
  rescheduledAt: string | null;
  client: { id: string; fullName: string };
  noteStatus: 'DRAFT' | 'FINAL' | null;
}

export interface SessionPrep {
  sessionNumber: number;
  serviceConsent: { grantedAt: string } | null;
  goals: string | null;
  previous: { startAt: string; noteStatus: 'DRAFT' | 'FINAL'; progress: NoteProgress | null; followUp: string } | null;
  hasSharedSummary: boolean;
}

export interface Agenda {
  now: string;
  today: AgendaItem[];
  next: (AgendaItem & { prep: SessionPrep }) | null;
  awaitingAcceptance: AgendaItem[];
  notesToFinish: AgendaItem[];
  timeOffConflicts: AgendaItem[];
}

export interface ClientSummaryRow {
  id: string;
  fullName: string;
  sessions: number;
  lastSessionAt: string | null;
  nextSessionAt: string | null;
  serviceConsent: boolean;
  hasGoals: boolean;
}

export interface ClientDetail {
  id: string;
  fullName: string;
  accountDeleted: boolean;
  serviceConsent: { grantedAt: string; revokedAt: string | null } | null;
  goals: string;
  goalsUpdatedAt: string | null;
  sessions: Array<{
    id: string;
    startAt: string;
    endAt: string;
    mode: 'CHAT' | 'VIDEO';
    status: BookingStatus;
    acceptedAt: string | null;
    hasSharedSummary: boolean;
    note: { status: 'DRAFT' | 'FINAL'; sharedAt: string | null; progress: NoteProgress | null; followUp: string } | null;
  }>;
}

export interface SessionNote {
  content: string;
  progress: NoteProgress | null;
  followUp: string;
  clientSummary: string;
  status: 'DRAFT' | 'FINAL';
  finalizedAt: string | null;
  sharedAt: string | null;
  updatedAt: string;
}

export interface TimeOff {
  id: string;
  startAt: string;
  endAt: string;
  label: string | null;
}

export interface AccessLogEntry {
  id: string;
  action: string;
  createdAt: string;
  clientName: string | null;
  bookingId: string | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type ConsentType = 'AI_PROCESSING' | 'STORE_AI_CHAT' | 'STORE_ASSESSMENT' | 'STORE_JOURNAL';

export interface CrisisInfo {
  message: string;
  contacts: Array<{ label: string; phone: string; extension?: string; tel: string }>;
}

export interface ChatMessage {
  id?: string;
  role: 'user' | 'assistant';
  content: string;
  sig?: string;
}

export type ChatResult = { type: 'MESSAGE'; message: ChatMessage } | { type: 'CRISIS'; crisis: CrisisInfo };

export interface AssessmentSummary {
  id: string;
  createdAt: string;
  chiefComplaint: string;
  keyThemes: string[];
  duration: string | null;
  functionalImpact: string | null;
  userGoals: string | null;
  suggestedSpecializations: string[];
  assessments: Array<{ type: 'PHQ9' | 'GAD7'; score: number; severity: string }>;
}

export interface Recommendation extends Psychologist {
  nextSlot: { id: string; startAt: string; endAt: string } | null;
  matchCount?: number;
}

// ---------- Temukan Dirimu (self-tests) ----------

export type SelfTestType = 'BIG_FIVE' | 'SIXTEEN_TYPES' | 'TRAUMA' | 'HEARTBREAK' | 'LOVE_LANGUAGE';
export type SelfTestTheme = 'kepribadian' | 'trauma' | 'patah-hati' | 'bahasa-cinta';

export interface SelfTestSummary {
  slug: string;
  type: SelfTestType;
  theme: SelfTestTheme;
  title: string;
  tagline: string;
  minutes: number;
  itemCount: number;
}

export interface SelfTestOption {
  value: number;
  label: string;
}

export interface SelfTest extends SelfTestSummary {
  description: string;
  source: string;
  warning: string | null;
  prompt: string;
  options: SelfTestOption[] | null;
  items: Array<{ text: string; options?: SelfTestOption[]; section?: string; showIf?: { item: number; value: number } }>;
}

export interface BigFiveResult {
  traits: Array<{ key: string; name: string; score: number; max: number; percent: number; level: string; description: string }>;
}

export interface SixteenTypesResult {
  code: string;
  nickname: string;
  summary: string;
  strengths: string[];
  growth: string;
  dimensions: Array<{
    key: string;
    letter: string;
    left: { letter: string; name: string };
    right: { letter: string; name: string };
    leftPercent: number;
  }>;
}

export interface TraumaResult {
  ace: { score: number; max: number; band: string; description: string };
  ptsd: { exposure: boolean; score: number; max: number; positive: boolean; description: string };
  suggestSupport: boolean;
}

export interface HeartbreakResult {
  score: number;
  max: number;
  band: string;
  description: string;
  areas: Array<{ name: string; tip: string }>;
  safetyConcern: boolean;
}

export interface LoveLanguageResult {
  ranking: Array<{ key: string; name: string; description: string; tip: string; score: number; max: number; percent: number }>;
  primary: string[];
}

export type SelfTestOutcome = {
  id: string | null;
  slug: string;
  title: string;
  headline: string;
  createdAt: string;
  saved: boolean;
  recommendations: Recommendation[];
  crisis?: CrisisInfo;
} & (
  | { type: 'BIG_FIVE'; result: BigFiveResult }
  | { type: 'SIXTEEN_TYPES'; result: SixteenTypesResult }
  | { type: 'TRAUMA'; result: TraumaResult }
  | { type: 'HEARTBREAK'; result: HeartbreakResult }
  | { type: 'LOVE_LANGUAGE'; result: LoveLanguageResult }
);

export interface SelfTestHistoryItem {
  id: string;
  slug: string;
  type: SelfTestType;
  title: string;
  headline: string;
  createdAt: string;
}

export type SelfTestInsight = { type: 'INSIGHT'; text: string } | { type: 'CRISIS'; crisis: CrisisInfo };

// ---------- Pantau Suasana Hati (mood journal) ----------

import type { GameSlug } from './games';

export type Emotion =
  | 'senang'
  | 'tenang'
  | 'bersyukur'
  | 'bersemangat'
  | 'bangga'
  | 'lelah'
  | 'cemas'
  | 'sedih'
  | 'marah'
  | 'kesepian'
  | 'stres'
  | 'bingung';

export type MoodFactor =
  | 'tidur'
  | 'olahraga'
  | 'pekerjaan'
  | 'sekolah'
  | 'keluarga'
  | 'pasangan'
  | 'teman'
  | 'kesehatan'
  | 'keuangan'
  | 'waktu-sendiri';

export type MoodRange = 7 | 30 | 90;

export interface MoodEntry {
  id: string;
  /** Calendar date (YYYY-MM-DD) in Asia/Jakarta. */
  date: string;
  mood: number;
  emotions: Emotion[];
  factors: MoodFactor[];
  note: string;
  reflection: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MoodSummary {
  days: MoodRange;
  from: string;
  to: string;
  entryCount: number;
  average: number | null;
  previousAverage: number | null;
  streak: number;
  series: Array<{ date: string; mood: number | null }>;
  /** Index 0 = mood 1 ... index 4 = mood 5. */
  distribution: number[];
  emotions: Array<{ key: Emotion; count: number }>;
  factors: Array<{ key: MoodFactor; count: number; average: number }>;
  /** day: 0 = Minggu ... 6 = Sabtu. */
  weekdays: Array<{ day: number; count: number; average: number | null }>;
  /** Relaxation game sessions in the window; averages only use sessions with both mood checks. */
  relax: {
    sessions: number;
    rated: number;
    averageBefore: number | null;
    averageAfter: number | null;
    averageChange: number | null;
    improved: number;
    games: Array<{ game: GameSlug; rated: number; averageChange: number | null }>;
  };
  support: boolean;
}

export interface MoodSaveResult {
  entry: MoodEntry;
  /** Lotus seeds for "Dandani Kodo" (0 when today's reward was already given). */
  seedsEarned: number;
  crisis?: CrisisInfo;
}

export type PaperShape = 'heart' | 'star' | 'leaf' | 'square';
export type PaperColor = 'peach' | 'lavender' | 'sky' | 'sage';

/** A folded note as seen through the jar: the paper only, never the text. */
export interface GratitudePaper {
  id: string;
  /** 0 = first note ever; decides where it rests in the jar. */
  position: number;
  shape: PaperShape;
  color: PaperColor;
  createdAt: string;
}

export interface GratitudeJar {
  total: number;
  notes: GratitudePaper[];
  /** How the jar looks right now (Plus-only choices fall back to the free look without Plus). */
  decor: JarDecor;
  plus: boolean;
}

// "Hias toples". Must match backend/src/modules/gratitude/gratitude.schema.ts.
export type JarTheme = 'classic' | 'senja';
export type PaperMotif = 'plain' | 'origami';
export type LidDecoration = 'plain' | 'ribbon';

export interface JarDecor {
  theme: JarTheme;
  motif: PaperMotif;
  lid: LidDecoration;
}

// ---------- Ruang Pulih Plus ----------

export interface PlusPurchase {
  id: string;
  amount: number;
  status: 'SETTLED' | 'REFUNDED';
  startsAt: string | null;
  endsAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface PlusStatus {
  price: number;
  periodDays: number;
  autoRenew: false;
  /** Current admin fee settings, for the honest "is it worth it" maths. */
  fee: FeeSettings;
  active: boolean;
  activeUntil: string | null;
  /** False while a period is already paid ahead. */
  canExtend: boolean;
  /** A checkout that can still be paid. */
  pending: { id: string; amount: number; createdAt: string } | null;
  /** Admin fees not charged on booked sessions so far. */
  savings: { sessions: number; amount: number };
  purchases: PlusPurchase[];
}

export interface GratitudeNote {
  id: string;
  text: string;
  shape: PaperShape;
  color: PaperColor;
  createdAt: string;
}

export interface GratitudeSaveResult {
  note: GratitudePaper;
  seedsEarned: number;
  crisis?: CrisisInfo;
}

export type JournalReflection = { type: 'REFLECTION'; entry: MoodEntry } | { type: 'CRISIS'; crisis: CrisisInfo };
export type MoodInsight = { type: 'INSIGHT'; text: string } | { type: 'CRISIS'; crisis: CrisisInfo };
