import { useMemo, useState } from 'react';
import { HardDrive, Lock, Search, WifiOff, Zap } from 'lucide-react';
import {
  FILTER_TABS,
  TOOLS,
  matchesFilter,
  type FilterCategory,
} from '../data/tools';
import { ToolIcon } from '../components/ToolIcon';

export function HomePage() {
  const [activeFilter, setActiveFilter] = useState<FilterCategory>('all');
  const [query, setQuery] = useState('');

  const visibleTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (!matchesFilter(tool, activeFilter)) return false;
      if (!q) return true;
      return (
        tool.title.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q)
      );
    });
  }, [activeFilter, query]);

  return (
    <>
      <section className="home-hero">
        <div className="home-hero-inner">
          <h1 className="home-title">Every tool you need to work with PDFs, 100% locally</h1>
          <p className="home-subtitle">
            Your private clone of all 33 iLovePDF tools plus custom workflows. Merge, split, compress,
            convert, edit, OCR, redact, sign, and encrypt PDFs directly in your browser — zero uploads.
          </p>
        </div>

        <div className="home-search-wrap">
          <Search size={18} className="home-search-icon" aria-hidden="true" />
          <label htmlFor="tool-search" className="visually-hidden">
            Search PDF tools
          </label>
          <input
            id="tool-search"
            type="search"
            className="home-search-input"
            placeholder="Search 34 tools (e.g. merge, compress, OCR, redact, word)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="home-controls" role="group" aria-label="Filter tools by category">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="category-pill"
              aria-pressed={activeFilter === tab.id}
              onClick={() => setActiveFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      <section className="tools-grid-section" aria-label="Available PDF tools">
        {visibleTools.length === 0 ? (
          <div className="empty-state-box">
            <p style={{ margin: 0, fontWeight: 600 }}>No tools matched &ldquo;{query}&rdquo;.</p>
            <button
              type="button"
              className="btn-secondary"
              style={{ marginTop: '0.85rem' }}
              onClick={() => {
                setQuery('');
                setActiveFilter('all');
              }}
            >
              Show all tools
            </button>
          </div>
        ) : (
          <ul className="tools-grid" role="list">
            {visibleTools.map((tool) => (
              <li key={tool.id}>
                <a href={`#/${tool.id}`} className="tool-card" id={`tool-card-${tool.id}`}>
                  <div className="tool-card-top">
                    <span className="tool-icon-badge" style={{ background: tool.color }}>
                      <ToolIcon name={tool.icon} size={24} />
                    </span>
                    {tool.isNew ? (
                      <span className="tool-badge-new">New!</span>
                    ) : (
                      <span className="tool-badge-local">Local</span>
                    )}
                  </div>
                  <h2 className="tool-card-title">{tool.title}</h2>
                  <p className="tool-card-desc">{tool.description}</p>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="privacy-strip-section" aria-label="Why LocalPDF is private">
        <div className="privacy-strip">
          <div className="privacy-point">
            <span className="privacy-point-icon">
              <Lock size={19} aria-hidden="true" />
            </span>
            <div>
              <h3>Documents stay on your device</h3>
              <p>Bank statements, IDs, and contracts are processed solely in browser memory — never sent to a server.</p>
            </div>
          </div>
          <div className="privacy-point">
            <span className="privacy-point-icon">
              <WifiOff size={19} aria-hidden="true" />
            </span>
            <div>
              <h3>Static GitHub Pages hosting</h3>
              <p>Deploy freely as static HTML/CSS/JS with zero backend, no accounts, no watermarks, and no file limits.</p>
            </div>
          </div>
          <div className="privacy-point">
            <span className="privacy-point-icon">
              <Zap size={19} aria-hidden="true" />
            </span>
            <div>
              <h3>Instant local speed</h3>
              <p>No waiting for huge PDFs to upload and download. Everything runs right on your CPU/GPU.</p>
            </div>
          </div>
          <div className="privacy-point">
            <span className="privacy-point-icon">
              <HardDrive size={19} aria-hidden="true" />
            </span>
            <div>
              <h3>Full toolset parity</h3>
              <p>All 33 iLovePDF tools across Organize, Optimize, Convert, Edit, Security, and Intelligence — plus Workflows.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
