import { describe, it, expect, vi } from "vitest";

vi.mock("@tauri-apps/plugin-fs", () => ({
  readDir: vi.fn(),
  mkdir: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
  writeTextFile: vi.fn(),
}));

import { isSidebarOpen, toggleSidebar, getCurrentDir, getEntries, navigateTo } from "../state/sidebar";
import { readDir } from "@tauri-apps/plugin-fs";

describe("sidebar state", () => {
  it("starts closed", () => {
    expect(isSidebarOpen()).toBe(false);
    expect(getCurrentDir()).toBeNull();
    expect(getEntries()).toEqual([]);
  });

  it("toggles open/closed", () => {
    toggleSidebar();
    expect(isSidebarOpen()).toBe(true);
    toggleSidebar();
    expect(isSidebarOpen()).toBe(false);
  });

  it("navigates to a directory", async () => {
    vi.mocked(readDir).mockResolvedValue([
      { name: "file.md", isDirectory: false, isFile: true, isSymlink: false },
    ]);

    await navigateTo("/test/dir");

    expect(getCurrentDir()).toBe("/test/dir");
    expect(getEntries()).toHaveLength(1);
    expect(getEntries()[0].name).toBe("file.md");
  });
});
