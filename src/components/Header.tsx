import { useEffect, useState } from 'react';
import { ChevronDown, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react';
import { CATEGORY_LABELS, TOOLS, type ToolCategory } from '../data/tools';
import { ToolIcon } from './ToolIcon';

interface HeaderProps {
  currentToolId: string | null;
  onOpenPrivacy: () => void;
}

const MEGA_ORDER: ToolCategory[] = [
  'organize',
  'optimize',
  'convert-to',
  'convert-from',
  'edit',
  'security',
  'intelligence',
];

function getSystemScheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getRenderedScheme(): 'light' | 'dark' {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const content = meta?.content ?? 'light dark';
  if (content === 'light' || content === 'dark') return content;
  return getSystemScheme();
}

export function Header({ currentToolId, onOpenPrivacy }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState<'none' | 'convert' | 'all' | 'mobile'>('none');

  useEffect(() => {
    const onHash = () => setMenuOpen('none');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen('none');
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
        if (meta) {
          meta.content = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'light dark';
        }
      }
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', onKey);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggleTheme = () => {
    const current = getRenderedScheme();
    const target: 'light' | 'dark' = current === 'dark' ? 'light' : 'dark';
    const sys = getSystemScheme();
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    try {
      if (target === sys) {
        localStorage.removeItem('color-scheme');
        if (meta) meta.content = 'light dark';
      } else {
        localStorage.setItem('color-scheme', target);
        if (meta) meta.content = target;
      }
    } catch {
      if (meta) meta.content = target;
    }
  };

  const toggleMenu = (kind: 'convert' | 'all' | 'mobile') => {
    setMenuOpen((prev) => (prev === kind ? 'none' : kind));
  };

  const convertTo = TOOLS.filter((t) => t.category === 'convert-to');
  const convertFrom = TOOLS.filter((t) => t.category === 'convert-from');

  return (
    <header className="site-header">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>
      <div className="header-inner">
        <a href="#/" className="brand-link" aria-label="LocalPDF home">
          <svg
            className="brand-logo-svg"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
          >
            <rect width="64" height="64" rx="14" fill="#E5322D" />
            <path
              d="M21 15h15l10 10v24a3 3 0 0 1-3 3H21a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3Z"
              fill="#fff"
            />
            <path d="M36 15v10h10" fill="#FAD2D0" />
            <path
              d="M32 43.2c-.3 0-.6-.1-.8-.3l-5.1-4.8a4.2 4.2 0 0 1 5.9-6 4.2 4.2 0 0 1 5.9 6l-5.1 4.8c-.2.2-.5.3-.8.3Z"
              fill="#E5322D"
            />
          </svg>
          <span>
            <span className="brand-word-local">Local</span>
            <span className="brand-word-pdf">PDF</span>
          </span>
        </a>

        <nav className="header-nav" aria-label="Primary">
          <a
            href="#/merge-pdf"
            className="nav-link"
            aria-current={currentToolId === 'merge-pdf' ? 'page' : undefined}
          >
            Merge PDF
          </a>
          <a
            href="#/split-pdf"
            className="nav-link"
            aria-current={currentToolId === 'split-pdf' ? 'page' : undefined}
          >
            Split PDF
          </a>
          <a
            href="#/compress-pdf"
            className="nav-link"
            aria-current={currentToolId === 'compress-pdf' ? 'page' : undefined}
          >
            Compress PDF
          </a>
          <button
            type="button"
            className="nav-menu-btn"
            aria-expanded={menuOpen === 'convert'}
            aria-controls="mega-menu-convert"
            onClick={() => toggleMenu('convert')}
          >
            Convert PDF <ChevronDown size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="nav-menu-btn"
            aria-expanded={menuOpen === 'all'}
            aria-controls="mega-menu-all"
            onClick={() => toggleMenu('all')}
          >
            All PDF Tools <ChevronDown size={15} aria-hidden="true" />
          </button>
          <a
            href="#/workflows"
            className="nav-link"
            aria-current={currentToolId === 'workflows' ? 'page' : undefined}
          >
            Workflows
          </a>
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="privacy-badge-btn"
            onClick={onOpenPrivacy}
            aria-label="100% local processing — zero uploads. Learn more."
          >
            <ShieldCheck size={16} aria-hidden="true" />
            <span className="privacy-badge-text">100% Local · Zero Uploads</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            id="theme-toggle-btn"
          >
            <span className="theme-toggle-icon-sun" aria-hidden="true">
              <Moon size={18} />
            </span>
            <span className="theme-toggle-icon-moon" aria-hidden="true">
              <Sun size={18} />
            </span>
            <span className="visually-hidden theme-toggle-icon-sun">Switch to dark theme</span>
            <span className="visually-hidden theme-toggle-icon-moon">Switch to light theme</span>
          </button>

          <button
            type="button"
            className="icon-btn mobile-menu-toggle"
            aria-expanded={menuOpen === 'mobile'}
            aria-controls="mega-menu-mobile"
            aria-label={menuOpen === 'mobile' ? 'Close tools menu' : 'Open tools menu'}
            onClick={() => toggleMenu('mobile')}
          >
            {menuOpen === 'mobile' ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen !== 'none' && (
        <>
          <div
            className="mega-menu-backdrop"
            aria-hidden="true"
            onClick={() => setMenuOpen('none')}
          />
          {menuOpen === 'convert' && (
            <div className="mega-menu-panel" id="mega-menu-convert">
              <div className="mega-menu-inner" style={{ maxWidth: 680 }}>
                <div className="mega-menu-col">
                  <h3>Convert to PDF</h3>
                  <ul className="mega-menu-list">
                    {convertTo.map((tool) => (
                      <li key={tool.id}>
                        <a
                          href={`#/${tool.id}`}
                          className="mega-menu-item"
                          onClick={() => setMenuOpen('none')}
                        >
                          <span className="mega-menu-icon" style={{ background: tool.color }}>
                            <ToolIcon name={tool.icon} size={14} />
                          </span>
                          <span>{tool.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mega-menu-col">
                  <h3>Convert from PDF</h3>
                  <ul className="mega-menu-list">
                    {convertFrom.map((tool) => (
                      <li key={tool.id}>
                        <a
                          href={`#/${tool.id}`}
                          className="mega-menu-item"
                          onClick={() => setMenuOpen('none')}
                        >
                          <span className="mega-menu-icon" style={{ background: tool.color }}>
                            <ToolIcon name={tool.icon} size={14} />
                          </span>
                          <span>{tool.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {(menuOpen === 'all' || menuOpen === 'mobile') && (
            <div
              className="mega-menu-panel"
              id={menuOpen === 'all' ? 'mega-menu-all' : 'mega-menu-mobile'}
            >
              <div className="mega-menu-inner">
                {MEGA_ORDER.map((cat) => (
                  <div className="mega-menu-col" key={cat}>
                    <h3>{CATEGORY_LABELS[cat]}</h3>
                    <ul className="mega-menu-list">
                      {TOOLS.filter((t) => t.category === cat).map((tool) => (
                        <li key={tool.id}>
                          <a
                            href={`#/${tool.id}`}
                            className="mega-menu-item"
                            onClick={() => setMenuOpen('none')}
                          >
                            <span className="mega-menu-icon" style={{ background: tool.color }}>
                              <ToolIcon name={tool.icon} size={14} />
                            </span>
                            <span>{tool.title}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </header>
  );
}
