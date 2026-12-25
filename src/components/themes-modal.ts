import { t } from "../i18n";
import { getSettings, setTheme, getAvailableThemes } from "../state/settings";
import { getBuiltinTheme, type EditorTheme } from "../themes";

/**
 * View → Themes…: every theme as a small page in its own colours, light ones first, then
 * dark. Clicking a card applies the theme at once; Done (or Esc) closes the gallery.
 */

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The colours a preview needs, as CSS variables scoped to the card. */
function previewVars(theme: EditorTheme): string {
  const c = theme.colors;
  const m = theme.markdown;
  const vars: Record<string, string> = {
    "--tp-bar": c.toolbarBackground,
    "--tp-border": c.toolbarBorder,
    "--tp-page": c.editorBackground,
    "--tp-fg": c.editorForeground,
    "--tp-accent": c.accent,
    "--tp-heading": m.heading ?? c.editorForeground,
    "--tp-strong": m.strong ?? c.editorForeground,
    "--tp-em": m.emphasis ?? c.editorForeground,
    "--tp-quote": m.quote ?? c.editorForeground,
  };
  return Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";");
}

function preview(theme: EditorTheme): string {
  const line = escapeHtml(t("themes.sampleLine"))
    .replace("{bold}", `<b>${escapeHtml(t("themes.sampleBold"))}</b>`)
    .replace("{italic}", `<em>${escapeHtml(t("themes.sampleItalic"))}</em>`);
  return `
    <span class="theme-preview ${theme.type}" style="${escapeHtml(previewVars(theme))}" aria-hidden="true">
      <span class="tp-bar"><i></i><i></i><i></i><span class="tp-accent"></span></span>
      <span class="tp-desk"><span class="tp-page">
        <span class="tp-h">${escapeHtml(t("themes.sampleTitle"))}</span>
        <span class="tp-p">${line}</span>
        <span class="tp-q">${escapeHtml(t("themes.sampleQuote"))}</span>
        <span class="tp-lines"><i></i><i></i></span>
      </span></span>
    </span>`;
}

function card(id: string, name: string, body: string, current: string, extraClass = ""): string {
  const selected = current === id;
  return `
    <button type="button" class="theme-card${extraClass}${selected ? " selected" : ""}" data-theme-id="${escapeHtml(id)}" aria-pressed="${selected}">
      ${body}
      <span class="theme-name">${escapeHtml(name)}${selected ? `<span class="theme-check" aria-hidden="true">✓</span>` : ""}</span>
    </button>`;
}

function render(overlay: HTMLElement): void {
  const settings = getSettings();
  const current = settings.theme;
  const themes = getAvailableThemes();
  const group = (type: "light" | "dark") => themes.filter(x => x.type === type).map(x => card(x.id, x.name, preview(x), current)).join("");
  const system = card(
    "system",
    t("themes.system"),
    `<span class="theme-split">${preview(getBuiltinTheme("light"))}${preview(getBuiltinTheme("dark"))}</span>`,
    current,
    " theme-card-system",
  );
  const overrides = settings.editorBackground !== null || settings.deskBackground !== null;

  overlay.querySelector(".themes-body")!.innerHTML = `
    <div class="themes-grid" role="group" aria-label="${escapeHtml(t("themes.system"))}">${system}</div>
    <h3>${t("themes.light")}</h3>
    <div class="themes-grid" role="group" aria-label="${escapeHtml(t("themes.light"))}">${group("light")}</div>
    <h3>${t("themes.dark")}</h3>
    <div class="themes-grid" role="group" aria-label="${escapeHtml(t("themes.dark"))}">${group("dark")}</div>`;
  const hint = overlay.querySelector<HTMLElement>(".themes-reset-hint")!;
  hint.hidden = !overrides;
}

export function openThemesModal(onChange?: () => void): void {
  document.querySelector(".themes-overlay")?.remove();
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay themes-overlay";
  overlay.innerHTML = `
    <div class="modal themes-modal" role="dialog" aria-labelledby="themes-title">
      <h2 id="themes-title">${t("themes.title")}</h2>
      <p class="settings-hint">${t("themes.intro")}</p>
      <div class="themes-body"></div>
      <p class="settings-hint themes-reset-hint" hidden>${t("themes.resetsColours")}</p>
      <div class="modal-actions">
        <button class="primary" data-action="done">${t("themes.done")}</button>
      </div>
    </div>`;
  render(overlay);

  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    const cardEl = (e.target as HTMLElement).closest?.(".theme-card");
    if (!cardEl || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    // Arrow keys move between cards, in reading order
    e.preventDefault();
    const cards = [...overlay.querySelectorAll<HTMLElement>(".theme-card")];
    const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    cards[Math.min(cards.length - 1, Math.max(0, cards.indexOf(cardEl as HTMLElement) + step))].focus();
  };
  document.addEventListener("keydown", onKey, true);

  overlay.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    if (target === overlay || target.closest('[data-action="done"]')) return close();
    const cardEl = target.closest<HTMLElement>(".theme-card");
    if (!cardEl) return;
    const id = cardEl.dataset.themeId!;
    if (id !== getSettings().theme) {
      setTheme(id);
      onChange?.();
    }
    render(overlay);
    overlay.querySelector<HTMLElement>(`.theme-card[data-theme-id="${id}"]`)?.focus();
  });

  document.body.appendChild(overlay);
  overlay.querySelector<HTMLElement>(".theme-card.selected, .theme-card")?.focus();
}
