import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  recordActivity, recordPomodoro, lastDays, takeDailyGreeting, summary, treeFor, hasActivity, resetStats, reloadStats, dateKey,
} from "../productivity/stats";
import { activityTracker, addedBy, type Added } from "../productivity/activity";
import {
  startPomodoro, stopPomodoro, getPomodoro, formatRemaining, clampMinutes, onPomodoroFinished, resetPomodoro,
} from "../productivity/pomodoro";
import { openForest, closeForest, isForestOpen, pineSvg, niceMax, dayLabel } from "../components/forest-page";

const at = (d: number, h = 10, m = 0) => new Date(2026, 11, d, h, m);

beforeEach(() => {
  localStorage.clear();
  resetStats();
});

describe("writing stats", () => {
  it("counts each minute with typing once, and what was added", () => {
    recordActivity({ lines: 1, words: 3 }, at(25, 10, 0));
    recordActivity({ lines: 0, words: 2 }, new Date(at(25, 10, 0).getTime() + 30000)); // same minute
    recordActivity({ lines: 2, words: 5 }, at(25, 10, 1));
    recordActivity({ lines: 0, words: -4 }, at(25, 10, 7)); // deleting never subtracts
    const today = lastDays(1, at(25))[0];
    expect(today).toEqual({ date: "2026-12-25", minutes: 3, lines: 3, words: 10, pomodoros: 0 });
  });

  it("keeps the stats between sessions", () => {
    recordActivity({ lines: 4, words: 20 }, at(24));
    recordPomodoro(at(24));
    reloadStats();
    expect(lastDays(2, at(25)).map(d => [d.date, d.words, d.pomodoros])).toEqual([["2026-12-24", 20, 1], ["2026-12-25", 0, 0]]);
    expect(hasActivity()).toBe(true);
  });

  it("sums today, the week, the total and the streak", () => {
    for (const d of [20, 22, 23, 24]) recordActivity({ lines: 1, words: 100 }, at(d));
    let s = summary(at(25));
    expect(s.streak).toBe(3); // today hasn't started yet: 22, 23, 24
    expect(s.week.words).toBe(400);
    expect(s.total).toMatchObject({ words: 400, days: 4 });
    recordActivity({ lines: 0, words: 50 }, at(25));
    s = summary(at(25));
    expect(s.streak).toBe(4);
    expect(s.today.words).toBe(50);
    expect(summary(at(27)).streak).toBe(0);
  });

  it("greets once a day", () => {
    expect(takeDailyGreeting(at(25, 9))).toBe(true);
    expect(takeDailyGreeting(at(25, 17))).toBe(false);
    expect(takeDailyGreeting(at(26, 8))).toBe(true);
  });

  it("starts with nothing to show", () => {
    expect(hasActivity()).toBe(false);
    expect(lastDays(14, at(25))).toHaveLength(14);
    expect(dateKey(at(5))).toBe("2026-12-05");
  });
});

describe("trees", () => {
  it("grow with writing time and get branches with added lines", () => {
    expect(treeFor({ minutes: 0, lines: 0, words: 0, pomodoros: 0 })).toEqual({ growth: 0, tiers: 0 });
    const sapling = treeFor({ minutes: 1, lines: 0, words: 3, pomodoros: 0 });
    const half = treeFor({ minutes: 30, lines: 25, words: 400, pomodoros: 1 });
    const full = treeFor({ minutes: 180, lines: 500, words: 9000, pomodoros: 6 });
    expect(sapling.tiers).toBe(1);
    expect(half.growth).toBeGreaterThan(sapling.growth);
    expect(half.tiers).toBe(3);
    expect(full).toEqual({ growth: 1, tiers: 6 });
  });

  it("are drawn with a row of branches per tier", () => {
    expect(pineSvg({ growth: 0, tiers: 0 })).toContain("pine-seed");
    expect(pineSvg({ growth: 0.8, tiers: 4 }).match(/pine-tier /g)).toHaveLength(4);
  });
});

describe("activity tracking in the editor", () => {
  let reports: Added[];
  let view: EditorView;
  beforeEach(() => {
    reports = [];
    view = new EditorView({ state: EditorState.create({ doc: "Hello", extensions: [activityTracker(a => reports.push(a))] }) });
  });
  afterEach(() => view.destroy());

  it("counts lines and words the writer adds", () => {
    view.dispatch({ changes: { from: 5, insert: " world.\nA new line\nand another" }, userEvent: "input.type" });
    expect(reports).toEqual([{ lines: 2, words: 6 }]);
  });

  it("counts a word typed letter by letter once", () => {
    for (const ch of [" ", "w", "o", "r", "l", "d"]) {
      view.dispatch({ changes: { from: view.state.doc.length, insert: ch }, userEvent: "input.type" });
    }
    expect(reports.reduce((n, r) => n + r.words, 0)).toBe(1);
  });

  it("counts deleting as activity, but not loading a file", () => {
    view.dispatch({ changes: { from: 0, to: 5 }, userEvent: "delete.backward" });
    view.dispatch({ changes: { from: 0, insert: "A whole chapter\nloaded from disk" } });
    expect(reports).toEqual([{ lines: 0, words: 0 }]);
  });

  it("measures a replacement by what it gained", () => {
    const state = EditorState.create({ doc: "one two three" });
    const tr = state.update({ changes: { from: 4, to: 7, insert: "2 and 2" } });
    expect(addedBy(tr)).toEqual({ lines: 0, words: 2 });
  });
});

describe("pomodoro", () => {
  let clock = 0;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    clock = 1_000_000;
    resetPomodoro(() => clock);
  });
  afterEach(() => {
    stopPomodoro();
    vi.useRealTimers();
  });

  it("counts down and records a finished pomodoro", () => {
    const finished = vi.fn();
    onPomodoroFinished(finished);
    startPomodoro(25);
    expect(getPomodoro()).toEqual({ running: true, minutes: 25, remaining: 25 * 60000 });
    clock += 60000;
    vi.advanceTimersByTime(1000);
    expect(formatRemaining(getPomodoro().remaining)).toBe("24:00");
    clock += 24 * 60000;
    vi.advanceTimersByTime(1000);
    expect(getPomodoro().running).toBe(false);
    expect(finished).toHaveBeenCalledWith(25);
    expect(summary().today.pomodoros).toBe(1);
  });

  it("can be stopped early without counting", () => {
    startPomodoro(15);
    stopPomodoro();
    expect(getPomodoro().running).toBe(false);
    expect(summary().today.pomodoros).toBe(0);
  });

  it("keeps lengths sensible", () => {
    expect(clampMinutes(0)).toBe(1);
    expect(clampMinutes(500)).toBe(180);
    expect(clampMinutes(NaN)).toBe(25);
    expect(formatRemaining(25 * 60000)).toBe("25:00");
    expect(formatRemaining(61500)).toBe("1:02");
  });
});

describe("Writing Forest page", () => {
  afterEach(() => closeForest());

  it("shows 14 trees, the numbers and two charts, and closes with Esc", () => {
    recordActivity({ lines: 12, words: 345 }, at(25));
    const onClose = vi.fn();
    openForest({ showOnStart: true, pomodoroMinutes: 25, onShowOnStartChange: vi.fn(), onStartPomodoro: vi.fn(), onClose, now: at(25, 18) });
    expect(document.querySelectorAll(".forest-tree")).toHaveLength(14);
    expect(document.querySelector('.forest-tree[data-date="2026-12-25"] figcaption')?.textContent).toBe("Today");
    expect(document.querySelector('[data-stat="today-words"] .forest-tile-value')?.textContent).toBe("345");
    expect(document.querySelectorAll(".forest-chart")).toHaveLength(2);
    expect(document.querySelectorAll(".forest-table tbody tr")).toHaveLength(14);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(isForestOpen()).toBe(false);
    expect(onClose).toHaveBeenCalled();
  });

  it("starts a pomodoro, and remembers whether to show at start", () => {
    const onStart = vi.fn();
    const onShow = vi.fn();
    openForest({ showOnStart: true, pomodoroMinutes: 45, onShowOnStartChange: onShow, onStartPomodoro: onStart });
    const box = document.querySelector(".forest-on-start") as HTMLInputElement;
    box.checked = false;
    box.dispatchEvent(new Event("change"));
    expect(onShow).toHaveBeenCalledWith(false);
    const button = document.querySelector(".forest-pomodoro") as HTMLButtonElement;
    expect(button.textContent).toBe("Start a pomodoro (45 min)");
    button.click();
    expect(onStart).toHaveBeenCalled();
    expect(isForestOpen()).toBe(false);
  });

  it("labels days and rounds chart scales", () => {
    expect(dayLabel("2026-12-24", at(25), true)).toBe("Yesterday");
    expect(dayLabel("2026-12-21", at(25))).toBe("Mon 21");
    expect([niceMax(1), niceMax(37), niceMax(1500), niceMax(100)]).toEqual([1, 50, 2000, 100]);
  });
});
