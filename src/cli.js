#!/usr/bin/env node

const path = require("node:path");
const { analyzePdfInChunks } = require("./analyzePdfInChunks");
const { buildBook } = require("./bookTransformer");
const { buildOutputPath, getAzureConfig } = require("./config");
const { writeEpub } = require("./epubWriter");

function parseArgs(argv) {
  const [, , command, ...rest] = argv;
  const options = {
    command: command || "convert",
  };

  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];

    if (!options.inputPath && !token.startsWith("--")) {
      options.inputPath = token;
      continue;
    }

    if (token === "--output") {
      options.outputPath = rest[index + 1];
      index += 1;
      continue;
    }

    if (token === "--title") {
      options.title = rest[index + 1];
      index += 1;
      continue;
    }

    if (token === "--author") {
      options.author = rest[index + 1];
      index += 1;
      continue;
    }

    if (token === "--language") {
      options.language = rest[index + 1];
      index += 1;
      continue;
    }

    if (token === "--chunk-size") {
      options.chunkSize = Number(rest[index + 1]);
      index += 1;
    }
  }

  return options;
}

function printUsage() {
  console.log(`Usage:
  npm run convert -- ./input.pdf --title "Book Title" --author "Author Name"
  npm run analyze -- ./input.pdf`);
}

async function main() {
  const options = parseArgs(process.argv);

  if (!options.inputPath) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  const inputPath = path.resolve(options.inputPath);
  const azureConfig = getAzureConfig();
  const chunkSize = options.chunkSize || 2;

  console.log(
    `Analyzing ${inputPath} with Azure Document Intelligence in ${chunkSize}-page chunks...`,
  );
  const analysis = await analyzePdfInChunks(inputPath, azureConfig, {
    chunkSize,
    onChunkComplete: ({ startPage, endPage }) => {
      console.log(`Processed source pages ${startPage}-${endPage}.`);
    },
  });
  const analyzeResult = analysis.analyzeResult;

  if (options.command === "analyze") {
    console.log(JSON.stringify(analyzeResult, null, 2));
    return;
  }

  const book = buildBook(analyzeResult, {
    title: options.title,
    author: options.author,
    language: options.language,
  });

  const outputPath = buildOutputPath(inputPath, options.outputPath);
  await writeEpub(book, outputPath);

  console.log(`EPUB written to ${outputPath}`);
  console.log(`Pages processed: ${book.metadata.pageCount} of ${analysis.totalPages}`);
  console.log(`Chunks processed: ${analysis.chunkCount}`);
  console.log(`Sections generated: ${book.sections.length}`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
