import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Header } from './components/Header';
import { PrivacyDialog } from './components/PrivacyDialog';
import { HomePage } from './pages/HomePage';
import { CATEGORY_LABELS, TOOL_MAP } from './data/tools';
import {
  ExtractPagesTool,
  MergePdfTool,
  OrganizePdfTool,
  RemovePagesTool,
  ScanToPdfTool,
  SplitPdfTool,
} from './tools/OrganizeTools';
import {
  CompressPdfTool,
  HtmlToPdfTool,
  JpgToPdfTool,
  OcrPdfTool,
  OfficeToPdfTool,
  PdfFromConvertTool,
  PdfToJpgTool,
  RepairPdfTool,
} from './tools/OptimizeConvertTools';
import {
  CropPdfTool,
  EditPdfTool,
  PageNumbersTool,
  PdfFormsTool,
  RotatePdfTool,
  WatermarkTool,
} from './tools/EditTools';
import {
  ComparePdfTool,
  ProtectPdfTool,
  RedactPdfTool,
  SignPdfTool,
  UnlockPdfTool,
} from './tools/SecurityTools';
import {
  AiSummarizerTool,
  PdfToMarkdownTool,
  TranslatePdfTool,
  WorkflowsTool,
} from './tools/IntelligenceTools';

function parseHashRoute(): string | null {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim();
  return hash || null;
}

function renderTool(toolId: string) {
  switch (toolId) {
    case 'merge-pdf':
      return <MergePdfTool />;
    case 'split-pdf':
      return <SplitPdfTool />;
    case 'remove-pages':
      return <RemovePagesTool />;
    case 'extract-pages':
      return <ExtractPagesTool />;
    case 'organize-pdf':
      return <OrganizePdfTool />;
    case 'scan-to-pdf':
      return <ScanToPdfTool />;
    case 'compress-pdf':
      return <CompressPdfTool />;
    case 'repair-pdf':
      return <RepairPdfTool />;
    case 'ocr-pdf':
      return <OcrPdfTool />;
    case 'jpg-to-pdf':
      return <JpgToPdfTool />;
    case 'word-to-pdf':
      return <OfficeToPdfTool kind="word" />;
    case 'powerpoint-to-pdf':
      return <OfficeToPdfTool kind="powerpoint" />;
    case 'excel-to-pdf':
      return <OfficeToPdfTool kind="excel" />;
    case 'html-to-pdf':
      return <HtmlToPdfTool />;
    case 'pdf-to-jpg':
      return <PdfToJpgTool />;
    case 'pdf-to-word':
      return <PdfFromConvertTool kind="word" />;
    case 'pdf-to-powerpoint':
      return <PdfFromConvertTool kind="powerpoint" />;
    case 'pdf-to-excel':
      return <PdfFromConvertTool kind="excel" />;
    case 'pdf-to-pdfa':
      return <PdfFromConvertTool kind="pdfa" />;
    case 'rotate-pdf':
      return <RotatePdfTool />;
    case 'add-page-numbers':
      return <PageNumbersTool />;
    case 'add-watermark':
      return <WatermarkTool />;
    case 'crop-pdf':
      return <CropPdfTool />;
    case 'edit-pdf':
      return <EditPdfTool />;
    case 'pdf-forms':
      return <PdfFormsTool />;
    case 'unlock-pdf':
      return <UnlockPdfTool />;
    case 'protect-pdf':
      return <ProtectPdfTool />;
    case 'sign-pdf':
      return <SignPdfTool />;
    case 'redact-pdf':
      return <RedactPdfTool />;
    case 'compare-pdf':
      return <ComparePdfTool />;
    case 'ai-summarizer':
      return <AiSummarizerTool />;
    case 'translate-pdf':
      return <TranslatePdfTool />;
    case 'pdf-to-markdown':
      return <PdfToMarkdownTool />;
    case 'workflows':
      return <WorkflowsTool />;
    default:
      return null;
  }
}

export default function App() {
  const [toolId, setToolId] = useState<string | null>(() => parseHashRoute());
  const privacyDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const onHash = () => {
      const next = parseHashRoute();
      setToolId(next);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const currentTool = toolId ? TOOL_MAP.get(toolId) ?? null : null;

  useEffect(() => {
    document.title = currentTool
      ? `${currentTool.title} | LocalPDF`
      : 'LocalPDF | Private Offline-First PDF Tools';
  }, [currentTool]);

  return (
    <div className="app-shell">
      <Header
        currentToolId={toolId}
        onOpenPrivacy={() => privacyDialogRef.current?.showModal()}
      />

      <main id="main-content" className="app-main">
        {currentTool ? (
          <div className="tool-page">
            <div className="tool-page-header">
              <a href="#/" className="breadcrumb-back">
                <ArrowLeft size={16} aria-hidden="true" />
                All PDF tools
              </a>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink-muted)' }}>
                {CATEGORY_LABELS[currentTool.category]} &middot; 100% Local Processing
              </span>
            </div>
            <div key={currentTool.id}>{renderTool(currentTool.id)}</div>
          </div>
        ) : (
          <HomePage />
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
            <ShieldCheck size={17} color="var(--success)" aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              <strong>LocalPDF</strong> &mdash; Personal zero-upload PDF suite. All processing happens in your browser.
            </span>
          </div>
          <div className="footer-links">
            <a href="#/">All Tools</a>
            <a href="#/workflows">Workflows</a>
            <button
              type="button"
              style={{ border: 0, background: 'transparent', padding: 0, color: 'inherit', textDecoration: 'underline' }}
              onClick={() => privacyDialogRef.current?.showModal()}
            >
              Privacy Guarantee
            </button>
          </div>
        </div>
      </footer>

      <PrivacyDialog dialogRef={privacyDialogRef} />
    </div>
  );
}
