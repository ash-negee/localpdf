import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowLeft,
  ArrowRight,
  ArrowUpZA,
  Camera,
  Check,
  Copy,
  FilePlus2,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { Dropzone } from '../components/Dropzone';
import { ResultPanel, type OutputArtifact } from '../components/ResultPanel';
import {
  baseName,
  formatBytes,
  parsePageRanges,
  parseSplitGroups,
  readFileBytes,
} from '../lib/format';
import {
  extractPdfPagesSingle,
  imagesToPdf,
  mergePdfs,
  organizePdfPages,
  removePdfPages,
  splitPdfToFiles,
  zipOutputs,
} from '../lib/pdfEngine';
import { renderPdfThumbnails } from '../lib/pdfjs';

/* ---------- MERGE PDF ---------- */
interface MergeItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount: number;
  thumb?: string;
}

export function MergePdfTool() {
  const [items, setItems] = useState<MergeItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);
  const addRef = useRef<HTMLInputElement | null>(null);

  const addFiles = async (files: File[]) => {
    setError('');
    try {
      const next: MergeItem[] = [];
      for (const f of files) {
        const bytes = await readFileBytes(f);
        const thumbs = await renderPdfThumbnails(bytes, 200, 1);
        const fullDoc = await import('pdf-lib').then((m) =>
          m.PDFDocument.load(bytes, { ignoreEncryption: true })
        );
        next.push({
          id: `${f.name}-${Date.now()}-${Math.random()}`,
          file: f,
          bytes,
          pageCount: fullDoc.getPageCount(),
          thumb: thumbs[0]?.dataUrl,
        });
      }
      setItems((prev) => [...prev, ...next]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load PDF file(s).');
    }
  };

  const move = (idx: number, dir: -1 | 1) => {
    setItems((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleMerge = async () => {
    if (items.length < 2) {
      setError('Add at least 2 PDF files to merge.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const merged = await mergePdfs(items.map((i) => i.bytes));
      setResult([
        {
          blob: new Blob([new Uint8Array(merged)], { type: 'application/pdf' }),
          filename: 'merged.pdf',
          label: 'Download merged PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Merge failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const totalPages = items.reduce((s, i) => s + i.pageCount, 0);
    return (
      <ResultPanel
        title="PDFs merged successfully!"
        subtitle="Your combined document was created locally with zero uploads."
        artifacts={result}
        stats={[
          { label: 'Files combined', value: String(items.length) },
          { label: 'Total pages', value: String(totalPages) },
        ]}
        onReset={() => {
          setItems([]);
          setResult(null);
        }}
      />
    );
  }

  if (items.length === 0) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Merge PDF files</h1>
        <p className="tool-stage-subtitle">
          Combine PDFs in the order you want with the easiest local PDF merger available.
        </p>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <Dropzone
          accept=".pdf,application/pdf"
          multiple
          buttonLabel="Select PDF files"
          hint="or drop multiple PDFs here"
          onFiles={addFiles}
        />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="toolbar-inline">
          <div className="toolbar-group">
            <input
              ref={addRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="visually-hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(Array.from(e.target.files));
                e.target.value = '';
              }}
            />
            <button type="button" className="btn-secondary" onClick={() => addRef.current?.click()}>
              <FilePlus2 size={16} aria-hidden="true" /> Add more PDFs
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                setItems((prev) => [...prev].sort((a, b) => a.file.name.localeCompare(b.file.name)))
              }
            >
              <ArrowDownAZ size={16} aria-hidden="true" /> A–Z
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                setItems((prev) => [...prev].sort((a, b) => b.file.name.localeCompare(a.file.name)))
              }
            >
              <ArrowUpZA size={16} aria-hidden="true" /> Z–A
            </button>
          </div>
          <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            {items.length} files &middot; {items.reduce((s, i) => s + i.pageCount, 0)} pages
          </span>
        </div>

        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}

        <div className="file-cards-grid">
          {items.map((item, idx) => (
            <div className="file-card" key={item.id}>
              <div className="file-thumb-box">
                <span className="page-badge">{idx + 1}</span>
                {item.thumb ? (
                  <img src={item.thumb} alt={`Preview of ${item.file.name}`} />
                ) : (
                  <span style={{ color: 'var(--ink-muted)', fontSize: '0.8rem' }}>PDF</span>
                )}
              </div>
              <div className="file-card-name" title={item.file.name}>
                {item.file.name}
              </div>
              <div className="file-card-meta">
                {item.pageCount} page{item.pageCount === 1 ? '' : 's'} &middot; {formatBytes(item.file.size)}
              </div>
              <div className="file-card-actions">
                <div style={{ display: 'flex', gap: '0.25rem' }}>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label={`Move ${item.file.name} left`}
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label={`Move ${item.file.name} right`}
                    disabled={idx === items.length - 1}
                    onClick={() => move(idx, 1)}
                  >
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  className="mini-icon-btn danger"
                  aria-label={`Remove ${item.file.name}`}
                  onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Merge PDF</h2>
        <div className="alert alert-info">
          Use the arrow buttons on each card to reorder files. Add as many PDFs as you need — everything stays on your device.
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || items.length < 2}
            onClick={handleMerge}
          >
            {busy ? 'Merging...' : 'Merge PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- SPLIT PDF ---------- */
export function SplitPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [mode, setMode] = useState<'ranges' | 'fixed' | 'all'>('ranges');
  const [rangeText, setRangeText] = useState('1-1');
  const [fixedCount, setFixedCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    setError('');
    try {
      const f = files[0];
      const b = await readFileBytes(f);
      const t = await renderPdfThumbnails(b, 180, 100);
      setFile(f);
      setBytes(b);
      setThumbs(t.map((x) => x.dataUrl));
      setRangeText(t.length > 1 ? `1-${Math.ceil(t.length / 2)}, ${Math.ceil(t.length / 2) + 1}-${t.length}` : '1');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read PDF.');
    }
  };

  const handleSplit = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    setError('');
    try {
      let groups: number[][] = [];
      const total = thumbs.length;
      if (mode === 'all') {
        groups = Array.from({ length: total }, (_, i) => [i]);
      } else if (mode === 'fixed') {
        const step = Math.max(1, fixedCount);
        for (let i = 0; i < total; i += step) {
          const g: number[] = [];
          for (let j = i; j < Math.min(total, i + step); j++) g.push(j);
          groups.push(g);
        }
      } else {
        groups = parseSplitGroups(rangeText, total);
      }

      if (groups.length === 0) throw new Error('Enter valid page ranges (e.g. 1-3, 4-6).');
      const prefix = baseName(file.name);
      const parts = await splitPdfToFiles(bytes, groups, prefix);

      if (parts.length === 1) {
        setResult([{ blob: parts[0].blob, filename: parts[0].filename, label: 'Download split PDF' }]);
      } else {
        const zip = await zipOutputs(parts);
        setResult([
          {
            blob: zip,
            filename: `${prefix}-split.zip`,
            label: `Download ZIP (${parts.length} PDFs)`,
          },
        ]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Split failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF split complete!"
        artifacts={result}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setThumbs([]);
          setResult(null);
        }}
      />
    );
  }

  if (!file || !bytes) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Split PDF file</h1>
        <p className="tool-stage-subtitle">
          Separate one page or a whole set into independent PDF files.
        </p>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="toolbar-inline">
          <strong>{file.name}</strong>
          <span style={{ color: 'var(--ink-secondary)', fontSize: '0.86rem' }}>
            {thumbs.length} pages &middot; {formatBytes(file.size)}
          </span>
        </div>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <div className="file-cards-grid">
          {thumbs.map((src, i) => (
            <div className="file-card" key={i}>
              <div className="file-thumb-box">
                <span className="page-badge">{i + 1}</span>
                <img src={src} alt={`Page ${i + 1}`} />
              </div>
              <div className="file-card-meta">Page {i + 1}</div>
            </div>
          ))}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Split options</h2>
        <div className="segmented" role="group" aria-label="Split mode">
          <button type="button" aria-pressed={mode === 'ranges'} onClick={() => setMode('ranges')}>
            Ranges
          </button>
          <button type="button" aria-pressed={mode === 'fixed'} onClick={() => setMode('fixed')}>
            Fixed
          </button>
          <button type="button" aria-pressed={mode === 'all'} onClick={() => setMode('all')}>
            Every page
          </button>
        </div>

        {mode === 'ranges' && (
          <div className="field">
            <label htmlFor="split-ranges">Page ranges (comma-separated)</label>
            <input
              id="split-ranges"
              className="input"
              value={rangeText}
              onChange={(e) => setRangeText(e.target.value)}
              placeholder="e.g. 1-3, 4-5, 7"
            />
            <p className="field-hint">Each comma-separated range becomes its own PDF file.</p>
          </div>
        )}

        {mode === 'fixed' && (
          <div className="field">
            <label htmlFor="split-fixed">Pages per PDF</label>
            <input
              id="split-fixed"
              type="number"
              min={1}
              max={thumbs.length}
              className="input"
              value={fixedCount}
              onChange={(e) => setFixedCount(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>
        )}

        {mode === 'all' && (
          <div className="alert alert-info">
            All {thumbs.length} pages will be exported as separate PDFs inside a single ZIP archive.
          </div>
        )}

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleSplit}
          >
            {busy ? 'Splitting...' : 'Split PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- REMOVE PAGES ---------- */
export function RemovePagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [rangeText, setRangeText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    setError('');
    try {
      const f = files[0];
      const b = await readFileBytes(f);
      const t = await renderPdfThumbnails(b, 180, 120);
      setFile(f);
      setBytes(b);
      setThumbs(t.map((x) => x.dataUrl));
      setRemoved(new Set());
      setRangeText('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load PDF.');
    }
  };

  const toggle = (idx: number) => {
    setRemoved((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    setError('');
    try {
      const out = await removePdfPages(bytes, removed);
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-removed.pdf`,
          label: 'Download PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove pages.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="Pages removed!"
        artifacts={result}
        stats={[
          { label: 'Removed', value: String(removed.size) },
          { label: 'Remaining', value: String(thumbs.length - removed.size) },
        ]}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setThumbs([]);
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Remove PDF pages</h1>
        <p className="tool-stage-subtitle">
          Click the pages you want to delete and save a clean PDF instantly.
        </p>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="toolbar-inline">
          <strong>{file.name}</strong>
          <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            {removed.size} marked for removal
          </span>
        </div>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <div className="file-cards-grid">
          {thumbs.map((src, i) => {
            const isRem = removed.has(i);
            return (
              <button
                type="button"
                key={i}
                className={`file-card${isRem ? ' is-removed' : ''}`}
                style={{ textAlign: 'left', cursor: 'pointer' }}
                onClick={() => toggle(i)}
                aria-pressed={isRem}
              >
                <div className="file-thumb-box">
                  <span className="page-badge">{i + 1}</span>
                  {isRem && (
                    <span className="check-badge" style={{ background: 'var(--danger)' }}>
                      <Trash2 size={12} aria-hidden="true" />
                    </span>
                  )}
                  <img src={src} alt={`Page ${i + 1}`} />
                </div>
                <div className="file-card-meta">{isRem ? 'Will be removed' : `Keep page ${i + 1}`}</div>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Remove pages</h2>
        <div className="field">
          <label htmlFor="remove-range">Or type pages to remove</label>
          <input
            id="remove-range"
            className="input"
            placeholder="e.g. 2, 4-6"
            value={rangeText}
            onChange={(e) => {
              setRangeText(e.target.value);
              const idxs = parsePageRanges(e.target.value, thumbs.length);
              setRemoved(new Set(idxs));
            }}
          />
          <p className="field-hint">Click thumbnails or enter page numbers above.</p>
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || removed.size === 0 || removed.size >= thumbs.length}
            onClick={handleRun}
          >
            {busy ? 'Removing...' : 'Remove pages'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- EXTRACT PAGES ---------- */
export function ExtractPagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [separate, setSeparate] = useState(false);
  const [rangeText, setRangeText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    setError('');
    try {
      const f = files[0];
      const b = await readFileBytes(f);
      const t = await renderPdfThumbnails(b, 180, 120);
      setFile(f);
      setBytes(b);
      setThumbs(t.map((x) => x.dataUrl));
      setSelected(new Set(t.length > 0 ? [0] : []));
      setRangeText(t.length > 0 ? '1' : '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load PDF.');
    }
  };

  const toggle = (idx: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    const indices = Array.from(selected).sort((a, b) => a - b);
    if (indices.length === 0) {
      setError('Select at least one page.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const prefix = baseName(file.name);
      if (separate && indices.length > 1) {
        const parts = await splitPdfToFiles(
          bytes,
          indices.map((i) => [i]),
          prefix
        );
        const zip = await zipOutputs(parts);
        setResult([
          { blob: zip, filename: `${prefix}-extracted.zip`, label: `Download ZIP (${parts.length} PDFs)` },
        ]);
      } else {
        const out = await extractPdfPagesSingle(bytes, indices);
        setResult([
          {
            blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
            filename: `${prefix}-extracted.pdf`,
            label: 'Download extracted PDF',
          },
        ]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Extraction failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="Pages extracted!"
        artifacts={result}
        stats={[{ label: 'Extracted pages', value: String(selected.size) }]}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setThumbs([]);
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Extract PDF pages</h1>
        <p className="tool-stage-subtitle">
          Select the exact pages you want and save them into a new PDF or separate files.
        </p>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="toolbar-inline">
          <div className="toolbar-group">
            <strong>{file.name}</strong>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setSelected(new Set(thumbs.map((_, i) => i)))}
            >
              Select all
            </button>
            <button type="button" className="btn-secondary" onClick={() => setSelected(new Set())}>
              Clear
            </button>
          </div>
          <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            {selected.size} selected
          </span>
        </div>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <div className="file-cards-grid">
          {thumbs.map((src, i) => {
            const isSel = selected.has(i);
            return (
              <button
                type="button"
                key={i}
                className={`file-card${isSel ? ' is-selected' : ''}`}
                style={{ textAlign: 'left', cursor: 'pointer' }}
                onClick={() => toggle(i)}
                aria-pressed={isSel}
              >
                <div className="file-thumb-box">
                  <span className="page-badge">{i + 1}</span>
                  {isSel && (
                    <span className="check-badge">
                      <Check size={13} aria-hidden="true" />
                    </span>
                  )}
                  <img src={src} alt={`Page ${i + 1}`} />
                </div>
                <div className="file-card-meta">Page {i + 1}</div>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Extract pages</h2>
        <div className="field">
          <label htmlFor="extract-range">Pages to extract</label>
          <input
            id="extract-range"
            className="input"
            placeholder="e.g. 1, 3-5"
            value={rangeText}
            onChange={(e) => {
              setRangeText(e.target.value);
              setSelected(new Set(parsePageRanges(e.target.value, thumbs.length)));
            }}
          />
        </div>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={separate}
            onChange={(e) => setSeparate(e.target.checked)}
          />
          Save each extracted page as a separate PDF (ZIP)
        </label>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || selected.size === 0}
            onClick={handleRun}
          >
            {busy ? 'Extracting...' : 'Extract pages'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- ORGANIZE PDF ---------- */
interface OrgPage {
  id: string;
  sourceIndex: number;
  pageIndex: number;
  thumb: string;
  rotateDelta: number;
  sourceName: string;
}

export function OrganizePdfTool() {
  const [sources, setSources] = useState<Uint8Array[]>([]);
  const [pages, setPages] = useState<OrgPage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);
  const addRef = useRef<HTMLInputElement | null>(null);

  const addFiles = async (files: File[]) => {
    setError('');
    try {
      const newSources = [...sources];
      const newPages = [...pages];
      for (const f of files) {
        const b = await readFileBytes(f);
        const sIdx = newSources.length;
        newSources.push(b);
        const thumbs = await renderPdfThumbnails(b, 175, 120);
        thumbs.forEach((t, pIdx) => {
          newPages.push({
            id: `${sIdx}-${pIdx}-${Date.now()}-${Math.random()}`,
            sourceIndex: sIdx,
            pageIndex: pIdx,
            thumb: t.dataUrl,
            rotateDelta: 0,
            sourceName: f.name,
          });
        });
      }
      setSources(newSources);
      setPages(newPages);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load PDF.');
    }
  };

  const move = (idx: number, dir: -1 | 1) => {
    setPages((prev) => {
      const t = idx + dir;
      if (t < 0 || t >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[t]] = [copy[t], copy[idx]];
      return copy;
    });
  };

  const rotate = (id: string, delta: number) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotateDelta: (p.rotateDelta + delta + 360) % 360 } : p))
    );
  };

  const duplicate = (idx: number) => {
    setPages((prev) => {
      const item = prev[idx];
      const copy = [...prev];
      copy.splice(idx + 1, 0, { ...item, id: `dup-${Date.now()}-${Math.random()}` });
      return copy;
    });
  };

  const handleSave = async () => {
    setBusy(true);
    setError('');
    try {
      const out = await organizePdfPages(
        sources,
        pages.map((p) => ({
          sourceIndex: p.sourceIndex,
          pageIndex: p.pageIndex,
          rotateDelta: p.rotateDelta,
        }))
      );
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: 'organized.pdf',
          label: 'Download organized PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to organize PDF.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF organized!"
        artifacts={result}
        stats={[{ label: 'Total pages', value: String(pages.length) }]}
        onReset={() => {
          setSources([]);
          setPages([]);
          setResult(null);
        }}
      />
    );
  }

  if (pages.length === 0) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Organize PDF</h1>
        <p className="tool-stage-subtitle">
          Sort, reorder, rotate, duplicate, delete, or add pages from multiple PDFs in one place.
        </p>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <Dropzone
          accept=".pdf,application/pdf"
          multiple
          buttonLabel="Select PDF file"
          onFiles={addFiles}
        />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="toolbar-inline">
          <div className="toolbar-group">
            <input
              ref={addRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="visually-hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(Array.from(e.target.files));
                e.target.value = '';
              }}
            />
            <button type="button" className="btn-secondary" onClick={() => addRef.current?.click()}>
              <FilePlus2 size={16} aria-hidden="true" /> Add PDF pages
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setPages((prev) => [...prev].reverse())}
            >
              Reverse order
            </button>
          </div>
          <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            {pages.length} pages
          </span>
        </div>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <div className="file-cards-grid">
          {pages.map((p, idx) => (
            <div className="file-card" key={p.id}>
              <div className="file-thumb-box">
                <span className="page-badge">{idx + 1}</span>
                <img
                  src={p.thumb}
                  alt={`Page ${idx + 1}`}
                  style={{ transform: `rotate(${p.rotateDelta}deg)` }}
                />
              </div>
              <div className="file-card-meta" title={p.sourceName}>
                {p.sourceName} &middot; p.{p.pageIndex + 1}
              </div>
              <div className="file-card-actions">
                <div style={{ display: 'flex', gap: '2px' }}>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Move page left"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                  >
                    <ArrowLeft size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Move page right"
                    disabled={idx === pages.length - 1}
                    onClick={() => move(idx, 1)}
                  >
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Rotate page left"
                    onClick={() => rotate(p.id, -90)}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Rotate page right"
                    onClick={() => rotate(p.id, 90)}
                  >
                    <RotateCw size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Duplicate page"
                    onClick={() => duplicate(idx)}
                  >
                    <Copy size={13} aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  className="mini-icon-btn danger"
                  aria-label="Delete page"
                  disabled={pages.length === 1}
                  onClick={() => setPages((prev) => prev.filter((x) => x.id !== p.id))}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Organize PDF</h2>
        <div className="alert alert-info">
          Reorder, rotate, duplicate, or remove any page. You can also append pages from additional PDF files.
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || pages.length === 0}
            onClick={handleSave}
          >
            {busy ? 'Organizing...' : 'Organize PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- SCAN TO PDF ---------- */
export function ScanToPdfTool() {
  const [scans, setScans] = useState<{ file: File; url: string }[]>([]);
  const [enhance, setEnhance] = useState(true);
  const [grayscale, setGrayscale] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startCamera = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setError('Camera access was unavailable or denied. You can upload document photos instead.');
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `scan-${scans.length + 1}.jpg`, { type: 'image/jpeg' });
        setScans((prev) => [...prev, { file, url: URL.createObjectURL(blob) }]);
      },
      'image/jpeg',
      0.92
    );
  };

  const addFiles = (files: File[]) => {
    setScans((prev) => [
      ...prev,
      ...files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
  };

  const handleBuild = async () => {
    if (scans.length === 0) return;
    setBusy(true);
    setError('');
    try {
      stopCamera();
      const out = await imagesToPdf(
        scans.map((s) => s.file),
        {
          orientation: 'auto',
          pageSize: 'a4',
          margin: 18,
          enhanceScan: enhance,
          grayscale,
        }
      );
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: 'scanned-document.pdf',
          label: 'Download scanned PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="Scan converted to PDF!"
        artifacts={result}
        stats={[{ label: 'Pages', value: String(scans.length) }]}
        onReset={() => {
          scans.forEach((s) => URL.revokeObjectURL(s.url));
          setScans([]);
          setResult(null);
        }}
      />
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <h1 className="tool-stage-title" style={{ fontSize: '1.75rem', marginBottom: '0.4rem' }}>
          Scan to PDF
        </h1>
        <p style={{ margin: '0 0 1rem', color: 'var(--ink-secondary)' }}>
          Capture documents directly from your webcam/phone camera or drop document photos below.
        </p>
        {error && <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>{error}</div>}

        <div className="toolbar-inline">
          <div className="toolbar-group">
            {!cameraActive ? (
              <button type="button" className="btn-primary" onClick={startCamera}>
                <Camera size={16} aria-hidden="true" /> Open camera
              </button>
            ) : (
              <>
                <button type="button" className="btn-primary" onClick={captureFrame}>
                  <Camera size={16} aria-hidden="true" /> Capture page
                </button>
                <button type="button" className="btn-secondary" onClick={stopCamera}>
                  Stop camera
                </button>
              </>
            )}
          </div>
        </div>

        {cameraActive && (
          <div style={{ marginBottom: '1rem' }}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: '100%',
                maxWidth: 640,
                borderRadius: 'var(--radius-md)',
                background: '#000',
              }}
            />
          </div>
        )}

        <Dropzone
          accept="image/*"
          multiple
          buttonLabel="Upload photos to scan"
          hint="or drop JPG / PNG photos of your document"
          onFiles={addFiles}
        />

        {scans.length > 0 && (
          <div className="file-cards-grid" style={{ marginTop: '1.25rem' }}>
            {scans.map((s, idx) => (
              <div className="file-card" key={s.url}>
                <div className="file-thumb-box">
                  <span className="page-badge">{idx + 1}</span>
                  <img
                    src={s.url}
                    alt={`Scan ${idx + 1}`}
                    style={{
                      filter: enhance
                        ? grayscale
                          ? 'grayscale(1) contrast(1.45) brightness(1.08)'
                          : 'contrast(1.22) brightness(1.04)'
                        : grayscale
                          ? 'grayscale(1)'
                          : 'none',
                    }}
                  />
                </div>
                <div className="file-card-actions">
                  <span className="file-card-meta">Scan {idx + 1}</span>
                  <button
                    type="button"
                    className="mini-icon-btn danger"
                    aria-label={`Remove scan ${idx + 1}`}
                    onClick={() => {
                      URL.revokeObjectURL(s.url);
                      setScans((prev) => prev.filter((_, i) => i !== idx));
                    }}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Scan enhancement</h2>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={enhance}
            onChange={(e) => setEnhance(e.target.checked)}
          />
          Enhance document contrast &amp; brightness
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={grayscale}
            onChange={(e) => setGrayscale(e.target.checked)}
          />
          Clean black &amp; white scan filter
        </label>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || scans.length === 0}
            onClick={handleBuild}
          >
            {busy ? 'Creating PDF...' : 'Create PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}
