import { describe, it, expect, beforeEach } from "vitest";
import {
  createTab,
  getTabs,
  getActiveTabId,
  getActiveTab,
  switchTab,
  closeTab,
  updateSavedContent,
  setTabEditorContent,
  setTabFilePath,
  isTabDirty,
  hasAnyTab,
} from "../state/tabs";

describe("tabs state", () => {
  beforeEach(() => {
    // Clear tab state — we need to close all tabs
    const all = getTabs();
    for (const t of [...all]) {
      closeTab(t.id);
    }
  });

  it("starts with no tabs", () => {
    expect(getTabs()).toHaveLength(0);
    expect(hasAnyTab()).toBe(false);
    expect(getActiveTabId()).toBeNull();
  });

  it("creates a tab and sets it active", () => {
    const id = createTab(null, "hello");
    expect(getTabs()).toHaveLength(1);
    expect(getActiveTabId()).toBe(id);
    expect(hasAnyTab()).toBe(true);
  });

  it("creates multiple tabs", () => {
    createTab(null, "one");
    const id2 = createTab(null, "two");
    expect(getTabs()).toHaveLength(2);
    expect(getActiveTabId()).toBe(id2);
  });

  it("switches active tab", () => {
    const id1 = createTab(null, "one");
    createTab(null, "two");
    switchTab(id1);
    expect(getActiveTabId()).toBe(id1);
  });

  it("closeTab removes tab and switches to next", () => {
    const id1 = createTab(null, "one");
    const id2 = createTab(null, "two");
    const id3 = createTab(null, "three");

    closeTab(id2);

    expect(getTabs()).toHaveLength(2);
    const remaining = getTabs().map(t => t.id).sort();
    expect(remaining).toContain(id1);
    expect(remaining).toContain(id3);
    expect(remaining).not.toContain(id2);
  });

  it("closeTab on last active switches to sibling", () => {
    const id1 = createTab(null, "one");
    const id2 = createTab(null, "two");
    switchTab(id1);

    closeTab(id1);

    expect(getActiveTabId()).toBe(id2);
  });

  it("closeTab of only tab sets active to null", () => {
    const id = createTab(null, "one");
    closeTab(id);
    expect(getTabs()).toHaveLength(0);
    expect(getActiveTabId()).toBeNull();
  });

  it("tracks saved vs editor content", () => {
    const id = createTab(null, "initial");
    expect(isTabDirty(id)).toBe(false);

    setTabEditorContent(id, "changed");
    expect(isTabDirty(id)).toBe(true);

    updateSavedContent(id, "changed");
    expect(isTabDirty(id)).toBe(false);
  });

  it("setTabFilePath updates path and title", () => {
    const id = createTab(null, "content");
    setTabFilePath(id, "/docs/chapter.md");

    const tab = getActiveTab();
    expect(tab?.filePath).toBe("/docs/chapter.md");
    expect(tab?.title).toBe("chapter.md");
  });

  it("file tab title comes from file name", () => {
    createTab("/path/to/readme.md", "content");
    const tab = getActiveTab();
    expect(tab?.title).toBe("readme.md");
  });

  it("untitled tabs get sequential names", () => {
    const id1 = createTab(null, "");
    const t1 = getTabs().find(t => t.id === id1);
    const id2 = createTab(null, "");
    const t2 = getTabs().find(t => t.id === id2);

    expect(t1?.title).toMatch(/Untitled-\d+/);
    expect(t2?.title).toMatch(/Untitled-\d+/);
    expect(t1?.title).not.toBe(t2?.title);
  });
});
