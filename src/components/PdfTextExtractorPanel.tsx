import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Download,
  FileText,
  FlaskConical,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Printer,
  RotateCcw,
  ScanText,
  Search,
  StopCircle,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import {
  ChangeEvent,
  DragEvent,
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { createWorker, type Worker as TesseractWorker } from 'tesseract.js';
import {
  parseExtractedPagesToTable,
  type FixedCvFormData,
  type ParsedPdfTable,
  type PdfAcroFormField,
  type PdfWorkspaceMode,
} from '../utils/pdfStructureParser';
import { copyTextToClipboard, formatStorageSize } from '../utils/storage';
import {
  createEmptyFormValues,
  FORM_REGISTRY,
  getFormDefinitionById,
  mapExtractedPagesToFormSchema,
  readPdfWorkspaceSessionPrefs,
  valuesToFixedCvFormData,
  writePdfWorkspaceSessionPrefs,
} from './pdfFormsRegistry';
import { PdfFormsSidebar } from './PdfFormsSidebar';
import { PdfTableOutputView, StandardPdfFormView } from './PdfStructuredOutputViews';

// Configure local bundled pdf.js worker (no external CDN dependency)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const TEXT_ONLY_BATCH_SIZE = 10;
const OCR_BATCH_SIZE = 4;
const PAGES_PER_VIEW = 25;
const MAX_HIGHLIGHTS_PER_PAGE = 250;
const OCR_TEXT_THRESHOLD = 20; // Min non-whitespace chars to trust embedded text layer
const MAX_OCR_CANVAS_DIM = 2400;
const DEFAULT_OCR_SCALE = 2.25; // Crisp 2x–2.5x render scale for OCR accuracy

const OCR_WORKER_TIMEOUT_MS = 90_000;
const FALLBACK_LANG_PATH = 'https://tessdata.projectnaptha.com/4.0.0';

export type PdfExtractionMode = 'auto' | 'force_ocr' | 'text_only';
export type PdfPageRangePreset = 'all' | '1-10' | '1-25' | '1-50' | 'custom';
export type PageExtractionStatus =
  | 'text_layer'
  | 'ocr'
  | 'render_failed'
  | 'ocr_blank'
  | 'ocr_failed'
  | 'skipped_scan';

export type PdfWindowState = 'maximized' | 'restored' | 'minimized';

export interface PdfExtractorInitialSource {
  fileName: string;
  url: string;
}

interface PdfTextExtractorPanelProps {
  variant?: 'page' | 'modal';
  initialSource?: PdfExtractorInitialSource | null;
  onClose?: () => void;
  userKey?: string;
  onSaveCvToEmployee?: (data: FixedCvFormData) => { employeeId: string; name: string } | null;
  onNavigateToOurEmployee?: () => void;
  windowState?: PdfWindowState;
  onWindowStateChange?: (next: PdfWindowState) => void;
}

interface ExtractedPageRecord {
  pageNumber: number;
  text: string;
  wordCount: number;
  charCount: number;
  pageStatus: PageExtractionStatus;
  ocrConfidence?: number;
  diagnostic?: string;
  canvasSize?: string;
  sourceNote?: string;
  thumbnailUrl?: string;
  renderMethod?: string;
}

type ExtractorStatus =
  | 'idle'
  | 'inspecting'
  | 'ready'
  | 'extracting'
  | 'done'
  | 'cancelled'
  | 'password_required'
  | 'error';

const OCR_LANGUAGE_OPTIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'eng', label: 'English (eng)' },
  { code: 'urd', label: 'Urdu (urd)' },
  { code: 'ara', label: 'Arabic (ara)' },
  { code: 'fra', label: 'French (fra)' },
  { code: 'deu', label: 'German (deu)' },
  { code: 'spa', label: 'Spanish (spa)' },
];

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function countNonWhitespace(text: string): number {
  return text.replace(/\s+/g, '').length;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return `${minutes}m ${seconds}s`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return `${hours}h ${remMinutes}m`;
}

function buildSafeBaseName(fileName: string): string {
  const stripped = fileName.replace(/\.pdf$/i, '').trim() || 'document';
  return stripped.replace(/[^\w\-(). ]+/g, '_').replace(/\s+/g, '_');
}

function getPageStatusLabel(status: PageExtractionStatus): string {
  switch (status) {
    case 'text_layer':
      return 'Text Layer';
    case 'ocr':
      return 'OCR';
    case 'render_failed':
      return 'Render Failed / Blank Canvas';
    case 'ocr_blank':
      return 'Blank After OCR';
    case 'ocr_failed':
      return 'OCR Failed';
    case 'skipped_scan':
      return 'OCR Skipped';
  }
}

function formatPageHeader(page: ExtractedPageRecord): string {
  if (page.pageStatus === 'ocr') return `--- Page ${page.pageNumber} [OCR] ---`;
  if (page.pageStatus === 'render_failed') {
    return `--- Page ${page.pageNumber} [Render Failed / Blank Canvas] ---`;
  }
  if (page.pageStatus === 'ocr_failed') return `--- Page ${page.pageNumber} [OCR Failed] ---`;
  if (page.pageStatus === 'ocr_blank') return `--- Page ${page.pageNumber} [Blank After OCR] ---`;
  if (page.pageStatus === 'skipped_scan') return `--- Page ${page.pageNumber} [OCR Skipped] ---`;
  return `--- Page ${page.pageNumber} [Text Layer] ---`;
}

function formatPageBody(page: ExtractedPageRecord): string {
  if (page.text.trim().length > 0) return page.text;
  if (page.pageStatus === 'render_failed') {
    return `[Render Failed / Blank Canvas: ${page.diagnostic || 'PDF.js rendered an empty white canvas (0.00% ink) after fallback attempts.'}]`;
  }
  if (page.pageStatus === 'ocr_failed') {
    return `[OCR Failed: ${page.diagnostic || 'Unknown OCR worker or rendering error.'}]`;
  }
  if (page.pageStatus === 'ocr_blank') {
    return `[Blank page after OCR${page.diagnostic ? ` — ${page.diagnostic}` : ' — no readable characters found'}]`;
  }
  if (page.pageStatus === 'skipped_scan') {
    return '[Scanned / image-based page — embedded text is empty. Switch to Auto (Text + OCR) or Force OCR to extract text.]';
  }
  return '[No readable text found]';
}

function formatPageBlockText(page: ExtractedPageRecord): string {
  return `${formatPageHeader(page)}\n${formatPageBody(page)}`;
}

function parsePageRangeInput(
  raw: string,
  totalPages: number,
): { pages: number[]; error: string | null } {
  if (totalPages <= 0) {
    return { pages: [], error: 'Document has no readable pages.' };
  }
  const cleaned = raw.trim();
  if (!cleaned) {
    return { pages: [], error: 'Enter a page range such as 1-25 or 1, 3, 5-10.' };
  }

  const pageSet = new Set<number>();
  const parts = cleaned.split(',');

  for (const part of parts) {
    const token = part.trim();
    if (!token) continue;

    if (token.includes('-')) {
      const bounds = token.split('-').map((b) => b.trim());
      if (bounds.length !== 2 || !/^\d+$/.test(bounds[0]) || !/^\d+$/.test(bounds[1])) {
        return { pages: [], error: `Invalid range "${token}". Use format like 1-25.` };
      }
      const start = parseInt(bounds[0], 10);
      const end = parseInt(bounds[1], 10);
      if (start < 1 || end < 1) {
        return { pages: [], error: 'Page numbers must start at 1.' };
      }
      if (start > end) {
        return { pages: [], error: `Invalid range "${token}": start page is after end page.` };
      }
      if (start > totalPages) {
        return {
          pages: [],
          error: `Page ${start} exceeds this document's total (${totalPages} pages).`,
        };
      }
      const clampedEnd = Math.min(end, totalPages);
      for (let p = start; p <= clampedEnd; p += 1) {
        pageSet.add(p);
      }
    } else if (/^\d+$/.test(token)) {
      const num = parseInt(token, 10);
      if (num < 1 || num > totalPages) {
        return {
          pages: [],
          error: `Page ${num} is out of range (1–${totalPages}).`,
        };
      }
      pageSet.add(num);
    } else {
      return { pages: [], error: `Invalid token "${token}". Use numbers or ranges like 1-25.` };
    }
  }

  const sorted = Array.from(pageSet).sort((a, b) => a - b);
  if (sorted.length === 0) {
    return { pages: [], error: 'No valid pages selected.' };
  }
  return { pages: sorted, error: null };
}

function buildSelectedPages(
  preset: PdfPageRangePreset,
  customRange: string,
  totalPages: number,
): { pages: number[]; error: string | null } {
  if (totalPages <= 0) return { pages: [], error: null };
  switch (preset) {
    case 'all':
      return { pages: Array.from({ length: totalPages }, (_, i) => i + 1), error: null };
    case '1-10': {
      const end = Math.min(10, totalPages);
      return { pages: Array.from({ length: end }, (_, i) => i + 1), error: null };
    }
    case '1-25': {
      const end = Math.min(25, totalPages);
      return { pages: Array.from({ length: end }, (_, i) => i + 1), error: null };
    }
    case '1-50': {
      const end = Math.min(50, totalPages);
      return { pages: Array.from({ length: end }, (_, i) => i + 1), error: null };
    }
    case 'custom':
      return parsePageRangeInput(customRange, totalPages);
  }
}

function countOccurrences(text: string, lowerQuery: string): number {
  if (!lowerQuery) return 0;
  const lowerText = text.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos <= lowerText.length - lowerQuery.length) {
    const idx = lowerText.indexOf(lowerQuery, pos);
    if (idx === -1) break;
    count += 1;
    pos = idx + lowerQuery.length;
  }
  return count;
}

function renderHighlightedText(text: string, query: string): ReactNode {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return text;

  const lowerText = text.toLowerCase();
  const lowerQuery = trimmedQuery.toLowerCase();
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let matchIndex = 0;

  while (cursor < text.length && matchIndex < MAX_HIGHLIGHTS_PER_PAGE) {
    const idx = lowerText.indexOf(lowerQuery, cursor);
    if (idx === -1) break;
    if (idx > cursor) {
      nodes.push(text.slice(cursor, idx));
    }
    nodes.push(
      <mark
        key={`hl-${matchIndex}-${idx}`}
        className="rounded-xs bg-amber-200 px-0.5 text-slate-950 dark:bg-amber-400/90 dark:text-slate-950"
      >
        {text.slice(idx, idx + trimmedQuery.length)}
      </mark>,
    );
    cursor = idx + trimmedQuery.length;
    matchIndex += 1;
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return nodes;
}

function extractReadablePageText(items: unknown[]): string {
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;
  let lastHeight = 12;

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object' || !('str' in rawItem)) {
      continue;
    }
    const item = rawItem as {
      str?: unknown;
      hasEOL?: unknown;
      height?: unknown;
      transform?: unknown;
    };
    const str = typeof item.str === 'string' ? item.str : '';
    const hasEOL = Boolean(item.hasEOL);
    const height =
      typeof item.height === 'number' && Number.isFinite(item.height) && item.height > 0
        ? item.height
        : lastHeight;
    const y =
      Array.isArray(item.transform) && typeof item.transform[5] === 'number'
        ? item.transform[5]
        : null;

    if (lastY !== null && y !== null) {
      const yGap = Math.abs(y - lastY);
      const lineThreshold = Math.max(4, Math.min(lastHeight, height) * 0.65);
      if (yGap > lineThreshold) {
        if (currentLine.trim().length > 0) {
          lines.push(currentLine.trimEnd());
          currentLine = '';
        }
        if (
          yGap > Math.max(lastHeight, height) * 1.9 &&
          lines.length > 0 &&
          lines[lines.length - 1] !== ''
        ) {
          lines.push('');
        }
      }
    }

    if (str.length > 0) {
      if (
        currentLine.length > 0 &&
        !/\s$/.test(currentLine) &&
        !/^\s/.test(str) &&
        !/^[.,;:!?%)\]}]/.test(str) &&
        !/[([{\-–—/]$/.test(currentLine)
      ) {
        currentLine += ' ';
      }
      currentLine += str;
    }

    if (hasEOL) {
      lines.push(currentLine.trimEnd());
      currentLine = '';
      lastY = null;
    } else if (y !== null) {
      lastY = y;
      lastHeight = height;
    }
  }

  if (currentLine.trim().length > 0) {
    lines.push(currentLine.trimEnd());
  }

  const normalized: string[] = [];
  for (const line of lines) {
    const cleaned = line.replace(/[ \t]{2,}/g, ' ').trimEnd();
    if (cleaned === '' && (normalized.length === 0 || normalized[normalized.length - 1] === '')) {
      continue;
    }
    normalized.push(cleaned);
  }

  while (normalized.length > 0 && normalized[normalized.length - 1] === '') {
    normalized.pop();
  }

  return normalized.join('\n').trim();
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: number | undefined;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = window.setTimeout(() => {
        reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
      }, ms);
    }),
  ]).finally(() => {
    if (timer !== undefined) window.clearTimeout(timer);
  });
}

function formatErrorText(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  if (typeof err === 'string' && err.trim()) return err.trim();
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return fallback;
}

interface RenderedOcrImage {
  dataUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  scale: number;
  nonWhitePct: number;
  isVisuallyBlank: boolean;
  renderMethod: string;
  xObjectCount: number;
  attemptsSummary: string;
}

/**
 * Builds PDF.js v6 DocumentInitParameters with all local decoder assets
 * (/pdfjs/wasm/, /pdfjs/cmaps/, /pdfjs/iccs/, /pdfjs/standard_fonts/)
 * so JBIG2, JPEG2000, ICC, and embedded fonts render reliably on scanned PDFs.
 */
function buildPdfDocumentInit(
  data: Uint8Array,
  password?: string,
): Parameters<typeof pdfjsLib.getDocument>[0] {
  const origin = window.location.origin;
  return {
    data,
    password: password || undefined,
    cMapUrl: `${origin}/pdfjs/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${origin}/pdfjs/standard_fonts/`,
    wasmUrl: `${origin}/pdfjs/wasm/`,
    iccUrl: `${origin}/pdfjs/iccs/`,
    useWasm: true,
    useSystemFonts: true,
    enableHWA: false,
    ownerDocument: document,
    disableFontFace: false,
  };
}

function measureCanvasInk(canvas: HTMLCanvasElement): {
  nonWhitePct: number;
  imageData: ImageData;
} {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas render blocked: 2D canvas context could not be created.');
  }
  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  } catch (secErr) {
    throw new Error(
      `Canvas render blocked (pixel read denied): ${formatErrorText(secErr, 'SecurityError')}`,
    );
  }
  const pixels = imageData.data;
  const totalPixels = canvas.width * canvas.height;
  let nonWhiteCount = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3];
    if (a < 16) continue; // transparent counts as white backdrop
    const gray = (pixels[i] * 77 + pixels[i + 1] * 150 + pixels[i + 2] * 29) >> 8;
    if (gray < 245) nonWhiteCount += 1;
  }
  return {
    nonWhitePct: totalPixels > 0 ? (nonWhiteCount / totalPixels) * 100 : 0,
    imageData,
  };
}

function buildThumbnailDataUrl(sourceCanvas: HTMLCanvasElement): string {
  const maxThumbWidth = 148;
  const ratio = Math.min(1, maxThumbWidth / Math.max(sourceCanvas.width, 1));
  const thumbW = Math.max(1, Math.round(sourceCanvas.width * ratio));
  const thumbH = Math.max(1, Math.round(sourceCanvas.height * ratio));
  const thumb = document.createElement('canvas');
  thumb.width = thumbW;
  thumb.height = thumbH;
  try {
    const tCtx = thumb.getContext('2d');
    if (!tCtx) return '';
    tCtx.fillStyle = '#FFFFFF';
    tCtx.fillRect(0, 0, thumbW, thumbH);
    tCtx.drawImage(sourceCanvas, 0, 0, thumbW, thumbH);
    return thumb.toDataURL('image/jpeg', 0.68);
  } catch {
    return '';
  } finally {
    thumb.width = 0;
    thumb.height = 0;
  }
}

function resolvePdfObjWithTimeout(
  objs: pdfjsLib.PDFPageProxy['objs'],
  key: string,
): Promise<unknown> {
  return new Promise((resolve) => {
    try {
      if (objs.has(key)) {
        resolve(objs.get(key));
        return;
      }
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 2000);
      objs.get(key, (val: unknown) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(val);
        }
      });
    } catch {
      resolve(null);
    }
  });
}

function drawPdfImageObjToCanvas(obj: unknown): HTMLCanvasElement | null {
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as {
    bitmap?: ImageBitmap;
    width?: number;
    height?: number;
    data?: Uint8Array | Uint8ClampedArray;
    kind?: number;
  };

  const directBitmap =
    typeof ImageBitmap !== 'undefined' && obj instanceof ImageBitmap
      ? obj
      : typeof ImageBitmap !== 'undefined' && rec.bitmap instanceof ImageBitmap
        ? rec.bitmap
        : null;
  if (directBitmap) {
    const c = document.createElement('canvas');
    c.width = directBitmap.width;
    c.height = directBitmap.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(directBitmap, 0, 0);
    return c;
  }

  if (
    (typeof HTMLImageElement !== 'undefined' && obj instanceof HTMLImageElement) ||
    (typeof HTMLCanvasElement !== 'undefined' && obj instanceof HTMLCanvasElement) ||
    (typeof OffscreenCanvas !== 'undefined' && obj instanceof OffscreenCanvas)
  ) {
    const w = 'naturalWidth' in obj ? obj.naturalWidth || obj.width : obj.width;
    const h = 'naturalHeight' in obj ? obj.naturalHeight || obj.height : obj.height;
    if (w <= 0 || h <= 0) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(obj as CanvasImageSource, 0, 0);
    return c;
  }

  if (rec.data && typeof rec.width === 'number' && typeof rec.height === 'number') {
    const w = rec.width;
    const h = rec.height;
    if (w <= 0 || h <= 0) return null;
    const expectedPixels = w * h;
    const src = rec.data;
    const rgba = new Uint8ClampedArray(expectedPixels * 4);

    if (rec.kind === 3 || src.length === expectedPixels * 4) {
      rgba.set(src.subarray(0, rgba.length));
    } else if (rec.kind === 2 || src.length === expectedPixels * 3) {
      for (let p = 0, s = 0, d = 0; p < expectedPixels; p += 1, s += 3, d += 4) {
        rgba[d] = src[s];
        rgba[d + 1] = src[s + 1];
        rgba[d + 2] = src[s + 2];
        rgba[d + 3] = 255;
      }
    } else if (rec.kind === 1 || src.length * 8 >= expectedPixels) {
      const rowBytes = Math.ceil(w / 8);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const byte = src[y * rowBytes + (x >> 3)];
          const bit = (byte >> (7 - (x & 7))) & 1;
          const v = bit ? 255 : 0;
          const d = (y * w + x) * 4;
          rgba[d] = v;
          rgba[d + 1] = v;
          rgba[d + 2] = v;
          rgba[d + 3] = 255;
        }
      }
    } else {
      return null;
    }

    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
    return c;
  }

  return null;
}

/**
 * Fallback XObject extractor: reads embedded scanned images directly from
 * PDF operatorList + page.objs when normal page.render produces 0% ink.
 */
async function tryExtractLargestXObjectCanvas(page: pdfjsLib.PDFPageProxy): Promise<{
  canvas: HTMLCanvasElement | null;
  xObjectCount: number;
  note: string;
}> {
  let opList: { fnArray: number[]; argsArray: unknown[][] };
  try {
    opList = await page.getOperatorList();
  } catch (err) {
    return {
      canvas: null,
      xObjectCount: 0,
      note: `getOperatorList failed: ${formatErrorText(err, 'error')}`,
    };
  }

  const imageOps = new Set<number>([
    pdfjsLib.OPS.paintImageXObject,
    pdfjsLib.OPS.paintInlineImageXObject,
    pdfjsLib.OPS.paintImageXObjectRepeat,
  ]);

  let count = 0;
  let bestCanvas: HTMLCanvasElement | null = null;
  let bestArea = 0;

  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const fn = opList.fnArray[i];
    if (!imageOps.has(fn)) continue;
    count += 1;

    const firstArg = opList.argsArray[i]?.[0];
    let imgObj: unknown = null;
    if (fn === pdfjsLib.OPS.paintInlineImageXObject) {
      imgObj = firstArg;
    } else if (typeof firstArg === 'string') {
      const targetObjs = firstArg.startsWith('g_') ? page.commonObjs : page.objs;
      imgObj = await resolvePdfObjWithTimeout(targetObjs, firstArg);
    }

    const candidate = drawPdfImageObjToCanvas(imgObj);
    if (!candidate) continue;
    const area = candidate.width * candidate.height;
    if (area > bestArea) {
      if (bestCanvas) {
        bestCanvas.width = 0;
        bestCanvas.height = 0;
      }
      bestCanvas = candidate;
      bestArea = area;
    } else {
      candidate.width = 0;
      candidate.height = 0;
    }
  }

  return {
    canvas: bestCanvas,
    xObjectCount: count,
    note:
      count === 0
        ? '0 image XObjects found on page'
        : bestCanvas
          ? `Extracted largest XObject (${bestCanvas.width}×${bestCanvas.height}px from ${count} image(s))`
          : `Found ${count} image XObject(s), none decoded to pixels`,
  };
}

function finalizeOcrCanvas(
  sourceCanvas: HTMLCanvasElement,
  scale: number,
  renderMethod: string,
  xObjectCount: number,
  attemptsSummary: string,
): RenderedOcrImage {
  const { nonWhitePct, imageData } = measureCanvasInk(sourceCanvas);
  const thumbnailUrl = buildThumbnailDataUrl(sourceCanvas);

  const normalizedCanvas = document.createElement('canvas');
  normalizedCanvas.width = sourceCanvas.width;
  normalizedCanvas.height = sourceCanvas.height;

  try {
    const nCtx = normalizedCanvas.getContext('2d', { willReadFrequently: true });
    if (!nCtx) {
      throw new Error('Canvas render blocked: 2D context unavailable for normalization.');
    }

    const pixels = imageData.data;
    const totalPixels = sourceCanvas.width * sourceCanvas.height;
    const histogram = new Uint32Array(256);

    for (let i = 0; i < pixels.length; i += 4) {
      const a = pixels[i + 3];
      const gray =
        a < 16 ? 255 : (pixels[i] * 77 + pixels[i + 1] * 150 + pixels[i + 2] * 29) >> 8;
      histogram[gray] += 1;
      pixels[i] = gray;
      pixels[i + 1] = gray;
      pixels[i + 2] = gray;
      pixels[i + 3] = 255;
    }

    let lowCut = 0;
    let highCut = 255;
    let accum = 0;
    const lowTarget = totalPixels * 0.01;
    const highTarget = totalPixels * 0.96;

    for (let v = 0; v < 256; v += 1) {
      accum += histogram[v];
      if (accum >= lowTarget) {
        lowCut = v;
        break;
      }
    }
    accum = 0;
    for (let v = 0; v < 256; v += 1) {
      accum += histogram[v];
      if (accum >= highTarget) {
        highCut = v;
        break;
      }
    }

    const spread = highCut - lowCut;
    if (spread >= 20 && (lowCut > 12 || highCut < 242)) {
      const invSpread = 255 / spread;
      for (let i = 0; i < pixels.length; i += 4) {
        const g = pixels[i];
        const stretched =
          g <= lowCut ? 0 : g >= highCut ? 255 : Math.round((g - lowCut) * invSpread);
        const boosted = stretched > 218 ? 255 : stretched < 60 ? 0 : stretched;
        pixels[i] = boosted;
        pixels[i + 1] = boosted;
        pixels[i + 2] = boosted;
      }
    }

    nCtx.putImageData(imageData, 0, 0);

    let dataUrl: string;
    try {
      dataUrl = normalizedCanvas.toDataURL('image/png');
    } catch (exportErr) {
      throw new Error(
        `Canvas render blocked (image export failed): ${formatErrorText(exportErr, 'SecurityError')}`,
      );
    }

    return {
      dataUrl,
      thumbnailUrl,
      width: sourceCanvas.width,
      height: sourceCanvas.height,
      scale,
      nonWhitePct,
      isVisuallyBlank: nonWhitePct < 0.04,
      renderMethod,
      xObjectCount,
      attemptsSummary,
    };
  } finally {
    normalizedCanvas.width = 0;
    normalizedCanvas.height = 0;
  }
}

/**
 * 3-tier PDF page renderer preventing blank 0.00% ink canvases:
 *  Tier 1: Fresh non-pooled canvas at 2.0× with canvasContext + intent:'display' + white backdrop
 *  Tier 2: Fresh retry canvas at 1.5× with intent:'any' + explicit canvas param
 *  Tier 3: Direct XObject / inline image extraction from page operatorList
 */
async function renderAndNormalizePageForOcr(
  page: pdfjsLib.PDFPageProxy,
): Promise<RenderedOcrImage> {
  const baseViewport = page.getViewport({ scale: 1.0 });
  const maxDim = Math.max(baseViewport.width, baseViewport.height, 1);
  const attempts: string[] = [];

  const renderWithScale = async (
    targetScale: number,
    intent: 'display' | 'any',
    passCanvasDirectly: boolean,
  ): Promise<{ canvas: HTMLCanvasElement; scale: number; nonWhitePct: number }> => {
    const scale = Math.max(1.0, Math.min(targetScale, MAX_OCR_CANVAS_DIM / maxDim));
    const viewport = page.getViewport({ scale });
    const freshCanvas = document.createElement('canvas');
    freshCanvas.width = Math.max(1, Math.floor(viewport.width));
    freshCanvas.height = Math.max(1, Math.floor(viewport.height));

    const ctx = freshCanvas.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!ctx) {
      freshCanvas.width = 0;
      freshCanvas.height = 0;
      throw new Error('Could not obtain 2D canvas context.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, freshCanvas.width, freshCanvas.height);

    const renderParams = passCanvasDirectly
      ? {
          canvas: freshCanvas,
          viewport,
          intent,
          background: 'rgb(255,255,255)',
        }
      : {
          canvas: null,
          canvasContext: ctx,
          viewport,
          intent,
          background: 'rgb(255,255,255)',
        };

    await page.render(renderParams).promise;
    const { nonWhitePct } = measureCanvasInk(freshCanvas);
    return { canvas: freshCanvas, scale, nonWhitePct };
  };

  let bestCanvas: HTMLCanvasElement | null = null;
  let bestScale = DEFAULT_OCR_SCALE;
  let bestInk = -1;
  let bestMethod = '';

  // Tier 1: 2.0× scale via explicit canvasContext + intent:'display'
  try {
    const t1 = await renderWithScale(DEFAULT_OCR_SCALE, 'display', false);
    attempts.push(`2.0× display/ctx → ${t1.nonWhitePct.toFixed(2)}% ink`);
    bestCanvas = t1.canvas;
    bestScale = t1.scale;
    bestInk = t1.nonWhitePct;
    bestMethod = `${t1.scale.toFixed(1)}× display`;
    if (bestInk >= 0.04) {
      return finalizeOcrCanvas(bestCanvas, bestScale, bestMethod, 0, attempts.join(' | '));
    }
  } catch (err1) {
    attempts.push(`2.0× display/ctx error: ${formatErrorText(err1, 'render failed')}`);
  }

  // Tier 2: Retry at 1.5× scale via intent:'any' + explicit canvas
  try {
    const t2 = await renderWithScale(1.5, 'any', true);
    attempts.push(`1.5× any/canvas → ${t2.nonWhitePct.toFixed(2)}% ink`);
    if (t2.nonWhitePct > bestInk) {
      if (bestCanvas) {
        bestCanvas.width = 0;
        bestCanvas.height = 0;
      }
      bestCanvas = t2.canvas;
      bestScale = t2.scale;
      bestInk = t2.nonWhitePct;
      bestMethod = `${t2.scale.toFixed(1)}× fallback`;
    } else {
      t2.canvas.width = 0;
      t2.canvas.height = 0;
    }
    if (bestInk >= 0.04 && bestCanvas) {
      return finalizeOcrCanvas(bestCanvas, bestScale, bestMethod, 0, attempts.join(' | '));
    }
  } catch (err2) {
    attempts.push(`1.5× any/canvas error: ${formatErrorText(err2, 'render failed')}`);
  }

  // Tier 3: Direct XObject / inline image extraction for scanned image-only PDFs
  const xObjResult = await tryExtractLargestXObjectCanvas(page);
  attempts.push(xObjResult.note);
  if (xObjResult.canvas) {
    const xInk = measureCanvasInk(xObjResult.canvas).nonWhitePct;
    attempts.push(`XObject ink → ${xInk.toFixed(2)}%`);
    if (xInk > bestInk) {
      if (bestCanvas) {
        bestCanvas.width = 0;
        bestCanvas.height = 0;
      }
      bestCanvas = xObjResult.canvas;
      bestScale = 1.0;
      bestInk = xInk;
      bestMethod = 'Direct XObject';
    } else {
      xObjResult.canvas.width = 0;
      xObjResult.canvas.height = 0;
    }
  }

  if (!bestCanvas) {
    throw new Error(`Render Failed / Blank Canvas — ${attempts.join(' | ')}`);
  }

  try {
    return finalizeOcrCanvas(
      bestCanvas,
      bestScale,
      bestMethod,
      xObjResult.xObjectCount,
      attempts.join(' | '),
    );
  } finally {
    bestCanvas.width = 0;
    bestCanvas.height = 0;
  }
}

/**
 * Initializes a local same-origin Tesseract.js worker (/tesseract/worker.min.js + WASM core)
 * with automatic fallback language CDN and real error diagnostics.
 */
async function createLocalOcrWorker(
  lang: string,
  onProgress: (statusText: string, pct: number | null) => void,
  onRuntimeError: (msg: string) => void,
): Promise<{ worker: TesseractWorker; sourceNote: string }> {
  const origin = window.location.origin;
  const baseWorkerOptions = {
    workerPath: `${origin}/tesseract/worker.min.js`,
    corePath: `${origin}/tesseract`,
    workerBlobURL: false,
    gzip: true,
    logger: (msg: { status?: string; progress?: number }) => {
      const pct =
        typeof msg.progress === 'number' && Number.isFinite(msg.progress)
          ? Math.round(msg.progress * 100)
          : null;
      if (msg.status === 'loading tesseract core') {
        onProgress('Loading local OCR WebAssembly core...', pct);
      } else if (msg.status === 'initializing tesseract') {
        onProgress('Initializing Tesseract WASM...', pct);
      } else if (msg.status === 'loading language traineddata') {
        onProgress(`Downloading OCR language data (${lang})...`, pct);
      } else if (msg.status === 'initializing api') {
        onProgress('Starting OCR recognizer...', pct);
      } else if (msg.status === 'recognizing text') {
        onProgress('Running OCR on rendered page...', pct);
      }
    },
    errorHandler: (err: unknown) => {
      onRuntimeError(formatErrorText(err, 'OCR worker runtime error'));
    },
  };

  // Attempt 1: Local worker + local WASM core + default jsDelivr fast traineddata
  try {
    onProgress(`Loading local OCR worker (${lang})...`, 0);
    const worker = await withTimeout(
      createWorker(lang, 1, baseWorkerOptions),
      OCR_WORKER_TIMEOUT_MS,
      'OCR worker initialization',
    );
    return { worker, sourceNote: 'Local Worker + WASM Core (jsDelivr traineddata)' };
  } catch (firstErr) {
    // Attempt 2: Local worker + local WASM core + ProjectNaptha traineddata mirror
    const firstMsg = formatErrorText(firstErr, 'primary language source failed');
    onProgress(`Primary OCR data failed — retrying mirror for (${lang})...`, 0);
    try {
      const worker = await withTimeout(
        createWorker(lang, 1, {
          ...baseWorkerOptions,
          langPath: FALLBACK_LANG_PATH,
        }),
        OCR_WORKER_TIMEOUT_MS,
        'OCR worker fallback initialization',
      );
      return { worker, sourceNote: 'Local Worker + WASM Core (tessdata mirror)' };
    } catch (secondErr) {
      const secondMsg = formatErrorText(secondErr, 'mirror failed');
      throw new Error(
        `OCR Worker failed to load (${firstMsg}; fallback: ${secondMsg}). Ensure the browser can fetch "${lang}.traineddata.gz" once or check network/firewall rules.`,
      );
    }
  }
}

async function extractPageAcroFormFields(
  page: pdfjsLib.PDFPageProxy,
  pageNumber: number,
): Promise<PdfAcroFormField[]> {
  try {
    const annotations = await page.getAnnotations({ intent: 'display' });
    const fields: PdfAcroFormField[] = [];
    for (const raw of annotations) {
      if (!raw || typeof raw !== 'object') continue;
      const ann = raw as {
        subtype?: string;
        fieldName?: string;
        alternativeText?: string;
        fieldValue?: unknown;
        fieldType?: string;
      };
      if (ann.subtype !== 'Widget') continue;
      const name = (ann.fieldName || ann.alternativeText || '').trim();
      if (!name) continue;

      let value = '';
      if (typeof ann.fieldValue === 'string') {
        value = ann.fieldValue.trim();
      } else if (Array.isArray(ann.fieldValue)) {
        value = ann.fieldValue
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .join(', ');
      }
      if (!value || value === 'Off') continue;
      fields.push({ name, value, fieldType: ann.fieldType, pageNumber });
    }
    return fields;
  } catch {
    return [];
  }
}

export function PdfTextExtractorPanel({
  variant = 'page',
  initialSource,
  onClose,
  userKey,
  onSaveCvToEmployee,
  onNavigateToOurEmployee,
  windowState: controlledWindowState,
  onWindowStateChange,
}: PdfTextExtractorPanelProps) {
  const [status, setStatus] = useState<ExtractorStatus>('idle');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [totalPages, setTotalPages] = useState(0);

  // Window state (Minimize / Restore Down / Maximize) — keeps panel mounted so OCR & form data never reset
  const [internalWindowState, setInternalWindowState] = useState<PdfWindowState>('restored');
  const activeWindowState = controlledWindowState ?? internalWindowState;
  const lastExpandedStateRef = useRef<'maximized' | 'restored'>('restored');
  useEffect(() => {
    if (activeWindowState !== 'minimized') {
      lastExpandedStateRef.current = activeWindowState;
    }
  }, [activeWindowState]);

  const setWindowState = useCallback(
    (next: PdfWindowState) => {
      if (controlledWindowState === undefined) {
        setInternalWindowState(next);
      }
      onWindowStateChange?.(next);
    },
    [controlledWindowState, onWindowStateChange],
  );

  const handleMinimizeWindow = useCallback(() => {
    setMobileFormsDrawerOpen(false);
    setWindowState('minimized');
  }, [setWindowState]);

  const handleToggleMaximizeWindow = useCallback(() => {
    setWindowState(activeWindowState === 'maximized' ? 'restored' : 'maximized');
  }, [activeWindowState, setWindowState]);

  const handleRestoreFromMinimized = useCallback(() => {
    setWindowState(lastExpandedStateRef.current);
  }, [setWindowState]);

  // Per-user/session isolated Forms Menu preferences — default lands directly on the fixed CV Form
  const initialPrefs = useMemo(() => readPdfWorkspaceSessionPrefs(userKey), [userKey]);
  const [outputMode, setOutputMode] = useState<PdfWorkspaceMode>(
    initialSource?.url ? 'extract_text' : initialPrefs.activeMode,
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    initialPrefs.sidebarCollapsed,
  );
  const [formsFolderOpen, setFormsFolderOpen] = useState<boolean>(
    initialPrefs.formsFolderOpen,
  );
  const [mobileFormsDrawerOpen, setMobileFormsDrawerOpen] = useState(false);

  const prevUserKeyRef = useRef<string | undefined>(userKey);
  useEffect(() => {
    if (prevUserKeyRef.current === userKey) return;
    prevUserKeyRef.current = userKey;
    const nextPrefs = readPdfWorkspaceSessionPrefs(userKey);
    setOutputMode(initialSource?.url ? 'extract_text' : nextPrefs.activeMode);
    setSidebarCollapsed(nextPrefs.sidebarCollapsed);
    setFormsFolderOpen(nextPrefs.formsFolderOpen);
    setMobileFormsDrawerOpen(false);
  }, [userKey, initialSource?.url]);

  useEffect(() => {
    writePdfWorkspaceSessionPrefs(userKey, {
      activeMode: outputMode,
      sidebarCollapsed,
      formsFolderOpen,
    });
  }, [userKey, outputMode, sidebarCollapsed, formsFolderOpen]);

  const [extractionMode, setExtractionMode] = useState<PdfExtractionMode>('auto');
  const [ocrLanguage, setOcrLanguage] = useState('eng');
  const [rangePreset, setRangePreset] = useState<PdfPageRangePreset>('all');
  const [customRangeInput, setCustomRangeInput] = useState('1-25');

  // Structured output state (preserved when switching modes without re-uploading)
  const [acroFormFields, setAcroFormFields] = useState<PdfAcroFormField[]>([]);
  const [tableMeta, setTableMeta] = useState<ParsedPdfTable>({
    headers: ['Page', 'Column 1', 'Column 2'],
    rows: [],
    detectedStrategy: 'Waiting for extracted text',
    sourcePageCount: 0,
  });
  const [tableHeaders, setTableHeaders] = useState<string[]>(['Page', 'Column 1', 'Column 2']);
  const [tableRows, setTableRows] = useState<string[][]>([]);
  const [tableDirty, setTableDirty] = useState(false);

  // Per-form isolated state driven by FORM_REGISTRY (switching forms never clears edits or PDF text)
  const [formValuesById, setFormValuesById] = useState<Record<string, Record<string, string>>>({});
  const [formMatchedKeysById, setFormMatchedKeysById] = useState<Record<string, Set<string>>>({});
  const [formDirtyById, setFormDirtyById] = useState<Record<string, boolean>>({});

  // Extraction progress & diagnostics
  const [selectedCount, setSelectedCount] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [currentPageNum, setCurrentPageNum] = useState(0);
  const [stageLabel, setStageLabel] = useState('');
  const [ocrSubProgress, setOcrSubProgress] = useState<number | null>(null);
  const [engineDiagnostic, setEngineDiagnostic] = useState<string>('');
  const [engineDiagnosticKind, setEngineDiagnosticKind] = useState<'info' | 'ok' | 'error'>('info');
  const [isPaused, setIsPaused] = useState(false);
  const [extractedPages, setExtractedPages] = useState<ExtractedPageRecord[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Viewer controls
  const [searchQuery, setSearchQuery] = useState('');
  const [matchingOnly, setMatchingOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | PageExtractionStatus>('all');
  const [viewMode, setViewMode] = useState<'paginated' | 'all'>('paginated');
  const [viewerPage, setViewerPage] = useState(1);
  const [jumpInput, setJumpInput] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedPageNum, setCopiedPageNum] = useState<number | null>(null);
  const [printingActive, setPrintingActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceBufferRef = useRef<ArrayBuffer | null>(null);
  const unlockedPasswordRef = useRef<string | undefined>(undefined);
  const cancelRef = useRef(false);
  const pausedRef = useRef(false);
  const pauseResolverRef = useRef<(() => void) | null>(null);
  const activeLoadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const activeOcrWorkerRef = useRef<TesseractWorker | null>(null);
  const lastRuntimeOcrErrorRef = useRef<string>('');
  const lastLoadedSourceKeyRef = useRef<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const printCleanupRef = useRef<(() => void) | null>(null);
  const startTimeRef = useRef<number>(0);

  const releasePauseWaiter = useCallback(() => {
    const resolver = pauseResolverRef.current;
    pauseResolverRef.current = null;
    if (resolver) resolver();
  }, []);

  const waitWhilePaused = useCallback(async () => {
    while (pausedRef.current && !cancelRef.current) {
      await new Promise<void>((resolve) => {
        pauseResolverRef.current = resolve;
      });
    }
  }, []);

  const destroyActiveResources = useCallback(async () => {
    releasePauseWaiter();
    const task = activeLoadingTaskRef.current;
    activeLoadingTaskRef.current = null;
    if (task) {
      task.destroy().catch(() => {});
    }
    const worker = activeOcrWorkerRef.current;
    activeOcrWorkerRef.current = null;
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore termination errors
      }
    }
  }, [releasePauseWaiter]);

  const resetState = useCallback(() => {
    cancelRef.current = true;
    pausedRef.current = false;
    setIsPaused(false);
    void destroyActiveResources();
    sourceBufferRef.current = null;
    unlockedPasswordRef.current = undefined;
    lastLoadedSourceKeyRef.current = null;
    lastRuntimeOcrErrorRef.current = '';
    setStatus('idle');
    setFileName('');
    setFileSize(0);
    setTotalPages(0);
    setOutputMode('extract_text');
    setRangePreset('all');
    setCustomRangeInput('1-25');
    setAcroFormFields([]);
    setTableMeta({
      headers: ['Page', 'Column 1', 'Column 2'],
      rows: [],
      detectedStrategy: 'Waiting for extracted text',
      sourcePageCount: 0,
    });
    setTableHeaders(['Page', 'Column 1', 'Column 2']);
    setTableRows([]);
    setTableDirty(false);
    setFormValuesById({});
    setFormMatchedKeysById({});
    setFormDirtyById({});
    setSelectedCount(0);
    setProcessedCount(0);
    setCurrentPageNum(0);
    setStageLabel('');
    setOcrSubProgress(null);
    setEngineDiagnostic('');
    setEngineDiagnosticKind('info');
    setExtractedPages([]);
    setElapsedMs(0);
    setErrorMessage('');
    setPasswordInput('');
    setPasswordError('');
    setSearchQuery('');
    setMatchingOnly(false);
    setStatusFilter('all');
    setViewMode('paginated');
    setViewerPage(1);
    setJumpInput('');
    setCopiedAll(false);
    setCopiedPageNum(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [destroyActiveResources]);

  const inspectPdfBuffer = useCallback(
    async (
      buffer: ArrayBuffer,
      name: string,
      size: number,
      password?: string,
    ): Promise<number | null> => {
      cancelRef.current = true;
      pausedRef.current = false;
      setIsPaused(false);
      await destroyActiveResources();
      await yieldToMainThread();

      cancelRef.current = false;
      sourceBufferRef.current = buffer;
      setFileName(name);
      setFileSize(size);
      setTotalPages(0);
      setAcroFormFields([]);
      setTableDirty(false);
      setTableRows([]);
      setFormValuesById({});
      setFormMatchedKeysById({});
      setFormDirtyById({});
      setExtractedPages([]);
      setErrorMessage('');
      setPasswordError('');
      setEngineDiagnostic('');
      setStatus('inspecting');

      let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
      try {
        const dataCopy = new Uint8Array(buffer.slice(0));
        loadingTask = pdfjsLib.getDocument(buildPdfDocumentInit(dataCopy, password));
        activeLoadingTaskRef.current = loadingTask;
        const pdfDoc = await loadingTask.promise;
        if (cancelRef.current) return null;

        unlockedPasswordRef.current = password || undefined;
        const numPages = pdfDoc.numPages;
        setTotalPages(numPages);
        setRangePreset(numPages > 50 ? '1-25' : 'all');
        setCustomRangeInput(`1-${Math.min(25, numPages)}`);
        setStatus('ready');
        return numPages;
      } catch (err) {
        if (cancelRef.current) return null;
        const errorObj = err as { name?: string; code?: number; message?: string };
        if (errorObj?.name === 'PasswordException') {
          setStatus('password_required');
          setPasswordError(
            errorObj.code === 2 ? 'Incorrect PDF password. Please try again.' : '',
          );
          return null;
        }
        setStatus('error');
        setErrorMessage(
          formatErrorText(
            err,
            'Unable to open this PDF file. Please verify it is a valid, uncorrupted PDF document.',
          ),
        );
        return null;
      } finally {
        if (activeLoadingTaskRef.current === loadingTask) {
          activeLoadingTaskRef.current = null;
        }
        if (loadingTask) {
          loadingTask.destroy().catch(() => {});
        }
      }
    },
    [destroyActiveResources],
  );

  const selection = useMemo(
    () => buildSelectedPages(rangePreset, customRangeInput, totalPages),
    [rangePreset, customRangeInput, totalPages],
  );

  const runExtraction = useCallback(
    async (pagesToProcess: number[], activeMode: PdfExtractionMode, labelPrefix?: string) => {
      const buffer = sourceBufferRef.current;
      if (!buffer || pagesToProcess.length === 0) return;

      const activeLang = ocrLanguage;

      cancelRef.current = false;
      pausedRef.current = false;
      lastRuntimeOcrErrorRef.current = '';
      setIsPaused(false);
      setSelectedCount(pagesToProcess.length);
      setProcessedCount(0);
      setCurrentPageNum(pagesToProcess[0]);
      setStageLabel(labelPrefix ? `${labelPrefix} — opening PDF...` : 'Opening PDF document...');
      setOcrSubProgress(null);
      setEngineDiagnostic(
        activeMode === 'text_only'
          ? 'Text Layer Only mode — OCR worker disabled.'
          : 'Ready — OCR worker will launch automatically on any scanned page.',
      );
      setEngineDiagnosticKind('info');
      setExtractedPages([]);
      setAcroFormFields([]);
      setTableDirty(false);
      setTableRows([]);
      setFormMatchedKeysById({});
      setFormDirtyById({});
      setSearchQuery('');
      setMatchingOnly(false);
      setStatusFilter('all');
      setViewerPage(1);
      setCopiedAll(false);
      setCopiedPageNum(null);
      setErrorMessage('');
      startTimeRef.current = performance.now();
      setElapsedMs(0);
      setStatus('extracting');

      let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
      let ocrWorkerHolder: { worker: TesseractWorker | null; sourceNote: string } = {
        worker: null,
        sourceNote: '',
      };
      let ocrInitError: string | null = null;

      const ensureOcrWorker = async (): Promise<TesseractWorker> => {
        if (ocrWorkerHolder.worker) return ocrWorkerHolder.worker;
        if (ocrInitError) throw new Error(ocrInitError);

        setEngineDiagnostic(`Initializing local OCR worker (/tesseract/worker.min.js) for "${activeLang}"...`);
        setEngineDiagnosticKind('info');

        try {
          const result = await createLocalOcrWorker(
            activeLang,
            (msg, pct) => {
              if (cancelRef.current) return;
              setStageLabel(msg);
              setOcrSubProgress(pct);
            },
            (runtimeErr) => {
              lastRuntimeOcrErrorRef.current = runtimeErr;
            },
          );
          if (cancelRef.current) {
            await result.worker.terminate().catch(() => {});
            throw new Error('Cancelled');
          }
          ocrWorkerHolder = result;
          activeOcrWorkerRef.current = result.worker;
          setEngineDiagnostic(`OCR worker ready — ${result.sourceNote}`);
          setEngineDiagnosticKind('ok');
          return result.worker;
        } catch (err) {
          const msg = formatErrorText(
            err,
            'OCR Worker failed to load — verify network access for language data.',
          );
          ocrInitError = msg;
          setEngineDiagnostic(msg);
          setEngineDiagnosticKind('error');
          throw new Error(msg);
        }
      };

      try {
        const dataCopy = new Uint8Array(buffer.slice(0));
        loadingTask = pdfjsLib.getDocument(
          buildPdfDocumentInit(dataCopy, unlockedPasswordRef.current),
        );
        activeLoadingTaskRef.current = loadingTask;
        const pdfDoc = await loadingTask.promise;
        if (cancelRef.current) {
          setStatus('cancelled');
          return;
        }

        const accumulated: ExtractedPageRecord[] = [];
        const accumulatedAcroFields: PdfAcroFormField[] = [];
        const batchFlushSize = activeMode === 'text_only' ? TEXT_ONLY_BATCH_SIZE : OCR_BATCH_SIZE;
        let pendingBatch: ExtractedPageRecord[] = [];

        for (let idx = 0; idx < pagesToProcess.length; idx += 1) {
          await waitWhilePaused();
          if (cancelRef.current) break;

          const pageNum = pagesToProcess[idx];
          setCurrentPageNum(pageNum);
          setOcrSubProgress(null);

          let page: pdfjsLib.PDFPageProxy | null = null;
          let record: ExtractedPageRecord;

          try {
            page = await pdfDoc.getPage(pageNum);
          } catch (getPageErr) {
            record = {
              pageNumber: pageNum,
              text: '',
              wordCount: 0,
              charCount: 0,
              pageStatus: 'ocr_failed',
              diagnostic: `PDF page read failed: ${formatErrorText(getPageErr, 'Unable to load page from PDF.')}`,
            };
            accumulated.push(record);
            setExtractedPages([...accumulated]);
            setProcessedCount(idx + 1);
            continue;
          }

          try {
            const pageAcroFields = await extractPageAcroFormFields(page, pageNum);
            if (pageAcroFields.length > 0) {
              accumulatedAcroFields.push(...pageAcroFields);
              setAcroFormFields([...accumulatedAcroFields]);
            }

            let embeddedText = '';
            let textLayerError = '';
            if (activeMode !== 'force_ocr') {
              setStageLabel(`Checking embedded text layer on page ${pageNum}...`);
              try {
                const content = await page.getTextContent();
                embeddedText = extractReadablePageText(content.items);
              } catch (textErr) {
                textLayerError = formatErrorText(textErr, 'Embedded text layer read failed');
                embeddedText = '';
              }
            }

            const hasUsableText = countNonWhitespace(embeddedText) >= OCR_TEXT_THRESHOLD;
            const shouldRunOcr =
              activeMode === 'force_ocr' || (activeMode === 'auto' && !hasUsableText);

            if (!shouldRunOcr) {
              if (hasUsableText) {
                record = {
                  pageNumber: pageNum,
                  text: embeddedText,
                  wordCount: countWords(embeddedText),
                  charCount: embeddedText.length,
                  pageStatus: 'text_layer',
                  diagnostic: `${countWords(embeddedText)} words extracted from PDF text layer`,
                };
              } else {
                record = {
                  pageNumber: pageNum,
                  text: embeddedText,
                  wordCount: countWords(embeddedText),
                  charCount: embeddedText.length,
                  pageStatus: 'skipped_scan',
                  diagnostic:
                    textLayerError ||
                    `Embedded text empty (${countNonWhitespace(embeddedText)} chars). Switch to Auto (Text + OCR) or Force OCR.`,
                };
              }
            } else {
              // Step 1: 3-tier page render onto fresh non-pooled canvas + thumbnail + ink check
              setStageLabel(`Rendering page ${pageNum} at ${DEFAULT_OCR_SCALE}× for OCR...`);
              let rendered: RenderedOcrImage;
              try {
                rendered = await renderAndNormalizePageForOcr(page);
              } catch (renderErr) {
                record = {
                  pageNumber: pageNum,
                  text: embeddedText,
                  wordCount: countWords(embeddedText),
                  charCount: embeddedText.length,
                  pageStatus: 'render_failed',
                  diagnostic: formatErrorText(
                    renderErr,
                    'Render Failed / Blank Canvas — could not rasterize PDF page for OCR.',
                  ),
                };
                accumulated.push(record);
                setExtractedPages([...accumulated]);
                setProcessedCount(idx + 1);
                continue;
              }

              const canvasInfo = `${rendered.width}×${rendered.height}px @ ${rendered.renderMethod} (${rendered.nonWhitePct.toFixed(2)}% ink)`;

              // If ALL 3 render attempts still produced 0.00% ink, stop & report Render Failed / Blank Canvas
              // instead of mislabeling it as "Blank After OCR"
              if (rendered.isVisuallyBlank) {
                record = {
                  pageNumber: pageNum,
                  text: embeddedText,
                  wordCount: countWords(embeddedText),
                  charCount: embeddedText.length,
                  pageStatus: 'render_failed',
                  canvasSize: canvasInfo,
                  thumbnailUrl: rendered.thumbnailUrl,
                  renderMethod: rendered.renderMethod,
                  diagnostic: `Render Failed / Blank Canvas — measured ${rendered.nonWhitePct.toFixed(2)}% ink after fallback (${rendered.attemptsSummary}).`,
                };
                accumulated.push(record);
                setExtractedPages([...accumulated]);
                setProcessedCount(idx + 1);
                continue;
              }

              await waitWhilePaused();
              if (cancelRef.current) break;

              // Step 2: Initialize OCR worker (local /tesseract/worker.min.js + WASM core)
              let worker: TesseractWorker;
              try {
                setStageLabel(`Page ${pageNum} rendered (${canvasInfo}) — starting OCR worker...`);
                worker = await ensureOcrWorker();
              } catch (workerErr) {
                record = {
                  pageNumber: pageNum,
                  text: embeddedText,
                  wordCount: countWords(embeddedText),
                  charCount: embeddedText.length,
                  pageStatus: 'ocr_failed',
                  canvasSize: canvasInfo,
                  thumbnailUrl: rendered.thumbnailUrl,
                  renderMethod: rendered.renderMethod,
                  diagnostic: formatErrorText(workerErr, 'OCR Worker failed to load.'),
                };
                accumulated.push(record);
                setExtractedPages([...accumulated]);
                setProcessedCount(idx + 1);
                continue;
              }

              if (cancelRef.current) break;

              // Step 3: Run OCR recognition on normalized PNG data URL
              try {
                lastRuntimeOcrErrorRef.current = '';
                setStageLabel(`Page ${pageNum} rendered — running OCR (${activeLang})...`);
                setOcrSubProgress(0);
                const ocrResult = await withTimeout(
                  worker.recognize(rendered.dataUrl),
                  OCR_WORKER_TIMEOUT_MS,
                  `OCR on page ${pageNum}`,
                );

                const ocrText = (ocrResult.data.text || '').trim();
                const confidence =
                  typeof ocrResult.data.confidence === 'number' &&
                  Number.isFinite(ocrResult.data.confidence)
                    ? Math.round(ocrResult.data.confidence)
                    : undefined;

                if (ocrText.length > 0) {
                  record = {
                    pageNumber: pageNum,
                    text: ocrText,
                    wordCount: countWords(ocrText),
                    charCount: ocrText.length,
                    pageStatus: 'ocr',
                    ocrConfidence: confidence,
                    canvasSize: canvasInfo,
                    thumbnailUrl: rendered.thumbnailUrl,
                    renderMethod: rendered.renderMethod,
                    sourceNote: ocrWorkerHolder.sourceNote,
                    diagnostic: `Page rendered (${canvasInfo}) — OCR extracted ${countWords(ocrText)} words${confidence !== undefined ? ` (${confidence}% confidence)` : ''}.`,
                  };
                } else if (embeddedText.length > 0) {
                  record = {
                    pageNumber: pageNum,
                    text: embeddedText,
                    wordCount: countWords(embeddedText),
                    charCount: embeddedText.length,
                    pageStatus: 'text_layer',
                    canvasSize: canvasInfo,
                    thumbnailUrl: rendered.thumbnailUrl,
                    renderMethod: rendered.renderMethod,
                    diagnostic: `OCR found no extra text; kept ${countNonWhitespace(embeddedText)} chars from embedded text layer.`,
                  };
                } else {
                  record = {
                    pageNumber: pageNum,
                    text: '',
                    wordCount: 0,
                    charCount: 0,
                    pageStatus: 'ocr_blank',
                    ocrConfidence: confidence,
                    canvasSize: canvasInfo,
                    thumbnailUrl: rendered.thumbnailUrl,
                    renderMethod: rendered.renderMethod,
                    diagnostic: `Blank page after OCR — page preview has ${rendered.nonWhitePct.toFixed(2)}% ink (${rendered.renderMethod}), but Tesseract recognized 0 characters. Try a different OCR language if non-English.`,
                  };
                }
              } catch (ocrErr) {
                if (cancelRef.current) break;
                const runtimeDetail = lastRuntimeOcrErrorRef.current
                  ? ` (${lastRuntimeOcrErrorRef.current})`
                  : '';
                record = {
                  pageNumber: pageNum,
                  text: embeddedText,
                  wordCount: countWords(embeddedText),
                  charCount: embeddedText.length,
                  pageStatus: 'ocr_failed',
                  canvasSize: canvasInfo,
                  thumbnailUrl: rendered.thumbnailUrl,
                  renderMethod: rendered.renderMethod,
                  diagnostic: `OCR failed on page ${pageNum}: ${formatErrorText(ocrErr, 'Recognition error')}${runtimeDetail}`,
                };
              }
            }
          } finally {
            try {
              page?.cleanup();
            } catch {
              // ignore cleanup errors
            }
          }

          pendingBatch.push(record);
          accumulated.push(record);
          setProcessedCount(idx + 1);
          setElapsedMs(performance.now() - startTimeRef.current);

          if (
            activeMode !== 'text_only' ||
            record.pageStatus !== 'text_layer' ||
            pendingBatch.length >= batchFlushSize ||
            idx === pagesToProcess.length - 1
          ) {
            pendingBatch = [];
            setExtractedPages([...accumulated]);
            await yieldToMainThread();
          }
        }

        if (cancelRef.current) {
          setElapsedMs(performance.now() - startTimeRef.current);
          setStageLabel('Cancelled');
          setOcrSubProgress(null);
          setStatus('cancelled');
        } else {
          setElapsedMs(performance.now() - startTimeRef.current);
          setStageLabel('Complete');
          setOcrSubProgress(null);
          setStatus('done');
        }
      } catch (err) {
        if (cancelRef.current) {
          setStatus('cancelled');
          return;
        }
        setStatus('error');
        setErrorMessage(
          formatErrorText(err, 'An unexpected error occurred during PDF extraction.'),
        );
      } finally {
        setIsPaused(false);
        pausedRef.current = false;
        releasePauseWaiter();
        if (activeLoadingTaskRef.current === loadingTask) {
          activeLoadingTaskRef.current = null;
        }
        if (loadingTask) {
          loadingTask.destroy().catch(() => {});
        }
        const workerToClose = activeOcrWorkerRef.current;
        activeOcrWorkerRef.current = null;
        if (workerToClose) {
          try {
            await workerToClose.terminate();
          } catch {
            // ignore terminate errors
          }
        }
      }
    },
    [ocrLanguage, waitWhilePaused, releasePauseWaiter],
  );

  const handleStartExtraction = useCallback(() => {
    if (selection.error || selection.pages.length === 0) return;
    void runExtraction(selection.pages, extractionMode);
  }, [selection, extractionMode, runExtraction]);

  const handleTestOcrPage1 = useCallback(() => {
    if (!sourceBufferRef.current) return;
    void runExtraction([1], 'force_ocr', 'Testing OCR on Page 1');
  }, [runExtraction]);

  const handleFile = useCallback(
    async (file: File, autoStartCv = false) => {
      const lowerName = file.name.toLowerCase();
      const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
      if (!isPdf) {
        setStatus('error');
        setFileName(file.name);
        setFileSize(file.size);
        setErrorMessage('Please select a valid PDF (.pdf) document.');
        return;
      }

      try {
        const buffer = await file.arrayBuffer();
        const pageCount = await inspectPdfBuffer(buffer, file.name, file.size);
        if (autoStartCv && pageCount && pageCount > 0) {
          const cap = Math.min(pageCount, 20);
          const pages = Array.from({ length: cap }, (_, i) => i + 1);
          void runExtraction(pages, extractionMode, 'Scanning CV');
        }
      } catch (err) {
        setStatus('error');
        setFileName(file.name);
        setFileSize(file.size);
        setErrorMessage(formatErrorText(err, 'Failed to read the selected PDF file.'));
      }
    },
    [inspectPdfBuffer, runExtraction, extractionMode],
  );

  // Auto-inspect initial vault PDF source if passed in
  useEffect(() => {
    if (!initialSource?.url) return;
    const sourceKey = `${initialSource.fileName}::${initialSource.url}`;
    if (lastLoadedSourceKeyRef.current === sourceKey) return;
    lastLoadedSourceKeyRef.current = sourceKey;

    let cancelled = false;
    (async () => {
      setStatus('inspecting');
      setFileName(initialSource.fileName);
      setErrorMessage('');
      try {
        const response = await fetch(initialSource.url);
        if (!response.ok) {
          throw new Error(`Could not load PDF (${response.status}).`);
        }
        const buffer = await response.arrayBuffer();
        if (cancelled) return;
        await inspectPdfBuffer(buffer, initialSource.fileName, buffer.byteLength);
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        setErrorMessage(
          formatErrorText(
            err,
            'Unable to fetch this PDF from the Document Vault. Try uploading the file directly.',
          ),
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialSource, inspectPdfBuffer]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
      pausedRef.current = false;
      void destroyActiveResources();
      if (printCleanupRef.current) {
        printCleanupRef.current();
      }
    };
  }, [destroyActiveResources]);

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleTogglePause = () => {
    if (status !== 'extracting') return;
    if (pausedRef.current) {
      pausedRef.current = false;
      setIsPaused(false);
      setStageLabel(`Resuming from PDF page ${currentPageNum}...`);
      releasePauseWaiter();
    } else {
      pausedRef.current = true;
      setIsPaused(true);
      setStageLabel('Paused — click Resume to continue');
    }
  };

  const handleCancelExtraction = () => {
    cancelRef.current = true;
    pausedRef.current = false;
    setIsPaused(false);
    setStageLabel('Cancelling...');
    void destroyActiveResources();
    setStatus('cancelled');
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!sourceBufferRef.current) return;
    if (!passwordInput.trim()) {
      setPasswordError('Please enter the PDF password.');
      return;
    }
    void inspectPdfBuffer(sourceBufferRef.current, fileName, fileSize, passwordInput);
  };

  const stats = useMemo(() => {
    let textLayer = 0;
    let ocr = 0;
    let renderFailed = 0;
    let ocrBlank = 0;
    let ocrFailed = 0;
    let skippedScan = 0;
    let totalWords = 0;
    let totalChars = 0;
    for (const p of extractedPages) {
      if (p.pageStatus === 'text_layer') textLayer += 1;
      else if (p.pageStatus === 'ocr') ocr += 1;
      else if (p.pageStatus === 'render_failed') renderFailed += 1;
      else if (p.pageStatus === 'ocr_blank') ocrBlank += 1;
      else if (p.pageStatus === 'ocr_failed') ocrFailed += 1;
      else if (p.pageStatus === 'skipped_scan') skippedScan += 1;
      totalWords += p.wordCount;
      totalChars += p.charCount;
    }
    return {
      textLayer,
      ocr,
      renderFailed,
      ocrBlank,
      ocrFailed,
      skippedScan,
      totalWords,
      totalChars,
    };
  }, [extractedPages]);

  const trimmedQuery = searchQuery.trim();
  const lowerQuery = trimmedQuery.toLowerCase();

  const searchMetrics = useMemo(() => {
    const matchCounts = new Map<number, number>();
    let totalMatches = 0;
    let matchingPages = 0;
    if (lowerQuery) {
      for (const p of extractedPages) {
        const count = countOccurrences(p.text, lowerQuery);
        if (count > 0) {
          matchCounts.set(p.pageNumber, count);
          totalMatches += count;
          matchingPages += 1;
        }
      }
    }
    return { matchCounts, totalMatches, matchingPages };
  }, [extractedPages, lowerQuery]);

  const filteredPages = useMemo(() => {
    return extractedPages.filter((p) => {
      if (statusFilter !== 'all' && p.pageStatus !== statusFilter) return false;
      if (matchingOnly && lowerQuery && !searchMetrics.matchCounts.has(p.pageNumber)) {
        return false;
      }
      return true;
    });
  }, [extractedPages, statusFilter, matchingOnly, lowerQuery, searchMetrics]);

  const totalViewerPages = Math.max(1, Math.ceil(filteredPages.length / PAGES_PER_VIEW));
  const safeViewerPage = Math.min(Math.max(1, viewerPage), totalViewerPages);

  useEffect(() => {
    setViewerPage(1);
  }, [trimmedQuery, matchingOnly, statusFilter, viewMode]);

  const visiblePages = useMemo(() => {
    if (viewMode === 'all') return filteredPages;
    const start = (safeViewerPage - 1) * PAGES_PER_VIEW;
    return filteredPages.slice(start, start + PAGES_PER_VIEW);
  }, [filteredPages, viewMode, safeViewerPage]);

  const fullFormattedText = useMemo(() => {
    if (extractedPages.length === 0) return '';
    return extractedPages.map(formatPageBlockText).join('\n\n');
  }, [extractedPages]);

  const rebuildTableFromPdf = useCallback(() => {
    const parsed = parseExtractedPagesToTable(
      extractedPages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
    );
    setTableMeta(parsed);
    setTableHeaders(parsed.headers);
    setTableRows(parsed.rows);
    setTableDirty(false);
  }, [extractedPages]);

  const isFormMode = outputMode !== 'extract_text' && outputMode !== 'create_table';
  const activeFormDef = useMemo(
    () => getFormDefinitionById(isFormMode ? outputMode : 'cv_form'),
    [isFormMode, outputMode],
  );
  const activeFormValues = useMemo(
    () => formValuesById[activeFormDef.id] ?? createEmptyFormValues(activeFormDef),
    [formValuesById, activeFormDef],
  );
  const activeFormMatchedKeys = useMemo(
    () => formMatchedKeysById[activeFormDef.id] ?? new Set<string>(),
    [formMatchedKeysById, activeFormDef.id],
  );

  const formFilledCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const def of FORM_REGISTRY) {
      const vals = formValuesById[def.id];
      counts[def.id] = vals
        ? def.fields.filter((f) => (vals[f.key] ?? '').trim().length > 0).length
        : 0;
    }
    return counts;
  }, [formValuesById]);

  const rebuildActiveFormFromPdf = useCallback(() => {
    const mapped = mapExtractedPagesToFormSchema(
      activeFormDef,
      extractedPages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
      acroFormFields,
    );
    setFormValuesById((prev) => ({ ...prev, [activeFormDef.id]: mapped.values }));
    setFormMatchedKeysById((prev) => ({ ...prev, [activeFormDef.id]: mapped.matchedKeys }));
    setFormDirtyById((prev) => ({ ...prev, [activeFormDef.id]: false }));
  }, [activeFormDef, extractedPages, acroFormFields]);

  const handleClearActiveForm = useCallback(() => {
    setFormValuesById((prev) => ({
      ...prev,
      [activeFormDef.id]: createEmptyFormValues(activeFormDef),
    }));
    setFormMatchedKeysById((prev) => ({ ...prev, [activeFormDef.id]: new Set<string>() }));
    setFormDirtyById((prev) => ({ ...prev, [activeFormDef.id]: false }));
  }, [activeFormDef]);

  // Automatically populate Table and any active FORM_REGISTRY form from extracted text/OCR + AcroForm fields
  // unless the user has started manually editing that form.
  useEffect(() => {
    if (extractedPages.length === 0 && acroFormFields.length === 0) return;
    const pageInputs = extractedPages.map((p) => ({ pageNumber: p.pageNumber, text: p.text }));
    if (!tableDirty) {
      const parsedTable = parseExtractedPagesToTable(pageInputs);
      setTableMeta(parsedTable);
      setTableHeaders(parsedTable.headers);
      setTableRows(parsedTable.rows);
    }
    setFormValuesById((prevValues) => {
      let changed = false;
      const nextValues = { ...prevValues };
      for (const def of FORM_REGISTRY) {
        if (def.status !== 'active' || formDirtyById[def.id]) continue;
        const mapped = mapExtractedPagesToFormSchema(def, pageInputs, acroFormFields);
        nextValues[def.id] = mapped.values;
        changed = true;
      }
      return changed ? nextValues : prevValues;
    });
    setFormMatchedKeysById((prevMatched) => {
      let changed = false;
      const nextMatched = { ...prevMatched };
      for (const def of FORM_REGISTRY) {
        if (def.status !== 'active' || formDirtyById[def.id]) continue;
        const mapped = mapExtractedPagesToFormSchema(def, pageInputs, acroFormFields);
        nextMatched[def.id] = mapped.matchedKeys;
        changed = true;
      }
      return changed ? nextMatched : prevMatched;
    });
  }, [extractedPages, acroFormFields, tableDirty, formDirtyById]);

  const formThumbnails = useMemo(
    () =>
      extractedPages
        .filter((p) => Boolean(p.thumbnailUrl))
        .map((p) => ({
          pageNumber: p.pageNumber,
          url: p.thumbnailUrl as string,
          statusLabel: getPageStatusLabel(p.pageStatus),
          renderMethod: p.renderMethod,
        })),
    [extractedPages],
  );

  const isFilteredPrint =
    statusFilter !== 'all' ||
    (matchingOnly && Boolean(lowerQuery) && filteredPages.length !== extractedPages.length);
  const printPages = useMemo(
    () => (isFilteredPrint && filteredPages.length > 0 ? filteredPages : extractedPages),
    [isFilteredPrint, filteredPages, extractedPages],
  );

  const handleCopyAll = async () => {
    if (!fullFormattedText) return;
    const ok = await copyTextToClipboard(fullFormattedText);
    if (ok) {
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2000);
    }
  };

  const handleCopySinglePage = async (page: ExtractedPageRecord) => {
    const ok = await copyTextToClipboard(formatPageBlockText(page));
    if (ok) {
      setCopiedPageNum(page.pageNumber);
      window.setTimeout(() => setCopiedPageNum(null), 1600);
    }
  };

  const handleDownloadTxt = () => {
    if (!fullFormattedText) return;
    const baseName = buildSafeBaseName(fileName);
    const modeLabel =
      extractionMode === 'auto'
        ? 'Auto (Text + OCR for Scans)'
        : extractionMode === 'force_ocr'
          ? 'Force OCR (All Pages)'
          : 'Text Layer Only (Fast)';

    const headerLines = [
      'NexOps Enterprise Hub — Extracted PDF Text',
      `Document: ${fileName || 'document.pdf'}`,
      `Mode: ${modeLabel} | OCR Language: ${ocrLanguage}`,
      `Pages Processed: ${extractedPages.length}${totalPages > extractedPages.length ? ` of ${totalPages}` : ''}`,
      `Text Layer: ${stats.textLayer} | OCR: ${stats.ocr} | Render Failed: ${stats.renderFailed} | Blank After OCR: ${stats.ocrBlank} | OCR Failed: ${stats.ocrFailed} | OCR Skipped: ${stats.skippedScan}`,
      `Total Words: ${stats.totalWords.toLocaleString()} | Characters: ${stats.totalChars.toLocaleString()}`,
      `Exported: ${new Date().toLocaleString()}`,
      '========================================================================',
      '',
    ].join('\n');

    const blob = new Blob([headerLines + fullFormattedText], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${baseName}-extracted.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrintText = () => {
    if (printPages.length === 0) return;

    if (printCleanupRef.current) {
      printCleanupRef.current();
    }

    const htmlEl = document.documentElement;
    const previousTarget = htmlEl.getAttribute('data-print-target');
    htmlEl.setAttribute('data-print-target', 'pdf-extracted-text');
    setPrintingActive(true);

    const cleanup = () => {
      if (previousTarget) {
        htmlEl.setAttribute('data-print-target', previousTarget);
      } else {
        htmlEl.removeAttribute('data-print-target');
      }
      setPrintingActive(false);
      window.removeEventListener('afterprint', cleanup);
      printCleanupRef.current = null;
    };

    printCleanupRef.current = cleanup;
    window.addEventListener('afterprint', cleanup);

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  };

  const handleJumpToPage = (e: FormEvent) => {
    e.preventDefault();
    const targetNum = parseInt(jumpInput, 10);
    if (!Number.isFinite(targetNum)) return;
    const idx = filteredPages.findIndex((p) => p.pageNumber === targetNum);
    if (idx === -1) return;

    if (viewMode === 'paginated') {
      const targetViewerPage = Math.floor(idx / PAGES_PER_VIEW) + 1;
      setViewerPage(targetViewerPage);
    }

    window.setTimeout(() => {
      const el = document.getElementById(`pdf-extracted-page-${targetNum}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const progressPct =
    selectedCount > 0 ? Math.min(100, Math.round((processedCount / selectedCount) * 100)) : 0;
  const estimatedRemainingMs =
    processedCount > 0 && selectedCount > processedCount
      ? (elapsedMs / processedCount) * (selectedCount - processedCount)
      : null;
  const hasOutput = extractedPages.length > 0;
  const isModal = variant === 'modal';
  const isMinimized = activeWindowState === 'minimized';
  const isMaximized = activeWindowState === 'maximized';

  const activeWorkspaceLabel = isFormMode
    ? activeFormDef.label
    : outputMode === 'create_table'
      ? 'Table Builder'
      : 'Extract Text';

  const handleCloseWorkspace = useCallback(() => {
    cancelRef.current = true;
    void destroyActiveResources();
    setWindowState('restored');
    onClose?.();
  }, [destroyActiveResources, onClose, setWindowState]);

  // Escape in maximized page mode restores down cleanly (never closes while minimized)
  useEffect(() => {
    if (isModal || isMinimized || !isMaximized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWindowState('restored');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModal, isMinimized, isMaximized, setWindowState]);

  const containerClass = isMinimized
    ? 'hidden'
    : isMaximized
      ? 'fixed inset-0 z-[75] flex h-screen w-screen flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl dark:bg-slate-900'
      : isModal
        ? 'flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900'
        : 'mx-auto flex h-[calc(100vh-9rem)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900';

  return (
    <>
      {/* In-page placeholder while minimized (keeps workspace panel mounted underneath) */}
      {!isModal && isMinimized && (
        <div className="flex min-h-[16rem] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <div className="max-w-md space-y-3">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F172A]/10 text-[#0F172A] dark:bg-indigo-500/20 dark:text-indigo-300">
              <ScanText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                {activeWorkspaceLabel} is minimized
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {fileName
                  ? `"${fileName}" and all extracted text, OCR progress, and form values remain preserved.`
                  : 'All selected forms, values, and PDF extraction state remain preserved.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleRestoreFromMinimized}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Restore Window
              </button>
              {onClose && (
                <button
                  type="button"
                  onClick={handleCloseWorkspace}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className={containerClass}>
        {/* Header Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#0F172A] px-4 py-3 text-white sm:px-5 sm:py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sky-300">
              <ScanText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-sm font-bold text-white sm:text-base">
                {activeWorkspaceLabel} · Document Vault Forms Hub
              </h2>
              <p className="truncate text-[11px] text-slate-300">
                Search or switch forms in the left &ldquo;Forms&rdquo; folder without losing extracted PDF text
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!isFormMode &&
              (hasOutput ||
                status === 'ready' ||
                status === 'error' ||
                status === 'password_required') && (
                <button
                  type="button"
                  onClick={resetState}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Upload Another PDF</span>
                </button>
              )}

            {/* Window Controls: Minimize (−), Restore Down / Maximize, Close (×) */}
            <div
              className="flex items-center gap-0.5 rounded-lg border border-white/15 bg-white/5 p-0.5"
              role="group"
              aria-label="Workspace window controls"
            >
              <button
                type="button"
                onClick={handleMinimizeWindow}
                aria-label="Minimize workspace"
                title="Minimize"
                className="flex h-7 w-7 items-center justify-center rounded-md text-slate-200 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleToggleMaximizeWindow}
                aria-label={isMaximized ? 'Restore down workspace' : 'Maximize workspace'}
                title={isMaximized ? 'Restore Down' : 'Maximize'}
                className="flex h-7 w-7 items-center justify-center rounded-md text-slate-200 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {isMaximized ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
              {onClose && (
                <button
                  type="button"
                  onClick={handleCloseWorkspace}
                  aria-label="Close workspace"
                  title="Close"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-200 transition-colors hover:bg-rose-600 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Main Body with Left-Side Forms Menu */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-50 lg:flex-row dark:bg-slate-950">
          <PdfFormsSidebar
            activeMode={outputMode}
            onSelectMode={(mode) => setOutputMode(mode)}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
            formsFolderOpen={formsFolderOpen}
            onToggleFormsFolder={() => setFormsFolderOpen((prev) => !prev)}
            mobileDrawerOpen={mobileFormsDrawerOpen}
            onOpenMobileDrawer={() => setMobileFormsDrawerOpen(true)}
            onCloseMobileDrawer={() => setMobileFormsDrawerOpen(false)}
            formFilledCounts={formFilledCounts}
            extractedPageCount={extractedPages.length}
            tableRowCount={tableRows.length}
            fileName={fileName}
            totalPages={totalPages}
          />

          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {/* Unified Standard Form Shell for ANY active entry in FORM_REGISTRY */}
          {isFormMode && status !== 'password_required' && (
            <StandardPdfFormView
              form={activeFormDef}
              values={activeFormValues}
              matchedKeys={activeFormMatchedKeys}
              onChangeField={(key, value) => {
                setFormDirtyById((prev) => ({ ...prev, [activeFormDef.id]: true }));
                setFormValuesById((prev) => ({
                  ...prev,
                  [activeFormDef.id]: {
                    ...(prev[activeFormDef.id] ?? createEmptyFormValues(activeFormDef)),
                    [key]: value,
                  },
                }));
              }}
              onClearForm={handleClearActiveForm}
              onSaveToWorkspace={
                onSaveCvToEmployee
                  ? (form, vals) => {
                      if (form.id === 'cv_form') {
                        const saved = onSaveCvToEmployee(valuesToFixedCvFormData(vals));
                        return saved ? { recordId: saved.employeeId, label: saved.name } : null;
                      }
                      return null;
                    }
                  : undefined
              }
              onNavigateAfterSave={onNavigateToOurEmployee}
              fileName={fileName}
              fileSize={fileSize}
              totalPages={totalPages}
              extractionMode={extractionMode}
              onChangeExtractionMode={setExtractionMode}
              ocrLanguage={ocrLanguage}
              onChangeOcrLanguage={setOcrLanguage}
              ocrLanguageOptions={OCR_LANGUAGE_OPTIONS}
              onSelectPdfFile={(file) => void handleFile(file, true)}
              onReMapFromPdf={rebuildActiveFormFromPdf}
              onTestOcrPage1={handleTestOcrPage1}
              hasExtractedText={hasOutput}
              isProcessing={status === 'inspecting' || status === 'extracting'}
              isPaused={isPaused}
              progressPct={progressPct}
              processedCount={processedCount}
              selectedCount={selectedCount}
              stageLabel={status === 'inspecting' ? 'Inspecting PDF...' : stageLabel}
              ocrSubProgress={ocrSubProgress}
              engineDiagnostic={engineDiagnostic}
              engineDiagnosticKind={engineDiagnosticKind}
              errorMessage={status === 'error' ? errorMessage : ''}
              onTogglePause={handleTogglePause}
              onCancelExtraction={handleCancelExtraction}
              statsSummary={{
                textLayer: stats.textLayer,
                ocr: stats.ocr,
                renderFailed: stats.renderFailed,
                ocrFailed: stats.ocrFailed,
                ocrBlank: stats.ocrBlank,
              }}
              thumbnails={formThumbnails}
            />
          )}

          {/* Idle Upload Dropzone (Extract Text / Table Builder tools) */}
          {!isFormMode && status === 'idle' && (
            <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex w-full max-w-3xl flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors sm:p-12 ${
                  isDragging
                    ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30'
                    : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F172A]/10 text-[#0F172A] dark:bg-sky-500/15 dark:text-sky-300">
                  <Upload className="h-7 w-7" />
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Upload a Normal or Scanned PDF for{' '}
                  {outputMode === 'create_table' ? 'Table Parsing' : 'Text Extraction'}
                </h3>
                <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Embedded text layers are extracted immediately via PDF.js. Scanned pages are rendered at 2.25× with grayscale/contrast normalization and processed through a local Tesseract WebAssembly OCR worker with thumbnails and real diagnostics.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleFileInputChange}
                  className="hidden"
                />

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <Upload className="h-4 w-4" />
                    Select PDF File
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputMode('cv_form')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ClipboardList className="h-4 w-4" />
                    Back to Fixed CV Form
                  </button>
                </div>

                <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                  Or drag and drop a <span className="font-semibold">.pdf</span> file anywhere in this box
                </p>

                <div className="mt-6 grid w-full grid-cols-1 gap-2.5 border-t border-slate-100 pt-5 text-left text-[11px] text-slate-600 sm:grid-cols-2 dark:border-slate-800 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => setOutputMode('extract_text')}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      outputMode === 'extract_text'
                        ? 'border-[#0F172A] bg-[#0F172A]/5 dark:border-indigo-500 dark:bg-indigo-950/40'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60'
                    }`}
                  >
                    <p className="font-bold text-slate-900 dark:text-slate-100">Extract Text</p>
                    <p className="mt-0.5">
                      Full text &amp; scanned OCR viewer with thumbnails, Copy All, .txt export, and white printouts.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputMode('create_table')}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      outputMode === 'create_table'
                        ? 'border-[#0F172A] bg-[#0F172A]/5 dark:border-indigo-500 dark:bg-indigo-950/40'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60'
                    }`}
                  >
                    <p className="font-bold text-slate-900 dark:text-slate-100">Table Builder</p>
                    <p className="mt-0.5">
                      Auto-parses PDF data into editable rows &amp; columns with search, CSV/Excel (.xlsx) export, and Print.
                    </p>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Inspecting PDF (Extract Text / Table Builder tools) */}
          {!isFormMode && status === 'inspecting' && (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
              <p className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                Inspecting PDF document...
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{fileName}</p>
            </div>
          )}

          {/* Pre-Extraction Setup Screen (Extract Text / Table Builder tools) */}
          {!isFormMode && status === 'ready' && (
            <div className="flex flex-1 items-center justify-center overflow-y-auto p-4 sm:p-6">
              <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A]/10 text-[#0F172A] dark:bg-indigo-500/15 dark:text-indigo-300">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">
                        {fileName}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        <strong className="tabular-nums text-slate-900 dark:text-slate-100">
                          {totalPages}
                        </strong>{' '}
                        {totalPages === 1 ? 'page' : 'pages'} detected
                        {fileSize > 0 ? ` · ${formatStorageSize(fileSize)}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Step 1: Pre-Upload Choice Buttons (Extract Text / Create Table) */}
                <div className="mt-5">
                  <label className="block text-xs font-bold uppercase tracking-wide text-[#0F172A] dark:text-slate-100">
                    1. Choose PDF Output Mode
                  </label>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Pick raw text or table view — or switch back to the fixed CV Form anytime without re-uploading.
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(
                      [
                        {
                          value: 'extract_text' as const,
                          title: 'Extract Text',
                          desc: 'Page-by-page text & OCR viewer with Copy All, Download .txt, and crisp white Print.',
                          Icon: FileText,
                        },
                        {
                          value: 'create_table' as const,
                          title: 'Table Builder',
                          desc: 'Automatically parses text into editable columns & rows with search, CSV/Excel (.xlsx), and Print.',
                          Icon: Table2,
                        },
                      ]
                    ).map((opt) => {
                      const active = outputMode === opt.value;
                      const Icon = opt.Icon;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setOutputMode(opt.value)}
                          className={`group flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                            active
                              ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-sm dark:border-indigo-500 dark:bg-indigo-600'
                              : 'border-slate-200 bg-slate-50/60 text-slate-900 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:hover:border-slate-500 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                              active
                                ? 'bg-white/15 text-white'
                                : 'bg-[#0F172A]/10 text-[#0F172A] dark:bg-indigo-500/20 dark:text-indigo-300'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <p className="mt-2.5 text-xs font-bold">{opt.title}</p>
                          <p
                            className={`mt-1 text-[11px] leading-snug ${
                              active ? 'text-slate-200' : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Extraction Mode Selector */}
                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                    2. Extraction Mode
                  </label>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          value: 'auto',
                          title: 'Auto (Text + OCR for Scans)',
                          desc: 'Reads embedded text first; renders & runs OCR on scanned/empty pages.',
                        },
                        {
                          value: 'force_ocr',
                          title: 'Force OCR (All Pages)',
                          desc: 'Renders every page at 2.25× (grayscale/contrast) and runs OCR.',
                        },
                        {
                          value: 'text_only',
                          title: 'Text Layer Only (Fast)',
                          desc: 'Reads embedded PDF text only without launching OCR worker.',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = extractionMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setExtractionMode(opt.value)}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-[#0F172A] bg-[#0F172A]/5 ring-1 ring-[#0F172A] dark:border-indigo-500 dark:bg-indigo-950/40 dark:ring-indigo-500'
                              : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/50 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {opt.title}
                          </p>
                          <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Page Range Selector & OCR Language */}
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="pdf-page-range-select"
                      className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
                    >
                      Page Range / Count
                    </label>
                    <select
                      id="pdf-page-range-select"
                      value={rangePreset}
                      onChange={(e) => setRangePreset(e.target.value as PdfPageRangePreset)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="all">All Pages (1–{totalPages})</option>
                      {totalPages >= 10 && <option value="1-10">Pages 1–10</option>}
                      {totalPages >= 25 && <option value="1-25">Pages 1–25</option>}
                      {totalPages >= 50 && <option value="1-50">Pages 1–50</option>}
                      <option value="custom">Custom Range (e.g., 1-40)</option>
                    </select>

                    {rangePreset === 'custom' && (
                      <input
                        type="text"
                        value={customRangeInput}
                        onChange={(e) => setCustomRangeInput(e.target.value)}
                        placeholder={`e.g., 1-25 or 1, 5, 10-20 (max ${totalPages})`}
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    )}

                    {selection.error ? (
                      <p className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {selection.error}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                          {selection.pages.length}
                        </strong>{' '}
                        {selection.pages.length === 1 ? 'page' : 'pages'} selected
                      </p>
                    )}
                  </div>

                  {extractionMode !== 'text_only' && (
                    <div>
                      <label
                        htmlFor="pdf-ocr-lang-select"
                        className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300"
                      >
                        OCR Language
                      </label>
                      <select
                        id="pdf-ocr-lang-select"
                        value={ocrLanguage}
                        onChange={(e) => setOcrLanguage(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {OCR_LANGUAGE_OPTIONS.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Worker &amp; WASM core load locally from <span className="font-semibold">/tesseract/</span>.
                      </p>
                    </div>
                  )}
                </div>

                {/* Large OCR Advisory */}
                {extractionMode !== 'text_only' && selection.pages.length > 50 && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      You selected <strong>{selection.pages.length} pages</strong> with OCR enabled.
                      Run <strong>Test OCR on Page 1</strong> first to verify speed and accuracy, then
                      use Pause/Resume or a page range for large 300–500+ page scans.
                    </span>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleTestOcrPage1}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    Test OCR on Page 1
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={resetState}
                      className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Change PDF
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(selection.error) || selection.pages.length === 0}
                      onClick={handleStartExtraction}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      {outputMode === 'create_table' ? (
                        <Table2 className="h-4 w-4" />
                      ) : (
                        <ScanText className="h-4 w-4" />
                      )}
                      {outputMode === 'create_table' ? 'Generate Table' : 'Extract Text'} (
                      {selection.pages.length}{' '}
                      {selection.pages.length === 1 ? 'Page' : 'Pages'})
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Password Required */}
          {status === 'password_required' && (
            <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
              <form
                onSubmit={handlePasswordSubmit}
                className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Password-Protected PDF
                    </h3>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{fileName}</p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                  Enter the document password to unlock and extract its text locally in your browser.
                </p>
                {passwordError && (
                  <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                    {passwordError}
                  </div>
                )}
                <input
                  type="password"
                  autoFocus
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  placeholder="Enter PDF password"
                  className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <div className="mt-4 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetState}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Choose Another File
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    Unlock PDF
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Error State (Extract Text / Table Builder tools) */}
          {!isFormMode && status === 'error' && (
            <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
              <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center dark:border-rose-900/70 dark:bg-slate-900">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                  Could Not Process PDF
                </h3>
                {fileName && (
                  <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                    {fileName}
                  </p>
                )}
                <p className="mt-2 text-xs leading-relaxed text-rose-700 dark:text-rose-300">
                  {errorMessage}
                </p>
                <button
                  type="button"
                  onClick={resetState}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Try Another PDF
                </button>
              </div>
            </div>
          )}

          {/* Extracting / Done / Cancelled View (Extract Text / Table Builder tools) */}
          {!isFormMode && (status === 'extracting' || hasOutput) && (
            <>
              <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-xs font-bold text-slate-900 sm:text-sm dark:text-slate-100">
                        {fileName || 'Document.pdf'}
                      </p>
                      {fileSize > 0 && (
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          ({formatStorageSize(fileSize)})
                        </span>
                      )}
                      {status === 'cancelled' && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Cancelled ({processedCount} / {selectedCount} processed)
                        </span>
                      )}
                    </div>

                    {/* Interactive Status Filter Chips */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className={`tabular-nums rounded-md px-2 py-0.5 font-semibold transition-colors ${
                          statusFilter === 'all'
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        All ({extractedPages.length})
                      </button>
                      {stats.textLayer > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStatusFilter((prev) =>
                              prev === 'text_layer' ? 'all' : 'text_layer',
                            )
                          }
                          className={`tabular-nums rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                            statusFilter === 'text_layer'
                              ? 'border-emerald-600 bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
                          }`}
                        >
                          Text Layer ({stats.textLayer})
                        </button>
                      )}
                      {stats.ocr > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStatusFilter((prev) => (prev === 'ocr' ? 'all' : 'ocr'))
                          }
                          className={`tabular-nums rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                            statusFilter === 'ocr'
                              ? 'border-indigo-600 bg-indigo-100 text-indigo-900 dark:bg-indigo-900/60 dark:text-indigo-100'
                              : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:text-indigo-300'
                          }`}
                        >
                          OCR ({stats.ocr})
                        </button>
                      )}
                      {stats.renderFailed > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStatusFilter((prev) =>
                              prev === 'render_failed' ? 'all' : 'render_failed',
                            )
                          }
                          className={`tabular-nums inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                            statusFilter === 'render_failed'
                              ? 'border-orange-600 bg-orange-100 text-orange-900 dark:bg-orange-900/60 dark:text-orange-100'
                              : 'border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100 dark:border-orange-800/80 dark:bg-orange-950/50 dark:text-orange-300'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          Render Failed ({stats.renderFailed})
                        </button>
                      )}
                      {stats.ocrBlank > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStatusFilter((prev) => (prev === 'ocr_blank' ? 'all' : 'ocr_blank'))
                          }
                          className={`tabular-nums rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                            statusFilter === 'ocr_blank'
                              ? 'border-slate-600 bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100'
                              : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          Blank After OCR ({stats.ocrBlank})
                        </button>
                      )}
                      {stats.ocrFailed > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStatusFilter((prev) =>
                              prev === 'ocr_failed' ? 'all' : 'ocr_failed',
                            )
                          }
                          className={`tabular-nums inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                            statusFilter === 'ocr_failed'
                              ? 'border-rose-600 bg-rose-100 text-rose-900 dark:bg-rose-900/60 dark:text-rose-100'
                              : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-300'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          OCR Failed ({stats.ocrFailed})
                        </button>
                      )}
                      {stats.skippedScan > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStatusFilter((prev) =>
                              prev === 'skipped_scan' ? 'all' : 'skipped_scan',
                            )
                          }
                          className={`tabular-nums rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                            statusFilter === 'skipped_scan'
                              ? 'border-amber-600 bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-100'
                              : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}
                        >
                          OCR Skipped ({stats.skippedScan})
                        </button>
                      )}
                      <span className="tabular-nums text-slate-600 dark:text-slate-400">
                        <strong className="text-slate-900 dark:text-slate-100">
                          {stats.totalWords.toLocaleString()}
                        </strong>{' '}
                        words
                      </span>
                      {elapsedMs > 0 && (
                        <span className="tabular-nums">Elapsed: {formatDuration(elapsedMs)}</span>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {status === 'extracting' ? (
                      <>
                        <button
                          type="button"
                          onClick={handleTogglePause}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                        >
                          {isPaused ? (
                            <>
                              <Play className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              Resume
                            </>
                          ) : (
                            <>
                              <Pause className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                              Pause
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelExtraction}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                        >
                          <StopCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        {stats.ocrFailed + stats.renderFailed > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const retryNums = extractedPages
                                .filter(
                                  (p) =>
                                    p.pageStatus === 'ocr_failed' ||
                                    p.pageStatus === 'render_failed',
                                )
                                .map((p) => p.pageNumber);
                              void runExtraction(
                                retryNums,
                                'force_ocr',
                                'Retrying failed / blank pages',
                              );
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Retry Failed ({stats.ocrFailed + stats.renderFailed})</span>
                          </button>
                        )}
                        {totalPages > 0 && (
                          <button
                            type="button"
                            onClick={handleTestOcrPage1}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
                          >
                            <FlaskConical className="h-3.5 w-3.5" />
                            <span>Test OCR Page 1</span>
                          </button>
                        )}
                        {totalPages > 0 && (
                          <button
                            type="button"
                            onClick={() => setStatus('ready')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <ScanText className="h-3.5 w-3.5" />
                            <span>Options / Range</span>
                          </button>
                        )}
                        {outputMode === 'extract_text' && (
                          <>
                            <button
                              type="button"
                              onClick={handleCopyAll}
                              disabled={!hasOutput}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              {copiedAll ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy All</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={handleDownloadTxt}
                              disabled={!hasOutput}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Download .txt</span>
                            </button>
                            <button
                              type="button"
                              onClick={handlePrintText}
                              disabled={!hasOutput || printingActive}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Print Text</span>
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Live OCR Diagnostic Line */}
                {engineDiagnostic && (
                  <div
                    className={`mt-2.5 flex items-start gap-2 rounded-lg border px-3 py-1.5 text-[11px] leading-snug ${
                      engineDiagnosticKind === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200'
                        : engineDiagnosticKind === 'ok'
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                    }`}
                  >
                    {engineDiagnosticKind === 'error' ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : engineDiagnosticKind === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ScanText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="break-words">{engineDiagnostic}</span>
                  </div>
                )}

                {/* Live Progress Bar */}
                {status === 'extracting' && (
                  <div className="mt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        {isPaused ? (
                          <Pause className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
                        )}
                        <span>
                          {stageLabel || `Processing PDF page ${currentPageNum}...`}
                          {ocrSubProgress !== null && !isPaused ? ` (${ocrSubProgress}%)` : ''}
                        </span>
                      </span>
                      <span className="tabular-nums">
                        {processedCount} / {selectedCount} ({progressPct}%)
                        {estimatedRemainingMs !== null && !isPaused
                          ? ` · ~${formatDuration(estimatedRemainingMs)} left`
                          : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-out ${
                          isPaused
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : 'bg-indigo-600 dark:bg-indigo-500'
                        }`}
                        style={{
                          transform: `scaleX(${Math.max(0.02, progressPct / 100)})`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Mode-Specific Output Body */}
              {outputMode === 'create_table' ? (
                <PdfTableOutputView
                  fileName={fileName}
                  totalPages={extractedPages.length || totalPages}
                  initialTable={tableMeta}
                  headers={tableHeaders}
                  rows={tableRows}
                  onChangeTable={(nextHeaders, nextRows) => {
                    setTableHeaders(nextHeaders);
                    setTableRows(nextRows);
                    setTableDirty(true);
                  }}
                  onResetFromPdf={rebuildTableFromPdf}
                  isExtracting={status === 'extracting'}
                />
              ) : (
                <>
              {/* Search, Jump & View Mode Toolbar */}
              {hasOutput && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-4 py-2 sm:px-6 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search inside extracted text..."
                        className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setMatchingOnly(false);
                          }}
                          aria-label="Clear search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {trimmedQuery && (
                      <>
                        <span className="tabular-nums text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {searchMetrics.totalMatches.toLocaleString()} match
                          {searchMetrics.totalMatches === 1 ? '' : 'es'} across{' '}
                          {searchMetrics.matchingPages} page
                          {searchMetrics.matchingPages === 1 ? '' : 's'}
                        </span>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={matchingOnly}
                            onChange={(e) => setMatchingOnly(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          Matching pages only
                        </label>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <form onSubmit={handleJumpToPage} className="inline-flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        max={totalPages || 1}
                        value={jumpInput}
                        onChange={(e) => setJumpInput(e.target.value)}
                        placeholder="Page #"
                        aria-label="Jump to page number"
                        className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        Go
                      </button>
                    </form>

                    <select
                      value={viewMode}
                      onChange={(e) => setViewMode(e.target.value as 'paginated' | 'all')}
                      aria-label="Page display mode"
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <option value="paginated">Paginated ({PAGES_PER_VIEW}/view)</option>
                      <option value="all">All Pages ({filteredPages.length})</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Extracted Pages List */}
              <div
                ref={scrollContainerRef}
                className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
              >
                {!hasOutput && status === 'extracting' && (
                  <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
                    <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {stageLabel || 'Processing first page...'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      First-time OCR downloads the language model once and then processes subsequent pages much faster.
                    </p>
                  </div>
                )}

                {hasOutput && filteredPages.length === 0 && (
                  <div className="flex h-full flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                    <Search className="h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      No pages match the active filter
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMatchingOnly(false);
                        setStatusFilter('all');
                        setSearchQuery('');
                      }}
                      className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Clear Filters
                    </button>
                  </div>
                )}

                {hasOutput && visiblePages.length > 0 && (
                  <div className="space-y-4">
                    {visiblePages.map((page) => {
                      const pageMatchCount = searchMetrics.matchCounts.get(page.pageNumber) ?? 0;
                      const badgeLabel = getPageStatusLabel(page.pageStatus);
                      const cardBorder =
                        page.pageStatus === 'ocr_failed'
                          ? 'border-rose-300 dark:border-rose-800/80'
                          : page.pageStatus === 'render_failed'
                            ? 'border-orange-300 dark:border-orange-800/80'
                            : page.pageStatus === 'skipped_scan'
                              ? 'border-amber-300 dark:border-amber-800/80'
                              : page.pageStatus === 'ocr'
                                ? 'border-indigo-200 dark:border-indigo-800/80'
                                : 'border-slate-200 dark:border-slate-800';
                      const headerBg =
                        page.pageStatus === 'ocr_failed'
                          ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/35'
                          : page.pageStatus === 'render_failed'
                            ? 'border-orange-200 bg-orange-50/70 dark:border-orange-900/60 dark:bg-orange-950/35'
                            : page.pageStatus === 'skipped_scan'
                              ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/35'
                              : page.pageStatus === 'ocr'
                                ? 'border-indigo-100 bg-indigo-50/60 dark:border-indigo-900/60 dark:bg-indigo-950/35'
                                : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60';
                      const badgeStyle =
                        page.pageStatus === 'ocr_failed'
                          ? 'border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-700 dark:bg-rose-900/70 dark:text-rose-100'
                          : page.pageStatus === 'render_failed'
                            ? 'border-orange-300 bg-orange-100 text-orange-900 dark:border-orange-700 dark:bg-orange-900/70 dark:text-orange-100'
                            : page.pageStatus === 'skipped_scan'
                              ? 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-900/70 dark:text-amber-100'
                              : page.pageStatus === 'ocr'
                                ? 'border-indigo-300 bg-indigo-100 text-indigo-900 dark:border-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-100'
                                : page.pageStatus === 'ocr_blank'
                                  ? 'border-slate-300 bg-slate-200 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                                  : 'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-100';

                      return (
                        <article
                          key={page.pageNumber}
                          id={`pdf-extracted-page-${page.pageNumber}`}
                          className={`nexops-cv-card overflow-hidden rounded-xl border bg-white dark:bg-slate-900 ${cardBorder}`}
                        >
                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 ${headerBg}`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold tracking-wide text-[#0F172A] dark:text-slate-100">
                                Page {page.pageNumber}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                              >
                                {page.pageStatus === 'ocr' && <ScanText className="h-3 w-3" />}
                                {(page.pageStatus === 'ocr_failed' ||
                                  page.pageStatus === 'render_failed') && (
                                  <AlertTriangle className="h-3 w-3" />
                                )}
                                {badgeLabel}
                                {page.pageStatus === 'ocr' &&
                                typeof page.ocrConfidence === 'number'
                                  ? ` · ${page.ocrConfidence}%`
                                  : ''}
                              </span>
                              {page.wordCount > 0 && (
                                <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                                  {page.wordCount.toLocaleString()} words
                                </span>
                              )}
                              {page.canvasSize && (
                                <span className="hidden text-[10px] text-slate-500 sm:inline dark:text-slate-400">
                                  {page.canvasSize}
                                </span>
                              )}
                              {trimmedQuery && pageMatchCount > 0 && (
                                <span className="tabular-nums rounded-md bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 dark:bg-amber-400/90">
                                  {pageMatchCount} match{pageMatchCount === 1 ? '' : 'es'}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => void handleCopySinglePage(page)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              {copiedPageNum === page.pageNumber ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>

                          <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start">
                            {page.thumbnailUrl && (
                              <div className="shrink-0">
                                <img
                                  src={page.thumbnailUrl}
                                  alt={`Rendered preview of page ${page.pageNumber}`}
                                  className="h-auto w-24 rounded-md border border-slate-300 bg-white object-contain shadow-xs sm:w-28 dark:border-slate-700"
                                />
                                {page.renderMethod && (
                                  <p className="mt-1 text-center text-[10px] text-slate-500 dark:text-slate-400">
                                    {page.renderMethod}
                                  </p>
                                )}
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              {page.text.trim().length === 0 ? (
                                <p
                                  className={`text-xs leading-relaxed ${
                                    page.pageStatus === 'ocr_failed'
                                      ? 'font-medium text-rose-700 dark:text-rose-300'
                                      : page.pageStatus === 'render_failed'
                                        ? 'font-medium text-orange-800 dark:text-orange-300'
                                        : page.pageStatus === 'skipped_scan'
                                          ? 'font-medium text-amber-800 dark:text-amber-300'
                                          : 'italic text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {formatPageBody(page)}
                                </p>
                              ) : (
                                <>
                                  <pre className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-800 sm:text-[13px] dark:text-slate-200">
                                    {renderHighlightedText(page.text, searchQuery)}
                                  </pre>
                                  {(page.pageStatus === 'ocr_failed' ||
                                    page.pageStatus === 'render_failed') &&
                                    page.diagnostic && (
                                      <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                                        {page.diagnostic}
                                      </p>
                                    )}
                                </>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Pagination Footer */}
              {hasOutput && viewMode === 'paginated' && filteredPages.length > PAGES_PER_VIEW && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2.5 text-xs sm:px-6 dark:border-slate-800 dark:bg-slate-900">
                  <span className="tabular-nums text-slate-600 dark:text-slate-400">
                    Showing PDF pages{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {visiblePages[0]?.pageNumber ?? 0}–
                      {visiblePages[visiblePages.length - 1]?.pageNumber ?? 0}
                    </strong>{' '}
                    ({filteredPages.length} total in view)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeViewerPage <= 1}
                      onClick={() => {
                        setViewerPage((p) => Math.max(1, p - 1));
                        scrollContainerRef.current?.scrollTo({ top: 0 });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </button>
                    <span className="tabular-nums px-2 font-semibold text-slate-700 dark:text-slate-300">
                      Set {safeViewerPage} / {totalViewerPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeViewerPage >= totalViewerPages}
                      onClick={() => {
                        setViewerPage((p) => Math.min(totalViewerPages, p + 1));
                        scrollContainerRef.current?.scrollTo({ top: 0 });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
                </>
              )}
            </>
          )}
          </div>
        </div>
      </div>

      {/* Docked Bottom-Right Minimized Bar Chip (preserves OCR, extracted text & form values) */}
      {isMinimized &&
        createPortal(
          <div
            className="no-print fixed bottom-4 right-4 z-[85] w-[min(92vw,390px)] overflow-hidden rounded-xl border border-slate-700 bg-[#0F172A] text-white shadow-2xl"
            role="region"
            aria-label="Minimized Document Vault Forms Hub"
          >
            <div className="flex items-center gap-2.5 px-3 py-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sky-300">
                {status === 'extracting' || status === 'inspecting' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ScanText className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-white">
                  {activeWorkspaceLabel}
                </p>
                <p className="truncate text-[10.5px] text-slate-300">
                  {status === 'extracting'
                    ? `${isPaused ? 'Paused' : 'Processing'} ${processedCount}/${selectedCount} (${progressPct}%)`
                    : fileName
                      ? fileName
                      : 'No PDF loaded · Ready'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleRestoreFromMinimized}
                  aria-label="Restore workspace"
                  title="Restore"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/25"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Restore</span>
                </button>
                {onClose && (
                  <button
                    type="button"
                    onClick={handleCloseWorkspace}
                    aria-label="Close minimized workspace"
                    title="Close"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-rose-600 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            {status === 'extracting' && (
              <div className="h-1 w-full bg-white/10">
                <div
                  className={`h-full origin-left transition-transform duration-150 ${
                    isPaused ? 'bg-amber-400' : 'bg-sky-400'
                  }`}
                  style={{ transform: `scaleX(${Math.max(0.02, progressPct / 100)})` }}
                />
              </div>
            )}
          </div>,
          document.body,
        )}

      {/* Dedicated Crisp White Print Sheet Portal */}
      {printingActive &&
        createPortal(
          <div className="pdf-extracted-print-root hidden">
            <div id="pdf-extracted-print-sheet" className="bg-white text-slate-900">
              <header className="mb-4 border-b-2 border-[#0F172A] pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      NexOps Enterprise Hub · Extracted PDF Text
                    </p>
                    <h1 className="mt-0.5 text-lg font-bold text-[#0F172A]">
                      {fileName || 'Extracted PDF Document'}
                    </h1>
                  </div>
                  <div className="text-right text-[10px] text-slate-600">
                    <p>https://nexops-enterprise-hub.vercel.app</p>
                    <p>{new Date().toLocaleString()}</p>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-slate-700">
                  {isFilteredPrint ? 'Filtered Pages Printed' : 'Total Pages Printed'}:{' '}
                  <strong>{printPages.length}</strong>
                  {totalPages > printPages.length ? ` of ${totalPages}` : ''} · Text Layer:{' '}
                  <strong>{printPages.filter((p) => p.pageStatus === 'text_layer').length}</strong>{' '}
                  · OCR: <strong>{printPages.filter((p) => p.pageStatus === 'ocr').length}</strong>{' '}
                  · Render Failed:{' '}
                  <strong>
                    {printPages.filter((p) => p.pageStatus === 'render_failed').length}
                  </strong>{' '}
                  · OCR Failed:{' '}
                  <strong>{printPages.filter((p) => p.pageStatus === 'ocr_failed').length}</strong>
                  {isFilteredPrint && trimmedQuery ? ` · Search filter: "${trimmedQuery}"` : ''}
                </p>
              </header>

              <div className="space-y-4">
                {printPages.map((page) => (
                  <section key={`print-page-${page.pageNumber}`} className="pdf-print-page-block">
                    <h2 className="border-b border-slate-300 pb-1 text-xs font-bold text-[#0F172A]">
                      {formatPageHeader(page)}
                    </h2>
                    {page.text.trim().length === 0 ? (
                      <p className="mt-1.5 text-[11px] italic text-slate-700">
                        {formatPageBody(page)}
                      </p>
                    ) : (
                      <pre className="mt-1.5 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-[#111827]">
                        {page.text}
                      </pre>
                    )}
                  </section>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
