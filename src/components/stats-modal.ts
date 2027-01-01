import { t, formatNumber } from "../i18n";
import { modal } from "./explorer-dialogs";
import { collectBook } from "../export/book";
import { parseChapter, titleFromFileName } from "../export/document";
import { textStats, addStats, NO_STATS, type TextStats } from "../utils/text-stats";

/**
 * Tools → Stats…, and the chart button by the book's title: characters, words and
 * paragraphs in the whole book and in each chapter. It counts what File → Export would
 * export: the book's chapters, a plain folder's text files or the file in the active tab,
 * with unsaved changes as they are on screen.
 */

export interface ChapterStats extends TextStats {
  title: string;
  label: string;
}

export interface BookStats {
  title: string;
  isBook: boolean;
  total: TextStats;
  chapters: ChapterStats[];
}

export async function bookStats(): Promise<BookStats> {
  const source = await collectBook();
  const chapters = source.chapters.map(c => ({
    title: parseChapter(c.text, titleFromFileName(c.label)).title,
    label: c.label,
    ...textStats(c.text),
  }));
  const total = chapters.reduce<TextStats>(addStats, NO_STATS);
  return { title: source.title, isBook: source.isBook, total, chapters };
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const cells = (s: TextStats) =>
  `<td>${formatNumber(s.characters)}</td><td>${formatNumber(s.words)}</td><td>${formatNumber(s.paragraphs)}</td>`;

export function statsHtml(stats: BookStats): string {
  const { total, chapters } = stats;
  const tile = (value: number, label: string) =>
    `<div class="stats-tile"><span class="stats-value">${formatNumber(value)}</span><span class="stats-label">${label}</span></div>`;
  const table = chapters.length ? `
      <div class="stats-table-wrap">
        <table class="stats-table" aria-label="${t(stats.isBook ? "stats.perChapter" : "stats.perFile")}">
          <thead><tr>
            <th scope="col">${t(stats.isBook ? "stats.chapter" : "stats.file")}</th>
            <th scope="col">${t("stats.characters")}</th><th scope="col">${t("stats.words")}</th><th scope="col">${t("stats.paragraphs")}</th>
          </tr></thead>
          <tbody>${chapters.map(c => `
            <tr>
              <th scope="row"><span class="stats-chapter-title">${escapeHtml(c.title)}</span><span class="stats-chapter-file">${escapeHtml(c.label)}</span></th>
              ${cells(c)}
            </tr>`).join("")}
          </tbody>
          <tfoot><tr><th scope="row">${t("stats.total")}</th>${cells(total)}</tr></tfoot>
        </table>
      </div>` : `<p class="settings-hint stats-empty">${t("stats.nothing")}</p>`;
  return `
      <h2 id="stats-heading">${t("stats.title", { title: escapeHtml(stats.title) })}</h2>
      <div class="stats-tiles">
        ${tile(total.characters, t("stats.characters"))}
        ${tile(total.words, t("stats.words"))}
        ${tile(total.paragraphs, t("stats.paragraphs"))}
      </div>
      ${table}
      <p class="settings-hint stats-hint">${t("stats.hint")}</p>
      <div class="modal-actions">
        <button class="primary" data-action="close">${t("common.close")}</button>
      </div>`;
}

export async function openStatsModal(): Promise<void> {
  const stats = await bookStats();
  await modal<void>("stats-modal", statsHtml(stats), undefined, (el, close) => {
    el.setAttribute("aria-labelledby", "stats-heading");
    const button = el.querySelector<HTMLButtonElement>("[data-action=close]")!;
    button.addEventListener("click", () => close());
    button.focus();
  });
}
