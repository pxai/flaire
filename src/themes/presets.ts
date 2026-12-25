export interface Preset {
  id: string;
  label: string;
  value: string;
}

export const FONT_FAMILIES: Preset[] = [
  { id: "libre-baskerville", label: "Libre Baskerville", value: "'Libre Baskerville','EB Garamond', serif" },
  { id: "eb-garamond", label: "EB Garamond", value: "'EB Garamond','Libre Baskerville', serif" },
  { id: "georgia", label: "Georgia", value: "Georgia, 'Times New Roman', serif" },
  { id: "sans", label: "Sans-serif", value: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
  { id: "mono", label: "Monospace", value: "'SF Mono', 'Fira Code', 'Fira Mono', monospace" },
];

export const BACKGROUNDS: Preset[] = [
  { id: "ivory", label: "Ivory", value: "#fffff0" },
  { id: "white", label: "White", value: "#ffffff" },
  { id: "paper", label: "Paper", value: "#f8f5ec" },
  { id: "sepia", label: "Sepia", value: "#f4ecd8" },
  { id: "mint", label: "Mint", value: "#eef6ee" },
  { id: "charcoal", label: "Charcoal", value: "#1c1c1c" },
];

export const MIN_FONT_SIZE = 10;
export const MAX_FONT_SIZE = 48;

export const MIN_PAGE_WIDTH = 30;
export const MAX_PAGE_WIDTH = 100;
export const DEFAULT_PAGE_WIDTH = 70;
export const PAGE_WIDTHS: number[] = [50, 60, 70, 80, 90, 100];

/** Colours for around the page (the desk); null in settings = a shade of the page colour. */
export const DESK_BACKGROUNDS: Preset[] = [
  { id: "linen", label: "Linen", value: "#e8e2d0" },
  { id: "stone", label: "Stone", value: "#d8d6cf" },
  { id: "sage", label: "Sage", value: "#d9e2d3" },
  { id: "sky", label: "Sky", value: "#d8e2ec" },
  { id: "slate", label: "Slate", value: "#3b4048" },
  { id: "night", label: "Night", value: "#111214" },
];

/** A CSS font-family value for a font installed on the computer. */
export function systemFontValue(name: string): string {
  return `"${name.replace(/["\\]/g, "")}", serif`;
}
