import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { initRepo, commitAll, listHistory, changesIn, readFileAt, repoState, summaryOf, parentOf } from "../history/git";

let dir: string;
const repo = () => ({ fs, dir });
const write = (p: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
  fs.writeFileSync(path.join(dir, p), text);
};

beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "flaire-git-")); });
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("book history", () => {
  it("starts a repository marked as Flaire's, with a first commit", async () => {
    write("Chapters/chapter001.md", "# Chapter 1\n");
    expect(await repoState(repo())).toBe("none");
    await initRepo(repo(), "2026-12-25 10:00 · Started the book");
    expect(await repoState(repo())).toBe("auto");
    expect(fs.readFileSync(path.join(dir, ".gitignore"), "utf8")).toContain(".DS_Store");
    const log = await listHistory(repo());
    expect(log).toHaveLength(1);
    expect(log[0].summary).toBe("Started the book");
    expect(await changesIn(repo(), log[0].oid)).toEqual(expect.arrayContaining([
      { path: "Chapters/chapter001.md", kind: "added" },
      { path: ".gitignore", kind: "added" },
    ]));
  });

  it("commits edits, new files and deletions, and skips when nothing changed", async () => {
    write("Chapters/chapter001.md", "# Chapter 1\n");
    write("Chapters/chapter002.md", "# Chapter 2\n");
    await initRepo(repo(), "start");
    write("Chapters/chapter001.md", "# Chapter 1\n\nIt was a dark night.\n");
    write("Plot/main.md", "# Plot\n");
    fs.rmSync(path.join(dir, "Chapters/chapter002.md"));
    const r = await commitAll(repo(), "2026-12-25 10:05 · Saved Chapters/chapter001.md");
    expect(r?.changes).toEqual(expect.arrayContaining([
      { path: "Chapters/chapter001.md", kind: "modified" },
      { path: "Chapters/chapter002.md", kind: "deleted" },
      { path: "Plot/main.md", kind: "added" },
    ]));
    expect(r?.changes).toHaveLength(3);
    expect(await commitAll(repo(), "again")).toBeNull();

    const [latest, first] = await listHistory(repo());
    expect(await changesIn(repo(), latest.oid)).toEqual(expect.arrayContaining(r!.changes));
    expect(await parentOf(repo(), latest.oid)).toBe(first.oid);
    expect(await readFileAt(repo(), first.oid, "Chapters/chapter002.md")).toBe("# Chapter 2\n");
    expect(await readFileAt(repo(), latest.oid, "Chapters/chapter002.md")).toBeNull();
    expect(await readFileAt(repo(), latest.oid, "Chapters/chapter001.md")).toContain("dark night");
  });

  it("leaves someone else's repository alone until asked", async () => {
    write("a.md", "a");
    await initRepo(repo(), "start");
    fs.writeFileSync(path.join(dir, ".git/config"), fs.readFileSync(path.join(dir, ".git/config"), "utf8").replace(/\[flaire\][^[]*/, ""));
    expect(await repoState(repo())).toBe("external");
  });

  it("strips the date from messages", () => {
    expect(summaryOf("2026-12-25 14:03 · Saved Chapters/a.md\n")).toBe("Saved Chapters/a.md");
    expect(summaryOf("Initial import")).toBe("Initial import");
  });
});
