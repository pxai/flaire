import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";

/**
 * The book's task board: columns of cards, each with a title, a description and a checklist.
 * Kept in the book's `.flaire/tasks.json`, so it travels with the book (and its history).
 * All changes go through the functions below, which never mutate the board they're given.
 */

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Card {
  id: string;
  title: string;
  description: string;
  checklist: ChecklistItem[];
}

export interface Column {
  id: string;
  title: string;
  cards: Card[];
}

export interface Board {
  version: 1;
  columns: Column[];
}

export const TASKS_FILE = ".flaire/tasks.json";

let counter = 0;
export function newId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** A new board: the three usual columns, named in the interface language. */
export function defaultBoard(titles: [string, string, string]): Board {
  return { version: 1, columns: titles.map(title => ({ id: newId("col"), title, cards: [] })) };
}

const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});

/** Whatever the file holds, a board that works: missing ids are made up, bad entries dropped. */
export function normalizeBoard(raw: unknown, fallbackTitles: [string, string, string]): Board {
  const columns = asArray(obj(raw).columns).map(c => obj(c)).filter(c => typeof c.title === "string");
  if (!columns.length) return defaultBoard(fallbackTitles);
  const seen = new Set<string>();
  const id = (v: unknown, prefix: string) => {
    let s = str(v);
    if (!s || seen.has(s)) s = newId(prefix);
    seen.add(s);
    return s;
  };
  return {
    version: 1,
    columns: columns.map(c => ({
      id: id(c.id, "col"),
      title: str(c.title),
      cards: asArray(c.cards).map(k => obj(k)).filter(k => typeof k.title === "string").map(k => ({
        id: id(k.id, "card"),
        title: str(k.title),
        description: str(k.description),
        checklist: asArray(k.checklist).map(i => obj(i)).filter(i => typeof i.text === "string").map(i => ({
          id: id(i.id, "item"),
          text: str(i.text),
          done: i.done === true,
        })),
      })),
    })),
  };
}

export async function loadBoard(root: string, fallbackTitles: [string, string, string]): Promise<Board> {
  let text: string;
  try {
    text = await readTextFile(`${root}/${TASKS_FILE}`);
  } catch {
    return defaultBoard(fallbackTitles); // no board yet
  }
  try {
    return normalizeBoard(JSON.parse(text), fallbackTitles);
  } catch {
    // A damaged file is kept aside rather than overwritten
    await writeTextFile(`${root}/.flaire/tasks.damaged.json`, text).catch(() => {});
    return defaultBoard(fallbackTitles);
  }
}

export async function saveBoard(root: string, board: Board): Promise<void> {
  await writeTextFile(`${root}/${TASKS_FILE}`, JSON.stringify(board, null, 2) + "\n");
}

// ── Changes ──

const mapColumns = (board: Board, fn: (c: Column, i: number) => Column | null): Board => ({
  ...board,
  columns: board.columns.map(fn).filter((c): c is Column => c !== null),
});

export function findCard(board: Board, cardId: string): { column: Column; card: Card; index: number } | null {
  for (const column of board.columns) {
    const index = column.cards.findIndex(c => c.id === cardId);
    if (index >= 0) return { column, card: column.cards[index], index };
  }
  return null;
}

export function addColumn(board: Board, title: string): Board {
  return { ...board, columns: [...board.columns, { id: newId("col"), title, cards: [] }] };
}

export function renameColumn(board: Board, columnId: string, title: string): Board {
  return mapColumns(board, c => (c.id === columnId ? { ...c, title } : c));
}

/** The last column can't go: a board always has somewhere to put a card. */
export function removeColumn(board: Board, columnId: string): Board {
  if (board.columns.length <= 1) return board;
  return mapColumns(board, c => (c.id === columnId ? null : c));
}

export function moveColumn(board: Board, columnId: string, delta: number): Board {
  const from = board.columns.findIndex(c => c.id === columnId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= board.columns.length) return board;
  const columns = [...board.columns];
  const [moved] = columns.splice(from, 1);
  columns.splice(to, 0, moved);
  return { ...board, columns };
}

export function addCard(board: Board, columnId: string, title: string): { board: Board; card: Card } {
  const card: Card = { id: newId("card"), title, description: "", checklist: [] };
  return { board: mapColumns(board, c => (c.id === columnId ? { ...c, cards: [...c.cards, card] } : c)), card };
}

export function updateCard(board: Board, cardId: string, change: Partial<Omit<Card, "id">>): Board {
  return mapColumns(board, c =>
    c.cards.some(k => k.id === cardId) ? { ...c, cards: c.cards.map(k => (k.id === cardId ? { ...k, ...change } : k)) } : c);
}

export function removeCard(board: Board, cardId: string): Board {
  return mapColumns(board, c => (c.cards.some(k => k.id === cardId) ? { ...c, cards: c.cards.filter(k => k.id !== cardId) } : c));
}

/** Put a card in a column at a position (clamped); the position counts the column without it. */
export function moveCard(board: Board, cardId: string, toColumnId: string, toIndex: number): Board {
  const found = findCard(board, cardId);
  if (!found || !board.columns.some(c => c.id === toColumnId)) return board;
  const without = removeCard(board, cardId);
  return mapColumns(without, c => {
    if (c.id !== toColumnId) return c;
    const cards = [...c.cards];
    cards.splice(Math.max(0, Math.min(toIndex, cards.length)), 0, found.card);
    return { ...c, cards };
  });
}

/** Alt+arrows on a card: up/down within the column, left/right to the neighbouring column. */
export function nudgeCard(board: Board, cardId: string, direction: "up" | "down" | "left" | "right"): Board {
  const found = findCard(board, cardId);
  if (!found) return board;
  if (direction === "up" || direction === "down") {
    const to = found.index + (direction === "up" ? -1 : 1);
    if (to < 0 || to >= found.column.cards.length) return board;
    return moveCard(board, cardId, found.column.id, to);
  }
  const col = board.columns.findIndex(c => c.id === found.column.id) + (direction === "left" ? -1 : 1);
  if (col < 0 || col >= board.columns.length) return board;
  const target = board.columns[col];
  return moveCard(board, cardId, target.id, Math.min(found.index, target.cards.length));
}

export function progress(card: Card): { done: number; total: number } {
  return { done: card.checklist.filter(i => i.done).length, total: card.checklist.length };
}
