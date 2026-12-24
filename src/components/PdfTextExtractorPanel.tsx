import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Loader2,
  Lock,
  Pause,
  Play,
  Printer,
  RotateCcw,
  ScanText,
  Search,
  StopCircle,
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
import { copyTextToClipboard, formatStorageSize } from '../utils/storage';

// Configure local bundled pdf.js worker (no external CDN dependency)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const TEXT_ONLY_BATCH_SIZE = 10;
const OCR_BATCH_SIZE = 4;
const PAGES_PER_VIEW = 25;
const MAX_HIGHLIGHTS_PER_PAGE = 250;
const OCR_TEXT_THRESHOLD = 20; // Min non-whitespace chars to treat page as having a usable text layer
const MAX_OCR_CANVAS_DIM = 2200;
const DEFAULT_OCR_SCALE = 2.0;

const NO_TEXT_MARKER = '[No text detected on this page]';
const SCANNED_SKIPPED_MARKER =
  '[No embedded text layer detected — switch to Auto (Text + OCR) or Force OCR to extract text]';

export type PdfExtractionMode = 'auto' | 'force_ocr' | 'text_only';
export type PdfPageRangePreset = 'all' | '1-10' | '1-25' | '1-50' | 'custom';

export interface PdfExtractorInitialSource {
  fileName: string;
  url: string;
}

interface PdfTextExtractorPanelProps {
  variant?: 'page' | 'modal';
  initialSource?: PdfExtractorInitialSource | null;
  onClose?: () => void;
}

interface ExtractedPageRecord {
  pageNumber: number;
  text: string;
  wordCount: number;
  charCount: number;
  isOcr: boolean;
  isBlank: boolean;
  isSkippedScan: boolean;
  ocrConfidence?: number;
  ocrError?: string;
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

function formatPageHeader(page: ExtractedPageRecord): string {
  return page.isOcr ? `--- Page ${page.pageNumber} [OCR] ---` : `--- Page ${page.pageNumber} ---`;
}

function formatPageBody(page: ExtractedPageRecord): string {
  if (page.text.trim().length > 0) return page.text;
  if (page.ocrError) return `[OCR unavailable: ${page.ocrError}]`;
  if (page.isSkippedScan) return SCANNED_SKIPPED_MARKER;
  return NO_TEXT_MARKER;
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
      const clampedEnd = Math.min(end, totalPages);
      const clampedStart = Math.min(start, totalPages);
      if (start > totalPages) {
        return {
          pages: [],
          error: `Page ${start} exceeds this document's total (${totalPages} pages).`,
        };
      }
      for (let p = clampedStart; p <= clampedEnd; p += 1) {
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
    case 'all': {
      const pages: number[] = [];
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
      return { pages, error: null };
    }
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

async function renderPdfPageToCanvas(page: pdfjsLib.PDFPageProxy): Promise<HTMLCanvasElement> {
  const baseViewport = page.getViewport({ scale: 1.0 });
  const maxDim = Math.max(baseViewport.width, baseViewport.height, 1);
  const clampedScale = Math.min(DEFAULT_OCR_SCALE, MAX_OCR_CANVAS_DIM / maxDim);
  const scale = Math.max(1.0, clampedScale);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const context = canvas.getContext('2d', { alpha: false });
  if (!context) {
    throw new Error('Could not initialize canvas for OCR rendering.');
  }

  // Crisp white background improves OCR accuracy on transparent PDF layers
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: context,
    viewport,
  }).promise;

  return canvas;
}

export function PdfTextExtractorPanel({
  variant = 'page',
  initialSource,
  onClose,
}: PdfTextExtractorPanelProps) {
  const [status, setStatus] = useState<ExtractorStatus>('idle');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [totalPages, setTotalPages] = useState(0);

  // Pre-extraction configuration
  const [extractionMode, setExtractionMode] = useState<PdfExtractionMode>('auto');
  const [ocrLanguage, setOcrLanguage] = useState('eng');
  const [rangePreset, setRangePreset] = useState<PdfPageRangePreset>('all');
  const [customRangeInput, setCustomRangeInput] = useState('1-25');

  // Extraction progress
  const [selectedCount, setSelectedCount] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [currentPageNum, setCurrentPageNum] = useState(0);
  const [stageLabel, setStageLabel] = useState('');
  const [ocrSubProgress, setOcrSubProgress] = useState<number | null>(null);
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
  const [ocrOnly, setOcrOnly] = useState(false);
  const [skippedOnly, setSkippedOnly] = useState(false);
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
    setStatus('idle');
    setFileName('');
    setFileSize(0);
    setTotalPages(0);
    setRangePreset('all');
    setCustomRangeInput('1-25');
    setSelectedCount(0);
    setProcessedCount(0);
    setCurrentPageNum(0);
    setStageLabel('');
    setOcrSubProgress(null);
    setExtractedPages([]);
    setElapsedMs(0);
    setErrorMessage('');
    setPasswordInput('');
    setPasswordError('');
    setSearchQuery('');
    setMatchingOnly(false);
    setOcrOnly(false);
    setSkippedOnly(false);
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
    async (buffer: ArrayBuffer, name: string, size: number, password?: string) => {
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
      setExtractedPages([]);
      setErrorMessage('');
      setPasswordError('');
      setStatus('inspecting');

      let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
      try {
        const dataCopy = new Uint8Array(buffer.slice(0));
        loadingTask = pdfjsLib.getDocument({
          data: dataCopy,
          password: password || undefined,
          useSystemFonts: true,
          disableFontFace: true,
        });
        activeLoadingTaskRef.current = loadingTask;
        const pdfDoc = await loadingTask.promise;
        if (cancelRef.current) return;

        unlockedPasswordRef.current = password || undefined;
        const numPages = pdfDoc.numPages;
        setTotalPages(numPages);
        setRangePreset(numPages > 50 ? '1-25' : 'all');
        setCustomRangeInput(`1-${Math.min(25, numPages)}`);
        setStatus('ready');
      } catch (err) {
        if (cancelRef.current) return;
        const errorObj = err as { name?: string; code?: number; message?: string };
        if (errorObj?.name === 'PasswordException') {
          setStatus('password_required');
          if (errorObj.code === 2) {
            setPasswordError('Incorrect PDF password. Please try again.');
          } else {
            setPasswordError('');
          }
          return;
        }
        setStatus('error');
        setErrorMessage(
          errorObj?.message ||
            'Unable to open this PDF file. Please verify it is a valid, uncorrupted PDF document.',
        );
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

  const handleStartExtraction = useCallback(async () => {
    const buffer = sourceBufferRef.current;
    if (!buffer || selection.error || selection.pages.length === 0) return;

    const pagesToProcess = selection.pages;
    const activeMode = extractionMode;
    const activeLang = ocrLanguage;

    cancelRef.current = false;
    pausedRef.current = false;
    setIsPaused(false);
    setSelectedCount(pagesToProcess.length);
    setProcessedCount(0);
    setCurrentPageNum(pagesToProcess[0]);
    setStageLabel('Opening document...');
    setOcrSubProgress(null);
    setExtractedPages([]);
    setSearchQuery('');
    setMatchingOnly(false);
    setOcrOnly(false);
    setSkippedOnly(false);
    setViewerPage(1);
    setCopiedAll(false);
    setCopiedPageNum(null);
    setErrorMessage('');
    startTimeRef.current = performance.now();
    setElapsedMs(0);
    setStatus('extracting');

    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let ocrWorker: TesseractWorker | null = null;
    let ocrInitError: string | null = null;

    const ensureOcrWorker = async (): Promise<TesseractWorker> => {
      if (ocrWorker) return ocrWorker;
      if (ocrInitError) throw new Error(ocrInitError);

      setStageLabel(`Loading OCR engine (${activeLang})...`);
      setOcrSubProgress(0);
      try {
        const worker = await createWorker(activeLang, 1, {
          logger: (msg) => {
            if (cancelRef.current) return;
            if (typeof msg.progress === 'number' && Number.isFinite(msg.progress)) {
              setOcrSubProgress(Math.round(msg.progress * 100));
            }
            if (msg.status === 'loading language traineddata') {
              setStageLabel(`Downloading OCR language (${activeLang})...`);
            } else if (msg.status === 'initializing api') {
              setStageLabel('Initializing OCR engine...');
            } else if (msg.status === 'recognizing text') {
              setStageLabel(`Running OCR on PDF page ${currentPageNumRef.current}...`);
            }
          },
        });
        if (cancelRef.current) {
          await worker.terminate().catch(() => {});
          throw new Error('Cancelled');
        }
        ocrWorker = worker;
        activeOcrWorkerRef.current = worker;
        return worker;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to initialize client-side OCR engine (check internet access for first-time language download).';
        ocrInitError = message;
        throw new Error(message);
      }
    };

    try {
      const dataCopy = new Uint8Array(buffer.slice(0));
      loadingTask = pdfjsLib.getDocument({
        data: dataCopy,
        password: unlockedPasswordRef.current,
        useSystemFonts: true,
        disableFontFace: true,
      });
      activeLoadingTaskRef.current = loadingTask;
      const pdfDoc = await loadingTask.promise;
      if (cancelRef.current) {
        setStatus('cancelled');
        return;
      }

      const accumulated: ExtractedPageRecord[] = [];
      const batchFlushSize = activeMode === 'text_only' ? TEXT_ONLY_BATCH_SIZE : OCR_BATCH_SIZE;
      let pendingBatch: ExtractedPageRecord[] = [];

      for (let idx = 0; idx < pagesToProcess.length; idx += 1) {
        await waitWhilePaused();
        if (cancelRef.current) break;

        const pageNum = pagesToProcess[idx];
        currentPageNumRef.current = pageNum;
        setCurrentPageNum(pageNum);
        setOcrSubProgress(null);

        let page: pdfjsLib.PDFPageProxy | null = null;
        let record: ExtractedPageRecord;

        try {
          page = await pdfDoc.getPage(pageNum);

          let embeddedText = '';
          if (activeMode !== 'force_ocr') {
            setStageLabel(`Reading text layer on page ${pageNum}...`);
            try {
              const content = await page.getTextContent();
              embeddedText = extractReadablePageText(content.items);
            } catch {
              embeddedText = '';
            }
          }

          const hasUsableText = countNonWhitespace(embeddedText) >= OCR_TEXT_THRESHOLD;
          const needsOcr =
            activeMode === 'force_ocr' || (activeMode === 'auto' && !hasUsableText);

          if (!needsOcr) {
            const isBlank = embeddedText.trim().length === 0;
            const isSkippedScan = activeMode === 'text_only' && !hasUsableText;
            record = {
              pageNumber: pageNum,
              text: embeddedText,
              wordCount: countWords(embeddedText),
              charCount: embeddedText.length,
              isOcr: false,
              isBlank: isBlank && !isSkippedScan,
              isSkippedScan,
            };
          } else {
            await waitWhilePaused();
            if (cancelRef.current) break;

            let canvas: HTMLCanvasElement | null = null;
            try {
              const worker = await ensureOcrWorker();
              if (cancelRef.current) break;

              setStageLabel(`Rendering page ${pageNum} for OCR...`);
              setOcrSubProgress(null);
              canvas = await renderPdfPageToCanvas(page);

              if (cancelRef.current) break;
              setStageLabel(`Running OCR on PDF page ${pageNum}...`);
              setOcrSubProgress(0);

              const ocrResult = await worker.recognize(canvas);
              const ocrText = (ocrResult.data.text || '').trim();
              const confidence =
                typeof ocrResult.data.confidence === 'number'
                  ? Math.round(ocrResult.data.confidence)
                  : undefined;

              // If Auto mode had a tiny snippet (<20 chars) and OCR found nothing, keep snippet
              const finalText = ocrText.length > 0 ? ocrText : embeddedText;
              record = {
                pageNumber: pageNum,
                text: finalText,
                wordCount: countWords(finalText),
                charCount: finalText.length,
                isOcr: true,
                isBlank: finalText.trim().length === 0,
                isSkippedScan: false,
                ocrConfidence: confidence,
              };
            } catch (ocrErr) {
              if (cancelRef.current) break;
              const errMsg =
                ocrErr instanceof Error ? ocrErr.message : 'OCR processing failed for this page.';
              record = {
                pageNumber: pageNum,
                text: embeddedText,
                wordCount: countWords(embeddedText),
                charCount: embeddedText.length,
                isOcr: false,
                isBlank: false,
                isSkippedScan: embeddedText.trim().length === 0,
                ocrError: errMsg,
              };
            } finally {
              if (canvas) {
                canvas.width = 0;
                canvas.height = 0;
                canvas = null;
              }
            }
          }
        } catch {
          record = {
            pageNumber: pageNum,
            text: '',
            wordCount: 0,
            charCount: 0,
            isOcr: false,
            isBlank: true,
            isSkippedScan: false,
          };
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

        // Flush immediately for OCR pages (so user sees each page right away) or in batches for fast text mode
        if (
          activeMode !== 'text_only' ||
          record.isOcr ||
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
        err instanceof Error ? err.message : 'An unexpected error occurred during extraction.',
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
  }, [selection, extractionMode, ocrLanguage, waitWhilePaused, releasePauseWaiter]);

  const currentPageNumRef = useRef<number>(0);

  const handleFile = useCallback(
    async (file: File) => {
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
        await inspectPdfBuffer(buffer, file.name, file.size);
      } catch (err) {
        setStatus('error');
        setFileName(file.name);
        setFileSize(file.size);
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to read the selected PDF file.',
        );
      }
    },
    [inspectPdfBuffer],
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
          err instanceof Error
            ? err.message
            : 'Unable to fetch this PDF from the Document Vault. Try uploading the file directly.',
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialSource, inspectPdfBuffer]);

  // Cleanup on unmount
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
    let textLayerPages = 0;
    let ocrPages = 0;
    let skippedScanPages = 0;
    let blankPages = 0;
    let ocrErrorPages = 0;
    let totalWords = 0;
    let totalChars = 0;
    for (const p of extractedPages) {
      if (p.isOcr) ocrPages += 1;
      else if (p.ocrError) ocrErrorPages += 1;
      else if (p.isSkippedScan) skippedScanPages += 1;
      else if (p.isBlank) blankPages += 1;
      else textLayerPages += 1;
      totalWords += p.wordCount;
      totalChars += p.charCount;
    }
    return {
      textLayerPages,
      ocrPages,
      skippedScanPages,
      blankPages,
      ocrErrorPages,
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
      if (ocrOnly && !p.isOcr) return false;
      if (skippedOnly && !p.isSkippedScan && !p.ocrError) return false;
      if (matchingOnly && lowerQuery && !searchMetrics.matchCounts.has(p.pageNumber)) {
        return false;
      }
      return true;
    });
  }, [extractedPages, ocrOnly, skippedOnly, matchingOnly, lowerQuery, searchMetrics]);

  const totalViewerPages = Math.max(1, Math.ceil(filteredPages.length / PAGES_PER_VIEW));
  const safeViewerPage = Math.min(Math.max(1, viewerPage), totalViewerPages);

  useEffect(() => {
    setViewerPage(1);
  }, [trimmedQuery, matchingOnly, ocrOnly, skippedOnly, viewMode]);

  const visiblePages = useMemo(() => {
    if (viewMode === 'all') return filteredPages;
    const start = (safeViewerPage - 1) * PAGES_PER_VIEW;
    return filteredPages.slice(start, start + PAGES_PER_VIEW);
  }, [filteredPages, viewMode, safeViewerPage]);

  const fullFormattedText = useMemo(() => {
    if (extractedPages.length === 0) return '';
    return extractedPages.map(formatPageBlockText).join('\n\n');
  }, [extractedPages]);

  const isFilteredPrint =
    ocrOnly ||
    skippedOnly ||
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
      `NexOps Enterprise Hub — Extracted PDF Text`,
      `Document: ${fileName || 'document.pdf'}`,
      `Mode: ${modeLabel}`,
      `Pages Extracted: ${extractedPages.length}${totalPages > extractedPages.length ? ` of ${totalPages}` : ''}`,
      `Text Layer Pages: ${stats.textLayerPages} | [OCR] Pages: ${stats.ocrPages} | Blank/Skipped: ${stats.blankPages + stats.skippedScanPages}`,
      `Total Words: ${stats.totalWords.toLocaleString()} | Characters: ${stats.totalChars.toLocaleString()}`,
      `Exported: ${new Date().toLocaleString()}`,
      `========================================================================`,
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
  const isBusy = status === 'inspecting' || status === 'extracting';
  const hasOutput = extractedPages.length > 0;
  const isModal = variant === 'modal';

  const containerClass = isModal
    ? 'flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900'
    : 'flex min-h-[calc(100vh-8.5rem)] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900';

  return (
    <>
      <div className={containerClass}>
        {/* Header Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#0F172A] px-4 py-3 text-white sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sky-300">
              <ScanText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-sm font-bold text-white sm:text-base">
                Upload PDF / Extract Text (Text Layer + Scanned OCR)
              </h2>
              <p className="truncate text-[11px] text-slate-300">
                Supports digital and scanned PDFs (300–500+ pages) with batched OCR, Pause/Resume, Cancel, Search &amp; Print
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {(hasOutput ||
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
                <span className="sm:hidden">New PDF</span>
              </button>
            )}
            {isModal && onClose && (
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                  void destroyActiveResources();
                  onClose();
                }}
                aria-label="Close PDF Text Extractor"
                className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* Main Body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
          {/* Idle Upload Dropzone */}
          {status === 'idle' && (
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
                  Upload a Normal or Scanned PDF
                </h3>
                <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Extracts embedded text via PDF.js and automatically runs client-side OCR (Tesseract WebAssembly) on scanned or image-based pages. Supports large files (300, 500+ pages) with range selection, Pause/Resume, and safe batching.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleFileInputChange}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Upload className="h-4 w-4" />
                  Select PDF File
                </button>

                <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                  Or drag and drop a <span className="font-semibold">.pdf</span> file anywhere in this box
                </p>

                <div className="mt-6 grid w-full grid-cols-1 gap-2.5 border-t border-slate-100 pt-5 text-left text-[11px] text-slate-600 sm:grid-cols-3 dark:border-slate-800 dark:text-slate-400">
                  <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                    <p className="font-bold text-slate-900 dark:text-slate-100">Auto Text + OCR</p>
                    <p className="mt-0.5">
                      Reads digital text fast and runs OCR automatically on scanned pages, marking them{' '}
                      <strong className="text-indigo-700 dark:text-indigo-300">[OCR]</strong>.
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                    <p className="font-bold text-slate-900 dark:text-slate-100">Large-PDF Controls</p>
                    <p className="mt-0.5">
                      Pick page ranges before starting, plus live progress, Pause/Resume, and Cancel.
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                    <p className="font-bold text-slate-900 dark:text-slate-100">Copy, .txt &amp; Print</p>
                    <p className="mt-0.5">
                      Search extracted text, copy all or per page, export .txt, or print crisp white pages.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Inspecting PDF structure */}
          {status === 'inspecting' && (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
              <p className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                Inspecting PDF document...
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{fileName}</p>
            </div>
          )}

          {/* Pre-Extraction Setup Screen (Mode + Page Range BEFORE starting OCR) */}
          {status === 'ready' && (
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

                {/* Extraction Mode Selector */}
                <div className="mt-5">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                    Extraction Mode
                  </label>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          value: 'auto',
                          title: 'Auto (Text + OCR for Scans)',
                          desc: 'Reads embedded text first; runs OCR automatically on scanned pages.',
                        },
                        {
                          value: 'force_ocr',
                          title: 'Force OCR (All Pages)',
                          desc: 'Renders every selected page and extracts text via Tesseract OCR.',
                        },
                        {
                          value: 'text_only',
                          title: 'Text Layer Only (Fast)',
                          desc: 'Skips OCR completely for instant extraction on digital PDFs.',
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
                        {selection.pages.length === 1 ? 'page' : 'pages'} selected for extraction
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
                        Runs locally in a WebAssembly worker — first OCR run downloads language data once.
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
                      Pages are processed safely in the background with Pause/Resume and Cancel, though
                      large scanned batches take longer. You can also test a smaller range first (such as
                      Pages 1–25).
                    </span>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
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
                    onClick={() => void handleStartExtraction()}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <ScanText className="h-4 w-4" />
                    Start Extraction ({selection.pages.length}{' '}
                    {selection.pages.length === 1 ? 'Page' : 'Pages'})
                  </button>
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

          {/* Error State */}
          {status === 'error' && (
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

          {/* Extracting / Done / Cancelled View */}
          {(status === 'extracting' || hasOutput) && (
            <>
              {/* Summary & Progress Header */}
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

                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="tabular-nums">
                        <strong className="text-slate-900 dark:text-slate-100">
                          {extractedPages.length}
                        </strong>
                        {selectedCount > 0 ? ` / ${selectedCount}` : ''} pages extracted
                      </span>
                      <span className="tabular-nums">
                        <strong className="text-emerald-700 dark:text-emerald-400">
                          {stats.textLayerPages}
                        </strong>{' '}
                        text layer
                      </span>
                      {stats.ocrPages > 0 && (
                        <button
                          type="button"
                          onClick={() => setOcrOnly((prev) => !prev)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                            ocrOnly
                              ? 'border-indigo-600 bg-indigo-100 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-900/60 dark:text-indigo-100'
                              : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300'
                          }`}
                        >
                          <ScanText className="h-3 w-3" />
                          <span className="tabular-nums">{stats.ocrPages} [OCR]</span>
                        </button>
                      )}
                      {stats.skippedScanPages + stats.ocrErrorPages > 0 && (
                        <button
                          type="button"
                          onClick={() => setSkippedOnly((prev) => !prev)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                            skippedOnly
                              ? 'border-amber-500 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-900/60 dark:text-amber-100'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
                          }`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          <span className="tabular-nums">
                            {stats.skippedScanPages + stats.ocrErrorPages} skipped / OCR note
                          </span>
                        </button>
                      )}
                      <span className="tabular-nums">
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
                        {totalPages > 0 && (
                          <button
                            type="button"
                            onClick={() => setStatus('ready')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <ScanText className="h-3.5 w-3.5" />
                            <span>Re-run / Change Range</span>
                          </button>
                        )}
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
                  </div>
                </div>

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

              {/* Search, Filter, Jump & View Mode Toolbar */}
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

              {/* Scrollable Extracted Pages */}
              <div
                ref={scrollContainerRef}
                className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
              >
                {!hasOutput && isBusy && (
                  <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
                    <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {stageLabel || 'Processing first page...'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Extracted pages will appear continuously as processing progresses.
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
                        setOcrOnly(false);
                        setSkippedOnly(false);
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
                      const isWarn = Boolean(page.ocrError) || page.isSkippedScan;
                      return (
                        <article
                          key={page.pageNumber}
                          id={`pdf-extracted-page-${page.pageNumber}`}
                          className={`nexops-cv-card overflow-hidden rounded-xl border bg-white dark:bg-slate-900 ${
                            isWarn
                              ? 'border-amber-300 dark:border-amber-800/80'
                              : page.isOcr
                                ? 'border-indigo-200 dark:border-indigo-800/80'
                                : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 ${
                              isWarn
                                ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/35'
                                : page.isOcr
                                  ? 'border-indigo-100 bg-indigo-50/60 dark:border-indigo-900/60 dark:bg-indigo-950/35'
                                  : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold tracking-wide text-[#0F172A] dark:text-slate-100">
                                {formatPageHeader(page)}
                              </span>
                              {page.isOcr && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-900 dark:border-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200">
                                  <ScanText className="h-3 w-3" />
                                  [OCR]
                                  {typeof page.ocrConfidence === 'number'
                                    ? ` · ${page.ocrConfidence}% conf`
                                    : ''}
                                </span>
                              )}
                              {isWarn && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-200">
                                  <AlertTriangle className="h-3 w-3" />
                                  {page.ocrError ? 'OCR Error' : 'Scanned (OCR Skipped)'}
                                </span>
                              )}
                              {!isWarn && (
                                <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                                  {page.wordCount.toLocaleString()} words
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

                          <div className="px-4 py-3.5">
                            {page.text.trim().length === 0 ? (
                              <p className="text-xs italic text-slate-600 dark:text-slate-400">
                                {formatPageBody(page)}
                              </p>
                            ) : (
                              <pre className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-800 sm:text-[13px] dark:text-slate-200">
                                {renderHighlightedText(page.text, searchQuery)}
                              </pre>
                            )}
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
        </div>
      </div>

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
                  {totalPages > printPages.length ? ` of ${totalPages}` : ''} · Text layer:{' '}
                  <strong>{printPages.filter((p) => !p.isOcr && !p.isSkippedScan).length}</strong> ·{' '}
                  [OCR]: <strong>{printPages.filter((p) => p.isOcr).length}</strong>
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
