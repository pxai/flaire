import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const disk = new Map<string, string>();
const writeTextFile = vi.fn(async (path: string, text: string) => { disk.set(path, text); });
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(async (path: string) => {
    if (!disk.has(path)) throw new Error("No such file or directory (os error 2)");
    return disk.get(path)!;
  }),
  writeTextFile: (path: string, text: string) => writeTextFile(path, text),
}));

import {
  defaultBoard, normalizeBoard, loadBoard, saveBoard, addColumn, renameColumn, removeColumn, moveColumn,
  addCard, updateCard, removeCard, moveCard, nudgeCard, progress, findCard, TASKS_FILE, type Board,
} from "../tasks/board";
import { openTasks, isTasksOpen, closeTasks } from "../components/tasks-board";

const TITLES: [string, string, string] = ["Todo", "Doing", "Done"];
const ROOT = "/books/Storm";
const FILE = `${ROOT}/${TASKS_FILE}`;

const sample = (): Board => ({
  version: 1,
  columns: [
    { id: "todo", title: "Todo", cards: [
      { id: "a", title: "Plan chapter 4", description: "The storm.", checklist: [{ id: "i1", text: "Outline", done: true }, { id: "i2", text: "Draft", done: false }] },
      { id: "b", title: "Map", description: "", checklist: [] },
    ] },
    { id: "doing", title: "Doing", cards: [{ id: "c", title: "Chapter 3", description: "", checklist: [] }] },
    { id: "done", title: "Done", cards: [] },
  ],
});
const titles = (b: Board, col: number) => b.columns[col].cards.map(c => c.id);

describe("the task board model", () => {
  it("starts with three columns", () => {
    const b = defaultBoard(TITLES);
    expect(b.columns.map(c => c.title)).toEqual(TITLES);
    expect(new Set(b.columns.map(c => c.id)).size).toBe(3);
  });

  it("repairs what it reads: bad entries dropped, missing or repeated ids made up", () => {
    const b = normalizeBoard({ columns: [
      { title: "A", cards: [{ id: "x", title: "One", checklist: [{ text: "t", done: "yes" }, { nope: 1 }] }, { id: "x", title: "Two" }, { title: 5 }] },
      { nope: true },
    ] }, TITLES);
    expect(b.columns).toHaveLength(1);
    const [one, two] = b.columns[0].cards;
    expect(b.columns[0].cards).toHaveLength(2);
    expect(one).toMatchObject({ id: "x", title: "One", description: "", checklist: [{ text: "t", done: false }] });
    expect(two.id).not.toBe("x");
    expect(normalizeBoard({ columns: [] }, TITLES).columns.map(c => c.title)).toEqual(TITLES);
    expect(normalizeBoard("garbage", TITLES).columns).toHaveLength(3);
  });

  it("adds, renames, reorders and removes columns, keeping at least one", () => {
    let b = addColumn(sample(), "Ideas");
    expect(b.columns.map(c => c.title)).toEqual(["Todo", "Doing", "Done", "Ideas"]);
    b = renameColumn(b, "doing", "Writing");
    expect(b.columns[1].title).toBe("Writing");
    b = moveColumn(b, "done", -2);
    expect(b.columns.map(c => c.id).slice(0, 3)).toEqual(["done", "todo", "doing"]);
    expect(moveColumn(b, "done", -1)).toBe(b);
    b = removeColumn(b, "todo");
    expect(b.columns.map(c => c.id)).not.toContain("todo");
    const one: Board = { version: 1, columns: [sample().columns[0]] };
    expect(removeColumn(one, "todo")).toBe(one);
  });

  it("adds, edits and removes cards without changing the board it was given", () => {
    const start = sample();
    const { board, card } = addCard(start, "done", "Celebrate");
    expect(titles(board, 2)).toEqual([card.id]);
    expect(titles(start, 2)).toEqual([]);
    const edited = updateCard(board, "a", { title: "Plan chapter four" });
    expect(findCard(edited, "a")!.card.title).toBe("Plan chapter four");
    expect(findCard(board, "a")!.card.title).toBe("Plan chapter 4");
    expect(findCard(removeCard(edited, "a"), "a")).toBeNull();
  });

  it("moves cards between columns and within one", () => {
    let b = moveCard(sample(), "a", "doing", 1);
    expect(titles(b, 0)).toEqual(["b"]);
    expect(titles(b, 1)).toEqual(["c", "a"]);
    b = moveCard(b, "a", "doing", 0);
    expect(titles(b, 1)).toEqual(["a", "c"]);
    b = moveCard(b, "c", "done", 99);
    expect(titles(b, 2)).toEqual(["c"]);
    expect(moveCard(b, "nope", "done", 0)).toBe(b);
  });

  it("nudges cards with the arrow keys", () => {
    let b = nudgeCard(sample(), "b", "up");
    expect(titles(b, 0)).toEqual(["b", "a"]);
    expect(nudgeCard(b, "b", "up")).toBe(b);
    b = nudgeCard(b, "a", "right");
    expect(titles(b, 1)).toEqual(["c", "a"]);
    b = nudgeCard(b, "a", "right");
    expect(titles(b, 2)).toEqual(["a"]);
    expect(nudgeCard(b, "a", "right")).toBe(b);
    expect(titles(nudgeCard(b, "b", "left"), 0)).toEqual(["b"]);
  });

  it("counts checklist progress", () => {
    expect(progress(sample().columns[0].cards[0])).toEqual({ done: 1, total: 2 });
    expect(progress(sample().columns[0].cards[1])).toEqual({ done: 0, total: 0 });
  });
});

describe("storing the board in the book", () => {
  beforeEach(() => { disk.clear(); writeTextFile.mockClear(); });

  it("reads .flaire/tasks.json, or starts a new board", async () => {
    expect((await loadBoard(ROOT, TITLES)).columns.map(c => c.title)).toEqual(TITLES);
    await saveBoard(ROOT, sample());
    expect(JSON.parse(disk.get(FILE)!)).toEqual(sample());
    expect(await loadBoard(ROOT, TITLES)).toEqual(sample());
  });

  it("keeps a damaged file aside instead of losing it", async () => {
    disk.set(FILE, "{ not json");
    const b = await loadBoard(ROOT, TITLES);
    expect(b.columns.map(c => c.title)).toEqual(TITLES);
    expect(disk.get(`${ROOT}/.flaire/tasks.damaged.json`)).toBe("{ not json");
  });
});

describe("the task board page", () => {
  const q = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
  const cardTitles = (col: string) => [...document.querySelectorAll(`[data-column-id="${col}"] .tasks-card-title`)].map(e => e.textContent);
  const saved = async (): Promise<Board> => {
    closeTasks(); // closing saves at once
    await vi.waitFor(() => expect(disk.has(FILE)).toBe(true));
    await new Promise(r => setTimeout(r, 0));
    return JSON.parse(disk.get(FILE)!);
  };
  const open = async (onClose = vi.fn()) => {
    await openTasks({ root: ROOT, bookTitle: "The Storm", onClose });
    return onClose;
  };

  beforeEach(() => {
    disk.clear();
    disk.set(FILE, JSON.stringify(sample()));
  });
  afterEach(() => {
    closeTasks();
    document.querySelectorAll(".modal-overlay").forEach(el => el.remove());
  });

  it("shows the columns and same-size cards with their checklist progress", async () => {
    await open();
    expect(isTasksOpen()).toBe(true);
    expect(q(".tasks-book").textContent).toContain("The Storm");
    expect([...document.querySelectorAll(".tasks-column-title")].map(e => e.textContent)).toEqual(["Todo", "Doing", "Done"]);
    expect(cardTitles("todo")).toEqual(["Plan chapter 4", "Map"]);
    expect(q('[data-card-id="a"] .tasks-card-desc').textContent).toBe("The storm.");
    expect(q('[data-card-id="a"] .tasks-card-check').textContent!.trim()).toBe("1/2");
    expect(q<HTMLElement>('[data-card-id="a"] .tasks-card-bar span').style.width).toBe("50%");
    expect(q('[data-card-id="b"] .tasks-card-foot')).toBeNull();
    expect(q('[data-column-id="todo"] .tasks-count').textContent).toBe("2");
  });

  it("starts a new book with Todo, Doing and Done", async () => {
    disk.clear();
    await open();
    expect([...document.querySelectorAll(".tasks-column-title")].map(e => e.textContent)).toEqual(["Todo", "Doing", "Done"]);
    expect(document.querySelectorAll(".tasks-card")).toHaveLength(0);
  });

  it("adds a card from the column's field and saves it", async () => {
    await open();
    const input = q<HTMLInputElement>('[data-column-id="done"] .tasks-add-card input');
    input.value = "  Send to my editor ";
    input.form!.requestSubmit();
    expect(cardTitles("done")).toEqual(["Send to my editor"]);
    // Focus stays in the field for the next card
    expect(document.activeElement).toBe(q('[data-column-id="done"] .tasks-add-card input'));
    const board = await saved();
    expect(board.columns[2].cards.map(c => c.title)).toEqual(["Send to my editor"]);
  });

  it("renames a column in place; Escape cancels", async () => {
    await open();
    q<HTMLElement>('[data-column-id="doing"] .tasks-column-title').click();
    let input = q<HTMLInputElement>(".tasks-column-rename");
    expect(document.activeElement).toBe(input);
    input.value = "Writing";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(q('[data-column-id="doing"] .tasks-column-title').textContent).toBe("Writing");
    q<HTMLElement>('[data-column-id="doing"] .tasks-column-title').click();
    input = q<HTMLInputElement>(".tasks-column-rename");
    input.value = "Oops";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(q('[data-column-id="doing"] .tasks-column-title').textContent).toBe("Writing");
    expect(isTasksOpen()).toBe(true);
    expect((await saved()).columns[1].title).toBe("Writing");
  });

  it("adds a column, ready to name", async () => {
    await open();
    q<HTMLButtonElement>(".tasks-add-column").click();
    const input = q<HTMLInputElement>(".tasks-column-rename");
    expect(input.value).toBe("New column");
    input.value = "Ideas";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect([...document.querySelectorAll(".tasks-column-title")].map(e => e.textContent)).toEqual(["Todo", "Doing", "Done", "Ideas"]);
  });

  it("moves and deletes columns from their menu, asking first when they hold cards", async () => {
    await open();
    q<HTMLButtonElement>('[data-column-id="done"] .tasks-column-menu').click();
    expect(q<HTMLButtonElement>('[data-column-id="done"] [data-col-action="right"]').disabled).toBe(true);
    q<HTMLButtonElement>('[data-column-id="done"] [data-col-action="left"]').click();
    expect([...document.querySelectorAll(".tasks-column")].map(e => (e as HTMLElement).dataset.columnId)).toEqual(["todo", "done", "doing"]);

    q<HTMLButtonElement>('[data-column-id="todo"] .tasks-column-menu').click();
    q<HTMLButtonElement>('[data-column-id="todo"] [data-col-action="delete"]').click();
    expect(q(".tasks-confirm p").textContent).toBe("Delete “Todo” and its 2 cards?");
    q<HTMLButtonElement>('[data-col-action="delete-no"]').click();
    expect(q('[data-column-id="todo"]')).not.toBeNull();
    q<HTMLButtonElement>('[data-column-id="todo"] .tasks-column-menu').click();
    q<HTMLButtonElement>('[data-column-id="todo"] [data-col-action="delete"]').click();
    q<HTMLButtonElement>('[data-col-action="delete-yes"]').click();
    expect(q('[data-column-id="todo"]')).toBeNull();

    // An empty column goes without asking
    q<HTMLButtonElement>('[data-column-id="done"] .tasks-column-menu').click();
    q<HTMLButtonElement>('[data-column-id="done"] [data-col-action="delete"]').click();
    expect(q('[data-column-id="done"]')).toBeNull();
    // The last column stays
    q<HTMLButtonElement>('[data-column-id="doing"] .tasks-column-menu').click();
    expect(q<HTMLButtonElement>('[data-column-id="doing"] [data-col-action="delete"]').disabled).toBe(true);
  });

  it("moves a focused card with Alt+arrows", async () => {
    await open();
    const card = q<HTMLElement>('[data-card-id="a"]');
    card.focus();
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true }));
    // Sideways, a card keeps its row
    expect(cardTitles("doing")).toEqual(["Plan chapter 4", "Chapter 3"]);
    expect(document.activeElement).toBe(q('[data-card-id="a"]'));
    q<HTMLElement>('[data-card-id="a"]').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", altKey: true, bubbles: true }));
    expect(cardTitles("doing")).toEqual(["Chapter 3", "Plan chapter 4"]);
    // Plain arrows move focus
    q<HTMLElement>('[data-card-id="a"]').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    expect(document.activeElement).toBe(q('[data-card-id="c"]'));
    expect((await saved()).columns[1].cards.map(c => c.id)).toEqual(["c", "a"]);
  });

  it("edits a card: title, description, checklist and column", async () => {
    await open();
    q<HTMLElement>('[data-card-id="a"]').click();
    const editor = q(".task-editor");
    expect(editor).not.toBeNull();
    const title = q<HTMLInputElement>(".task-editor-title");
    expect(title.value).toBe("Plan chapter 4");
    title.value = "Plan chapter four";
    title.dispatchEvent(new Event("input", { bubbles: true }));
    const desc = q<HTMLTextAreaElement>(".task-editor-desc");
    desc.value = "The storm, and what it wants.";
    desc.dispatchEvent(new Event("input", { bubbles: true }));
    // The card behind updates as you type
    expect(q('[data-card-id="a"] .tasks-card-title').textContent).toBe("Plan chapter four");

    expect(q(".task-editor-progress").textContent).toBe("1/2");
    const draft = q<HTMLInputElement>('[data-item-id="i2"] input[type="checkbox"]');
    draft.checked = true;
    draft.dispatchEvent(new Event("change", { bubbles: true }));
    expect(q(".task-editor-progress").textContent).toBe("2/2");
    expect(q('[data-card-id="a"]').classList.contains("complete")).toBe(true);

    const add = q<HTMLInputElement>(".task-editor-add-item input");
    add.value = "Revise";
    add.form!.requestSubmit();
    expect([...document.querySelectorAll<HTMLInputElement>(".task-item-text")].map(i => i.value)).toEqual(["Outline", "Draft", "Revise"]);
    expect(add.value).toBe("");
    q<HTMLButtonElement>('[data-item-id="i1"] .task-item-remove').click();
    expect(document.querySelectorAll(".task-item")).toHaveLength(2);

    const column = q<HTMLSelectElement>(".task-editor-column select");
    column.value = "done";
    column.dispatchEvent(new Event("change", { bubbles: true }));
    q<HTMLButtonElement>(".task-editor-done").click();
    expect(q(".task-editor")).toBeNull();
    expect(cardTitles("done")).toEqual(["Plan chapter four"]);
    expect(document.activeElement).toBe(q('[data-card-id="a"]'));

    const card = (await saved()).columns[2].cards[0];
    expect(card).toMatchObject({ id: "a", title: "Plan chapter four", description: "The storm, and what it wants." });
    expect(card.checklist.map(i => [i.text, i.done])).toEqual([["Draft", true], ["Revise", false]]);
  });

  it("deletes a card after a second click", async () => {
    await open();
    q<HTMLElement>('[data-card-id="b"]').click();
    const del = q<HTMLButtonElement>(".task-editor-delete");
    del.click();
    expect(del.textContent).toBe("Click again to delete");
    expect(q('[data-card-id="b"]')).not.toBeNull();
    del.click();
    expect(q(".task-editor")).toBeNull();
    expect(cardTitles("todo")).toEqual(["Plan chapter 4"]);
  });

  it("Escape closes the card editor first, then the board", async () => {
    const onClose = await open();
    q<HTMLElement>('[data-card-id="b"]').click();
    q(".task-editor-title").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(q(".task-editor")).toBeNull();
    expect(isTasksOpen()).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(isTasksOpen()).toBe(false);
    expect(onClose).toHaveBeenCalled();
  });

  it("says so when the board can't be saved", async () => {
    writeTextFile.mockRejectedValueOnce(new Error("read-only"));
    await open();
    q<HTMLElement>('[data-card-id="b"]').focus();
    q<HTMLElement>('[data-card-id="b"]').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, bubbles: true }));
    await vi.waitFor(() => expect(q(".tasks-status").textContent).toBe("Couldn't save the board: read-only"), { timeout: 2000 });
  });
});
