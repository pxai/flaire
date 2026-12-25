import { MemoryFs } from "./memory-fs";
import { BOOK_DIR, BOOK_FILES, BOOK_FOLDERS, DEMO_ROOT, FIRST_FILE, HISTORY, type HistoryStep } from "./book";
import { stamp } from "../history/service";

/** Where the full app can be downloaded, relative to the demo's page (…/flaire/demo/). */
export const DOWNLOAD_URL = "../#download";

/**
 * Pretend to be Tauri: answer the fs plugin from memory, and the dialog plugin with demo
 * folders, a browser file picker, or a prompt for a file name.
 */
export function installFakeTauri(fs: MemoryFs): void {
  let callback = 0;
  (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
    transformCallback: () => ++callback,
    unregisterCallback: () => {},
    convertFileSrc: (p: string) => p,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    invoke: async (cmd: string, args: any, options?: { headers?: Record<string, string> }) => {
      if (cmd.startsWith("plugin:fs|")) return fs.handle(cmd.slice("plugin:fs|".length), args, options);
      switch (cmd) {
        case "plugin:dialog|open":
          return args?.options?.directory ? DEMO_ROOT : importFile(fs);
        case "plugin:dialog|save":
          return askSavePath();
        case "plugin:event|listen":
          return ++callback;
        case "plugin:event|unlisten":
          return null;
        default:
          throw `The online demo can't do ${cmd}`;
      }
    },
  };
}

/** File → Open: pick a .md or .txt file from the computer and copy it into the demo. */
function importFile(fs: MemoryFs): Promise<string | null> {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".md,.txt";
    input.addEventListener("cancel", () => resolve(null));
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const path = `${DEMO_ROOT}/Imported/${file.name.replace(/[/\\]/g, "-")}`;
      fs.put(path, await file.text());
      resolve(path);
    });
    input.click();
  });
}

/** File → Save As: ask for a name; files go into the demo book. */
function askSavePath(): string | null {
  const name = window.prompt("Save as (in the demo, files are kept until you close this tab):", "Untitled.md");
  if (!name?.trim()) return null;
  const clean = name.trim().replace(/[/\\]/g, "-");
  return `${BOOK_DIR}/${/\.(md|txt)$/i.test(clean) ? clean : `${clean}.md`}`;
}

/** The local date and time of a history step, counted back from `now`. */
export function stepDate(step: HistoryStep, now = new Date()): Date {
  const [h, m] = step.time.split(":").map(Number);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - step.daysAgo, h, m);
}

/** Write the sample book and replay its history into git, with the original dates. */
export async function seedBook(fs: MemoryFs, now = new Date()): Promise<void> {
  for (const folder of BOOK_FOLDERS) fs.mkdir(`${BOOK_DIR}/${folder}`, true);
  try {
    const git = await import("../history/git");
    const { createGitFs } = await import("../history/fs-adapter");
    const repo = { fs: createGitFs(), dir: BOOK_DIR };
    for (const [i, step] of HISTORY.entries()) {
      for (const [path, text] of Object.entries(step.files)) {
        if (text === null) fs.remove(`${BOOK_DIR}/${path}`);
        else fs.put(`${BOOK_DIR}/${path}`, text);
      }
      const when = stepDate(step, now);
      const message = `${stamp(when)} · ${step.action}`;
      if (i === 0) await git.initRepo(repo, message, { timestamp: when.getTime() });
      else await git.commitAll(repo, message, { timestamp: when.getTime() });
    }
  } catch (e) {
    console.error("Could not build the demo book's history:", e);
  }
  // The book as it is now, whatever happened above
  for (const [path, text] of Object.entries(BOOK_FILES)) {
    const full = `${BOOK_DIR}/${path}`;
    if (!fs.exists(full) || fs.readText(full) !== text) fs.put(full, text);
  }
}

function addBanner(): void {
  const banner = document.createElement("div");
  banner.className = "demo-banner";
  banner.setAttribute("role", "note");
  banner.innerHTML = `
    <span><strong>You're trying Flaire in your browser.</strong> Edit, save and explore freely: nothing leaves this tab, and it's all gone when you close it.</span>
    <a class="demo-download" href="${DOWNLOAD_URL}">Download Flaire</a>`;
  document.body.prepend(banner);
  document.body.classList.add("demo");
}

/** Get the page ready for the demo. Call before creating the app. */
export async function startDemo(): Promise<{ initialFile: string }> {
  const fs = new MemoryFs();
  installFakeTauri(fs);
  await seedBook(fs);
  // Open the sample book, whatever folder was open last time (it's gone after a reload)
  localStorage.setItem("flaire-last-folder", BOOK_DIR);
  addBanner();
  (window as unknown as { __demoFs: MemoryFs }).__demoFs = fs;
  return { initialFile: FIRST_FILE };
}
