'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Kodo } from '@/components/Kodo';
import { api, ApiError } from '@/lib/api';
import { useGameSound } from '@/lib/game-sound';
import { moodInfo } from '@/lib/mood';
import {
  BODY_COLORS,
  MOOD_BODY,
  MOOD_GREETINGS,
  TABS,
  bodyColors,
  isWorn,
  lineFor,
  sameOutfit,
  suggestionFor,
  toggleItem,
  wornCodes,
  type CatalogItem,
  type GiftResult,
  type Outfit,
  type WardrobeState,
  type WardrobeView,
} from '@/lib/dandan';
import { ITEM_ART } from './art';
import { DressedFrog, ItemThumb } from './DressedFrog';
import { PhotoDialog } from './PhotoDialog';

const MOOD_SWATCH: CatalogItem = { code: MOOD_BODY, category: 'body', name: 'Ikuti mood hari ini', price: 0, starter: true };

type Busy = 'save' | 'buy' | 'gift' | null;
type Notice = { tone: 'ok' | 'error'; text: string } | null;

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

function greeting(view: WardrobeView) {
  if (view.welcomeBack) return 'Kodo senang kamu kembali! Tidak ada yang hilang selama kamu pergi.';
  if (view.firstVisit) return `Halo, aku Kodo! Ini ${view.rewards.welcome} biji teratai pertama untukmu. Dandani aku sesukamu, ya.`;
  if (view.todayMood) return MOOD_GREETINGS[view.todayMood];
  return 'Halo lagi! Mau coba dandanan apa hari ini?';
}

/** "Dandani Kodo": dress Kodo up with items unlocked through small healthy habits. No streaks, no penalties. */
export function DressUpGame() {
  const sound = useGameSound();
  const [view, setView] = useState<WardrobeView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Outfit | null>(null);
  const [tab, setTab] = useState(TABS[0].key);
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [photoOpen, setPhotoOpen] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    api<WardrobeView>('/games/wardrobe')
      .then((v) => {
        setView(v);
        setDraft(v.outfit);
        setMessage(greeting(v));
      })
      .catch((err) => setLoadError(errorText(err, 'Gagal memuat lemari Kodo')));
  }, []);

  // Loading records today's visit, so a second automatic load (e.g. React StrictMode) would hide the greeting.
  const requested = useRef(false);
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    load();
  }, [load]);

  const byCode = useMemo(() => new Map((view?.catalog ?? []).map((i) => [i.code, i])), [view?.catalog]);
  const owned = useMemo(() => new Set(view?.owned ?? []), [view?.owned]);

  if (loadError) {
    return (
      <div className="card mx-auto max-w-md space-y-3 text-center">
        <p className="text-slate-700">{loadError}</p>
        <button type="button" className="btn-primary" onClick={load}>
          Coba lagi
        </button>
      </div>
    );
  }
  if (!view || !draft) {
    return (
      <p role="status" className="py-16 text-center text-slate-600">
        Membuka lemari Kodo...
      </p>
    );
  }

  const mood = view.todayMood;
  const colors = bodyColors(draft.body, mood);
  const trying = wornCodes(draft)
    .filter((c) => !owned.has(c))
    .map((c) => byCode.get(c))
    .filter((i): i is CatalogItem => Boolean(i));
  const dirty = !sameOutfit(draft, view.outfit);
  const activeTab = TABS.find((t) => t.key === tab)!;
  const tabItems = [
    ...(activeTab.categories.includes('body') ? [MOOD_SWATCH] : []),
    ...view.catalog.filter(
      (i) => activeTab.categories.includes(i.category) && (i.category === 'body' ? i.code in BODY_COLORS : i.code in ITEM_ART),
    ),
  ];
  const suggestion = mood ? suggestionFor(mood, draft, owned) : null;
  const colorName = draft.body === MOOD_BODY ? 'mengikuti suasana hati' : byCode.get(draft.body)?.name.toLowerCase();
  const wornNames = wornCodes(draft)
    .filter((c) => byCode.get(c)?.category !== 'body')
    .map((c) => byCode.get(c)?.name.toLowerCase())
    .filter(Boolean);
  const stageLabel = `Kodo berwarna ${colorName}${wornNames.length ? `, memakai ${wornNames.join(', ')}` : ''}`;

  function applyState(state: WardrobeState) {
    setView((v) => v && { ...v, ...state });
  }

  function pick(item: CatalogItem) {
    sound.unlock();
    const next = toggleItem(draft!, item);
    setDraft(next);
    setNotice(null);
    setConfirming(null);
    if (isWorn(next, item.code)) {
      setMessage(lineFor(item));
      sound.play('plop');
    }
  }

  function takeOff(item: CatalogItem) {
    // A color cannot be "removed", so go back to the saved (owned) one.
    setDraft((d) => d && (item.category === 'body' ? { ...d, body: view!.outfit.body } : toggleItem(d, item)));
    setConfirming(null);
  }

  async function buy(item: CatalogItem) {
    setBusy('buy');
    setNotice(null);
    try {
      applyState(await api<WardrobeState>('/games/wardrobe/purchase', { method: 'POST', body: { item: item.code } }));
      setConfirming(null);
      setMessage(`Yay, ${item.name.toLowerCase()} sekarang milik Kodo! Jangan lupa simpan dandanannya.`);
      sound.play('sparkle');
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err, 'Gagal menukar biji teratai') });
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy('save');
    setNotice(null);
    try {
      const state = await api<WardrobeState>('/games/wardrobe/outfit', { method: 'PUT', body: draft });
      applyState(state);
      setDraft(state.outfit);
      setNotice({ tone: 'ok', text: 'Dandanan tersimpan.' });
      setMessage('Terima kasih sudah mendandani Kodo hari ini 💚');
      sound.play('chime-in');
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err, 'Gagal menyimpan dandanan') });
    } finally {
      setBusy(null);
    }
  }

  async function openGift() {
    sound.unlock();
    setBusy('gift');
    setNotice(null);
    try {
      const { gift, wardrobe } = await api<GiftResult>('/games/wardrobe/gift', { method: 'POST' });
      applyState(wardrobe);
      const item = gift.type === 'item' ? byCode.get(gift.item) : undefined;
      if (item) {
        setDraft((d) => (d && !isWorn(d, item.code) ? toggleItem(d, item) : d));
        setTab(TABS.find((t) => t.categories.includes(item.category))?.key ?? tab);
        setMessage(`Hadiah hari ini: ${item.name.toLowerCase()}! Kodo langsung mencobanya.`);
      } else if (gift.type === 'seeds') {
        setMessage(`Hadiah hari ini: ${gift.seeds} biji teratai. Terima kasih sudah mampir!`);
      }
      sound.play('sparkle');
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err, 'Gagal membuka hadiah') });
    } finally {
      setBusy(null);
    }
  }

  const habits = [
    { done: view.today.checkIn, label: 'Catat suasana hati hari ini', reward: `+${view.rewards.checkIn}`, href: '/mood' },
    { done: view.today.journal, label: 'Isi Toples Bersyukur, tulis jurnal, atau pilih perasaan "Bersyukur"', reward: `+${view.rewards.journal}`, href: '/dashboard' },
    {
      done: view.today.relax >= view.rewards.relaxPerDay,
      label: `Main game relaksasi, misalnya satu sesi napas (${view.today.relax}/${view.rewards.relaxPerDay} hari ini)`,
      reward: `+${view.rewards.relax}/sesi`,
      href: '/games/napas-tenang',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/games" className="text-sm font-semibold text-teal-700 hover:underline">
            ← Semua game
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">Dandani Kodo</h1>
          <p className="text-sm text-slate-600">Pilih warna, baju, dan aksesori untuk Kodo. Tanpa target, tanpa terburu-buru.</p>
        </div>
        <div className="flex items-center gap-2">
          <p className="rounded-full bg-white px-4 py-2 text-sm font-extrabold text-slate-900 shadow-xs ring-1 ring-slate-200">
            <span aria-hidden>🌱</span> {view.seeds} <span className="font-semibold text-slate-600">biji teratai</span>
          </p>
          <button
            type="button"
            onClick={sound.toggle}
            aria-pressed={sound.enabled}
            aria-label={sound.enabled ? 'Matikan suara' : 'Nyalakan suara'}
            className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm transition hover:bg-mint"
          >
            <span aria-hidden>{sound.enabled ? '🔊' : '🔇'}</span>
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <section aria-label="Kodo" className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <div className="relative overflow-hidden rounded-[32px] border-4 border-white shadow-md">
            <DressedFrog outfit={draft} mood={mood} label={stageLabel} />
            {trying.length > 0 && (
              <span className="absolute top-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-slate-800 shadow-xs">
                Sedang mencoba
              </span>
            )}
          </div>

          <p role="status" className="flex items-start gap-3 rounded-3xl bg-white px-4 py-3 text-sm text-slate-800 shadow-sm">
            <Kodo colors={colors} className="h-8 w-10 shrink-0" />
            <span className="pt-1">{message}</span>
          </p>

          {trying.length > 0 && (
            <TryingOn
              items={trying}
              seeds={view.seeds}
              confirming={confirming}
              busy={busy === 'buy'}
              onConfirm={setConfirming}
              onBuy={buy}
              onTakeOff={takeOff}
            />
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={save} disabled={!dirty || trying.length > 0 || busy !== null}>
              {busy === 'save' ? 'Menyimpan...' : 'Simpan dandanan'}
            </button>
            {dirty && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setDraft(view.outfit);
                  setConfirming(null);
                }}
              >
                Kembalikan
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={() => setPhotoOpen(true)}>
              <span aria-hidden>📸</span> Mode foto
            </button>
          </div>
          {trying.length > 0 && (
            <p className="text-xs text-slate-600">Tukar biji teratai atau lepas item yang sedang dicoba untuk menyimpan.</p>
          )}
          {notice && (
            <p role={notice.tone === 'error' ? 'alert' : 'status'} className={`text-sm ${notice.tone === 'error' ? 'text-red-600' : 'text-teal-700'}`}>
              {notice.text}
            </p>
          )}
        </section>

        <section aria-label="Lemari Kodo" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] bg-linear-to-r from-butter to-blush px-5 py-4">
            <div>
              <p className="font-extrabold text-slate-900">Hadiah harian</p>
              <p className="text-sm text-slate-700">
                {view.today.giftClaimed ? 'Sudah dibuka hari ini. Sampai jumpa besok!' : 'Satu hadiah kecil gratis setiap hari.'}
              </p>
            </div>
            <button type="button" className="btn-primary" onClick={openGift} disabled={view.today.giftClaimed || busy !== null}>
              <span aria-hidden>🎁</span> {busy === 'gift' ? 'Membuka...' : view.today.giftClaimed ? 'Sudah dibuka' : 'Buka hadiah'}
            </button>
          </div>

          <div role="group" aria-label="Kategori" className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
                  tab === t.key ? 'border-teal-300 bg-sage font-bold text-slate-900' : 'border-slate-200 bg-white hover:bg-mint'
                }`}
              >
                <span aria-hidden>{t.icon}</span> {t.label}
              </button>
            ))}
          </div>

          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {tabItems.map((item) => {
              const worn = isWorn(draft, item.code);
              const mine = item.code === MOOD_BODY || owned.has(item.code);
              const status = worn ? 'Dipakai' : item.vip ? 'VIP · segera hadir' : mine ? 'Milikmu' : `${item.price} biji`;
              return (
                <li key={item.code}>
                  <button
                    type="button"
                    onClick={() => pick(item)}
                    aria-pressed={worn}
                    aria-label={`${item.name}, ${status}`}
                    className={`flex h-full w-full flex-col items-center gap-1 rounded-2xl border-2 p-2 text-center transition ${
                      worn ? 'border-teal-400 bg-mint' : 'border-transparent bg-white shadow-xs hover:border-teal-200'
                    }`}
                  >
                    <span className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-xl bg-cream">
                      {item.category === 'body' ? (
                        <Kodo
                          colors={item.code === MOOD_BODY ? bodyColors(MOOD_BODY, mood) : BODY_COLORS[item.code]}
                          className="w-4/5"
                        />
                      ) : (
                        <ItemThumb code={item.code} colors={colors} />
                      )}
                      {item.code === MOOD_BODY && (
                        <span aria-hidden className="absolute top-1 right-1 text-sm">
                          ✨
                        </span>
                      )}
                      {!mine && (
                        <span className="absolute right-1 bottom-1 rounded-full bg-white/90 px-1.5 text-[11px] font-bold text-slate-800">
                          {item.vip ? '👑 VIP' : `🌱 ${item.price}`}
                        </span>
                      )}
                    </span>
                    <span className="text-xs leading-tight font-bold text-slate-900">{item.name}</span>
                    <span className="text-[11px] text-slate-600">{status}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {tab === 'latar' && (
            <p className="rounded-2xl bg-white/80 px-4 py-3 text-xs text-slate-600">
              Tema VIP saat ini hanya pratinjau dan belum dijual. Semua item lain bisa didapat gratis lewat biji teratai.
            </p>
          )}
        </section>
      </div>

      {suggestion && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-white/70 bg-sky px-5 py-4">
          <div>
            <p className="font-extrabold text-slate-900">Dandanan sesuai suasana hati</p>
            <p className="text-sm text-slate-700">
              Hari ini kamu merasa {moodInfo(mood!).label.toLowerCase()}. {suggestion.title} mungkin pas untukmu.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            disabled={sameOutfit(suggestion.outfit, draft)}
            onClick={() => {
              setDraft(suggestion.outfit);
              setConfirming(null);
              setMessage(suggestion.line);
              sound.unlock();
              sound.play('plop');
            }}
          >
            {sameOutfit(suggestion.outfit, draft) ? 'Sedang dicoba' : 'Coba dandanan ini'}
          </button>
        </section>
      )}

      <section className="rounded-[28px] border border-slate-100 bg-white/85 p-5">
        <h2 className="font-extrabold text-slate-900">Cara mendapat biji teratai hari ini</h2>
        <ul className="mt-3 space-y-2">
          {habits.map((h) => (
            <li key={h.label} className="flex items-center gap-3 text-sm">
              <span
                aria-hidden
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${h.done ? 'bg-frog text-slate-900' : 'bg-slate-100 text-slate-500'}`}
              >
                {h.done ? '✓' : '·'}
              </span>
              <span className="flex-1 text-slate-700">
                {h.done ? (
                  <>
                    {h.label} <span className="sr-only">(sudah)</span>
                  </>
                ) : (
                  <Link href={h.href} className="font-semibold text-teal-700 hover:underline">
                    {h.label}
                  </Link>
                )}
              </span>
              <span className="shrink-0 font-bold text-slate-800">🌱 {h.reward}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-600">
          Tidak ada streak dan tidak ada hukuman. Biji teratai dan item yang sudah kamu kumpulkan tetap milikmu walau kamu
          sedang beristirahat beberapa hari. Biji teratai hanya didapat dari kebiasaan kecil dan tidak bisa dibeli dengan uang.
        </p>
      </section>

      <PhotoDialog open={photoOpen} outfit={draft} mood={mood} onClose={() => setPhotoOpen(false)} />
    </div>
  );
}

interface TryingOnProps {
  items: CatalogItem[];
  seeds: number;
  confirming: string | null;
  busy: boolean;
  onConfirm: (code: string | null) => void;
  onBuy: (item: CatalogItem) => void;
  onTakeOff: (item: CatalogItem) => void;
}

/** Items being tried on but not owned yet; exchanging seeds always takes a second, explicit confirmation. */
function TryingOn({ items, seeds, confirming, busy, onConfirm, onBuy, onTakeOff }: TryingOnProps) {
  return (
    <ul className="space-y-2 rounded-3xl border border-slate-100 bg-white/90 p-3">
      {items.map((item) => {
        const short = item.price - seeds;
        return (
          <li key={item.code} className="space-y-2 rounded-2xl bg-cream px-3 py-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex-1 font-bold text-slate-900">
                {item.vip ? '👑' : '🌱'} {item.name}
                <span className="block text-xs font-normal text-slate-600">
                  {item.vip ? 'Pratinjau tema VIP, segera hadir' : `${item.price} biji teratai`}
                </span>
              </span>
              {!item.vip && confirming !== item.code && (
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5"
                  disabled={short > 0 || busy}
                  onClick={() => onConfirm(item.code)}
                >
                  {short > 0 ? `Kurang ${short} biji` : 'Tukar'}
                </button>
              )}
              <button type="button" className="btn-secondary px-3 py-1.5" onClick={() => onTakeOff(item)}>
                Lepas
              </button>
            </div>
            {confirming === item.code && (
              <div className="rounded-2xl bg-white p-3">
                <p className="text-slate-700">
                  Tukar <strong>{item.price}</strong> dari {seeds} biji teratai untuk {item.name.toLowerCase()}? Sisa biji:{' '}
                  {seeds - item.price}.
                </p>
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn-primary px-3 py-1.5" disabled={busy} onClick={() => onBuy(item)}>
                    {busy ? 'Menukar...' : 'Ya, tukar'}
                  </button>
                  <button type="button" className="btn-secondary px-3 py-1.5" onClick={() => onConfirm(null)}>
                    Batal
                  </button>
                </div>
              </div>
            )}
          </li>
        );
      })}
      {items.some((i) => !i.vip && i.price > seeds) && (
        <li className="px-1 text-xs text-slate-600">
          Biji teratai belum cukup? Kumpulkan pelan-pelan lewat kebiasaan kecil di bawah. Tidak perlu terburu-buru.
        </li>
      )}
    </ul>
  );
}
