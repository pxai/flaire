import { recordPomodoro } from "./stats";

/** A pomodoro: a focused writing session of a set length (25 minutes unless changed). */

export const DEFAULT_POMODORO_MINUTES = 25;

export interface PomodoroState {
  running: boolean;
  /** Length of the session in minutes */
  minutes: number;
  /** Milliseconds left (0 when not running) */
  remaining: number;
}

let endsAt = 0;
let length = DEFAULT_POMODORO_MINUTES;
let timer: ReturnType<typeof setInterval> | null = null;
let listeners: Array<(s: PomodoroState) => void> = [];
let finishedListeners: Array<(minutes: number) => void> = [];
let now: () => number = () => Date.now();

export function getPomodoro(): PomodoroState {
  const running = timer !== null;
  return { running, minutes: length, remaining: running ? Math.max(0, endsAt - now()) : 0 };
}

export function startPomodoro(minutes: number): void {
  stopTimer();
  length = clampMinutes(minutes);
  endsAt = now() + length * 60000;
  timer = setInterval(tick, 1000);
  emit();
}

export function stopPomodoro(): void {
  if (!timer) return;
  stopTimer();
  emit();
}

export function clampMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_POMODORO_MINUTES;
  return Math.min(180, Math.max(1, Math.round(minutes)));
}

/** "24:59" */
export function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function tick(): void {
  if (now() >= endsAt) {
    stopTimer();
    recordPomodoro();
    emit();
    finishedListeners.forEach(fn => fn(length));
    return;
  }
  emit();
}

function stopTimer(): void {
  if (timer) clearInterval(timer);
  timer = null;
}

function emit(): void {
  const s = getPomodoro();
  listeners.forEach(fn => fn(s));
}

export function onPomodoroTick(fn: (s: PomodoroState) => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}

export function onPomodoroFinished(fn: (minutes: number) => void): () => void {
  finishedListeners.push(fn);
  return () => { finishedListeners = finishedListeners.filter(l => l !== fn); };
}

/** A line-drawn tomato in the text colour: shown while a pomodoro runs. */
export const TOMATO_ICON = `<svg class="tomato-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 7.6C5.3 8.4 3 10.9 3 14c0 3.9 4 7 9 7s9-3.1 9-7c0-3.1-2.3-5.6-5.5-6.4"/><path fill="currentColor" d="M12 6.2 13.6 4.8 13.9 7 16.6 7.4 14.2 8.8 15 11 12 9.6 9 11 9.8 8.8 7.4 7.4 10.1 7 10.4 4.8Z"/><path d="M12 6.2V3"/></svg>`;

/** A soft two-note chime; silent where audio isn't available. */
export function chime(): void {
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.25;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
    setTimeout(() => void ctx.close(), 1500);
  } catch {
    // no audio
  }
}

/** For tests */
export function resetPomodoro(clock?: () => number): void {
  stopTimer();
  length = DEFAULT_POMODORO_MINUTES;
  listeners = [];
  finishedListeners = [];
  now = clock ?? (() => Date.now());
}
