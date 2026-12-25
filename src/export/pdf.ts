import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { plain, type Block, type Book, type Inline } from "./document";

/**
 * PDF with the book fonts embedded (only the letters used). Laid out like a printed book:
 * title page, contents with page numbers, each chapter on a new page with its title set
 * lower, justified paragraphs with a first-line indent, page numbers at the foot.
 */

/** Font files per style, each a list of parts (Latin, then Latin Extended) */
export interface PdfFonts {
  regular: Uint8Array[];
  italic: Uint8Array[];
  bold: Uint8Array[];
  boldItalic: Uint8Array[];
}

export type PageSize = "6x9" | "a5" | "a4" | "letter";

export interface PdfOptions {
  pageSize: PageSize;
  /** "Contents" in the interface language */
  contentsLabel?: string;
}

export interface PdfResult {
  bytes: Uint8Array;
  pages: number;
  /** Characters the font doesn't have, shown as "?" */
  missing: number;
}

const SIZES: Record<PageSize, { w: number; h: number; margin: number; size: number }> = {
  "6x9": { w: 432, h: 648, margin: 54, size: 11 },
  a5: { w: 419.53, h: 595.28, margin: 50, size: 10.5 },
  a4: { w: 595.28, h: 841.89, margin: 72, size: 12 },
  letter: { w: 612, h: 792, margin: 72, size: 12 },
};

type StyleKey = "regular" | "italic" | "bold" | "boldItalic";

interface Face { font: PDFFont; chars: Set<number> }

/** A piece of text in one font */
interface Piece { text: string; font: PDFFont; size: number; width: number; strike?: boolean }

/** A word: pieces with no space between them */
interface Word { pieces: Piece[]; width: number; space: number }

interface LineStyle { size: number; italic?: boolean; bold?: boolean; align: "justify" | "left" | "center"; indentLeft: number; indentRight: number; firstLine: number; lineHeight: number; mono?: boolean }

const TEXT = rgb(0.1, 0.1, 0.1);

class Layout {
  doc: PDFDocument;
  faces: Record<StyleKey, Face[]>;
  mono: Face;
  pageW: number; pageH: number; margin: number; size: number;
  page!: PDFPage;
  y = 0;
  missing = 0;
  /** Pages without a number at the foot (title, contents, chapter openings) */
  plainPages = new Set<number>();

  constructor(doc: PDFDocument, faces: Record<StyleKey, Face[]>, mono: Face, size: PageSize) {
    this.doc = doc;
    this.faces = faces;
    this.mono = mono;
    const s = SIZES[size];
    this.pageW = s.w; this.pageH = s.h; this.margin = s.margin; this.size = s.size;
  }

  get top() { return this.pageH - this.margin; }
  get bottom() { return this.margin * 1.15; }
  get width() { return this.pageW - 2 * this.margin; }

  newPage(numbered = true): void {
    this.page = this.doc.addPage([this.pageW, this.pageH]);
    if (!numbered) this.plainPages.add(this.doc.getPageCount() - 1);
    this.y = this.top;
  }

  /** Split text into pieces by which font part has each character. */
  pieces(text: string, style: StyleKey, size: number, mono = false, strike = false): Piece[] {
    const faces = mono ? [this.mono] : this.faces[style];
    const out: Piece[] = [];
    let current: Face | null = null;
    let buf = "";
    const flush = () => {
      if (!buf || !current) return;
      out.push({ text: buf, font: current.font, size, width: current.font.widthOfTextAtSize(buf, size), strike });
      buf = "";
    };
    for (let ch of text) {
      if (ch === "\t") ch = " ";
      const code = ch.codePointAt(0)!;
      let face = faces.find(f => f.chars.has(code));
      if (!face && mono) face = this.faces.regular.find(f => f.chars.has(code));
      if (!face) {
        this.missing++;
        ch = "?";
        face = faces[0];
      }
      if (face !== current) { flush(); current = face; }
      buf += ch;
    }
    flush();
    return out;
  }

  styleOf(r: Inline, line: LineStyle): StyleKey {
    // Inside an italic block (quotes) emphasis turns roman again, as in print
    const italic = line.italic ? !r.italic : !!r.italic;
    const bold = line.bold || !!r.bold;
    return bold && italic ? "boldItalic" : bold ? "bold" : italic ? "italic" : "regular";
  }

  /** Words of a paragraph, plus forced line ends after hard breaks. */
  words(runs: Inline[], line: LineStyle): (Word | "\n")[] {
    const out: (Word | "\n")[] = [];
    let word: Word | null = null;
    const end = (space: number) => {
      if (word && word.pieces.length) { word.space = space; out.push(word); }
      word = null;
    };
    for (const r of runs) {
      if (r.text === "\n") { end(0); out.push("\n"); continue; }
      const style = this.styleOf(r, line);
      const mono = line.mono || !!r.code;
      const size = r.code && !line.mono ? line.size * 0.9 : line.size;
      for (const part of r.text.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          const space = this.pieces(" ", style, size, mono)[0]?.width ?? size * 0.25;
          end(space);
          continue;
        }
        word ??= { pieces: [], width: 0, space: 0 };
        for (const p of this.pieces(part, style, size, mono, !!r.strike)) {
          word.pieces.push(p);
          word.width += p.width;
        }
      }
    }
    end(0);
    return out;
  }

  ensure(height: number): void {
    if (this.y - height < this.bottom) this.newPage();
  }

  /** Lay out a paragraph; returns the lines' count. */
  paragraph(runs: Inline[], line: LineStyle): void {
    const items = this.words(runs, line);
    const lines: { words: Word[]; last: boolean }[] = [];
    let current: Word[] = [];
    let width = 0;
    const maxFor = (n: number) => this.width - line.indentLeft - line.indentRight - (n === 0 ? line.firstLine : 0);
    for (const item of items) {
      if (item === "\n") { lines.push({ words: current, last: true }); current = []; width = 0; continue; }
      const gap = current.length ? current[current.length - 1].space : 0;
      if (current.length && width + gap + item.width > maxFor(lines.length)) {
        lines.push({ words: current, last: false });
        current = [];
        width = 0;
      }
      width += (current.length ? current[current.length - 1].space : 0) + item.width;
      current.push(item);
    }
    if (current.length) lines.push({ words: current, last: true });

    lines.forEach((l, i) => {
      this.ensure(line.lineHeight);
      const max = maxFor(i);
      const natural = l.words.reduce((n, w, j) => n + w.width + (j < l.words.length - 1 ? w.space : 0), 0);
      let x = this.margin + line.indentLeft + (i === 0 ? line.firstLine : 0);
      let extra = 0;
      if (line.align === "center") x += (max - natural) / 2;
      else if (line.align === "justify" && !l.last && l.words.length > 1) extra = (max - natural) / (l.words.length - 1);
      const baseline = this.y - line.size;
      l.words.forEach((w, j) => {
        for (const p of w.pieces) {
          this.page.drawText(p.text, { x, y: baseline, size: p.size, font: p.font, color: TEXT });
          if (p.strike) {
            const mid = baseline + p.size * 0.3;
            this.page.drawLine({ start: { x, y: mid }, end: { x: x + p.width, y: mid }, thickness: p.size / 18, color: TEXT });
          }
          x += p.width;
        }
        if (j < l.words.length - 1) x += w.space + extra;
      });
      this.y -= line.lineHeight;
    });
  }

  body(overrides: Partial<LineStyle> = {}): LineStyle {
    return { size: this.size, align: "justify", indentLeft: 0, indentRight: 0, firstLine: 0, lineHeight: this.size * 1.45, ...overrides };
  }

  blocks(blocks: Block[], ctx: { indent?: number; italic?: boolean; chapterStart?: boolean } = {}): void {
    const indent = ctx.indent ?? 0;
    let first = true;
    blocks.forEach((b, i) => {
      switch (b.kind) {
        case "heading": {
          if (b.level === 1 && ctx.chapterStart && i === 0) {
            // Chapter title: lower on its opening page, centred and larger
            this.y = this.top - this.pageH * 0.14;
            this.paragraph(b.content, this.body({ size: this.size * 1.65, bold: true, align: "center", lineHeight: this.size * 2.2 }));
            this.y -= this.size * 2.4;
          } else {
            const size = this.size * (b.level <= 1 ? 1.4 : b.level === 2 ? 1.2 : 1.05);
            this.y -= this.size * 1.2;
            this.ensure(size * 1.4 + this.size * 1.45 * 3); // keep with the next lines
            this.paragraph(b.content, this.body({ size, bold: true, align: b.level <= 1 ? "center" : "left", lineHeight: size * 1.4, indentLeft: indent }));
            this.y -= this.size * 0.5;
          }
          first = true;
          break;
        }
        case "paragraph":
          this.paragraph(b.content, this.body({ indentLeft: indent, indentRight: ctx.italic ? this.size * 2 : 0, italic: ctx.italic, firstLine: first || ctx.italic ? 0 : this.size * 1.5 }));
          first = false;
          break;
        case "quote":
          this.y -= this.size * 0.5;
          this.blocks(b.blocks, { indent: indent + this.size * 2, italic: !ctx.italic });
          this.y -= this.size * 0.5;
          first = true;
          break;
        case "list": {
          const step = this.size * 1.6;
          this.y -= this.size * 0.3;
          b.items.forEach((item, n) => {
            const label = b.ordered ? `${b.start + n}.` : "•";
            const lineHeight = this.size * 1.45;
            this.ensure(lineHeight);
            const startPage = this.page, startY = this.y;
            this.blocks(item, { indent: indent + step, italic: ctx.italic });
            // The label sits on the item's first line
            const pieces = this.pieces(label, ctx.italic ? "italic" : "regular", this.size);
            const labelWidth = pieces.reduce((s, p) => s + p.width, 0);
            let x = this.margin + indent + step - labelWidth - this.size * 0.5;
            for (const p of pieces) {
              startPage.drawText(p.text, { x, y: startY - this.size, size: p.size, font: p.font, color: TEXT });
              x += p.width;
            }
          });
          this.y -= this.size * 0.3;
          first = true;
          break;
        }
        case "code": {
          const size = this.size * 0.85;
          this.y -= this.size * 0.4;
          for (const lineText of b.text.split("\n")) {
            this.paragraph([{ text: lineText || " " }], this.body({ size, mono: true, align: "left", lineHeight: size * 1.35, indentLeft: indent + this.size }));
          }
          this.y -= this.size * 0.4;
          first = true;
          break;
        }
        case "break":
          this.y -= this.size * 0.6;
          this.paragraph([{ text: "*   *   *" }], this.body({ align: "center" }));
          this.y -= this.size * 0.6;
          first = true;
          break;
      }
    });
  }

  /** Centre a line of text at a given height. */
  centered(text: string, style: StyleKey, size: number, y: number, page = this.page): void {
    const pieces = this.pieces(text, style, size);
    let x = (this.pageW - pieces.reduce((s, p) => s + p.width, 0)) / 2;
    for (const p of pieces) {
      page.drawText(p.text, { x, y, size: p.size, font: p.font, color: TEXT });
      x += p.width;
    }
  }
}

async function embed(doc: PDFDocument, parts: Uint8Array[]): Promise<Face[]> {
  const faces: Face[] = [];
  for (const bytes of parts) {
    const font = await doc.embedFont(bytes, { subset: true });
    faces.push({ font, chars: new Set(font.getCharacterSet()) });
  }
  return faces;
}

export async function exportPdf(book: Book, fonts: PdfFonts, options: PdfOptions, now = new Date()): Promise<PdfResult> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(book.title);
  if (book.author) doc.setAuthor(book.author);
  doc.setLanguage(book.language || "en");
  doc.setCreator("Flaire");
  doc.setProducer("Flaire");
  doc.setCreationDate(now);
  doc.setModificationDate(now);

  const faces: Record<StyleKey, Face[]> = {
    regular: await embed(doc, fonts.regular),
    italic: await embed(doc, fonts.italic),
    bold: await embed(doc, fonts.bold),
    boldItalic: fonts.boldItalic === fonts.bold ? [] : await embed(doc, fonts.boldItalic),
  };
  if (!faces.boldItalic.length) faces.boldItalic = faces.bold;
  const courier = await doc.embedFont(StandardFonts.Courier);
  const mono: Face = { font: courier, chars: new Set(courier.getCharacterSet()) };
  const L = new Layout(doc, faces, mono, options.pageSize);

  // Title page
  L.newPage(false);
  L.y = L.pageH * 0.64;
  L.paragraph([{ text: book.title }], L.body({ size: L.size * 2.3, bold: true, align: "center", lineHeight: L.size * 3 }));
  if (book.author) {
    L.y -= L.size * 1.5;
    L.paragraph([{ text: book.author }], L.body({ size: L.size * 1.3, italic: true, align: "center", lineHeight: L.size * 2 }));
  }

  // Contents: room is kept now, filled in once the chapters' pages are known
  const showContents = book.chapters.length > 1;
  const tocLine = L.size * 1.8;
  const perTocPage = Math.max(1, Math.floor((L.top - L.bottom - L.size * 5) / tocLine));
  const tocPages: PDFPage[] = [];
  if (showContents) {
    for (let i = 0; i < Math.ceil(book.chapters.length / perTocPage); i++) {
      L.newPage(false);
      tocPages.push(L.page);
    }
  }

  const starts: number[] = [];
  for (const chapter of book.chapters) {
    L.newPage(false);
    starts.push(doc.getPageCount());
    const hasTitle = chapter.blocks[0]?.kind === "heading" && chapter.blocks[0].level === 1;
    if (!hasTitle) L.y = L.top - L.pageH * 0.1;
    L.blocks(chapter.blocks, { chapterStart: true });
  }

  if (showContents) {
    const label = options.contentsLabel ?? "Contents";
    book.chapters.forEach((chapter, i) => {
      const page = tocPages[Math.floor(i / perTocPage)];
      const row = i % perTocPage;
      if (row === 0) L.centered(label, "bold", L.size * 1.4, L.top - L.size * 2.5, page);
      const y = L.top - L.size * 5 - row * tocLine;
      const num = L.pieces(String(starts[i]), "regular", L.size);
      const numWidth = num.reduce((s, p) => s + p.width, 0);
      // The title, shortened to fit before the page number
      let title = chapter.title || plain([]);
      const fit = L.width - numWidth - L.size * 2;
      const widthOf = (t: string) => L.pieces(t, "regular", L.size).reduce((s, p) => s + p.width, 0);
      if (widthOf(title) > fit) {
        while (title.length > 1 && widthOf(title + "…") > fit) title = title.slice(0, -1);
        title += "…";
      }
      let x = L.margin;
      for (const p of L.pieces(title, "regular", L.size)) {
        page.drawText(p.text, { x, y, size: p.size, font: p.font, color: TEXT });
        x += p.width;
      }
      let nx = L.pageW - L.margin - numWidth;
      for (const p of num) {
        page.drawText(p.text, { x: nx, y, size: p.size, font: p.font, color: TEXT });
        nx += p.width;
      }
    });
  }

  // Page numbers
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    if (L.plainPages.has(i)) return;
    L.centered(String(i + 1), "regular", L.size * 0.85, L.margin * 0.55, page);
  });

  const bytes = await doc.save();
  return { bytes, pages: pages.length, missing: L.missing };
}
