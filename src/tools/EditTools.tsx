import { useEffect, useRef, useState } from 'react';
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFTextField,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import {
  CheckSquare,
  Circle,
  Highlighter,
  Image as ImageIcon,
  Pencil,
  RotateCcw,
  RotateCw,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { Dropzone } from '../components/Dropzone';
import { ResultPanel, type OutputArtifact } from '../components/ResultPanel';
import { baseName, hexToRgbNormalized, readFileBytes } from '../lib/format';
import {
  addPageNumbers,
  addWatermark,
  cropPdf,
  rotatePdfBytes,
  zipOutputs,
  type PageNumberOptions,
} from '../lib/pdfEngine';
import { closePdf, openPdfJs, renderPageToCanvas, renderPdfThumbnails } from '../lib/pdfjs';

/* ---------- ROTATE PDF ---------- */
interface RotateItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  thumb?: string;
  angle: number;
}

export function RotatePdfTool() {
  const [items, setItems] = useState<RotateItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    const next: RotateItem[] = [];
    for (const f of files) {
      const b = await readFileBytes(f);
      const t = await renderPdfThumbnails(b, 180, 1);
      next.push({ id: `${f.name}-${Math.random()}`, file: f, bytes: b, thumb: t[0]?.dataUrl, angle: 0 });
    }
    setItems((prev) => [...prev, ...next]);
  };

  const rotateAll = (delta: number) => {
    setItems((prev) => prev.map((x) => ({ ...x, angle: (x.angle + delta + 360) % 360 })));
  };

  const handleRun = async () => {
    setBusy(true);
    try {
      const out: { blob: Blob; filename: string }[] = [];
      for (const item of items) {
        const res = await rotatePdfBytes(item.bytes, item.angle);
        out.push({
          blob: new Blob([new Uint8Array(res)], { type: 'application/pdf' }),
          filename: `${baseName(item.file.name)}-rotated.pdf`,
        });
      }
      if (out.length === 1) {
        setResult([{ blob: out[0].blob, filename: out[0].filename, label: 'Download rotated PDF' }]);
      } else {
        setResult([
          { blob: await zipOutputs(out), filename: 'rotated-pdfs.zip', label: `Download ZIP (${out.length} PDFs)` },
        ]);
      }
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF rotated!"
        artifacts={result}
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
        <h1 className="tool-stage-title">Rotate PDF</h1>
        <p className="tool-stage-subtitle">
          Rotate single or multiple PDF files right in your browser.
        </p>
        <Dropzone accept=".pdf,application/pdf" multiple buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="file-cards-grid">
          {items.map((item) => (
            <div className="file-card" key={item.id}>
              <div className="file-thumb-box">
                <span className="page-badge">{item.angle}°</span>
                {item.thumb && (
                  <img src={item.thumb} alt={item.file.name} style={{ transform: `rotate(${item.angle}deg)` }} />
                )}
              </div>
              <div className="file-card-name">{item.file.name}</div>
              <div className="file-card-actions">
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Rotate left 90 degrees"
                    onClick={() =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, angle: (x.angle + 270) % 360 } : x))
                      )
                    }
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Rotate right 90 degrees"
                    onClick={() =>
                      setItems((prev) =>
                        prev.map((x) => (x.id === item.id ? { ...x, angle: (x.angle + 90) % 360 } : x))
                      )
                    }
                  >
                    <RotateCw size={14} aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  className="mini-icon-btn danger"
                  aria-label="Remove file"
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
        <h2 className="sidebar-title">Rotate PDF</h2>
        <div className="field-row">
          <button type="button" className="btn-secondary" onClick={() => rotateAll(-90)}>
            <RotateCcw size={16} aria-hidden="true" /> Left 90°
          </button>
          <button type="button" className="btn-secondary" onClick={() => rotateAll(90)}>
            <RotateCw size={16} aria-hidden="true" /> Right 90°
          </button>
        </div>
        <button type="button" className="btn-secondary" onClick={() => rotateAll(0)}>
          Keep / reset with arrows
        </button>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Rotating...' : 'Rotate PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- ADD PAGE NUMBERS ---------- */
export function PageNumbersTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumb, setThumb] = useState<string>('');
  const [opts, setOpts] = useState<PageNumberOptions>({
    position: 'bottom-center',
    format: 'n-of-total',
    startNumber: 1,
    fromPage: 1,
    fontSize: 12,
    margin: 26,
    color: '#222222',
  });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    const f = files[0];
    const b = await readFileBytes(f);
    const t = await renderPdfThumbnails(b, 380, 1);
    setFile(f);
    setBytes(b);
    setThumb(t[0]?.dataUrl ?? '');
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    try {
      const out = await addPageNumbers(bytes, opts);
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-numbered.pdf`,
          label: 'Download numbered PDF',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="Page numbers added!"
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
        <h1 className="tool-stage-title">Add Page Numbers</h1>
        <p className="tool-stage-subtitle">
          Insert customizable page numbers into your PDF with position, format, font size, and range options.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  const positions: PageNumberOptions['position'][] = [
    'top-left',
    'top-center',
    'top-right',
    'bottom-left',
    'bottom-center',
    'bottom-right',
  ];

  const sampleText =
    opts.format === 'n'
      ? `${opts.startNumber}`
      : opts.format === 'page-n'
        ? `Page ${opts.startNumber}`
        : `${opts.startNumber} / N`;

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="canvas-stage-wrap">
          <div className="canvas-page-frame" style={{ maxWidth: 420 }}>
            {thumb && <img src={thumb} alt="First page preview" style={{ width: '100%', display: 'block' }} />}
            <div
              style={{
                position: 'absolute',
                left: opts.position.endsWith('left') ? 20 : opts.position.endsWith('right') ? 'auto' : '50%',
                right: opts.position.endsWith('right') ? 20 : 'auto',
                top: opts.position.startsWith('top') ? 16 : 'auto',
                bottom: opts.position.startsWith('bottom') ? 16 : 'auto',
                transform: opts.position.endsWith('center') ? 'translateX(-50%)' : 'none',
                color: opts.color,
                fontSize: `${Math.max(10, opts.fontSize * 0.9)}px`,
                fontWeight: 600,
                background: 'rgba(255,255,255,0.72)',
                padding: '2px 6px',
                borderRadius: 4,
              }}
            >
              {sampleText}
            </div>
          </div>
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Page number options</h2>
        <div className="field">
          <span className="field-label">Position</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
            {positions.map((pos) => (
              <button
                type="button"
                key={pos}
                className="option-card"
                style={{ padding: '0.5rem', textAlign: 'center', fontSize: '0.74rem' }}
                aria-pressed={opts.position === pos}
                onClick={() => setOpts((o) => ({ ...o, position: pos }))}
              >
                {pos.replace('-', ' ')}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="pn-format">Format</label>
          <select
            id="pn-format"
            className="select"
            value={opts.format}
            onChange={(e) => setOpts((o) => ({ ...o, format: e.target.value as PageNumberOptions['format'] }))}
          >
            <option value="n">1, 2, 3…</option>
            <option value="page-n">Page 1, Page 2…</option>
            <option value="n-of-total">1 / Total</option>
          </select>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="pn-start">First number</label>
            <input
              id="pn-start"
              type="number"
              className="input"
              value={opts.startNumber}
              onChange={(e) => setOpts((o) => ({ ...o, startNumber: Number(e.target.value) || 1 }))}
            />
          </div>
          <div className="field">
            <label htmlFor="pn-from">From page</label>
            <input
              id="pn-from"
              type="number"
              min={1}
              className="input"
              value={opts.fromPage}
              onChange={(e) => setOpts((o) => ({ ...o, fromPage: Math.max(1, Number(e.target.value) || 1) }))}
            />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="pn-size">Font size</label>
            <input
              id="pn-size"
              type="number"
              min={6}
              max={48}
              className="input"
              value={opts.fontSize}
              onChange={(e) => setOpts((o) => ({ ...o, fontSize: Number(e.target.value) || 12 }))}
            />
          </div>
          <div className="field">
            <label htmlFor="pn-color">Color</label>
            <input
              id="pn-color"
              type="color"
              className="input"
              style={{ height: 38, padding: 2 }}
              value={opts.color}
              onChange={(e) => setOpts((o) => ({ ...o, color: e.target.value }))}
            />
          </div>
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Adding numbers...' : 'Add page numbers'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- WATERMARK PDF ---------- */
export function WatermarkTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumb, setThumb] = useState('');
  const [type, setType] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('CONFIDENTIAL');
  const [imgBytes, setImgBytes] = useState<Uint8Array | undefined>();
  const [imgMime, setImgMime] = useState<string | undefined>();
  const [imgPreview, setImgPreview] = useState('');
  const [fontSize, setFontSize] = useState(44);
  const [color, setColor] = useState('#e5322d');
  const [opacity, setOpacity] = useState(0.32);
  const [rotation, setRotation] = useState(35);
  const [position, setPosition] = useState<'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'tile'>('center');
  const [scale, setScale] = useState(0.5);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    const f = files[0];
    const b = await readFileBytes(f);
    const t = await renderPdfThumbnails(b, 380, 1);
    setFile(f);
    setBytes(b);
    setThumb(t[0]?.dataUrl ?? '');
  };

  const handleImage = async (f: File) => {
    setImgBytes(await readFileBytes(f));
    setImgMime(f.type);
    setImgPreview(URL.createObjectURL(f));
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    try {
      const out = await addWatermark(bytes, {
        type,
        text,
        imageBytes: imgBytes,
        imageMime: imgMime,
        fontSize,
        color,
        opacity,
        rotation,
        position,
        scale,
      });
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-watermarked.pdf`,
          label: 'Download watermarked PDF',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="Watermark applied!"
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
        <h1 className="tool-stage-title">Add Watermark</h1>
        <p className="tool-stage-subtitle">
          Stamp text or an image logo over every page of your PDF locally.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="canvas-stage-wrap">
          <div className="canvas-page-frame" style={{ maxWidth: 440, overflow: 'hidden' }}>
            {thumb && <img src={thumb} alt="Watermark preview" style={{ width: '100%', display: 'block' }} />}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: position.startsWith('top') ? 'flex-start' : position.startsWith('bottom') ? 'flex-end' : 'center',
                justifyContent: position.endsWith('left') ? 'flex-start' : position.endsWith('right') ? 'flex-end' : 'center',
                padding: 20,
                pointerEvents: 'none',
              }}
            >
              {type === 'text' ? (
                <span
                  style={{
                    fontSize: Math.max(14, fontSize * 0.6),
                    fontWeight: 800,
                    color,
                    opacity,
                    transform: `rotate(${-rotation}deg)`,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {text}
                </span>
              ) : (
                imgPreview && (
                  <img
                    src={imgPreview}
                    alt="Watermark"
                    style={{
                      maxWidth: `${scale * 80}%`,
                      opacity,
                      transform: `rotate(${-rotation}deg)`,
                    }}
                  />
                )
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Watermark options</h2>
        <div className="segmented">
          <button type="button" aria-pressed={type === 'text'} onClick={() => setType('text')}>
            Place text
          </button>
          <button type="button" aria-pressed={type === 'image'} onClick={() => setType('image')}>
            Place image
          </button>
        </div>

        {type === 'text' ? (
          <>
            <div className="field">
              <label htmlFor="wm-text">Watermark text</label>
              <input id="wm-text" className="input" value={text} onChange={(e) => setText(e.target.value)} />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="wm-size">Font size</label>
                <input
                  id="wm-size"
                  type="number"
                  className="input"
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value) || 36)}
                />
              </div>
              <div className="field">
                <label htmlFor="wm-color">Color</label>
                <input
                  id="wm-color"
                  type="color"
                  className="input"
                  style={{ height: 38, padding: 2 }}
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <label className="btn-secondary" style={{ cursor: 'pointer', textAlign: 'center' }}>
              Upload watermark image (PNG/JPG)
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="visually-hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) handleImage(e.target.files[0]);
                }}
              />
            </label>
            <div className="field">
              <label htmlFor="wm-scale">Scale ({Math.round(scale * 100)}%)</label>
              <input
                id="wm-scale"
                type="range"
                min={0.1}
                max={1.2}
                step={0.05}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
              />
            </div>
          </>
        )}

        <div className="field">
          <label htmlFor="wm-pos">Position</label>
          <select
            id="wm-pos"
            className="select"
            value={position}
            onChange={(e) => setPosition(e.target.value as typeof position)}
          >
            <option value="center">Center</option>
            <option value="tile">Mosaic / Tile across page</option>
            <option value="top-left">Top Left</option>
            <option value="top-right">Top Right</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="bottom-right">Bottom Right</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="wm-opacity">Opacity ({Math.round(opacity * 100)}%)</label>
          <input
            id="wm-opacity"
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        </div>

        <div className="field">
          <label htmlFor="wm-rot">Rotation ({rotation}°)</label>
          <input
            id="wm-rot"
            type="range"
            min={-90}
            max={90}
            step={5}
            value={rotation}
            onChange={(e) => setRotation(Number(e.target.value))}
          />
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || (type === 'image' && !imgBytes)}
            onClick={handleRun}
          >
            {busy ? 'Applying...' : 'Add watermark'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- CROP PDF ---------- */
export function CropPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [pageIdx, setPageIdx] = useState(0);
  const [scope, setScope] = useState<'all' | 'current'>('all');
  const [crop, setCrop] = useState({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const load = async (files: File[]) => {
    const f = files[0];
    const b = await readFileBytes(f);
    const t = await renderPdfThumbnails(b, 560, 40);
    setFile(f);
    setBytes(b);
    setThumbs(t.map((x) => x.dataUrl));
    setPageIdx(0);
  };

  const toNorm = (e: React.PointerEvent) => {
    const rect = frameRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    try {
      const out = await cropPdf(bytes, crop, scope === 'all' ? 'all' : pageIdx);
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-cropped.pdf`,
          label: 'Download cropped PDF',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF cropped!"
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

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Crop PDF</h1>
        <p className="tool-stage-subtitle">
          Drag a crop box directly over your PDF page and apply to one page or the whole document.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="toolbar-inline">
          <div className="toolbar-group">
            <button
              type="button"
              className="btn-secondary"
              disabled={pageIdx === 0}
              onClick={() => setPageIdx((p) => p - 1)}
            >
              Prev
            </button>
            <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
              Page {pageIdx + 1} / {thumbs.length}
            </span>
            <button
              type="button"
              className="btn-secondary"
              disabled={pageIdx >= thumbs.length - 1}
              onClick={() => setPageIdx((p) => p + 1)}
            >
              Next
            </button>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setCrop({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 })}
          >
            Reset box
          </button>
        </div>

        <div className="canvas-stage-wrap">
          <div
            ref={frameRef}
            className="canvas-page-frame"
            style={{ maxWidth: 540, width: '100%' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const pt = toNorm(e);
              setDragStart(pt);
              setCrop({ x: pt.x, y: pt.y, w: 0.01, h: 0.01 });
            }}
            onPointerMove={(e) => {
              if (!dragStart) return;
              const pt = toNorm(e);
              setCrop({
                x: Math.min(dragStart.x, pt.x),
                y: Math.min(dragStart.y, pt.y),
                w: Math.max(0.02, Math.abs(pt.x - dragStart.x)),
                h: Math.max(0.02, Math.abs(pt.y - dragStart.y)),
              });
            }}
            onPointerUp={() => setDragStart(null)}
          >
            <img
              src={thumbs[pageIdx]}
              alt={`Crop page ${pageIdx + 1}`}
              draggable={false}
              style={{ width: '100%', display: 'block', pointerEvents: 'none' }}
            />
            <div
              style={{
                position: 'absolute',
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
                border: '2.5px dashed var(--brand)',
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.35)',
                pointerEvents: 'none',
              }}
            />
          </div>
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Crop PDF</h2>
        <div className="field">
          <span className="field-label">Apply crop to</span>
          <div className="segmented">
            <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
              All pages
            </button>
            <button
              type="button"
              aria-pressed={scope === 'current'}
              onClick={() => setScope('current')}
            >
              Current page
            </button>
          </div>
        </div>
        <p className="field-hint">
          Drag directly on the page preview to define the kept area. Everything outside the dashed box is cropped away.
        </p>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Cropping...' : 'Crop PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- EDIT PDF (Interactive Annotator / Editor) ---------- */
type EditToolKind = 'draw' | 'highlight' | 'text' | 'rect' | 'circle' | 'image';

interface OverlayItem {
  id: string;
  pageIndex: number;
  kind: EditToolKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
  color: string;
  size: number;
  text?: string;
  points?: { x: number; y: number }[];
  dataUrl?: string;
}

export function EditPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const [tool, setTool] = useState<EditToolKind>('text');
  const [color, setColor] = useState('#e5322d');
  const [size, setSize] = useState(18);
  const [textValue, setTextValue] = useState('Add note here');
  const [items, setItems] = useState<OverlayItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);
  const [pendingImg, setPendingImg] = useState<string | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);

  const load = async (files: File[]) => {
    const f = files[0];
    const b = await readFileBytes(f);
    const pdf = await openPdfJs(b);
    setPageCount(pdf.numPages);
    await closePdf(pdf);
    setFile(f);
    setBytes(b);
    setPageIdx(0);
    setItems([]);
  };

  useEffect(() => {
    if (!bytes || !bgCanvasRef.current) return;
    let cancelled = false;
    (async () => {
      const pdf = await openPdfJs(bytes);
      const rendered = await renderPageToCanvas(pdf, pageIdx + 1, 1.35);
      await closePdf(pdf);
      if (cancelled || !bgCanvasRef.current) return;
      const target = bgCanvasRef.current;
      target.width = rendered.width;
      target.height = rendered.height;
      target.getContext('2d')?.drawImage(rendered, 0, 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [bytes, pageIdx]);

  const toNorm = (e: React.PointerEvent) => {
    const r = overlayRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const pt = toNorm(e);
    if (tool === 'text') {
      if (!textValue.trim()) return;
      setItems((prev) => [
        ...prev,
        { id: `t-${Date.now()}`, pageIndex: pageIdx, kind: 'text', x: pt.x, y: pt.y, color, size, text: textValue },
      ]);
      return;
    }
    if (tool === 'image' && pendingImg) {
      setItems((prev) => [
        ...prev,
        { id: `i-${Date.now()}`, pageIndex: pageIdx, kind: 'image', x: pt.x, y: pt.y, w: 0.24, h: 0.16, color, size, dataUrl: pendingImg },
      ]);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = `o-${Date.now()}`;
    setActiveId(id);
    startPtRef.current = pt;
    if (tool === 'draw' || tool === 'highlight') {
      setItems((prev) => [
        ...prev,
        { id, pageIndex: pageIdx, kind: tool, x: pt.x, y: pt.y, color, size: tool === 'highlight' ? 18 : Math.max(2, Math.round(size / 4)), points: [pt] },
      ]);
    } else {
      setItems((prev) => [
        ...prev,
        { id, pageIndex: pageIdx, kind: tool, x: pt.x, y: pt.y, w: 0.01, h: 0.01, color, size: 3 },
      ]);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!activeId || !startPtRef.current) return;
    const pt = toNorm(e);
    const start = startPtRef.current;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== activeId) return it;
        if (it.kind === 'draw' || it.kind === 'highlight') {
          return { ...it, points: [...(it.points ?? []), pt] };
        }
        return {
          ...it,
          x: Math.min(start.x, pt.x),
          y: Math.min(start.y, pt.y),
          w: Math.abs(pt.x - start.x),
          h: Math.abs(pt.y - start.y),
        };
      })
    );
  };

  const onPointerUp = () => {
    setActiveId(null);
    startPtRef.current = null;
  };

  const handleSave = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const pages = doc.getPages();

      for (const it of items) {
        const page = pages[it.pageIndex];
        if (!page) continue;
        const { width, height } = page.getSize();
        const c = hexToRgbNormalized(it.color);
        if (it.kind === 'text' && it.text) {
          page.drawText(it.text, {
            x: it.x * width,
            y: height - it.y * height - it.size * 0.8,
            size: it.size,
            font,
            color: rgb(c.r, c.g, c.b),
          });
        } else if (it.kind === 'rect') {
          page.drawRectangle({
            x: it.x * width,
            y: height - (it.y + (it.h ?? 0)) * height,
            width: (it.w ?? 0) * width,
            height: (it.h ?? 0) * height,
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: 2,
          });
        } else if (it.kind === 'circle') {
          const rx = ((it.w ?? 0) * width) / 2;
          const ry = ((it.h ?? 0) * height) / 2;
          page.drawEllipse({
            x: it.x * width + rx,
            y: height - it.y * height - ry,
            xScale: Math.max(2, rx),
            yScale: Math.max(2, ry),
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: 2,
          });
        } else if ((it.kind === 'draw' || it.kind === 'highlight') && it.points && it.points.length > 1) {
          for (let i = 1; i < it.points.length; i++) {
            const p0 = it.points[i - 1];
            const p1 = it.points[i];
            page.drawLine({
              start: { x: p0.x * width, y: height - p0.y * height },
              end: { x: p1.x * width, y: height - p1.y * height },
              thickness: it.size,
              color: rgb(c.r, c.g, c.b),
              opacity: it.kind === 'highlight' ? 0.35 : 1,
            });
          }
        } else if (it.kind === 'image' && it.dataUrl) {
          const resp = await fetch(it.dataUrl);
          const arr = new Uint8Array(await resp.arrayBuffer());
          const img = it.dataUrl.includes('image/png')
            ? await doc.embedPng(arr)
            : await doc.embedJpg(arr);
          page.drawImage(img, {
            x: it.x * width,
            y: height - (it.y + (it.h ?? 0.16)) * height,
            width: (it.w ?? 0.24) * width,
            height: (it.h ?? 0.16) * height,
          });
        }
      }

      const saved = await doc.save({ useObjectStreams: true });
      setResult([
        {
          blob: new Blob([new Uint8Array(saved)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-edited.pdf`,
          label: 'Download edited PDF',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF edits saved!"
        artifacts={result}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setItems([]);
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Edit PDF</h1>
        <p className="tool-stage-subtitle">
          Add text, images, shapes, highlights, or freehand drawings directly onto your PDF.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  const pageItems = items.filter((i) => i.pageIndex === pageIdx);

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="toolbar-inline">
          <div className="toolbar-group">
            <button type="button" className="btn-secondary" disabled={pageIdx === 0} onClick={() => setPageIdx((p) => p - 1)}>Prev</button>
            <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>Page {pageIdx + 1} / {pageCount}</span>
            <button type="button" className="btn-secondary" disabled={pageIdx >= pageCount - 1} onClick={() => setPageIdx((p) => p + 1)}>Next</button>
          </div>
          <div className="toolbar-group">
            <button
              type="button"
              className="btn-secondary"
              disabled={items.length === 0}
              onClick={() => setItems((prev) => prev.slice(0, -1))}
            >
              <Undo2 size={15} aria-hidden="true" /> Undo
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={pageItems.length === 0}
              onClick={() => setItems((prev) => prev.filter((x) => x.pageIndex !== pageIdx))}
            >
              Clear page
            </button>
          </div>
        </div>

        <div className="canvas-stage-wrap">
          <div className="canvas-page-frame">
            <canvas ref={bgCanvasRef} />
            <div
              ref={overlayRef}
              className="canvas-overlay-layer"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            >
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
              >
                {pageItems.map((it) => {
                  if (it.kind === 'rect') {
                    return (
                      <rect
                        key={it.id}
                        x={it.x * 100}
                        y={it.y * 100}
                        width={(it.w ?? 0) * 100}
                        height={(it.h ?? 0) * 100}
                        fill="none"
                        stroke={it.color}
                        strokeWidth={0.5}
                      />
                    );
                  }
                  if (it.kind === 'circle') {
                    return (
                      <ellipse
                        key={it.id}
                        cx={(it.x + (it.w ?? 0) / 2) * 100}
                        cy={(it.y + (it.h ?? 0) / 2) * 100}
                        rx={((it.w ?? 0) / 2) * 100}
                        ry={((it.h ?? 0) / 2) * 100}
                        fill="none"
                        stroke={it.color}
                        strokeWidth={0.5}
                      />
                    );
                  }
                  if ((it.kind === 'draw' || it.kind === 'highlight') && it.points) {
                    const d = it.points
                      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 100} ${p.y * 100}`)
                      .join(' ');
                    return (
                      <path
                        key={it.id}
                        d={d}
                        fill="none"
                        stroke={it.color}
                        strokeWidth={it.kind === 'highlight' ? 2.8 : 0.6}
                        strokeOpacity={it.kind === 'highlight' ? 0.35 : 1}
                        strokeLinecap="round"
                      />
                    );
                  }
                  return null;
                })}
              </svg>
              {pageItems
                .filter((i) => i.kind === 'text')
                .map((it) => (
                  <div
                    key={it.id}
                    style={{
                      position: 'absolute',
                      left: `${it.x * 100}%`,
                      top: `${it.y * 100}%`,
                      color: it.color,
                      fontWeight: 700,
                      fontSize: `${it.size}px`,
                      lineHeight: 1.1,
                      pointerEvents: 'none',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {it.text}
                  </div>
                ))}
              {pageItems
                .filter((i) => i.kind === 'image' && i.dataUrl)
                .map((it) => (
                  <img
                    key={it.id}
                    src={it.dataUrl}
                    alt="Inserted"
                    style={{
                      position: 'absolute',
                      left: `${it.x * 100}%`,
                      top: `${it.y * 100}%`,
                      width: `${(it.w ?? 0.24) * 100}%`,
                      height: `${(it.h ?? 0.16) * 100}%`,
                      objectFit: 'contain',
                      pointerEvents: 'none',
                    }}
                  />
                ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Edit tools</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
          {(
            [
              { id: 'text', label: 'Text', Icon: Type },
              { id: 'draw', label: 'Draw', Icon: Pencil },
              { id: 'highlight', label: 'Highlight', Icon: Highlighter },
              { id: 'rect', label: 'Rect', Icon: Square },
              { id: 'circle', label: 'Circle', Icon: Circle },
              { id: 'image', label: 'Image', Icon: ImageIcon },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              type="button"
              key={id}
              className="option-card"
              style={{ alignItems: 'center', padding: '0.6rem 0.35rem' }}
              aria-pressed={tool === id}
              onClick={() => setTool(id)}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {tool === 'text' && (
          <div className="field">
            <label htmlFor="edit-text-val">Text to place (click page)</label>
            <input
              id="edit-text-val"
              className="input"
              value={textValue}
              onChange={(e) => setTextValue(e.target.value)}
            />
          </div>
        )}

        {tool === 'image' && (
          <label className="btn-secondary" style={{ cursor: 'pointer', textAlign: 'center' }}>
            Choose image to stamp
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="visually-hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const reader = new FileReader();
                reader.onload = () => setPendingImg(String(reader.result));
                reader.readAsDataURL(f);
              }}
            />
          </label>
        )}

        <div className="field-row">
          <div className="field">
            <label htmlFor="edit-color">Color</label>
            <input
              id="edit-color"
              type="color"
              className="input"
              style={{ height: 38, padding: 2 }}
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="edit-size">Size ({size})</label>
            <input
              id="edit-size"
              type="number"
              min={8}
              max={64}
              className="input"
              value={size}
              onChange={(e) => setSize(Number(e.target.value) || 18)}
            />
          </div>
        </div>

        <p className="field-hint">
          {items.length} annotation{items.length === 1 ? '' : 's'} placed across your PDF.
        </p>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleSave}
          >
            {busy ? 'Saving...' : 'Save edited PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- PDF FORMS (Fill existing or add new fields) ---------- */
interface FormFieldEntry {
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown';
  value: string | boolean;
  options?: string[];
}

export function PdfFormsTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fields, setFields] = useState<FormFieldEntry[]>([]);
  const [newFields, setNewFields] = useState<{ label: string; kind: 'text' | 'checkbox'; page: number }[]>([]);
  const [newLabel, setNewLabel] = useState('');
  const [newKind, setNewKind] = useState<'text' | 'checkbox'>('text');
  const [flatten, setFlatten] = useState(false);
  const [pageCount, setPageCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    const f = files[0];
    const b = await readFileBytes(f);
    const doc = await PDFDocument.load(b, { ignoreEncryption: true });
    setPageCount(doc.getPageCount());
    const entries: FormFieldEntry[] = [];
    try {
      const form = doc.getForm();
      for (const field of form.getFields()) {
        if (field instanceof PDFTextField) {
          entries.push({ name: field.getName(), kind: 'text', value: field.getText() ?? '' });
        } else if (field instanceof PDFCheckBox) {
          entries.push({ name: field.getName(), kind: 'checkbox', value: field.isChecked() });
        } else if (field instanceof PDFDropdown) {
          entries.push({
            name: field.getName(),
            kind: 'dropdown',
            value: field.getSelected()[0] ?? '',
            options: field.getOptions(),
          });
        }
      }
    } catch {
      // no form
    }
    setFile(f);
    setBytes(b);
    setFields(entries);
    setNewFields([]);
  };

  const handleSave = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const form = doc.getForm();
      const font = await doc.embedFont(StandardFonts.Helvetica);

      for (const f of fields) {
        try {
          if (f.kind === 'text') form.getTextField(f.name).setText(String(f.value));
          else if (f.kind === 'checkbox') {
            const cb = form.getCheckBox(f.name);
            if (f.value) cb.check();
            else cb.uncheck();
          } else if (f.kind === 'dropdown' && f.value) {
            form.getDropdown(f.name).select(String(f.value));
          }
        } catch {
          // ignore read-only field
        }
      }

      if (newFields.length > 0) {
        const page = doc.getPage(0);
        const { height } = page.getSize();
        newFields.forEach((nf, idx) => {
          const y = Math.max(60, height - 90 - idx * 44);
          page.drawText(nf.label, { x: 48, y: y + 10, size: 11, font, color: rgb(0.15, 0.15, 0.15) });
          if (nf.kind === 'text') {
            const tf = form.createTextField(`custom_${idx}_${nf.label}`);
            tf.addToPage(page, { x: 200, y: y + 2, width: 240, height: 24 });
          } else {
            const cb = form.createCheckBox(`custom_${idx}_${nf.label}`);
            cb.addToPage(page, { x: 200, y: y + 4, width: 18, height: 18 });
          }
        });
      }

      if (flatten) form.flatten();
      const out = await doc.save({ useObjectStreams: true });
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-form.pdf`,
          label: 'Download PDF form',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF form saved!"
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
        <h1 className="tool-stage-title">PDF Forms</h1>
        <p className="tool-stage-subtitle">
          Detect and fill existing interactive form fields, or add new fillable text fields and checkboxes.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="summary-card">
          <h2 style={{ margin: 0 }}>{file.name} ({pageCount} pages)</h2>
          <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
            {fields.length} existing interactive form field{fields.length === 1 ? '' : 's'} detected.
          </p>
          {fields.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
              {fields.map((f, idx) => (
                <div className="field" key={f.name}>
                  {f.kind === 'checkbox' ? (
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={Boolean(f.value)}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, value: e.target.checked } : x))
                          )
                        }
                      />
                      {f.name}
                    </label>
                  ) : f.kind === 'dropdown' ? (
                    <>
                      <label htmlFor={`form-${idx}`}>{f.name}</label>
                      <select
                        id={`form-${idx}`}
                        className="select"
                        value={String(f.value)}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x))
                          )
                        }
                      >
                        <option value="">Select…</option>
                        {(f.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <>
                      <label htmlFor={`form-${idx}`}>{f.name}</label>
                      <input
                        id={`form-${idx}`}
                        className="input"
                        value={String(f.value)}
                        onChange={(e) =>
                          setFields((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x))
                          )
                        }
                      />
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="summary-card">
          <h3 style={{ margin: 0 }}>Add new fillable fields (Page 1)</h3>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 180 }}
              placeholder="Field label (e.g. Full Name)"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
            />
            <select
              className="select"
              style={{ width: 140 }}
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as 'text' | 'checkbox')}
            >
              <option value="text">Text field</option>
              <option value="checkbox">Checkbox</option>
            </select>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                if (!newLabel.trim()) return;
                setNewFields((prev) => [...prev, { label: newLabel.trim(), kind: newKind, page: 0 }]);
                setNewLabel('');
              }}
            >
              <CheckSquare size={15} aria-hidden="true" /> Add field
            </button>
          </div>
          {newFields.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
              {newFields.map((nf, i) => (
                <li key={i} style={{ marginBottom: '0.25rem' }}>
                  <strong>{nf.label}</strong> ({nf.kind}){' '}
                  <button
                    type="button"
                    className="btn-danger-ghost"
                    onClick={() => setNewFields((prev) => prev.filter((_, idx) => idx !== i))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Form options</h2>
        <label className="checkbox-row">
          <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />
          Flatten form fields (make non-editable)
        </label>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleSave}
          >
            {busy ? 'Saving...' : 'Save PDF Form'}
          </button>
        </div>
      </aside>
    </div>
  );
}
