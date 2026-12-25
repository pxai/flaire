import { SOUND_IDS, type SoundId } from "./voices";
import { MIXES, type MixId } from "./catalog";

/**
 * Which background sounds are on and how loud, kept between sessions (in this computer's
 * storage). Whether they are playing is not kept: sound never starts by itself.
 */

export interface SoundMix {
  /** Sounds that are on, in the order they were turned on */
  active: SoundId[];
  /** Volume of each sound, 0–1 */
  volumes: Record<SoundId, number>;
  /** Volume of everything, 0–1 */
  master: number;
}

export const DEFAULT_VOLUME = 0.6;
const STORE = "flaire.sounds";

function defaults(): SoundMix {
  return {
    active: [],
    volumes: Object.fromEntries(SOUND_IDS.map(id => [id, DEFAULT_VOLUME])) as Record<SoundId, number>,
    master: 0.8,
  };
}

const clamp = (v: unknown, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;

/** A stored mix, with anything unknown or broken replaced by defaults. */
export function normalizeMix(raw: unknown): SoundMix {
  const base = defaults();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<SoundMix>;
  const known = new Set<string>(SOUND_IDS);
  const active = Array.isArray(r.active) ? r.active.filter((id): id is SoundId => known.has(id)) : [];
  for (const id of SOUND_IDS) base.volumes[id] = clamp(r.volumes?.[id], DEFAULT_VOLUME);
  return { active: [...new Set(active)], volumes: base.volumes, master: clamp(r.master, base.master) };
}

function load(): SoundMix {
  try {
    return normalizeMix(JSON.parse(localStorage.getItem(STORE) ?? "null"));
  } catch {
    return defaults();
  }
}

// (After the helpers above: loading uses them)
let mix: SoundMix = load();
let listeners: Array<(mix: SoundMix) => void> = [];

function save(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(mix));
  } catch {
    // storage full or blocked: the mix lasts for this session
  }
  const snapshot = getMix();
  listeners.forEach(fn => fn(snapshot));
}

export function getMix(): SoundMix {
  return { active: [...mix.active], volumes: { ...mix.volumes }, master: mix.master };
}

export function isActive(id: SoundId): boolean {
  return mix.active.includes(id);
}

export function setActive(id: SoundId, on: boolean): void {
  if (on === isActive(id)) return;
  mix.active = on ? [...mix.active, id] : mix.active.filter(x => x !== id);
  save();
}

export function setVolume(id: SoundId, volume: number): void {
  mix.volumes[id] = clamp(volume, mix.volumes[id]);
  save();
}

export function setMaster(volume: number): void {
  mix.master = clamp(volume, mix.master);
  save();
}

export function allOff(): void {
  if (!mix.active.length) return;
  mix.active = [];
  save();
}

/** Turn on a ready-made mix: only its sounds, at its volumes. */
export function applyMix(id: MixId): void {
  const preset = MIXES.find(m => m.id === id);
  if (!preset) return;
  mix.active = Object.keys(preset.sounds) as SoundId[];
  for (const [sound, volume] of Object.entries(preset.sounds)) mix.volumes[sound as SoundId] = volume;
  save();
}

/** The ready-made mix that is on now, if the sounds on are exactly one of them */
export function currentMix(): MixId | null {
  const on = [...mix.active].sort().join();
  return MIXES.find(m => Object.keys(m.sounds).sort().join() === on)?.id ?? null;
}

export function onMixChange(fn: (mix: SoundMix) => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}

/** For tests: forget everything */
export function resetMix(): void {
  mix = defaults();
  listeners = [];
  try { localStorage.removeItem(STORE); } catch { /* ignore */ }
}
