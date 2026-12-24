import { Download, Printer, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildDefaultWorkersView,
  ENTERPRISE_EMPLOYEES,
  type EmployeeApprovalOutcome,
} from '../data/enterpriseDataset';
import {
  CompanyProject,
  OperationalRequest,
  ProjectOutcomeStatus,
} from '../types/nexops';
import { exportProjectsToExcel } from '../utils/excelExport';
import {
  convertCurrency,
  formatCurrency,
  formatDateTime,
  getBudgetUtilizationPct,
} from '../utils/storage';

interface ProjectsPrintHistoryModalProps {
  open: boolean;
  onClose: () => void;
  projects: CompanyProject[];
  requests: OperationalRequest[];
  totalUnfilteredCount?: number;
  activeFiltersSummary?: string;
  printedBy?: string;
}

type SelectionChoice = 'all' | '1' | '2' | '3' | '5' | 'custom_records' | 'custom_pages';

const PRINT_TARGET_ATTR = 'projects-employees-report';
const PRODUCTION_DOMAIN = 'https://nexops-enterprise-hub.vercel.app';
const PRESET_COUNTS: Exclude<SelectionChoice, 'all' | 'custom_records' | 'custom_pages'>[] = [
  '1',
  '2',
  '3',
  '5',
];

function resolveProjectOutcome(proj: CompanyProject): ProjectOutcomeStatus {
  if (proj.outcomeStatus) return proj.outcomeStatus;
  if (proj.status === 'Completed') return 'Passed';
  if (proj.status === 'On Hold') return 'Dropped';
  return 'Active';
}

function getOutcomeBadgeClasses(outcome: ProjectOutcomeStatus | EmployeeApprovalOutcome): string {
  if (outcome === 'Passed') {
    return 'border-emerald-300 bg-emerald-50 text-emerald-800';
  }
  if (outcome === 'Dropped') {
    return 'border-rose-300 bg-rose-50 text-rose-800';
  }
  return 'border-blue-300 bg-blue-50 text-blue-800';
}

function formatPkr(amount: number): string {
  return `PKR ${Math.round(amount).toLocaleString()}`;
}

function parseNumericRange(
  raw: string,
  maxValue: number,
  unitSingular: string,
  unitPlural: string,
  exampleRange: string,
): { valid: boolean; start: number; end: number; error?: string } {
  const cleaned = raw.trim();
  if (!cleaned) {
    return {
      valid: false,
      start: 1,
      end: 1,
      error: `Enter a ${unitSingular} number or range (e.g., ${exampleRange}).`,
    };
  }
  const singleMatch = cleaned.match(/^(\d+)$/);
  if (singleMatch) {
    const val = parseInt(singleMatch[1], 10);
    if (val < 1 || val > maxValue) {
      return {
        valid: false,
        start: 1,
        end: maxValue,
        error: `${unitSingular[0].toUpperCase()}${unitSingular.slice(1)} must be between 1 and ${maxValue.toLocaleString()}.`,
      };
    }
    return { valid: true, start: val, end: val };
  }
  const rangeMatch = cleaned.match(/^(\d+)\s*[-–to]+\s*(\d+)$/i);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1], 10);
    const end = parseInt(rangeMatch[2], 10);
    if (start < 1 || end < 1 || start > maxValue || end > maxValue) {
      return {
        valid: false,
        start: 1,
        end: maxValue,
        error: `Range must stay within ${unitPlural} 1 to ${maxValue.toLocaleString()}.`,
      };
    }
    if (start > end) {
      return {
        valid: false,
        start: end,
        end: start,
        error: `Start ${unitSingular} cannot be greater than end ${unitSingular}.`,
      };
    }
    return { valid: true, start, end };
  }
  return {
    valid: false,
    start: 1,
    end: 1,
    error: `Use a single ${unitSingular} (e.g., 1) or range (e.g., ${exampleRange}).`,
  };
}

export function ProjectsPrintHistoryModal({
  open,
  onClose,
  projects,
  requests,
  totalUnfilteredCount,
  activeFiltersSummary = 'All projects / clients (no filters)',
  printedBy,
}: ProjectsPrintHistoryModalProps) {
  const [selectionChoice, setSelectionChoice] = useState<SelectionChoice>('all');
  const [projectsPerPage, setProjectsPerPage] = useState<2 | 4 | 6 | 10>(4);
  const [customRecordsInput, setCustomRecordsInput] = useState<string>('1-4');
  const [customPagesInput, setCustomPagesInput] = useState<string>('1-2');
  const [includeEmployeesHistory, setIncludeEmployeesHistory] = useState<boolean>(false);
  const [generatedAt, setGeneratedAt] = useState<string>(() => new Date().toISOString());

  const cleanupTimerRef = useRef<number | null>(null);
  const previousDocTitleRef = useRef<string | null>(null);

  const effectiveTotalCount = totalUnfilteredCount ?? projects.length;
  const totalPages = Math.max(1, Math.ceil(projects.length / projectsPerPage));

  useEffect(() => {
    if (!open) return;
    setSelectionChoice('all');
    setProjectsPerPage(4);
    setCustomRecordsInput(`1-${Math.min(4, Math.max(1, projects.length))}`);
    setCustomPagesInput(`1-${Math.min(2, Math.max(1, Math.ceil(projects.length / 4)))}`);
    setIncludeEmployeesHistory(false);
    setGeneratedAt(new Date().toISOString());
  }, [open, projects.length]);

  useEffect(() => {
    if (
      selectionChoice !== 'all' &&
      selectionChoice !== 'custom_records' &&
      selectionChoice !== 'custom_pages'
    ) {
      const n = parseInt(selectionChoice, 10);
      if (n > totalPages) {
        setSelectionChoice('all');
      }
    }
  }, [selectionChoice, totalPages]);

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
      if (e.key === 'Escape') {
        onClose();
      }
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
    if (projects.length === 0) {
      return {
        valid: false,
        startPage: 0,
        endPage: 0,
        startRecord: 0,
        endRecord: 0,
        selectedProjects: [] as CompanyProject[],
        error: 'No projects or clients match the current filters.',
      };
    }

    if (selectionChoice === 'custom_records') {
      const parsed = parseNumericRange(
        customRecordsInput,
        projects.length,
        'record',
        'records',
        `1-${Math.min(4, projects.length)}`,
      );
      if (!parsed.valid) {
        return {
          valid: false,
          startPage: 0,
          endPage: 0,
          startRecord: 0,
          endRecord: 0,
          selectedProjects: [] as CompanyProject[],
          error: parsed.error,
        };
      }
      const selectedProjects = projects.slice(parsed.start - 1, parsed.end);
      const pageCount = Math.max(1, Math.ceil(selectedProjects.length / projectsPerPage));
      return {
        valid: selectedProjects.length > 0,
        startPage: 1,
        endPage: pageCount,
        startRecord: parsed.start,
        endRecord: parsed.end,
        selectedProjects,
        error: undefined,
      };
    }

    let startPage = 1;
    let endPage = totalPages;

    if (selectionChoice === 'custom_pages') {
      const parsed = parseNumericRange(
        customPagesInput,
        totalPages,
        'page',
        'pages',
        `1-${Math.min(2, totalPages)}`,
      );
      if (!parsed.valid) {
        return {
          valid: false,
          startPage: 0,
          endPage: 0,
          startRecord: 0,
          endRecord: 0,
          selectedProjects: [] as CompanyProject[],
          error: parsed.error,
        };
      }
      startPage = parsed.start;
      endPage = parsed.end;
    } else if (selectionChoice !== 'all') {
      const count = Math.min(parseInt(selectionChoice, 10), totalPages);
      startPage = 1;
      endPage = count;
    }

    const startIdx = (startPage - 1) * projectsPerPage;
    const endIdxExclusive = Math.min(projects.length, endPage * projectsPerPage);
    const selectedProjects = projects.slice(startIdx, endIdxExclusive);

    return {
      valid: selectedProjects.length > 0,
      startPage,
      endPage,
      startRecord: startIdx + 1,
      endRecord: endIdxExclusive,
      selectedProjects,
      error: undefined,
    };
  }, [projects, totalPages, projectsPerPage, selectionChoice, customRecordsInput, customPagesInput]);

  const pageChunks = useMemo(() => {
    if (!selection.valid) return [];
    const chunks: { pageNumber: number; startIndex: number; items: CompanyProject[] }[] = [];
    const selected = selection.selectedProjects;
    const totalSelectedPages = Math.max(1, Math.ceil(selected.length / projectsPerPage));
    for (let i = 0; i < totalSelectedPages; i += 1) {
      const sliceStart = i * projectsPerPage;
      const items = selected.slice(sliceStart, sliceStart + projectsPerPage);
      if (items.length > 0) {
        chunks.push({
          pageNumber: i + 1,
          startIndex: selection.startRecord - 1 + sliceStart,
          items,
        });
      }
    }
    return chunks;
  }, [projectsPerPage, selection]);

  const linkedRequestCountByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const req of requests) {
      const key = (req.projectCode || '').trim().toUpperCase();
      if (!key) continue;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [requests]);

  const projectSummary = useMemo(() => {
    let passed = 0;
    let active = 0;
    let dropped = 0;
    let totalBudgetPkr = 0;
    let totalReceivedPkr = 0;
    let totalInvestedPkr = 0;
    let totalParticipants = 0;

    for (const proj of selection.selectedProjects) {
      const outcome = resolveProjectOutcome(proj);
      if (outcome === 'Passed') passed += 1;
      else if (outcome === 'Dropped') dropped += 1;
      else active += 1;

      const cur = proj.currency || 'PKR';
      const budget = proj.estimatedBudget ?? proj.amountReceived ?? 0;
      const received = proj.amountReceived ?? proj.estimatedBudget ?? 0;
      const invested = proj.amountInvested ?? proj.actualSpend ?? 0;
      totalBudgetPkr += convertCurrency(budget, cur, 'PKR');
      totalReceivedPkr += convertCurrency(received, cur, 'PKR');
      totalInvestedPkr += convertCurrency(invested, cur, 'PKR');
      totalParticipants += proj.workHistory?.length ?? 0;
    }

    return {
      total: selection.selectedProjects.length,
      passed,
      active,
      dropped,
      totalBudgetPkr,
      totalReceivedPkr,
      totalInvestedPkr,
      netBalancePkr: totalReceivedPkr - totalInvestedPkr,
      totalParticipants,
    };
  }, [selection.selectedProjects]);

  const employeeSummary = useMemo(() => {
    let passed = 0;
    let active = 0;
    let dropped = 0;
    let managers = 0;
    let totalSalary = 0;
    let totalBonuses = 0;

    for (const emp of ENTERPRISE_EMPLOYEES) {
      if (emp.approvalOutcome === 'Passed') passed += 1;
      else if (emp.approvalOutcome === 'Dropped') dropped += 1;
      else active += 1;
      if (emp.isManager) managers += 1;
      totalSalary += emp.salary;
      totalBonuses += emp.bonuses;
    }

    return {
      total: ENTERPRISE_EMPLOYEES.length,
      passed,
      active,
      dropped,
      managers,
      totalSalary,
      totalBonuses,
      grandTotal: totalSalary + totalBonuses,
    };
  }, []);

  const handlePrintSelected = useCallback(() => {
    if (!selection.valid || pageChunks.length === 0) return;
    setGeneratedAt(new Date().toISOString());
    document.documentElement.setAttribute('data-print-target', PRINT_TARGET_ATTR);
    if (previousDocTitleRef.current === null) {
      previousDocTitleRef.current = document.title;
    }
    const labelSuffix =
      selection.selectedProjects.length === projects.length && selection.startRecord === 1
        ? `All ${projects.length} Projects`
        : `Projects ${selection.startRecord}-${selection.endRecord}`;
    document.title = `NexOps Enterprise Hub - Projects & Clients (${labelSuffix}${
      includeEmployeesHistory ? ' + Full Employees History' : ''
    })`;
    window.requestAnimationFrame(() => {
      window.print();
      cleanupTimerRef.current = window.setTimeout(cleanupPrintContext, 500);
    });
  }, [selection, pageChunks.length, projects.length, includeEmployeesHistory, cleanupPrintContext]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <>
      {/* Pre-Print Page Selection Modal (hidden during print) */}
      <div
        className="no-print fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/65 p-3 sm:p-4 dark:bg-slate-950/80"
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-print-dialog-title"
      >
        <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/70">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
                <Printer className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="projects-print-dialog-title"
                  className="font-display text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100"
                >
                  Print Projects / Clients
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Choose how many pages or records to print before opening the print dialog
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
                htmlFor="projects-print-page-select"
                className="text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                How many pages / records to print?
              </label>
              <select
                id="projects-print-page-select"
                aria-label="Select pages or project records to print"
                value={selectionChoice}
                onChange={(e) => setSelectionChoice(e.target.value as SelectionChoice)}
                className="h-9 w-full shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:outline-none sm:w-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
              >
                <option value="all">
                  All ({projects.length} {projects.length === 1 ? 'record' : 'records'} · {totalPages}{' '}
                  {totalPages === 1 ? 'Page' : 'Pages'})
                </option>
                {PRESET_COUNTS.map((cnt) => {
                  const num = parseInt(cnt, 10);
                  const disabled = num > totalPages;
                  const endPreview = Math.min(num * projectsPerPage, projects.length);
                  return (
                    <option key={cnt} value={cnt} disabled={disabled}>
                      {num} {num === 1 ? 'Page' : 'Pages'}
                      {disabled ? ` (max ${totalPages})` : ` (Records 1–${endPreview})`}
                    </option>
                  );
                })}
                <option value="custom_records">Custom Record Range (e.g., 1-5)</option>
                <option value="custom_pages">Custom Page Range (e.g., 1-2)</option>
              </select>
            </div>

            {/* Print Density Side Dropdown */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <label
                htmlFor="projects-print-density-select"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Records per printed page
              </label>
              <select
                id="projects-print-density-select"
                aria-label="Select projects per printed page"
                value={projectsPerPage}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setProjectsPerPage(v === 10 ? 10 : v === 6 ? 6 : v === 2 ? 2 : 4);
                }}
                className="h-9 w-full shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:outline-none sm:w-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
              >
                <option value={2}>2 records / page (Detailed)</option>
                <option value={4}>4 records / page (Comfortable)</option>
                <option value={6}>6 records / page (Compact)</option>
                <option value={10}>10 records / page (Dense)</option>
              </select>
            </div>

            {/* Conditional Custom Record Range Input */}
            {selectionChoice === 'custom_records' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="projects-print-custom-records"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Record range (1–{projects.length})
                  </label>
                  <input
                    id="projects-print-custom-records"
                    type="text"
                    value={customRecordsInput}
                    onChange={(e) => setCustomRecordsInput(e.target.value)}
                    placeholder={`e.g., 1-${Math.min(5, Math.max(1, projects.length))}`}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:outline-none sm:w-48 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-indigo-400"
                  />
                </div>
                {selection.error && (
                  <p role="alert" className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {selection.error}
                  </p>
                )}
              </div>
            )}

            {/* Conditional Custom Page Range Input */}
            {selectionChoice === 'custom_pages' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="projects-print-custom-pages"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Custom page range (1–{totalPages})
                  </label>
                  <input
                    id="projects-print-custom-pages"
                    type="text"
                    value={customPagesInput}
                    onChange={(e) => setCustomPagesInput(e.target.value)}
                    placeholder={`e.g., 1-${Math.min(2, totalPages)}`}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:outline-none sm:w-48 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-indigo-400"
                  />
                </div>
                {selection.error && (
                  <p role="alert" className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {selection.error}
                  </p>
                )}
              </div>
            )}

            {/* Optional Full Employee Print History Toggle */}
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <input
                type="checkbox"
                checked={includeEmployeesHistory}
                onChange={(e) => setIncludeEmployeesHistory(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-[#0F172A] dark:accent-indigo-500"
              />
              <span className="text-slate-700 dark:text-slate-200">
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  Include full &ldquo;Our Employee&rdquo; print history ({employeeSummary.total.toLocaleString()} employees)
                </strong>
                <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
                  Unchecked prints only the selected Projects / Clients pages above.
                </span>
              </span>
            </label>

            {/* Concise Summary Box */}
            <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 font-medium text-slate-500 dark:text-slate-400">
                  Selected Projects / Clients
                </dt>
                <dd className="text-right font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {selection.valid
                    ? `${selection.startRecord}–${selection.endRecord} (${projectSummary.total} of ${projects.length})`
                    : '0'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 font-medium text-slate-500 dark:text-slate-400">
                  Estimated Pages
                </dt>
                <dd className="text-right font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {selection.valid
                    ? `${pageChunks.length} ${pageChunks.length === 1 ? 'page' : 'pages'}${
                        selectionChoice === 'custom_records'
                          ? ` (${projectsPerPage}/page)`
                          : ` of ${totalPages}`
                      }${includeEmployeesHistory ? ' + Employee history' : ''}`
                    : '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 font-medium text-slate-500 dark:text-slate-400">
                  Active Filters
                </dt>
                <dd className="min-w-0 break-words text-right text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  {activeFiltersSummary}
                  {projects.length !== effectiveTotalCount && (
                    <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                      ({projects.length} of {effectiveTotalCount})
                    </span>
                  )}
                </dd>
              </div>
              {selection.valid && (
                <div className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Total Budget
                    </dt>
                    <dd className="font-mono text-[11px] font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                      {formatPkr(projectSummary.totalBudgetPkr)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Total Received
                    </dt>
                    <dd className="font-mono text-[11px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatPkr(projectSummary.totalReceivedPkr)}
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Total Invested
                    </dt>
                    <dd className="font-mono text-[11px] font-bold text-[#0F172A] tabular-nums dark:text-white">
                      {formatPkr(projectSummary.totalInvestedPkr)}
                    </dd>
                  </div>
                </div>
              )}
              <div className="border-t border-slate-200 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Printouts always use a crisp white background (#FFFFFF) with high-contrast dark text (#0F172A), even while Dark Mode is active on screen.
              </div>
            </dl>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              disabled={!selection.valid}
              onClick={() => {
                if (!selection.valid) return;
                const label =
                  selection.selectedProjects.length === projects.length && selection.startRecord === 1
                    ? `All_${projects.length}`
                    : `Rows_${selection.startRecord}-${selection.endRecord}`;
                exportProjectsToExcel(
                  selection.selectedProjects,
                  `NexOps_Projects_Clients_${label}.xlsx`,
                );
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export Selected (.xlsx)</span>
            </button>
            <div className="flex items-center gap-2">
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
      </div>

      {/* Print-Only Portal Sheet: Strictly renders ONLY the selected Projects / Clients pages */}
      <div
        id="projects-employees-print-sheet"
        className="projects-employees-print-root hidden bg-white text-[#0F172A]"
        aria-hidden="true"
      >
        {pageChunks.map((chunk, chunkIdx) => (
          <section
            key={`projects-print-page-${chunk.pageNumber}`}
            className={`projects-print-page ${
              chunkIdx < pageChunks.length - 1 || includeEmployeesHistory
                ? 'projects-print-page-break'
                : ''
            }`}
          >
            {/* Page Header */}
            <header className="mb-3 flex items-start justify-between gap-4 border-b-2 border-[#0F172A] pb-2.5">
              <div>
                <p className="text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                  NexOps Enterprise Hub
                </p>
                <h1 className="mt-0.5 font-display text-lg font-bold text-[#0F172A]">
                  Projects / Clients Printout
                </h1>
                <p className="mt-0.5 text-[10px] text-slate-600">
                  Filters: {activeFiltersSummary} · {PRODUCTION_DOMAIN}
                </p>
              </div>
              <div className="text-right text-[10px] text-slate-700">
                <p className="font-bold text-[#0F172A]">
                  Page {chunk.pageNumber} of {pageChunks.length}
                </p>
                <p>
                  Showing {chunk.startIndex + 1}–{chunk.startIndex + chunk.items.length} of{' '}
                  {projects.length}
                </p>
                <p>
                  {formatDateTime(generatedAt)}
                  {printedBy ? ` · ${printedBy}` : ''}
                </p>
              </div>
            </header>

            {/* Selected Project Cards */}
            <div className="space-y-2.5">
              {chunk.items.map((proj) => {
                const outcome = resolveProjectOutcome(proj);
                const cur = proj.currency || 'PKR';
                const received = proj.amountReceived ?? proj.estimatedBudget ?? 0;
                const invested = proj.amountInvested ?? proj.actualSpend ?? 0;
                const balance = received - invested;
                const utilPct = getBudgetUtilizationPct(received, invested);
                const linkedCount = linkedRequestCountByCode.get(proj.code.trim().toUpperCase()) ?? 0;
                const history = proj.workHistory ?? [];

                return (
                  <article
                    key={proj.id}
                    className="print-avoid-break rounded-lg border border-slate-300 bg-white p-3 text-[11px] text-[#111827]"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-1.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-[#0F172A]">
                            {proj.code}
                          </span>
                          <h2 className="font-display text-xs font-bold text-[#0F172A]">
                            {proj.name}
                          </h2>
                          <span
                            className={`print-color-exact inline-flex items-center rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${getOutcomeBadgeClasses(
                              outcome,
                            )}`}
                          >
                            {outcome}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-slate-600">
                          {proj.type} · Dept: {proj.department} · Lead: {proj.leadManager} ·{' '}
                          Target Hours: {proj.budgetHours.toLocaleString()}h · Linked Requests: {linkedCount}
                        </p>
                      </div>

                      <div className="shrink-0 text-right font-mono text-[10px] tabular-nums">
                        <p>
                          <span className="font-semibold text-slate-700">Received:</span>{' '}
                          {formatCurrency(received, cur)}
                        </p>
                        <p>
                          <span className="font-semibold text-slate-700">Invested:</span>{' '}
                          {formatCurrency(invested, cur)} ({utilPct}%)
                        </p>
                        <p>
                          <span className="font-semibold text-slate-700">Balance:</span>{' '}
                          {balance >= 0
                            ? `${formatCurrency(balance, cur)} remaining`
                            : `${formatCurrency(Math.abs(balance), cur)} over`}
                        </p>
                      </div>
                    </div>

                    {proj.summary && (
                      <p className="mt-1.5 text-[10.5px] leading-snug text-[#111827]">
                        <span className="font-bold text-[#0F172A]">Summary:</span> {proj.summary}
                      </p>
                    )}
                    <p className="mt-1 text-[10.5px] leading-snug text-[#111827]">
                      <span className="font-bold text-[#0F172A]">Workers View:</span>{' '}
                      {proj.workersView || buildDefaultWorkersView(proj)}
                    </p>

                    {history.length > 0 && (
                      <div className="mt-2 border-t border-slate-200 pt-1.5">
                        <p className="text-[10px] font-bold text-[#0F172A]">
                          Participation &amp; Work History ({history.length})
                        </p>
                        <div className="mt-1 grid grid-cols-2 gap-1.5">
                          {history.map((entry) => (
                            <div
                              key={entry.id}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[9.5px]"
                            >
                              <div className="flex items-baseline justify-between gap-1">
                                <span className="font-bold text-[#0F172A]">
                                  {entry.contributorName}
                                </span>
                                <span className="font-mono text-[9px] text-slate-600">
                                  {entry.milestoneTag} · {entry.dateLabel}
                                </span>
                              </div>
                              <p className="text-[9px] text-slate-600">
                                {entry.contributorRole} · {entry.contributorDepartment}
                              </p>
                              <p className="mt-0.5 leading-snug text-[#111827]">
                                {entry.workSummary}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {chunkIdx === pageChunks.length - 1 && (
              <table
                aria-label="Selected projects and clients totals"
                className="print-avoid-break mt-3 w-full border-collapse border-2 border-[#0F172A] bg-white text-[10.5px] text-[#0F172A]"
              >
                <tfoot className="print-avoid-break">
                  <tr className="bg-white font-bold text-[#0F172A]">
                    <td className="border-t-2 border-r border-b border-l border-[#0F172A] px-2.5 py-2 text-left text-[10.5px] font-bold whitespace-nowrap text-[#0F172A]">
                      Total ({projectSummary.total})
                    </td>
                    <td className="border-t-2 border-r border-b border-[#0F172A] px-2.5 py-2 text-right font-mono text-[10.5px] font-bold tabular-nums whitespace-nowrap text-[#0F172A]">
                      <span className="mr-1.5 font-sans text-[9.5px] font-semibold uppercase tracking-wide text-slate-600">
                        Total Budget:
                      </span>
                      {formatPkr(projectSummary.totalBudgetPkr)}
                    </td>
                    <td className="border-t-2 border-r border-b border-[#0F172A] px-2.5 py-2 text-right font-mono text-[10.5px] font-bold tabular-nums whitespace-nowrap text-[#0F172A]">
                      <span className="mr-1.5 font-sans text-[9.5px] font-semibold uppercase tracking-wide text-slate-600">
                        Total Received:
                      </span>
                      {formatPkr(projectSummary.totalReceivedPkr)}
                    </td>
                    <td className="border-t-2 border-r border-b border-[#0F172A] px-2.5 py-2 text-right font-mono text-[10.5px] font-bold tabular-nums whitespace-nowrap text-[#0F172A]">
                      <span className="mr-1.5 font-sans text-[9.5px] font-semibold uppercase tracking-wide text-slate-600">
                        Total Invested:
                      </span>
                      {formatPkr(projectSummary.totalInvestedPkr)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </section>
        ))}

        {/* Optional Section 2: Complete "Our Employee" Print History (All 1,150 Employees) */}
        {includeEmployeesHistory && (
          <section
            aria-labelledby="print-employees-history-heading"
            className="space-y-2 pt-2"
          >
            <header className="flex items-baseline justify-between gap-2 border-b-2 border-[#0F172A] pb-2">
              <h2
                id="print-employees-history-heading"
                className="font-display text-base font-bold text-[#0F172A]"
              >
                Full &ldquo;Our Employee&rdquo; Print History ({employeeSummary.total.toLocaleString()} Employees)
              </h2>
              <span className="text-[10px] text-slate-600">
                Passed: {employeeSummary.passed} · Active: {employeeSummary.active} · Dropped: {employeeSummary.dropped} · Managers: {employeeSummary.managers}
              </span>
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
                {ENTERPRISE_EMPLOYEES.map((emp, idx) => (
                  <tr key={emp.id}>
                    <td className="border border-slate-200 px-1.5 py-0.5 text-center font-mono tabular-nums text-slate-600">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5 font-mono font-semibold whitespace-nowrap text-[#0F172A]">
                      {emp.employeeCode}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5 font-semibold text-[#0F172A]">
                      {emp.name}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5">{emp.designation}</td>
                    <td className="border border-slate-200 px-1.5 py-0.5">{emp.department}</td>
                    <td className="border border-slate-200 px-1.5 py-0.5 whitespace-nowrap">{emp.region}</td>
                    <td className="border border-slate-200 px-1.5 py-0.5">
                      {emp.isManager ? `${emp.staffCategory} (Mgr)` : emp.staffCategory}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-0.5 text-center font-semibold">
                      {emp.approvalOutcome}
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
              <tfoot className="print-avoid-break">
                <tr className="bg-white font-bold text-[#0F172A]">
                  <td
                    colSpan={8}
                    className="border-t-2 border-r border-b border-l border-[#0F172A] px-2 py-1.5 text-right text-[10px] font-bold text-[#0F172A]"
                  >
                    Total
                  </td>
                  <td className="border-t-2 border-r border-b border-[#0F172A] px-1.5 py-1.5 text-right font-mono text-[10px] font-bold tabular-nums whitespace-nowrap text-[#0F172A]">
                    PKR {employeeSummary.totalSalary.toLocaleString()}
                  </td>
                  <td className="border-t-2 border-r border-b border-[#0F172A] px-1.5 py-1.5 text-right font-mono text-[10px] font-bold tabular-nums whitespace-nowrap text-[#0F172A]">
                    PKR {employeeSummary.totalBonuses.toLocaleString()}
                  </td>
                </tr>
                <tr className="bg-white font-bold text-[#0F172A]">
                  <td
                    colSpan={8}
                    className="border-r border-b border-l border-[#0F172A] px-2 py-1.5 text-right text-[10px] font-bold text-[#0F172A]"
                  >
                    Combined Total (Salary + Bonus)
                  </td>
                  <td
                    colSpan={2}
                    className="border-r border-b border-[#0F172A] px-1.5 py-1.5 text-right font-mono text-[10.5px] font-bold tabular-nums whitespace-nowrap text-[#0F172A]"
                  >
                    PKR {employeeSummary.grandTotal.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>
        )}
      </div>
    </>,
    document.body,
  );
}
