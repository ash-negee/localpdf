export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}

export function baseName(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(0, idx) : filename;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToRgbNormalized(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

export async function readFileBytes(file: File): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}

/** Decode a base64 or URI-encoded data: URL purely in memory without calling fetch(). */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) throw new Error('Invalid data URL.');
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  if (/;base64/i.test(header)) {
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  return new TextEncoder().encode(decodeURIComponent(body));
}

/**
 * Parse a human page range string such as "1-3, 5, 8-10" into sorted unique 0-based indices.
 */
export function parsePageRanges(input: string, maxPages: number): number[] {
  const result = new Set<number>();
  const parts = input
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const match = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!match) continue;
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    const lo = Math.max(1, Math.min(start, end));
    const hi = Math.min(maxPages, Math.max(start, end));
    for (let p = lo; p <= hi; p++) {
      result.add(p - 1);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

/**
 * Parse a range expression into groups of 0-based page indices for Split PDF.
 */
export function parseSplitGroups(input: string, maxPages: number): number[][] {
  const groups: number[][] = [];
  const parts = input
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const match = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!match) continue;
    const start = Math.max(1, Math.min(maxPages, Number(match[1])));
    const end = match[2] ? Math.max(1, Math.min(maxPages, Number(match[2]))) : start;
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    const pages: number[] = [];
    for (let p = lo; p <= hi; p++) pages.push(p - 1);
    if (pages.length > 0) groups.push(pages);
  }
  return groups;
}
