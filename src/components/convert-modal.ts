import { t } from "../i18n";
import { BOOK_SECTIONS, suggestSection, convertToBook, type ConversionPlan } from "../utils/book-project";
import type { DirEntry } from "../utils/directory-commands";

/**
 * File → Open Folder on a folder that isn't a book: offer to make it one. Flaire adds the
 * book sections and the hidden .flaire folder, and moves the files the writer chooses into
 * the sections. Nothing is deleted. "Open as a plain folder" is remembered for that folder.
 */

const PLAIN_KEY = "flaire-plain-folders";

export type ConvertChoice =
  | { kind: "converted"; moved: { from: string; to: string }[] }
  | { kind: "plain" };

export function isPlainFolder(dir: string): boolean {
  return plainFolders().includes(dir);
}

function plainFolders(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(PLAIN_KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function rememberPlain(dir: string): void {
  const list = plainFolders().filter(d => d !== dir);
  list.push(dir);
  localStorage.setItem(PLAIN_KEY, JSON.stringify(list.slice(-50)));
}

const isText = (name: string) => /\.(md|txt)$/i.test(name);

export function openConvertModal(dir: string, entries: DirEntry[]): Promise<ConvertChoice> {
  return new Promise(resolve => {
    const folder = dir.replace(/\/+$/, "").split("/").pop() || dir;
    const existing = new Set(entries.filter(e => e.isDirectory).map(e => e.name.toLowerCase()));
    const files = entries
      .filter(e => !e.isDirectory && !e.name.startsWith(".") && isText(e.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    // Existing folders with a section's name in another case ("chapters") are used as they are
    const sectionName = (s: string) => entries.find(e => e.isDirectory && e.name.toLowerCase() === s.toLowerCase())?.name ?? s;

    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal convert-modal" role="dialog" aria-labelledby="convert-title">
        <h2 id="convert-title">${t("convert.title", { folder: escapeHtml(folder) })}</h2>
        <p class="settings-hint convert-intro">${t("convert.intro")}</p>

        <div class="settings-section">
          <h3>${t("convert.folders")}</h3>
          <div class="convert-folders">
            ${BOOK_SECTIONS.map(s => {
              const there = existing.has(s.toLowerCase());
              return `<label class="settings-inline">
                <input type="checkbox" data-section="${escapeAttr(s)}" checked ${there ? "disabled" : ""}>
                ${escapeHtml(sectionName(s))}${there ? ` <small>${t("convert.alreadyThere")}</small>` : ""}
              </label>`;
            }).join("")}
          </div>
        </div>

        <div class="settings-section">
          <h3>${t("convert.files")}</h3>
          ${files.length ? `
          <div class="convert-files">
            ${files.map(f => {
              const guess = suggestSection(f.name);
              return `<label class="convert-file">
                <span class="convert-file-name" title="${escapeAttr(f.name)}">${escapeHtml(f.name)}</span>
                <select data-file="${escapeAttr(f.path)}" aria-label="${escapeAttr(t("convert.moveTo", { name: f.name }))}">
                  <option value="">${t("convert.leaveHere")}</option>
                  ${BOOK_SECTIONS.map(s => `<option value="${escapeAttr(sectionName(s))}" ${guess === s ? "selected" : ""}>${escapeHtml(sectionName(s))}</option>`).join("")}
                </select>
              </label>`;
            }).join("")}
          </div>` : `<p class="settings-hint">${t("convert.noFiles")}</p>`}
          <p class="settings-hint">${t("convert.later")}</p>
        </div>

        <p class="convert-error" role="alert" hidden></p>
        <div class="modal-actions">
          <button data-action="plain" class="modal-action-left">${t("convert.plain")}</button>
          <button class="primary" data-action="convert">${t("convert.convert")}</button>
        </div>
      </div>`;

    const finish = (choice: ConvertChoice) => {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      resolve(choice);
    };
    // Esc opens the folder as it is this time, without remembering
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); finish({ kind: "plain" }); }
    };
    document.addEventListener("keydown", onKey, true);

    overlay.querySelector('[data-action="plain"]')!.addEventListener("click", () => {
      rememberPlain(dir);
      finish({ kind: "plain" });
    });

    const convertButton = overlay.querySelector<HTMLButtonElement>('[data-action="convert"]')!;
    convertButton.addEventListener("click", async () => {
      const plan: ConversionPlan = {
        folders: [...overlay.querySelectorAll<HTMLInputElement>("[data-section]")]
          .filter(c => c.checked && !c.disabled)
          .map(c => c.dataset.section!),
        moves: [...overlay.querySelectorAll<HTMLSelectElement>("[data-file]")]
          .filter(s => s.value)
          .map(s => ({ from: s.dataset.file!, folder: s.value })),
      };
      convertButton.disabled = true;
      const result = await convertToBook(dir, plan);
      if (!result.ok) {
        const error = overlay.querySelector<HTMLElement>(".convert-error")!;
        error.textContent = result.error;
        error.hidden = false;
        convertButton.disabled = false;
        return;
      }
      finish({ kind: "converted", moved: result.moved });
    });

    document.body.appendChild(overlay);
    convertButton.focus();
  });
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(str: string): string {
  return escapeHtml(str).replace(/"/g, "&quot;");
}
