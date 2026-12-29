# LocalPDF — Private Client-Side iLovePDF Clone

A 100% browser-based, zero-upload PDF toolkit implementing all **33 iLovePDF tools + Custom Workflows** completely locally in your browser. Designed to be hosted on **GitHub Pages** for free with zero backend, zero accounts, and zero trackers.

## All Included Tools (34)

- **Organize PDF (6):** Merge PDF, Split PDF, Remove pages, Extract pages, Organize PDF, Scan to PDF
- **Optimize PDF (3):** Compress PDF, Repair PDF, OCR PDF (local Tesseract.js)
- **Convert to PDF (5):** JPG to PDF, WORD to PDF, POWERPOINT to PDF, EXCEL to PDF, HTML to PDF
- **Convert from PDF (5):** PDF to JPG (pages or embedded images), PDF to Word, PDF to PowerPoint, PDF to Excel, PDF to PDF/A
- **Edit PDF (6):** Rotate PDF, Page numbers, Watermark, Crop PDF, Edit PDF, PDF Forms
- **PDF Security (5):** Unlock PDF, Protect PDF (real RC4 128-bit encryption), Sign PDF, Redact PDF (permanent high-DPI raster flatten), Compare PDF
- **PDF Intelligence (3):** AI Summarizer (local extractive NLP), Translate PDF (private workbench + optional self-hosted LibreTranslate URL), PDF to Markdown
- **Workflows (1):** Chain local tools into reusable pipelines saved in `localStorage`

## Privacy Guarantee

Every file operation executes locally inside your browser using `pdf-lib`, `pdfjs-dist` (bundled worker — no CDN), `@pdfsmaller/pdf-encrypt-lite`, `@pdfsmaller/pdf-decrypt-lite`, `jszip`, `xlsx`, `mammoth`, `docx`, `pptxgenjs`, `html2canvas`, and self-hosted `tesseract.js` (`public/tesseract/` including the English `eng.traineddata.gz` model).

- **Browser-enforced Content Security Policy (`index.html`):** Blocks all outbound requests to external third-party internet domains (`default-src 'self'; connect-src 'self' data: blob: http://localhost:* http://127.0.0.1:*; img-src 'self' data: blob:`).
- **Offline HTML sanitization:** `HTML to PDF` strips scripts, event handlers, and external `http(s)` image/style URLs before previewing or rendering.
- **Zero-upload OCR:** English OCR runs 100% locally with self-hosted assets; additional languages can be loaded from your disk via `.traineddata` / `.traineddata.gz`.
- **Translate PDF:** Never sends text to any third-party cloud API (only calls an endpoint if you manually enter your own `localhost` / `127.0.0.1` LibreTranslate URL).

## Local Development

```bash
npm install
npm run dev
```

## Build for Production

```bash
npm run build
npm run preview
```

## Deploying to GitHub Pages

1. Push this repository to GitHub with default branch `main`.
2. In your GitHub repo go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. The included workflow `.github/workflows/deploy.yml` automatically builds `dist/` and publishes it to GitHub Pages.
   - `vite.config.ts` uses `base: './'` and hash routing (`#/merge-pdf`), so it works at any `https://<username>.github.io/<repo>/` URL with zero 404s.
