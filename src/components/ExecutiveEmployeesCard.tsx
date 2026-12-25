import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  RotateCcw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { UnifiedExecutiveEmployee } from '../utils/executiveEmployees';
import { formatCurrency } from '../utils/storage';
import { UserAvatar } from './UserAvatar';

interface ExecutiveEmployeesCardProps {
  employees: UnifiedExecutiveEmployee[];
  onOpenFullEmployees?: () => void;
}

type PageSizeOption = 25 | 50 | 100;

function resolveOutcomeMeta(emp: UnifiedExecutiveEmployee): {
  label: string;
  dotClass: string;
  textClass: string;
} {
  if (!emp.active || emp.approvalOutcome === 'Deactivated') {
    return {
      label: 'Inactive',
      dotClass: 'bg-slate-400',
      textClass: 'text-slate-600 dark:text-slate-400',
    };
  }
  if (emp.approvalOutcome === 'Dropped') {
    return {
      label: 'Dropped',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-700 dark:text-rose-400',
    };
  }
  if (emp.approvalOutcome === 'Pending') {
    return {
      label: 'Pending',
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  if (emp.outOfOffice) {
    return {
      label: 'Out of Office',
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    label: emp.isOnline ? 'Online' : emp.approvalOutcome || 'Active',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  };
}

export function ExecutiveEmployeesCard({
  employees,
  onOpenFullEmployees,
}: ExecutiveEmployeesCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((emp) => {
      const haystack =
        `${emp.name} ${emp.employeeCode} ${emp.department} ${emp.designation} ${emp.email} ${emp.approvalOutcome}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [employees, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);

  useEffect(() => {
    setPageIndex(0);
  }, [searchQuery, pageSize]);

  useEffect(() => {
    if (pageIndex >= totalPages) {
      setPageIndex(Math.max(0, totalPages - 1));
    }
  }, [pageIndex, totalPages]);

  const pageEmployees = useMemo(() => {
    const start = safePageIndex * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, safePageIndex, pageSize]);

  const selectedIndex = useMemo(() => {
    if (!selectedEmployeeId) return -1;
    return filteredEmployees.findIndex((e) => e.id === selectedEmployeeId);
  }, [filteredEmployees, selectedEmployeeId]);

  const selectedEmployee = selectedIndex >= 0 ? filteredEmployees[selectedIndex] : null;

  useEffect(() => {
    if (selectedEmployeeId && selectedIndex < 0) {
      setSelectedEmployeeId(null);
    }
  }, [selectedEmployeeId, selectedIndex]);

  const hasActiveSearch = searchQuery.trim().length > 0;

  const handlePrevPage = () => {
    if (totalPages <= 1) return;
    setPageIndex((prev) => (prev - 1 + totalPages) % totalPages);
  };

  const handleNextPage = () => {
    if (totalPages <= 1) return;
    setPageIndex((prev) => (prev + 1) % totalPages);
  };

  const handlePrevEmployee = () => {
    if (filteredEmployees.length <= 1 || selectedIndex < 0) return;
    const prevIdx = (selectedIndex - 1 + filteredEmployees.length) % filteredEmployees.length;
    setSelectedEmployeeId(filteredEmployees[prevIdx].id);
  };

  const handleNextEmployee = () => {
    if (filteredEmployees.length <= 1 || selectedIndex < 0) return;
    const nextIdx = (selectedIndex + 1) % filteredEmployees.length;
    setSelectedEmployeeId(filteredEmployees[nextIdx].id);
  };

  return (
    <section
      aria-label="Executive Employees Directory"
      className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Card Header (matches Pinned Announcements & Projects Card layout) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5 ${
          expanded ? 'border-b border-slate-100 dark:border-slate-800' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Our Employee Directory
              </h2>
              {filteredEmployees.length > 0 && (
                <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                  ({filteredEmployees.length.toLocaleString()}
                  {hasActiveSearch ? `/${employees.length.toLocaleString()}` : ''})
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Click any employee to view salary, bonus, contact &amp; status
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onOpenFullEmployees && (
            <button
              type="button"
              onClick={onOpenFullEmployees}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <span>Full Table</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            id="executive-employees-toggle"
            aria-expanded={expanded}
            aria-controls="executive-employees-body"
            aria-label={expanded ? 'Collapse Our Employee Directory' : 'Expand Our Employee Directory'}
            title={expanded ? 'Collapse' : 'Expand'}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <span aria-hidden="true" className="text-[11px] leading-none">
              {expanded ? '▲' : '▼'}
            </span>
          </button>
        </div>
      </div>

      {/* Collapsible Master-Detail Body (matching fixed height with Projects Card) */}
      {expanded && (
        <div
          id="executive-employees-body"
          aria-labelledby="executive-employees-toggle"
          className="space-y-3 p-4 sm:p-5"
        >
          {/* Search & Page Size Control (25 / 50 / 100) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[160px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, code, dept..."
                aria-label="Search employees"
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
              />
            </div>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value) as PageSizeOption)}
              aria-label="Employees per page"
              className="h-8 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-900"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          {/* Fixed-Height Content Slot: List View OR Full Detail View */}
          <div className="flex h-[272px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50">
            {filteredEmployees.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <Users className="h-7 w-7 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {hasActiveSearch
                    ? 'No employees match your search'
                    : 'No employee records available'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {hasActiveSearch
                    ? 'Try a different name, employee code, or department.'
                    : 'Open the full Our Employee directory to view or import records.'}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {hasActiveSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedEmployeeId(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset Search</span>
                    </button>
                  )}
                  {onOpenFullEmployees && (
                    <button
                      type="button"
                      onClick={onOpenFullEmployees}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open Our Employee</span>
                    </button>
                  )}
                </div>
              </div>
            ) : selectedEmployee ? (
              (() => {
                const emp = selectedEmployee;
                const statusMeta = resolveOutcomeMeta(emp);
                const notesText = emp.outOfOffice && emp.oooNote
                  ? `Out of Office (${emp.oooStartDate || '—'} to ${emp.oooEndDate || '—'}): ${emp.oooNote}`
                  : `${emp.staffCategory} · ${emp.region} (${emp.officeLocation}) · Reports to ${emp.reportsToName || 'Executive Board'}.`;

                return (
                  <div className="flex h-full flex-col bg-white dark:bg-slate-900/90">
                    {/* Detail Bar */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/70">
                      <button
                        type="button"
                        onClick={() => setSelectedEmployeeId(null)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                        <span>Back to List</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                          {selectedIndex + 1}/{filteredEmployees.length.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={handlePrevEmployee}
                          disabled={filteredEmployees.length <= 1}
                          aria-label="Previous employee"
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextEmployee}
                          disabled={filteredEmployees.length <= 1}
                          aria-label="Next employee"
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Scrollable Employee Detail Content */}
                    <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
                      <div className="flex items-start gap-2.5">
                        <UserAvatar
                          name={emp.name}
                          avatarUrl={emp.avatarUrl}
                          sizeClass="h-10 w-10"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                              {emp.employeeCode}
                            </span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span className={`inline-flex items-center gap-1 font-bold ${statusMeta.textClass}`}>
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                                aria-hidden="true"
                              />
                              {statusMeta.label}
                            </span>
                          </div>
                          <h3 className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {emp.name}
                          </h3>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {emp.designation} · {emp.department}
                          </p>
                        </div>
                      </div>

                      {/* Compensation Grid (PKR) */}
                      <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                        <div>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            Salary (PKR)
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatCurrency(emp.salary, 'PKR')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            Bonus (PKR)
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                            {formatCurrency(emp.bonuses, 'PKR')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            Total Comp
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatCurrency(emp.totalCompensation, 'PKR')}
                          </p>
                        </div>
                      </div>

                      {/* Contact & Department Details */}
                      <div className="grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
                        <div className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/50">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {emp.email}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/50">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="truncate font-mono text-slate-700 tabular-nums dark:text-slate-200">
                            {emp.mobile || '—'} {emp.extension ? `· Ext ${emp.extension}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/50">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="truncate text-slate-700 dark:text-slate-200">
                            {emp.department}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/50">
                          <UserCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="truncate text-slate-700 dark:text-slate-200">
                            Since {emp.sinceDate || '—'} · {emp.lastActive}
                          </span>
                        </div>
                      </div>

                      {/* Notes */}
                      <div className="rounded-lg border border-indigo-200/70 bg-indigo-50/40 px-3 py-2 dark:border-indigo-900/50 dark:bg-indigo-950/25">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[#0F172A] dark:text-indigo-200">
                          Notes &amp; Status Summary
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                          {notesText}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          Approved by {emp.approvedBy} · {emp.source}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              /* Scrollable Master List (names from Our Employee) */
              <div
                role="list"
                aria-label="Scrollable employee list"
                className="flex-1 divide-y divide-slate-200/70 overflow-y-auto dark:divide-slate-800"
              >
                {pageEmployees.map((emp) => {
                  const statusMeta = resolveOutcomeMeta(emp);
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      role="listitem"
                      onClick={() => setSelectedEmployeeId(emp.id)}
                      className="group flex w-full items-center justify-between gap-3 bg-white px-3.5 py-2 text-left transition-colors hover:bg-indigo-50/50 focus-visible:bg-indigo-50 focus-visible:outline-none dark:bg-slate-900/50 dark:hover:bg-slate-800/80"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <UserAvatar
                          name={emp.name}
                          avatarUrl={emp.avatarUrl}
                          sizeClass="h-7 w-7"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-slate-900 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300">
                              {emp.name}
                            </span>
                            <span className="hidden font-mono text-[10px] font-semibold text-slate-400 sm:inline">
                              {emp.employeeCode}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {emp.designation} · {emp.department}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5 text-right">
                        <div>
                          <p className="font-mono text-[11px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatCurrency(emp.salary, 'PKR')}
                          </p>
                          <p className={`inline-flex items-center gap-1 text-[10px] font-semibold ${statusMeta.textClass}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} aria-hidden="true" />
                            <span>{statusMeta.label}</span>
                          </p>
                        </div>
                        <ChevronRight
                          className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500 dark:text-slate-600"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pagination Footer (< 1 / N >) matching Pinned Announcements */}
          <div className="flex min-h-[32px] flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {filteredEmployees.length === 0 ? 0 : safePageIndex + 1} / {totalPages}
              </span>
              <span className="text-[11px]">
                {filteredEmployees.length === 0
                  ? '0 records'
                  : `${(safePageIndex * pageSize + 1).toLocaleString()}–${Math.min(
                      (safePageIndex + 1) * pageSize,
                      filteredEmployees.length,
                    ).toLocaleString()} of ${filteredEmployees.length.toLocaleString()}`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevPage}
                disabled={totalPages <= 1 || filteredEmployees.length === 0}
                aria-label="Previous employees page"
                title="Previous page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleNextPage}
                disabled={totalPages <= 1 || filteredEmployees.length === 0}
                aria-label="Next employees page"
                title="Next page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
