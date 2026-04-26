const { analyzePdfWithRead } = require("./azureReadClient");
const { splitPdfIntoChunks } = require("./pdfChunker");

function cloneWithOffset(item, offset) {
  if (!item || typeof item !== "object") {
    return item;
  }

  if (Array.isArray(item)) {
    return item.map((entry) => cloneWithOffset(entry, offset));
  }

  const clone = { ...item };

  if (typeof clone.offset === "number") {
    clone.offset += offset;
  }

  if (clone.span && typeof clone.span.offset === "number") {
    clone.span = {
      ...clone.span,
      offset: clone.span.offset + offset,
    };
  }

  if (Array.isArray(clone.spans)) {
    clone.spans = clone.spans.map((span) => ({
      ...span,
      offset: span.offset + offset,
    }));
  }

  return clone;
}

function mergeAnalyzeResults(results) {
  let contentOffset = 0;
  let mergedContent = "";
  const merged = {
    apiVersion: results[0]?.analyzeResult?.apiVersion,
    modelId: results[0]?.analyzeResult?.modelId,
    stringIndexType: results[0]?.analyzeResult?.stringIndexType,
    content: "",
    pages: [],
    paragraphs: [],
    styles: [],
    languages: [],
    contentFormat: results[0]?.analyzeResult?.contentFormat || "text",
  };

  for (const { analyzeResult, pageOffset } of results) {
    const chunkContent = analyzeResult.content || "";
    const separator = mergedContent ? "\n" : "";
    const effectiveOffset = contentOffset + separator.length;

    mergedContent += separator + chunkContent;

    merged.pages.push(
      ...(analyzeResult.pages || []).map((page) => ({
        ...cloneWithOffset(page, effectiveOffset),
        pageNumber: (page.pageNumber || 0) + pageOffset,
        words: (page.words || []).map((word) => cloneWithOffset(word, effectiveOffset)),
        lines: (page.lines || []).map((line) => cloneWithOffset(line, effectiveOffset)),
      })),
    );

    merged.paragraphs.push(
      ...(analyzeResult.paragraphs || []).map((paragraph) => ({
        ...cloneWithOffset(paragraph, effectiveOffset),
        boundingRegions: (paragraph.boundingRegions || []).map((region) => ({
          ...region,
          pageNumber: (region.pageNumber || 0) + pageOffset,
        })),
      })),
    );

    merged.styles.push(
      ...(analyzeResult.styles || []).map((style) => cloneWithOffset(style, effectiveOffset)),
    );

    merged.languages.push(
      ...(analyzeResult.languages || []).map((language) => cloneWithOffset(language, effectiveOffset)),
    );

    contentOffset = mergedContent.length;
  }

  merged.content = mergedContent;
  return merged;
}

async function analyzePdfInChunks(filePath, azureConfig, options = {}) {
  const chunkSize = options.chunkSize || 2;
  const onChunkComplete = options.onChunkComplete || (() => {});
  const split = await splitPdfIntoChunks(filePath, chunkSize);

  try {
    const results = [];

    for (const chunk of split.chunks) {
      const analyzeResult = await analyzePdfWithRead(chunk.chunkPath, azureConfig);

      results.push({
        analyzeResult,
        pageOffset: chunk.startPage - 1,
      });

      onChunkComplete({
        startPage: chunk.startPage,
        endPage: chunk.endPage,
      });
    }

    return {
      analyzeResult: mergeAnalyzeResults(results),
      totalPages: split.totalPages,
      chunkCount: split.chunks.length,
    };
  } finally {
    await split.cleanup();
  }
}

module.exports = {
  analyzePdfInChunks,
  mergeAnalyzeResults,
};
