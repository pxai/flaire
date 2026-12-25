import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { t, tn, formatNumber } from "../i18n";
import { getSettings } from "../state/settings";
import { parseChapter, titleFromFileName, countWords, type Book, type Chapter } from "../export/document";
import { buildExport, fileNameFor, FORMATS, type ExportFormat } from "../export";
import type { BookSource } from "../export/book";
import type { PageSize } from "../export/pdf";
import type { PdfFontFamily } from "../export/fonts";

/**
 * File → Export…: pick the chapters, the format and (for PDF) page size and font, then save.
 * Choices are remembered per book. In the online demo the file downloads instead.
 */

interface Remembered {
  author: string;
  language: string;
  format: ExportFormat;
  pageSize: PageSize;
  font: PdfFontFamily;
  /** Chapters left out, by label */
  excluded: string[];
}

const KEY = (root: string | null) => `flaire-export:${root ?? ""}`;

function remembered(root: string | null): Remembered {
  const spell = getSettings().spellLanguage;
  const defaults: Remembered = { author: "", language: spell, format: "pdf", pageSize: "6x9", font: "libre-baskerville", excluded: [] };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(root)) ?? localStorage.getItem(KEY(null)) ?? "{}");
    return { ...defaults, ...raw, excluded: root && Array.isArray(raw.excluded) ? raw.excluded : [] };
  } catch {
    return defaults;
  }
}

function remember(root: string | null, value: Remembered): void {
  try {
    localStorage.setItem(KEY(root), JSON.stringify(value));
    // The author and format carry over to the next book
    localStorage.setItem(KEY(null), JSON.stringify({ ...value, excluded: [] }));
  } catch {
    // storage full: nothing to remember this time
  }
}

/** Language names in their own language, so they read right in any interface language */
const LANGUAGES: [string, string][] = [
  ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"],
  ["it", "Italiano"], ["pt", "Português"], ["nl", "Nederlands"], ["ca", "Català"], ["eu", "Euskara"], ["gl", "Galego"],
];

const FORMAT_KEYS: Record<ExportFormat, [string, string]> = {
  pdf: ["export.fmtPdf", "export.fmtPdfHint"],
  epub: ["export.fmtEpub", "export.fmtEpubHint"],
  docx: ["export.fmtDocx", "export.fmtDocxHint"],
  html: ["export.fmtHtml", "export.fmtHtmlHint"],
  rtf: ["export.fmtRtf", "export.fmtRtfHint"],
  mobi: ["export.fmtMobi", "export.fmtMobiHint"],
};

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const isDemo = () => document.body.classList.contains("demo");

/** Write the file: a save dialog in the app, a download in the online demo. */
async function saveBytes(bytes: Uint8Array, name: string, format: ExportFormat, dir: string | null): Promise<string | null> {
  const meta = FORMATS.find(f => f.id === format)!;
  if (isDemo()) {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: meta.mime }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return name;
  }
  const chosen = await save({
    defaultPath: dir ? `${dir.replace(/[\\/]+$/, "")}/${name}` : name,
    filters: [{ name: t(FORMAT_KEYS[format][0] as never), extensions: [meta.ext] }],
  });
  const path = typeof chosen === "string" ? chosen : null;
  if (!path) return null;
  const final = path.toLowerCase().endsWith(`.${meta.ext}`) ? path : `${path}.${meta.ext}`;
  await writeFile(final, bytes);
  return final;
}

export interface ExportDone {
  path: string;
  /** Characters missing from the PDF font */
  missing: number;
}

export function openExportModal(source: BookSource, onDone: (result: ExportDone) => void): void {
  document.querySelector(".export-overlay")?.remove();
  const saved = remembered(source.root);
  const chapters: Chapter[] = source.chapters.map(c => parseChapter(c.text, titleFromFileName(c.label)));
  const words = chapters.map(countWords);
  const languages = LANGUAGES.some(([code]) => code === saved.language) ? LANGUAGES : [[saved.language, saved.language] as [string, string], ...LANGUAGES];

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay export-overlay";
  overlay.innerHTML = `
    <div class="modal export-modal" role="dialog" aria-labelledby="export-heading">
      <h2 id="export-heading">${t("export.title")}</h2>
      ${source.chapters.length ? "" : `<p class="settings-hint export-empty">${t("export.nothing")}</p>`}
      <div class="settings-section export-book">
        <label>${t("export.bookTitle")}<input id="export-title" type="text" value="${escapeHtml(source.title)}"></label>
        <label>${t("export.author")}<input id="export-author" type="text" value="${escapeHtml(saved.author)}" placeholder="${escapeHtml(t("export.authorPlaceholder"))}"></label>
        <label>${t("export.language")}<select id="export-language">${languages.map(([code, name]) =>
          `<option value="${escapeHtml(code)}" ${code === saved.language ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select></label>
      </div>

      <div class="settings-section">
        <div class="export-section-head">
          <h3>${t("export.chapters")}</h3>
          <span class="export-summary" aria-live="polite"></span>
          <button type="button" class="export-link" data-select="all">${t("export.all")}</button>
          <button type="button" class="export-link" data-select="none">${t("export.none")}</button>
        </div>
        <div class="export-chapters">
          ${source.chapters.map((c, i) => `
            <label class="export-chapter">
              <input type="checkbox" data-index="${i}" ${saved.excluded.includes(c.label) ? "" : "checked"}>
              <span class="export-chapter-title">${escapeHtml(chapters[i].title)}</span>
              <span class="export-chapter-meta">${escapeHtml(c.label)} · ${tn("export.words", words[i])}</span>
            </label>`).join("")}
        </div>
      </div>

      <div class="settings-section">
        <h3>${t("export.format")}</h3>
        <div class="export-formats" role="radiogroup" aria-label="${escapeHtml(t("export.format"))}">
          ${FORMATS.map(f => `
            <label class="export-format">
              <input type="radio" name="export-format" value="${f.id}" ${f.id === saved.format ? "checked" : ""}>
              <span><strong>${t(FORMAT_KEYS[f.id][0] as never)}</strong><small>${t(FORMAT_KEYS[f.id][1] as never)}</small></span>
            </label>`).join("")}
        </div>
        <div class="export-pdf-options">
          <label>${t("export.pageSize")}<select id="export-page-size">
            ${(["6x9", "a5", "a4", "letter"] as PageSize[]).map(s => `<option value="${s}" ${s === saved.pageSize ? "selected" : ""}>${t(`export.size_${s}` as never)}</option>`).join("")}
          </select></label>
          <label>${t("export.font")}<select id="export-font">
            <option value="libre-baskerville" ${saved.font === "libre-baskerville" ? "selected" : ""}>Libre Baskerville</option>
            <option value="eb-garamond" ${saved.font === "eb-garamond" ? "selected" : ""}>EB Garamond</option>
          </select></label>
        </div>
      </div>

      <p class="export-error" role="alert" hidden></p>
      <div class="modal-actions">
        <button data-action="cancel">${t("export.cancel")}</button>
        <button class="primary" data-action="export">${t(isDemo() ? "export.download" : "export.export")}</button>
      </div>
    </div>`;

  const $ = <T extends HTMLElement>(sel: string) => overlay.querySelector(sel) as T;
  const boxes = [...overlay.querySelectorAll<HTMLInputElement>(".export-chapter input")];
  const exportButton = $<HTMLButtonElement>('[data-action="export"]');
  const format = () => (overlay.querySelector<HTMLInputElement>('input[name="export-format"]:checked')?.value ?? "pdf") as ExportFormat;

  const update = () => {
    const chosen = boxes.filter(b => b.checked).map(b => Number(b.dataset.index));
    const total = chosen.reduce((n, i) => n + words[i], 0);
    $(".export-summary").textContent = t("export.summary", { selected: chosen.length, total: boxes.length, words: formatNumber(total) });
    exportButton.disabled = chosen.length === 0;
    $(".export-pdf-options").hidden = format() !== "pdf";
  };
  boxes.forEach(b => b.addEventListener("change", update));
  overlay.querySelectorAll('input[name="export-format"]').forEach(r => r.addEventListener("change", update));
  overlay.querySelectorAll<HTMLButtonElement>("[data-select]").forEach(btn => btn.addEventListener("click", () => {
    boxes.forEach(b => { b.checked = btn.dataset.select === "all"; });
    update();
  }));

  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !exportButton.classList.contains("busy")) { e.stopPropagation(); close(); }
  };
  document.addEventListener("keydown", onKey, true);
  $('[data-action="cancel"]').addEventListener("click", close);

  exportButton.addEventListener("click", async () => {
    const chosen = boxes.filter(b => b.checked).map(b => Number(b.dataset.index));
    if (!chosen.length) return;
    const choice: Remembered = {
      author: $<HTMLInputElement>("#export-author").value.trim(),
      language: $<HTMLSelectElement>("#export-language").value,
      format: format(),
      pageSize: $<HTMLSelectElement>("#export-page-size").value as PageSize,
      font: $<HTMLSelectElement>("#export-font").value as PdfFontFamily,
      excluded: source.chapters.filter((_, i) => !chosen.includes(i)).map(c => c.label),
    };
    remember(source.root, choice);
    const book: Book = {
      title: $<HTMLInputElement>("#export-title").value.trim() || source.title,
      author: choice.author,
      language: choice.language,
      chapters: chosen.map(i => chapters[i]),
    };
    const error = $<HTMLElement>(".export-error");
    error.hidden = true;
    exportButton.disabled = true;
    exportButton.classList.add("busy");
    exportButton.textContent = t("export.exporting");
    try {
      const result = await buildExport(choice.format, book, { pageSize: choice.pageSize, font: choice.font, contentsLabel: t("export.contents") });
      const path = await saveBytes(result.bytes, fileNameFor(book.title, choice.format), choice.format, source.root);
      if (path) {
        close();
        onDone({ path, missing: result.missing });
        return;
      }
    } catch (e) {
      error.textContent = t("export.error", { error: e instanceof Error ? e.message : String(e) });
      error.hidden = false;
    }
    exportButton.classList.remove("busy");
    exportButton.textContent = t(isDemo() ? "export.download" : "export.export");
    update();
  });

  update();
  document.body.appendChild(overlay);
  ($<HTMLInputElement>("#export-title")).focus();
}
