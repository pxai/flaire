import type { Block, Book, Inline } from "./document";

/**
 * Rich Text Format: plain ASCII that almost every word processor opens, old ones included.
 * Characters beyond ASCII are written as \uN escapes (with "?" for readers that can't).
 */

export function rtfText(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch === "\\" || ch === "{" || ch === "}") out += "\\" + ch;
    else if (ch === "\n") out += "\\line ";
    else if (ch === "\t") out += "\\tab ";
    else if (code < 0x80) out += ch;
    else if (code <= 0xffff) out += `\\u${code > 0x7fff ? code - 0x10000 : code}?`;
    else {
      // Outside the BMP: a UTF-16 surrogate pair
      const v = code - 0x10000;
      const hi = 0xd800 + (v >> 10), lo = 0xdc00 + (v & 0x3ff);
      out += `\\u${hi - 0x10000}?\\u${lo - 0x10000}?`;
    }
  }
  return out;
}

function runs(content: Inline[]): string {
  return content.map(r => {
    if (r.text === "\n") return "\\line ";
    const on = [r.bold ? "\\b" : "", r.italic ? "\\i" : "", r.strike ? "\\strike" : "", r.code ? "\\f1" : "", r.href ? "\\ul" : ""].join("");
    return on ? `{${on} ${rtfText(r.text)}}` : rtfText(r.text);
  }).join("");
}

// Paragraph formats; \sl360\slmult1 = 1.5 line spacing, sizes in half-points, lengths in twips
const BODY = "\\sl360\\slmult1\\qj\\fs24";
const PARA = `\\pard${BODY}\\fi425 `;
const FIRST = `\\pard${BODY}\\fi0 `;

function blocks(list: Block[], out: string[], ctx: { quote?: boolean; indent?: number } = {}): void {
  let first = true;
  for (const b of list) {
    switch (b.kind) {
      case "heading": {
        const size = b.level === 1 ? 40 : b.level === 2 ? 30 : 26;
        const align = b.level === 1 ? "\\qc\\sb1440\\sa600" : "\\ql\\sb480\\sa240";
        out.push(`\\pard\\keepn${align}\\fs${size}\\b ${runs(b.content)}\\b0\\par`);
        first = true;
        break;
      }
      case "paragraph":
        if (ctx.quote) out.push(`\\pard${BODY}\\li720\\ri720\\sb120\\sa120\\i ${runs(b.content)}\\i0\\par`);
        else if (ctx.indent) out.push(`\\pard${BODY}\\li${ctx.indent}\\fi0 ${runs(b.content)}\\par`);
        else out.push(`${first ? FIRST : PARA}${runs(b.content)}\\par`);
        first = false;
        break;
      case "quote":
        blocks(b.blocks, out, { ...ctx, quote: true });
        first = true;
        break;
      case "list": {
        const indent = (ctx.indent ?? 0) + 720;
        b.items.forEach((item, i) => {
          const prefix = b.ordered ? `${b.start + i}.` : "\\bullet";
          const [head, ...rest] = item;
          if (head && head.kind === "paragraph") {
            out.push(`\\pard${BODY}\\ql\\li${indent}\\fi-360 ${prefix}\\tab ${runs(head.content)}\\par`);
            blocks(rest, out, { ...ctx, indent });
          } else blocks(item, out, { ...ctx, indent });
        });
        first = true;
        break;
      }
      case "code":
        out.push(`\\pard\\ql\\f1\\fs20 ${rtfText(b.text).replace(/\\line /g, "\\line\n")}\\f0\\par`);
        first = true;
        break;
      case "break":
        out.push(`\\pard\\qc\\sb240\\sa240\\fs24 * * *\\par`);
        first = true;
        break;
    }
  }
}

export function exportRtf(book: Book): Uint8Array {
  const out: string[] = [
    "{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1",
    "{\\fonttbl{\\f0\\froman Georgia;}{\\f1\\fmodern Courier New;}}",
    `{\\info{\\title ${rtfText(book.title)}}${book.author ? `{\\author ${rtfText(book.author)}}` : ""}}`,
    "\\paperw11906\\paperh16838\\margl1440\\margr1440\\margt1440\\margb1440\\widowctrl",
    `\\pard\\qc\\sb3600\\sa480\\fs56\\b ${rtfText(book.title)}\\b0\\par`,
  ];
  if (book.author) out.push(`\\pard\\qc\\fs32\\i ${rtfText(book.author)}\\i0\\par`);
  for (const chapter of book.chapters) {
    out.push("\\page");
    blocks(chapter.blocks, out);
  }
  out.push("}");
  return new TextEncoder().encode(out.join("\n"));
}
