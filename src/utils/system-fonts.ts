import { invoke, isTauri } from "@tauri-apps/api/core";

/**
 * Font families installed on this computer, for the Appearance dialog. The desktop app asks
 * the Rust side, which reads the system font folders. In a browser (the online demo) we can
 * only test a list of common fonts, by measuring text drawn with each one.
 */
let cached: Promise<string[]> | null = null;

export function listSystemFonts(): Promise<string[]> {
  cached ??= load();
  return cached;
}

/** For tests. */
export function resetSystemFontsCache(): void {
  cached = null;
}

async function load(): Promise<string[]> {
  if (isTauri()) {
    try {
      const names = await invoke<string[]>("list_system_fonts");
      if (Array.isArray(names) && names.length) return names;
    } catch {
      // The demo's fake Tauri, or an older app: fall back to testing common fonts
    }
  }
  return probeFonts(COMMON_FONTS);
}

export const COMMON_FONTS = [
  "American Typewriter", "Arial", "Avenir", "Avenir Next", "Bahnschrift", "Baskerville", "Book Antiqua",
  "Bookman Old Style", "Calibri", "Cambria", "Candara", "Cantarell", "Century Schoolbook", "Charter", "Cochin",
  "Consolas", "Constantia", "Courier New", "Courier Prime", "Crimson Text", "DejaVu Sans", "DejaVu Serif",
  "Didot", "Futura", "Garamond", "Georgia", "Gill Sans", "Helvetica", "Helvetica Neue", "Hoefler Text",
  "Iowan Old Style", "Liberation Sans", "Liberation Serif", "Literata", "Lora", "Lucida Grande", "Menlo",
  "Merriweather", "Monaco", "Noto Sans", "Noto Serif", "Optima", "Palatino", "Palatino Linotype", "Segoe UI",
  "Sitka Text", "Source Serif Pro", "Times New Roman", "Trebuchet MS", "Ubuntu", "Verdana",
];

/** Fonts from `names` that change the width of a test string compared with the generic families. */
export function probeFonts(names: string[]): string[] {
  const ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext?.("2d");
  if (!ctx) return [];
  const sample = "mmmmmmmmmmlliWW@#0 The quick brown fox";
  const width = (family: string) => {
    ctx.font = `72px ${family}`;
    return ctx.measureText(sample).width;
  };
  const bases = ["monospace", "serif", "sans-serif"];
  const baseWidths = bases.map(width);
  return names.filter(name => bases.some((base, i) => width(`"${name}", ${base}`) !== baseWidths[i]));
}
