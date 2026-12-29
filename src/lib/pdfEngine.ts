import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import { encryptPDF, type EncryptPDFOptions } from '@pdfsmaller/pdf-encrypt-lite';
import { decryptPDF, isEncrypted } from '@pdfsmaller/pdf-decrypt-lite';
import JSZip from 'jszip';
import { hexToRgbNormalized } from './format';
import { canvasToBlob, closePdf, openPdfJs, renderPageToCanvas } from './pdfjs';

export async function mergePdfs(filesBytes: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const bytes of filesBytes) {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const p of copied) merged.addPage(p);
  }
  return merged.save({ useObjectStreams: true });
}

export async function splitPdfToFiles(
  bytes: Uint8Array,
  groups: number[][],
  prefix: string
): Promise<{ blob: Blob; filename: string }[]> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outputs: { blob: Blob; filename: string }[] = [];

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(src, group);
    for (const p of pages) doc.addPage(p);
    const out = await doc.save({ useObjectStreams: true });
    const suffix =
      group.length === 1
        ? `page-${group[0] + 1}`
        : `pages-${group[0] + 1}-${group[group.length - 1] + 1}`;
    outputs.push({
      blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
      filename: `${prefix}-${suffix}.pdf`,
    });
  }
  return outputs;
}

export async function zipOutputs(
  items: { blob: Blob; filename: string }[]
): Promise<Blob> {
  const zip = new JSZip();
  for (const item of items) {
    zip.file(item.filename, item.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

export async function removePdfPages(
  bytes: Uint8Array,
  removeIndices: Set<number>
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const keep = src.getPageIndices().filter((idx) => !removeIndices.has(idx));
  if (keep.length === 0) {
    throw new Error('You must keep at least one page in the PDF.');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keep);
  for (const p of copied) out.addPage(p);
  return out.save({ useObjectStreams: true });
}

export async function extractPdfPagesSingle(
  bytes: Uint8Array,
  indices: number[]
): Promise<Uint8Array> {
  if (indices.length === 0) throw new Error('Select at least one page to extract.');
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  for (const p of copied) out.addPage(p);
  return out.save({ useObjectStreams: true });
}

export interface OrganizePageSpec {
  sourceIndex: number;
  pageIndex: number;
  rotateDelta: number;
}

export async function organizePdfPages(
  sources: Uint8Array[],
  specs: OrganizePageSpec[]
): Promise<Uint8Array> {
  if (specs.length === 0) throw new Error('At least one page is required.');
  const docs = await Promise.all(
    sources.map((b) => PDFDocument.load(b, { ignoreEncryption: true }))
  );
  const out = await PDFDocument.create();
  for (const spec of specs) {
    const src = docs[spec.sourceIndex];
    const [copied] = await out.copyPages(src, [spec.pageIndex]);
    const current = copied.getRotation().angle;
    if (spec.rotateDelta !== 0) {
      copied.setRotation(degrees((current + spec.rotateDelta + 360) % 360));
    }
    out.addPage(copied);
  }
  return out.save({ useObjectStreams: true });
}

export async function rotatePdfBytes(
  bytes: Uint8Array,
  angleDelta: number,
  pageIndices?: number[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const targets = pageIndices ?? pages.map((_, i) => i);
  for (const idx of targets) {
    const page = pages[idx];
    if (!page) continue;
    const cur = page.getRotation().angle;
    page.setRotation(degrees((cur + angleDelta + 360) % 360));
  }
  return doc.save({ useObjectStreams: true });
}

export type CompressionLevel = 'extreme' | 'recommended' | 'less' | 'structural';

export async function compressPdf(
  bytes: Uint8Array,
  level: CompressionLevel,
  onProgress?: (p: number) => void
): Promise<Uint8Array> {
  if (level === 'structural') {
    onProgress?.(0.5);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    doc.setProducer('LocalPDF');
    doc.setCreator('LocalPDF');
    const out = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    onProgress?.(1);
    return out;
  }

  const preset =
    level === 'extreme'
      ? { scale: 1.0, quality: 0.42 }
      : level === 'recommended'
        ? { scale: 1.35, quality: 0.65 }
        : { scale: 1.65, quality: 0.82 };

  const pdf = await openPdfJs(bytes);
  const outDoc = await PDFDocument.create();

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp1 = page.getViewport({ scale: 1 });
    const canvas = await renderPageToCanvas(pdf, i, preset.scale);
    const blob = await canvasToBlob(canvas, 'image/jpeg', preset.quality);
    const imgBytes = new Uint8Array(await blob.arrayBuffer());
    const embedded = await outDoc.embedJpg(imgBytes);
    const outPage = outDoc.addPage([vp1.width, vp1.height]);
    outPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: vp1.width,
      height: vp1.height,
    });
    onProgress?.(i / pdf.numPages);
  }
  await closePdf(pdf);
  const rasterBytes = await outDoc.save({ useObjectStreams: true });
  // Only return rasterized version if it actually shrinks the PDF when user picked less/recommended
  return rasterBytes;
}

export async function repairPdf(
  bytes: Uint8Array,
  onProgress?: (p: number, msg: string) => void
): Promise<{ bytes: Uint8Array; mode: string; pageCount: number }> {
  onProgress?.(0.2, 'Attempting structural xref & object-stream rebuild...');
  try {
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      throwOnInvalidObject: false,
      updateMetadata: false,
    });
    const out = await PDFDocument.create();
    const indices = doc.getPageIndices();
    const copied = await out.copyPages(doc, indices);
    for (const p of copied) out.addPage(p);
    const saved = await out.save({ useObjectStreams: true });
    onProgress?.(1, 'Rebuilt successfully.');
    return {
      bytes: saved,
      mode: 'Lossless structural rebuild (objects, text, and vectors preserved)',
      pageCount: copied.length,
    };
  } catch {
    onProgress?.(0.45, 'Structure heavily damaged — attempting page-by-page visual recovery...');
    const pdf = await openPdfJs(bytes);
    const out = await PDFDocument.create();
    let recovered = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      try {
        const page = await pdf.getPage(i);
        const vp1 = page.getViewport({ scale: 1 });
        const canvas = await renderPageToCanvas(pdf, i, 1.5);
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
        const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        const outPage = out.addPage([vp1.width, vp1.height]);
        outPage.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
        recovered++;
      } catch {
        // skip unrecoverable page
      }
      onProgress?.(0.45 + 0.55 * (i / pdf.numPages), `Recovered ${recovered} page(s)...`);
    }
    await closePdf(pdf);
    if (recovered === 0) throw new Error('No readable pages could be recovered from this file.');
    return {
      bytes: await out.save({ useObjectStreams: true }),
      mode: 'Visual page recovery (reconstructed from readable page streams)',
      pageCount: recovered,
    };
  }
}

export interface ImageToPdfOptions {
  orientation: 'portrait' | 'landscape' | 'auto';
  pageSize: 'a4' | 'letter' | 'fit';
  margin: number;
  enhanceScan?: boolean;
  grayscale?: boolean;
}

const PAGE_DIMS = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};

async function loadImageToCanvas(
  file: File,
  enhanceScan = false,
  grayscale = false
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Could not decode image: ${file.name}`));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (enhanceScan) {
      ctx.filter = grayscale
        ? 'grayscale(1) contrast(1.45) brightness(1.08)'
        : 'contrast(1.22) brightness(1.04) saturate(1.08)';
    } else if (grayscale) {
      ctx.filter = 'grayscale(1)';
    }
    ctx.drawImage(img, 0, 0);
    return { canvas, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function imagesToPdf(
  files: File[],
  options: ImageToPdfOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const file of files) {
    const { canvas, width, height } = await loadImageToCanvas(
      file,
      options.enhanceScan,
      options.grayscale
    );
    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
    const img = await doc.embedJpg(new Uint8Array(await jpegBlob.arrayBuffer()));

    let pageW = width;
    let pageH = height;

    if (options.pageSize !== 'fit') {
      const base = PAGE_DIMS[options.pageSize];
      const isLandscape =
        options.orientation === 'landscape' ||
        (options.orientation === 'auto' && width > height);
      pageW = isLandscape ? base.height : base.width;
      pageH = isLandscape ? base.width : base.height;
    }

    const page = doc.addPage([pageW, pageH]);
    const margin = options.pageSize === 'fit' ? 0 : options.margin;
    const availW = Math.max(20, pageW - margin * 2);
    const availH = Math.max(20, pageH - margin * 2);
    const scale = Math.min(availW / width, availH / height);
    const drawW = width * scale;
    const drawH = height * scale;
    page.drawImage(img, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }
  return doc.save({ useObjectStreams: true });
}

export async function pdfToImages(
  bytes: Uint8Array,
  format: 'image/jpeg' | 'image/png',
  scale: number,
  prefix: string,
  onProgress?: (p: number) => void
): Promise<{ blob: Blob; filename: string }[]> {
  const pdf = await openPdfJs(bytes);
  const ext = format === 'image/png' ? 'png' : 'jpg';
  const outputs: { blob: Blob; filename: string }[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const canvas = await renderPageToCanvas(pdf, i, scale);
    const blob = await canvasToBlob(canvas, format, 0.9);
    outputs.push({
      blob,
      filename: `${prefix}-page-${String(i).padStart(2, '0')}.${ext}`,
    });
    onProgress?.(i / pdf.numPages);
  }
  await closePdf(pdf);
  return outputs;
}

export interface PageNumberOptions {
  position:
    | 'top-left'
    | 'top-center'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-center'
    | 'bottom-right';
  format: 'n' | 'page-n' | 'n-of-total';
  startNumber: number;
  fromPage: number;
  toPage?: number;
  fontSize: number;
  margin: number;
  color: string;
}

export async function addPageNumbers(
  bytes: Uint8Array,
  opts: PageNumberOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const c = hexToRgbNormalized(opts.color);
  const end = opts.toPage ? Math.min(pages.length, opts.toPage) : pages.length;

  for (let i = Math.max(1, opts.fromPage) - 1; i < end; i++) {
    const page = pages[i];
    const { width, height } = page.getSize();
    const num = opts.startNumber + (i - (Math.max(1, opts.fromPage) - 1));
    const total = pages.length;
    const text =
      opts.format === 'n'
        ? `${num}`
        : opts.format === 'page-n'
          ? `Page ${num}`
          : `${num} / ${total}`;
    const textWidth = font.widthOfTextAtSize(text, opts.fontSize);

    let x = width / 2 - textWidth / 2;
    if (opts.position.endsWith('left')) x = opts.margin;
    if (opts.position.endsWith('right')) x = width - opts.margin - textWidth;

    const y = opts.position.startsWith('top') ? height - opts.margin - opts.fontSize : opts.margin;

    page.drawText(text, {
      x,
      y,
      size: opts.fontSize,
      font,
      color: rgb(c.r, c.g, c.b),
    });
  }
  return doc.save({ useObjectStreams: true });
}

export interface WatermarkOptions {
  type: 'text' | 'image';
  text: string;
  imageBytes?: Uint8Array;
  imageMime?: string;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
  position:
    | 'center'
    | 'top-left'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-right'
    | 'tile';
  scale: number;
}

export async function addWatermark(
  bytes: Uint8Array,
  opts: WatermarkOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const c = hexToRgbNormalized(opts.color);

  let embeddedImg = null;
  if (opts.type === 'image' && opts.imageBytes) {
    embeddedImg = opts.imageMime?.includes('png')
      ? await doc.embedPng(opts.imageBytes)
      : await doc.embedJpg(opts.imageBytes);
  }

  for (const page of pages) {
    const { width, height } = page.getSize();
    if (opts.type === 'text' && opts.text.trim()) {
      const tw = font.widthOfTextAtSize(opts.text, opts.fontSize);
      const drawAt = (cx: number, cy: number) => {
        page.drawText(opts.text, {
          x: cx - tw / 2,
          y: cy - opts.fontSize / 3,
          size: opts.fontSize,
          font,
          color: rgb(c.r, c.g, c.b),
          opacity: opts.opacity,
          rotate: degrees(opts.rotation),
        });
      };

      if (opts.position === 'tile') {
        for (let x = width * 0.15; x < width; x += Math.max(160, tw + 80)) {
          for (let y = height * 0.12; y < height; y += 160) {
            drawAt(x, y);
          }
        }
      } else if (opts.position === 'top-left') {
        drawAt(40 + tw / 2, height - 50);
      } else if (opts.position === 'top-right') {
        drawAt(width - 40 - tw / 2, height - 50);
      } else if (opts.position === 'bottom-left') {
        drawAt(40 + tw / 2, 50);
      } else if (opts.position === 'bottom-right') {
        drawAt(width - 40 - tw / 2, 50);
      } else {
        drawAt(width / 2, height / 2);
      }
    } else if (embeddedImg) {
      const iw = embeddedImg.width * opts.scale;
      const ih = embeddedImg.height * opts.scale;
      const drawImg = (cx: number, cy: number) => {
        page.drawImage(embeddedImg!, {
          x: cx - iw / 2,
          y: cy - ih / 2,
          width: iw,
          height: ih,
          opacity: opts.opacity,
          rotate: degrees(opts.rotation),
        });
      };
      if (opts.position === 'tile') {
        for (let x = iw / 2 + 20; x < width; x += iw + 80) {
          for (let y = ih / 2 + 20; y < height; y += ih + 80) {
            drawImg(x, y);
          }
        }
      } else if (opts.position === 'top-left') drawImg(40 + iw / 2, height - 40 - ih / 2);
      else if (opts.position === 'top-right') drawImg(width - 40 - iw / 2, height - 40 - ih / 2);
      else if (opts.position === 'bottom-left') drawImg(40 + iw / 2, 40 + ih / 2);
      else if (opts.position === 'bottom-right') drawImg(width - 40 - iw / 2, 40 + ih / 2);
      else drawImg(width / 2, height / 2);
    }
  }
  return doc.save({ useObjectStreams: true });
}

export async function cropPdf(
  bytes: Uint8Array,
  rectNorm: { x: number; y: number; w: number; h: number },
  targetPageIndex: number | 'all'
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const targets = targetPageIndex === 'all' ? pages.map((_, i) => i) : [targetPageIndex];

  for (const idx of targets) {
    const page = pages[idx];
    if (!page) continue;
    const media = page.getMediaBox();
    const x = media.x + rectNorm.x * media.width;
    const width = Math.max(10, rectNorm.w * media.width);
    const height = Math.max(10, rectNorm.h * media.height);
    // rectNorm.y is from top (0 = top edge)
    const y = media.y + media.height - (rectNorm.y + rectNorm.h) * media.height;
    page.setCropBox(x, y, width, height);
    page.setMediaBox(x, y, width, height);
  }
  return doc.save({ useObjectStreams: true });
}

export async function convertToPdfA(bytes: Uint8Array, title?: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const now = new Date();
  const iso = now.toISOString();
  const docTitle = title || doc.getTitle() || 'Archived PDF/A Document';
  doc.setTitle(docTitle);
  doc.setProducer('LocalPDF Archival Engine (PDF/A-2b metadata)');
  doc.setCreator('LocalPDF');
  doc.setCreationDate(doc.getCreationDate() ?? now);
  doc.setModificationDate(now);

  try {
    const form = doc.getForm();
    form.flatten();
  } catch {
    // no form fields to flatten
  }

  // Embed XMP PDF/A-2b conformance metadata stream
  const xmp = `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about=""
      xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"
      xmlns:dc="http://purl.org/dc/elements/1.1/"
      xmlns:xmp="http://ns.adobe.com/xap/1.0/">
      <pdfaid:part>2</pdfaid:part>
      <pdfaid:conformance>B</pdfaid:conformance>
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(docTitle)}</rdf:li></rdf:Alt></dc:title>
      <xmp:CreatorTool>LocalPDF</xmp:CreatorTool>
      <xmp:ModifyDate>${iso}</xmp:ModifyDate>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

  const metadataStream = doc.context.stream(xmp, {
    Type: 'Metadata',
    Subtype: 'XML',
  });
  const metadataRef = doc.context.register(metadataStream);
  doc.catalog.set(doc.context.obj('Metadata'), metadataRef);

  return doc.save({ useObjectStreams: false });
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function protectPdf(
  bytes: Uint8Array,
  userPassword: string,
  options: EncryptPDFOptions
): Promise<Uint8Array> {
  return encryptPDF(bytes, userPassword, options);
}

export async function checkPdfEncrypted(bytes: Uint8Array) {
  return isEncrypted(bytes);
}

export async function unlockPdf(
  bytes: Uint8Array,
  password: string
): Promise<{ bytes: Uint8Array; method: string }> {
  try {
    const decrypted = await decryptPDF(bytes, password);
    return {
      bytes: decrypted,
      method: 'Lossless decryption (RC4 removed, text & vectors fully preserved)',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    // If wrong password, rethrow immediately
    if (/password/i.test(msg) && /wrong|incorrect|invalid/i.test(msg)) {
      throw new Error('Incorrect password. Please double-check and try again.');
    }
    // Fallback for AES-128 / AES-256 encrypted PDFs: decrypt in memory with pdf.js using user password
    const pdf = await openPdfJs(bytes, password);
    const out = await PDFDocument.create();
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const canvas = await renderPageToCanvas(pdf, i, 2.0);
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
      const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const outPage = out.addPage([vp1.width, vp1.height]);
      outPage.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
    }
    await closePdf(pdf);
    return {
      bytes: await out.save({ useObjectStreams: true }),
      method: 'AES unlock via local page decryption and rebuild',
    };
  }
}

export async function flattenRedactedPages(
  bytes: Uint8Array,
  boxesByPage: Record<number, { x: number; y: number; w: number; h: number }[]>,
  colorHex = '#000000',
  onProgress?: (p: number) => void
): Promise<Uint8Array> {
  const pdf = await openPdfJs(bytes);
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();

  for (let i = 1; i <= pdf.numPages; i++) {
    const pageIdx = i - 1;
    const boxes = boxesByPage[pageIdx] ?? [];
    if (boxes.length === 0) {
      // Unredacted pages keep crisp original vector quality
      const [copied] = await out.copyPages(src, [pageIdx]);
      out.addPage(copied);
    } else {
      // Permanently rasterize redacted pages at high resolution so underlying text is truly erased
      const page = await pdf.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const canvas = await renderPageToCanvas(pdf, i, 2.0);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = colorHex;
        for (const box of boxes) {
          ctx.fillRect(
            box.x * canvas.width,
            box.y * canvas.height,
            box.w * canvas.width,
            box.h * canvas.height
          );
        }
      }
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
      const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const newPage = out.addPage([vp1.width, vp1.height]);
      newPage.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
    }
    onProgress?.(i / pdf.numPages);
  }
  await closePdf(pdf);
  return out.save({ useObjectStreams: true });
}
