const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { PDFDocument } = require("pdf-lib");

async function splitPdfIntoChunks(filePath, chunkSize) {
  const sourceBytes = await fs.readFile(filePath);
  const sourcePdf = await PDFDocument.load(sourceBytes);
  const totalPages = sourcePdf.getPageCount();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ocr-converter-"));
  const chunks = [];

  for (let startPage = 0; startPage < totalPages; startPage += chunkSize) {
    const endPage = Math.min(startPage + chunkSize, totalPages);
    const chunkPdf = await PDFDocument.create();
    const copiedPages = await chunkPdf.copyPages(
      sourcePdf,
      Array.from({ length: endPage - startPage }, (_, index) => startPage + index),
    );

    for (const page of copiedPages) {
      chunkPdf.addPage(page);
    }

    const outputBytes = await chunkPdf.save();
    const chunkPath = path.join(tempDir, `chunk-${startPage + 1}-${endPage}.pdf`);
    await fs.writeFile(chunkPath, outputBytes);

    chunks.push({
      chunkPath,
      startPage: startPage + 1,
      endPage,
    });
  }

  return {
    chunks,
    totalPages,
    cleanup: async () => {
      await fs.rm(tempDir, { recursive: true, force: true });
    },
  };
}

module.exports = {
  splitPdfIntoChunks,
};
