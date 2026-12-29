import { useEffect, useState } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { ArrowDown, ArrowUp, Copy, Download, Play, Plus, Save, Trash2 } from 'lucide-react';
import { Dropzone } from '../components/Dropzone';
import { ResultPanel, triggerDownload, type OutputArtifact } from '../components/ResultPanel';
import { baseName, formatBytes, readFileBytes } from '../lib/format';
import {
  addPageNumbers,
  addWatermark,
  compressPdf,
  convertToPdfA,
  mergePdfs,
  protectPdf,
  rotatePdfBytes,
} from '../lib/pdfEngine';
import { extractPdfContent } from '../lib/pdfjs';
import { pdfToMarkdown, summarizeTextLocal, type SummaryResult } from '../lib/officeEngine';

/* ---------- AI SUMMARIZER (100% Private Local Extractive NLP) ---------- */
export function AiSummarizerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [ratio, setRatio] = useState(0.25);
  const [summary, setSummary] = useState<SummaryResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async (files: File[]) => {
    setBusy(true);
    setError('');
    try {
      const f = files[0];
      const b = await readFileBytes(f);
      const pages = await extractPdfContent(b);
      const text = pages.map((p) => p.rawText).join('\n\n');
      setFile(f);
      setRawText(text);
      setSummary(summarizeTextLocal(text, ratio));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to extract PDF text.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (rawText) setSummary(summarizeTextLocal(rawText, ratio));
  }, [ratio, rawText]);

  if (!file || !summary) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">AI Summarizer (Private Local Mode)</h1>
        <p className="tool-stage-subtitle">
          Extract concise summaries, key bullet points, and top keywords right in your browser — your document is never sent to any cloud AI.
        </p>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        {busy ? (
          <div className="summary-card" style={{ width: '100%' }}>
            <strong>Analyzing document locally...</strong>
            <progress className="styled-progress" />
          </div>
        ) : (
          <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
        )}
      </div>
    );
  }

  const exportText = `# Summary: ${file.name}\n\n${summary.summary}\n\n## Key Points\n${summary.bullets.map((b) => `- ${b}`).join('\n')}\n\n## Top Keywords\n${summary.keywords.map((k) => k.word).join(', ')}\n`;

  return (
    <div className="workbench">
      <div className="workbench-canvas" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="summary-card">
          <div className="toolbar-inline" style={{ margin: 0 }}>
            <h2 style={{ margin: 0 }}>{file.name}</h2>
            <div className="toolbar-group">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigator.clipboard.writeText(exportText)}
              >
                <Copy size={14} aria-hidden="true" /> Copy summary
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  triggerDownload(
                    new Blob([exportText], { type: 'text/markdown;charset=utf-8' }),
                    `${baseName(file.name)}-summary.md`
                  )
                }
              >
                <Download size={14} aria-hidden="true" /> Download .md
              </button>
            </div>
          </div>

          <div className="result-stats" style={{ justifyContent: 'flex-start' }}>
            <div><span>Words: </span><strong>{summary.wordCount.toLocaleString()}</strong></div>
            <div><span>Sentences: </span><strong>{summary.sentenceCount}</strong></div>
            <div><span>Est. read time: </span><strong>{summary.readingTimeMin} min</strong></div>
          </div>

          <div>
            <h3 style={{ margin: '0.2rem 0 0.45rem' }}>Concise summary</h3>
            <p style={{ margin: 0, lineHeight: 1.65 }}>{summary.summary}</p>
          </div>

          <div>
            <h3 style={{ margin: '0.5rem 0 0.45rem' }}>Key points</h3>
            <ul style={{ margin: 0, paddingLeft: '1.25rem', lineHeight: 1.6 }}>
              {summary.bullets.map((b, i) => (
                <li key={i} style={{ marginBottom: '0.35rem' }}>{b}</li>
              ))}
            </ul>
          </div>

          <div>
            <h3 style={{ margin: '0.5rem 0 0.45rem' }}>Top keywords</h3>
            <div className="chip-list">
              {summary.keywords.map((k) => (
                <span key={k.word} className="chip">
                  {k.word} ({k.count})
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Summary settings</h2>
        <div className="field">
          <label htmlFor="sum-ratio">Summary length ({Math.round(ratio * 100)}% of sentences)</label>
          <input
            id="sum-ratio"
            type="range"
            min={0.1}
            max={0.6}
            step={0.05}
            value={ratio}
            onChange={(e) => setRatio(Number(e.target.value))}
          />
        </div>
        <div className="alert alert-success">
          100% private extractive summarization runs locally in JavaScript using term-frequency &amp; position scoring. Zero API calls.
        </div>
        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%' }}
            onClick={() => {
              setFile(null);
              setRawText('');
              setSummary(null);
            }}
          >
            Summarize another PDF
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- TRANSLATE PDF (Private Local Workbench) ---------- */
export function TranslatePdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [sourcePages, setSourcePages] = useState<string[]>([]);
  const [translatedPages, setTranslatedPages] = useState<string[]>([]);
  const [targetLang, setTargetLang] = useState('es');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const load = async (files: File[]) => {
    setError('');
    const f = files[0];
    const b = await readFileBytes(f);
    const pages = await extractPdfContent(b);
    const texts = pages.map((p) => p.rawText);
    setFile(f);
    setSourcePages(texts);
    setTranslatedPages([...texts]);
  };

  const runSelfHostedEndpoint = async () => {
    if (!endpointUrl.trim()) {
      setError('Enter your own self-hosted LibreTranslate endpoint URL first, or edit/import translations manually below.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const updated: string[] = [];
      for (const pageText of sourcePages) {
        const res = await fetch(endpointUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: pageText, source: 'auto', target: targetLang, format: 'text' }),
        });
        if (!res.ok) throw new Error(`Endpoint returned HTTP ${res.status}`);
        const data = await res.json();
        updated.push(data.translatedText ?? pageText);
      }
      setTranslatedPages(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Self-hosted translation failed.');
    } finally {
      setBusy(false);
    }
  };

  const rebuildPdf = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pageW = 595.28;
      const pageH = 841.89;
      const margin = 48;
      const fontSize = 11;
      const lineHeight = 16;

      for (const text of translatedPages) {
        let page = doc.addPage([pageW, pageH]);
        let y = pageH - margin;
        const lines = text.split('\n');
        for (const rawLine of lines) {
          // pdf-lib standard Helvetica supports WinAnsi; replace unsupported chars gracefully
          const safeLine = rawLine.replace(/[^\x20-\xFF]/g, '?');
          const words = safeLine.split(/\s+/);
          let cur = '';
          for (const w of words) {
            const candidate = cur ? `${cur} ${w}` : w;
            if (font.widthOfTextAtSize(candidate, fontSize) > pageW - margin * 2 && cur) {
              if (y < margin) {
                page = doc.addPage([pageW, pageH]);
                y = pageH - margin;
              }
              page.drawText(cur, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
              y -= lineHeight;
              cur = w;
            } else {
              cur = candidate;
            }
          }
          if (cur) {
            if (y < margin) {
              page = doc.addPage([pageW, pageH]);
              y = pageH - margin;
            }
            page.drawText(cur, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.1) });
          }
          y -= lineHeight;
        }
      }
      const saved = await doc.save({ useObjectStreams: true });
      setResult([
        {
          blob: new Blob([new Uint8Array(saved)], { type: 'application/pdf' }),
          filename: `${baseName(file.name)}-${targetLang}.pdf`,
          label: 'Download translated PDF',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF rebuild failed.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="Translated PDF created!"
        artifacts={result}
        onReset={() => {
          setFile(null);
          setSourcePages([]);
          setTranslatedPages([]);
          setResult(null);
        }}
      />
    );
  }

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">Translate PDF (Zero-Upload Workbench)</h1>
        <p className="tool-stage-subtitle">
          Extract text privately, translate locally with your own self-hosted LibreTranslate instance or manually edit/import translations, and rebuild a clean PDF.
        </p>
        <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
      </div>
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="alert alert-info">
          To keep your personal documents private, LocalPDF never sends PDF text to any external translation API automatically. You can edit text side-by-side, export/import JSON, or connect your own local LibreTranslate endpoint.
        </div>
        {error && <div className="alert alert-danger">{error}</div>}
        {sourcePages.map((src, i) => (
          <div className="summary-card" key={i}>
            <h3 style={{ margin: 0 }}>Page {i + 1}</h3>
            <div className="compare-grid">
              <div className="field">
                <label htmlFor={`tr-src-${i}`}>Extracted original</label>
                <textarea id={`tr-src-${i}`} className="textarea" readOnly value={src} />
              </div>
              <div className="field">
                <label htmlFor={`tr-dst-${i}`}>Translated text ({targetLang})</label>
                <textarea
                  id={`tr-dst-${i}`}
                  className="textarea"
                  value={translatedPages[i] ?? ''}
                  onChange={(e) =>
                    setTranslatedPages((prev) =>
                      prev.map((v, idx) => (idx === i ? e.target.value : v))
                    )
                  }
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Translation options</h2>
        <div className="field">
          <label htmlFor="tr-lang">Target language</label>
          <select id="tr-lang" className="select" value={targetLang} onChange={(e) => setTargetLang(e.target.value)}>
            <option value="en">English (en)</option>
            <option value="es">Spanish (es)</option>
            <option value="fr">French (fr)</option>
            <option value="de">German (de)</option>
            <option value="it">Italian (it)</option>
            <option value="pt">Portuguese (pt)</option>
            <option value="nl">Dutch (nl)</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="tr-endpoint">Optional self-hosted LibreTranslate URL</label>
          <input
            id="tr-endpoint"
            className="input"
            placeholder="http://localhost:5000/translate"
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
          />
          <button
            type="button"
            className="btn-secondary"
            disabled={busy || !endpointUrl.trim()}
            onClick={runSelfHostedEndpoint}
          >
            Run my endpoint
          </button>
        </div>

        <button
          type="button"
          className="btn-secondary"
          onClick={() =>
            triggerDownload(
              new Blob([JSON.stringify(sourcePages, null, 2)], { type: 'application/json' }),
              `${baseName(file.name)}-pages.json`
            )
          }
        >
          Export pages JSON
        </button>

        <label className="btn-secondary" style={{ cursor: 'pointer', textAlign: 'center' }}>
          Import translated JSON
          <input
            type="file"
            accept=".json,application/json"
            className="visually-hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const parsed = JSON.parse(await f.text());
                if (Array.isArray(parsed)) setTranslatedPages(parsed.map(String));
              } catch {
                setError('Invalid JSON file.');
              }
            }}
          />
        </label>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy}
            onClick={rebuildPdf}
          >
            {busy ? 'Building PDF...' : 'Rebuild PDF'}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ---------- PDF TO MARKDOWN ---------- */
export function PdfToMarkdownTool() {
  const [file, setFile] = useState<File | null>(null);
  const [markdown, setMarkdown] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const load = async (files: File[]) => {
    setBusy(true);
    setError('');
    try {
      const f = files[0];
      const b = await readFileBytes(f);
      const out = await pdfToMarkdown(b);
      setFile(f);
      setMarkdown(out.markdown);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Markdown conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <div className="tool-empty-stage">
        <h1 className="tool-stage-title">PDF to Markdown</h1>
        <p className="tool-stage-subtitle">
          Convert PDFs into clean Markdown with detected headings, lists, links, and tables — ideal for notes, docs, and LLMs.
        </p>
        {error && <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>{error}</div>}
        {busy ? (
          <div className="summary-card" style={{ width: '100%' }}>
            <strong>Converting locally...</strong>
            <progress className="styled-progress" />
          </div>
        ) : (
          <Dropzone accept=".pdf,application/pdf" buttonLabel="Select PDF file" onFiles={load} />
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1120, width: '100%', margin: '1rem auto 3rem', padding: '0 1.25rem' }}>
      <div className="toolbar-inline">
        <h1 className="tool-stage-title" style={{ fontSize: '1.5rem' }}>{file.name} &rarr; Markdown</h1>
        <div className="toolbar-group">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              navigator.clipboard.writeText(markdown);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
          >
            <Copy size={15} aria-hidden="true" /> {copied ? 'Copied!' : 'Copy Markdown'}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() =>
              triggerDownload(
                new Blob([markdown], { type: 'text/markdown;charset=utf-8' }),
                `${baseName(file.name)}.md`
              )
            }
          >
            <Download size={15} aria-hidden="true" /> Download .md
          </button>
          <button type="button" className="btn-secondary" onClick={() => setFile(null)}>
            New file
          </button>
        </div>
      </div>
      <pre className="code-output">{markdown || '(No extractable text found in this PDF)'}</pre>
    </div>
  );
}

/* ---------- WORKFLOWS BUILDER & RUNNER ---------- */
type StepType = 'rotate' | 'page-numbers' | 'watermark' | 'compress' | 'pdfa' | 'protect';

interface WorkflowStep {
  id: string;
  type: StepType;
  param: string;
}

interface SavedWorkflow {
  id: string;
  name: string;
  steps: WorkflowStep[];
}

const STORAGE_KEY = 'localpdf_workflows_v1';

const STEP_LABELS: Record<StepType, { label: string; hint: string; defaultParam: string }> = {
  rotate: { label: 'Rotate PDF', hint: 'Degrees (90, 180, 270)', defaultParam: '90' },
  'page-numbers': { label: 'Add Page Numbers', hint: 'Position (bottom-center, bottom-right, top-right)', defaultParam: 'bottom-center' },
  watermark: { label: 'Add Text Watermark', hint: 'Watermark text', defaultParam: 'CONFIDENTIAL' },
  compress: { label: 'Compress PDF', hint: 'Level (recommended, extreme, structural)', defaultParam: 'recommended' },
  pdfa: { label: 'Convert to PDF/A', hint: 'Archive title (optional)', defaultParam: 'Archived Document' },
  protect: { label: 'Protect with Password', hint: 'Password to lock output PDF', defaultParam: '' },
};

export function WorkflowsTool() {
  const [name, setName] = useState('My Private Pipeline');
  const [steps, setSteps] = useState<WorkflowStep[]>([
    { id: 's1', type: 'page-numbers', param: 'bottom-center' },
    { id: 's2', type: 'watermark', param: 'PERSONAL COPY' },
  ]);
  const [saved, setSaved] = useState<SavedWorkflow[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<OutputArtifact[] | null>(null);

  const persist = (list: SavedWorkflow[]) => {
    setSaved(list);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore storage errors
    }
  };

  const addStep = (type: StepType) => {
    setSteps((prev) => [
      ...prev,
      { id: `${type}-${Date.now()}`, type, param: STEP_LABELS[type].defaultParam },
    ]);
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    setSteps((prev) => {
      const t = idx + dir;
      if (t < 0 || t >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[t]] = [copy[t], copy[idx]];
      return copy;
    });
  };

  const savePreset = () => {
    const entry: SavedWorkflow = { id: `wf-${Date.now()}`, name: name.trim() || 'Untitled Workflow', steps };
    persist([entry, ...saved.filter((w) => w.name !== entry.name)]);
  };

  const runWorkflow = async () => {
    if (files.length === 0) {
      setError('Select at least one PDF file to run this workflow.');
      return;
    }
    if (steps.length === 0) {
      setError('Add at least one step.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setStatus('Loading PDF(s)...');
      const rawBytes = await Promise.all(files.map((f) => readFileBytes(f)));
      let current = rawBytes.length > 1 ? await mergePdfs(rawBytes) : rawBytes[0];

      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        setStatus(`Step ${i + 1}/${steps.length}: ${STEP_LABELS[s.type].label}...`);
        if (s.type === 'rotate') {
          current = await rotatePdfBytes(current, Number(s.param) || 90);
        } else if (s.type === 'page-numbers') {
          const validPos = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];
          const pos = validPos.includes(s.param) ? s.param : 'bottom-center';
          current = await addPageNumbers(current, {
            position: pos as 'bottom-center',
            format: 'n-of-total',
            startNumber: 1,
            fromPage: 1,
            fontSize: 11,
            margin: 24,
            color: '#222222',
          });
        } else if (s.type === 'watermark') {
          current = await addWatermark(current, {
            type: 'text',
            text: s.param || 'WATERMARK',
            fontSize: 40,
            color: '#e5322d',
            opacity: 0.25,
            rotation: 35,
            position: 'center',
            scale: 1,
          });
        } else if (s.type === 'compress') {
          const lvl =
            s.param === 'extreme' || s.param === 'less' || s.param === 'structural'
              ? s.param
              : 'recommended';
          current = await compressPdf(current, lvl);
        } else if (s.type === 'pdfa') {
          current = await convertToPdfA(current, s.param || undefined);
        } else if (s.type === 'protect' && s.param) {
          current = await protectPdf(current, s.param, {
            ownerPassword: s.param,
            allowPrinting: true,
            allowCopying: false,
            allowModifying: false,
          });
        }
      }

      setResult([
        {
          blob: new Blob([new Uint8Array(current)], { type: 'application/pdf' }),
          filename: `${baseName(files[0].name)}-workflow.pdf`,
          label: 'Download workflow result',
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Workflow failed.');
    } finally {
      setBusy(false);
      setStatus('');
    }
  };

  if (result) {
    return (
      <ResultPanel
        title="Workflow finished!"
        subtitle={`Completed ${steps.length} automated local step${steps.length === 1 ? '' : 's'}.`}
        artifacts={result}
        onReset={() => {
          setResult(null);
          setFiles([]);
        }}
      />
    );
  }

  return (
    <div className="workbench">
      <div className="workbench-canvas" style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
        <div className="toolbar-inline" style={{ margin: 0 }}>
          <h1 className="tool-stage-title" style={{ fontSize: '1.65rem' }}>Custom Workflow Builder</h1>
          <button type="button" className="btn-secondary" onClick={savePreset}>
            <Save size={15} aria-hidden="true" /> Save preset locally
          </button>
        </div>

        <div className="field">
          <label htmlFor="wf-name">Workflow name</label>
          <input id="wf-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        {error && <div className="alert alert-danger">{error}</div>}
        {busy && (
          <div className="summary-card">
            <strong>{status}</strong>
            <progress className="styled-progress" />
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <span className="field-label">Pipeline steps (runs top to bottom)</span>
          {steps.length === 0 ? (
            <div className="empty-state-box">No steps added yet. Add a step from the right sidebar.</div>
          ) : (
            steps.map((s, idx) => (
              <div className="workflow-step-card" key={s.id}>
                <span className="workflow-step-num">{idx + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{STEP_LABELS[s.type].label}</strong>
                  <div style={{ marginTop: '0.35rem' }}>
                    <input
                      className="input"
                      value={s.param}
                      placeholder={STEP_LABELS[s.type].hint}
                      aria-label={`${STEP_LABELS[s.type].label} setting`}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((x) => (x.id === s.id ? { ...x, param: e.target.value } : x))
                        )
                      }
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Move step up"
                    disabled={idx === 0}
                    onClick={() => moveStep(idx, -1)}
                  >
                    <ArrowUp size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    aria-label="Move step down"
                    disabled={idx === steps.length - 1}
                    onClick={() => moveStep(idx, 1)}
                  >
                    <ArrowDown size={13} aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  className="mini-icon-btn danger"
                  aria-label="Remove step"
                  onClick={() => setSteps((prev) => prev.filter((x) => x.id !== s.id))}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>

        <Dropzone
          accept=".pdf,application/pdf"
          multiple
          buttonLabel={files.length ? `${files.length} PDF(s) queued — change` : 'Select PDF file(s) to run'}
          hint="If multiple PDFs are selected, they will be merged first automatically"
          onFiles={setFiles}
        />

        {files.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {files.map((f) => (
              <span className="chip" key={f.name}>
                {f.name} ({formatBytes(f.size)})
              </span>
            ))}
          </div>
        )}
      </div>

      <aside className="workbench-sidebar">
        <h2 className="sidebar-title">Add steps</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          {(Object.keys(STEP_LABELS) as StepType[]).map((t) => (
            <button
              type="button"
              key={t}
              className="btn-secondary"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => addStep(t)}
            >
              <Plus size={15} aria-hidden="true" /> {STEP_LABELS[t].label}
            </button>
          ))}
        </div>

        {saved.length > 0 && (
          <div style={{ marginTop: '0.5rem' }}>
            <span className="field-label">Saved presets</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.4rem' }}>
              {saved.map((wf) => (
                <div key={wf.id} style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ flex: 1, justifyContent: 'flex-start', fontSize: '0.82rem' }}
                    onClick={() => {
                      setName(wf.name);
                      setSteps(wf.steps);
                    }}
                  >
                    {wf.name} ({wf.steps.length})
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn danger"
                    aria-label={`Delete preset ${wf.name}`}
                    onClick={() => persist(saved.filter((x) => x.id !== wf.id))}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn-primary-large"
            style={{ width: '100%' }}
            disabled={busy || files.length === 0 || steps.length === 0}
            onClick={runWorkflow}
          >
            <Play size={18} aria-hidden="true" />
            {busy ? 'Running...' : 'Run workflow'}
          </button>
        </div>
      </aside>
    </div>
  );
}
