/**
 * Writing activity per day, kept in this computer's storage: minutes spent writing (a minute
 * counts when you typed in it), lines and words added, and finished pomodoros.
 */

export interface DayStats {
  minutes: number;
  lines: number;
  words: number;
  pomodoros: number;
}

export interface Day extends DayStats {
  date: string; // YYYY-MM-DD, local time
}

interface Stored {
  days: Record<string, DayStats>;
  /** The last minute (ms / 60000) that was counted, so a minute is only counted once */
  lastMinute?: number;
}

const STORAGE_KEY = "flaire-productivity";
const KEEP_DAYS = 400;

let data: Stored = load();
let listeners: Array<() => void> = [];

function load(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Stored;
      if (parsed && typeof parsed.days === "object") return parsed;
    }
  } catch {
    // corrupted: start again
  }
  return { days: {} };
}

function save(): void {
  const keys = Object.keys(data.days).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete data.days[old];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // storage full or unavailable: stats are a nicety
  }
  listeners.forEach(fn => fn());
}

export function dateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayOf(d: Date): DayStats {
  const key = dateKey(d);
  return (data.days[key] ??= { minutes: 0, lines: 0, words: 0, pomodoros: 0 });
}

/** Called when the writer types: counts the minute (once) and what was added. */
export function recordActivity(added: { lines: number; words: number }, now: Date = new Date()): void {
  const day = dayOf(now);
  const minute = Math.floor(now.getTime() / 60000);
  if (data.lastMinute !== minute) {
    data.lastMinute = minute;
    day.minutes += 1;
  }
  day.lines += Math.max(0, added.lines);
  day.words += Math.max(0, added.words);
  save();
}

export function recordPomodoro(now: Date = new Date()): void {
  dayOf(now).pomodoros += 1;
  save();
}

/** The last `count` days, oldest first, including days with nothing written. */
export function lastDays(count: number, now: Date = new Date()): Day[] {
  const days: Day[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = dateKey(d);
    const s = data.days[key];
    days.push({ date: key, minutes: s?.minutes ?? 0, lines: s?.lines ?? 0, words: s?.words ?? 0, pomodoros: s?.pomodoros ?? 0 });
  }
  return days;
}

function active(s: DayStats | undefined): boolean {
  return !!s && (s.minutes > 0 || s.pomodoros > 0);
}

export function hasActivity(): boolean {
  return Object.values(data.days).some(active);
}

export interface Summary {
  today: DayStats;
  /** Days in a row with writing, up to today (or yesterday, if today hasn't started yet) */
  streak: number;
  week: DayStats;
  total: DayStats & { days: number };
}

export function summary(now: Date = new Date()): Summary {
  const sum = (list: DayStats[]) => list.reduce(
    (a, d) => ({ minutes: a.minutes + d.minutes, lines: a.lines + d.lines, words: a.words + d.words, pomodoros: a.pomodoros + d.pomodoros }),
    { minutes: 0, lines: 0, words: 0, pomodoros: 0 },
  );
  const today = lastDays(1, now)[0];
  let streak = 0;
  for (let i = active(data.days[today.date]) ? 0 : 1; ; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    if (!active(data.days[dateKey(d)])) break;
    streak++;
  }
  const all = Object.values(data.days);
  return {
    today: { minutes: today.minutes, lines: today.lines, words: today.words, pomodoros: today.pomodoros },
    streak,
    week: sum(lastDays(7, now)),
    total: { ...sum(all), days: all.filter(active).length },
  };
}

export interface Tree {
  /** 0 = nothing that day (a bare mound), up to 1 = a fully grown pine (an hour of writing) */
  growth: number;
  /** Rows of branches: one more for every 10 lines added, from 1 to 6 */
  tiers: number;
}

export const FULL_GROWN_MINUTES = 60;
export const LINES_PER_TIER = 10;
export const MAX_TIERS = 6;

/** How a day's tree looks: its height comes from writing time, its branches from added lines. */
export function treeFor(day: DayStats): Tree {
  if (day.minutes <= 0) return { growth: 0, tiers: 0 };
  const growth = Math.min(1, 0.25 + 0.75 * (day.minutes / FULL_GROWN_MINUTES));
  const tiers = Math.min(MAX_TIERS, 1 + Math.floor(day.lines / LINES_PER_TIER));
  return { growth, tiers };
}

const SHOWN_KEY = "flaire-forest-shown";

/** The forest greets the writer once a day, on the first start of the day: true if not yet today. */
export function takeDailyGreeting(now: Date = new Date()): boolean {
  const today = dateKey(now);
  try {
    if (localStorage.getItem(SHOWN_KEY) === today) return false;
    localStorage.setItem(SHOWN_KEY, today);
  } catch {
    // no storage: greet anyway
  }
  return true;
}

export function onStatsChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}

/** For tests and the demo */
export function resetStats(seed?: Record<string, DayStats>): void {
  data = { days: { ...seed } };
  save();
}

export function reloadStats(): void {
  data = load();
}
