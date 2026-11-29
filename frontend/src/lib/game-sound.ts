'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type SoundEffect = 'plop' | 'chime-in' | 'chime-out' | 'sparkle' | 'splash';

const STORAGE_KEY = 'ruang-pulih:game-sound';
const MASTER_VOLUME = 0.6;

type AudioContextCtor = typeof AudioContext;

/** Soft procedural sounds (no audio files): pond water, distant crickets, and gentle UI effects. */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private stopAmbientFn: (() => void) | null = null;

  /** Must first run inside a user gesture so browsers allow playback. */
  resume() {
    if (!this.ctx) {
      const Ctor: AudioContextCtor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = MASTER_VOLUME;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  startAmbient() {
    if (this.stopAmbientFn || !this.ctx || !this.master) return;
    this.stopAmbientFn = pondAmbience(this.ctx, this.master);
  }

  stopAmbient() {
    this.stopAmbientFn?.();
    this.stopAmbientFn = null;
  }

  play(effect: SoundEffect) {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    if (effect === 'plop') tone(ctx, master, t, { from: 520, to: 160, duration: 0.18, volume: 0.22 });
    if (effect === 'chime-in') chime(ctx, master, t, 523.25);
    if (effect === 'chime-out') chime(ctx, master, t, 392);
    if (effect === 'sparkle') [880, 1174.7, 1568].forEach((f, i) => tone(ctx, master, t + i * 0.09, { from: f, duration: 0.35, volume: 0.07 }));
    if (effect === 'splash') noiseBurst(ctx, master, t);
  }

  close() {
    this.stopAmbient();
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }
}

function tone(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  { from, to = from, duration, volume }: { from: number; to?: number; duration: number; volume: number },
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

function chime(ctx: AudioContext, out: AudioNode, t: number, freq: number) {
  tone(ctx, out, t, { from: freq, duration: 1.8, volume: 0.09 });
  tone(ctx, out, t, { from: freq * 1.5, duration: 1.4, volume: 0.04 });
}

function noiseBuffer(ctx: AudioContext, seconds: number, brown: boolean) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      data[i] = white;
    }
  }
  return buffer;
}

function noiseBurst(ctx: AudioContext, out: AudioNode, t: number) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.4, false);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1400;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  src.connect(filter).connect(gain).connect(out);
  src.start(t);
  src.stop(t + 0.4);
}

/** Gently swelling filtered brown noise (water) plus sparse, quiet cricket chirps. Returns a stop function. */
function pondAmbience(ctx: AudioContext, out: AudioNode) {
  const t = ctx.currentTime;
  const water = ctx.createBufferSource();
  water.buffer = noiseBuffer(ctx, 4, true);
  water.loop = true;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 650;
  const waterGain = ctx.createGain();
  waterGain.gain.setValueAtTime(0, t);
  waterGain.gain.linearRampToValueAtTime(0.1, t + 2.5);
  const swell = ctx.createOscillator();
  swell.frequency.value = 0.12;
  const swellDepth = ctx.createGain();
  swellDepth.gain.value = 0.04;
  swell.connect(swellDepth).connect(waterGain.gain);
  water.connect(lowpass).connect(waterGain).connect(out);
  water.start(t);
  swell.start(t);

  let timer = 0;
  const chirp = () => {
    const now = ctx.currentTime;
    const freq = 4300 + Math.random() * 400;
    for (let k = 0; k < 3; k++) tone(ctx, out, now + k * 0.07, { from: freq, duration: 0.05, volume: 0.012 });
    timer = window.setTimeout(chirp, 1200 + Math.random() * 2800);
  };
  timer = window.setTimeout(chirp, 2000);

  return () => {
    window.clearTimeout(timer);
    const now = ctx.currentTime;
    waterGain.gain.cancelScheduledValues(now);
    waterGain.gain.setValueAtTime(waterGain.gain.value, now);
    waterGain.gain.linearRampToValueAtTime(0, now + 0.8);
    water.stop(now + 0.9);
    swell.stop(now + 0.9);
  };
}

/** Sound on/off is remembered per device; ambience plays only while `ambient` is on and sound is enabled. */
export function useGameSound() {
  const engine = useRef<SoundEngine | null>(null);
  const enabledRef = useRef(true);
  const [enabled, setEnabled] = useState(true);
  const [ambient, setAmbient] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY) !== 'off';
    enabledRef.current = stored;
    setEnabled(stored);
    return () => {
      engine.current?.close();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    if (!engine.current) return;
    if (enabled && ambient) engine.current.startAmbient();
    else engine.current.stopAmbient();
  }, [enabled, ambient]);

  const unlock = useCallback(() => {
    engine.current ??= new SoundEngine();
    engine.current.resume();
  }, []);

  const toggle = useCallback(() => {
    const next = !enabledRef.current;
    enabledRef.current = next;
    window.localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off');
    if (next) {
      engine.current ??= new SoundEngine();
      engine.current.resume();
    }
    setEnabled(next);
  }, []);

  const play = useCallback((effect: SoundEffect) => {
    if (enabledRef.current) engine.current?.play(effect);
  }, []);

  return { enabled, toggle, play, unlock, setAmbient };
}
