import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  installFullScreen, enterFullScreen, exitFullScreen, toggleFullScreen, isFullScreen, onFullScreenChange,
  isFullScreenShortcut, resetFullScreen,
} from "../components/full-screen";

const key = (init: KeyboardEventInit) => new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });

beforeEach(() => {
  resetFullScreen();
  document.body.innerHTML = "";
  installFullScreen();
});
afterEach(() => {
  vi.useRealTimers();
  resetFullScreen();
});

describe("full screen mode", () => {
  it("hides everything but the page, with a hint about Esc", async () => {
    const seen: boolean[] = [];
    onFullScreenChange(on => seen.push(on));
    await enterFullScreen();
    expect(isFullScreen()).toBe(true);
    expect(document.body.classList.contains("full-screen")).toBe(true);
    expect(document.querySelector(".full-screen-hint")?.textContent).toBe("Press Esc to leave full screen");
    await exitFullScreen();
    expect(document.body.classList.contains("full-screen")).toBe(false);
    expect(document.querySelector(".full-screen-hint")).toBeNull();
    expect(seen).toEqual([true, false]);
  });

  it("fades the hint out after a moment", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await enterFullScreen();
    vi.advanceTimersByTime(2600);
    expect(document.querySelector(".full-screen-hint")?.classList.contains("fading")).toBe(true);
    vi.advanceTimersByTime(700);
    expect(document.querySelector(".full-screen-hint")).toBeNull();
    expect(isFullScreen()).toBe(true);
  });

  it("leaves on Esc", async () => {
    await enterFullScreen();
    document.dispatchEvent(key({ key: "Escape" }));
    expect(isFullScreen()).toBe(false);
  });

  it("lets Esc close a search panel or a dialog first", async () => {
    await enterFullScreen();
    // The editor handled Esc (e.g. closing its search panel)
    const handled = key({ key: "Escape" });
    handled.preventDefault();
    document.dispatchEvent(handled);
    expect(isFullScreen()).toBe(true);

    const modal = document.createElement("div");
    modal.className = "modal-overlay";
    document.body.appendChild(modal);
    document.dispatchEvent(key({ key: "Escape" }));
    expect(isFullScreen()).toBe(true);
    modal.remove();
    document.dispatchEvent(key({ key: "Escape" }));
    expect(isFullScreen()).toBe(false);
  });

  it("toggles with F11 and Shift+Cmd/Ctrl+F", async () => {
    document.dispatchEvent(key({ key: "F11" }));
    expect(isFullScreen()).toBe(true);
    document.dispatchEvent(key({ key: "F", metaKey: true, shiftKey: true }));
    expect(isFullScreen()).toBe(false);
    document.dispatchEvent(key({ key: "f", ctrlKey: true, shiftKey: true }));
    expect(isFullScreen()).toBe(true);
    await toggleFullScreen();
    expect(isFullScreen()).toBe(false);

    expect(isFullScreenShortcut(key({ key: "f", metaKey: true }))).toBe(false); // that's Find
    expect(isFullScreenShortcut(key({ key: "Escape" }))).toBe(false);
  });

  it("asks the browser for full screen, and follows it when the browser leaves", async () => {
    let element: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => element });
    document.documentElement.requestFullscreen = vi.fn(async () => { element = document.documentElement; });
    document.exitFullscreen = vi.fn(async () => { element = null; });

    await enterFullScreen();
    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
    // The browser handles Esc itself and only tells us afterwards
    element = null;
    document.dispatchEvent(new Event("fullscreenchange"));
    await Promise.resolve();
    expect(isFullScreen()).toBe(false);

    await enterFullScreen();
    await exitFullScreen();
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it("still works if the browser refuses full screen", async () => {
    document.documentElement.requestFullscreen = vi.fn(async () => { throw new Error("needs a user gesture"); });
    await enterFullScreen();
    expect(isFullScreen()).toBe(true);
  });
});
