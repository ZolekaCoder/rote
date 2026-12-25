import { useSyncExternalStore } from "react";

/*
 * Optional, off by default. A stamp landing is a short thud of rubber on paper, synthesised here
 * (no audio files). Every press is slightly different, so the hundredth one still feels like a real stamp
 * rather than a recording. Sound never plays until the person switches it on, and pairs with a tiny vibration
 * where the device has one.
 */

const KEY = "rote.sound";
const listeners = new Set<() => void>();
let on = typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "on";
let ctx: AudioContext | null = null;

export function soundOn() {
  return on;
}
export function setSound(next: boolean) {
  on = next;
  try { localStorage.setItem(KEY, next ? "on" : "off"); } catch { /* private mode: keep it for this visit */ }
  listeners.forEach((l) => l());
  if (next) press("tap");
}
export function useSound(): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => on, () => false);
  return [v, setSound];
}

type Kind = "tap" | "press" | "press-low" | "big";
const SHAPES: Record<Kind, { body: number; click: number; decay: number; gain: number; buzz: number }> = {
  tap: { body: 220, click: 2600, decay: 0.05, gain: 0.25, buzz: 0 },
  press: { body: 120, click: 1600, decay: 0.11, gain: 0.5, buzz: 0 },
  "press-low": { body: 92, click: 1100, decay: 0.13, gain: 0.5, buzz: 0 },
  big: { body: 70, click: 900, decay: 0.24, gain: 0.75, buzz: 12 },
};

export function press(kind: Kind) {
  if (!on || typeof window === "undefined") return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const s = SHAPES[kind];
    const vary = 0.88 + Math.random() * 0.24; // one of countless slightly different presses
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(s.gain, t);
    out.gain.exponentialRampToValueAtTime(0.0001, t + s.decay * 1.6);
    out.connect(ctx.destination);

    // the body: a low thump that drops in pitch as the rubber settles
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(s.body * vary * 1.6, t);
    osc.frequency.exponentialRampToValueAtTime(s.body * vary, t + s.decay);
    const og = ctx.createGain();
    og.gain.setValueAtTime(1, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + s.decay * 1.4);
    osc.connect(og).connect(out);
    osc.start(t);
    osc.stop(t + s.decay * 1.6);

    // the contact: a short burst of filtered noise, paper under rubber
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const n = ctx.createBufferSource();
    n.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = s.click * vary;
    f.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.value = 0.6;
    n.connect(f).connect(ng).connect(out);
    n.start(t);

    if (navigator.vibrate) navigator.vibrate(s.buzz || (kind === "tap" ? 4 : 8));
  } catch {
    /* audio unavailable: the visual press still carries the moment */
  }
}
