import { zipSync, strToU8 } from "fflate";
import { xml, uuid, type Book } from "./document";
import { blocksHtml, BOOK_CSS } from "./html";

/**
 * EPUB 3, with an EPUB 2 table of contents (toc.ncx) too so older readers find the chapters.
 * Works with Apple Books, Kobo, Google Play Books and Kindle (Send to Kindle takes EPUB).
 */

function page(title: string, language: string, body: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${xml(language)}" lang="${xml(language)}">
<head>
<meta charset="utf-8"/>
<title>${xml(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
${body}
</body>
</html>
`;
}

export function exportEpub(book: Book, contentsLabel = "Contents", now = new Date()): Uint8Array {
  const id = `urn:uuid:${uuid()}`;
  const lang = book.language || "en";
  const modified = now.toISOString().replace(/\.\d+Z$/, "Z");
  const chapters = book.chapters.map((c, i) => ({ ...c, file: `chapter-${String(i + 1).padStart(3, "0")}.xhtml`, id: `chapter-${i + 1}` }));

  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  // The mimetype comes first and uncompressed: readers check it before anything else
  files["mimetype"] = [strToU8("application/epub+zip"), { level: 0 }];
  files["META-INF/container.xml"] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`);
  files["OEBPS/style.css"] = strToU8(BOOK_CSS + "\nh1 { page-break-before: always; }\n");
  files["OEBPS/title.xhtml"] = strToU8(page(book.title, lang,
    `<section class="title-page" epub:type="titlepage"><h1>${xml(book.title)}</h1>${book.author ? `<p class="author">${xml(book.author)}</p>` : ""}</section>`));
  for (const c of chapters) {
    files[`OEBPS/${c.file}`] = strToU8(page(c.title, lang, `<section epub:type="chapter">\n${blocksHtml(c.blocks, true)}\n</section>`));
  }
  files["OEBPS/nav.xhtml"] = strToU8(page(book.title, lang,
    `<nav epub:type="toc" id="toc"><h1>${xml(contentsLabel)}</h1><ol>${chapters.map(c => `<li><a href="${c.file}">${xml(c.title)}</a></li>`).join("")}</ol></nav>`));
  files["OEBPS/toc.ncx"] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${id}"/></head>
<docTitle><text>${xml(book.title)}</text></docTitle>
<navMap>
${chapters.map((c, i) => `<navPoint id="nav-${i + 1}" playOrder="${i + 1}"><navLabel><text>${xml(c.title)}</text></navLabel><content src="${c.file}"/></navPoint>`).join("\n")}
</navMap>
</ncx>
`);
  files["OEBPS/content.opf"] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="${xml(lang)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="book-id">${id}</dc:identifier>
<dc:title>${xml(book.title)}</dc:title>
${book.author ? `<dc:creator>${xml(book.author)}</dc:creator>\n` : ""}<dc:language>${xml(lang)}</dc:language>
<meta property="dcterms:modified">${modified}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="style" href="style.css" media-type="text/css"/>
<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>
${chapters.map(c => `<item id="${c.id}" href="${c.file}" media-type="application/xhtml+xml"/>`).join("\n")}
</manifest>
<spine toc="ncx">
<itemref idref="title"/>
${chapters.map(c => `<itemref idref="${c.id}"/>`).join("\n")}
</spine>
</package>
`);
  return zipSync(files, { level: 9, mtime: now });
}
