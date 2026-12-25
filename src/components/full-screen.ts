import { t } from "../i18n";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

/** Full screen mode: only the page and the desk around it, on the whole screen. Esc leaves. */

const BODY_CLASS = "full-screen";
const HINT_MS = 2500;

let active = false;
/** Whether we asked the browser (not Tauri) for full screen, so we know who should undo it. */
let browserFullscreen = false;
let listeners: Array<(on: boolean) => void> = [];
let hintTimer: ReturnType<typeof setTimeout> | null = null;

export function isFullScreen(): boolean {
  return active;
}

export function onFullScreenChange(fn: (on: boolean) => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}

export async function enterFullScreen(): Promise<void> {
  if (active) return;
  active = true;
  document.body.classList.add(BODY_CLASS);
  showHint();
  listeners.forEach(fn => fn(true));
  // Also make the window itself full screen; the mode works without it if that's refused
  try {
    if (isTauri()) {
      await getCurrentWindow().setFullscreen(true);
    } else if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      browserFullscreen = true;
    }
  } catch {
    // e.g. the browser wants a user gesture; the page still fills the window
  }
}

export async function exitFullScreen(): Promise<void> {
  if (!active) return;
  active = false;
  document.body.classList.remove(BODY_CLASS);
  hideHint();
  listeners.forEach(fn => fn(false));
  try {
    if (isTauri()) {
      await getCurrentWindow().setFullscreen(false);
    } else if (browserFullscreen && document.fullscreenElement) {
      await document.exitFullscreen();
    }
  } catch {
    // already out
  }
  browserFullscreen = false;
}

export function toggleFullScreen(): Promise<void> {
  return active ? exitFullScreen() : enterFullScreen();
}

/** True for the shortcuts that toggle full screen: F11, and ⇧⌘F / Ctrl+Shift+F. */
export function isFullScreenShortcut(e: KeyboardEvent): boolean {
  if (e.key === "F11") return true;
  return (e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === "f";
}

function onKeyDown(e: KeyboardEvent): void {
  if (isFullScreenShortcut(e)) {
    e.preventDefault();
    void toggleFullScreen();
    return;
  }
  if (e.key !== "Escape" || !active) return;
  // Esc closes the search panel, a tooltip or a dialog first; only a "free" Esc leaves
  if (e.defaultPrevented || document.querySelector(".modal-overlay")) return;
  e.preventDefault();
  void exitFullScreen();
}

/** The browser leaves full screen on its own when Esc is pressed: follow it. */
function onBrowserFullscreenChange(): void {
  if (!document.fullscreenElement && browserFullscreen) {
    browserFullscreen = false;
    void exitFullScreen();
  }
}

let installed = false;

/** Listen for the shortcuts and Esc, and keep the mode in step with the window. */
export function installFullScreen(): void {
  if (installed) return;
  installed = true;
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("fullscreenchange", onBrowserFullscreenChange);
  if (isTauri()) {
    // Leaving full screen from the window controls (or the system shortcut) leaves the mode too
    const win = getCurrentWindow();
    void win.onResized(async () => {
      if (active && !(await win.isFullscreen().catch(() => true))) void exitFullScreen();
    });
  }
}

function showHint(): void {
  hideHint();
  const hint = document.createElement("div");
  hint.className = "full-screen-hint";
  hint.setAttribute("role", "status");
  hint.textContent = t("fullScreen.hint");
  document.body.appendChild(hint);
  hintTimer = setTimeout(() => {
    hint.classList.add("fading");
    hintTimer = setTimeout(hideHint, 600);
  }, HINT_MS);
}

function hideHint(): void {
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = null;
  document.querySelectorAll(".full-screen-hint").forEach(el => el.remove());
}

/** For tests */
export function resetFullScreen(): void {
  active = false;
  browserFullscreen = false;
  listeners = [];
  hideHint();
  document.body.classList.remove(BODY_CLASS);
}
