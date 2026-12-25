import { xml, type Block, type Book, type Inline } from "./document";

/**
 * HTML for the book: a standalone page (File → Export → HTML) and the XHTML chapters of an
 * EPUB use the same markup. `xhtml` closes empty elements for XML readers.
 */

export function inlineHtml(runs: Inline[], xhtml = false): string {
  return runs.map(r => {
    if (r.text === "\n") return xhtml ? "<br/>" : "<br>";
    let html = xml(r.text);
    if (r.code) html = `<code>${html}</code>`;
    if (r.strike) html = `<s>${html}</s>`;
    if (r.italic) html = `<em>${html}</em>`;
    if (r.bold) html = `<strong>${html}</strong>`;
    if (r.href) html = `<a href="${xml(r.href)}">${html}</a>`;
    return html;
  }).join("");
}

export function blocksHtml(blocks: Block[], xhtml = false): string {
  const out: string[] = [];
  let afterBreak = true; // the first paragraph after a heading or break isn't indented
  for (const b of blocks) {
    switch (b.kind) {
      case "heading": {
        const level = Math.min(6, b.level);
        out.push(`<h${level}>${inlineHtml(b.content, xhtml)}</h${level}>`);
        afterBreak = true;
        break;
      }
      case "paragraph":
        out.push(`<p${afterBreak ? ' class="first"' : ""}>${inlineHtml(b.content, xhtml)}</p>`);
        afterBreak = false;
        break;
      case "quote":
        out.push(`<blockquote>${blocksHtml(b.blocks, xhtml)}</blockquote>`);
        afterBreak = true;
        break;
      case "list": {
        const tag = b.ordered ? "ol" : "ul";
        const start = b.ordered && b.start !== 1 ? ` start="${b.start}"` : "";
        out.push(`<${tag}${start}>${b.items.map(item => `<li>${blocksHtml(item, xhtml)}</li>`).join("")}</${tag}>`);
        afterBreak = true;
        break;
      }
      case "code":
        out.push(`<pre><code>${xml(b.text)}</code></pre>`);
        afterBreak = true;
        break;
      case "break":
        out.push(`<p class="scene-break">⁂</p>`);
        afterBreak = true;
        break;
    }
  }
  return out.join("\n");
}

/** Book typography shared by HTML and EPUB. */
export const BOOK_CSS = `
body { font-family: "Libre Baskerville", "EB Garamond", Georgia, "Times New Roman", serif; line-height: 1.6; }
h1, h2, h3, h4 { line-height: 1.3; font-weight: bold; }
h1 { text-align: center; font-size: 1.6em; margin: 2.5em 0 1.5em; }
h2 { font-size: 1.25em; margin: 1.8em 0 0.8em; }
h3 { font-size: 1.1em; margin: 1.5em 0 0.6em; }
p { margin: 0; text-indent: 1.5em; text-align: justify; }
p.first, blockquote p, li p { text-indent: 0; }
blockquote { margin: 1em 2em; font-style: italic; }
blockquote em { font-style: normal; }
p.scene-break { text-align: center; text-indent: 0; margin: 1em 0; letter-spacing: 0.5em; }
ul, ol { margin: 0.8em 0 0.8em 1.5em; padding: 0; }
pre { white-space: pre-wrap; font-size: 0.85em; margin: 1em 0; }
code { font-family: Menlo, Consolas, monospace; font-size: 0.9em; }
a { color: inherit; }
.title-page { text-align: center; margin: 30% 0 0; }
.title-page h1 { font-size: 2.2em; margin: 0 0 0.6em; }
.title-page .author { font-size: 1.2em; font-style: italic; }
`.trim();

/** A standalone web page with the whole book, a contents list and print-ready page breaks. */
export function exportHtml(book: Book, contentsLabel = "Contents"): Uint8Array {
  const toc = book.chapters.length > 1
    ? `<nav class="toc"><h2>${xml(contentsLabel)}</h2><ol>${book.chapters.map((c, i) => `<li><a href="#chapter-${i + 1}">${xml(c.title)}</a></li>`).join("")}</ol></nav>`
    : "";
  const html = `<!DOCTYPE html>
<html lang="${xml(book.language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Flaire">
${book.author ? `<meta name="author" content="${xml(book.author)}">\n` : ""}<title>${xml(book.title)}</title>
<style>
${BOOK_CSS}
body { max-width: 34em; margin: 0 auto; padding: 2em 1.5em 6em; color: #222; background: #fffff8; }
.title-page { margin: 4em 0 3em; }
.toc { margin: 0 0 4em; }
.toc h2 { text-align: center; }
.toc ol { list-style: none; margin: 0; padding: 0; text-align: center; }
.toc li { margin: 0.3em 0; }
.toc a { text-decoration: none; }
section.chapter { margin-top: 5em; }
@media print {
  body { max-width: none; padding: 0; background: none; }
  .title-page { margin-top: 35%; page-break-after: always; }
  .toc { page-break-after: always; }
  section.chapter { page-break-before: always; margin-top: 0; }
}
</style>
</head>
<body>
<header class="title-page">
<h1>${xml(book.title)}</h1>
${book.author ? `<p class="author">${xml(book.author)}</p>` : ""}
</header>
${toc}
${book.chapters.map((c, i) => `<section class="chapter" id="chapter-${i + 1}">\n${blocksHtml(c.blocks)}\n</section>`).join("\n")}
</body>
</html>
`;
  return new TextEncoder().encode(html);
}
