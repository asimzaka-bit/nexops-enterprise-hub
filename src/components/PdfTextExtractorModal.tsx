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
  Printer,
  RotateCcw,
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
import { copyTextToClipboard, formatStorageSize } from '../utils/storage';

// Configure local bundled pdf.js worker (no external CDN dependency)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const BATCH_SIZE = 10;
const PAGES_PER_VIEW = 25;
const MAX_HIGHLIGHTS_PER_PAGE = 250;
const SCANNED_PAGE_MARKER =
  '[No embedded text layer detected — page may be a scanned image]';

export interface PdfExtractorInitialSource {
  fileName: string;
  url: string;
}

interface PdfTextExtractorModalProps {
  open: boolean;
  initialSource?: PdfExtractorInitialSource | null;
  onClose: () => void;
}

interface ExtractedPageRecord {
  pageNumber: number;
  text: string;
  wordCount: number;
  charCount: number;
  isScanned: boolean;
}

type ExtractorStatus =
  | 'idle'
  | 'loading'
  | 'extracting'
  | 'done'
  | 'cancelled'
  | 'password_required'
  | 'error';

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

function buildSafeBaseName(fileName: string): string {
  const stripped = fileName.replace(/\.pdf$/i, '').trim() || 'document';
  return stripped.replace(/[^\w\-(). ]+/g, '_').replace(/\s+/g, '_');
}

function formatPageBlockText(page: ExtractedPageRecord): string {
  const header = `--- Page ${page.pageNumber} ---`;
  const body = page.isScanned ? SCANNED_PAGE_MARKER : page.text;
  return `${header}\n${body}`;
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
        // Larger vertical gap suggests a paragraph break
        if (yGap > Math.max(lastHeight, height) * 1.9 && lines.length > 0 && lines[lines.length - 1] !== '') {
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
        // Check if PDF.js put adjacent chunks that belong on the same line separated by a space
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

  // Collapse runs of more than 2 blank lines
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

export function PdfTextExtractorModal({
  open,
  initialSource,
  onClose,
}: PdfTextExtractorModalProps) {
  const [status, setStatus] = useState<ExtractorStatus>('idle');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);
  const [extractedPages, setExtractedPages] = useState<ExtractedPageRecord[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Viewer controls
  const [searchQuery, setSearchQuery] = useState('');
  const [matchingOnly, setMatchingOnly] = useState(false);
  const [scannedOnly, setScannedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'paginated' | 'all'>('paginated');
  const [viewerPage, setViewerPage] = useState(1);
  const [jumpInput, setJumpInput] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedPageNum, setCopiedPageNum] = useState<number | null>(null);
  const [printingActive, setPrintingActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceBufferRef = useRef<ArrayBuffer | null>(null);
  const cancelRef = useRef(false);
  const activeLoadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const lastLoadedSourceKeyRef = useRef<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const printCleanupRef = useRef<(() => void) | null>(null);
  const startTimeRef = useRef<number>(0);

  const destroyActiveTasks = useCallback(() => {
    const task = activeLoadingTaskRef.current;
    activeLoadingTaskRef.current = null;
    if (task) {
      task.destroy().catch(() => {});
    }
  }, []);

  const resetState = useCallback(() => {
    cancelRef.current = true;
    destroyActiveTasks();
    sourceBufferRef.current = null;
    lastLoadedSourceKeyRef.current = null;
    setStatus('idle');
    setFileName('');
    setFileSize(0);
    setTotalPages(0);
    setCurrentPage(0);
    setExtractedPages([]);
    setElapsedMs(0);
    setErrorMessage('');
    setPasswordInput('');
    setPasswordError('');
    setSearchQuery('');
    setMatchingOnly(false);
    setScannedOnly(false);
    setViewMode('paginated');
    setViewerPage(1);
    setJumpInput('');
    setCopiedAll(false);
    setCopiedPageNum(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [destroyActiveTasks]);

  const runExtractionFromBuffer = useCallback(
    async (buffer: ArrayBuffer, name: string, size: number, password?: string) => {
      cancelRef.current = true;
      destroyActiveTasks();
      await yieldToMainThread();

      cancelRef.current = false;
      sourceBufferRef.current = buffer;
      setFileName(name);
      setFileSize(size);
      setTotalPages(0);
      setCurrentPage(0);
      setExtractedPages([]);
      setErrorMessage('');
      setPasswordError('');
      setSearchQuery('');
      setMatchingOnly(false);
      setScannedOnly(false);
      setViewerPage(1);
      setCopiedAll(false);
      setCopiedPageNum(null);
      setStatus('loading');
      startTimeRef.current = performance.now();
      setElapsedMs(0);

      let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
      let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;

      try {
        // Clone buffer slice so PDF.js worker transfer cannot detach sourceBufferRef
        const dataCopy = new Uint8Array(buffer.slice(0));
        loadingTask = pdfjsLib.getDocument({
          data: dataCopy,
          password: password || undefined,
          useSystemFonts: true,
          disableFontFace: true,
        });
        activeLoadingTaskRef.current = loadingTask;

        pdfDoc = await loadingTask.promise;
        if (cancelRef.current) {
          return;
        }

        const numPages = pdfDoc.numPages;
        setTotalPages(numPages);
        setStatus('extracting');

        const accumulated: ExtractedPageRecord[] = [];

        for (let pageStart = 1; pageStart <= numPages; pageStart += BATCH_SIZE) {
          if (cancelRef.current) {
            break;
          }

          const batchEnd = Math.min(numPages, pageStart + BATCH_SIZE - 1);
          const batchRecords: ExtractedPageRecord[] = [];

          for (let pageNum = pageStart; pageNum <= batchEnd; pageNum += 1) {
            if (cancelRef.current) {
              break;
            }

            let pageText = '';
            let page: pdfjsLib.PDFPageProxy | null = null;
            try {
              page = await pdfDoc.getPage(pageNum);
              const content = await page.getTextContent();
              pageText = extractReadablePageText(content.items);
            } catch {
              // Keep going cleanly if an individual page has malformed operators
              pageText = '';
            } finally {
              try {
                page?.cleanup();
              } catch {
                // ignore cleanup errors
              }
            }

            const isScanned = pageText.length === 0;
            batchRecords.push({
              pageNumber: pageNum,
              text: pageText,
              wordCount: countWords(pageText),
              charCount: pageText.length,
              isScanned,
            });
          }

          if (batchRecords.length > 0) {
            accumulated.push(...batchRecords);
            setExtractedPages([...accumulated]);
            setCurrentPage(batchRecords[batchRecords.length - 1].pageNumber);
            setElapsedMs(performance.now() - startTimeRef.current);
          }

          // Yield control to keep progress bar, scrolling, and Cancel button responsive
          await yieldToMainThread();
        }

        if (cancelRef.current) {
          setStatus('cancelled');
        } else {
          setElapsedMs(performance.now() - startTimeRef.current);
          setStatus('done');
        }
      } catch (err) {
        if (cancelRef.current) {
          setStatus('cancelled');
          return;
        }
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
            'Unable to read this PDF file. Please verify it is a valid, uncorrupted PDF document.',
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
    [destroyActiveTasks],
  );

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
        await runExtractionFromBuffer(buffer, file.name, file.size);
      } catch (err) {
        setStatus('error');
        setFileName(file.name);
        setFileSize(file.size);
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to read the selected PDF file.',
        );
      }
    },
    [runExtractionFromBuffer],
  );

  // Auto-load initial vault PDF source if passed in
  useEffect(() => {
    if (!open || !initialSource?.url) return;
    const sourceKey = `${initialSource.fileName}::${initialSource.url}`;
    if (lastLoadedSourceKeyRef.current === sourceKey) return;
    lastLoadedSourceKeyRef.current = sourceKey;

    let cancelled = false;
    (async () => {
      setStatus('loading');
      setFileName(initialSource.fileName);
      setErrorMessage('');
      try {
        const response = await fetch(initialSource.url);
        if (!response.ok) {
          throw new Error(`Could not load PDF (${response.status}).`);
        }
        const buffer = await response.arrayBuffer();
        if (cancelled) return;
        await runExtractionFromBuffer(buffer, initialSource.fileName, buffer.byteLength);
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
  }, [open, initialSource, runExtractionFromBuffer]);

  // Cancel & cleanup on close or unmount
  useEffect(() => {
    if (!open) {
      cancelRef.current = true;
      destroyActiveTasks();
      lastLoadedSourceKeyRef.current = null;
    }
  }, [open, destroyActiveTasks]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
      destroyActiveTasks();
      if (printCleanupRef.current) {
        printCleanupRef.current();
      }
    };
  }, [destroyActiveTasks]);

  // Escape key closes modal safely
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelRef.current = true;
        destroyActiveTasks();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, destroyActiveTasks]);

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

  const handleCancelExtraction = () => {
    cancelRef.current = true;
    destroyActiveTasks();
    setStatus('cancelled');
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!sourceBufferRef.current) return;
    if (!passwordInput.trim()) {
      setPasswordError('Please enter the PDF password.');
      return;
    }
    void runExtractionFromBuffer(sourceBufferRef.current, fileName, fileSize, passwordInput);
  };

  const stats = useMemo(() => {
    let textPages = 0;
    let scannedPages = 0;
    let totalWords = 0;
    let totalChars = 0;
    for (const p of extractedPages) {
      if (p.isScanned) {
        scannedPages += 1;
      } else {
        textPages += 1;
        totalWords += p.wordCount;
        totalChars += p.charCount;
      }
    }
    return { textPages, scannedPages, totalWords, totalChars };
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
      if (scannedOnly && !p.isScanned) return false;
      if (matchingOnly && lowerQuery && !searchMetrics.matchCounts.has(p.pageNumber)) {
        return false;
      }
      return true;
    });
  }, [extractedPages, scannedOnly, matchingOnly, lowerQuery, searchMetrics]);

  const totalViewerPages = Math.max(1, Math.ceil(filteredPages.length / PAGES_PER_VIEW));
  const safeViewerPage = Math.min(Math.max(1, viewerPage), totalViewerPages);

  useEffect(() => {
    setViewerPage(1);
  }, [trimmedQuery, matchingOnly, scannedOnly, viewMode]);

  const visiblePages = useMemo(() => {
    if (viewMode === 'all') return filteredPages;
    const start = (safeViewerPage - 1) * PAGES_PER_VIEW;
    return filteredPages.slice(start, start + PAGES_PER_VIEW);
  }, [filteredPages, viewMode, safeViewerPage]);

  const fullFormattedText = useMemo(() => {
    if (extractedPages.length === 0) return '';
    return extractedPages.map(formatPageBlockText).join('\n\n');
  }, [extractedPages]);

  const printPages = useMemo(() => {
    return filteredPages.length > 0 && (scannedOnly || (matchingOnly && Boolean(lowerQuery)))
      ? filteredPages
      : extractedPages;
  }, [filteredPages, extractedPages, scannedOnly, matchingOnly, lowerQuery]);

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
    const headerLines = [
      `NexOps Enterprise Hub — Extracted PDF Text`,
      `Document: ${fileName || 'document.pdf'}`,
      `Pages Extracted: ${extractedPages.length}${totalPages > extractedPages.length ? ` of ${totalPages}` : ''}`,
      `Pages With Text: ${stats.textPages} | Scanned / No Text Layer: ${stats.scannedPages}`,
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

    // Wait a frame for portal content to mount before printing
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
    totalPages > 0 ? Math.min(100, Math.round((currentPage / totalPages) * 100)) : 0;
  const isBusy = status === 'loading' || status === 'extracting';
  const hasOutput = extractedPages.length > 0;
  const isFilteredPrint =
    scannedOnly || (matchingOnly && Boolean(lowerQuery) && printPages.length !== extractedPages.length);

  if (!open) return null;

  return createPortal(
    <>
      <div
        className="no-print fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-extractor-title"
      >
        <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
          {/* Header */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#0F172A] px-4 py-3 text-white sm:px-6 sm:py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sky-300">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="pdf-extractor-title"
                  className="truncate font-display text-sm font-bold text-white sm:text-base"
                >
                  PDF Text Extractor
                </h2>
                <p className="truncate text-[11px] text-slate-300">
                  Client-side batched extraction for large PDFs (300–500+ pages) with per-page markers &amp; scanned-page detection
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {(hasOutput || status === 'error' || status === 'password_required') && (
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
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                  destroyActiveTasks();
                  onClose();
                }}
                aria-label="Close PDF Text Extractor"
                className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
            {/* Idle Dropzone */}
            {status === 'idle' && (
              <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex w-full max-w-2xl flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors sm:p-12 ${
                    isDragging
                      ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30'
                      : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F172A]/10 text-[#0F172A] dark:bg-sky-500/15 dark:text-sky-300">
                    <Upload className="h-7 w-7" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Upload a PDF to Extract All Text
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    Supports small reports and large manuals (300, 500+ pages). Pages are processed locally in your browser in non-blocking batches of {BATCH_SIZE} — files never leave your device.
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

                  <div className="mt-6 grid w-full grid-cols-1 gap-2 border-t border-slate-100 pt-5 text-left text-[11px] text-slate-600 sm:grid-cols-3 dark:border-slate-800 dark:text-slate-400">
                    <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                      <p className="font-bold text-slate-900 dark:text-slate-100">Large-PDF Safe</p>
                      <p className="mt-0.5">Chunked worker processing with live progress &amp; Cancel</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                      <p className="font-bold text-slate-900 dark:text-slate-100">Scanned Detection</p>
                      <p className="mt-0.5">Flags image-only pages missing an embedded text layer</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                      <p className="font-bold text-slate-900 dark:text-slate-100">Search &amp; Export</p>
                      <p className="mt-0.5">Search, Copy All, Download .txt, or Print cleanly</p>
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
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {fileName}
                      </p>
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
                      Unlock &amp; Extract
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
                    Could Not Extract Text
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

            {/* Loading / Progress Banner + Viewer */}
            {(isBusy || hasOutput) && (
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
                            Cancelled at page {currentPage} of {totalPages}
                          </span>
                        )}
                      </div>

                      {/* Concise inline metrics */}
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                        <span className="tabular-nums">
                          <strong className="text-slate-900 dark:text-slate-100">
                            {extractedPages.length}
                          </strong>
                          {totalPages > 0 ? ` / ${totalPages}` : ''} pages extracted
                        </span>
                        <span className="tabular-nums">
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {stats.textPages}
                          </strong>{' '}
                          with text
                        </span>
                        <span className="tabular-nums">
                          <strong className="text-slate-900 dark:text-slate-100">
                            {stats.totalWords.toLocaleString()}
                          </strong>{' '}
                          words
                        </span>
                        {elapsedMs > 0 && (
                          <span className="tabular-nums">Elapsed: {formatDuration(elapsedMs)}</span>
                        )}
                        {stats.scannedPages > 0 && (
                          <button
                            type="button"
                            onClick={() => setScannedOnly((prev) => !prev)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                              scannedOnly
                                ? 'border-amber-500 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-900/60 dark:text-amber-100'
                                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            <span className="tabular-nums">
                              {stats.scannedPages} scanned / no text layer
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {isBusy ? (
                        <button
                          type="button"
                          onClick={handleCancelExtraction}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                        >
                          <StopCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      ) : (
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
                    </div>
                  </div>

                  {/* Live Batched Progress Bar */}
                  {isBusy && (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
                          {status === 'loading'
                            ? 'Opening PDF document...'
                            : `Processing page ${currentPage} of ${totalPages} (batches of ${BATCH_SIZE})...`}
                        </span>
                        <span className="tabular-nums">{progressPct}%</span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className="h-full w-full origin-left rounded-full bg-indigo-600 transition-transform duration-150 ease-out dark:bg-indigo-500"
                          style={{
                            transform: `scaleX(${Math.max(status === 'loading' ? 0.04 : 0.02, progressPct / 100)})`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Scanned page guidance note */}
                  {stats.scannedPages > 0 && !isBusy && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>
                        <strong>{stats.scannedPages}</strong>{' '}
                        {stats.scannedPages === 1 ? 'page appears' : 'pages appear'} to be scanned or image-only with no embedded text layer. Client-side extraction captures embedded PDF text only; OCR is required to read text inside scanned images.
                      </span>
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
                          max={extractedPages[extractedPages.length - 1]?.pageNumber || 1}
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

                {/* Extracted Pages Scroll Area */}
                <div
                  ref={scrollContainerRef}
                  className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
                >
                  {!hasOutput && isBusy && (
                    <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                      <Loader2 className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
                      <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {status === 'loading'
                          ? 'Loading PDF structure...'
                          : 'Extracting first batch of pages...'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Pages will appear here continuously as each batch completes.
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
                          setScannedOnly(false);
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
                        return (
                          <article
                            key={page.pageNumber}
                            id={`pdf-extracted-page-${page.pageNumber}`}
                            className={`nexops-cv-card overflow-hidden rounded-xl border bg-white dark:bg-slate-900 ${
                              page.isScanned
                                ? 'border-amber-300 dark:border-amber-800/80'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <div
                              className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 ${
                                page.isScanned
                                  ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/35'
                                  : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold tracking-wide text-[#0F172A] dark:text-slate-100">
                                  --- Page {page.pageNumber} ---
                                </span>
                                {page.isScanned ? (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-200">
                                    <AlertTriangle className="h-3 w-3" />
                                    No Embedded Text Layer (Scanned)
                                  </span>
                                ) : (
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
                                    Copy Page
                                  </>
                                )}
                              </button>
                            </div>

                            <div className="px-4 py-3.5">
                              {page.isScanned ? (
                                <p className="text-xs italic text-amber-800 dark:text-amber-300">
                                  {SCANNED_PAGE_MARKER}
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

                {/* Viewer Pagination Footer */}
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
      </div>

      {/* Dedicated White-Background Print Sheet Portal (Active only when Print Text is clicked) */}
      {printingActive && (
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
                {totalPages > printPages.length ? ` of ${totalPages}` : ''} · Pages with text:{' '}
                <strong>{printPages.filter((p) => !p.isScanned).length}</strong> · Scanned / no text
                layer: <strong>{printPages.filter((p) => p.isScanned).length}</strong>
                {isFilteredPrint && trimmedQuery ? ` · Search filter: "${trimmedQuery}"` : ''}
              </p>
            </header>

            <div className="space-y-4">
              {printPages.map((page) => (
                <section key={`print-page-${page.pageNumber}`} className="pdf-print-page-block">
                  <h2 className="border-b border-slate-300 pb-1 text-xs font-bold text-[#0F172A]">
                    --- Page {page.pageNumber} ---
                  </h2>
                  {page.isScanned ? (
                    <p className="mt-1.5 text-[11px] italic text-slate-700">
                      {SCANNED_PAGE_MARKER}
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
        </div>
      )}
    </>,
    document.body,
  );
}
