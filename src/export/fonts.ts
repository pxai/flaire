/**
 * The book fonts for PDF export. These are the same files the app already ships for the
 * editor (src/main.ts imports their CSS), so Vite reuses them and export adds no fonts.
 * Each style comes in two parts: Latin, then Latin Extended (Polish, Czech, Turkish…).
 * There's no bold italic in the app; the PDF uses bold for it.
 * WOFF, not WOFF2: the PDF font library breaks accented letters (composite glyphs) in WOFF2.
 */
import lb400 from "@fontsource/libre-baskerville/files/libre-baskerville-latin-400-normal.woff?url";
import lb400x from "@fontsource/libre-baskerville/files/libre-baskerville-latin-ext-400-normal.woff?url";
import lb400i from "@fontsource/libre-baskerville/files/libre-baskerville-latin-400-italic.woff?url";
import lb400ix from "@fontsource/libre-baskerville/files/libre-baskerville-latin-ext-400-italic.woff?url";
import lb700 from "@fontsource/libre-baskerville/files/libre-baskerville-latin-700-normal.woff?url";
import lb700x from "@fontsource/libre-baskerville/files/libre-baskerville-latin-ext-700-normal.woff?url";
import eb400 from "@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff?url";
import eb400x from "@fontsource/eb-garamond/files/eb-garamond-latin-ext-400-normal.woff?url";
import eb400i from "@fontsource/eb-garamond/files/eb-garamond-latin-400-italic.woff?url";
import eb400ix from "@fontsource/eb-garamond/files/eb-garamond-latin-ext-400-italic.woff?url";
import eb700 from "@fontsource/eb-garamond/files/eb-garamond-latin-700-normal.woff?url";
import eb700x from "@fontsource/eb-garamond/files/eb-garamond-latin-ext-700-normal.woff?url";
import type { PdfFonts } from "./pdf";

export type PdfFontFamily = "libre-baskerville" | "eb-garamond";

const URLS: Record<PdfFontFamily, Record<"regular" | "italic" | "bold", string[]>> = {
  "libre-baskerville": { regular: [lb400, lb400x], italic: [lb400i, lb400ix], bold: [lb700, lb700x] },
  "eb-garamond": { regular: [eb400, eb400x], italic: [eb400i, eb400ix], bold: [eb700, eb700x] },
};

async function bytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load the font ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function loadPdfFonts(family: PdfFontFamily): Promise<PdfFonts> {
  const urls = URLS[family];
  const [regular, italic, bold] = await Promise.all(
    (["regular", "italic", "bold"] as const).map(style => Promise.all(urls[style].map(bytes))));
  return { regular, italic, bold, boldItalic: bold };
}
