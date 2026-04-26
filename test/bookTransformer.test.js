const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const JSZip = require("jszip");
const {
  buildBook,
  escapeXml,
  inferLanguageFromText,
  inferTextDirection,
  isRtlLanguage,
  normalizeAnalyzeResultPayload,
} = require("../src/bookTransformer");
const { mergeAnalyzeResults } = require("../src/analyzePdfInChunks");
const { writeEpub } = require("../src/epubWriter");

test("buildBook groups paragraphs by page and preserves titles", () => {
  const analyzeResult = {
    pages: [{ pageNumber: 1 }, { pageNumber: 2 }],
    paragraphs: [
      {
        content: "Chapter One",
        role: "title",
        boundingRegions: [{ pageNumber: 1 }],
      },
      {
        content: "First paragraph on page one.",
        boundingRegions: [{ pageNumber: 1 }],
      },
      {
        content: "Second page text.",
        boundingRegions: [{ pageNumber: 2 }],
      },
    ],
  };

  const book = buildBook(analyzeResult, { title: "Demo Book", author: "Tester" });

  assert.equal(book.sections.length, 2);
  assert.equal(book.sections[0].title, "Chapter One");
  assert.equal(book.sections[0].displayTitle, "Chapter One");
  assert.equal(book.sections[0].body[0].text, "First paragraph on page one.");
  assert.equal(book.sections[1].title, "Page 2");
  assert.equal(book.sections[1].displayTitle, null);
});

test("escapeXml escapes reserved XML characters", () => {
  assert.equal(escapeXml(`5 < 6 & "quoted"`), "5 &lt; 6 &amp; &quot;quoted&quot;");
});

test("buildBook accepts wrapped Azure analyze responses", () => {
  const response = {
    status: "succeeded",
    analyzeResult: {
      content: "פרק 1 הילד שנשאר בחיים\nאדון וגברת דַרְסְלִי",
      pages: [
        {
          pageNumber: 7,
          lines: [
            { content: "פרק 1" },
            { content: "הילד שנשאר בחיים" },
          ],
        },
      ],
      paragraphs: [
        {
          content: "פרק 1 הילד שנשאר בחיים",
          boundingRegions: [{ pageNumber: 7 }],
        },
        {
          content: "אדון וגברת דַרְסְלִי",
          boundingRegions: [{ pageNumber: 7 }],
        },
      ],
      languages: [{ locale: "he", confidence: 1 }],
    },
  };

  assert.equal(normalizeAnalyzeResultPayload(response), response.analyzeResult);

  const book = buildBook(response, { title: "הארי פוטר" });

  assert.equal(book.language, "he");
  assert.equal(book.sections.length, 1);
  assert.equal(book.sections[0].pageNumber, 7);
  assert.equal(book.sections[0].title, "Page 7");
  assert.equal(book.sections[0].displayTitle, null);
  assert.equal(book.sections[0].body[0].text, "פרק 1 הילד שנשאר בחיים");
});

test("mergeAnalyzeResults offsets page numbers and content spans across chunks", () => {
  const merged = mergeAnalyzeResults([
    {
      pageOffset: 0,
      analyzeResult: {
        apiVersion: "2024-11-30",
        modelId: "prebuilt-read",
        stringIndexType: "utf16CodeUnit",
        content: "one",
        contentFormat: "text",
        pages: [{ pageNumber: 1, spans: [{ offset: 0, length: 3 }] }],
        paragraphs: [
          {
            content: "one",
            spans: [{ offset: 0, length: 3 }],
            boundingRegions: [{ pageNumber: 1 }],
          },
        ],
        languages: [{ locale: "en", spans: [{ offset: 0, length: 3 }] }],
        styles: [],
      },
    },
    {
      pageOffset: 2,
      analyzeResult: {
        apiVersion: "2024-11-30",
        modelId: "prebuilt-read",
        stringIndexType: "utf16CodeUnit",
        content: "two",
        contentFormat: "text",
        pages: [{ pageNumber: 1, spans: [{ offset: 0, length: 3 }] }],
        paragraphs: [
          {
            content: "two",
            spans: [{ offset: 0, length: 3 }],
            boundingRegions: [{ pageNumber: 1 }],
          },
        ],
        languages: [{ locale: "en", spans: [{ offset: 0, length: 3 }] }],
        styles: [],
      },
    },
  ]);

  assert.equal(merged.content, "one\ntwo");
  assert.deepEqual(merged.pages.map((page) => page.pageNumber), [1, 3]);
  assert.equal(merged.paragraphs[1].boundingRegions[0].pageNumber, 3);
  assert.equal(merged.paragraphs[1].spans[0].offset, 4);
});

test("buildBook marks Hebrew documents as rtl", () => {
  const book = buildBook({
    pages: [{ pageNumber: 7 }],
    paragraphs: [
      {
        content: "שלום עולם",
        boundingRegions: [{ pageNumber: 7 }],
      },
    ],
    languages: [{ locale: "he" }],
  });

  assert.equal(isRtlLanguage("he"), true);
  assert.equal(inferTextDirection("שלום עולם", "en"), "rtl");
  assert.equal(book.direction, "rtl");
  assert.equal(book.sections[0].direction, "rtl");
});

test("inferLanguageFromText detects Hebrew script", () => {
  assert.equal(inferLanguageFromText("שלום עולם"), "he");
  assert.equal(inferLanguageFromText("Hello world"), "en");
});

test("buildBook infers Hebrew when Azure does not return languages", () => {
  const book = buildBook({
    pages: [{ pageNumber: 1 }],
    paragraphs: [
      {
        content: "הארי פוטר ואבן החכמים",
        boundingRegions: [{ pageNumber: 1 }],
      },
    ],
  });

  assert.equal(book.language, "he");
  assert.equal(book.direction, "rtl");
  assert.equal(book.sections[0].language, "he");
  assert.equal(book.sections[0].direction, "rtl");
});

test("writeEpub emits rtl metadata for Hebrew books", async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ocr-coverter-"));
  const outputPath = path.join(tempDir, "rtl.epub");
  const book = buildBook(
    {
      pages: [{ pageNumber: 1 }],
      paragraphs: [
        {
          content: "הארי פוטר ואבן החכמים",
          role: "title",
          boundingRegions: [{ pageNumber: 1 }],
        },
        {
          content: "שלום עולם",
          boundingRegions: [{ pageNumber: 1 }],
        },
      ],
    },
    {
      title: "הארי פוטר ואבן החכמים",
    },
  );

  await writeEpub(book, outputPath);

  const archive = await JSZip.loadAsync(await fs.readFile(outputPath));
  const contentOpf = await archive.file("OEBPS/content.opf").async("string");
  const nav = await archive.file("OEBPS/nav.xhtml").async("string");
  const firstPage = await archive.file("OEBPS/page-1.xhtml").async("string");

  assert.match(contentOpf, /<dc:language>he<\/dc:language>/);
  assert.match(contentOpf, /<spine page-progression-direction="rtl">/);
  assert.match(nav, /<html[^>]*xml:lang="he"[^>]*dir="rtl"/);
  assert.match(nav, /<body dir="rtl">/);
  assert.match(firstPage, /<html[^>]*xml:lang="he"[^>]*dir="rtl"/);
  assert.match(firstPage, /<body dir="rtl">/);
});

test("writeEpub omits synthetic page title and source label from section body", async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ocr-coverter-"));
  const outputPath = path.join(tempDir, "synthetic-title.epub");
  const book = buildBook(
    {
      pages: [{ pageNumber: 24 }],
      paragraphs: [
        {
          content: "Actual page content.",
          boundingRegions: [{ pageNumber: 24 }],
        },
      ],
    },
    {
      title: "Demo Book",
    },
  );

  await writeEpub(book, outputPath);

  const archive = await JSZip.loadAsync(await fs.readFile(outputPath));
  const page = await archive.file("OEBPS/page-24.xhtml").async("string");
  const nav = await archive.file("OEBPS/nav.xhtml").async("string");

  assert.doesNotMatch(page, /<h1>Page 24<\/h1>/);
  assert.doesNotMatch(page, /Source page 24/);
  assert.match(page, /<p>Actual page content\.<\/p>/);
  assert.match(nav, /<li><a href="page-24.xhtml">Page 24<\/a><\/li>/);
});
