import { zipSync, strToU8 } from "fflate";
import { xml, type Block, type Book, type Inline } from "./document";

/**
 * Word (.docx), written by hand: a few kilobytes of code instead of a 250 KB library. Uses
 * Word's own styles (Title, Heading 1–3, Quote…) so the writer can restyle the whole book in
 * Word, Pages, LibreOffice or Google Docs. Each chapter starts on a new page.
 */

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

/** Text with spaces kept and line breaks as <w:br/> */
function textXml(text: string): string {
  return `<w:t xml:space="preserve">${xml(text)}</w:t>`;
}

class Writer {
  body: string[] = [];
  links: string[] = [];

  run(r: Inline, extra = ""): string {
    if (r.text === "\n") return "<w:r><w:br/></w:r>";
    // In the order the schema requires
    const props = [
      r.href ? '<w:rStyle w:val="Hyperlink"/>' : "",
      r.code ? '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/>' : "",
      r.bold ? "<w:b/>" : "",
      r.italic ? "<w:i/>" : "",
      r.strike ? "<w:strike/>" : "",
      extra,
    ].join("");
    const run = `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}${textXml(r.text)}</w:r>`;
    if (!r.href) return run;
    this.links.push(r.href);
    return `<w:hyperlink r:id="rLink${this.links.length}">${run}</w:hyperlink>`;
  }

  para(runs: Inline[], style: string | null, opts: { pageBreak?: boolean; indent?: number; prefix?: string; firstLine?: boolean } = {}): void {
    const pPr = [
      style ? `<w:pStyle w:val="${style}"/>` : "",
      opts.pageBreak ? "<w:pageBreakBefore/>" : "",
      opts.indent
        ? `<w:ind w:left="${opts.indent}" ${opts.prefix ? 'w:hanging="360"' : 'w:firstLine="0"'}/>`
        : opts.firstLine === false && !style ? '<w:ind w:firstLine="0"/>' : "",
    ].join("");
    const prefix = opts.prefix ? `<w:r>${textXml(opts.prefix + "\t")}</w:r>` : "";
    this.body.push(`<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${prefix}${runs.map(r => this.run(r)).join("")}</w:p>`);
  }

  blocks(blocks: Block[], ctx: { quote?: boolean; indent?: number; chapterStart?: boolean }): void {
    let first = true; // the first paragraph after a heading or break isn't indented
    let pageBreak = !!ctx.chapterStart;
    for (const b of blocks) {
      switch (b.kind) {
        case "heading": {
          const level = Math.min(3, b.level);
          this.para(b.content, level === 1 ? "Heading1" : `Heading${level}`, { pageBreak });
          first = true;
          break;
        }
        case "paragraph":
          if (ctx.quote) this.para(b.content, "Quote", { pageBreak });
          else if (ctx.indent) this.para(b.content, null, { indent: ctx.indent, firstLine: false, pageBreak });
          else this.para(b.content, first ? "FirstParagraph" : null, { pageBreak });
          first = false;
          break;
        case "quote":
          this.blocks(b.blocks, { ...ctx, quote: true, chapterStart: pageBreak });
          first = true;
          break;
        case "list": {
          const indent = (ctx.indent ?? 0) + 720;
          b.items.forEach((item, i) => {
            const prefix = b.ordered ? `${b.start + i}.` : "•";
            const [head, ...rest] = item;
            if (head && head.kind === "paragraph") {
              this.para(head.content, ctx.quote ? "Quote" : null, { indent, prefix, firstLine: false, pageBreak });
              pageBreak = false;
              this.blocks(rest, { ...ctx, indent });
            } else {
              this.blocks(item, { ...ctx, indent });
            }
          });
          first = true;
          break;
        }
        case "code":
          for (const line of b.text.split("\n")) this.para([{ text: line || " ", code: true }], "Code", { pageBreak });
          first = true;
          break;
        case "break":
          this.para([{ text: "* * *" }], "SceneBreak", { pageBreak });
          first = true;
          break;
      }
      pageBreak = false;
    }
  }
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${W}>
<w:docDefaults>
<w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia" w:eastAsia="Georgia"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:firstLine="425"/><w:jc w:val="both"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="FirstParagraph"><w:name w:val="First Paragraph"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:firstLine="0"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Subtitle"/><w:qFormat/><w:pPr><w:spacing w:before="3600" w:after="480"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="FirstParagraph"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="1440" w:after="600"/><w:ind w:firstLine="0"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="FirstParagraph"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="480" w:after="240"/><w:ind w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="FirstParagraph"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="160"/><w:ind w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="120" w:after="120"/><w:ind w:left="720" w:right="720" w:firstLine="0"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="SceneBreak"><w:name w:val="Scene Break"/><w:basedOn w:val="Normal"/><w:next w:val="FirstParagraph"/><w:pPr><w:spacing w:before="240" w:after="240"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:sz w:val="20"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>
</w:styles>
`;

export function exportDocx(book: Book, now = new Date()): Uint8Array {
  const w = new Writer();
  w.para([{ text: book.title }], "Title");
  if (book.author) w.para([{ text: book.author }], "Subtitle");
  for (const chapter of book.chapters) w.blocks(chapter.blocks, { chapterStart: true });

  const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>';
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${W}><w:body>
${w.body.join("\n")}
${sect}
</w:body></w:document>
`;
  const links = w.links.map((href, i) =>
    `<Relationship Id="rLink${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(href)}" TargetMode="External"/>`).join("");
  const stamp = now.toISOString().replace(/\.\d+Z$/, "Z");

  return zipSync({
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>
`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>
`),
    "word/_rels/document.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${links}
</Relationships>
`),
    "word/document.xml": strToU8(document),
    "word/styles.xml": strToU8(STYLES),
    "docProps/core.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>${xml(book.title)}</dc:title>
<dc:creator>${xml(book.author)}</dc:creator>
<dc:language>${xml(book.language)}</dc:language>
<dcterms:created xsi:type="dcterms:W3CDTF">${stamp}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">${stamp}</dcterms:modified>
</cp:coreProperties>
`),
  }, { level: 9, mtime: now });
}
