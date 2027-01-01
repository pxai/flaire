// US-021: a git remote for book projects, set from the bottom of Changes, and Push
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import git from "isomorphic-git";
import { checkRemoteUrl, shortRemote, credentialsFor } from "../history/remote-url";
import { setHistoryFs, commitProject, recordChange, getRemote, setRemote, pushProject, setPushFetch } from "../history/service";
import { renderChangesPanel, setChangesVisible, resetChangesPanel, type ChangesHost } from "../components/changes-panel";
import { setHistoryEnabled, setGitCredentials, getGitCredentials, getSettings, resetSettings } from "../state/settings";

interface GitServer {
  url: string;
  bare: string;
  requests: { method: string; path: string; authorization: string | null }[];
  head(branch?: string): string | null;
  lastMessage(branch?: string): string;
  close(): Promise<void>;
}
const { startGitServer } = createRequire(import.meta.url)("../../e2e/git-server.cjs") as {
  startGitServer(auth?: { username?: string; password?: string }): Promise<GitServer>;
};

let base: string;
let book: string;
let server: GitServer | null = null;

const write = (p: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(book, p)), { recursive: true });
  fs.writeFileSync(path.join(book, p), text);
};
const localHead = () => git.resolveRef({ fs, dir: book, ref: "HEAD" });

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), "flaire-remote-"));
  book = path.join(base, "My Novel");
  fs.mkdirSync(path.join(book, ".flaire"), { recursive: true });
  write("Chapters/chapter001.md", "# Chapter 1\n");
  resetSettings();
  setHistoryFs(fs);
  setHistoryEnabled(true);
  setPushFetch(globalThis.fetch.bind(globalThis) as unknown as Parameters<typeof setPushFetch>[0]);
});

afterEach(async () => {
  await server?.close();
  server = null;
  setPushFetch(null);
  document.querySelector(".modal-overlay")?.remove();
  fs.rmSync(base, { recursive: true, force: true });
});

describe("remote addresses", () => {
  it("accepts https addresses and explains why SSH ones can't be used", () => {
    expect(checkRemoteUrl("https://github.com/me/book.git")).toBe("ok");
    expect(checkRemoteUrl(" http://localhost:3000/book.git ")).toBe("ok");
    expect(checkRemoteUrl("")).toBe("empty");
    expect(checkRemoteUrl("git@github.com:me/book.git")).toBe("ssh");
    expect(checkRemoteUrl("ssh://git@github.com/me/book.git")).toBe("ssh");
    expect(checkRemoteUrl("github.com/me/book")).toBe("invalid");
    expect(checkRemoteUrl("ftp://example.com/book")).toBe("invalid");
  });

  it("shows addresses short, without the scheme, credentials or .git", () => {
    expect(shortRemote("https://github.com/me/book.git")).toBe("github.com/me/book");
    expect(shortRemote("https://me@gitlab.com/me/book/")).toBe("gitlab.com/me/book");
  });

  it("sends a token the way each service expects", () => {
    expect(credentialsFor("https://github.com/me/b.git", { username: "me", token: "secret" })).toEqual({ username: "me", password: "secret" });
    expect(credentialsFor("https://github.com/me/b.git", { username: "", token: "tok" })).toEqual({ username: "tok", password: "x-oauth-basic" });
    expect(credentialsFor("https://gitlab.com/me/b.git", { username: "", token: "tok" })).toEqual({ username: "oauth2", password: "tok" });
    expect(credentialsFor("https://bitbucket.org/me/b.git", { username: "", token: "tok" })).toEqual({ username: "x-token-auth", password: "tok" });
    expect(credentialsFor("https://example.com/b.git", { username: "", token: "" })).toEqual({});
  });

  it("keeps each remote's username and token in the settings, not in the book", () => {
    setGitCredentials("https://example.com/b.git", { username: " me ", token: "tok" });
    expect(getGitCredentials("https://example.com/b.git")).toEqual({ username: "me", token: "tok" });
    expect(getGitCredentials("https://other.com/b.git")).toEqual({ username: "", token: "" });
    setGitCredentials("https://example.com/b.git", null);
    expect(getSettings().gitCredentials).toEqual({});
  });
});

describe("pushing a book's history", () => {
  it("sets, reads and removes the remote in the book's git config", async () => {
    await commitProject(book, "Started the book");
    expect(await getRemote(book)).toBeNull();
    await setRemote(book, "https://example.com/me/book.git");
    expect(await getRemote(book)).toBe("https://example.com/me/book.git");
    expect(fs.readFileSync(path.join(book, ".git/config"), "utf8")).toContain('[remote "origin"]');
    await setRemote(book, "https://example.com/me/other.git");
    expect(await getRemote(book)).toBe("https://example.com/me/other.git");
    await setRemote(book, null);
    expect(await getRemote(book)).toBeNull();
  });

  it("pushes every commit to an empty repository, then only what's new", async () => {
    server = await startGitServer();
    await commitProject(book, "Started the book");
    await setRemote(book, server.url);
    expect(await pushProject(book)).toEqual({ ok: true, branch: "main" });
    expect(server.head()).toBe(await localHead());
    // The branch now follows the remote, as git would set it with `push -u`
    expect(await git.getConfig({ fs, dir: book, path: "branch.main.remote" })).toBe("origin");
    expect(await git.getConfig({ fs, dir: book, path: "branch.main.merge" })).toBe("refs/heads/main");

    write("Chapters/chapter001.md", "# Chapter 1\n\nThe storm came.\n");
    await recordChange(path.join(book, "Chapters/chapter001.md"), "Saved");
    expect((await pushProject(book)).ok).toBe(true);
    expect(server.head()).toBe(await localHead());
    expect(server.lastMessage()).toMatch(/· Saved Chapters\/chapter001\.md$/);
    // The server's copy is a real repository with the book in it
    expect(execFileSync("git", ["show", "main:Chapters/chapter001.md"], { cwd: server.bare }).toString()).toBe("# Chapter 1\n\nThe storm came.\n");
  });

  it("sends the username and token remembered for the remote, and says when they're refused", async () => {
    server = await startGitServer({ username: "writer", password: "s3cret" });
    await commitProject(book, "Started the book");
    await setRemote(book, server.url);

    expect(await pushProject(book)).toMatchObject({ ok: false, reason: "auth" });
    setGitCredentials(server.url, { username: "writer", token: "wrong" });
    expect(await pushProject(book)).toMatchObject({ ok: false, reason: "auth" });
    expect(server.head()).toBeNull();

    setGitCredentials(server.url, { username: "writer", token: "s3cret" });
    expect(await pushProject(book)).toEqual({ ok: true, branch: "main" });
    expect(server.head()).toBe(await localHead());
  });

  it("refuses to overwrite changes on the remote that the book doesn't have", async () => {
    server = await startGitServer();
    // Someone else pushed a different history first
    const other = path.join(base, "other");
    execFileSync("git", ["init", "--quiet", "--initial-branch=main", other]);
    fs.writeFileSync(path.join(other, "notes.md"), "Not this book\n");
    execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@x", "add", "."], { cwd: other });
    execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@x", "commit", "--quiet", "-m", "Other"], { cwd: other });
    execFileSync("git", ["push", "--quiet", server.bare, "main"], { cwd: other });
    const theirs = server.head();

    await commitProject(book, "Started the book");
    await setRemote(book, server.url);
    expect(await pushProject(book)).toMatchObject({ ok: false, reason: "rejected" });
    expect(server.head()).toBe(theirs);
  });

  it("tells a missing repository from an unreachable server", async () => {
    server = await startGitServer();
    await commitProject(book, "Started the book");
    await setRemote(book, server.url.replace("book.git", "missing.git"));
    expect(await pushProject(book)).toMatchObject({ ok: false, reason: "not-found" });

    const closed = server.url.replace(/:\d+\//, ":9/");
    await setRemote(book, closed);
    expect(await pushProject(book)).toMatchObject({ ok: false, reason: "network" });
  });

  it("does nothing without a remote", async () => {
    await commitProject(book, "Started the book");
    expect(await pushProject(book)).toMatchObject({ ok: false });
  });
});

describe("the remote bar in Changes", () => {
  let el: HTMLElement;
  let messages: [string, boolean][];

  async function until(check: () => unknown, ms = 5000): Promise<void> {
    const start = Date.now();
    while (!check()) {
      if (Date.now() - start > ms) throw new Error("timed out: " + document.body.textContent);
      await new Promise(r => setTimeout(r, 10));
    }
  }
  const click = (sel: string) => (document.querySelector(sel) as HTMLElement).click();
  const type = (sel: string, value: string) => { (document.querySelector(sel) as HTMLInputElement).value = value; };

  beforeEach(() => {
    resetChangesPanel();
    document.body.innerHTML = "";
    el = document.createElement("div");
    document.body.appendChild(el);
    messages = [];
    const host: ChangesHost = {
      getFolder: () => book,
      applyText: async () => false,
      recoverFile: async () => null,
      openSettings: () => {},
      notify: (m, isError) => messages.push([m, !!isError]),
    };
    renderChangesPanel(el, host);
  });

  it("sets a remote from the bottom of Changes, then pushes to it", async () => {
    server = await startGitServer({ username: "writer", password: "tok" });
    await commitProject(book, "Started the book");
    setChangesVisible(true);
    await until(() => el.querySelector(".changes-remote"));
    expect(el.querySelector(".changes-remote-url")?.textContent).toBe("No remote");
    expect((el.querySelector(".changes-push") as HTMLButtonElement).disabled).toBe(true);

    // An SSH address is explained, not saved
    click('[data-changes-action="remote"]');
    await until(() => document.querySelector(".remote-dialog"));
    expect(document.querySelector(".remote-dialog h2")?.textContent).toBe("Remote repository");
    expect(document.querySelector('.remote-dialog [data-action="remove"]')).toBeNull();
    type("#remote-url", "git@github.com:me/book.git");
    click('.remote-dialog [data-action="save"]');
    expect(document.querySelector(".remote-error")?.textContent).toMatch(/SSH addresses .* can't be used/);

    type("#remote-url", server.url);
    type("#remote-username", "writer");
    type("#remote-token", "tok");
    click('.remote-dialog [data-action="save"]');
    await until(() => !document.querySelector(".remote-dialog") && el.querySelector(".changes-remote-url")?.textContent !== "No remote");
    expect(el.querySelector(".changes-remote-url")?.textContent).toBe(shortRemote(server.url));
    expect(messages[messages.length - 1]).toEqual([`Remote set to ${shortRemote(server.url)}`, false]);
    expect(await getRemote(book)).toBe(server.url);
    expect(getGitCredentials(server.url)).toEqual({ username: "writer", token: "tok" });
    expect(fs.readFileSync(path.join(book, ".git/config"), "utf8")).not.toContain("tok");

    const push = el.querySelector(".changes-push") as HTMLButtonElement;
    expect(push.disabled).toBe(false);
    push.click();
    await until(() => messages.some(([m]) => m.startsWith("Pushed")));
    expect(messages[messages.length - 1]).toEqual([`Pushed the history to ${shortRemote(server.url)}`, false]);
    expect(server.head()).toBe(await localHead());
    expect(el.querySelector(".changes-push")?.textContent).toBe("Push");
  });

  it("shows why a push failed, and can remove the remote", async () => {
    server = await startGitServer({ username: "writer", password: "tok" });
    await commitProject(book, "Started the book");
    await setRemote(book, server.url);
    setChangesVisible(true);
    await until(() => el.querySelector(".changes-push:not([disabled])"));

    click(".changes-push");
    await until(() => messages.length);
    expect(messages[0]).toEqual([`${shortRemote(server.url)} refused the username or token. Check them in the remote settings.`, true]);

    click('[data-changes-action="remote"]');
    await until(() => document.querySelector(".remote-dialog"));
    expect((document.querySelector("#remote-url") as HTMLInputElement).value).toBe(server.url);
    click('.remote-dialog [data-action="remove"]');
    await until(() => el.querySelector(".changes-remote-url")?.textContent === "No remote");
    expect(await getRemote(book)).toBeNull();
    expect(messages[messages.length - 1]).toEqual(["Remote removed", false]);
  });

  it("isn't shown before the book has a history", async () => {
    setChangesVisible(true);
    await until(() => el.querySelector(".changes-empty"));
    expect(el.querySelector(".changes-remote")).toBeNull();
  });
});
