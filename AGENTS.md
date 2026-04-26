# Repository Guidelines

## Project Structure & Module Organization
This repository is currently empty aside from this guide. Keep the root clean and introduce structure early:

- `src/` for application code
- `tests/` for automated tests
- `assets/` for sample images, OCR fixtures, or static resources
- `docs/` for design notes and usage examples

Name modules after their responsibility, for example `src/ocr_pipeline.py` or `src/image_preprocess.ts`. Store large sample files outside source directories.

## Build, Test, and Development Commands
No build system or task runner is configured yet. When adding one, expose a small, predictable command set and document it here. Preferred patterns:

- `make setup` or `npm install` to install dependencies
- `make test` or `npm test` to run the full test suite
- `make lint` or `npm run lint` to run static checks
- `make dev` or `npm run dev` to start local development

Avoid one-off scripts with unclear names. If a command becomes part of regular workflow, promote it into `Makefile` or package scripts.

## Coding Style & Naming Conventions
Use 4 spaces for Python, 2 spaces for JavaScript/TypeScript, and follow the formatter used by the chosen stack. Prefer:

- `snake_case` for Python modules and functions
- `camelCase` for JavaScript variables and functions
- `PascalCase` for classes and React components
- descriptive file names such as `ocr_service`, `image_parser`, or `upload_form`

Adopt automated formatting early, such as `black` and `ruff` for Python or `prettier` and `eslint` for JS/TS.

## Testing Guidelines
Place tests under `tests/` and mirror the source layout. Use names like `test_ocr_pipeline.py` or `ocr-service.test.ts`. Cover OCR edge cases explicitly, especially noisy scans, rotated text, and unsupported file formats. Add regression tests for every bug fix.

## Commit & Pull Request Guidelines
Git history is not available in this workspace, so use a clear conventional style:

- `feat: add image preprocessing pipeline`
- `fix: handle empty OCR output`
- `docs: add setup instructions`

Pull requests should include a short description, testing notes, linked issues when applicable, and before/after examples for OCR output changes.

## Security & Configuration Tips
Do not commit API keys, OCR service credentials, or real user documents. Keep secrets in `.env` files excluded by `.gitignore`, and use sanitized sample files for tests and demos.
