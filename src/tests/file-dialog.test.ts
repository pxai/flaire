import { describe, it, expect, vi } from "vitest";

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
}));

import { openFileDialog } from "../utils/file-commands";
import { open } from "@tauri-apps/plugin-dialog";

describe("openFileDialog", () => {
  it("returns selected file path", async () => {
    vi.mocked(open).mockResolvedValue("/test/document.md");
    const result = await openFileDialog();
    expect(result).toBe("/test/document.md");
  });

  it("returns null when user cancels", async () => {
    vi.mocked(open).mockResolvedValue(null);
    const result = await openFileDialog();
    expect(result).toBeNull();
  });

  it("returns null on error", async () => {
    vi.mocked(open).mockRejectedValue(new Error("dialog error"));
    const result = await openFileDialog();
    expect(result).toBeNull();
  });
});
