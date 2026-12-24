import {
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  exportFormToCsv,
  exportFormToJson,
  exportTableToCsv,
  exportTableToExcel,
  FORM_CATEGORY_ORDER,
  type FormFieldCategory,
  type ParsedFormField,
  type ParsedPdfTable,
} from '../utils/pdfStructureParser';
import { copyTextToClipboard } from '../utils/storage';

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

function getSourceBadge(source: ParsedFormField['source']): { label: string; className: string } {
  switch (source) {
    case 'acroform':
      return {
        label: 'PDF Form',
        className:
          'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
      };
    case 'key_value':
      return {
        label: 'Key-Value',
        className:
          'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300',
      };
    case 'pattern':
      return {
        label: 'Detected',
        className:
          'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
      };
    case 'section':
      return {
        label: 'Section',
        className:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
      };
    case 'manual':
      return {
        label: 'Added',
        className:
          'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
      };
  }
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
// AUTO-FILL FORM VIEW
// ============================================================================

interface PdfAutoFillFormViewProps {
  fileName: string;
  totalPages: number;
  fields: ParsedFormField[];
  onChangeFields: (nextFields: ParsedFormField[]) => void;
  onResetFromPdf: () => void;
  isExtracting: boolean;
}

export function PdfAutoFillFormView({
  fileName,
  totalPages,
  fields,
  onChangeFields,
  onResetFromPdf,
  isExtracting,
}: PdfAutoFillFormViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | FormFieldCategory>('all');
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedFieldId, setCopiedFieldId] = useState<string | null>(null);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldCategory, setNewFieldCategory] = useState<FormFieldCategory>('Additional Fields');
  const [showAddField, setShowAddField] = useState(false);
  const { printing, triggerPrint } = useDedicatedPdfPrint('pdf-extracted-text');

  const trimmed = searchQuery.trim().toLowerCase();

  const availableCategories = useMemo(() => {
    const present = new Set<FormFieldCategory>();
    for (const f of fields) present.add(f.category);
    return FORM_CATEGORY_ORDER.filter((c) => present.has(c));
  }, [fields]);

  const filteredFields = useMemo(() => {
    return fields.filter((f) => {
      if (selectedCategory !== 'all' && f.category !== selectedCategory) return false;
      if (!trimmed) return true;
      return (
        f.label.toLowerCase().includes(trimmed) ||
        f.value.toLowerCase().includes(trimmed) ||
        f.category.toLowerCase().includes(trimmed)
      );
    });
  }, [fields, selectedCategory, trimmed]);

  const groupedFields = useMemo(() => {
    const groups: Array<{ category: FormFieldCategory; items: ParsedFormField[] }> = [];
    for (const category of FORM_CATEGORY_ORDER) {
      const items = filteredFields.filter((f) => f.category === category);
      if (items.length > 0) groups.push({ category, items });
    }
    return groups;
  }, [filteredFields]);

  const filledCount = useMemo(
    () => fields.filter((f) => f.value.trim().length > 0).length,
    [fields],
  );
  const acroCount = useMemo(
    () => fields.filter((f) => f.source === 'acroform').length,
    [fields],
  );

  const handleFieldValueChange = (id: string, value: string) => {
    onChangeFields(fields.map((f) => (f.id === id ? { ...f, value } : f)));
  };

  const handleFieldLabelChange = (id: string, label: string) => {
    onChangeFields(fields.map((f) => (f.id === id ? { ...f, label } : f)));
  };

  const handleDeleteField = (id: string) => {
    onChangeFields(fields.filter((f) => f.id !== id));
  };

  const handleCopyField = async (field: ParsedFormField) => {
    const ok = await copyTextToClipboard(field.value);
    if (ok) {
      setCopiedFieldId(field.id);
      window.setTimeout(() => setCopiedFieldId(null), 1500);
    }
  };

  const handleCopyJson = async () => {
    const map: Record<string, string> = {};
    for (const f of fields) map[f.label] = f.value;
    const ok = await copyTextToClipboard(JSON.stringify(map, null, 2));
    if (ok) {
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    }
  };

  const handleAddCustomField = () => {
    const cleanLabel = newFieldLabel.trim() || 'Custom Field';
    const key = cleanLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'custom_field';
    const newField: ParsedFormField = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      key,
      label: cleanLabel,
      value: '',
      category: newFieldCategory,
      inputType: 'text',
      source: 'manual',
      confidence: 'custom',
    };
    onChangeFields([...fields, newField]);
    setNewFieldLabel('');
    setShowAddField(false);
    setSelectedCategory('all');
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-4 py-2.5 sm:px-6 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search form fields..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear form search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as 'all' | FormFieldCategory)}
              aria-label="Filter form category"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All Categories ({fields.length})</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat} ({fields.filter((f) => f.category === cat).length})
                </option>
              ))}
            </select>

            <span className="tabular-nums text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              {filledCount} / {fields.length} auto-filled
            </span>
            {acroCount > 0 && (
              <span className="tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                ({acroCount} native PDF form field{acroCount === 1 ? '' : 's'})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAddField((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Field
            </button>
            <button
              type="button"
              onClick={onResetFromPdf}
              disabled={isExtracting}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Re-Auto-Fill</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyJson()}
              disabled={fields.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedJson ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy JSON
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => exportFormToJson(fileName, fields)}
              disabled={fields.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
            >
              <FileJson className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => exportFormToCsv(fileName, fields)}
              disabled={fields.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={triggerPrint}
              disabled={fields.length === 0 || printing}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Form
            </button>
          </div>
        </div>

        {/* Optional Add Custom Field Row */}
        {showAddField && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-indigo-50/60 px-4 py-2.5 sm:px-6 dark:border-slate-800 dark:bg-indigo-950/30">
            <input
              type="text"
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
              placeholder="New field label (e.g., Passport Number, Department)"
              className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <select
              value={newFieldCategory}
              onChange={(e) => setNewFieldCategory(e.target.value as FormFieldCategory)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {FORM_CATEGORY_ORDER.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAddCustomField}
              className="rounded-lg bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Insert Field
            </button>
            <button
              type="button"
              onClick={() => setShowAddField(false)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Categorized Auto-Filled Form Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {fields.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isExtracting
                  ? 'Detecting and auto-filling form fields as pages extract...'
                  : 'No form fields detected yet'}
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Click <strong>Add Field</strong> to create fields manually, or switch to <strong>Extract Text</strong> to inspect OCR output for scanned pages.
              </p>
            </div>
          ) : groupedFields.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <Search className="h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                No fields match your filter
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Show All Fields
              </button>
            </div>
          ) : (
            <div className="mx-auto max-w-5xl space-y-5">
              {groupedFields.map(({ category, items }) => (
                <section
                  key={category}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5 dark:border-slate-800 dark:bg-slate-800/60">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F172A] dark:text-slate-100">
                      {category}
                    </h3>
                    <span className="tabular-nums text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {items.length} field{items.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5">
                    {items.map((field) => {
                      const badge = getSourceBadge(field.source);
                      const isWide = field.inputType === 'textarea' || field.value.length > 75;
                      return (
                        <div
                          key={field.id}
                          className={`rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/50 ${
                            isWide ? 'sm:col-span-2' : ''
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={field.label}
                              onChange={(e) => handleFieldLabelChange(field.id, e.target.value)}
                              aria-label="Field label"
                              className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-[11px] font-bold text-[#0F172A] focus:border-indigo-400 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-900"
                            />
                            <div className="flex shrink-0 items-center gap-1">
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${badge.className}`}
                              >
                                {badge.label}
                                {field.pageNumber ? ` · p.${field.pageNumber}` : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyField(field)}
                                title="Copy value"
                                className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                              >
                                {copiedFieldId === field.id ? (
                                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteField(field.id)}
                                title="Remove field"
                                className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {isWide ? (
                            <textarea
                              rows={Math.min(7, Math.max(2, field.value.split('\n').length + 1))}
                              value={field.value}
                              onChange={(e) => handleFieldValueChange(field.id, e.target.value)}
                              aria-label={field.label}
                              className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            />
                          ) : (
                            <input
                              type={field.inputType === 'email' || field.inputType === 'tel' ? field.inputType : 'text'}
                              value={field.value}
                              onChange={(e) => handleFieldValueChange(field.id, e.target.value)}
                              aria-label={field.label}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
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
                      NexOps Enterprise Hub · Auto-Filled Form
                    </p>
                    <h1 className="mt-0.5 text-lg font-bold text-[#0F172A]">
                      {fileName || 'Auto-Filled PDF Form'}
                    </h1>
                  </div>
                  <div className="text-right text-[10px] text-slate-600">
                    <p>https://nexops-enterprise-hub.vercel.app</p>
                    <p>{new Date().toLocaleString()}</p>
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-700">
                  Source Pages: <strong>{totalPages}</strong> · Auto-Filled Fields:{' '}
                  <strong>{filledCount}</strong> of <strong>{fields.length}</strong>
                </p>
              </header>

              <div className="space-y-4">
                {groupedFields.map(({ category, items }) => (
                  <section key={`print-cat-${category}`} className="pdf-print-form-section">
                    <h2 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                      {category}
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      {items.map((field) => {
                        const isWide = field.inputType === 'textarea' || field.value.length > 75;
                        return (
                          <div
                            key={`print-f-${field.id}`}
                            className={`rounded border border-slate-300 p-2 ${isWide ? 'col-span-2' : ''}`}
                          >
                            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                              {field.label}
                            </p>
                            <p className="mt-0.5 whitespace-pre-wrap break-words text-[11px] text-[#111827]">
                              {field.value || '—'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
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
