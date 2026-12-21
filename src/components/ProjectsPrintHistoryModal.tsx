import { Printer, X } from 'lucide-react';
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
  printedBy?: string;
}

const PRINT_TARGET_ATTR = 'projects-employees-report';
const PRODUCTION_DOMAIN = 'https://nexops-enterprise-hub.vercel.app';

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

export function ProjectsPrintHistoryModal({
  open,
  onClose,
  projects,
  requests,
  printedBy,
}: ProjectsPrintHistoryModalProps) {
  const [generatedAt, setGeneratedAt] = useState<string>(() => new Date().toISOString());
  const cleanupTimerRef = useRef<number | null>(null);
  const previousDocTitleRef = useRef<string | null>(null);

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
    setGeneratedAt(new Date().toISOString());

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const handleBeforePrint = () => {
      setGeneratedAt(new Date().toISOString());
      document.documentElement.setAttribute('data-print-target', PRINT_TARGET_ATTR);
      if (previousDocTitleRef.current === null) {
        previousDocTitleRef.current = document.title;
        document.title = 'NexOps Enterprise Hub - Projects & Full Employees Print History';
      }
    };
    const handleAfterPrint = () => {
      cleanupPrintContext();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      cleanupPrintContext();
    };
  }, [open, onClose, cleanupPrintContext]);

  const handlePrintNow = useCallback(() => {
    setGeneratedAt(new Date().toISOString());
    document.documentElement.setAttribute('data-print-target', PRINT_TARGET_ATTR);
    if (previousDocTitleRef.current === null) {
      previousDocTitleRef.current = document.title;
    }
    document.title = 'NexOps Enterprise Hub - Projects & Full Employees Print History';
    window.print();
    cleanupTimerRef.current = window.setTimeout(cleanupPrintContext, 500);
  }, [cleanupPrintContext]);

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
    let totalReceivedPkr = 0;
    let totalInvestedPkr = 0;
    let totalParticipants = 0;

    for (const proj of projects) {
      const outcome = resolveProjectOutcome(proj);
      if (outcome === 'Passed') passed += 1;
      else if (outcome === 'Dropped') dropped += 1;
      else active += 1;

      const cur = proj.currency || 'PKR';
      const received = proj.amountReceived ?? proj.estimatedBudget ?? 0;
      const invested = proj.amountInvested ?? proj.actualSpend ?? 0;
      totalReceivedPkr += convertCurrency(received, cur, 'PKR');
      totalInvestedPkr += convertCurrency(invested, cur, 'PKR');
      totalParticipants += proj.workHistory?.length ?? 0;
    }

    return {
      total: projects.length,
      passed,
      active,
      dropped,
      totalReceivedPkr,
      totalInvestedPkr,
      netBalancePkr: totalReceivedPkr - totalInvestedPkr,
      totalParticipants,
    };
  }, [projects]);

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
    };
  }, []);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="print-report-overlay projects-employees-print-root fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/70 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-employees-print-heading"
    >
      <div className="print-report-dialog flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
        {/* Non-printable action bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2
              id="projects-employees-print-heading"
              className="font-display text-sm font-bold text-[#0F172A] sm:text-base"
            >
              Projects &amp; Full Employees Print History
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {projectSummary.total} projects · {projectSummary.totalParticipants} recorded work history entries ·{' '}
              {employeeSummary.total.toLocaleString()} employees (white high-contrast print sheet enforced)
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handlePrintNow}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Now</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Scrollable print sheet preview (always crisp white background & dark ink) */}
        <div className="print-report-scroll flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-6">
          <div
            id="projects-employees-print-sheet"
            className="mx-auto max-w-[1120px] space-y-6 rounded-xl border border-slate-200 bg-white p-5 text-[#0F172A] shadow-sm sm:p-8"
          >
            {/* Official Report Header */}
            <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0F172A] pb-4">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                  NexOps Enterprise Hub
                </p>
                <h1 className="mt-1 font-display text-xl font-bold text-[#0F172A] sm:text-2xl">
                  Projects Portfolio &amp; Full &ldquo;Our Employee&rdquo; Print History
                </h1>
                <p className="mt-1 text-xs text-slate-600">
                  Unified Operations, QA &amp; Approval · {PRODUCTION_DOMAIN}
                </p>
              </div>
              <div className="text-left text-xs text-slate-700 sm:text-right">
                <p>
                  <span className="font-semibold text-[#0F172A]">Generated:</span>{' '}
                  {formatDateTime(generatedAt)}
                </p>
                {printedBy && (
                  <p className="mt-0.5">
                    <span className="font-semibold text-[#0F172A]">Prepared By:</span> {printedBy}
                  </p>
                )}
                <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                  Scope: {projectSummary.total} Projects · {employeeSummary.total.toLocaleString()} Employees
                </p>
              </div>
            </header>

            {/* Executive Summary KPI Strip */}
            <section aria-label="Portfolio and workforce summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="print-avoid-break rounded-lg border border-slate-300 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-600">Projects</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                  {projectSummary.total}
                </p>
                <p className="text-[10px] text-slate-600">
                  {projectSummary.passed}P · {projectSummary.active}A · {projectSummary.dropped}D
                </p>
              </div>
              <div className="print-avoid-break rounded-lg border border-slate-300 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-600">Amount Received</p>
                <p className="mt-0.5 font-mono text-xs font-bold text-emerald-800 tabular-nums sm:text-sm">
                  {formatPkr(projectSummary.totalReceivedPkr)}
                </p>
                <p className="text-[10px] text-slate-600">PKR equivalent</p>
              </div>
              <div className="print-avoid-break rounded-lg border border-slate-300 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-600">Amount Invested</p>
                <p className="mt-0.5 font-mono text-xs font-bold text-[#0F172A] tabular-nums sm:text-sm">
                  {formatPkr(projectSummary.totalInvestedPkr)}
                </p>
                <p className="text-[10px] text-slate-600">PKR equivalent</p>
              </div>
              <div className="print-avoid-break rounded-lg border border-slate-300 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-600">Net Balance</p>
                <p
                  className={`mt-0.5 font-mono text-xs font-bold tabular-nums sm:text-sm ${
                    projectSummary.netBalancePkr >= 0 ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  {formatPkr(projectSummary.netBalancePkr)}
                </p>
                <p className="text-[10px] text-slate-600">Received − Invested</p>
              </div>
              <div className="print-avoid-break rounded-lg border border-slate-300 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-600">Our Employee</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                  {employeeSummary.total.toLocaleString()}
                </p>
                <p className="text-[10px] text-slate-600">
                  {employeeSummary.managers} managers
                </p>
              </div>
              <div className="print-avoid-break rounded-lg border border-slate-300 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-600">Monthly Payroll</p>
                <p className="mt-0.5 font-mono text-xs font-bold text-[#0F172A] tabular-nums sm:text-sm">
                  {formatPkr(employeeSummary.totalSalary)}
                </p>
                <p className="text-[10px] text-slate-600">
                  +{formatPkr(employeeSummary.totalBonuses)} bonus
                </p>
              </div>
            </section>

            {/* Section 1: Project Details, Financials & Participation */}
            <section aria-labelledby="print-projects-section-heading" className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-2">
                <h2
                  id="print-projects-section-heading"
                  className="font-display text-base font-bold text-[#0F172A]"
                >
                  1. Projects Details &amp; Participation ({projects.length})
                </h2>
                <span className="text-[11px] text-slate-600">
                  Includes financials, Workers View, and recorded contributor participation
                </span>
              </div>

              <div className="space-y-3">
                {projects.map((proj) => {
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
                      className="print-avoid-break rounded-lg border border-slate-300 bg-white p-3.5 text-xs text-[#111827]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0F172A]">
                              {proj.code}
                            </span>
                            <h3 className="font-display text-sm font-bold text-[#0F172A]">
                              {proj.name}
                            </h3>
                            <span
                              className={`print-color-exact inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold ${getOutcomeBadgeClasses(
                                outcome,
                              )}`}
                            >
                              {outcome}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {proj.type} · Dept: {proj.department} · Lead: {proj.leadManager} ·{' '}
                            Target Hours: {proj.budgetHours.toLocaleString()}h · Linked Requests: {linkedCount}
                          </p>
                        </div>

                        <div className="text-left font-mono text-[11px] tabular-nums sm:text-right">
                          <p className="text-emerald-800">
                            <span className="font-semibold text-slate-700">Received:</span>{' '}
                            {formatCurrency(received, cur)}
                          </p>
                          <p className="text-[#0F172A]">
                            <span className="font-semibold text-slate-700">Invested:</span>{' '}
                            {formatCurrency(invested, cur)} ({utilPct}%)
                          </p>
                          <p className={balance >= 0 ? 'text-emerald-800' : 'text-rose-800'}>
                            <span className="font-semibold text-slate-700">Balance:</span>{' '}
                            {balance >= 0
                              ? `${formatCurrency(balance, cur)} remaining`
                              : `${formatCurrency(Math.abs(balance), cur)} over`}
                          </p>
                        </div>
                      </div>

                      {proj.summary && (
                        <p className="mt-2 leading-relaxed text-[#111827]">
                          <span className="font-bold text-[#0F172A]">Summary:</span> {proj.summary}
                        </p>
                      )}
                      <p className="mt-1 leading-relaxed text-[#111827]">
                        <span className="font-bold text-[#0F172A]">Workers View:</span>{' '}
                        {proj.workersView || buildDefaultWorkersView(proj)}
                      </p>

                      {history.length > 0 && (
                        <div className="mt-2.5 border-t border-slate-200 pt-2">
                          <p className="text-[11px] font-bold text-[#0F172A]">
                            Participation &amp; Work History ({history.length})
                          </p>
                          <div className="mt-1 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {history.map((entry) => (
                              <div
                                key={entry.id}
                                className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                              >
                                <div className="flex flex-wrap items-baseline justify-between gap-1">
                                  <span className="font-bold text-[#0F172A]">
                                    {entry.contributorName}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-600">
                                    {entry.milestoneTag} · {entry.dateLabel}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-600">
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
            </section>

            {/* Section 2: Complete "Our Employee" Print History (All 1,150 Employees) */}
            <section
              aria-labelledby="print-employees-history-heading"
              className="space-y-2.5 border-t-2 border-[#0F172A] pt-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="print-employees-history-heading"
                  className="font-display text-base font-bold text-[#0F172A]"
                >
                  2. Full &ldquo;Our Employee&rdquo; Print History ({employeeSummary.total.toLocaleString()} Employees)
                </h2>
                <span className="text-[11px] text-slate-600">
                  Passed: {employeeSummary.passed} · Active: {employeeSummary.active} · Dropped: {employeeSummary.dropped} · Managers: {employeeSummary.managers}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-300 text-left text-[10.5px] leading-snug text-[#111827]">
                  <thead>
                    <tr className="bg-slate-100 text-[#0F172A]">
                      <th className="border border-slate-300 px-1.5 py-1.5 text-center font-bold">#</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 font-bold whitespace-nowrap">Code</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 font-bold">Employee Name</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 font-bold">Designation</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 font-bold">Department</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 font-bold">Region</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 font-bold">Category</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 text-center font-bold">Status</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 text-right font-bold whitespace-nowrap">Salary (PKR)</th>
                      <th className="border border-slate-300 px-1.5 py-1.5 text-right font-bold whitespace-nowrap">Bonuses (PKR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ENTERPRISE_EMPLOYEES.map((emp, idx) => (
                      <tr key={emp.id} className="even:bg-slate-50/70">
                        <td className="border border-slate-200 px-1.5 py-1 text-center font-mono tabular-nums text-slate-600">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 font-mono font-semibold whitespace-nowrap text-[#0F172A]">
                          {emp.employeeCode}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 font-semibold text-[#0F172A]">
                          {emp.name}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1">{emp.designation}</td>
                        <td className="border border-slate-200 px-1.5 py-1">{emp.department}</td>
                        <td className="border border-slate-200 px-1.5 py-1 whitespace-nowrap">{emp.region}</td>
                        <td className="border border-slate-200 px-1.5 py-1">
                          {emp.isManager ? `${emp.staffCategory} (Mgr)` : emp.staffCategory}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 text-center font-semibold">
                          {emp.approvalOutcome}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 text-right font-mono tabular-nums whitespace-nowrap">
                          {emp.salary.toLocaleString()}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 text-right font-mono tabular-nums whitespace-nowrap">
                          {emp.bonuses.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                aria-label="Full dataset employee compensation totals"
                className="employees-totals-summary print-avoid-break mt-3 border-2 border-[#0F172A] bg-white px-3.5 py-3 text-[#0F172A]"
              >
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                    End-of-Report Compensation Totals
                  </h3>
                  <span className="text-[11px] font-semibold text-[#111827]">
                    Scope: Full {employeeSummary.total.toLocaleString()}-employee dataset
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="border border-slate-300 bg-white px-2.5 py-2">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                      Total Employees
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                      {employeeSummary.total.toLocaleString()}
                    </dd>
                  </div>
                  <div className="border border-slate-300 bg-white px-2.5 py-2">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                      Total Salaries (PKR)
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                      PKR {employeeSummary.totalSalary.toLocaleString()}
                    </dd>
                  </div>
                  <div className="border border-slate-300 bg-white px-2.5 py-2">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                      Total Bonuses (PKR)
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                      PKR {employeeSummary.totalBonuses.toLocaleString()}
                    </dd>
                  </div>
                  <div className="border border-[#0F172A] bg-white px-2.5 py-2">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-[#0F172A]">
                      Grand Total (Salary + Bonus)
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                      PKR {(employeeSummary.totalSalary + employeeSummary.totalBonuses).toLocaleString()}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>

            {/* Footer */}
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 pt-3 text-[11px] text-slate-600">
              <span>
                NexOps Enterprise Hub · {PRODUCTION_DOMAIN}
              </span>
              <span>
                Verified Print History · {projectSummary.total} Projects &amp; {employeeSummary.total.toLocaleString()} Employees
              </span>
            </footer>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
