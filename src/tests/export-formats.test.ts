import { describe, it, expect } from "vitest";
import fs from "fs";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import { parseChapter, titleFromFileName, countWords, plain, type Book } from "../export/document";
import { exportHtml, inlineHtml } from "../export/html";
import { exportEpub } from "../export/epub";
import { exportDocx } from "../export/docx";
import { exportRtf, rtfText } from "../export/rtf";
import { exportMobi, mobiHtml, textRecords } from "../export/mobi";
import { exportPdf, type PdfFonts } from "../export/pdf";
import { fileNameFor } from "../export";

const SAMPLE = [
  "# Chapter 1 — The Light",
  "",
  "The **storm** came at *dusk*, with `code`, ~~gone~~ and a [link](https://example.com).",
  "A soft line.",
  "",
  "> A quote",
  "> with *two* lines",
  "",
  "* * *",
  "",
  "- one",
  "- two",
  "",
  "3. three",
  "4. four",
  "",
  "⁂",
  "",
  "Escaped \\*stars\\* and a hard  ",
  "break & <angle>.<br>Next <span>tagged</span>.",
  "",
  "## A part",
  "",
  "![A map](map.png)",
  "",
  "```",
  "let x = 1;",
  "```",
].join("\n");

const book = (chapters = 2): Book => ({
  title: "The Lighthouse",
  author: "Ada Writer",
  language: "es",
  chapters: [
    parseChapter(SAMPLE, "x"),
    parseChapter("# Capítulo 2 — Łódź\n\nZażółć gęślą jaźń “ok” 🌊.", "y"),
    parseChapter("No heading here.", "chapter-03"),
  ].slice(0, chapters),
});

describe("Markdown to the book model", () => {
  const chapter = parseChapter(SAMPLE, "x");
  const kinds = chapter.blocks.map(b => b.kind);

  it("finds the blocks in order", () => {
    expect(chapter.title).toBe("Chapter 1 — The Light");
    expect(kinds).toEqual(["heading", "paragraph", "quote", "break", "list", "list", "break", "paragraph", "heading", "paragraph", "code"]);
  });

  it("keeps inline styles and drops the Markdown marks", () => {
    const p = chapter.blocks[1];
    if (p.kind !== "paragraph") throw new Error();
    expect(p.content).toEqual([
      { text: "The " }, { text: "storm", bold: true }, { text: " came at " }, { text: "dusk", italic: true },
      { text: ", with " }, { text: "code", code: true }, { text: ", " }, { text: "gone", strike: true }, { text: " and a " },
      { text: "link", href: "https://example.com" }, { text: ". A soft line." },
    ]);
  });

  it("reads quotes, numbered lists, escapes, hard breaks and pictures", () => {
    const quote = chapter.blocks[2];
    expect(quote.kind === "quote" && quote.blocks[0].kind === "paragraph" && plain(quote.blocks[0].content)).toBe("A quote with two lines");
    const ordered = chapter.blocks[5];
    expect(ordered).toMatchObject({ kind: "list", ordered: true, start: 3 });
    const escaped = chapter.blocks[7];
    expect(escaped.kind === "paragraph" && escaped.content.map(r => r.text)).toEqual(["Escaped *stars* and a hard", "\n", "break & <angle>.", "\n", "Next tagged."]);
    const picture = chapter.blocks[9];
    expect(picture.kind === "paragraph" && picture.content).toEqual([{ text: "A map", italic: true }]);
    expect(chapter.blocks[10]).toEqual({ kind: "code", text: "let x = 1;" });
  });

  it("uses the file name when there's no heading, and counts words", () => {
    expect(parseChapter("Just text.", titleFromFileName("/b/Chapters/chapter-03.md")).title).toBe("chapter-03");
    expect(countWords(parseChapter("# One two\n\nthree four five", "x"))).toBe(5);
  });
});

describe("HTML", () => {
  it("is a standalone page with contents, chapters and escaped text", () => {
    const html = new TextDecoder().decode(exportHtml(book(), "Índice"));
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('<meta name="author" content="Ada Writer">');
    expect(html).toContain("<h2>Índice</h2>");
    expect(html).toContain('<a href="#chapter-2">Capítulo 2 — Łódź</a>');
    expect(html).toContain('<section class="chapter" id="chapter-1">');
    expect(html).toContain('<p class="first">The <strong>storm</strong>');
    expect(html).toContain("break &amp; &lt;angle&gt;.");
    expect(html).toContain('<p class="scene-break">⁂</p>');
    expect(html).toContain('<ol start="3">');
  });

  it("closes empty elements for XHTML", () => {
    expect(inlineHtml([{ text: "a" }, { text: "\n" }, { text: "b" }], true)).toBe("a<br/>b");
  });
});

describe("EPUB", () => {
  const bytes = exportEpub(book(), "Índice", new Date("2026-01-02T03:04:05Z"));
  const files = unzipSync(bytes);

  it("starts with an uncompressed mimetype, as readers require", () => {
    expect(strFromU8(bytes.subarray(30, 38))).toBe("mimetype");
    expect(bytes[8] | (bytes[9] << 8)).toBe(0); // stored
    expect(strFromU8(files["mimetype"])).toBe("application/epub+zip");
  });

  it("has the package, both tables of contents and a page per chapter", () => {
    const opf = strFromU8(files["OEBPS/content.opf"]);
    expect(opf).toContain("<dc:title>The Lighthouse</dc:title>");
    expect(opf).toContain("<dc:creator>Ada Writer</dc:creator>");
    expect(opf).toContain("<dc:language>es</dc:language>");
    expect(opf).toContain('<meta property="dcterms:modified">2026-01-02T03:04:05Z</meta>');
    expect(opf).toMatch(/<itemref idref="title"\/>\s*<itemref idref="chapter-1"\/>\s*<itemref idref="chapter-2"\/>/);
    expect(strFromU8(files["OEBPS/nav.xhtml"])).toContain('<h1>Índice</h1><ol><li><a href="chapter-001.xhtml">Chapter 1 — The Light</a></li>');
    expect(strFromU8(files["OEBPS/toc.ncx"])).toContain("<text>Capítulo 2 — Łódź</text>");
    expect(strFromU8(files["OEBPS/chapter-002.xhtml"])).toContain("Zażółć gęślą jaźń");
  });

  it("every XHTML and XML file is well-formed", () => {
    for (const [name, data] of Object.entries(files)) {
      if (!/\.(xhtml|opf|ncx|xml)$/.test(name)) continue;
      const doc = new DOMParser().parseFromString(strFromU8(data), "application/xml");
      expect(doc.getElementsByTagName("parsererror"), name).toHaveLength(0);
    }
  });
});

describe("Word (.docx)", () => {
  const files = unzipSync(exportDocx(book(3)));
  const doc = strFromU8(files["word/document.xml"]);

  it("has the parts Word needs, all well-formed", () => {
    for (const name of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels", "docProps/core.xml"]) {
      expect(files[name], name).toBeDefined();
      const xml = new DOMParser().parseFromString(strFromU8(files[name]), "application/xml");
      expect(xml.getElementsByTagName("parsererror"), name).toHaveLength(0);
    }
    expect(strFromU8(files["docProps/core.xml"])).toContain("<dc:creator>Ada Writer</dc:creator>");
  });

  it("uses Word's styles and starts every chapter on a new page", () => {
    expect(doc).toContain('<w:pStyle w:val="Title"/>');
    expect(doc).toContain('<w:pStyle w:val="Heading1"/><w:pageBreakBefore/>');
    expect(doc.match(/<w:pageBreakBefore\/>/g)).toHaveLength(3);
    expect(doc).toContain('<w:pStyle w:val="Quote"/>');
    expect(doc).toContain('<w:pStyle w:val="SceneBreak"/>');
    expect(doc).toContain("<w:b/></w:rPr><w:t xml:space=\"preserve\">storm</w:t>");
    expect(doc).toContain("3.\t");
  });

  it("links point at their addresses", () => {
    expect(doc).toContain('<w:hyperlink r:id="rLink1">');
    expect(strFromU8(files["word/_rels/document.xml.rels"])).toContain('Id="rLink1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com" TargetMode="External"');
  });
});

describe("RTF", () => {
  it("escapes RTF characters and writes Unicode as \\u escapes", () => {
    expect(rtfText("a{b}\\c")).toBe("a\\{b\\}\\\\c");
    expect(rtfText("é—“")).toBe("\\u233?\\u8212?\\u8220?");
    expect(rtfText("🌊")).toBe("\\u-10180?\\u-8438?"); // U+1F30A: D83C DF0A
  });

  it("is plain ASCII with a page per chapter", () => {
    const rtf = new TextDecoder().decode(exportRtf(book()));
    expect(rtf).toMatch(/^\{\\rtf1\\ansi/);
    expect(rtf.endsWith("}")).toBe(true);
    expect([...rtf].every(c => c.charCodeAt(0) < 128)).toBe(true);
    expect(rtf.match(/\\page\b/g)).toHaveLength(2);
    expect(rtf).toContain("{\\b storm}");
    expect(rtf).toContain("{\\author Ada Writer}");
    // Braces balance
    let depth = 0;
    for (const c of rtf.replace(/\\[\\{}]/g, "")) depth += c === "{" ? 1 : c === "}" ? -1 : 0;
    expect(depth).toBe(0);
  });
});

describe("MOBI", () => {
  const long: Book = {
    ...book(1),
    chapters: Array.from({ length: 6 }, (_, i) => parseChapter(`# Capítulo ${i + 1}\n\n` + "Zażółć gęślą jaźń — “Ünïcödé” 🌊 ".repeat(200), "x")),
  };

  it("is a Palm database with MOBI and EXTH headers", () => {
    const bytes = exportMobi(long, "Índice");
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    expect(strFromU8(bytes.subarray(60, 68))).toBe("BOOKMOBI");
    const records = view.getUint16(76);
    const r0 = view.getUint32(78);
    expect(strFromU8(bytes.subarray(r0 + 16, r0 + 20))).toBe("MOBI");
    expect(view.getUint32(r0 + 20)).toBe(232);
    expect(view.getUint32(r0 + 28)).toBe(65001); // UTF-8
    const textRecordsCount = view.getUint16(r0 + 8);
    expect(records).toBe(textRecordsCount + 4); // header, text, FLIS, FCIS, EOF
    expect(strFromU8(bytes.subarray(r0 + 16 + 232, r0 + 16 + 236))).toBe("EXTH");
    expect(new TextDecoder().decode(bytes)).toContain("Ada Writer");
    expect([...bytes.subarray(bytes.length - 4)]).toEqual([0xe9, 0x8e, 0x0d, 0x0a]);
  });

  it("splits the text into 4096-byte records without breaking characters", () => {
    const html = mobiHtml(long, "Índice");
    const records = textRecords(html);
    expect(records.length).toBeGreaterThan(3);
    // Each record: 4096 bytes of text (except the last), the overlap, then the overlap's length
    const joined: number[] = [];
    records.forEach((r, i) => {
      const overlap = r[r.length - 1];
      const text = r.subarray(0, r.length - 1 - overlap);
      if (i < records.length - 1) expect(text.length).toBe(4096);
      joined.push(...text);
    });
    expect(joined).toEqual(Array.from(html));
    expect(records.some(r => r[r.length - 1] > 0)).toBe(true);
  });

  it("contents links point exactly at the chapters", () => {
    const html = mobiHtml(long, "Índice");
    const text = new TextDecoder().decode(html);
    const targets = [...text.matchAll(/filepos=(\d{10})/g)].map(m => Number(m[1]));
    expect(targets.length).toBe(2 + long.chapters.length);
    const at = (pos: number) => new TextDecoder().decode(html.subarray(pos, pos + 40));
    expect(at(targets[0])).toMatch(/^<h2 align="center">Índice/);
    expect(at(targets[2])).toMatch(/^<h1 align="center">Capítulo 1/);
    expect(at(targets[7])).toMatch(/^<h1 align="center">Capítulo 6/);
  });
});

describe("PDF", () => {
  const F = "node_modules/@fontsource/libre-baskerville/files/libre-baskerville-";
  const font = (name: string) => new Uint8Array(fs.readFileSync(`${F}${name}.woff`));
  const fonts = (): PdfFonts => {
    const bold = [font("latin-700-normal"), font("latin-ext-700-normal")];
    return { regular: [font("latin-400-normal"), font("latin-ext-400-normal")], italic: [font("latin-400-italic"), font("latin-ext-400-italic")], bold, boldItalic: bold };
  };

  it("lays out a title page, contents and a page per chapter, with the book fonts", async () => {
    const result = await exportPdf(book(3), fonts(), { pageSize: "6x9", contentsLabel: "Índice" });
    expect(new TextDecoder().decode(result.bytes.subarray(0, 5))).toBe("%PDF-");
    // Title, contents, then each chapter (the first is long enough for two pages)
    expect(result.pages).toBeGreaterThanOrEqual(5);
    // The emoji isn't in Libre Baskerville; accented Polish letters are
    expect(result.missing).toBe(1);
    const doc = await PDFDocument.load(result.bytes);
    expect(doc.getTitle()).toBe("The Lighthouse");
    expect(doc.getAuthor()).toBe("Ada Writer");
    expect(doc.getPage(0).getSize()).toEqual({ width: 432, height: 648 });
    // Fonts are subset: only the letters used are embedded
    expect(result.bytes.length).toBeLessThan(120_000);
  }, 30_000);

  it("uses the page size chosen, and leaves out contents for one chapter", async () => {
    const result = await exportPdf(book(1), fonts(), { pageSize: "a4" });
    const doc = await PDFDocument.load(result.bytes);
    expect(doc.getPage(0).getSize().width).toBeCloseTo(595.28);
    expect(result.pages).toBe(2); // title page and the chapter
  }, 30_000);
});

describe("file names", () => {
  it("come from the title, without characters files can't have", () => {
    expect(fileNameFor("The Lighthouse", "epub")).toBe("The Lighthouse.epub");
    expect(fileNameFor('Part 1: "Dawn"?', "pdf")).toBe("Part 1 Dawn.pdf");
    expect(fileNameFor("  ", "docx")).toBe("Book.docx");
  });
});
