import { xml, type Block, type Book, type Inline } from "./document";

/**
 * MOBI (Mobipocket 6), the classic Kindle format. Kindle devices and apps open it when it's
 * copied over USB or opened from a file, though Amazon's Send to Kindle now takes EPUB only.
 *
 * Layout: a Palm database whose record 0 holds the PalmDOC, MOBI and EXTH headers, then the
 * book's HTML in 4096-byte text records (uncompressed), then FLIS, FCIS and end-of-file
 * records. A character cut by a record boundary is repeated after the record ("multibyte
 * overlap" trailing entry), as Kindle expects. The contents page links with `filepos`.
 */

const RECORD_SIZE = 4096;

/** Mobipocket locale codes (low byte = language) */
const LOCALES: Record<string, number> = { en: 9, es: 10, fr: 12, de: 7, it: 16, pt: 22, nl: 19, ca: 3, sv: 29, da: 6, fi: 11, no: 20, pl: 21 };

function inline(runs: Inline[]): string {
  return runs.map(r => {
    if (r.text === "\n") return "<br/>";
    let html = xml(r.text);
    if (r.code) html = `<code>${html}</code>`;
    if (r.strike) html = `<s>${html}</s>`;
    if (r.italic) html = `<i>${html}</i>`;
    if (r.bold) html = `<b>${html}</b>`;
    return html;
  }).join("");
}

function blocks(list: Block[]): string {
  let first = true;
  return list.map(b => {
    switch (b.kind) {
      case "heading": first = true; return `<h${Math.min(6, b.level)} align="center">${inline(b.content)}</h${Math.min(6, b.level)}>`;
      case "paragraph": {
        const html = `<p${first ? ' style="text-indent:0"' : ""}>${inline(b.content)}</p>`;
        first = false;
        return html;
      }
      case "quote": first = true; return `<blockquote><i>${blocks(b.blocks)}</i></blockquote>`;
      case "list": {
        first = true;
        const tag = b.ordered ? "ol" : "ul";
        return `<${tag}>${b.items.map(item => `<li>${blocks(item)}</li>`).join("")}</${tag}>`;
      }
      case "code": first = true; return `<pre>${xml(b.text)}</pre>`;
      case "break": first = true; return `<p align="center" style="text-indent:0">* * *</p>`;
    }
  }).join("");
}

const PAD = (n: number) => String(n).padStart(10, "0");
/** A link target, as wide as the 10-digit number that replaces it so byte positions don't move */
const REF = (key: string) => `@${key}`.padEnd(10, "~");

/** The book as Mobipocket HTML, with fixed-width filepos placeholders filled in afterwards. */
export function mobiHtml(book: Book, contentsLabel: string): Uint8Array {
  const enc = new TextEncoder();
  const parts: string[] = [];
  parts.push(`<html><head><guide><reference type="toc" title="${xml(contentsLabel)}" filepos=${REF("TOC")} /><reference type="text" title="${xml(book.title)}" filepos=${REF("START")} /></guide></head><body>`);
  parts.push(`<p align="center" style="text-indent:0"><font size="+3"><b>${xml(book.title)}</b></font></p>${book.author ? `<p align="center" style="text-indent:0"><i>${xml(book.author)}</i></p>` : ""}<mbp:pagebreak/>`);
  parts.push("@@A:TOC@@");
  parts.push(`<h2 align="center">${xml(contentsLabel)}</h2>${book.chapters.map((c, i) => `<p style="text-indent:0"><a filepos=${REF(`C${i}`)} >${xml(c.title)}</a></p>`).join("")}<mbp:pagebreak/>`);
  book.chapters.forEach((c, i) => {
    if (i === 0) parts.push("@@A:START@@");
    parts.push(`@@A:C${i}@@${blocks(c.blocks)}<mbp:pagebreak/>`);
  });
  parts.push("</body></html>");
  let html = parts.join("");

  // Anchors become empty markers; their byte positions fill the 10-digit placeholders
  const positions: Record<string, number> = {};
  for (;;) {
    const m = /@@A:([A-Z0-9]+)@@/.exec(html);
    if (!m) break;
    positions[m[1]] = enc.encode(html.slice(0, m.index)).length;
    html = html.slice(0, m.index) + html.slice(m.index + m[0].length);
  }
  html = html.replace(/@([A-Z0-9]+)~*(?= )/g, (ref: string, key: string) => ref.length === 10 ? PAD(positions[key] ?? 0) : ref);
  return enc.encode(html);
}

class Bytes {
  parts: number[] = [];
  u8(v: number) { this.parts.push(v & 0xff); return this; }
  u16(v: number) { return this.u8(v >> 8).u8(v); }
  u32(v: number) { return this.u16((v >>> 16) & 0xffff).u16(v & 0xffff); }
  bytes(b: ArrayLike<number>) { for (let i = 0; i < b.length; i++) this.parts.push(b[i]); return this; }
  ascii(s: string) { for (let i = 0; i < s.length; i++) this.parts.push(s.charCodeAt(i) & 0x7f); return this; }
  zeros(n: number) { for (let i = 0; i < n; i++) this.parts.push(0); return this; }
  get length() { return this.parts.length; }
  done() { return Uint8Array.from(this.parts); }
}

/** Split the text into 4096-byte records, each followed by its multibyte-overlap entry. */
export function textRecords(text: Uint8Array): Uint8Array[] {
  const records: Uint8Array[] = [];
  for (let start = 0; start < text.length; start += RECORD_SIZE) {
    const end = Math.min(start + RECORD_SIZE, text.length);
    // Continuation bytes (10xxxxxx) right after the cut belong to a character that started inside
    let overlap = 0;
    while (overlap < 3 && end + overlap < text.length && (text[end + overlap] & 0xc0) === 0x80) overlap++;
    const record = new Uint8Array(end - start + overlap + 1);
    record.set(text.subarray(start, end + overlap));
    record[record.length - 1] = overlap;
    records.push(record);
  }
  return records;
}

export function exportMobi(book: Book, contentsLabel = "Contents", now = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const text = mobiHtml(book, contentsLabel);
  const texts = textRecords(text);
  const lastText = texts.length;
  const flisIndex = lastText + 1, fcisIndex = lastText + 2;

  // EXTH: author, title, language, publishing tool
  const exthRecords: [number, Uint8Array][] = [
    [503, enc.encode(book.title)],
    [524, enc.encode(book.language || "en")],
    [535, enc.encode("Flaire")],
  ];
  if (book.author) exthRecords.unshift([100, enc.encode(book.author)]);
  const exth = new Bytes();
  const exthLength = 12 + exthRecords.reduce((n, [, d]) => n + 8 + d.length, 0);
  exth.ascii("EXTH").u32(exthLength).u32(exthRecords.length);
  for (const [type, data] of exthRecords) exth.u32(type).u32(data.length + 8).bytes(data);
  while (exth.length % 4) exth.u8(0);

  const fullName = enc.encode(book.title);
  const mobiHeaderLength = 232;
  const fullNameOffset = 16 + mobiHeaderLength + exth.length;
  const lang = (book.language || "en").toLowerCase().split(/[-_]/)[0];

  const r0 = new Bytes();
  // PalmDOC header: no compression, text length, record count and size, no encryption
  r0.u16(1).u16(0).u32(text.length).u16(lastText).u16(RECORD_SIZE).u16(0).u16(0);
  // MOBI header (232 bytes)
  r0.ascii("MOBI").u32(mobiHeaderLength).u32(2).u32(65001).u32((Math.random() * 0xffffffff) >>> 0).u32(6);
  for (let i = 0; i < 10; i++) r0.u32(0xffffffff); // orthographic, inflection, index names/keys, extra indexes 0–5
  r0.u32(lastText + 1); // first non-book record
  r0.u32(fullNameOffset).u32(fullName.length);
  r0.u32(LOCALES[lang] ?? 9).u32(0).u32(0);
  r0.u32(6); // minimum reader version
  r0.u32(0xffffffff); // first image record: none
  r0.u32(0).u32(0).u32(0).u32(0); // no Huffman compression
  r0.u32(0x50); // has EXTH
  r0.zeros(32).u32(0xffffffff);
  r0.u32(0xffffffff).u32(0).u32(0).u32(0); // no DRM
  r0.zeros(8);
  r0.u16(1).u16(lastText); // first and last content record
  r0.u32(1).u32(fcisIndex).u32(1).u32(flisIndex).u32(1);
  r0.zeros(8);
  r0.u32(0xffffffff).u32(0).u32(0xffffffff).u32(0xffffffff);
  r0.u32(1); // extra record data: multibyte overlap entries
  r0.u32(0xffffffff); // no INDX
  if (r0.length !== 16 + mobiHeaderLength) throw new Error(`MOBI header is ${r0.length - 16} bytes`);
  r0.bytes(exth.done()).bytes(fullName).zeros(2);
  while (r0.length % 4) r0.u8(0);

  const flis = new Bytes().ascii("FLIS").u32(8).u16(65).u16(0).u32(0).u32(0xffffffff).u16(1).u16(3).u32(3).u32(1).u32(0xffffffff).done();
  const fcis = new Bytes().ascii("FCIS").u32(20).u32(16).u32(1).u32(0).u32(text.length).u32(0).u32(32).u32(8).u16(1).u16(1).u32(0).done();
  const eof = Uint8Array.from([0xe9, 0x8e, 0x0d, 0x0a]);
  const records = [r0.done(), ...texts, flis, fcis, eof];

  // Palm database header and record list
  const name = (book.title.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, "_") || "Book").slice(0, 31);
  const db = new Bytes();
  const seconds = Math.floor(now.getTime() / 1000);
  db.ascii(name).zeros(32 - name.length);
  db.u16(0).u16(0).u32(seconds).u32(seconds).u32(0).u32(0).u32(0).u32(0);
  db.ascii("BOOK").ascii("MOBI").u32(records.length * 2 - 1).u32(0).u16(records.length);
  let offset = 78 + records.length * 8 + 2;
  records.forEach((r, i) => {
    db.u32(offset).u8(0).u8((i * 2) >> 16).u16((i * 2) & 0xffff);
    offset += r.length;
  });
  db.zeros(2);
  for (const r of records) db.bytes(r);
  return db.done();
}
