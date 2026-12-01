import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  CheckSquare,
  ChevronDown,
  CloudDownload,
  CloudUpload,
  Download,
  FileText,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Palette,
  Printer,
  Redo2,
  RemoveFormatting,
  Save,
  ScissorsLineDashed,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  ZoomIn,
} from 'lucide-react';
import { FormEvent, MouseEvent as ReactMouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dataService } from '../../services/dataService';
import {
  fetchGoogleDocPlainText,
  syncTextToGoogleDoc,
} from '../../services/googleWorkspaceService';
import { DocStudioContent } from '../../types/nexops';
import { sanitizeExternalHttpUrl } from '../../utils/storage';

interface DocsStudioEditorProps {
  docId: string;
  title: string;
  department?: string;
  accessLabel?: string;
  googleFileId?: string | null;
  googleToken: string | null;
  readOnly: boolean;
  actorName: string;
  onNotify: (
    title: string,
    description: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
  ) => void;
}

const FONT_OPTIONS = [
  { label: 'Calibri (Default)', value: "'Calibri', 'Carlito', 'Segoe UI', sans-serif" },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Segoe UI', value: '"Segoe UI", Tahoma, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
];

const FONT_SIZE_OPTIONS = [
  { label: '9pt', cmd: '1', pt: '9pt' },
  { label: '10pt', cmd: '2', pt: '10pt' },
  { label: '11pt', cmd: '3', pt: '11pt' },
  { label: '12pt', cmd: '3', pt: '12pt' },
  { label: '14pt', cmd: '4', pt: '14pt' },
  { label: '18pt', cmd: '5', pt: '18pt' },
  { label: '24pt', cmd: '6', pt: '24pt' },
  { label: '32pt', cmd: '7', pt: '32pt' },
];

const ZOOM_PRESETS = [75, 90, 100, 125, 150];
const LINE_SPACING_OPTIONS = [
  { label: 'Single (1.0)', value: '1.0' },
  { label: '1.15 (Google Docs)', value: '1.15' },
  { label: '1.5 Lines', value: '1.5' },
  { label: 'Double (2.0)', value: '2.0' },
];

type DocStyleType = 'P' | 'TITLE' | 'SUBTITLE' | 'H1' | 'H2' | 'H3' | 'BLOCKQUOTE';

const TEXT_COLORS = [
  '#1F1F1F',
  '#0F172A',
  '#475569',
  '#0B57D0',
  '#1E40AF',
  '#047857',
  '#B45309',
  '#DC2626',
  '#7C3AED',
];

const HIGHLIGHT_COLORS = [
  'transparent',
  '#FEF08A',
  '#BBF7D0',
  '#BFDBFE',
  '#E9D5FF',
  '#FED7AA',
  '#FECACA',
];

const ALLOWED_FONT_VALUES = new Set(FONT_OPTIONS.map((f) => f.value));

function resolveSafeFontFamily(rawFont?: string | null): string {
  if (rawFont && ALLOWED_FONT_VALUES.has(rawFont)) {
    return rawFont;
  }
  return FONT_OPTIONS[0].value;
}

const ALLOWED_DOC_TAGS = new Set([
  'P',
  'DIV',
  'SPAN',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'SUB',
  'SUP',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'PRE',
  'CODE',
  'UL',
  'OL',
  'LI',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'TH',
  'TD',
  'HR',
  'A',
  'FONT',
]);

const STRIP_TREE_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'SVG',
  'MATH',
  'FORM',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'BUTTON',
  'META',
  'LINK',
  'BASE',
  'AUDIO',
  'VIDEO',
  'SOURCE',
]);

const SAFE_CSS_PROPERTIES = new Set([
  'color',
  'background',
  'background-color',
  'font-size',
  'font-weight',
  'font-style',
  'font-family',
  'text-decoration',
  'text-align',
  'margin',
  'margin-top',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'padding',
  'padding-top',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'border',
  'border-top',
  'border-bottom',
  'border-left',
  'border-collapse',
  'width',
  'line-height',
  'letter-spacing',
  'list-style-type',
  'page-break-after',
  'break-after',
]);

function sanitizeInlineStyle(rawStyle: string): string {
  if (!rawStyle) return '';
  const safeDecls: string[] = [];
  for (const decl of rawStyle.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!SAFE_CSS_PROPERTIES.has(prop) || !val) continue;
    const valLower = val.toLowerCase();
    if (
      valLower.includes('url(') ||
      valLower.includes('expression(') ||
      valLower.includes('@import') ||
      valLower.includes('javascript:') ||
      valLower.includes('behavior:') ||
      /[<>]/.test(val)
    ) {
      continue;
    }
    safeDecls.push(`${prop}:${val}`);
  }
  return safeDecls.join(';');
}

function sanitizeSafeAnchorHref(rawHref?: string | null): string | null {
  const trimmed = (rawHref ?? '').trim();
  if (!trimmed) return null;
  if (/^mailto:[^\s<>"']+$/i.test(trimmed)) {
    return trimmed;
  }
  return sanitizeExternalHttpUrl(trimmed);
}

function sanitizeLoadedHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';
  if (typeof DOMParser === 'undefined') {
    return escapeHtml(html);
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');

  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (STRIP_TREE_TAGS.has(tag)) {
      return null;
    }

    if (!ALLOWED_DOC_TAGS.has(tag)) {
      const frag = document.createDocumentFragment();
      el.childNodes.forEach((child) => {
        const cleanedChild = cleanNode(child);
        if (cleanedChild) frag.appendChild(cleanedChild);
      });
      return frag;
    }

    const outEl = document.createElement(tag.toLowerCase());
    const styleAttr = el.getAttribute('style');
    if (styleAttr) {
      const safeStyle = sanitizeInlineStyle(styleAttr);
      if (safeStyle) outEl.setAttribute('style', safeStyle);
    }

    // Preserve safe studio structural data attributes
    if (tag === 'UL' && el.getAttribute('data-checklist') === 'true') {
      outEl.setAttribute('data-checklist', 'true');
    }
    if (tag === 'LI' && el.hasAttribute('data-checked')) {
      outEl.setAttribute('data-checked', el.getAttribute('data-checked') === 'true' ? 'true' : 'false');
    }
    if (tag === 'DIV' && el.getAttribute('data-page-break') === 'true') {
      outEl.setAttribute('data-page-break', 'true');
      outEl.setAttribute('contenteditable', 'false');
    }
    if ((tag === 'P' || tag === 'DIV') && el.getAttribute('data-doc-style')) {
      const st = el.getAttribute('data-doc-style');
      if (st === 'title' || st === 'subtitle') {
        outEl.setAttribute('data-doc-style', st);
      }
    }

    if (tag === 'A') {
      const safeHref = sanitizeSafeAnchorHref(el.getAttribute('href'));
      if (safeHref) {
        outEl.setAttribute('href', safeHref);
        outEl.setAttribute('target', '_blank');
        outEl.setAttribute('rel', 'noopener noreferrer');
      }
    } else if (tag === 'FONT') {
      const color = el.getAttribute('color');
      const face = el.getAttribute('face');
      const size = el.getAttribute('size');
      if (color && /^#[0-9a-f]{3,8}$|^[a-z]+$/i.test(color.trim())) {
        outEl.setAttribute('color', color.trim());
      }
      if (face && !/[<>;"()]/.test(face)) {
        outEl.setAttribute('face', face.trim());
      }
      if (size && /^[1-7]$/.test(size.trim())) {
        outEl.setAttribute('size', size.trim());
      }
    } else if (tag === 'TD' || tag === 'TH') {
      const colSpan = el.getAttribute('colspan');
      const rowSpan = el.getAttribute('rowspan');
      if (colSpan && /^\d{1,2}$/.test(colSpan)) outEl.setAttribute('colspan', colSpan);
      if (rowSpan && /^\d{1,2}$/.test(rowSpan)) outEl.setAttribute('rowspan', rowSpan);
    }

    el.childNodes.forEach((child) => {
      const cleanedChild = cleanNode(child);
      if (cleanedChild) outEl.appendChild(cleanedChild);
    });
    return outEl;
  };

  const container = document.createElement('div');
  parsed.body.childNodes.forEach((child) => {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  });
  return container.innerHTML;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface DocTemplateDef {
  id: string;
  label: string;
  subtitle: string;
  buildHtml: (title: string, author: string) => string;
}

const DOC_TEMPLATES: DocTemplateDef[] = [
  {
    id: 'blank',
    label: 'Blank Document',
    subtitle: 'Clean Calibri document canvas',
    buildHtml: (title) =>
      `<p data-doc-style="title" style="font-size:24pt;font-weight:700;margin-bottom:4px;color:#0F172A;">${escapeHtml(
        title || 'Untitled Document',
      )}</p><p>Start drafting your corporate document here...</p>`,
  },
  {
    id: 'executive_brief',
    label: 'Executive Brief & Memo',
    subtitle: 'Structured leadership memo with summary table',
    buildHtml: (title, author) =>
      `<p data-doc-style="title" style="font-size:24pt;font-weight:700;margin-bottom:4px;color:#0F172A;">${escapeHtml(
        title || 'Executive Operations Brief',
      )}</p><p data-doc-style="subtitle" style="font-size:13pt;color:#475569;margin-bottom:14px;">Prepared by ${escapeHtml(
        author,
      )} · NexOps Enterprise Operations</p><hr/><h2 style="font-size:15pt;font-weight:700;margin-top:14px;margin-bottom:6px;color:#0F172A;">1. Executive Summary</h2><p>Outline key quarterly operational objectives, risk mitigations, and cross-departmental alignment targets below.</p><h2 style="font-size:15pt;font-weight:700;margin-top:14px;margin-bottom:6px;color:#0F172A;">2. Key Milestones &amp; Owners</h2><table style="border-collapse:collapse;width:100%;margin:10px 0;font-size:11pt;"><tbody><tr><th style="border:1px solid #cbd5e1;background:#f8fafc;padding:6px 10px;text-align:left;font-weight:700;">Deliverable</th><th style="border:1px solid #cbd5e1;background:#f8fafc;padding:6px 10px;text-align:left;font-weight:700;">Owner</th><th style="border:1px solid #cbd5e1;background:#f8fafc;padding:6px 10px;text-align:left;font-weight:700;">Target Date</th></tr><tr><td style="border:1px solid #cbd5e1;padding:6px 10px;">Infrastructure Compliance Audit</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">Operations Lead</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">Q4 Week 3</td></tr><tr><td style="border:1px solid #cbd5e1;padding:6px 10px;">Vendor SLA Renewal Review</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">Finance &amp; Legal</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">Q4 Week 5</td></tr></tbody></table><h2 style="font-size:15pt;font-weight:700;margin-top:14px;margin-bottom:6px;color:#0F172A;">3. Action Checklist</h2><ul data-checklist="true"><li data-checked="true">Confirm departmental budget allocations</li><li data-checked="false">Distribute compliance sign-off packet to leads</li></ul>`,
  },
  {
    id: 'sop_draft',
    label: 'Standard Operating Procedure',
    subtitle: 'Compliance SOP with steps & verification checklist',
    buildHtml: (title, author) =>
      `<p data-doc-style="title" style="font-size:24pt;font-weight:700;margin-bottom:4px;color:#0F172A;">${escapeHtml(
        title || 'Standard Operating Procedure (SOP)',
      )}</p><p data-doc-style="subtitle" style="font-size:13pt;color:#475569;margin-bottom:14px;">Document Owner: ${escapeHtml(
        author,
      )} · Revision 1.0 · Internal Compliance Controlled</p><h2 style="font-size:15pt;font-weight:700;margin-top:12px;margin-bottom:6px;">Purpose &amp; Scope</h2><p>Defines mandatory operational controls, escalation thresholds, and audit logging expectations across NexOps teams.</p><h2 style="font-size:15pt;font-weight:700;margin-top:12px;margin-bottom:6px;">Procedure Steps</h2><ol><li>Verify incoming operational request metadata and priority classification.</li><li>Attach supporting compliance artifacts prior to reviewer routing.</li><li>Record sign-off verification inside the audit trail.</li></ol><h2 style="font-size:15pt;font-weight:700;margin-top:12px;margin-bottom:6px;">Verification Checklist</h2><ul data-checklist="true"><li data-checked="false">Access permissions reviewed by Super Admin</li><li data-checked="false">Backup &amp; retention policy verified</li></ul>`,
  },
  {
    id: 'meeting_notes',
    label: 'Meeting Notes & Action Items',
    subtitle: 'Agenda, attendees, decisions & follow-up checklist',
    buildHtml: (title, author) =>
      `<p data-doc-style="title" style="font-size:24pt;font-weight:700;margin-bottom:4px;color:#0F172A;">${escapeHtml(
        title || 'Weekly Operations Sync — Notes',
      )}</p><p data-doc-style="subtitle" style="font-size:13pt;color:#475569;margin-bottom:12px;">Facilitator: ${escapeHtml(
        author,
      )} · ${new Date().toLocaleDateString()}</p><h2 style="font-size:15pt;font-weight:700;margin-top:12px;margin-bottom:6px;">Agenda &amp; Discussion</h2><ul><li>Review active project milestones and delivery blockers</li><li>Confirm cross-team SLA handoffs for upcoming release</li></ul><h2 style="font-size:15pt;font-weight:700;margin-top:12px;margin-bottom:6px;">Key Decisions</h2><blockquote>Prioritize automated compliance verification before Friday release window.</blockquote><h2 style="font-size:15pt;font-weight:700;margin-top:12px;margin-bottom:6px;">Follow-Up Action Items</h2><ul data-checklist="true"><li data-checked="false">Share updated rollout timeline with department leads</li><li data-checked="false">Schedule post-release retrospective review</li></ul>`,
  },
];

export function DocsStudioEditor({
  docId,
  title,
  department,
  accessLabel,
  googleFileId,
  googleToken,
  readOnly,
  actorName,
  onNotify,
}: DocsStudioEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);

  const [docTitle, setDocTitle] = useState(title);
  const [defaultFont, setDefaultFont] = useState(FONT_OPTIONS[0].value);
  const [fontSizePt, setFontSizePt] = useState('11pt');
  const [blockTag, setBlockTag] = useState<DocStyleType>('P');
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [lineSpacing, setLineSpacing] = useState<string>('1.5');
  const [paragraphSpacing, setParagraphSpacing] = useState<boolean>(true);
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [syncingGoogle, setSyncingGoogle] = useState(false);

  // Snapshot undo/redo stacks for reliable undo across custom HTML commands
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const lastCommittedHtmlRef = useRef<string>('');

  // Popovers (no window.prompt / window.alert)
  const [openPopover, setOpenPopover] = useState<
    'none' | 'textColor' | 'highlight' | 'link' | 'table' | 'spacing' | 'templates'
  >('none');
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDocTitle(title);
  }, [title]);

  // Load initial document content from localStorage -> Supabase cloud
  useEffect(() => {
    let active = true;
    const initialHtml = DOC_TEMPLATES[0].buildHtml(title, actorName);

    const local = dataService.workspaceStudio.loadLocal<DocStudioContent>('docs', docId);
    const resolvedHtml = local?.html ? sanitizeLoadedHtml(local.html) : initialHtml;
    setHtmlContent(resolvedHtml);
    lastCommittedHtmlRef.current = resolvedHtml;
    setUndoStack([]);
    setRedoStack([]);
    if (local?.defaultFont) setDefaultFont(resolveSafeFontFamily(local.defaultFont));
    if (local?.zoom && ZOOM_PRESETS.includes(local.zoom)) setZoomPercent(local.zoom);
    if (local?.lineSpacing) setLineSpacing(local.lineSpacing);
    if (local?.docTitle) setDocTitle(local.docTitle);
    if (local?.updatedAt) setLastSavedAt(local.updatedAt);

    if (editorRef.current) {
      editorRef.current.innerHTML = resolvedHtml;
    }

    void dataService.workspaceStudio
      .fetchCloud<DocStudioContent>('docs', docId)
      .then((cloud) => {
        if (!active || !cloud?.html) return;
        const safe = sanitizeLoadedHtml(cloud.html);
        setHtmlContent(safe);
        lastCommittedHtmlRef.current = safe;
        if (cloud.defaultFont) setDefaultFont(resolveSafeFontFamily(cloud.defaultFont));
        if (cloud.zoom && ZOOM_PRESETS.includes(cloud.zoom)) setZoomPercent(cloud.zoom);
        if (cloud.lineSpacing) setLineSpacing(cloud.lineSpacing);
        if (cloud.docTitle) setDocTitle(cloud.docTitle);
        setLastSavedAt(cloud.updatedAt);
        if (editorRef.current && editorRef.current.innerHTML !== safe) {
          editorRef.current.innerHTML = safe;
        }
      });

    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [actorName, docId, title]);

  const persistDocument = useCallback(
    async (
      nextHtml: string,
      overrides?: Partial<Pick<DocStudioContent, 'defaultFont' | 'zoom' | 'lineSpacing' | 'docTitle'>>,
    ) => {
      if (readOnly) return;
      setSaveState('saving');
      const now = new Date().toISOString();
      const safeHtml = sanitizeLoadedHtml(nextHtml);
      const safeFont = resolveSafeFontFamily(overrides?.defaultFont ?? defaultFont);
      const payload: DocStudioContent = {
        html: safeHtml,
        defaultFont: safeFont,
        zoom: overrides?.zoom ?? zoomPercent,
        lineSpacing: overrides?.lineSpacing ?? lineSpacing,
        docTitle: overrides?.docTitle ?? docTitle,
        updatedAt: now,
        updatedBy: actorName,
      };
      await dataService.workspaceStudio.save('docs', docId, payload, actorName);
      setLastSavedAt(now);
      setSaveState('saved');
    },
    [actorName, defaultFont, docId, docTitle, lineSpacing, readOnly, zoomPercent],
  );

  const scheduleSave = useCallback(
    (
      nextHtml: string,
      overrides?: Partial<Pick<DocStudioContent, 'defaultFont' | 'zoom' | 'lineSpacing' | 'docTitle'>>,
    ) => {
      if (readOnly) return;
      setSaveState('saving');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        void persistDocument(nextHtml, overrides);
      }, 450);
    },
    [persistDocument, readOnly],
  );

  const captureSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    editorRef.current?.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const commitEditorHtml = (pushUndo = true) => {
    if (!editorRef.current || readOnly) return;
    const current = editorRef.current.innerHTML;
    if (pushUndo && lastCommittedHtmlRef.current !== current) {
      setUndoStack((prev) => [...prev.slice(-29), lastCommittedHtmlRef.current]);
      setRedoStack([]);
    }
    lastCommittedHtmlRef.current = current;
    setHtmlContent(current);
    scheduleSave(current);
  };

  const handleEditorInput = () => {
    commitEditorHtml(true);
  };

  const handleUndo = () => {
    if (readOnly) return;
    if (undoStack.length > 0 && editorRef.current) {
      const prevHtml = undoStack[undoStack.length - 1];
      const current = editorRef.current.innerHTML;
      setUndoStack((u) => u.slice(0, -1));
      setRedoStack((r) => [...r, current]);
      editorRef.current.innerHTML = prevHtml;
      lastCommittedHtmlRef.current = prevHtml;
      setHtmlContent(prevHtml);
      scheduleSave(prevHtml);
      return;
    }
    restoreSelection();
    document.execCommand('undo');
    commitEditorHtml(false);
  };

  const handleRedo = () => {
    if (readOnly) return;
    if (redoStack.length > 0 && editorRef.current) {
      const nextHtml = redoStack[redoStack.length - 1];
      const current = editorRef.current.innerHTML;
      setRedoStack((r) => r.slice(0, -1));
      setUndoStack((u) => [...u, current]);
      editorRef.current.innerHTML = nextHtml;
      lastCommittedHtmlRef.current = nextHtml;
      setHtmlContent(nextHtml);
      scheduleSave(nextHtml);
      return;
    }
    restoreSelection();
    document.execCommand('redo');
    commitEditorHtml(false);
  };

  const execCommand = (command: string, value?: string) => {
    if (readOnly) return;
    restoreSelection();
    document.execCommand(command, false, value);
    commitEditorHtml(true);
  };

  const handleStyleChange = (style: DocStyleType) => {
    setBlockTag(style);
    if (readOnly) return;
    restoreSelection();
    if (style === 'TITLE' || style === 'SUBTITLE') {
      const sel = window.getSelection();
      const selectedText = sel?.toString().trim();
      if (selectedText) {
        const html =
          style === 'TITLE'
            ? `<p data-doc-style="title" style="font-size:24pt;font-weight:700;margin-bottom:4px;color:#0F172A;">${escapeHtml(
                selectedText,
              )}</p>`
            : `<p data-doc-style="subtitle" style="font-size:13pt;color:#475569;margin-bottom:12px;">${escapeHtml(
                selectedText,
              )}</p>`;
        document.execCommand('insertHTML', false, html);
      } else {
        document.execCommand('formatBlock', false, 'P');
        const currentSel = window.getSelection();
        const anchor = currentSel?.anchorNode;
        const blockEl =
          anchor instanceof Element ? anchor.closest('p') : anchor?.parentElement?.closest('p');
        if (blockEl) {
          if (style === 'TITLE') {
            blockEl.setAttribute('data-doc-style', 'title');
            blockEl.setAttribute(
              'style',
              'font-size:24pt;font-weight:700;margin-bottom:4px;color:#0F172A;',
            );
          } else {
            blockEl.setAttribute('data-doc-style', 'subtitle');
            blockEl.setAttribute('style', 'font-size:13pt;color:#475569;margin-bottom:12px;');
          }
        }
      }
      commitEditorHtml(true);
      return;
    }
    document.execCommand('formatBlock', false, style);
    commitEditorHtml(true);
  };

  const handleFontChange = (fontVal: string) => {
    const safeFont = resolveSafeFontFamily(fontVal);
    setDefaultFont(safeFont);
    if (readOnly) return;
    restoreSelection();
    document.execCommand('fontName', false, safeFont);
    if (editorRef.current) {
      const current = editorRef.current.innerHTML;
      commitEditorHtml(true);
      scheduleSave(current, { defaultFont: safeFont });
    }
  };

  const handleFontSizeChange = (ptLabel: string) => {
    setFontSizePt(ptLabel);
    if (readOnly) return;
    const match = FONT_SIZE_OPTIONS.find((opt) => opt.pt === ptLabel);
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const spanHtml = `<span style="font-size:${ptLabel};">${escapeHtml(sel.toString())}</span>`;
      document.execCommand('insertHTML', false, spanHtml);
    } else if (match) {
      document.execCommand('fontSize', false, match.cmd);
    }
    commitEditorHtml(true);
  };

  const handleInsertChecklist = () => {
    if (readOnly) return;
    restoreSelection();
    const selText = window.getSelection()?.toString().trim();
    const items = selText
      ? selText
          .split(/\n+/)
          .map((line) => `<li data-checked="false">${escapeHtml(line.trim())}</li>`)
          .join('')
      : `<li data-checked="false">Checklist item 1</li><li data-checked="false">Checklist item 2</li>`;
    document.execCommand('insertHTML', false, `<ul data-checklist="true">${items}</ul><p><br/></p>`);
    commitEditorHtml(true);
  };

  const handleInsertPageBreak = () => {
    if (readOnly) return;
    restoreSelection();
    const breakHtml = `<div data-page-break="true" contenteditable="false" style="page-break-after:always;break-after:page;border-top:2px dashed #cbd5e1;margin:20px 0;padding-top:4px;text-align:center;font-size:10px;color:#64748b;">Page Break</div><p><br/></p>`;
    document.execCommand('insertHTML', false, breakHtml);
    commitEditorHtml(true);
  };

  const handleClearFormatting = () => {
    if (readOnly) return;
    restoreSelection();
    document.execCommand('removeFormat');
    document.execCommand('formatBlock', false, 'P');
    commitEditorHtml(true);
  };

  const handleEditorClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const li = target.closest('ul[data-checklist="true"] > li');
    if (li) {
      const rect = li.getBoundingClientRect();
      // Click on the left checkbox gutter toggles completion state cleanly
      if (e.clientX - rect.left <= 28) {
        e.preventDefault();
        const isChecked = li.getAttribute('data-checked') === 'true';
        li.setAttribute('data-checked', isChecked ? 'false' : 'true');
        commitEditorHtml(true);
      }
    }
  };

  const handleApplyTemplate = (tpl: DocTemplateDef) => {
    if (readOnly || !editorRef.current) return;
    const nextHtml = sanitizeLoadedHtml(tpl.buildHtml(docTitle || title, actorName));
    setUndoStack((u) => [...u.slice(-29), editorRef.current?.innerHTML ?? htmlContent]);
    setRedoStack([]);
    editorRef.current.innerHTML = nextHtml;
    lastCommittedHtmlRef.current = nextHtml;
    setHtmlContent(nextHtml);
    setOpenPopover('none');
    void persistDocument(nextHtml);
    onNotify('Template Applied', `Loaded "${tpl.label}" starter structure.`, 'success');
  };

  const handleInsertLinkSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const cleanUrl = linkUrl.trim();
    if (!cleanUrl) return;
    const candidate = /^[a-z]+:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
    const safeUrl = sanitizeExternalHttpUrl(candidate);
    if (!safeUrl) {
      onNotify(
        'Invalid Link URL',
        'Please enter a valid http:// or https:// web address.',
        'warning',
      );
      return;
    }
    const label = linkText.trim() || safeUrl;
    restoreSelection();
    const anchorHtml = `<a href="${escapeHtml(
      safeUrl,
    )}" target="_blank" rel="noopener noreferrer" style="color:#0B57D0;text-decoration:underline;">${escapeHtml(
      label,
    )}</a>&nbsp;`;
    document.execCommand('insertHTML', false, anchorHtml);
    commitEditorHtml(true);
    setLinkText('');
    setLinkUrl('');
    setOpenPopover('none');
  };

  const handleInsertTableSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const rCount = Math.max(1, Math.min(12, tableRows));
    const cCount = Math.max(1, Math.min(8, tableCols));
    let rowsHtml = '';
    for (let r = 0; r < rCount; r += 1) {
      let cellsHtml = '';
      for (let c = 0; c < cCount; c += 1) {
        const isHeader = r === 0;
        cellsHtml += isHeader
          ? `<th style="border:1px solid #cbd5e1;background:#f8fafc;padding:6px 10px;text-align:left;font-weight:700;">Header ${
              c + 1
            }</th>`
          : `<td style="border:1px solid #cbd5e1;padding:6px 10px;">Cell</td>`;
      }
      rowsHtml += `<tr>${cellsHtml}</tr>`;
    }
    const tableHtml = `<table style="border-collapse:collapse;width:100%;margin:12px 0;font-size:11pt;"><tbody>${rowsHtml}</tbody></table><p><br/></p>`;
    restoreSelection();
    document.execCommand('insertHTML', false, tableHtml);
    commitEditorHtml(true);
    setOpenPopover('none');
  };

  const handlePrint = () => {
    const content = sanitizeLoadedHtml(editorRef.current?.innerHTML ?? htmlContent);
    const safeFont = resolveSafeFontFamily(defaultFont);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(
        `<!doctype html><html><head><title>${escapeHtml(
          docTitle || title,
        )}</title><style>body{font-family:${safeFont};color:#1F1F1F;padding:36px;line-height:${lineSpacing};}h1,h2,h3{margin:12px 0 6px;}table{border-collapse:collapse;width:100%;}th,td{border:1px solid #cbd5e1;padding:6px 10px;}ul[data-checklist="true"]{list-style:none;padding-left:4px;}ul[data-checklist="true"] li::before{content:"☐ ";font-weight:700;}ul[data-checklist="true"] li[data-checked="true"]{text-decoration:line-through;color:#64748b;}ul[data-checklist="true"] li[data-checked="true"]::before{content:"☑ ";color:#0B57D0;}</style></head><body>${content}</body></html>`,
      );
      doc.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => iframe.remove(), 1000);
      }, 150);
    }
  };

  const handleExportFile = (format: 'doc' | 'txt') => {
    const activeTitle = docTitle || title;
    const safeName = activeTitle.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 60) || 'NexOps_Document';
    if (format === 'txt') {
      const text = editorRef.current?.innerText ?? '';
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const htmlBody = sanitizeLoadedHtml(editorRef.current?.innerHTML ?? htmlContent);
    const safeFont = resolveSafeFontFamily(defaultFont);
    const docMarkup = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(
      activeTitle,
    )}</title><style>body{font-family:${safeFont};font-size:11pt;color:#1F1F1F;line-height:${lineSpacing};}</style></head><body>${htmlBody}</body></html>`;
    const blob = new Blob(['\ufeff', docMarkup], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePullFromGoogle = async () => {
    if (!googleFileId || !googleToken) return;
    setSyncingGoogle(true);
    try {
      const res = await fetchGoogleDocPlainText(googleFileId);
      const paragraphs = res.text
        ? res.text
            .split(/\n+/)
            .map((line) => `<p>${escapeHtml(line)}</p>`)
            .join('')
        : `<p></p>`;
      const nextHtml = `<p data-doc-style="title" style="font-size:24pt;font-weight:700;margin-bottom:6px;color:#0F172A;">${escapeHtml(
        res.title,
      )}</p>${paragraphs}`;
      setDocTitle(res.title);
      setHtmlContent(nextHtml);
      lastCommittedHtmlRef.current = nextHtml;
      if (editorRef.current) editorRef.current.innerHTML = nextHtml;
      await persistDocument(nextHtml, { docTitle: res.title });
      onNotify('Pulled from Google Docs', `Loaded latest text from "${res.title}".`, 'success');
    } catch (err) {
      onNotify(
        'Google Doc Pull Failed',
        err instanceof Error ? err.message : 'Unable to pull Google Doc content.',
        'error',
      );
    } finally {
      setSyncingGoogle(false);
    }
  };

  const handlePushToGoogle = async () => {
    if (!googleFileId || !googleToken || readOnly) return;
    setSyncingGoogle(true);
    try {
      const plain = editorRef.current?.innerText?.trim() || '';
      await syncTextToGoogleDoc(googleFileId, plain);
      onNotify(
        'Synced to Google Docs',
        `Document text pushed cleanly to Google Docs (${googleFileId.slice(0, 10)}…).`,
        'success',
      );
    } catch (err) {
      onNotify(
        'Google Doc Push Failed',
        err instanceof Error ? err.message : 'Unable to sync text to Google Doc.',
        'error',
      );
    } finally {
      setSyncingGoogle(false);
    }
  };

  const stats = useMemo(() => {
    const plain = htmlContent
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = plain ? plain.split(' ').length : 0;
    const estPages = Math.max(1, Math.ceil(words / 420));
    return { words, chars: plain.length, estPages };
  }, [htmlContent]);

  const scaledPageWidth = Math.round(816 * (zoomPercent / 100));
  const scaledBasePt = Number((11 * (zoomPercent / 100)).toFixed(2));

  return (
    <div className="flex min-w-0 max-w-full flex-col bg-[#F8F9FA] dark:bg-slate-950">
      {/* Row 1: Document Title Header, Access Badge, Templates & Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8F0FE] text-[#0B57D0] dark:bg-blue-950/60 dark:text-blue-400">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            {readOnly ? (
              <p className="truncate text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {docTitle}
              </p>
            ) : (
              <input
                type="text"
                aria-label="Document title"
                value={docTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setDocTitle(val);
                  if (editorRef.current) {
                    scheduleSave(editorRef.current.innerHTML, { docTitle: val });
                  }
                }}
                className="h-7 w-full max-w-sm rounded-md border border-transparent bg-transparent px-1.5 text-sm font-bold text-[#0F172A] caret-slate-900 placeholder:text-slate-500 hover:border-slate-200 focus:border-[#0B57D0] focus:bg-white focus:outline-none dark:text-slate-100 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:hover:border-slate-700 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                placeholder="Untitled Document"
              />
            )}
            <div className="flex flex-wrap items-center gap-2 px-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A] dark:text-slate-200">
                <ShieldCheck className="h-3 w-3 text-[#0B57D0] dark:text-blue-400" />
                <span>{accessLabel || (readOnly ? 'Viewer (Read-Only)' : 'Team Workspace Access')}</span>
              </span>
              {department && (
                <>
                  <span>·</span>
                  <span>{department}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Starter Templates Picker */}
          {!readOnly && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenPopover((p) => (p === 'templates' ? 'none' : 'templates'))}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#0B57D0] dark:text-blue-400" />
                <span>Templates</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>
              {openPopover === 'templates' && (
                <div className="absolute top-10 right-0 z-30 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Starter Document Templates
                  </p>
                  <div className="mt-1 space-y-1">
                    {DOC_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyTemplate(tpl)}
                        className="w-full rounded-lg px-2.5 py-2 text-left hover:bg-[#E8F0FE] dark:hover:bg-slate-800"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {tpl.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tpl.subtitle}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {googleFileId && googleToken && (
            <>
              <button
                type="button"
                disabled={syncingGoogle}
                onClick={() => void handlePullFromGoogle()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 text-[11px] font-semibold text-[#1A73E8] hover:bg-blue-50 disabled:opacity-60 dark:border-blue-900/60 dark:bg-slate-800 dark:text-blue-300 dark:hover:bg-blue-950/50"
              >
                {syncingGoogle ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudDownload className="h-3.5 w-3.5" />
                )}
                <span>Pull</span>
              </button>
              {!readOnly && (
                <button
                  type="button"
                  disabled={syncingGoogle}
                  onClick={() => void handlePushToGoogle()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#1A73E8] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1557B0] disabled:opacity-60"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  <span>Sync</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={handlePrint}
            title="Print Document"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Print</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportFile('doc')}
            title="Export Word (.doc)"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.doc</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportFile('txt')}
            title="Export Plain Text (.txt)"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <span>.txt</span>
          </button>

          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                if (editorRef.current) {
                  void persistDocument(editorRef.current.innerHTML);
                  onNotify('Document Saved', `"${docTitle}" saved to NexOps workspace.`, 'success');
                }
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950"
            >
              {saveState === 'saving' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              <span>{saveState === 'saving' ? 'Saving...' : 'Save'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Google Docs Multi-Tool Formatting Toolbar */}
      <div className="relative border-b border-slate-200 bg-[#EDF2FA] px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        {readOnly ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Read-Only Document View (Viewer Role)
            </span>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950">
                <ZoomIn className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <select
                  aria-label="Zoom preset"
                  value={zoomPercent}
                  onChange={(e) => setZoomPercent(Number(e.target.value))}
                  className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none dark:text-slate-100"
                >
                  {ZOOM_PRESETS.map((z) => (
                    <option key={z} value={z}>
                      {z}%
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1">
            {/* Undo / Redo / Zoom */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleUndo}
              title="Undo"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleRedo}
              title="Redo"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <div className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 dark:border-slate-700 dark:bg-slate-950">
              <ZoomIn className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <select
                aria-label="Zoom preset"
                value={zoomPercent}
                onChange={(e) => {
                  const z = Number(e.target.value);
                  setZoomPercent(z);
                  if (editorRef.current) {
                    scheduleSave(editorRef.current.innerHTML, { zoom: z });
                  }
                }}
                className="bg-transparent text-xs font-medium text-[#1F1F1F] focus:outline-none dark:text-slate-100"
              >
                {ZOOM_PRESETS.map((z) => (
                  <option key={z} value={z}>
                    {z}%
                  </option>
                ))}
              </select>
            </div>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />

            {/* Text Styles (Normal, Title, Subtitle, H1..H3, Quote) */}
            <select
              aria-label="Text style"
              value={blockTag}
              onChange={(e) => handleStyleChange(e.target.value as DocStyleType)}
              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
            >
              <option value="P">Normal text</option>
              <option value="TITLE">Title</option>
              <option value="SUBTITLE">Subtitle</option>
              <option value="H1">Heading 1</option>
              <option value="H2">Heading 2</option>
              <option value="H3">Heading 3</option>
              <option value="BLOCKQUOTE">Quote</option>
            </select>

            {/* Font Family */}
            <select
              aria-label="Font family"
              value={defaultFont}
              onChange={(e) => handleFontChange(e.target.value)}
              className="h-8 max-w-[138px] rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f.label} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>

            {/* Font Size */}
            <select
              aria-label="Font size"
              value={fontSizePt}
              onChange={(e) => handleFontSizeChange(e.target.value)}
              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
            >
              {FONT_SIZE_OPTIONS.map((sz) => (
                <option key={sz.pt} value={sz.pt}>
                  {sz.label}
                </option>
              ))}
            </select>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />

            {/* Inline Formatting */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('bold')}
              title="Bold (Ctrl+B)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#1F1F1F] hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Bold className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('italic')}
              title="Italic (Ctrl+I)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#1F1F1F] hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Italic className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('underline')}
              title="Underline (Ctrl+U)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#1F1F1F] hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Underline className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('strikeThrough')}
              title="Strikethrough"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#1F1F1F] hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Strikethrough className="h-4 w-4" />
            </button>

            {/* Text Color & Highlight Color Popovers */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureSelection();
                }}
                onClick={() => setOpenPopover((p) => (p === 'textColor' ? 'none' : 'textColor'))}
                title="Text Color"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-white dark:hover:bg-slate-800 ${
                  openPopover === 'textColor'
                    ? 'bg-white text-[#0B57D0] dark:bg-slate-800 dark:text-indigo-400'
                    : 'text-[#1F1F1F] dark:text-slate-200'
                }`}
              >
                <Palette className="h-4 w-4" />
              </button>
              {openPopover === 'textColor' && (
                <div className="absolute top-10 left-0 z-30 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  {TEXT_COLORS.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        execCommand('foreColor', clr);
                        setOpenPopover('none');
                      }}
                      className="h-5 w-5 rounded-full border border-slate-200 dark:border-slate-700"
                      style={{ backgroundColor: clr }}
                      title={clr}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureSelection();
                }}
                onClick={() => setOpenPopover((p) => (p === 'highlight' ? 'none' : 'highlight'))}
                title="Highlight Color"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-white dark:hover:bg-slate-800 ${
                  openPopover === 'highlight'
                    ? 'bg-white text-[#0B57D0] dark:bg-slate-800 dark:text-indigo-400'
                    : 'text-[#1F1F1F] dark:text-slate-200'
                }`}
              >
                <Highlighter className="h-4 w-4" />
              </button>
              {openPopover === 'highlight' && (
                <div className="absolute top-10 left-0 z-30 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  {HIGHLIGHT_COLORS.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        execCommand('hiliteColor', clr);
                        setOpenPopover('none');
                      }}
                      className="h-5 w-5 rounded-full border border-slate-300 dark:border-slate-600"
                      style={{ backgroundColor: clr === 'transparent' ? '#ffffff' : clr }}
                      title={clr === 'transparent' ? 'Clear highlight' : clr}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />

            {/* Alignment */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('justifyLeft')}
              title="Align Left"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <AlignLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('justifyCenter')}
              title="Align Center"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <AlignCenter className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('justifyRight')}
              title="Align Right"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <AlignRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('justifyFull')}
              title="Justify"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <AlignJustify className="h-4 w-4" />
            </button>

            {/* Line & Paragraph Spacing Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenPopover((p) => (p === 'spacing' ? 'none' : 'spacing'))}
                title="Line & Paragraph Spacing"
                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium hover:bg-white dark:hover:bg-slate-800 ${
                  openPopover === 'spacing'
                    ? 'bg-white text-[#0B57D0] dark:bg-slate-800 dark:text-indigo-400'
                    : 'text-[#444746] dark:text-slate-300'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{lineSpacing}</span>
              </button>
              {openPopover === 'spacing' && (
                <div className="absolute top-10 left-0 z-30 w-52 space-y-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <p className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Line Spacing
                  </p>
                  {LINE_SPACING_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setLineSpacing(opt.value);
                        if (editorRef.current) {
                          scheduleSave(editorRef.current.innerHTML, { lineSpacing: opt.value });
                        }
                        setOpenPopover('none');
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        lineSpacing === opt.value
                          ? 'bg-[#E8F0FE] text-[#0B57D0] dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {lineSpacing === opt.value && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                  <div className="border-t border-slate-100 pt-1.5 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setParagraphSpacing((prev) => !prev);
                        setOpenPopover('none');
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <span>Paragraph Gap</span>
                      <span className="text-[11px] font-bold text-[#0B57D0] dark:text-indigo-400">
                        {paragraphSpacing ? 'On' : 'Compact'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />

            {/* Lists, Checklist & Indent */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('insertUnorderedList')}
              title="Bulleted List"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('insertOrderedList')}
              title="Numbered List"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ListOrdered className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleInsertChecklist}
              title="Insert Interactive Checklist"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <CheckSquare className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('outdent')}
              title="Decrease Indent"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <IndentDecrease className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('indent')}
              title="Increase Indent"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <IndentIncrease className="h-4 w-4" />
            </button>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />

            {/* Insert Link, Table, Divider, Page Break, Clear Formatting */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureSelection();
                }}
                onClick={() => setOpenPopover((p) => (p === 'link' ? 'none' : 'link'))}
                title="Insert Link"
                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold hover:bg-white dark:hover:bg-slate-800 ${
                  openPopover === 'link'
                    ? 'bg-white text-[#0B57D0] dark:bg-slate-800 dark:text-indigo-400'
                    : 'text-[#444746] dark:text-slate-300'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Link</span>
              </button>
              {openPopover === 'link' && (
                <form
                  onSubmit={handleInsertLinkSubmit}
                  className="absolute top-10 left-0 z-30 w-72 space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                >
                  <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                    Insert Clickable Link
                  </p>
                  <input
                    type="text"
                    value={linkText}
                    onChange={(e) => setLinkText(e.target.value)}
                    placeholder="Display text (optional)"
                    className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400"
                  />
                  <input
                    type="text"
                    required
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://company.com/report"
                    className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOpenPopover('none')}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0B57D0] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0842A0]"
                    >
                      Insert
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  captureSelection();
                }}
                onClick={() => setOpenPopover((p) => (p === 'table' ? 'none' : 'table'))}
                title="Insert Table"
                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold hover:bg-white dark:hover:bg-slate-800 ${
                  openPopover === 'table'
                    ? 'bg-white text-[#0B57D0] dark:bg-slate-800 dark:text-indigo-400'
                    : 'text-[#444746] dark:text-slate-300'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
              {openPopover === 'table' && (
                <form
                  onSubmit={handleInsertTableSubmit}
                  className="absolute top-10 right-0 sm:left-0 sm:right-auto z-30 w-56 space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                >
                  <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                    Insert Table Grid
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Rows
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={tableRows}
                        onChange={(e) => setTableRows(Number(e.target.value) || 1)}
                        className="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 caret-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Columns
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={tableCols}
                        onChange={(e) => setTableCols(Number(e.target.value) || 1)}
                        className="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 caret-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOpenPopover('none')}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0B57D0] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0842A0]"
                    >
                      Insert
                    </button>
                  </div>
                </form>
              )}
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand('insertHorizontalRule')}
              title="Insert Horizontal Divider"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleInsertPageBreak}
              title="Insert Page Break"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ScissorsLineDashed className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClearFormatting}
              title="Clear Formatting"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#444746] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RemoveFormatting className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Document Page Canvas */}
      <div className="flex-1 overflow-auto bg-[#F1F3F4] p-3 sm:p-8 dark:bg-slate-950">
        <div
          style={{ maxWidth: `${scaledPageWidth}px` }}
          className="mx-auto min-h-[620px] w-full rounded-lg border border-slate-200 bg-white px-6 py-8 shadow-sm sm:px-14 sm:py-12 dark:border-slate-700"
        >
          <div
            ref={editorRef}
            contentEditable={!readOnly}
            suppressContentEditableWarning
            onInput={handleEditorInput}
            onClick={handleEditorClick}
            onMouseUp={captureSelection}
            onKeyUp={captureSelection}
            style={{
              fontFamily: defaultFont,
              lineHeight: lineSpacing,
              fontSize: `${scaledBasePt}pt`,
            }}
            className={`min-h-[520px] text-[#1F1F1F] focus:outline-none [&_a]:text-[#0B57D0] [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-4 [&_blockquote]:text-slate-600 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-bold [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 [&_ul[data-checklist='true']]:list-none [&_ul[data-checklist='true']]:pl-1 [&_ul[data-checklist='true']>li]:relative [&_ul[data-checklist='true']>li]:cursor-pointer [&_ul[data-checklist='true']>li]:pl-6 [&_ul[data-checklist='true']>li::before]:absolute [&_ul[data-checklist='true']>li::before]:left-0 [&_ul[data-checklist='true']>li::before]:content-['☐'] [&_ul[data-checklist='true']>li[data-checked='true']]:text-slate-400 [&_ul[data-checklist='true']>li[data-checked='true']]:line-through [&_ul[data-checklist='true']>li[data-checked='true']::before]:text-[#0B57D0] [&_ul[data-checklist='true']>li[data-checked='true']::before]:content-['☑'] ${
              paragraphSpacing ? '[&_p]:mb-2.5 [&_li]:mb-1' : '[&_p]:mb-1 [&_li]:mb-0.5'
            }`}
          />
        </div>
      </div>

      {/* Document Status Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {stats.words} words · {stats.chars} characters · ~{stats.estPages} page
            {stats.estPages === 1 ? '' : 's'}
          </span>
          <span>Zoom {zoomPercent}% · Line spacing {lineSpacing}</span>
          {lastSavedAt && (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <Check className="h-3 w-3" />
              Saved{' '}
              {new Date(lastSavedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>
        <span>NexOps Document Studio · Calibri Corporate Standard</span>
      </div>
    </div>
  );
}
