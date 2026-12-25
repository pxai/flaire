import type { Book } from "./document";
import type { PageSize } from "./pdf";
import type { PdfFontFamily } from "./fonts";
import { exportHtml } from "./html";
import { exportEpub } from "./epub";
import { exportDocx } from "./docx";
import { exportRtf } from "./rtf";
import { exportMobi } from "./mobi";

export type ExportFormat = "pdf" | "epub" | "docx" | "html" | "rtf" | "mobi";

export const FORMATS: { id: ExportFormat; ext: string; mime: string }[] = [
  { id: "pdf", ext: "pdf", mime: "application/pdf" },
  { id: "epub", ext: "epub", mime: "application/epub+zip" },
  { id: "docx", ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  { id: "html", ext: "html", mime: "text/html" },
  { id: "rtf", ext: "rtf", mime: "application/rtf" },
  { id: "mobi", ext: "mobi", mime: "application/x-mobipocket-ebook" },
];

export interface ExportOptions {
  pageSize: PageSize;
  font: PdfFontFamily;
  /** "Contents" in the interface language */
  contentsLabel: string;
}

export interface ExportResult {
  bytes: Uint8Array;
  /** PDF only: characters the font doesn't have */
  missing: number;
}

export async function buildExport(format: ExportFormat, book: Book, options: ExportOptions): Promise<ExportResult> {
  switch (format) {
    case "pdf": {
      // pdf-lib and its font support are big: loaded only when a PDF is made
      const [{ exportPdf }, { loadPdfFonts }] = await Promise.all([import("./pdf"), import("./fonts")]);
      const fonts = await loadPdfFonts(options.font);
      const result = await exportPdf(book, fonts, { pageSize: options.pageSize, contentsLabel: options.contentsLabel });
      return { bytes: result.bytes, missing: result.missing };
    }
    case "epub": return { bytes: exportEpub(book, options.contentsLabel), missing: 0 };
    case "docx": return { bytes: exportDocx(book), missing: 0 };
    case "html": return { bytes: exportHtml(book, options.contentsLabel), missing: 0 };
    case "rtf": return { bytes: exportRtf(book), missing: 0 };
    case "mobi": return { bytes: exportMobi(book, options.contentsLabel), missing: 0 };
  }
}

/** A file name from the book's title. */
export function fileNameFor(title: string, format: ExportFormat): string {
  const ext = FORMATS.find(f => f.id === format)!.ext;
  const safe = title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || "Book";
  return `${safe}.${ext}`;
}
