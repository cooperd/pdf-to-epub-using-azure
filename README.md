# OCR Converter

Convert scanned or image-heavy PDFs into EPUB files using Azure AI Document Intelligence `prebuilt-read`.

## What It Does

- Splits large PDFs into smaller chunks before OCR
- Calls Azure Document Intelligence Read OCR
- Merges chunked OCR results back into one document
- Builds an EPUB with one XHTML section per source page
- Detects RTL content and emits EPUB RTL metadata

## Project Layout

- `src/` application code
- `test/` automated tests
- `dist/` generated EPUB output
- `pdf files/` local source PDFs for manual conversion

`dist/` and `pdf files/` are ignored from Git so generated books and local source material do not get committed.

## Requirements

- Node.js 18+
- An Azure Document Intelligence resource

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy the example environment file:

```bash
cp .env.example .env
```

3. Fill in your Azure credentials in `.env`.

Expected variables:

- `DOCUMENT_INTELLIGENCE_ENDPOINT`
- `DOCUMENT_INTELLIGENCE_API_KEY`

## Commands

Install dependencies:

```bash
npm install
```

Run tests:

```bash
npm test
```

Convert a PDF to EPUB:

```bash
npm run convert -- "./pdf files/book.pdf" --title "Book Title" --author "Author Name"
```

Analyze a PDF and print raw OCR JSON:

```bash
npm run analyze -- "./pdf files/book.pdf"
```

Control OCR chunk size:

```bash
npm run convert -- "./pdf files/book.pdf" --chunk-size 4
```

Write the EPUB to a custom location:

```bash
npm run convert -- "./pdf files/book.pdf" --output ./dist/custom.epub
```

## Output

By default, generated EPUB files are written to `dist/`.

The generated EPUB currently focuses on text extraction and reading order. It does not yet reconstruct images, tables, or print layout.

## Notes

- OCR uses Azure `prebuilt-read` with the current REST SDK flow.
- RTL books are emitted with EPUB RTL direction metadata.
- Chunked processing helps avoid large single-request PDF OCR calls.

## Git Notes

Before your first push, review these local-only paths:

- `.env`
- `dist/`
- `pdf files/`
- `*.bak`

They are ignored and should stay out of the repository unless you intentionally want to track sanitized sample assets.
