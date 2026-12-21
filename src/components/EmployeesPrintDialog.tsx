import { Printer, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDateTime } from '../utils/storage';

export interface PrintableEmployeeRow {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
  department: string;
  region: string;
  category: string;
  status: string;
  salary: number;
  bonuses: number;
}

interface EmployeesPrintDialogProps {
  open: boolean;
  onClose: () => void;
  employees: PrintableEmployeeRow[];
  activeFiltersSummary: string;
  totalUnfilteredCount: number;
  sectionLabel?: string;
  companyName?: string;
  printedBy?: string;
  initialRowsPerPage?: 25 | 50 | 100;
}

type PageChoice = 'all' | '1' | '2' | '3' | '5' | '10' | 'custom';

const PRINT_TARGET_ATTR = 'employees-selected-report';
const PRODUCTION_DOMAIN = 'https://nexops-enterprise-hub.vercel.app';
const PRESET_COUNTS: Exclude<PageChoice, 'all' | 'custom'>[] = ['1', '2', '3', '5', '10'];

function parseCustomRange(
  raw: string,
  maxPages: number,
): { valid: boolean; start: number; end: number; error?: string } {
  const cleaned = raw.trim();
  if (!cleaned) {
    return { valid: false, start: 1, end: 1, error: 'Enter a page number or range (e.g., 1-4).' };
  }
  const singleMatch = cleaned.match(/^(\d+)$/);
  if (singleMatch) {
    const page = parseInt(singleMatch[1], 10);
    if (page < 1 || page > maxPages) {
      return {
        valid: false,
        start: 1,
        end: maxPages,
        error: `Page must be between 1 and ${maxPages}.`,
      };
    }
    return { valid: true, start: page, end: page };
  }
  const rangeMatch = cleaned.match(/^(\d+)\s*-\s*(\d+)$/);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1], 10);
    const end = parseInt(rangeMatch[2], 10);
    if (start < 1 || end < 1 || start > maxPages || end > maxPages) {
      return {
        valid: false,
        start: 1,
        end: maxPages,
        error: `Range must stay within pages 1 to ${maxPages}.`,
      };
    }
    if (start > end) {
      return {
        valid: false,
        start: end,
        end: start,
        error: 'Start page cannot be greater than end page.',
      };
    }
    return { valid: true, start, end };
  }
  return {
    valid: false,
    start: 1,
    end: 1,
    error: 'Use a single page (e.g., 2) or range (e.g., 1-4).',
  };
}

export function EmployeesPrintDialog({
  open,
  onClose,
  employees,
  activeFiltersSummary,
  totalUnfilteredCount,
  sectionLabel = 'Our Employee',
  companyName = 'NexOps Enterprise Hub',
  printedBy,
  initialRowsPerPage = 25,
}: EmployeesPrintDialogProps) {
  const [pageChoice, setPageChoice] = useState<PageChoice>('all');
  const [customRangeInput, setCustomRangeInput] = useState<string>('1-3');
  const [rowsPerPage, setRowsPerPage] = useState<25 | 50 | 100>(initialRowsPerPage);
  const [generatedAt, setGeneratedAt] = useState<string>(() => new Date().toISOString());

  const cleanupTimerRef = useRef<number | null>(null);
  const previousDocTitleRef = useRef<string | null>(null);

  const totalPages = Math.max(1, Math.ceil(employees.length / rowsPerPage));

  useEffect(() => {
    if (!open) return;
    setRowsPerPage(initialRowsPerPage);
    setPageChoice('all');
    setCustomRangeInput(`1-${Math.min(3, Math.max(1, Math.ceil(employees.length / initialRowsPerPage)))}`);
    setGeneratedAt(new Date().toISOString());
  }, [open, initialRowsPerPage, employees.length]);

  useEffect(() => {
    if (pageChoice !== 'all' && pageChoice !== 'custom') {
      const n = parseInt(pageChoice, 10);
      if (n > totalPages) {
        setPageChoice('all');
      }
    }
  }, [pageChoice, totalPages]);

  const cleanupPrintContext = useCallback(() => {
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    document.documentElement.removeAttribute('data-print-target');
    if (previousDocTitleRef.current !== null) {
      document.title = previousDocTitleRef.current;
      previousDocTitleRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleAfterPrint = () => {
      cleanupPrintContext();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('afterprint', handleAfterPrint);
      cleanupPrintContext();
    };
  }, [open, onClose, cleanupPrintContext]);

  const selection = useMemo(() => {
    if (employees.length === 0) {
      return {
        valid: false,
        startPage: 0,
        endPage: 0,
        pageCount: 0,
        startRow: 0,
        endRow: 0,
        selectedRows: [] as PrintableEmployeeRow[],
        error: 'No employees match the current filters.',
      };
    }

    let startPage = 1;
    let endPage = totalPages;

    if (pageChoice === 'custom') {
      const parsed = parseCustomRange(customRangeInput, totalPages);
      if (!parsed.valid) {
        return {
          valid: false,
          startPage: 0,
          endPage: 0,
          pageCount: 0,
          startRow: 0,
          endRow: 0,
          selectedRows: [] as PrintableEmployeeRow[],
          error: parsed.error,
        };
      }
      startPage = parsed.start;
      endPage = parsed.end;
    } else if (pageChoice !== 'all') {
      const count = Math.min(parseInt(pageChoice, 10), totalPages);
      startPage = 1;
      endPage = count;
    }

    const startIdx = (startPage - 1) * rowsPerPage;
    const endIdxExclusive = Math.min(employees.length, endPage * rowsPerPage);
    const selectedRows = employees.slice(startIdx, endIdxExclusive);

    return {
      valid: selectedRows.length > 0,
      startPage,
      endPage,
      pageCount: endPage - startPage + 1,
      startRow: startIdx + 1,
      endRow: endIdxExclusive,
      selectedRows,
      error: undefined,
    };
  }, [employees, totalPages, rowsPerPage, pageChoice, customRangeInput]);

  const pageChunks = useMemo(() => {
    if (!selection.valid) return [];
    const chunks: { pageNumber: number; startIndex: number; rows: PrintableEmployeeRow[] }[] = [];
    for (let p = selection.startPage; p <= selection.endPage; p += 1) {
      const startIdx = (p - 1) * rowsPerPage;
      const rows = employees.slice(startIdx, Math.min(employees.length, startIdx + rowsPerPage));
      if (rows.length > 0) {
        chunks.push({ pageNumber: p, startIndex: startIdx, rows });
      }
    }
    return chunks;
  }, [employees, rowsPerPage, selection]);

  const selectedTotals = useMemo(() => {
    let salary = 0;
    let bonuses = 0;
    for (const emp of selection.selectedRows) {
      salary += emp.salary;
      bonuses += emp.bonuses;
    }
    const count = selection.selectedRows.length;
    let scopeLabel = `Selected printed rows (Pages ${selection.startPage}–${selection.endPage}: ${count.toLocaleString()} of ${employees.length.toLocaleString()})`;
    if (count > 0 && count === totalUnfilteredCount) {
      scopeLabel = `Full ${totalUnfilteredCount.toLocaleString()}-employee dataset`;
    } else if (count > 0 && count === employees.length) {
      scopeLabel = `Filtered rows (${employees.length.toLocaleString()} of ${totalUnfilteredCount.toLocaleString()})`;
    }
    return {
      count,
      salary,
      bonuses,
      grandTotal: salary + bonuses,
      scopeLabel,
    };
  }, [selection, employees.length, totalUnfilteredCount]);

  const handlePrintSelected = useCallback(() => {
    if (!selection.valid || pageChunks.length === 0) return;
    setGeneratedAt(new Date().toISOString());
    document.documentElement.setAttribute('data-print-target', PRINT_TARGET_ATTR);
    if (previousDocTitleRef.current === null) {
      previousDocTitleRef.current = document.title;
    }
    const labelSuffix =
      selection.pageCount === totalPages
        ? `All ${totalPages} Pages`
        : `Pages ${selection.startPage}-${selection.endPage}`;
    document.title = `${companyName} - ${sectionLabel} (${labelSuffix})`;
    window.requestAnimationFrame(() => {
      window.print();
      cleanupTimerRef.current = window.setTimeout(cleanupPrintContext, 500);
    });
  }, [selection, pageChunks.length, totalPages, companyName, sectionLabel, cleanupPrintContext]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* Pre-Print Page Selection Modal (hidden during print) */}
      <div
        className="no-print fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/65 p-3 sm:p-4 dark:bg-slate-950/80"
        role="dialog"
        aria-modal="true"
        aria-labelledby="employees-print-dialog-title"
      >
        <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
                <Printer className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="employees-print-dialog-title"
                  className="font-display text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100"
                >
                  Print {sectionLabel}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Choose how many pages to print before opening the print dialog
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print options"
              className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Body */}
          <div className="space-y-4 px-5 py-5">
            {/* Side Dropdown Question Row */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <label
                htmlFor="employees-print-page-select"
                className="text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                How many pages to print?
              </label>
              <select
                id="employees-print-page-select"
                aria-label="Select number of pages to print"
                value={pageChoice}
                onChange={(e) => setPageChoice(e.target.value as PageChoice)}
                className="h-9 w-full shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:outline-none sm:w-52 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
              >
                <option value="all">
                  All ({totalPages} {totalPages === 1 ? 'Page' : 'Pages'})
                </option>
                {PRESET_COUNTS.map((cnt) => {
                  const num = parseInt(cnt, 10);
                  const disabled = num > totalPages;
                  return (
                    <option key={cnt} value={cnt} disabled={disabled}>
                      {num} {num === 1 ? 'Page' : 'Pages'}
                      {disabled ? ` (max ${totalPages})` : ` (${Math.min(num * rowsPerPage, employees.length)} rows)`}
                    </option>
                  );
                })}
                <option value="custom">Custom Range (e.g., 1-4)</option>
              </select>
            </div>

            {/* Print Density (Rows per Page) Side Dropdown */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <label
                htmlFor="employees-print-density-select"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Rows per printed page
              </label>
              <select
                id="employees-print-density-select"
                aria-label="Select rows per printed page"
                value={rowsPerPage}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setRowsPerPage(v === 100 ? 100 : v === 50 ? 50 : 25);
                }}
                className="h-9 w-full shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:outline-none sm:w-52 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
              >
                <option value={25}>25 rows / page (Comfortable)</option>
                <option value={50}>50 rows / page (Compact)</option>
                <option value={100}>100 rows / page (Dense)</option>
              </select>
            </div>

            {/* Conditional Custom Range Input */}
            {pageChoice === 'custom' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="employees-print-custom-range"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Custom page range (1–{totalPages})
                  </label>
                  <input
                    id="employees-print-custom-range"
                    type="text"
                    value={customRangeInput}
                    onChange={(e) => setCustomRangeInput(e.target.value)}
                    placeholder={`e.g., 1-${Math.min(4, totalPages)}`}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:outline-none sm:w-44 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-indigo-400"
                  />
                </div>
                {selection.error && (
                  <p role="alert" className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {selection.error}
                  </p>
                )}
              </div>
            )}

            {/* Quick Summary Box */}
            <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 font-medium text-slate-500 dark:text-slate-400">
                  Selected Rows
                </dt>
                <dd className="text-right font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {selection.valid
                    ? `${selection.selectedRows.length.toLocaleString()} (${selection.startRow.toLocaleString()}–${selection.endRow.toLocaleString()} of ${employees.length.toLocaleString()})`
                    : '0'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 font-medium text-slate-500 dark:text-slate-400">
                  Estimated Pages
                </dt>
                <dd className="text-right font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {selection.valid
                    ? `${selection.pageCount} ${selection.pageCount === 1 ? 'page' : 'pages'} of ${totalPages}${
                        selection.startPage === selection.endPage
                          ? ` (Page ${selection.startPage})`
                          : ` (Pages ${selection.startPage}–${selection.endPage})`
                      }`
                    : '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 font-medium text-slate-500 dark:text-slate-400">
                  Active Filters
                </dt>
                <dd className="min-w-0 break-words text-right text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  {activeFiltersSummary}
                  {employees.length !== totalUnfilteredCount && (
                    <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                      ({employees.length.toLocaleString()} of {totalUnfilteredCount.toLocaleString()})
                    </span>
                  )}
                </dd>
              </div>
              {selection.valid && (
                <div className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Salaries (PKR)
                    </dt>
                    <dd className="font-mono text-[11px] font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                      {selectedTotals.salary.toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Bonuses (PKR)
                    </dt>
                    <dd className="font-mono text-[11px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {selectedTotals.bonuses.toLocaleString()}
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#0F172A] dark:text-indigo-300">
                      Grand Total
                    </dt>
                    <dd className="font-mono text-[11px] font-bold text-[#0F172A] tabular-nums dark:text-white">
                      {selectedTotals.grandTotal.toLocaleString()}
                    </dd>
                  </div>
                </div>
              )}
              <div className="border-t border-slate-200 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Printouts always use a crisp white background (#FFFFFF) with high-contrast dark text (#0F172A) and repeating table headers, even while Dark Mode is active on screen.
              </div>
            </dl>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selection.valid}
              onClick={handlePrintSelected}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Selected</span>
            </button>
          </div>
        </div>
      </div>

      {/* Print-Only Portal Sheet: Strictly slices & renders ONLY the chosen pages */}
      <div
        id="employees-selected-print-sheet"
        className="employees-selected-print-root hidden bg-white text-[#0F172A]"
        aria-hidden="true"
      >
        {pageChunks.map((chunk, chunkIdx) => (
          <section
            key={`print-page-${chunk.pageNumber}`}
            className={`employees-print-page ${
              chunkIdx < pageChunks.length - 1 ? 'employees-print-page-break' : ''
            }`}
          >
            <header className="mb-3 flex items-start justify-between gap-4 border-b-2 border-[#0F172A] pb-2">
              <div>
                <p className="text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                  {companyName}
                </p>
                <h1 className="text-base font-bold text-[#0F172A]">
                  {sectionLabel} Printout
                </h1>
                <p className="text-[10px] text-slate-600">
                  Filters: {activeFiltersSummary} · {PRODUCTION_DOMAIN}
                </p>
              </div>
              <div className="text-right text-[10px] text-slate-700">
                <p className="font-bold text-[#0F172A]">
                  Page {chunk.pageNumber} of {totalPages}
                </p>
                <p>
                  Showing {chunk.startIndex + 1}–{chunk.startIndex + chunk.rows.length} of{' '}
                  {employees.length.toLocaleString()}
                </p>
                <p>
                  {formatDateTime(generatedAt)}
                  {printedBy ? ` · ${printedBy}` : ''}
                </p>
              </div>
            </header>

            <table className="w-full border-collapse border border-slate-300 text-left text-[10px] leading-snug text-[#111827]">
              <thead>
                <tr className="bg-slate-100 text-[#0F172A]">
                  <th className="border border-slate-300 px-1.5 py-1 text-center font-bold">#</th>
                  <th className="border border-slate-300 px-1.5 py-1 font-bold whitespace-nowrap">Code</th>
                  <th className="border border-slate-300 px-1.5 py-1 font-bold">Employee Name</th>
                  <th className="border border-slate-300 px-1.5 py-1 font-bold">Designation</th>
                  <th className="border border-slate-300 px-1.5 py-1 font-bold">Department</th>
                  <th className="border border-slate-300 px-1.5 py-1 font-bold">Region</th>
                  <th className="border border-slate-300 px-1.5 py-1 font-bold">Category</th>
                  <th className="border border-slate-300 px-1.5 py-1 text-center font-bold">Status</th>
                  <th className="border border-slate-300 px-1.5 py-1 text-right font-bold whitespace-nowrap">Salary (PKR)</th>
                  <th className="border border-slate-300 px-1.5 py-1 text-right font-bold whitespace-nowrap">Bonuses (PKR)</th>
                </tr>
              </thead>
              <tbody>
                {chunk.rows.map((emp, rowIdx) => (
                  <tr key={`${chunk.pageNumber}-${emp.id}-${rowIdx}`}>
                    <td className="border border-slate-200 px-1.5 py-0.5 text-center font-mono tabular-nums text-slate-600">
                      {chunk.startIndex + rowIdx + 1}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5 font-mono font-semibold whitespace-nowrap text-[#0F172A]">
                      {emp.employeeCode}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5 font-semibold text-[#0F172A]">
                      {emp.name}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5">{emp.designation}</td>
                    <td className="border border-slate-200 px-1.5 py-0.5">{emp.department}</td>
                    <td className="border border-slate-200 px-1.5 py-0.5 whitespace-nowrap">
                      {emp.region}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5">{emp.category}</td>
                    <td className="border border-slate-200 px-1.5 py-0.5 text-center font-semibold">
                      {emp.status}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {emp.salary.toLocaleString()}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {emp.bonuses.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {chunkIdx === pageChunks.length - 1 && (
              <section
                aria-label="Printed employee compensation totals"
                className="employees-totals-summary print-avoid-break mt-3 border-2 border-[#0F172A] bg-white px-3 py-2.5 text-[#0F172A]"
              >
                <div className="mb-1.5 flex items-baseline justify-between gap-2 border-b border-slate-300 pb-1">
                  <h2 className="text-[11px] font-bold uppercase tracking-wide text-[#0F172A]">
                    End-of-Report Compensation Totals
                  </h2>
                  <span className="text-[10px] font-semibold text-[#111827]">
                    Scope: {selectedTotals.scopeLabel}
                  </span>
                </div>
                <dl className="grid grid-cols-4 gap-2 text-[10.5px]">
                  <div className="border border-slate-300 bg-white px-2 py-1.5">
                    <dt className="text-[9px] font-bold uppercase tracking-wide text-slate-600">
                      Total Employees
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                      {selectedTotals.count.toLocaleString()}
                    </dd>
                  </div>
                  <div className="border border-slate-300 bg-white px-2 py-1.5">
                    <dt className="text-[9px] font-bold uppercase tracking-wide text-slate-600">
                      Total Salaries (PKR)
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                      PKR {selectedTotals.salary.toLocaleString()}
                    </dd>
                  </div>
                  <div className="border border-slate-300 bg-white px-2 py-1.5">
                    <dt className="text-[9px] font-bold uppercase tracking-wide text-slate-600">
                      Total Bonuses (PKR)
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                      PKR {selectedTotals.bonuses.toLocaleString()}
                    </dd>
                  </div>
                  <div className="border border-[#0F172A] bg-white px-2 py-1.5">
                    <dt className="text-[9px] font-bold uppercase tracking-wide text-[#0F172A]">
                      Grand Total (Salary + Bonus)
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                      PKR {selectedTotals.grandTotal.toLocaleString()}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
          </section>
        ))}
      </div>
    </>,
    document.body,
  );
}
