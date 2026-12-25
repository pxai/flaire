import { lastDays, summary, treeFor, LINES_PER_TIER, type Day, type Tree } from "../productivity/stats";

/**
 * The Writing Forest: one pine per day for the last two weeks. A pine grows taller the longer
 * you wrote that day and gains a row of branches for every few lines added. Numbers and charts
 * below.
 */

export interface ForestOptions {
  showOnStart: boolean;
  pomodoroMinutes: number;
  onShowOnStartChange(show: boolean): void;
  onStartPomodoro(): void;
  onClose?(): void;
  now?: Date;
}

const DAYS = 14;
let openPage: HTMLElement | null = null;

export function isForestOpen(): boolean {
  return openPage !== null;
}

export function closeForest(): void {
  openPage?.dispatchEvent(new Event("forest-close"));
}

export function openForest(opts: ForestOptions): void {
  closeForest();
  const now = opts.now ?? new Date();
  const days = lastDays(DAYS, now);
  const s = summary(now);

  const page = document.createElement("div");
  page.className = "forest-page";
  page.id = "forest-page";
  page.setAttribute("role", "dialog");
  page.setAttribute("aria-label", "Your writing forest");
  page.innerHTML = `
    <div class="forest-inner">
      <header class="forest-header">
        <div>
          <h1>Your writing forest</h1>
          <p class="forest-lead">One pine a day. It grows taller the longer you write, and gains a row of branches for every ${LINES_PER_TIER} lines you add.</p>
        </div>
        <button class="forest-close" aria-label="Close" title="Close (Esc)">×</button>
      </header>

      <div class="forest-strip">
        ${days.map(d => `
          <figure class="forest-tree" data-date="${d.date}" title="${escapeHtml(treeTitle(d))}">
            ${pineSvg(treeFor(d))}
            <figcaption>${escapeHtml(dayLabel(d.date, now))}</figcaption>
          </figure>`).join("")}
      </div>

      <div class="forest-stats">
        ${tile("Words today", s.today.words, "today-words")}
        ${tile("Minutes today", s.today.minutes, "today-minutes")}
        ${tile("Lines today", s.today.lines, "today-lines")}
        ${tile("Pomodoros today", s.today.pomodoros, "today-pomodoros")}
        ${tile("Day streak", s.streak, "streak")}
        ${tile("Words this week", s.week.words, "week-words")}
        ${tile("Words in total", s.total.words, "total-words", `on ${s.total.days} day${s.total.days === 1 ? "" : "s"}`)}
      </div>

      <div class="forest-charts">
        ${barChart("Words added per day", days, d => d.words, "words", "words")}
        ${barChart("Minutes writing per day", days, d => d.minutes, "minutes", "min")}
      </div>

      <details class="forest-table">
        <summary>Show as a table</summary>
        <table>
          <thead><tr><th>Day</th><th>Words</th><th>Lines</th><th>Minutes</th><th>Pomodoros</th></tr></thead>
          <tbody>${days.slice().reverse().map(d => `
            <tr><td>${escapeHtml(dayLabel(d.date, now, true))}</td><td>${d.words}</td><td>${d.lines}</td><td>${d.minutes}</td><td>${d.pomodoros}</td></tr>`).join("")}
          </tbody>
        </table>
      </details>

      <footer class="forest-footer">
        <label class="settings-inline"><input type="checkbox" class="forest-on-start" ${opts.showOnStart ? "checked" : ""}> Show this page when Flaire first opens each day</label>
        <div class="forest-actions modal-actions">
          <button class="forest-pomodoro">Start a pomodoro (${opts.pomodoroMinutes} min)</button>
          <button class="primary forest-write">Start writing</button>
        </div>
      </footer>
    </div>
    <div class="forest-tooltip" hidden></div>
  `;

  const close = () => {
    if (openPage !== page) return;
    openPage = null;
    document.removeEventListener("keydown", onKey, true);
    page.remove();
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  page.addEventListener("forest-close", close);
  document.addEventListener("keydown", onKey, true);
  page.querySelector(".forest-close")!.addEventListener("click", close);
  page.querySelector(".forest-write")!.addEventListener("click", close);
  page.querySelector(".forest-pomodoro")!.addEventListener("click", () => {
    opts.onStartPomodoro();
    close();
  });
  page.querySelector(".forest-on-start")!.addEventListener("change", e => {
    opts.onShowOnStartChange((e.target as HTMLInputElement).checked);
  });
  wireTooltip(page);

  document.body.appendChild(page);
  openPage = page;
  (page.querySelector(".forest-write") as HTMLElement).focus();
}

function tile(label: string, value: number, key: string, note = ""): string {
  return `
    <div class="forest-tile" data-stat="${key}">
      <div class="forest-tile-value">${value.toLocaleString("en-US")}</div>
      <div class="forest-tile-label">${escapeHtml(label)}${note ? ` <span>${escapeHtml(note)}</span>` : ""}</div>
    </div>`;
}

function parseDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dayLabel(key: string, now: Date, long = false): string {
  const date = parseDate(key);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - date.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1 && long) return "Yesterday";
  if (long) return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return `${date.toLocaleDateString("en-US", { weekday: "short" })} ${date.getDate()}`;
}

function treeTitle(d: Day): string {
  if (d.minutes === 0) return "Nothing written";
  return `${d.minutes} min · ${d.lines} lines · ${d.words} words${d.pomodoros ? ` · ${d.pomodoros} pomodoro${d.pomodoros === 1 ? "" : "s"}` : ""}`;
}

const W = 64;
const H = 140;
const GROUND = H - 14;

/** A simple, round-cornered pine drawn in SVG. */
export function pineSvg(tree: Tree): string {
  const mound = `<ellipse class="pine-ground" cx="${W / 2}" cy="${GROUND + 4}" rx="22" ry="6"/>`;
  if (tree.growth <= 0) {
    return `<svg class="pine" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${mound}
      <circle class="pine-seed" cx="${W / 2}" cy="${GROUND - 1}" r="3"/></svg>`;
  }
  const height = tree.growth * (GROUND - 12);
  const trunkH = Math.max(6, height * 0.16);
  const trunkW = 3 + tree.growth * 4;
  const crownTop = GROUND - height;
  const crownBottom = GROUND - trunkH + 4;
  const n = tree.tiers;
  const overlap = 0.62;
  const tierH = (crownBottom - crownTop) / (1 + (n - 1) * overlap);
  const maxHalf = 8 + tree.growth * 20;
  const tiers: string[] = [];
  for (let i = 0; i < n; i++) {
    const top = crownTop + i * tierH * overlap;
    const bottom = top + tierH;
    const half = maxHalf * (0.42 + 0.58 * ((i + 1) / n));
    const cx = W / 2;
    tiers.push(`<path class="pine-tier ${i % 2 ? "pine-tier-b" : "pine-tier-a"}" d="M${cx} ${top.toFixed(1)} L${(cx + half).toFixed(1)} ${bottom.toFixed(1)} L${(cx - half).toFixed(1)} ${bottom.toFixed(1)} Z"/>`);
  }
  return `<svg class="pine" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${mound}
    <rect class="pine-trunk" x="${(W - trunkW) / 2}" y="${GROUND - trunkH}" width="${trunkW}" height="${trunkH + 2}" rx="1.5"/>
    ${tiers.join("")}</svg>`;
}

/** Bars from the baseline, rounded at the data end, with a hover tooltip and a recessive grid. */
function barChart(title: string, days: Day[], value: (d: Day) => number, key: string, unit: string): string {
  const width = 440;
  const height = 150;
  const left = 32;
  const bottom = 22;
  const plotH = height - bottom - 10;
  const values = days.map(value);
  const max = niceMax(Math.max(...values, 1));
  const step = (width - left) / days.length;
  const barW = Math.max(4, Math.min(18, step - 6));
  const grid = [0, 0.5, 1].map(f => {
    const y = 10 + plotH * (1 - f);
    return `<line class="chart-grid" x1="${left}" x2="${width}" y1="${y}" y2="${y}"/>
      <text class="chart-axis" x="${left - 6}" y="${y + 3}" text-anchor="end">${Math.round(max * f)}</text>`;
  }).join("");
  const bars = days.map((d, i) => {
    const v = values[i];
    const x = left + i * step + (step - barW) / 2;
    const h = v === 0 ? 0 : Math.max(2, (v / max) * plotH);
    const y = 10 + plotH - h;
    const r = Math.min(4, h, barW / 2);
    const path = h === 0 ? "" : `<path class="chart-bar" d="M${x} ${10 + plotH} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + barW - r} Q${x + barW} ${y} ${x + barW} ${y + r} V${10 + plotH} Z"/>`;
    const label = i % 2 === (days.length - 1) % 2
      ? `<text class="chart-axis" x="${x + barW / 2}" y="${height - 6}" text-anchor="middle">${parseDate(d.date).getDate()}</text>` : "";
    const tip = `${dayLabelShort(d.date)}: ${v.toLocaleString("en-US")} ${unit}`;
    return `<g class="chart-col" data-tip="${escapeHtml(tip)}">${path}
      <rect class="chart-hit" x="${left + i * step}" y="10" width="${step}" height="${plotH}"><title>${escapeHtml(tip)}</title></rect>${label}</g>`;
  }).join("");
  return `
    <figure class="forest-chart" data-chart="${key}">
      <figcaption>${escapeHtml(title)}</figcaption>
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(title)}, last ${days.length} days">
        ${grid}<line class="chart-baseline" x1="${left}" x2="${width}" y1="${10 + plotH}" y2="${10 + plotH}"/>${bars}
      </svg>
    </figure>`;
}

function dayLabelShort(key: string): string {
  return parseDate(key).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** A round top for the axis: 1, 2, 5 or 10 times a power of ten. */
export function niceMax(v: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function wireTooltip(page: HTMLElement): void {
  const tip = page.querySelector(".forest-tooltip") as HTMLElement;
  page.querySelectorAll<SVGGElement>(".chart-col").forEach(col => {
    col.addEventListener("mouseenter", () => {
      tip.textContent = col.dataset.tip ?? "";
      tip.hidden = false;
      col.classList.add("hover");
    });
    col.addEventListener("mousemove", e => {
      tip.style.left = `${e.clientX + 12}px`;
      tip.style.top = `${e.clientY - 28}px`;
    });
    col.addEventListener("mouseleave", () => {
      tip.hidden = true;
      col.classList.remove("hover");
    });
  });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
