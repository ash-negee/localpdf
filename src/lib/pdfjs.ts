import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function openPdfJs(
  bytes: Uint8Array,
  password?: string
): Promise<PDFDocumentProxy> {
  // Always clone buffer because pdf.js may transfer/detach the underlying ArrayBuffer
  const copy = bytes.slice();
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    password: password || undefined,
    useSystemFonts: true,
  });
  return loadingTask.promise;
}

export async function closePdf(pdf: PDFDocumentProxy): Promise<void> {
  try {
    await pdf.cleanup();
  } catch {
    // ignore cleanup errors
  }
  const maybeTask = (pdf as unknown as { loadingTask?: { destroy?: () => Promise<void> } }).loadingTask;
  try {
    await maybeTask?.destroy?.();
  } catch {
    // ignore destroy errors
  }
}

export async function renderPageToCanvas(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  scale = 1,
  rotationOffset = 0
): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(pageNumber);
  const baseRotation = page.rotate || 0;
  const viewport = page.getViewport({
    scale,
    rotation: (baseRotation + rotationOffset) % 360,
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, canvas, viewport }).promise;
  return canvas;
}

export async function renderPdfThumbnails(
  bytes: Uint8Array,
  targetWidth = 220,
  maxPages = 120
): Promise<{ dataUrl: string; width: number; height: number; rotate: number }[]> {
  const pdf = await openPdfJs(bytes);
  const count = Math.min(pdf.numPages, maxPages);
  const thumbs: { dataUrl: string; width: number; height: number; rotate: number }[] = [];
  for (let i = 1; i <= count; i++) {
    const page = await pdf.getPage(i);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = targetWidth / vp1.width;
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(vp.width));
    canvas.height = Math.max(1, Math.ceil(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
    thumbs.push({
      dataUrl: canvas.toDataURL('image/jpeg', 0.78),
      width: vp1.width,
      height: vp1.height,
      rotate: page.rotate || 0,
    });
  }
  await closePdf(pdf);
  return thumbs;
}

export interface TextLineItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

export interface ExtractedLine {
  text: string;
  y: number;
  fontSize: number;
  cells: TextLineItem[];
}

export interface ExtractedPageContent {
  pageNumber: number;
  width: number;
  height: number;
  lines: ExtractedLine[];
  rawText: string;
  links: { text: string; url: string }[];
}

export async function extractPdfContent(bytes: Uint8Array): Promise<ExtractedPageContent[]> {
  const pdf = await openPdfJs(bytes);
  const pages: ExtractedPageContent[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    const items: TextLineItem[] = [];
    for (const raw of textContent.items) {
      if (!('str' in raw) || !raw.str.trim()) continue;
      const tx = raw.transform;
      const fontSize = Math.hypot(tx[0], tx[1]) || raw.height || 10;
      const x = tx[4];
      const y = viewport.height - tx[5];
      items.push({
        text: raw.str,
        x,
        y,
        width: raw.width || 0,
        height: raw.height || fontSize,
        fontSize,
      });
    }

    // Group items into lines by similar Y coordinate
    items.sort((a, b) => a.y - b.y || a.x - b.x);
    const lines: ExtractedLine[] = [];
    const yTolerance = 4;

    for (const item of items) {
      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y - item.y) <= yTolerance) {
        last.cells.push(item);
        last.fontSize = Math.max(last.fontSize, item.fontSize);
      } else {
        lines.push({
          text: '',
          y: item.y,
          fontSize: item.fontSize,
          cells: [item],
        });
      }
    }

    for (const line of lines) {
      line.cells.sort((a, b) => a.x - b.x);
      let joined = '';
      for (let i = 0; i < line.cells.length; i++) {
        const c = line.cells[i];
        if (i > 0) {
          const prev = line.cells[i - 1];
          const gap = c.x - (prev.x + prev.width);
          if (gap > c.fontSize * 0.25 && !joined.endsWith(' ') && !c.text.startsWith(' ')) {
            joined += ' ';
          }
        }
        joined += c.text;
      }
      line.text = joined.trim();
    }

    const filteredLines = lines.filter((l) => l.text.length > 0);

    // Extract link annotations
    const links: { text: string; url: string }[] = [];
    try {
      const annots = await page.getAnnotations();
      for (const a of annots) {
        if (a.subtype === 'Link' && a.url) {
          links.push({ text: a.title || a.url, url: a.url });
        }
      }
    } catch {
      // ignore annotation extraction failures
    }

    pages.push({
      pageNumber: p,
      width: viewport.width,
      height: viewport.height,
      lines: filteredLines,
      rawText: filteredLines.map((l) => l.text).join('\n'),
      links,
    });
  }

  await closePdf(pdf);
  return pages;
}

export async function extractPdfEmbeddedImages(
  bytes: Uint8Array
): Promise<{ name: string; blob: Blob }[]> {
  const pdf = await openPdfJs(bytes);
  const results: { name: string; blob: Blob }[] = [];
  const seen = new Set<string>();

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    // Rendering operator list triggers image decoding inside page.objs
    const opList = await page.getOperatorList();
    const paintOps = new Set<number>([
      pdfjsLib.OPS.paintImageXObject,
      pdfjsLib.OPS.paintInlineImageXObject,
    ]);

    for (let i = 0; i < opList.fnArray.length; i++) {
      if (!paintOps.has(opList.fnArray[i])) continue;
      const arg = opList.argsArray[i][0];
      try {
        const imgObj =
          typeof arg === 'string' && page.objs.has(arg)
            ? page.objs.get(arg)
            : typeof arg === 'object'
              ? arg
              : null;
        if (!imgObj || !imgObj.width || !imgObj.height) continue;
        const key = typeof arg === 'string' ? `${p}-${arg}` : `${p}-inline-${i}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const canvas = document.createElement('canvas');
        canvas.width = imgObj.width;
        canvas.height = imgObj.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        if (imgObj.bitmap) {
          ctx.drawImage(imgObj.bitmap, 0, 0);
        } else if (imgObj.data) {
          const data = imgObj.data as Uint8ClampedArray;
          const pixels = imgObj.width * imgObj.height;
          let rgba: Uint8ClampedArray<ArrayBuffer>;
          if (data.length === pixels * 4) {
            rgba = new Uint8ClampedArray(data);
          } else if (data.length === pixels * 3) {
            rgba = new Uint8ClampedArray(pixels * 4);
            for (let j = 0, k = 0; j < data.length; j += 3, k += 4) {
              rgba[k] = data[j];
              rgba[k + 1] = data[j + 1];
              rgba[k + 2] = data[j + 2];
              rgba[k + 3] = 255;
            }
          } else {
            continue;
          }
          const imgData = new ImageData(rgba, imgObj.width, imgObj.height);
          ctx.putImageData(imgData, 0, 0);
        } else {
          continue;
        }

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (blob) {
          results.push({
            name: `page-${p}-image-${results.length + 1}.png`,
            blob,
          });
        }
      } catch {
        // skip unsupported image stream
      }
    }
  }

  await closePdf(pdf);
  return results;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality = 0.85
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode canvas image.'));
      },
      mimeType,
      quality
    );
  });
}
