import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import PptxGenJS from 'pptxgenjs';
import html2canvas from 'html2canvas';
import {
  canvasToBlob,
  closePdf,
  extractPdfContent,
  openPdfJs,
  renderPageToCanvas,
  type ExtractedPageContent,
} from './pdfjs';

/** Strip scripts, event handlers, and external URLs so pasted HTML cannot phone home. */
export function sanitizeHtmlOffline(html: string): { styles: string; bodyHtml: string } {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc
    .querySelectorAll('script, iframe, object, embed, form, link, meta, base')
    .forEach((el) => el.remove());

  const isExternalUrl = (val: string) => /^(https?:)?\/\//i.test(val.trim());

  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
      } else if ((name === 'src' || name === 'poster' || name === 'background') && isExternalUrl(attr.value)) {
        el.removeAttribute(attr.name);
      } else if (name === 'srcset') {
        el.removeAttribute(attr.name);
      } else if (name === 'style') {
        el.setAttribute(
          'style',
          attr.value
            .replace(/@import[^;]*;?/gi, '')
            .replace(/url\(\s*['"]?(?:https?:)?\/\/[^)]*\)/gi, 'none')
        );
      }
    }
  });

  const styles = Array.from(doc.querySelectorAll('style'))
    .map((s) =>
      (s.textContent || '')
        .replace(/@import[^;]*;?/gi, '')
        .replace(/url\(\s*['"]?(?:https?:)?\/\/[^)]*\)/gi, 'none')
    )
    .join('\n');

  return { styles, bodyHtml: doc.body.innerHTML };
}

/** Convert HTML string into a multi-page PDF rendered entirely in the browser. */
export async function htmlStringToPdf(html: string): Promise<Uint8Array> {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = '794px'; // A4 width at 96 dpi
  host.style.background = '#ffffff';
  host.style.color = '#111827';
  host.style.padding = '36px 42px';
  host.style.fontFamily =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
  host.style.lineHeight = '1.55';
  host.style.fontSize = '14px';

  const { styles, bodyHtml } = sanitizeHtmlOffline(html);
  if (styles) {
    const styleEl = document.createElement('style');
    styleEl.textContent = styles;
    host.appendChild(styleEl);
  }
  const contentWrap = document.createElement('div');
  contentWrap.innerHTML = bodyHtml;
  host.appendChild(contentWrap);
  document.body.appendChild(host);

  try {
    const canvas = await html2canvas(host, {
      scale: 1.75,
      backgroundColor: '#ffffff',
      useCORS: false,
      allowTaint: false,
      logging: false,
    });
    return sliceCanvasIntoPdf(canvas);
  } finally {
    host.remove();
  }
}

async function sliceCanvasIntoPdf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const pageW = 595.28; // A4 pt
  const pageH = 841.89;
  const pxPerPt = canvas.width / pageW;
  const sliceHeightPx = Math.floor(pageH * pxPerPt);

  const pdfDoc = await PDFDocument.create();
  for (let y = 0; y < canvas.height; y += sliceHeightPx) {
    const h = Math.min(sliceHeightPx, canvas.height - y);
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = h;
    const ctx = slice.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    const blob = await canvasToBlob(slice, 'image/jpeg', 0.9);
    const img = await pdfDoc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    const page = pdfDoc.addPage([pageW, pageH]);
    const drawH = h / pxPerPt;
    page.drawImage(img, {
      x: 0,
      y: pageH - drawH,
      width: pageW,
      height: drawH,
    });
  }
  return pdfDoc.save({ useObjectStreams: true });
}

/** Word (.docx) -> PDF locally using mammoth + html2canvas + pdf-lib */
export async function wordToPdf(file: File): Promise<Uint8Array> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  const styled = `
    <style>
      h1 { font-size: 24px; margin: 0 0 12px; color: #111; }
      h2 { font-size: 19px; margin: 18px 0 8px; color: #1f2937; }
      h3 { font-size: 16px; margin: 14px 0 6px; color: #374151; }
      p { margin: 0 0 10px; }
      table { width: 100%; border-collapse: collapse; margin: 12px 0; }
      td, th { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
      img { max-width: 100%; height: auto; }
    </style>
    ${result.value}
  `;
  return htmlStringToPdf(styled);
}

/** Excel (.xlsx / .xls / .csv) -> PDF locally using SheetJS */
export async function excelToPdf(file: File): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const chunks: string[] = [];

  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    const htmlTable = XLSX.utils.sheet_to_html(sheet, { editable: false });
    chunks.push(`<h2 style="margin:18px 0 8px;font-size:17px;border-bottom:2px solid #217346;padding-bottom:4px;color:#111;">${escapeHtml(sheetName)}</h2>${htmlTable}`);
  }
  const styled = `
    <style>
      table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 16px; }
      td, th { border: 1px solid #d1d5db; padding: 4px 6px; vertical-align: top; color: #111; }
      tr:nth-child(even) td { background: #f8fafc; }
    </style>
    ${chunks.join('\n')}
  `;
  return htmlStringToPdf(styled);
}

/** PowerPoint (.pptx) -> PDF locally by parsing slide XML from the PPTX zip */
export async function powerpointToPdf(file: File): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);
  const slideKeys = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      return na - nb;
    });

  if (slideKeys.length === 0) {
    throw new Error('No slides found inside this PPTX file.');
  }

  const pdfDoc = await PDFDocument.create();
  const slideW = 960;
  const slideH = 540;

  for (let i = 0; i < slideKeys.length; i++) {
    const xmlStr = await zip.files[slideKeys[i]].async('string');
    const xml = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const paragraphs = Array.from(xml.getElementsByTagName('a:p'))
      .map((p) =>
        Array.from(p.getElementsByTagName('a:t'))
          .map((t) => t.textContent ?? '')
          .join('')
          .trim()
      )
      .filter(Boolean);

    const canvas = document.createElement('canvas');
    canvas.width = slideW * 1.5;
    canvas.height = slideH * 1.5;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.scale(1.5, 1.5);

    // Crisp slide background with subtle accent bar
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slideW, slideH);
    ctx.fillStyle = '#d24726';
    ctx.fillRect(0, 0, slideW, 10);

    // Slide number
    ctx.fillStyle = '#6b7280';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(`Slide ${i + 1} / ${slideKeys.length}`, slideW - 110, slideH - 22);

    // Title
    let cursorY = 76;
    if (paragraphs.length > 0) {
      ctx.fillStyle = '#111827';
      ctx.font = '700 30px sans-serif';
      cursorY = drawWrappedText(ctx, paragraphs[0], 56, cursorY, slideW - 112, 38);
      cursorY += 20;
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(56, cursorY - 12, slideW - 112, 2);
      cursorY += 18;
    }

    // Body bullets
    ctx.fillStyle = '#374151';
    ctx.font = '400 19px sans-serif';
    for (let b = 1; b < paragraphs.length; b++) {
      if (cursorY > slideH - 48) break;
      ctx.fillStyle = '#d24726';
      ctx.beginPath();
      ctx.arc(66, cursorY - 6, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#374151';
      cursorY = drawWrappedText(ctx, paragraphs[b], 82, cursorY, slideW - 138, 28);
      cursorY += 12;
    }

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
    const img = await pdfDoc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    const page = pdfDoc.addPage([720, 405]);
    page.drawImage(img, { x: 0, y: 0, width: 720, height: 405 });
  }

  return pdfDoc.save({ useObjectStreams: true });
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let curY = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = w;
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

/** PDF -> Word (.docx) locally using pdfjs-dist + docx */
export async function pdfToWord(bytes: Uint8Array): Promise<Blob> {
  const pages = await extractPdfContent(bytes);
  const children: Paragraph[] = [];

  for (const page of pages) {
    const sizes = page.lines.map((l) => l.fontSize).sort((a, b) => a - b);
    const medianSize = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 11;

    for (const line of page.lines) {
      if (line.fontSize >= medianSize * 1.45) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 240, after: 120 },
            children: [new TextRun({ text: line.text, bold: true })],
          })
        );
      } else if (line.fontSize >= medianSize * 1.2) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 180, after: 80 },
            children: [new TextRun({ text: line.text, bold: true })],
          })
        );
      } else {
        children.push(
          new Paragraph({
            spacing: { after: 100 },
            children: [new TextRun(line.text)],
          })
        );
      }
    }

    if (page.pageNumber < pages.length) {
      children.push(new Paragraph({ pageBreakBefore: true, children: [] }));
    }
  }

  const doc = new Document({
    sections: [{ children: children.length ? children : [new Paragraph('')] }],
  });
  return Packer.toBlob(doc);
}

/** PDF -> PowerPoint (.pptx) locally using pdfjs-dist + pptxgenjs */
export async function pdfToPowerPoint(
  bytes: Uint8Array,
  mode: 'visual' | 'editable',
  onProgress?: (p: number) => void
): Promise<Blob> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';

  if (mode === 'editable') {
    const pages = await extractPdfContent(bytes);
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      const slide = pptx.addSlide();
      const first = p.lines[0]?.text ?? `Page ${p.pageNumber}`;
      slide.addText(first, {
        x: 0.5,
        y: 0.4,
        w: 9,
        h: 0.8,
        fontSize: 22,
        bold: true,
        color: '1D1E24',
      });
      const body = p.lines
        .slice(1)
        .map((l) => l.text)
        .join('\n');
      if (body) {
        slide.addText(body, {
          x: 0.5,
          y: 1.3,
          w: 9,
          h: 3.9,
          fontSize: 12,
          color: '374151',
          valign: 'top',
        });
      }
      onProgress?.((i + 1) / pages.length);
    }
  } else {
    const pdf = await openPdfJs(bytes);
    for (let i = 1; i <= pdf.numPages; i++) {
      const canvas = await renderPageToCanvas(pdf, i, 1.5);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const slide = pptx.addSlide();
      slide.addImage({
        data: dataUrl,
        x: 0,
        y: 0,
        w: 10,
        h: 5.625,
        sizing: { type: 'contain', w: 10, h: 5.625 },
      });
      onProgress?.(i / pdf.numPages);
    }
    await closePdf(pdf);
  }

  const out = await pptx.write({ outputType: 'blob' });
  return out as Blob;
}

/** PDF -> Excel (.xlsx) locally by detecting horizontal columns from text coordinates */
export async function pdfToExcel(bytes: Uint8Array): Promise<Blob> {
  const pages = await extractPdfContent(bytes);
  const wb = XLSX.utils.book_new();

  for (const page of pages) {
    const rows: string[][] = [];
    for (const line of page.lines) {
      // Split into cells when horizontal gap > ~12pt
      const row: string[] = [];
      let current = '';
      for (let i = 0; i < line.cells.length; i++) {
        const c = line.cells[i];
        if (i > 0) {
          const prev = line.cells[i - 1];
          const gap = c.x - (prev.x + prev.width);
          if (gap > Math.max(12, c.fontSize * 1.15)) {
            row.push(current.trim());
            current = c.text;
            continue;
          }
          if (gap > c.fontSize * 0.22 && !current.endsWith(' ')) current += ' ';
        }
        current += c.text;
      }
      if (current.trim()) row.push(current.trim());
      if (row.length > 0) rows.push(row);
    }
    const ws = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['(No text detected on this page)']]);
    XLSX.utils.book_append_sheet(wb, ws, `Page ${page.pageNumber}`);
  }

  const data = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Blob([data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/** PDF -> Markdown converter with heading, list, table, and link detection */
export async function pdfToMarkdown(bytes: Uint8Array): Promise<{
  markdown: string;
  pages: ExtractedPageContent[];
}> {
  const pages = await extractPdfContent(bytes);
  const sections: string[] = [];

  for (const page of pages) {
    const sizes = page.lines.map((l) => l.fontSize).sort((a, b) => a - b);
    const median = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 11;
    const out: string[] = [];

    if (pages.length > 1) {
      out.push(`<!-- Page ${page.pageNumber} -->`);
    }

    for (const line of page.lines) {
      const text = line.text.trim();
      if (!text) continue;

      if (line.fontSize >= median * 1.5) {
        out.push(`# ${text}`);
      } else if (line.fontSize >= median * 1.22) {
        out.push(`## ${text}`);
      } else if (/^[•●▪◦\-*]\s+/.test(text)) {
        out.push(`- ${text.replace(/^[•●▪◦\-*]\s+/, '')}`);
      } else if (/^\d+[.)]\s+/.test(text)) {
        out.push(text.replace(/^(\d+)\)\s+/, '$1. '));
      } else if (line.cells.length >= 3) {
        // Check if multi-column table-like row
        const cols: string[] = [];
        let cur = '';
        for (let i = 0; i < line.cells.length; i++) {
          const c = line.cells[i];
          if (i > 0) {
            const prev = line.cells[i - 1];
            if (c.x - (prev.x + prev.width) > Math.max(14, c.fontSize * 1.3)) {
              cols.push(cur.trim());
              cur = c.text;
              continue;
            }
          }
          cur += (cur && !cur.endsWith(' ') ? ' ' : '') + c.text;
        }
        if (cur.trim()) cols.push(cur.trim());
        out.push(cols.length >= 3 ? `| ${cols.join(' | ')} |` : text);
      } else {
        out.push(text);
      }
    }

    if (page.links.length > 0) {
      out.push('');
      out.push('**Links on this page:**');
      for (const l of page.links) {
        out.push(`- [${l.text}](${l.url})`);
      }
    }

    sections.push(out.join('\n\n'));
  }

  return { markdown: sections.join('\n\n---\n\n'), pages };
}

const STOP_WORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on', 'with',
  'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her',
  'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up',
  'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'when', 'make', 'can', 'like', 'time',
  'no', 'just', 'him', 'know', 'take', 'into', 'your', 'good', 'some', 'could', 'them', 'see',
  'other', 'than', 'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think', 'also', 'back',
  'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well', 'way', 'even', 'new', 'want',
  'because', 'any', 'these', 'give', 'most', 'is', 'are', 'was', 'were', 'been', 'has', 'had',
  'may', 'more', 'very', 'such', 'should', 'each', 'those', 'both', 'here', 'must', 'being',
]);

export interface SummaryResult {
  summary: string;
  bullets: string[];
  keywords: { word: string; count: number }[];
  wordCount: number;
  sentenceCount: number;
  readingTimeMin: number;
}

/** 100% private local extractive NLP summarizer (TF-frequency + position + length scoring) */
export function summarizeTextLocal(rawText: string, sentenceRatio = 0.25): SummaryResult {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  const words = clean.match(/[A-Za-z0-9'-]+/g) ?? [];
  const wordCount = words.length;
  const readingTimeMin = Math.max(1, Math.round(wordCount / 220));

  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);

  const freq = new Map<string, number>();
  for (const w of words) {
    const low = w.toLowerCase();
    if (low.length < 3 || STOP_WORDS.has(low) || /^\d+$/.test(low)) continue;
    freq.set(low, (freq.get(low) ?? 0) + 1);
  }

  const keywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([word, count]) => ({ word, count }));

  if (sentences.length === 0) {
    return {
      summary: clean.slice(0, 500) || 'No extractable text found in this PDF.',
      bullets: clean ? [clean.slice(0, 200)] : [],
      keywords,
      wordCount,
      sentenceCount: 0,
      readingTimeMin,
    };
  }

  const scored = sentences.map((text, idx) => {
    const sWords = text.toLowerCase().match(/[a-z'-]+/g) ?? [];
    let score = 0;
    for (const w of sWords) {
      if (!STOP_WORDS.has(w) && freq.has(w)) {
        score += freq.get(w)!;
      }
    }
    const norm = score / Math.max(5, sWords.length);
    const positionBoost = idx === 0 ? 1.35 : idx < 3 ? 1.15 : 1.0;
    return { text, idx, score: norm * positionBoost };
  });

  const keepCount = Math.max(2, Math.min(12, Math.round(sentences.length * sentenceRatio)));
  const top = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, keepCount)
    .sort((a, b) => a.idx - b.idx);

  return {
    summary: top.map((t) => t.text).join(' '),
    bullets: top.map((t) => t.text),
    keywords,
    wordCount,
    sentenceCount: sentences.length,
    readingTimeMin,
  };
}

/** Local OCR PDF using self-hosted Tesseract.js — zero CDN requests */
export async function runOcrOnPdf(
  bytes: Uint8Array,
  language: string,
  onProgress?: (pct: number, status: string) => void,
  customLangData?: { code: string; data: Uint8Array }
): Promise<{ pdfBytes: Uint8Array; text: string }> {
  const { createWorker } = await import('tesseract.js');

  onProgress?.(0.05, 'Initializing self-hosted Tesseract OCR engine...');
  const dirUrl = new URL(
    'tesseract/',
    window.location.origin + window.location.pathname.replace(/[^/]*$/, '')
  ).href;

  const langArg = customLangData ? customLangData : language;
  const worker = await createWorker(langArg as unknown as string, 1, {
    workerPath: `${dirUrl}worker.min.js`,
    corePath: `${dirUrl}tesseract-core-lstm.wasm.js`,
    langPath: `${dirUrl}lang`,
    workerBlobURL: false,
    gzip: true,
    cacheMethod: 'none',
  });
  const pdf = await openPdfJs(bytes);
  const outDoc = await PDFDocument.create();
  const font = await outDoc.embedFont(StandardFonts.Helvetica);
  const allText: string[] = [];

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.((i - 1) / pdf.numPages, `Recognizing page ${i} of ${pdf.numPages}...`);
      const page = await pdf.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const canvas = await renderPageToCanvas(pdf, i, 2.0);
      const imgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
      const embedded = await outDoc.embedJpg(new Uint8Array(await imgBlob.arrayBuffer()));
      const outPage = outDoc.addPage([vp1.width, vp1.height]);
      outPage.drawImage(embedded, { x: 0, y: 0, width: vp1.width, height: vp1.height });

      const result = await worker.recognize(canvas);
      const pageText = result.data.text || '';
      allText.push(`--- Page ${i} ---\n${pageText.trim()}`);

      // Overlay invisible searchable text layer at approximate bounding boxes
      const scaleX = vp1.width / canvas.width;
      const scaleY = vp1.height / canvas.height;
      const blocks = result.data.blocks ?? [];
      for (const block of blocks) {
        for (const para of block.paragraphs ?? []) {
          for (const line of para.lines ?? []) {
            for (const word of line.words ?? []) {
              const safe = word.text.replace(/[^\x20-\x7E]/g, '');
              if (!safe) continue;
              const bb = word.bbox;
              const fontSize = Math.max(4, (bb.y1 - bb.y0) * scaleY * 0.9);
              outPage.drawText(safe, {
                x: bb.x0 * scaleX,
                y: vp1.height - bb.y1 * scaleY,
                size: fontSize,
                font,
                color: rgb(0, 0, 0),
                opacity: 0.001, // invisible but selectable & searchable!
              });
            }
          }
        }
      }
      onProgress?.(i / pdf.numPages, `Completed page ${i} of ${pdf.numPages}`);
    }
  } finally {
    await worker.terminate();
    await closePdf(pdf);
  }

  return {
    pdfBytes: await outDoc.save({ useObjectStreams: true }),
    text: allText.join('\n\n'),
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
