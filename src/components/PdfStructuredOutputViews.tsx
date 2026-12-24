import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Loader2,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  StopCircle,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { ChangeEvent, DragEvent, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  exportTableToCsv,
  exportTableToExcel,
  type ParsedPdfTable,
} from '../utils/pdfStructureParser';
import { formatStorageSize } from '../utils/storage';
import {
  exportFormSchemaToCsv,
  exportFormSchemaToJson,
  type RegisteredFormDefinition,
} from './pdfFormsRegistry';

const TABLE_ROWS_PER_PAGE = 50;

function useDedicatedPdfPrint(targetId: string) {
  const [printing, setPrinting] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  }, []);

  const triggerPrint = () => {
    if (cleanupRef.current) cleanupRef.current();
    const htmlEl = document.documentElement;
    const prev = htmlEl.getAttribute('data-print-target');
    htmlEl.setAttribute('data-print-target', targetId);
    setPrinting(true);

    const cleanup = () => {
      if (prev) htmlEl.setAttribute('data-print-target', prev);
      else htmlEl.removeAttribute('data-print-target');
      setPrinting(false);
      window.removeEventListener('afterprint', cleanup);
      cleanupRef.current = null;
    };

    cleanupRef.current = cleanup;
    window.addEventListener('afterprint', cleanup);

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  };

  return { printing, triggerPrint };
}



// ============================================================================
// CREATE TABLE VIEW
// ============================================================================

interface PdfTableOutputViewProps {
  fileName: string;
  totalPages: number;
  initialTable: ParsedPdfTable;
  headers: string[];
  rows: string[][];
  onChangeTable: (nextHeaders: string[], nextRows: string[][]) => void;
  onResetFromPdf: () => void;
  isExtracting: boolean;
}

export function PdfTableOutputView({
  fileName,
  totalPages,
  initialTable,
  headers,
  rows,
  onChangeTable,
  onResetFromPdf,
  isExtracting,
}: PdfTableOutputViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tablePage, setTablePage] = useState(1);
  const { printing, triggerPrint } = useDedicatedPdfPrint('pdf-extracted-text');

  const trimmed = searchQuery.trim().toLowerCase();

  const indexedFilteredRows = useMemo(() => {
    const out: Array<{ originalIndex: number; cells: string[] }> = [];
    for (let i = 0; i < rows.length; i += 1) {
      const cells = rows[i];
      if (!trimmed || cells.some((c) => c.toLowerCase().includes(trimmed))) {
        out.push({ originalIndex: i, cells });
      }
    }
    return out;
  }, [rows, trimmed]);

  const totalTablePages = Math.max(1, Math.ceil(indexedFilteredRows.length / TABLE_ROWS_PER_PAGE));
  const safeTablePage = Math.min(Math.max(1, tablePage), totalTablePages);

  useEffect(() => {
    setTablePage(1);
  }, [trimmed]);

  const visibleRows = useMemo(() => {
    const start = (safeTablePage - 1) * TABLE_ROWS_PER_PAGE;
    return indexedFilteredRows.slice(start, start + TABLE_ROWS_PER_PAGE);
  }, [indexedFilteredRows, safeTablePage]);

  const handleCellChange = (rowIdx: number, colIdx: number, value: string) => {
    const nextRows = rows.map((row, idx) => {
      if (idx !== rowIdx) return row;
      const copy = row.slice();
      while (copy.length < headers.length) copy.push('');
      copy[colIdx] = value;
      return copy;
    });
    onChangeTable(headers, nextRows);
  };

  const handleHeaderChange = (colIdx: number, value: string) => {
    const nextHeaders = headers.map((h, i) => (i === colIdx ? value : h));
    onChangeTable(nextHeaders, rows);
  };

  const handleAddRow = () => {
    const nextRows = [...rows, headers.map(() => '')];
    onChangeTable(headers, nextRows);
    const nextTotalPages = Math.max(1, Math.ceil(nextRows.length / TABLE_ROWS_PER_PAGE));
    setTablePage(nextTotalPages);
  };

  const handleDeleteRow = (rowIdx: number) => {
    const nextRows = rows.filter((_, i) => i !== rowIdx);
    onChangeTable(headers, nextRows);
  };

  const handleAddColumn = () => {
    const nextHeaders = [...headers, `Column ${headers.length + 1}`];
    const nextRows = rows.map((r) => [...r, '']);
    onChangeTable(nextHeaders, nextRows);
  };

  const handleDeleteColumn = (colIdx: number) => {
    if (headers.length <= 1) return;
    const nextHeaders = headers.filter((_, i) => i !== colIdx);
    const nextRows = rows.map((r) => r.filter((_, i) => i !== colIdx));
    onChangeTable(nextHeaders, nextRows);
  };

  const exportRows = useMemo(
    () => (trimmed ? indexedFilteredRows.map((entry) => entry.cells) : rows),
    [trimmed, indexedFilteredRows, rows],
  );

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-4 py-2.5 sm:px-6 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search table cells..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear table search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <span className="tabular-nums rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {initialTable.detectedStrategy}
            </span>
            <span className="tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
              {indexedFilteredRows.length.toLocaleString()} row{indexedFilteredRows.length === 1 ? '' : 's'} ×{' '}
              {headers.length} col{headers.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Row
            </button>
            <button
              type="button"
              onClick={handleAddColumn}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Columns3 className="h-3.5 w-3.5" />
              Column
            </button>
            <button
              type="button"
              onClick={onResetFromPdf}
              disabled={isExtracting}
              title="Re-parse table from extracted PDF text"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Re-parse</span>
            </button>
            <button
              type="button"
              onClick={() => exportTableToCsv(fileName, headers, exportRows)}
              disabled={exportRows.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => exportTableToExcel(fileName, headers, exportRows)}
              disabled={exportRows.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={triggerPrint}
              disabled={exportRows.length === 0 || printing}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Table
            </button>
          </div>
        </div>

        {/* Editable Table Grid */}
        <div className="min-h-0 flex-1 overflow-auto bg-white dark:bg-slate-950">
          {rows.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <FileSpreadsheet className="h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                {isExtracting
                  ? 'Building table as pages finish extracting...'
                  : 'No readable rows detected yet'}
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Click <strong>+ Row</strong> to start manually, or switch to <strong>Extract Text</strong> to inspect OCR status on scanned pages.
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900">
                <tr className="border-b border-slate-300 dark:border-slate-700">
                  <th className="w-10 border-r border-slate-200 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    #
                  </th>
                  {headers.map((header, colIdx) => (
                    <th
                      key={`col-h-${colIdx}`}
                      className="min-w-[120px] border-r border-slate-200 px-1.5 py-1.5 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={header}
                          onChange={(e) => handleHeaderChange(colIdx, e.target.value)}
                          aria-label={`Column ${colIdx + 1} header`}
                          className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-[11px] font-bold text-[#0F172A] focus:border-indigo-400 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-950"
                        />
                        {headers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteColumn(colIdx)}
                            title={`Delete "${header}" column`}
                            className="shrink-0 rounded p-0.5 text-slate-400 opacity-60 transition-opacity hover:bg-rose-100 hover:text-rose-700 hover:opacity-100 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="w-10 px-2 py-2 text-center text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                    Del
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={headers.length + 2}
                      className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No rows match &ldquo;{searchQuery}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map(({ originalIndex, cells }) => (
                    <tr
                      key={`tbl-row-${originalIndex}`}
                      className="border-b border-slate-200 transition-colors hover:bg-slate-50/80 dark:border-slate-800/80 dark:hover:bg-slate-900/60"
                    >
                      <td className="tabular-nums border-r border-slate-200 bg-slate-50/60 px-2 py-1 text-center text-[10px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                        {originalIndex + 1}
                      </td>
                      {headers.map((_, colIdx) => (
                        <td
                          key={`cell-${originalIndex}-${colIdx}`}
                          className="border-r border-slate-200 p-0.5 align-top dark:border-slate-800"
                        >
                          <input
                            type="text"
                            value={cells[colIdx] ?? ''}
                            onChange={(e) => handleCellChange(originalIndex, colIdx, e.target.value)}
                            aria-label={`Row ${originalIndex + 1}, ${headers[colIdx]}`}
                            className="w-full rounded border border-transparent bg-transparent px-2 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-900"
                          />
                        </td>
                      ))}
                      <td className="px-1.5 py-1 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(originalIndex)}
                          title="Delete row"
                          className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer */}
        {indexedFilteredRows.length > TABLE_ROWS_PER_PAGE && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2 text-xs sm:px-6 dark:border-slate-800 dark:bg-slate-900">
            <span className="tabular-nums text-slate-600 dark:text-slate-400">
              Showing rows{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {(safeTablePage - 1) * TABLE_ROWS_PER_PAGE + 1}–
                {Math.min(safeTablePage * TABLE_ROWS_PER_PAGE, indexedFilteredRows.length)}
              </strong>{' '}
              of {indexedFilteredRows.length.toLocaleString()}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeTablePage <= 1}
                onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="tabular-nums px-2 font-semibold text-slate-700 dark:text-slate-300">
                Page {safeTablePage} / {totalTablePages}
              </span>
              <button
                type="button"
                disabled={safeTablePage >= totalTablePages}
                onClick={() => setTablePage((p) => Math.min(totalTablePages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Crisp White Print Sheet Portal */}
      {printing &&
        createPortal(
          <div className="pdf-extracted-print-root hidden">
            <div id="pdf-extracted-print-sheet" className="bg-white text-slate-900">
              <header className="mb-4 border-b-2 border-[#0F172A] pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      NexOps Enterprise Hub · PDF Structured Table
                    </p>
                    <h1 className="mt-0.5 text-lg font-bold text-[#0F172A]">
                      {fileName || 'Extracted PDF Table'}
                    </h1>
                  </div>
                  <div className="text-right text-[10px] text-slate-600">
                    <p>https://nexops-enterprise-hub.vercel.app</p>
                    <p>{new Date().toLocaleString()}</p>
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-700">
                  Source Pages: <strong>{totalPages}</strong> · Rows Printed:{' '}
                  <strong>{exportRows.length}</strong> · Columns: <strong>{headers.length}</strong>
                  {trimmed ? ` · Search filter: "${searchQuery.trim()}"` : ''}
                </p>
              </header>

              <table className="w-full border-collapse text-left text-[10.5px]">
                <thead>
                  <tr>
                    <th className="border border-slate-300 bg-slate-100 px-2 py-1.5 font-bold text-[#0F172A]">
                      #
                    </th>
                    {headers.map((header, colIdx) => (
                      <th
                        key={`p-th-${colIdx}`}
                        className="border border-slate-300 bg-slate-100 px-2 py-1.5 font-bold text-[#0F172A]"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {exportRows.map((row, rowIdx) => (
                    <tr key={`p-row-${rowIdx}`} className="pdf-print-table-row">
                      <td className="border border-slate-300 px-2 py-1 text-[#111827]">
                        {rowIdx + 1}
                      </td>
                      {headers.map((_, colIdx) => (
                        <td
                          key={`p-td-${rowIdx}-${colIdx}`}
                          className="border border-slate-300 px-2 py-1 align-top text-[#111827]"
                        >
                          {row[colIdx] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

// ============================================================================
// IMMUTABLE STANDARD FORM SHELL (DRIVEN BY FORM_REGISTRY)
// ============================================================================

export interface FormExtractionThumbnail {
  pageNumber: number;
  url: string;
  statusLabel: string;
  renderMethod?: string;
}

export type CvExtractionThumbnail = FormExtractionThumbnail;

export interface StandardPdfFormViewProps {
  form: RegisteredFormDefinition;
  values: Record<string, string>;
  matchedKeys: Set<string>;
  onChangeField: (key: string, value: string) => void;
  onClearForm: () => void;
  onSaveToWorkspace?: (
    form: RegisteredFormDefinition,
    values: Record<string, string>,
  ) => { recordId: string; label: string } | null;
  onNavigateAfterSave?: () => void;
  // Standardized Top Upload & OCR bar
  fileName: string;
  fileSize: number;
  totalPages: number;
  extractionMode: 'auto' | 'force_ocr' | 'text_only';
  onChangeExtractionMode: (mode: 'auto' | 'force_ocr' | 'text_only') => void;
  ocrLanguage: string;
  onChangeOcrLanguage: (lang: string) => void;
  ocrLanguageOptions: ReadonlyArray<{ code: string; label: string }>;
  onSelectPdfFile: (file: File) => void;
  onReMapFromPdf: () => void;
  onTestOcrPage1: () => void;
  hasExtractedText: boolean;
  isProcessing: boolean;
  isPaused: boolean;
  progressPct: number;
  processedCount: number;
  selectedCount: number;
  stageLabel: string;
  ocrSubProgress: number | null;
  engineDiagnostic: string;
  engineDiagnosticKind: 'info' | 'ok' | 'error';
  errorMessage: string;
  onTogglePause: () => void;
  onCancelExtraction: () => void;
  statsSummary: {
    textLayer: number;
    ocr: number;
    renderFailed: number;
    ocrFailed: number;
    ocrBlank: number;
  };
  thumbnails: FormExtractionThumbnail[];
}

export function StandardPdfFormView({
  form,
  values,
  matchedKeys,
  onChangeField,
  onClearForm,
  onSaveToWorkspace,
  onNavigateAfterSave,
  fileName,
  fileSize,
  totalPages,
  extractionMode,
  onChangeExtractionMode,
  ocrLanguage,
  onChangeOcrLanguage,
  ocrLanguageOptions,
  onSelectPdfFile,
  onReMapFromPdf,
  onTestOcrPage1,
  hasExtractedText,
  isProcessing,
  isPaused,
  progressPct,
  processedCount,
  selectedCount,
  stageLabel,
  ocrSubProgress,
  engineDiagnostic,
  engineDiagnosticKind,
  errorMessage,
  onTogglePause,
  onCancelExtraction,
  statsSummary,
  thumbnails,
}: StandardPdfFormViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
    recordId?: string;
  } | null>(null);
  const { printing, triggerPrint } = useDedicatedPdfPrint('pdf-extracted-text');

  // Clear stale feedback banner when switching between forms in FORM_REGISTRY
  useEffect(() => {
    setSaveFeedback(null);
  }, [form.id]);

  const filledCount = useMemo(
    () => form.fields.filter((f) => (values[f.key] ?? '').trim().length > 0).length,
    [form.fields, values],
  );

  const primaryField = form.fields.find((f) => f.required) ?? form.fields[0];
  const primaryTitle = (values[primaryField?.key ?? ''] ?? '').trim();
  const secondarySubtitle =
    form.id === 'cv_form' ? (values.designation ?? '').trim() : '';

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSaveFeedback(null);
      onSelectPdfFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setSaveFeedback(null);
      onSelectPdfFile(file);
    }
  };

  const handleClearClick = () => {
    setSaveFeedback(null);
    onClearForm();
  };

  const handleSaveClick = () => {
    const requiredField = form.fields.find((f) => f.required);
    if (requiredField && !(values[requiredField.key] ?? '').trim()) {
      setSaveFeedback({
        kind: 'error',
        message: `Please enter or extract "${requiredField.label}" before saving.`,
      });
      return;
    }

    if (!onSaveToWorkspace) {
      setSaveFeedback({
        kind: 'error',
        message: 'Direct workspace saving is unavailable in this view.',
      });
      return;
    }

    const saved = onSaveToWorkspace(form, values);
    if (saved) {
      setSaveFeedback({
        kind: 'success',
        message: `Saved "${saved.label}" (${saved.recordId}).`,
        recordId: saved.recordId,
      });
    } else {
      setSaveFeedback({
        kind: 'error',
        message: 'Could not save this record. Please review required fields.',
      });
    }
  };

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        <div className="mx-auto max-w-4xl space-y-4">
          {/* STANDARD TOP UPLOAD PDF / CV BAR */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-4 transition-colors sm:p-5 ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30'
                : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleInputChange}
              className="hidden"
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A]/10 text-[#0F172A] dark:bg-indigo-500/20 dark:text-indigo-300">
                  <Upload className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                    {form.uploadTitle}
                  </h3>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                    {fileName ? (
                      <>
                        Loaded:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">{fileName}</strong>
                        {totalPages > 0
                          ? ` (${totalPages} ${totalPages === 1 ? 'page' : 'pages'})`
                          : ''}
                        {fileSize > 0 ? ` · ${formatStorageSize(fileSize)}` : ''}
                      </>
                    ) : (
                      form.uploadHint
                    )}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <select
                  value={extractionMode}
                  onChange={(e) =>
                    onChangeExtractionMode(e.target.value as 'auto' | 'force_ocr' | 'text_only')
                  }
                  aria-label="PDF extraction mode"
                  disabled={isProcessing}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="auto">Auto (Text + OCR)</option>
                  <option value="force_ocr">Force OCR</option>
                  <option value="text_only">Text Only</option>
                </select>

                {extractionMode !== 'text_only' && (
                  <select
                    value={ocrLanguage}
                    onChange={(e) => onChangeOcrLanguage(e.target.value)}
                    aria-label="OCR language"
                    disabled={isProcessing}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-[11px] font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    {ocrLanguageOptions.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.code.toUpperCase()}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{fileName ? form.uploadReplaceLabel : form.uploadButtonLabel}</span>
                </button>
              </div>
            </div>

            {/* Progress Bar while Extracting / Running OCR */}
            {isProcessing && (
              <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    {isPaused ? (
                      <Pause className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
                    )}
                    <span>
                      {stageLabel || 'Reading PDF...'}
                      {ocrSubProgress !== null && !isPaused ? ` (${ocrSubProgress}%)` : ''}
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums">
                      {processedCount} / {selectedCount} ({progressPct}%)
                    </span>
                    <button
                      type="button"
                      onClick={onTogglePause}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                      {isPaused ? 'Resume' : 'Pause'}
                    </button>
                    <button
                      type="button"
                      onClick={onCancelExtraction}
                      className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                    >
                      <StopCircle className="h-3 w-3" />
                      Cancel
                    </button>
                  </div>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full w-full origin-left rounded-full transition-transform duration-150 ease-out ${
                      isPaused
                        ? 'bg-amber-500 dark:bg-amber-400'
                        : 'bg-indigo-600 dark:bg-indigo-500'
                    }`}
                    style={{ transform: `scaleX(${Math.max(0.02, progressPct / 100)})` }}
                  />
                </div>
              </div>
            )}

            {/* Extraction Error */}
            {errorMessage && !isProcessing && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Post-Upload Status & Diagnostics + Thumbnail Verification */}
            {!isProcessing && (hasExtractedText || thumbnails.length > 0 || engineDiagnostic) && (
              <div className="mt-3 space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {statsSummary.textLayer > 0 && (
                      <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                        Text Layer ({statsSummary.textLayer})
                      </span>
                    )}
                    {statsSummary.ocr > 0 && (
                      <span className="rounded-md border border-indigo-300 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                        OCR ({statsSummary.ocr})
                      </span>
                    )}
                    {statsSummary.renderFailed > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-orange-300 bg-orange-50 px-2 py-0.5 font-semibold text-orange-800 dark:border-orange-800 dark:bg-orange-950/50 dark:text-orange-300">
                        <AlertTriangle className="h-3 w-3" />
                        Render Failed / Blank Canvas ({statsSummary.renderFailed})
                      </span>
                    )}
                    {statsSummary.ocrFailed > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                        <AlertTriangle className="h-3 w-3" />
                        OCR Failed ({statsSummary.ocrFailed})
                      </span>
                    )}
                    {statsSummary.ocrBlank > 0 && (
                      <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        Blank After OCR ({statsSummary.ocrBlank})
                      </span>
                    )}
                    <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                      · {filledCount} / {form.fields.length} fields filled
                    </span>
                  </div>

                  {fileName && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onTestOcrPage1}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10.5px] font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
                      >
                        <FlaskConical className="h-3 w-3" />
                        Test OCR p.1
                      </button>
                      {hasExtractedText && (
                        <button
                          type="button"
                          onClick={onReMapFromPdf}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Re-map Form
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {engineDiagnostic && (
                  <div
                    className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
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
                      <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="break-words">{engineDiagnostic}</span>
                  </div>
                )}

                {thumbnails.length > 0 && (
                  <div className="flex flex-wrap items-start gap-2.5 pt-1">
                    {thumbnails.slice(0, 4).map((thumb) => (
                      <div key={`form-thumb-${thumb.pageNumber}`} className="w-16 shrink-0">
                        <img
                          src={thumb.url}
                          alt={`Rendered preview of page ${thumb.pageNumber}`}
                          className="h-auto w-16 rounded border border-slate-300 bg-white object-contain shadow-xs dark:border-slate-700"
                        />
                        <p className="mt-0.5 truncate text-center text-[9.5px] text-slate-500 dark:text-slate-400">
                          p.{thumb.pageNumber} · {thumb.renderMethod || thumb.statusLabel}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Save Confirmation / Validation Banner */}
          {saveFeedback && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                saveFeedback.kind === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                  : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {saveFeedback.kind === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                )}
                {saveFeedback.message}
              </span>
              {saveFeedback.kind === 'success' && onNavigateAfterSave && (
                <button
                  type="button"
                  onClick={onNavigateAfterSave}
                  className="rounded-lg border border-emerald-400 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-100"
                >
                  Open Workspace
                </button>
              )}
            </div>
          )}

          {/* UNIFORM SCHEMA-DRIVEN FORM CARD */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/60">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                  {form.cardTitle}
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {form.cardSubtitle}
                </p>
              </div>
              <span className="tabular-nums rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                {filledCount} / {form.fields.length} fields filled
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              {form.fields.map((field) => {
                const value = values[field.key] ?? '';
                const isMatched = matchedKeys.has(field.key) && value.trim().length > 0;
                return (
                  <div
                    key={`${form.id}-${field.key}`}
                    className={field.fullWidth ? 'sm:col-span-2' : ''}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor={`std-form-${form.id}-${field.key}`}
                        className="text-xs font-bold text-[#0F172A] dark:text-slate-100"
                      >
                        {field.label}
                        {field.required && (
                          <span className="ml-0.5 text-rose-600 dark:text-rose-400">*</span>
                        )}
                      </label>
                      {isMatched && (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <Check className="h-2.5 w-2.5" />
                          Mapped from PDF
                        </span>
                      )}
                    </div>

                    {field.type === 'textarea' ? (
                      <textarea
                        id={`std-form-${form.id}-${field.key}`}
                        rows={field.rows ?? 3}
                        value={value}
                        onChange={(e) => {
                          setSaveFeedback(null);
                          onChangeField(field.key, e.target.value);
                        }}
                        placeholder={field.placeholder}
                        className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-500 dark:focus:ring-indigo-500"
                      />
                    ) : (
                      <input
                        id={`std-form-${form.id}-${field.key}`}
                        type={field.type}
                        value={value}
                        onChange={(e) => {
                          setSaveFeedback(null);
                          onChangeField(field.key, e.target.value);
                        }}
                        placeholder={field.placeholder}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#0F172A] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-500 dark:focus:ring-indigo-500"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* UNIFORM ACTION BAR */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/60">
              <button
                type="button"
                onClick={handleClearClick}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Form
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportFormSchemaToJson(form, fileName, values)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => exportFormSchemaToCsv(form, fileName, values)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={triggerPrint}
                  disabled={printing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Form
                </button>
                {form.saveToWorkspaceLabel && (
                  <button
                    type="button"
                    onClick={handleSaveClick}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {form.saveToWorkspaceLabel}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Crisp White Print Sheet Portal */}
      {printing &&
        createPortal(
          <div className="pdf-extracted-print-root hidden">
            <div id="pdf-extracted-print-sheet" className="bg-white text-slate-900">
              <header className="mb-4 border-b-2 border-[#0F172A] pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      {form.printSubtitle}
                    </p>
                    <h1 className="mt-0.5 text-lg font-bold text-[#0F172A]">
                      {primaryTitle || `${form.label} Record`}
                    </h1>
                    {secondarySubtitle && (
                      <p className="text-xs font-semibold text-slate-700">{secondarySubtitle}</p>
                    )}
                  </div>
                  <div className="text-right text-[10px] text-slate-600">
                    <p>https://nexops-enterprise-hub.vercel.app</p>
                    <p>{new Date().toLocaleString()}</p>
                    {fileName && <p>Source: {fileName}</p>}
                  </div>
                </div>
              </header>

              <div className="pdf-print-form-section grid grid-cols-2 gap-3">
                {form.fields.map((field) => (
                  <div
                    key={`print-std-${form.id}-${field.key}`}
                    className={`rounded border border-slate-300 p-2.5 ${
                      field.fullWidth ? 'col-span-2' : ''
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                      {field.label}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-[#111827]">
                      {(values[field.key] ?? '').trim() || '—'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}


