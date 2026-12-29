import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Eraser, Lock, LockOpen, Trash2 } from 'lucide-react';
import { Dropzone } from '../components/Dropzone';
import { ResultPanel, type OutputArtifact } from '../components/ResultPanel';
import { baseName, formatBytes, readFileBytes } from '../lib/format';
import {
  checkPdfEncrypted,
  flattenRedactedPages,
  protectPdf,
  unlockPdf,
} from '../lib/pdfEngine';
import { closePdf, extractPdfContent, openPdfJs, renderPageToCanvas } from '../lib/pdfjs';

/* ---------- UNLOCK PDF ---------- */
export function UnlockPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [encInfo, setEncInfo] = useState<{ encrypted: boolean; version?: number; revision?: number } | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ art: OutputArtifact; method: string } | null>(null);

  const load = async (files: File[]) => {
    setError('');
    const f = files[0];
    const b = await readFileBytes(f);
    setFile(f);
    setBytes(b);
    try {
      const info = await checkPdfEncrypted(b);
      setEncInfo(info);
    } catch {
      setEncInfo({ encrypted: true });
    }
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setBusy(true);
    setError('');
    try {
      const out = await unlockPdf(bytes, password);
      setResult({
        art: {
          blob: new Blob([new Uint8Array(out.bytes)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-unlocked.pdf`,
          label: 'Download unlocked PDF',
        },
        method: out.method,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not unlock PDF. Check your password.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF unlocked!"
        subtitle={result.method}
        artifacts={[result.art]}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setPassword('');
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Unlock PDF</h1>
        <p className="tool-stage-subtitle">
          Remove password protection from your own PDFs locally — your password and document never leave your device.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="summary-card">
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <LockOpen size={20} color="var(--brand)" aria-hidden="true" />
            {file.name}
          </h2>
          <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
            Size: {formatBytes(file.size)} &middot; Status:{' '}
            <strong>
              {encInfo?.encrypted ? 'Password protected / encrypted' : 'Not encrypted'}
            </strong>
          </p>
          {error && <div className="alert alert-danger">{error}</div>}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Unlock PDF</h2>
        <div className="field">
          <label htmlFor="unlock-pwd">Document password</label>
          <input
            id="unlock-pwd"
            type="password"
            className="input"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter PDF password"
          />
          <p className="field-hint">Leave blank only if the PDF only restricts printing/editing (owner lock).</p>
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Unlocking...' : 'Unlock PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- PROTECT PDF ---------- */
export function ProtectPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [userPassword, setUserPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(false);
  const [allowModifying, setAllowModifying] = useState(false);
  const [allowAnnotating, setAllowAnnotating] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    setError('');
    setFile(files[0]);
    setBytes(await readFileBytes(files[0]));
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    if (userPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!userPassword && !ownerPassword) {
      setError('Enter a password to protect this PDF.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const out = await protectPdf(bytes, userPassword, {
        ownerPassword: ownerPassword || userPassword,
        allowPrinting,
        allowCopying,
        allowModifying,
        allowAnnotating,
        allowHighQualityPrint: allowPrinting,
        allowExtraction: allowCopying,
      });
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-protected.pdf`,
          label: 'Download protected PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Encryption failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF encrypted & protected!"
        subtitle="Real RC4 128-bit PDF password encryption applied locally."
        artifacts={result}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setUserPassword('');
          setConfirmPassword('');
          setOwnerPassword('');
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Protect PDF</h1>
        <p className="tool-stage-subtitle">
          Encrypt PDF files with real password protection directly in your browser.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas">
        <div className="summary-card">
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Lock size={20} color="var(--brand)" aria-hidden="true" />
            {file.name}
          </h2>
          <p style={{ margin: 0, color: 'var(--ink-secondary)' }}>
            Encrypted locally with RC4 128-bit PDF security handler. Standard PDF viewers (Adobe, Preview, Chrome, Firefox) will prompt for this password.
          </p>
          {error && <div className="alert alert-danger">{error}</div>}
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Protect PDF</h2>
        <div className="field">
          <label htmlFor="prot-pwd">Open password</label>
          <input
            id="prot-pwd"
            type="password"
            className="input"
            autoComplete="new-password"
            value={userPassword}
            onChange={(e) => setUserPassword(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="prot-confirm">Confirm password</label>
          <input
            id="prot-confirm"
            type="password"
            className="input"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="prot-owner">Owner password (optional)</label>
          <input
            id="prot-owner"
            type="password"
            className="input"
            autoComplete="new-password"
            value={ownerPassword}
            onChange={(e) => setOwnerPassword(e.target.value)}
            placeholder="Defaults to open password"
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <span className="field-label">Permissions</span>
          <label className="checkbox-row">
            <input type="checkbox" checked={allowPrinting} onChange={(e) => setAllowPrinting(e.target.checked)} />
            Allow printing
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={allowCopying} onChange={(e) => setAllowCopying(e.target.checked)} />
            Allow copying text &amp; images
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={allowModifying} onChange={(e) => setAllowModifying(e.target.checked)} />
            Allow modifying document
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={allowAnnotating} onChange={(e) => setAllowAnnotating(e.target.checked)} />
            Allow comments &amp; annotations
          </label>
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={handleRun}
          >
            {busy ? 'Encrypting...' : 'Protect PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- SIGN PDF ---------- */
export function SignPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const [sigMode, setSigMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [typedName, setTypedName] = useState('Your Name');
  const [sigColor, setSigColor] = useState('#111827');
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [placements, setPlacements] = useState<{ pageIndex: number; x: number; y: number; w: number; h: number }[]>([]);
  const [sigScale, setSigScale] = useState(0.26);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const padRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const load = async (files: File[]) => {
    const f = files[0];
    const b = await readFileBytes(f);
    const pdf = await openPdfJs(b);
    setPageCount(pdf.numPages);
    await closePdf(pdf);
    setFile(f);
    setBytes(b);
    setPageIdx(0);
    setPlacements([]);
  };

  useEffect(() => {
    if (!bytes || !bgCanvasRef.current) return;
    let cancelled = false;
    (async () => {
      const pdf = await openPdfJs(bytes);
      const rendered = await renderPageToCanvas(pdf, pageIdx + 1, 1.3);
      await closePdf(pdf);
      if (cancelled || !bgCanvasRef.current) return;
      bgCanvasRef.current.width = rendered.width;
      bgCanvasRef.current.height = rendered.height;
      bgCanvasRef.current.getContext('2d')?.drawImage(rendered, 0, 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [bytes, pageIdx]);

  const exportPad = () => {
    const pad = padRef.current;
    if (!pad) return;
    setSigDataUrl(pad.toDataURL('image/png'));
  };

  const clearPad = () => {
    const pad = padRef.current;
    if (!pad) return;
    const ctx = pad.getContext('2d');
    ctx?.clearRect(0, 0, pad.width, pad.height);
    setSigDataUrl(null);
  };

  const generateTypedSig = (name: string, color: string) => {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 140;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = color;
    ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name || 'Signature', c.width / 2, c.height / 2);
    setSigDataUrl(c.toDataURL('image/png'));
  };

  useEffect(() => {
    if (sigMode === 'type') generateTypedSig(typedName, sigColor);
  }, [sigMode, typedName, sigColor]);

  const handleSave = async () => {
    if (!bytes || !file || !sigDataUrl || placements.length === 0) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const res = await fetch(sigDataUrl);
      const arr = new Uint8Array(await res.arrayBuffer());
      const img = sigDataUrl.includes('image/png')
        ? await doc.embedPng(arr)
        : await doc.embedJpg(arr);
      const pages = doc.getPages();

      for (const pl of placements) {
        const page = pages[pl.pageIndex];
        if (!page) continue;
        const { width, height } = page.getSize();
        const drawW = pl.w * width;
        const drawH = (drawW * img.height) / img.width;
        page.drawImage(img, {
          x: Math.max(0, pl.x * width - drawW / 2),
          y: Math.max(0, height - pl.y * height - drawH / 2),
          width: drawW,
          height: drawH,
        });
      }
      const saved = await doc.save({ useObjectStreams: true });
      setResult([
        {
          blob: new Blob([new Uint8Array(saved)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-signed.pdf`,
          label: 'Download signed PDF',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF signed!"
        artifacts={result}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setPlacements([]);
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Sign PDF</h1>
        <p className="tool-stage-subtitle">
          Draw, type, or upload your signature and click anywhere on your PDF to place it.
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
            <button type="button" className="btn-secondary" disabled={pageIdx === 0} onClick={() => setPageIdx((p) => p - 1)}>Prev</button>
            <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>Page {pageIdx + 1} / {pageCount}</span>
            <button type="button" className="btn-secondary" disabled={pageIdx >= pageCount - 1} onClick={() => setPageIdx((p) => p + 1)}>Next</button>
          </div>
          <button type="button" className="btn-secondary" onClick={() => setPlacements([])} disabled={placements.length === 0}>
            Clear placements ({placements.length})
          </button>
        </div>

        <div className="canvas-stage-wrap">
          <div className="canvas-page-frame">
            <canvas ref={bgCanvasRef} />
            <div
              className="canvas-overlay-layer"
              style={{ cursor: sigDataUrl ? 'copy' : 'not-allowed' }}
              onClick={(e) => {
                if (!sigDataUrl) return;
                const r = e.currentTarget.getBoundingClientRect();
                const x = (e.clientX - r.left) / r.width;
                const y = (e.clientY - r.top) / r.height;
                setPlacements((prev) => [...prev, { pageIndex: pageIdx, x, y, w: sigScale, h: sigScale * 0.3 }]);
              }}
            >
              {sigDataUrl &&
                placements
                  .filter((p) => p.pageIndex === pageIdx)
                  .map((p, i) => (
                    <img
                      key={i}
                      src={sigDataUrl}
                      alt="Placed signature"
                      style={{
                        position: 'absolute',
                        left: `${p.x * 100}%`,
                        top: `${p.y * 100}%`,
                        width: `${p.w * 100}%`,
                        transform: 'translate(-50%, -50%)',
                        pointerEvents: 'none',
                      }}
                    />
                  ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Your signature</h2>
        <div className="segmented">
          <button type="button" aria-pressed={sigMode === 'draw'} onClick={() => setSigMode('draw')}>Draw</button>
          <button type="button" aria-pressed={sigMode === 'type'} onClick={() => setSigMode('type')}>Type</button>
          <button type="button" aria-pressed={sigMode === 'upload'} onClick={() => setSigMode('upload')}>Upload</button>
        </div>

        {sigMode === 'draw' && (
          <div className="field">
            <canvas
              ref={padRef}
              width={420}
              height={160}
              className="sig-pad-canvas"
              onPointerDown={(e) => {
                drawingRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                const r = e.currentTarget.getBoundingClientRect();
                const ctx = e.currentTarget.getContext('2d')!;
                ctx.strokeStyle = sigColor;
                ctx.lineWidth = 3.2;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(((e.clientX - r.left) / r.width) * 420, ((e.clientY - r.top) / r.height) * 160);
              }}
              onPointerMove={(e) => {
                if (!drawingRef.current) return;
                const r = e.currentTarget.getBoundingClientRect();
                const ctx = e.currentTarget.getContext('2d')!;
                ctx.lineTo(((e.clientX - r.left) / r.width) * 420, ((e.clientY - r.top) / r.height) * 160);
                ctx.stroke();
              }}
              onPointerUp={() => {
                drawingRef.current = false;
                exportPad();
              }}
            />
            <button type="button" className="btn-secondary" onClick={clearPad}>Clear signature</button>
          </div>
        )}

        {sigMode === 'type' && (
          <div className="field">
            <label htmlFor="sig-type">Type your full name</label>
            <input
              id="sig-type"
              className="input"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
            />
          </div>
        )}

        {sigMode === 'upload' && (
          <label className="btn-secondary" style={{ cursor: 'pointer', textAlign: 'center' }}>
            Upload signature PNG/JPG
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="visually-hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = () => setSigDataUrl(String(r.result));
                r.readAsDataURL(f);
              }}
            />
          </label>
        )}

        <div className="field-row">
          <div className="field">
            <label htmlFor="sig-color">Ink color</label>
            <input
              id="sig-color"
              type="color"
              className="input"
              style={{ height: 38, padding: 2 }}
              value={sigColor}
              onChange={(e) => setSigColor(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="sig-size">Size ({Math.round(sigScale * 100)}%)</label>
            <input
              id="sig-size"
              type="range"
              min={0.12}
              max={0.5}
              step={0.02}
              value={sigScale}
              onChange={(e) => setSigScale(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="alert alert-info">
          Click directly on the PDF page to stamp your signature ({placements.length} placed).
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || !sigDataUrl || placements.length === 0}
            onClick={handleSave}
          >
            {busy ? 'Signing...' : 'Sign & Download'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- REDACT PDF ---------- */
export function RedactPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const [boxesByPage, setBoxesByPage] = useState<Record<number, { x: number; y: number; w: number; h: number }[]>>({});
  const [color, setColor] = useState('#000000');
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OutputArtifact[] | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const load = async (files: File[]) => {
    const f = files[0];
    const b = await readFileBytes(f);
    const doc = await PDFDocument.load(b, { ignoreEncryption: true });
    setPageCount(doc.getPageCount());
    setFile(f);
    setBytes(b);
    setPageIdx(0);
    setBoxesByPage({});
  };

  useEffect(() => {
    if (!bytes || !bgCanvasRef.current) return;
    let cancelled = false;
    (async () => {
      const pdf = await openPdfJs(bytes);
      const rendered = await renderPageToCanvas(pdf, pageIdx + 1, 1.35);
      await closePdf(pdf);
      if (cancelled || !bgCanvasRef.current) return;
      bgCanvasRef.current.width = rendered.width;
      bgCanvasRef.current.height = rendered.height;
      bgCanvasRef.current.getContext('2d')?.drawImage(rendered, 0, 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [bytes, pageIdx]);

  const totalBoxes = Object.values(boxesByPage).reduce((s, a) => s + a.length, 0);
  const pageBoxes = boxesByPage[pageIdx] ?? [];

  const handleRun = async () => {
    if (!bytes || !file || totalBoxes === 0) return;
    setBusy(true);
    setProgress(0);
    try {
      const out = await flattenRedactedPages(bytes, boxesByPage, color, setProgress);
      setResult([
        {
          blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-redacted.pdf`,
          label: 'Download redacted PDF',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="PDF permanently redacted!"
        subtitle="Redacted pages were flattened at high resolution so erased text cannot be copied or recovered."
        artifacts={result}
        stats={[{ label: 'Redaction boxes applied', value: String(totalBoxes) }]}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setBoxesByPage({});
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Redact PDF</h1>
        <p className="tool-stage-subtitle">
          Draw boxes over sensitive info to permanently erase and flatten it locally.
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
            <button type="button" className="btn-secondary" disabled={pageIdx === 0} onClick={() => setPageIdx((p) => p - 1)}>Prev</button>
            <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>Page {pageIdx + 1} / {pageCount}</span>
            <button type="button" className="btn-secondary" disabled={pageIdx >= pageCount - 1} onClick={() => setPageIdx((p) => p + 1)}>Next</button>
          </div>
          <button
            type="button"
            className="btn-secondary"
            disabled={pageBoxes.length === 0}
            onClick={() => setBoxesByPage((prev) => ({ ...prev, [pageIdx]: [] }))}
          >
            <Trash2 size={14} aria-hidden="true" /> Clear page boxes
          </button>
        </div>

        <div className="canvas-stage-wrap">
          <div className="canvas-page-frame">
            <canvas ref={bgCanvasRef} />
            <div
              className="canvas-overlay-layer"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const r = e.currentTarget.getBoundingClientRect();
                const pt = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
                setStartPt(pt);
                setDraft({ x: pt.x, y: pt.y, w: 0, h: 0 });
              }}
              onPointerMove={(e) => {
                if (!startPt) return;
                const r = e.currentTarget.getBoundingClientRect();
                const pt = {
                  x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
                  y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
                };
                setDraft({
                  x: Math.min(startPt.x, pt.x),
                  y: Math.min(startPt.y, pt.y),
                  w: Math.abs(pt.x - startPt.x),
                  h: Math.abs(pt.y - startPt.y),
                });
              }}
              onPointerUp={() => {
                if (draft && draft.w > 0.01 && draft.h > 0.006) {
                  setBoxesByPage((prev) => ({
                    ...prev,
                    [pageIdx]: [...(prev[pageIdx] ?? []), draft],
                  }));
                }
                setDraft(null);
                setStartPt(null);
              }}
            >
              {[...pageBoxes, ...(draft ? [draft] : [])].map((b, i) => (
                <div
                  key={i}
                  style={{
                    position: 'absolute',
                    left: `${b.x * 100}%`,
                    top: `${b.y * 100}%`,
                    width: `${b.w * 100}%`,
                    height: `${b.h * 100}%`,
                    background: color,
                    opacity: draft && i === pageBoxes.length ? 0.72 : 0.96,
                    pointerEvents: 'none',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Eraser size={19} aria-hidden="true" /> Redact PDF
        </h2>
        <div className="alert alert-warning">
          Redaction permanently rasterizes the affected pages so hidden text underneath cannot be selected, searched, or extracted.
        </div>
        <div className="field">
          <label htmlFor="redact-color">Redaction box color</label>
          <input
            id="redact-color"
            type="color"
            className="input"
            style={{ height: 38, padding: 2 }}
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </div>
        {busy && <progress className="styled-progress" value={progress} max={1} />}
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || totalBoxes === 0}
            onClick={handleRun}
          >
            {busy ? 'Redacting...' : `Apply redaction (${totalBoxes})`}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- COMPARE PDF ---------- */
export function ComparePdfTool() {
  const [leftFile, setLeftFile] = useState<File | null>(null);
  const [rightFile, setRightFile] = useState<File | null>(null);
  const [leftBytes, setLeftBytes] = useState<Uint8Array | null>(null);
  const [rightBytes, setRightBytes] = useState<Uint8Array | null>(null);
  const [maxPages, setMaxPages] = useState(1);
  const [pageNum, setPageNum] = useState(1);
  const [diffPct, setDiffPct] = useState<number | null>(null);
  const [textDiff, setTextDiff] = useState<{ line: string; status: 'same' | 'removed' | 'added' }[]>([]);
  const cLeftRef = useRef<HTMLCanvasElement | null>(null);
  const cRightRef = useRef<HTMLCanvasElement | null>(null);
  const cDiffRef = useRef<HTMLCanvasElement | null>(null);

  const loadSide = async (side: 'left' | 'right', files: File[]) => {
    const f = files[0];
    const b = await readFileBytes(f);
    if (side === 'left') {
      setLeftFile(f);
      setLeftBytes(b);
    } else {
      setRightFile(f);
      setRightBytes(b);
    }
    setPageNum(1);
  };

  useEffect(() => {
    if (!leftBytes || !rightBytes) return;
    let cancelled = false;
    (async () => {
      const pdfL = await openPdfJs(leftBytes);
      const pdfR = await openPdfJs(rightBytes);
      const maxP = Math.max(pdfL.numPages, pdfR.numPages);
      setMaxPages(maxP);
      const p = Math.min(pageNum, maxP);

      const scale = 1.0;
      const canvasL = p <= pdfL.numPages ? await renderPageToCanvas(pdfL, p, scale) : null;
      const canvasR = p <= pdfR.numPages ? await renderPageToCanvas(pdfR, p, scale) : null;
      await closePdf(pdfL);
      await closePdf(pdfR);
      if (cancelled) return;

      const w = Math.max(canvasL?.width ?? 0, canvasR?.width ?? 0, 1);
      const h = Math.max(canvasL?.height ?? 0, canvasR?.height ?? 0, 1);

      const drawTo = (target: HTMLCanvasElement | null, src: HTMLCanvasElement | null) => {
        if (!target) return;
        target.width = w;
        target.height = h;
        const ctx = target.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        if (src) ctx.drawImage(src, 0, 0);
      };

      drawTo(cLeftRef.current, canvasL);
      drawTo(cRightRef.current, canvasR);

      // Visual pixel diff overlay
      if (cDiffRef.current && cLeftRef.current && cRightRef.current) {
        cDiffRef.current.width = w;
        cDiffRef.current.height = h;
        const imgL = cLeftRef.current.getContext('2d')!.getImageData(0, 0, w, h);
        const imgR = cRightRef.current.getContext('2d')!.getImageData(0, 0, w, h);
        const out = cDiffRef.current.getContext('2d')!.createImageData(w, h);
        let diffPixels = 0;
        for (let i = 0; i < imgL.data.length; i += 4) {
          const d =
            Math.abs(imgL.data[i] - imgR.data[i]) +
            Math.abs(imgL.data[i + 1] - imgR.data[i + 1]) +
            Math.abs(imgL.data[i + 2] - imgR.data[i + 2]);
          if (d > 40) {
            diffPixels++;
            out.data[i] = 229;
            out.data[i + 1] = 50;
            out.data[i + 2] = 45;
            out.data[i + 3] = 255;
          } else {
            const gray = Math.round((imgR.data[i] + imgR.data[i + 1] + imgR.data[i + 2]) / 3);
            const faded = Math.round(gray * 0.3 + 255 * 0.7);
            out.data[i] = faded;
            out.data[i + 1] = faded;
            out.data[i + 2] = faded;
            out.data[i + 3] = 255;
          }
        }
        cDiffRef.current.getContext('2d')!.putImageData(out, 0, 0);
        setDiffPct(Number(((diffPixels / (w * h)) * 100).toFixed(2)));
      }

      // Simple line-level text comparison for this page
      const [pagesL, pagesR] = await Promise.all([
        extractPdfContent(leftBytes),
        extractPdfContent(rightBytes),
      ]);
      const linesL = (pagesL[p - 1]?.rawText ?? '').split('\n').filter(Boolean);
      const linesR = (pagesR[p - 1]?.rawText ?? '').split('\n').filter(Boolean);
      const setL = new Set(linesL);
      const setR = new Set(linesR);
      const report: { line: string; status: 'same' | 'removed' | 'added' }[] = [];
      for (const l of linesL) {
        if (!setR.has(l)) report.push({ line: l, status: 'removed' });
      }
      for (const r of linesR) {
        if (!setL.has(r)) report.push({ line: r, status: 'added' });
      }
      if (!cancelled) setTextDiff(report);
    })();
    return () => {
      cancelled = true;
    };
  }, [leftBytes, rightBytes, pageNum]);

  if (!leftBytes || !rightBytes) {
    return (
      <div className="tool-empty-stage" style={{ maxWidth: 960 }}>
        <h1 className="tool-stage-title">Compare PDF</h1>
        <p className="tool-stage-subtitle">
          Compare two PDF versions side by side with visual pixel-diff highlighting and text difference detection.
        </p>
        <div className="compare-grid" style={{ width: '100%' }}>
          <div>
            <h2 style={{ fontSize: '1rem', marginBottom: '0.6rem' }}>
              {leftFile ? `Original: ${leftFile.name}` : '1. Original PDF'}
            </h2>
            <Dropzone
              accept=".pdf,application/pdf"
              buttonLabel={leftFile ? 'Change Original' : 'Select Original PDF'}
              onFiles={(f) => loadSide('left', f)}
              inputId="cmp-left"
            />
          </div>
          <div>
            <h2 style={{ fontSize: '1rem', marginBottom: '0.6rem' }}>
              {rightFile ? `Modified: ${rightFile.name}` : '2. Modified PDF'}
            </h2>
            <Dropzone
              accept=".pdf,application/pdf"
              buttonLabel={rightFile ? 'Change Modified' : 'Select Modified PDF'}
              onFiles={(f) => loadSide('right', f)}
              inputId="cmp-right"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1420, width: '100%', margin: '1rem auto 3rem', padding: '0 1.25rem' }}>
      <div className="toolbar-inline">
        <div className="toolbar-group">
          <button type="button" className="btn-secondary" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>Prev</button>
          <span style={{ fontWeight: 700 }}>Page {pageNum} / {maxPages}</span>
          <button type="button" className="btn-secondary" disabled={pageNum >= maxPages} onClick={() => setPageNum((p) => p + 1)}>Next</button>
        </div>
        <div className="toolbar-group">
          {diffPct !== null && (
            <span className="chip" style={{ background: diffPct > 0 ? 'var(--brand-soft)' : 'var(--success-soft)', color: diffPct > 0 ? 'var(--brand-ink)' : 'var(--success)' }}>
              Visual diff: {diffPct}% changed pixels
            </span>
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setLeftFile(null);
              setRightFile(null);
              setLeftBytes(null);
              setRightBytes(null);
            }}
          >
            Compare new files
          </button>
        </div>
      </div>

      <div className="compare-grid">
        <div className="compare-pane">
          <h3><span>Original</span><span style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>{leftFile?.name}</span></h3>
          <canvas ref={cLeftRef} />
        </div>
        <div className="compare-pane">
          <h3><span>Modified</span><span style={{ color: 'var(--ink-muted)', fontWeight: 500 }}>{rightFile?.name}</span></h3>
          <canvas ref={cRightRef} />
        </div>
        <div className="compare-pane">
          <h3><span>Diff Overlay</span><span style={{ color: 'var(--brand)', fontWeight: 600 }}>Red = changed</span></h3>
          <canvas ref={cDiffRef} />
        </div>
      </div>

      <div className="summary-card" style={{ marginTop: '1.25rem' }}>
        <h3 style={{ margin: 0 }}>Text differences on page {pageNum}</h3>
        {textDiff.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--success)' }}>No text differences detected on this page.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
            {textDiff.map((d, i) => (
              <div
                key={i}
                style={{
                  padding: '0.35rem 0.6rem',
                  borderRadius: 4,
                  background: d.status === 'added' ? 'var(--success-soft)' : 'var(--danger-soft)',
                  color: d.status === 'added' ? 'var(--success)' : 'var(--danger)',
                }}
              >
                <strong>{d.status === 'added' ? '+ ' : '- '}</strong>
                {d.line}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
