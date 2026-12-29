import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Copy, FilePlus2, Trash2 } from 'lucide-react';
import { Dropzone } from '../components/Dropzone';
import { ResultPanel, type OutputArtifact } from '../components/ResultPanel';
import { baseName, formatBytes, readFileBytes } from '../lib/format';
import {
  compressPdf,
  convertToPdfA,
  imagesToPdf,
  pdfToImages,
  repairPdf,
  zipOutputs,
  type CompressionLevel,
} from '../lib/pdfEngine';
import { extractPdfEmbeddedImages } from '../lib/pdfjs';
import {
  excelToPdf,
  htmlStringToPdf,
  pdfToExcel,
  pdfToPowerPoint,
  pdfToWord,
  powerpointToPdf,
  runOcrOnPdf,
  sanitizeHtmlOffline,
  wordToPdf,
} from '../lib/officeEngine';

/* ---------- COMPRESS PDF ---------- */
export function CompressPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [level, setLevel] = useState<CompressionLevel>('recommended');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ art: OutputArtifact; before: number; after: number } | null>(null);

  const load = async (files: File[]) => {
    setError('');
    const f = files[0];
    setFile(f);
    setBytes(await readFileBytes(f));
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      const out = await compressPdf(bytes, level, setProgress);
      setResult({
        art: {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-compressed.pdf`,
          label: 'Download compressed PDF',
        },
        before: bytes.byteLength,
        after: out.byteLength,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Compression failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const pct = Math.round((1 - result.after / result.before) * 100);
    return (
      <ResultPanel
        title="PDF compressed!"
        subtitle={
          pct > 0
            ? `Your PDF is now ${pct}% smaller!`
            : 'This PDF was already tightly optimized — structural optimization applied.'
        }
        artifacts={[result.art]}
        stats={[
          { label: 'Original', value: formatBytes(result.before) },
          { label: 'Compressed', value: formatBytes(result.after) },
          { label: 'Change', value: `${pct > 0 ? '-' : '+'}${Math.abs(pct)}%` },
        ]}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Compress PDF file</h1>
        <p className="tool-stage-subtitle">
          Reduce file size right in your browser while balancing quality and readability.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="summary-card">
          <h2 style={{ margin: 0 }}>{file.name}</h2>
          <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
            Original size: <strong>{formatBytes(file.size)}</strong>
          </p>
          {busy && (
            <div className="progress-wrap">
              <progress className="styled-progress" value={progress} max={1} />
              <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                Optimizing locally... {Math.round(progress * 100)}%
              </span>
            </div>
          )}
          {error && <div className="alert alert-danger">{error}</div>}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Compression level</h2>
        {(
          [
            { id: 'extreme', title: 'Extreme compression', desc: 'Smallest size, lower image quality (rasterized)' },
            { id: 'recommended', title: 'Recommended compression', desc: 'Good quality, balanced file size reduction' },
            { id: 'less', title: 'Less compression', desc: 'High visual quality, moderate reduction' },
            { id: 'structural', title: 'Lossless structural', desc: 'Keep selectable vector text & repack streams' },
          ] as { id: CompressionLevel; title: string; desc: string }[]
        ).map((opt) => (
          <button
            type="button"
            key={opt.id}
            className="option-card"
            aria-pressed={level === opt.id}
            onClick={() => setLevel(opt.id)}
          >
            <strong>{opt.title}</strong>
            <span>{opt.desc}</span>
          </button>
        ))}

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Compressing...' : 'Compress PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- REPAIR PDF ---------- */
export function RepairPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ art: OutputArtifact; mode: string; pages: number } | null>(null);

  const handleFile = async (files: File[]) => {
    const f = files[0];
    setFile(f);
    setBusy(true);
    setError('');
    try {
      const bytes = await readFileBytes(f);
      const out = await repairPdf(bytes, (_, msg) => setStatus(msg));
      setResult({
        art: {
          blob: new Blob([new Uint8Array(out.bytes)], { type: 'application/pdf' }),
          filename: `${baseName(f.name)}-repaired.pdf`,
          label: 'Download repaired PDF',
        },
        mode: out.mode,
        pages: out.pageCount,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to repair this PDF.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF repaired!"
        subtitle={result.mode}
        artifacts={[result.art]}
        stats={[{ label: 'Pages recovered', value: String(result.pages) }]}
        onReset={() => {
          setFile(null);
          setResult(null);
          setStatus('');
        }}
      />
    );
  }

  return (
    <div className="tool-empty-stage">
      <h1 className="tool-stage-title">Repair PDF file</h1>
      <p className="tool-stage-subtitle">
        Rebuild broken cross-reference tables and recover readable pages from corrupt PDFs locally.
      </p>
      {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
      {busy ? (
        <div className="summary-card" style={{ width: '100%' }}>
          <strong>Repairing {file?.name}...</strong>
          <progress className="styled-progress" />
          <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>{status}</span>
        </div>
      ) : (
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={handleFile} />
      )}
    </div>
  );
}

/* ---------- OCR PDF ---------- */
export function OcrPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [customLang, setCustomLang] = useState<{ code: string; name: string; data: Uint8Array } | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ art: OutputArtifact; text: string } | null>(null);

  const load = async (files: File[]) => {
    setError('');
    setFile(files[0]);
    setBytes(await readFileBytes(files[0]));
  };

  const loadCustomLang = async (f: File) => {
    const data = await readFileBytes(f);
    const code = f.name.replace(/\.traineddata(\.gz)?$/i, '') || 'custom';
    setCustomLang({ code, name: f.name, data });
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      const out = await runOcrOnPdf(
        bytes,
        'eng',
        (p, s) => {
          setProgress(p);
          setStatus(s);
        },
        customLang ? { code: customLang.code, data: customLang.data } : undefined
      );
      setResult({
        art: {
          blob: new Blob([new Uint8Array(out.pdfBytes)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-ocr.pdf`,
          label: 'Download searchable PDF',
        },
        text: out.text,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OCR failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="OCR completed!"
        subtitle="Your PDF now includes an invisible, searchable, selectable text layer."
        artifacts={[
          result.art,
          {
            blob: new Blob([result.text], { type: 'text/plain;charset=utf-8' }),
            filename: `${baseName(file?.name ?? 'document')}-ocr.txt`,
            label: 'Download text (.txt)',
          },
        ]}
        extra={
          <div style={{ width: '100%', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
              <strong style={{ fontSize: '0.88rem' }}>Recognized text preview</strong>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigator.clipboard.writeText(result.text)}
              >
                <Copy size={14} aria-hidden="true" /> Copy text
              </button>
            </div>
            <pre className="code-output" style={{ maxHeight: 240 }}>{result.text || '(No text recognized)'}</pre>
          </div>
        }
        onReset={() => {
          setFile(null);
          setBytes(null);
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">OCR PDF</h1>
        <p className="tool-stage-subtitle">
          Make scanned PDFs searchable and selectable using client-side Tesseract OCR.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="summary-card">
          <h2 style={{ margin: 0 }}>{file.name}</h2>
          <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
            All OCR recognition executes 100% locally in WebAssembly using self-hosted Tesseract files and the bundled English model — zero CDN or third-party requests.
          </p>
          {busy && (
            <div className="progress-wrap">
              <progress className="styled-progress" value={progress} max={1} />
              <span style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>{status}</span>
            </div>
          )}
          {error && <div className="alert alert-danger">{error}</div>}
        </div>
      </div>
      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">OCR language</h2>
        <div className="alert alert-success">
          <strong>{customLang ? `Custom: ${customLang.name}` : 'English (eng) — Built-in'}</strong>
          <div style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
            {customLang ? 'Loaded directly from your disk in memory.' : 'Self-hosted on this site — zero external downloads.'}
          </div>
        </div>
        <div className="field">
          <span className="field-label">Need another language offline?</span>
          <label className="btn-secondary" style={{ cursor: 'pointer', textAlign: 'center' }}>
            Load local .traineddata file
            <input
              type="file"
              accept=".traineddata,.gz"
              className="visually-hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadCustomLang(f);
                e.target.value = '';
              }}
            />
          </label>
          {customLang && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setCustomLang(null)}
            >
              Revert to built-in English
            </button>
          )}
          <p className="field-hint">
            To guarantee zero 3rd-party requests, external language downloads are disabled. Provide any Tesseract <code>.traineddata</code> or <code>.traineddata.gz</code> file locally.
          </p>
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Running OCR...' : 'Run OCR'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- JPG TO PDF ---------- */
export function JpgToPdfTool() {
  const [images, setImages] = useState<{ file: File; url: string }[]>([]);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape' | 'auto'>('auto');
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [margin, setMargin] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);
  const addRef = useRef<HTMLInputElement | null>(null);

  const add = (files: File[]) => {
    setImages((prev) => [...prev, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };

  const move = (idx: number, dir: -1 | 1) => {
    setImages((prev) => {
      const t = idx + dir;
      if (t < 0 || t >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[t]] = [copy[t], copy[idx]];
      return copy;
    });
  };

  const handleRun = async () => {
    setBusy(true);
    setError('');
    try {
      const out = await imagesToPdf(
        images.map((i) => i.file),
        { orientation, pageSize, margin }
      );
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: 'images.pdf',
          label: 'Download PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="Images converted to PDF!"
        artifacts={result}
        stats={[{ label: 'Images', value: String(images.length) }]}
        onReset={() => {
          images.forEach((i) => URL.revokeObjectURL(i.url));
          setImages([]);
          setResult(null);
        }}
      />
    );
  }

  if (images.length === 0) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">JPG to PDF</h1>
        <p className="tool-stage-subtitle">
          Convert JPG, PNG, WebP, or GIF images into a single PDF. Adjust orientation and margins.
        </p>
        <Dropzone
          accept="image/*"
          multiple
          buttonLabel="Select JPG images"
          hint="or drop images here"
          onFiles={add}
        />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="toolbar-inline">
          <input
            ref={addRef}
            type="file"
            accept="image/*"
            multiple
            className="visually-hidden"
            onChange={(e) => {
              if (e.target.files) add(Array.from(e.target.files));
              e.target.value = '';
            }}
          />
          <button type="button" className="btn-secondary" onClick={() => addRef.current?.click()}>
            <FilePlus2 size={16} aria-hidden="true" /> Add more images
          </button>
          <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            {images.length} images
          </span>
        </div>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        <div className="file-cards-grid">
          {images.map((item, idx) => (
            <div className="file-card" key={item.url}>
              <div className="file-thumb-box">
                <span className="page-badge">{idx + 1}</span>
                <img src={item.url} alt={item.file.name} />
              </div>
              <div className="file-card-name">{item.file.name}</div>
              <div className="file-card-actions">
                <div style={{ display: 'flex', gap: '2px' }}>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Move image left"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                  >
                    <ArrowLeft size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Move image right"
                    disabled={idx === images.length - 1}
                    onClick={() => move(idx, 1)}
                  >
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  className="mini-icon-btn danger"
                  aria-label="Remove image"
                  onClick={() => {
                    URL.revokeObjectURL(item.url);
                    setImages((prev) => prev.filter((_, i) => i !== idx));
                  }}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Image to PDF options</h2>
        <div className="field">
          <span className="field-label">Page orientation</span>
          <div className="segmented">
            {(['auto', 'portrait', 'landscape'] as const).map((o) => (
              <button
                type="button"
                key={o}
                aria-pressed={orientation === o}
                onClick={() => setOrientation(o)}
              >
                {o[0].toUpperCase() + o.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="img-page-size">Page size</label>
          <select
            id="img-page-size"
            className="select"
            value={pageSize}
            onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter' | 'fit')}
          >
            <option value="a4">A4 (210 × 297 mm)</option>
            <option value="letter">US Letter (8.5 × 11 in)</option>
            <option value="fit">Fit (same size as image)</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="img-margin">Margin (pt): {margin}</label>
          <input
            id="img-margin"
            type="range"
            min={0}
            max={60}
            value={margin}
            onChange={(e) => setMargin(Number(e.target.value))}
          />
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Converting...' : 'Convert to PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- OFFICE -> PDF ---------- */
export function OfficeToPdfTool({ kind }: { kind: 'word' | 'powerpoint' | 'excel' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const meta =
    kind === 'word'
      ? {
          title: 'WORD to PDF',
          subtitle: 'Convert DOCX documents to PDF completely locally in your browser.',
          accept: '.docx',
          btn: 'Select WORD file',
          fn: wordToPdf,
        }
      : kind === 'powerpoint'
        ? {
            title: 'POWERPOINT to PDF',
            subtitle: 'Convert PPTX slideshows to clean PDF slides locally.',
            accept: '.pptx',
            btn: 'Select POWERPOINT file',
            fn: powerpointToPdf,
          }
        : {
            title: 'EXCEL to PDF',
            subtitle: 'Convert XLSX, XLS, and CSV spreadsheets to neatly formatted PDF tables.',
            accept: '.xlsx,.xls,.csv',
            btn: 'Select EXCEL file',
            fn: excelToPdf,
          };

  const handleFile = async (files: File[]) => {
    setBusy(true);
    setError('');
    try {
      const f = files[0];
      const out = await meta.fn(f);
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(f.name)}.pdf`,
          label: 'Download PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel title={`${meta.title} complete!`} artifacts={result} onReset={() => setResult(null)} />
    );
  }

  return (
    <div className="tool-empty-stage">
      <h1 className="tool-stage-title">{meta.title}</h1>
      <p className="tool-stage-subtitle">{meta.subtitle}</p>
      {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
      {busy ? (
        <div className="summary-card" style={{ width: '100%' }}>
          <strong>Converting locally...</strong>
          <progress className="styled-progress" />
        </div>
      ) : (
        <Dropzone accept={meta.accept} buttonLabel={meta.btn} onFiles={handleFile} />
      )}
    </div>
  );
}

/* ---------- HTML TO PDF ---------- */
export function HtmlToPdfTool() {
  const [html, setHtml] = useState(
    `<h1>Quarterly Summary</h1>\n<p>Replace this markup with your HTML document or upload an <strong>.html</strong> file.</p>\n<table style="width:100%;border-collapse:collapse;">\n  <tr><th style="border:1px solid #ccc;padding:8px;">Item</th><th style="border:1px solid #ccc;padding:8px;">Amount</th></tr>\n  <tr><td style="border:1px solid #ccc;padding:8px;">Local PDF Suite</td><td style="border:1px solid #ccc;padding:8px;">$0 / Private</td></tr>\n</table>`
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const onFile = async (files: File[]) => {
    const text = await files[0].text();
    setHtml(text);
  };

  const handleRun = async () => {
    setBusy(true);
    setError('');
    try {
      const out = await htmlStringToPdf(html);
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: 'webpage.pdf',
          label: 'Download PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'HTML conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="HTML converted to PDF!"
        artifacts={result}
        onReset={() => setResult(null)}
      />
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="toolbar-inline" style={{ margin: 0 }}>
          <h1 className="tool-stage-title" style={{ fontSize: '1.6rem' }}>HTML to PDF</h1>
          <label className="btn-secondary" style={{ cursor: 'pointer' }}>
            Upload .html file
            <input
              type="file"
              accept=".html,.htm,text/html"
              className="visually-hidden"
              onChange={(e) => {
                if (e.target.files?.length) onFile(Array.from(e.target.files));
              }}
            />
          </label>
        </div>
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="field">
          <label htmlFor="html-source">HTML Source Code</label>
          <textarea
            id="html-source"
            className="textarea"
            style={{ minHeight: 220 }}
            value={html}
            onChange={(e) => setHtml(e.target.value)}
          />
        </div>
        <div className="field">
          <span className="field-label">Live sandboxed preview (offline CSP)</span>
          <iframe
            title="HTML document preview"
            sandbox=""
            srcDoc={(() => {
              const { styles, bodyHtml } = sanitizeHtmlOffline(html);
              return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:;"><style>${styles}</style></head><body>${bodyHtml}</body></html>`;
            })()}
            style={{
              width: '100%',
              height: 300,
              background: '#fff',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-md)',
            }}
          />
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">HTML to PDF</h2>
        <div className="alert alert-info">
          For zero-upload privacy, HTML is rendered directly inside your browser (remote URL fetching is disabled because browsers block cross-origin page scraping without a proxy server).
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || !html.trim()}
            onClick={handleRun}
          >
            {busy ? 'Rendering PDF...' : 'Convert to PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- PDF TO JPG ---------- */
export function PdfToJpgTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [mode, setMode] = useState<'pages' | 'extract'>('pages');
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [scale, setScale] = useState(2);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    setFile(files[0]);
    setBytes(await readFileBytes(files[0]));
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      const prefix = baseName(file.name);
      if (mode === 'extract') {
        const imgs = await extractPdfEmbeddedImages(bytes);
        if (imgs.length === 0) throw new Error('No embedded raster images found in this PDF.');
        const zip = await zipOutputs(imgs.map((x) => ({ blob: x.blob, filename: x.name })));
        setResult([
          { blob: zip, filename: `${prefix}-images.zip`, label: `Download ZIP (${imgs.length} images)` },
        ]);
      } else {
        const outputs = await pdfToImages(bytes, format, scale, prefix, setProgress);
        if (outputs.length === 1) {
          setResult([{ blob: outputs[0].blob, filename: outputs[0].filename }]);
        } else {
          const zip = await zipOutputs(outputs);
          setResult([
            {
              blob: zip,
              filename: `${prefix}-${format === 'image/png' ? 'png' : 'jpg'}.zip`,
              label: `Download ZIP (${outputs.length} images)`,
            },
          ]);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF converted to images!"
        artifacts={result}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">PDF to JPG</h1>
        <p className="tool-stage-subtitle">
          Convert every PDF page into a crisp JPG or PNG image, or extract all embedded images.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="summary-card">
          <h2 style={{ margin: 0 }}>{file.name}</h2>
          <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>Size: {formatBytes(file.size)}</p>
          {busy && <progress className="styled-progress" value={progress} max={1} />}
          {error && <div className="alert alert-danger">{error}</div>}
        </div>
      </div>
      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Export options</h2>
        <button
          type="button"
          className="option-card"
          aria-pressed={mode === 'pages'}
          onClick={() => setMode('pages')}
        >
          <strong>Page to {format === 'image/png' ? 'PNG' : 'JPG'}</strong>
          <span>Render every page as an image file</span>
        </button>
        <button
          type="button"
          className="option-card"
          aria-pressed={mode === 'extract'}
          onClick={() => setMode('extract')}
        >
          <strong>Extract images</strong>
          <span>Pull embedded photos directly from inside the PDF</span>
        </button>
        {mode === 'pages' && (
          <>
            <div className="field">
              <span className="field-label">Format</span>
              <div className="segmented">
                <button
                  type="button"
                  aria-pressed={format === 'image/jpeg'}
                  onClick={() => setFormat('image/jpeg')}
                >
                  JPG
                </button>
                <button
                  type="button"
                  aria-pressed={format === 'image/png'}
                  onClick={() => setFormat('image/png')}
                >
                  PNG
                </button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="jpg-quality">Resolution scale ({scale}×)</label>
              <select
                id="jpg-quality"
                className="select"
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
              >
                <option value={1}>Normal (72 DPI)</option>
                <option value={2}>High (144 DPI)</option>
                <option value={3}>Ultra (216 DPI)</option>
              </select>
            </div>
          </>
        )}
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Converting...' : 'Convert to Images'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- PDF TO WORD / EXCEL / PPT / PDF-A ---------- */
export function PdfFromConvertTool({
  kind,
}: {
  kind: 'word' | 'powerpoint' | 'excel' | 'pdfa';
}) {
  const [pptMode, setPptMode] = useState<'visual' | 'editable'>('visual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const info = {
    word: {
      title: 'PDF to Word',
      subtitle: 'Convert PDF text and headings into an editable DOCX document locally.',
    },
    powerpoint: {
      title: 'PDF to PowerPoint',
      subtitle: 'Turn PDF pages into a downloadable PPTX slideshow right in your browser.',
    },
    excel: {
      title: 'PDF to Excel',
      subtitle: 'Extract tabular rows and columns straight into an XLSX spreadsheet.',
    },
    pdfa: {
      title: 'PDF to PDF/A',
      subtitle: 'Add ISO PDF/A-2b archival XMP metadata and flatten interactive fields for preservation.',
    },
  }[kind];

  const handleFile = async (files: File[]) => {
    const f = files[0];
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      const bytes = await readFileBytes(f);
      const prefix = baseName(f.name);
      if (kind === 'word') {
        const blob = await pdfToWord(bytes);
        setResult([{ blob, filename: `${prefix}.docx`, label: 'Download Word (.docx)' }]);
      } else if (kind === 'powerpoint') {
        const blob = await pdfToPowerPoint(bytes, pptMode, setProgress);
        setResult([{ blob, filename: `${prefix}.pptx`, label: 'Download PowerPoint (.pptx)' }]);
      } else if (kind === 'excel') {
        const blob = await pdfToExcel(bytes);
        setResult([{ blob, filename: `${prefix}.xlsx`, label: 'Download Excel (.xlsx)' }]);
      } else {
        const out = await convertToPdfA(bytes, prefix);
        setResult([
          {
            blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
            filename: `${prefix}-pdfa.pdf`,
            label: 'Download PDF/A',
          },
        ]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title={`${info.title} complete!`}
        artifacts={result}
        onReset={() => setResult(null)}
      />
    );
  }

  return (
    <div className="tool-empty-stage">
      <h1 className="tool-stage-title">{info.title}</h1>
      <p className="tool-stage-subtitle">{info.subtitle}</p>
      {kind === 'powerpoint' && (
        <div className="segmented" style={{ maxWidth: 340, width: '100%', marginBottom: '1.2rem' }}>
          <button
            type="button"
            aria-pressed={pptMode === 'visual'}
            onClick={() => setPptMode('visual')}
          >
            Visual slides (exact look)
          </button>
          <button
            type="button"
            aria-pressed={pptMode === 'editable'}
            onClick={() => setPptMode('editable')}
          >
            Editable text slides
          </button>
        </div>
      )}
      {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
      {busy ? (
        <div className="summary-card" style={{ width: '100%' }}>
          <strong>Converting locally...</strong>
          <progress className="styled-progress" value={progress || undefined} max={1} />
        </div>
      ) : (
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={handleFile} />
      )}
    </div>
  );
}
