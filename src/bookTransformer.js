function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeAnalyzeResultPayload(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Expected an Azure Document Intelligence response object.");
  }

  if (payload.analyzeResult && typeof payload.analyzeResult === "object") {
    return payload.analyzeResult;
  }

  return payload;
}

function normalizeWhitespace(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

function isRtlLanguage(language) {
  return /^(ar|fa|he|ku|ps|sd|ug|ur|yi)(-|$)/i.test(String(language || ""));
}

function inferLanguageFromText(text) {
  const value = String(text || "");

  if (/[\u0590-\u05FF]/.test(value)) {
    return "he";
  }

  if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(value)) {
    return "ar";
  }

  return "en";
}

function inferTextDirection(text, language) {
  if (isRtlLanguage(language)) {
    return "rtl";
  }

  const value = String(text || "");
  const rtlMatches = value.match(/[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || [];
  const ltrMatches = value.match(/[A-Za-z]/g) || [];

  if (rtlMatches.length > ltrMatches.length) {
    return "rtl";
  }

  return "ltr";
}

function toParagraph(content, role) {
  const text = normalizeWhitespace(content);
  if (!text) {
    return null;
  }

  return {
    text,
    role: role || "body",
  };
}

function paragraphsFromResult(analyzeResult) {
  const paragraphs = analyzeResult.paragraphs || [];

  if (paragraphs.length > 0) {
    return paragraphs
      .map((paragraph) => {
        const firstRegion = paragraph.boundingRegions?.[0];
        const block = toParagraph(paragraph.content, paragraph.role);

        if (!block || !firstRegion?.pageNumber) {
          return null;
        }

        return {
          ...block,
          pageNumber: firstRegion.pageNumber,
        };
      })
      .filter(Boolean);
  }

  return (analyzeResult.pages || []).flatMap((page) =>
    (page.lines || [])
      .map((line) => toParagraph(line.content))
      .filter(Boolean)
      .map((block) => ({
        ...block,
        pageNumber: page.pageNumber,
      })),
  );
}

function splitTitleAndBody(blocks) {
  const pageTitle = blocks.find((block) => block.role === "title" || block.role === "sectionHeading");
  const syntheticTitle = !pageTitle;
  const title = pageTitle ? pageTitle.text : `Page ${blocks[0]?.pageNumber || 1}`;

  const body = blocks
    .filter((block) => block !== pageTitle)
    .map((block) => ({
      text: block.text,
      kind: block.role === "title" || block.role === "sectionHeading" ? "heading" : "paragraph",
    }));

  return { title, body, syntheticTitle };
}

function buildBook(analyzeResult, options = {}) {
  const normalizedResult = normalizeAnalyzeResultPayload(analyzeResult);
  const fallbackText = [
    normalizedResult.content,
    ...(normalizedResult.paragraphs || []).map((paragraph) => paragraph.content),
    ...(normalizedResult.pages || []).flatMap((page) =>
      (page.lines || []).map((line) => line.content),
    ),
  ]
    .filter(Boolean)
    .join(" ");
  const resolvedLanguage =
    options.language ||
    normalizedResult.languages?.[0]?.locale ||
    inferLanguageFromText(fallbackText);
  const grouped = new Map();

  for (const block of paragraphsFromResult(normalizedResult)) {
    const pageBlocks = grouped.get(block.pageNumber) || [];
    pageBlocks.push(block);
    grouped.set(block.pageNumber, pageBlocks);
  }

  const sections = [...grouped.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([pageNumber, blocks]) => {
      const { title, body, syntheticTitle } = splitTitleAndBody(blocks);
      const sectionText = [title, ...body.map((block) => block.text)].join(" ");
      return {
        id: `page-${pageNumber}`,
        title,
        displayTitle: syntheticTitle ? null : title,
        pageNumber,
        language: resolvedLanguage,
        direction: inferTextDirection(sectionText, resolvedLanguage),
        body,
        syntheticTitle,
      };
    });

  const bookDirection = inferTextDirection(
    normalizedResult.content || sections.map((section) => section.title).join(" "),
    resolvedLanguage,
  );

  return {
    title: options.title || "Untitled OCR Conversion",
    author: options.author || "Unknown",
    language: resolvedLanguage,
    direction: bookDirection,
    sections,
    metadata: {
      pageCount: normalizedResult.pages?.length || sections.length,
    },
  };
}

module.exports = {
  buildBook,
  escapeXml,
  inferLanguageFromText,
  inferTextDirection,
  isRtlLanguage,
  normalizeAnalyzeResultPayload,
};
