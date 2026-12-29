export type ToolCategory =
  | 'organize'
  | 'optimize'
  | 'convert-to'
  | 'convert-from'
  | 'edit'
  | 'security'
  | 'intelligence'
  | 'workflows';

export type FilterCategory =
  | 'all'
  | 'workflows'
  | 'organize'
  | 'optimize'
  | 'convert'
  | 'edit'
  | 'security'
  | 'intelligence';

export interface ToolDef {
  id: string;
  title: string;
  shortTitle?: string;
  description: string;
  category: ToolCategory;
  color: string;
  icon: string;
  isNew?: boolean;
  accept: string;
  multiple?: boolean;
  allowNoFile?: boolean;
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  organize: 'Organize PDF',
  optimize: 'Optimize PDF',
  'convert-to': 'Convert to PDF',
  'convert-from': 'Convert from PDF',
  edit: 'Edit PDF',
  security: 'PDF Security',
  intelligence: 'PDF Intelligence',
  workflows: 'Workflows',
};

export const FILTER_TABS: { id: FilterCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'organize', label: 'Organize PDF' },
  { id: 'optimize', label: 'Optimize PDF' },
  { id: 'convert', label: 'Convert PDF' },
  { id: 'edit', label: 'Edit PDF' },
  { id: 'security', label: 'PDF Security' },
  { id: 'intelligence', label: 'PDF Intelligence' },
];

export const TOOLS: ToolDef[] = [
  // Organize PDF (6)
  {
    id: 'merge-pdf',
    title: 'Merge PDF',
    description: 'Combine PDFs in the order you want with the easiest PDF merger available.',
    category: 'organize',
    color: '#e5322d',
    icon: 'Merge',
    accept: '.pdf,application/pdf',
    multiple: true,
  },
  {
    id: 'split-pdf',
    title: 'Split PDF',
    description: 'Separate one page or a whole set for easy conversion into independent PDF files.',
    category: 'organize',
    color: '#e5322d',
    icon: 'Scissors',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'remove-pages',
    title: 'Remove pages',
    description: 'Select the pages you want to delete and instantly export a clean PDF.',
    category: 'organize',
    color: '#d9480f',
    icon: 'FileMinus2',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'extract-pages',
    title: 'Extract pages',
    description: 'Pull specific pages out of a PDF into a new single PDF or separate files.',
    category: 'organize',
    color: '#e8590c',
    icon: 'FileOutput',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'organize-pdf',
    title: 'Organize PDF',
    description: 'Sort pages of your PDF file however you like. Delete, rotate, or add pages locally.',
    category: 'organize',
    color: '#e5322d',
    icon: 'LayoutGrid',
    accept: '.pdf,application/pdf',
    multiple: true,
  },
  {
    id: 'scan-to-pdf',
    title: 'Scan to PDF',
    description: 'Capture document scans with your camera or upload photos and enhance them into a PDF.',
    category: 'organize',
    color: '#c92a2a',
    icon: 'ScanLine',
    accept: 'image/*',
    multiple: true,
    allowNoFile: true,
  },

  // Optimize PDF (3)
  {
    id: 'compress-pdf',
    title: 'Compress PDF',
    description: 'Reduce file size while optimizing for maximal PDF quality — right in your browser.',
    category: 'optimize',
    color: '#2f9e44',
    icon: 'Minimize2',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'repair-pdf',
    title: 'Repair PDF',
    description: 'Repair a damaged PDF and recover readable pages and structure locally.',
    category: 'optimize',
    color: '#37b24d',
    icon: 'Wrench',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'ocr-pdf',
    title: 'OCR PDF',
    description: 'Convert scanned PDFs into searchable and selectable text documents using local Tesseract OCR.',
    category: 'optimize',
    color: '#2b8a3e',
    icon: 'ScanText',
    accept: '.pdf,application/pdf',
  },

  // Convert to PDF (5)
  {
    id: 'jpg-to-pdf',
    title: 'JPG to PDF',
    description: 'Convert JPG, PNG, and WebP images to PDF in seconds. Adjust orientation and margins.',
    category: 'convert-to',
    color: '#d97706',
    icon: 'ImagePlus',
    accept: 'image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp',
    multiple: true,
  },
  {
    id: 'word-to-pdf',
    title: 'WORD to PDF',
    description: 'Make DOCX files easy to read by converting them to PDF locally.',
    category: 'convert-to',
    color: '#2b579a',
    icon: 'FileText',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  {
    id: 'powerpoint-to-pdf',
    title: 'POWERPOINT to PDF',
    description: 'Turn PPTX slideshows into clean, easy-to-view PDF documents locally.',
    category: 'convert-to',
    color: '#d24726',
    icon: 'Presentation',
    accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  {
    id: 'excel-to-pdf',
    title: 'EXCEL to PDF',
    description: 'Convert XLSX, XLS, and CSV spreadsheets into neatly paginated PDF tables.',
    category: 'convert-to',
    color: '#217346',
    icon: 'Table',
    accept: '.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv',
  },
  {
    id: 'html-to-pdf',
    title: 'HTML to PDF',
    description: 'Paste HTML markup or upload an HTML file and convert it to PDF locally.',
    category: 'convert-to',
    color: '#e34f26',
    icon: 'Code2',
    accept: '.html,.htm,text/html',
    allowNoFile: true,
  },

  // Convert from PDF (5)
  {
    id: 'pdf-to-jpg',
    title: 'PDF to JPG',
    description: 'Convert each PDF page into a JPG or PNG image and download individually or as a ZIP.',
    category: 'convert-from',
    color: '#d97706',
    icon: 'Images',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'pdf-to-word',
    title: 'PDF to Word',
    description: 'Easily convert your PDF files into editable DOCX Word documents locally.',
    category: 'convert-from',
    color: '#2b579a',
    icon: 'FileType2',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'pdf-to-powerpoint',
    title: 'PDF to PowerPoint',
    description: 'Turn your PDF pages into editable PPTX slideshows right in your browser.',
    category: 'convert-from',
    color: '#d24726',
    icon: 'Projector',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'pdf-to-excel',
    title: 'PDF to Excel',
    description: 'Pull tabular text data straight from PDFs into downloadable XLSX spreadsheets.',
    category: 'convert-from',
    color: '#217346',
    icon: 'Sheet',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'pdf-to-pdfa',
    title: 'PDF to PDF/A',
    description: 'Transform your PDF with PDF/A-2b archival XMP metadata and normalized structure.',
    category: 'convert-from',
    color: '#0f766e',
    icon: 'Archive',
    accept: '.pdf,application/pdf',
  },

  // Edit PDF (6)
  {
    id: 'rotate-pdf',
    title: 'Rotate PDF',
    description: 'Rotate your PDFs the way you need them. Rotate all pages or individual pages at once.',
    category: 'edit',
    color: '#7048e8',
    icon: 'RotateCw',
    accept: '.pdf,application/pdf',
    multiple: true,
  },
  {
    id: 'add-page-numbers',
    title: 'Page numbers',
    description: 'Add page numbers into PDFs with ease. Choose position, format, margin, and font size.',
    category: 'edit',
    color: '#9c36b5',
    icon: 'Hash',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'add-watermark',
    title: 'Watermark',
    description: 'Stamp an image or text over your PDF. Choose typography, opacity, rotation, and position.',
    category: 'edit',
    color: '#7c3aed',
    icon: 'Stamp',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'crop-pdf',
    title: 'Crop PDF',
    description: 'Crop margins of PDF documents or drag a specific area for one page or the whole PDF.',
    category: 'edit',
    color: '#e64980',
    icon: 'Crop',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'edit-pdf',
    title: 'Edit PDF',
    description: 'Add text, images, shapes, highlights, or freehand drawings directly onto your PDF.',
    category: 'edit',
    color: '#6741d9',
    icon: 'SquarePen',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'pdf-forms',
    title: 'PDF Forms',
    description: 'Fill existing interactive PDF form fields or add new text fields and checkboxes.',
    category: 'edit',
    color: '#0ca678',
    icon: 'ClipboardList',
    isNew: true,
    accept: '.pdf,application/pdf',
  },

  // PDF Security (5)
  {
    id: 'unlock-pdf',
    title: 'Unlock PDF',
    description: 'Remove PDF password security using your password, locally with zero server upload.',
    category: 'security',
    color: '#1971c2',
    icon: 'LockOpen',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'protect-pdf',
    title: 'Protect PDF',
    description: 'Encrypt PDF files with real 128-bit password protection and custom permission flags.',
    category: 'security',
    color: '#1864ab',
    icon: 'Lock',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'sign-pdf',
    title: 'Sign PDF',
    description: 'Draw, type, or upload your signature and place it anywhere on your PDF pages.',
    category: 'security',
    color: '#364fc7',
    icon: 'PenTool',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'redact-pdf',
    title: 'Redact PDF',
    description: 'Draw redaction boxes to permanently flatten and erase sensitive info from your PDF.',
    category: 'security',
    color: '#b91c1c',
    icon: 'Eraser',
    accept: '.pdf,application/pdf',
  },
  {
    id: 'compare-pdf',
    title: 'Compare PDF',
    description: 'View two PDFs side by side with visual pixel-diff overlay and text difference report.',
    category: 'security',
    color: '#1d4ed8',
    icon: 'GitCompareArrows',
    accept: '.pdf,application/pdf',
    multiple: true,
  },

  // PDF Intelligence (3)
  {
    id: 'ai-summarizer',
    title: 'AI Summarizer',
    description: 'Private on-device extractive summarization: key points, keywords, and reading stats.',
    category: 'intelligence',
    color: '#0c8599',
    icon: 'Sparkles',
    isNew: true,
    accept: '.pdf,application/pdf',
  },
  {
    id: 'translate-pdf',
    title: 'Translate PDF',
    description: 'Private translation workbench: extract, translate locally or via your own endpoint, and rebuild.',
    category: 'intelligence',
    color: '#0891b2',
    icon: 'Languages',
    isNew: true,
    accept: '.pdf,application/pdf',
  },
  {
    id: 'pdf-to-markdown',
    title: 'PDF to Markdown',
    description: 'Turn PDFs into clean Markdown with detected headings, lists, links, and tables.',
    category: 'intelligence',
    color: '#4f46e5',
    icon: 'FileCode2',
    isNew: true,
    accept: '.pdf,application/pdf',
  },

  // Workflows (1)
  {
    id: 'workflows',
    title: 'Create a workflow',
    description: 'Chain multiple local tools together, save presets in your browser, and run them in one click.',
    category: 'workflows',
    color: '#e5322d',
    icon: 'Workflow',
    accept: '.pdf,application/pdf',
    allowNoFile: true,
  },
];

export const TOOL_MAP = new Map<string, ToolDef>(TOOLS.map((t) => [t.id, t]));

export function matchesFilter(tool: ToolDef, filter: FilterCategory): boolean {
  if (filter === 'all') return true;
  if (filter === 'convert') {
    return tool.category === 'convert-to' || tool.category === 'convert-from';
  }
  return tool.category === filter;
}
