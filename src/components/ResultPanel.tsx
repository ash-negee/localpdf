import { CheckCircle2, Download, RotateCcw } from 'lucide-react';
import { formatBytes } from '../lib/format';

export interface OutputArtifact {
  blob: Blob;
  filename: string;
  label?: string;
}

interface ResultPanelProps {
  title: string;
  subtitle?: string;
  artifacts: OutputArtifact[];
  stats?: { label: string; value: string }[];
  onReset: () => void;
  extra?: React.ReactNode;
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function ResultPanel({ title, subtitle, artifacts, stats, onReset, extra }: ResultPanelProps) {
  return (
    <section className="result-panel" aria-live="polite">
      <div className="result-icon-circle">
        <CheckCircle2 size={32} aria-hidden="true" />
      </div>
      <div>
        <h2 style={{ margin: 0, fontSize: '1.55rem', fontWeight: 800 }}>{title}</h2>
        {subtitle && (
          <p style={{ margin: '0.45rem 0 0', color: 'var(--ink-secondary)' }}>{subtitle}</p>
        )}
      </div>

      {stats && stats.length > 0 && (
        <div className="result-stats">
          {stats.map((s) => (
            <div key={s.label}>
              <span style={{ color: 'var(--ink-muted)' }}>{s.label}: </span>
              <strong>{s.value}</strong>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.75rem' }}>
        {artifacts.map((art) => (
          <button
            key={art.filename}
            type="button"
            className="btn-primary-large"
            onClick={() => triggerDownload(art.blob, art.filename)}
          >
            <Download size={20} aria-hidden="true" />
            {art.label ?? `Download ${art.filename}`}
            <span style={{ fontSize: '0.82rem', opacity: 0.85 }}>
              ({formatBytes(art.blob.size)})
            </span>
          </button>
        ))}
      </div>

      {extra}

      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button type="button" className="btn-secondary" onClick={onReset}>
          <RotateCcw size={16} aria-hidden="true" />
          Process another file
        </button>
        <a href="#/" className="btn-secondary">
          All tools
        </a>
      </div>
    </section>
  );
}
