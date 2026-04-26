const fs = require("node:fs/promises");
const path = require("node:path");
const JSZip = require("jszip");
const { escapeXml } = require("./bookTransformer");

function buildStylesheet() {
  return `body {
  font-family: serif;
  line-height: 1.45;
  margin: 5%;
}

body[dir="rtl"] {
  direction: rtl;
  text-align: right;
}

body[dir="ltr"] {
  direction: ltr;
  text-align: left;
}

h1 {
  font-size: 1.5rem;
  margin-bottom: 1.5rem;
}

h2 {
  font-size: 1.1rem;
  margin-top: 1.25rem;
}

p {
  margin: 0 0 0.9rem;
  text-align: justify;
}

.page-label {
  color: #666;
  font-size: 0.9rem;
  margin-bottom: 1rem;
}

body[dir="rtl"] p,
body[dir="rtl"] h1,
body[dir="rtl"] h2,
body[dir="rtl"] .page-label,
body[dir="rtl"] li {
  direction: rtl;
  text-align: right;
}`;
}

function buildSectionXhtml(section, bookTitle) {
  const bodyMarkup = section.body
    .map((block) =>
      block.kind === "heading"
        ? `<h2>${escapeXml(block.text)}</h2>`
        : `<p>${escapeXml(block.text)}</p>`,
    )
    .join("\n");
  const sectionHeader = section.displayTitle
    ? `    <h1>${escapeXml(section.displayTitle)}</h1>
    <div class="page-label">Source page ${section.pageNumber}</div>
`
    : "";

  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeXml(section.language || "en")}" dir="${escapeXml(section.direction || "ltr")}">
  <head>
    <title>${escapeXml(bookTitle)} - ${escapeXml(section.title)}</title>
    <link rel="stylesheet" type="text/css" href="styles.css"/>
  </head>
  <body dir="${escapeXml(section.direction || "ltr")}">
${sectionHeader}    ${bodyMarkup || "<p></p>"}
  </body>
</html>`;
}

function buildNavXhtml(book) {
  const links = book.sections
    .map(
      (section) =>
        `<li><a href="${section.id}.xhtml">${escapeXml(section.title)}</a></li>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(book.language)}" dir="${escapeXml(book.direction || "ltr")}">
  <head>
    <title>${escapeXml(book.title)}</title>
  </head>
  <body dir="${escapeXml(book.direction || "ltr")}">
    <nav epub:type="toc" id="toc">
      <h1>Contents</h1>
      <ol>
        ${links}
      </ol>
    </nav>
  </body>
</html>`;
}

function buildContentOpf(book, bookId) {
  const manifestItems = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="css" href="styles.css" media-type="text/css"/>`,
    ...book.sections.map(
      (section) =>
        `<item id="${section.id}" href="${section.id}.xhtml" media-type="application/xhtml+xml"/>`,
    ),
  ].join("\n    ");

  const spineItems = book.sections
    .map((section) => `<itemref idref="${section.id}"/>`)
    .join("\n    ");
  const pageProgressionDirection = book.direction === "rtl" ? "rtl" : "ltr";

  return `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(bookId)}</dc:identifier>
    <dc:title>${escapeXml(book.title)}</dc:title>
    <dc:creator>${escapeXml(book.author)}</dc:creator>
    <dc:language>${escapeXml(book.language)}</dc:language>
  </metadata>
  <manifest>
    ${manifestItems}
  </manifest>
  <spine page-progression-direction="${pageProgressionDirection}">
    <itemref idref="nav"/>
    ${spineItems}
  </spine>
</package>`;
}

async function writeEpub(book, outputPath) {
  const zip = new JSZip();
  const bookId = `urn:uuid:${crypto.randomUUID()}`;

  zip.file("mimetype", "application/epub+zip", {
    compression: "STORE",
  });

  zip.folder("META-INF").file(
    "container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );

  const oebps = zip.folder("OEBPS");
  oebps.file("styles.css", buildStylesheet());
  oebps.file("nav.xhtml", buildNavXhtml(book));
  oebps.file("content.opf", buildContentOpf(book, bookId));

  for (const section of book.sections) {
    oebps.file(`${section.id}.xhtml`, buildSectionXhtml(section, book.title));
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    mimeType: "application/epub+zip",
    compression: "DEFLATE",
  });

  await fs.writeFile(outputPath, buffer);
}

module.exports = {
  writeEpub,
};
