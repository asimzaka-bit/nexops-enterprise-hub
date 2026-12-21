import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FileSpreadsheet,
  Filter,
  LayoutGrid,
  Printer,
  RotateCcw,
  Search,
  Table2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { TeamMember } from '../types/nexops';
import { exportUnifiedEmployeesToExcel } from '../utils/excelExport';
import {
  buildUnifiedExecutiveEmployees,
  UnifiedExecutiveEmployee,
} from '../utils/executiveEmployees';
import { copyTextToClipboard, formatCurrency } from '../utils/storage';
import { EmployeesPrintDialog, type PrintableEmployeeRow } from './EmployeesPrintDialog';
import { UserAvatar } from './UserAvatar';

interface ExecutiveEmployeesSectionProps {
  currentUser: TeamMember;
  teamMembers: TeamMember[];
  onlinePresenceKeys?: Set<string>;
  recentlyOfflineKeys?: Set<string>;
  nowMs?: number;
  onNotify?: (
    title: string,
    description?: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
  ) => void;
}

type SourceFilter = 'all' | 'workspace' | 'enterprise';
type ViewMode = 'cards' | 'table';

function statusTextColor(emp: UnifiedExecutiveEmployee): string {
  if (!emp.active || emp.approvalOutcome === 'Deactivated') {
    return 'text-slate-600 dark:text-slate-400';
  }
  if (emp.approvalOutcome === 'Dropped' || emp.approvalStatus === 'rejected') {
    return 'text-rose-700 dark:text-rose-400';
  }
  if (emp.approvalOutcome === 'Pending' || emp.approvalStatus === 'pending') {
    return 'text-amber-700 dark:text-amber-400';
  }
  if (emp.approvalOutcome === 'Active') {
    return 'text-sky-700 dark:text-sky-400';
  }
  return 'text-emerald-700 dark:text-emerald-400';
}

export function ExecutiveEmployeesSection({
  currentUser,
  teamMembers,
  onlinePresenceKeys,
  recentlyOfflineKeys,
  nowMs,
  onNotify,
}: ExecutiveEmployeesSectionProps) {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [regionFilter, setRegionFilter] = useState<string>('All');
  const [roleFilter, setRoleFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [pageSize, setPageSize] = useState<25 | 50 | 100>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [inspectedEmployee, setInspectedEmployee] =
    useState<UnifiedExecutiveEmployee | null>(null);
  const [printDialogOpen, setPrintDialogOpen] = useState(false);

  const unifiedEmployees = useMemo(
    () =>
      buildUnifiedExecutiveEmployees({
        teamMembers,
        currentUser,
        onlinePresenceKeys,
        recentlyOfflineKeys,
        nowMs,
      }),
    [teamMembers, currentUser, onlinePresenceKeys, recentlyOfflineKeys, nowMs],
  );

  const summary = useMemo(() => {
    let workspaceCount = 0;
    let enterpriseCount = 0;
    let managersCount = 0;
    let salaryPoolPkr = 0;
    let bonusPoolPkr = 0;
    const depts = new Set<string>();
    const regions = new Set<string>();

    for (const emp of unifiedEmployees) {
      if (emp.source === 'Test & Workspace') workspaceCount += 1;
      else enterpriseCount += 1;
      if (emp.isManager) managersCount += 1;
      salaryPoolPkr += emp.salary;
      bonusPoolPkr += emp.bonuses;
      if (emp.department) depts.add(emp.department);
      if (emp.region) regions.add(emp.region);
    }

    return {
      totalCount: unifiedEmployees.length,
      workspaceCount,
      enterpriseCount,
      managersCount,
      salaryPoolPkr,
      bonusPoolPkr,
      departments: Array.from(depts).sort((a, b) => a.localeCompare(b)),
      regions: Array.from(regions).sort((a, b) => a.localeCompare(b)),
    };
  }, [unifiedEmployees]);

  const employeeSearchIndex = useMemo(() => {
    const index = new Map<string, string>();
    for (const emp of unifiedEmployees) {
      index.set(
        `${emp.source}-${emp.id}-${emp.employeeCode}`,
        [
          emp.name,
          emp.employeeCode,
          emp.id,
          emp.email,
          emp.designation,
          emp.signOffTitle,
          emp.department,
          emp.region,
          emp.officeLocation,
          emp.staffCategory,
          emp.role,
          emp.approvalStatus,
          emp.approvalOutcome,
          emp.reportsToName,
          emp.mobile,
        ]
          .join(' ')
          .toLowerCase(),
      );
    }
    return index;
  }, [unifiedEmployees]);

  const filteredEmployees = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return unifiedEmployees.filter((emp) => {
      if (sourceFilter === 'workspace' && emp.source !== 'Test & Workspace') return false;
      if (sourceFilter === 'enterprise' && emp.source !== 'Enterprise Dataset') return false;
      if (departmentFilter !== 'All' && emp.department !== departmentFilter) return false;
      if (regionFilter !== 'All' && emp.region !== regionFilter) return false;
      if (roleFilter !== 'All' && emp.role !== roleFilter) return false;
      if (statusFilter !== 'All') {
        if (statusFilter === 'Pending' && emp.approvalStatus !== 'pending') return false;
        if (statusFilter === 'Approved' && emp.approvalStatus !== 'approved') return false;
        if (statusFilter === 'Dropped/Rejected' && emp.approvalStatus !== 'rejected') return false;
        if (statusFilter === 'Inactive/Deactivated' && emp.active) return false;
      }
      if (!q) return true;
      const blob = employeeSearchIndex.get(`${emp.source}-${emp.id}-${emp.employeeCode}`) ?? '';
      return blob.includes(q);
    });
  }, [
    unifiedEmployees,
    employeeSearchIndex,
    sourceFilter,
    departmentFilter,
    regionFilter,
    roleFilter,
    statusFilter,
    deferredSearchQuery,
  ]);

  const filteredTotals = useMemo(() => {
    let salary = 0;
    let bonuses = 0;
    for (const emp of filteredEmployees) {
      salary += emp.salary;
      bonuses += emp.bonuses;
    }
    return { salary, bonuses, totalPackage: salary + bonuses };
  }, [filteredEmployees]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [sourceFilter, departmentFilter, regionFilter, roleFilter, statusFilter, deferredSearchQuery, pageSize]);

  const pagedEmployees = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, safePage, pageSize]);

  const printableEmployeeRows = useMemo<PrintableEmployeeRow[]>(
    () =>
      filteredEmployees.map((emp) => ({
        id: `${emp.source}-${emp.id}`,
        employeeCode: emp.employeeCode,
        name: emp.name,
        designation: emp.designation,
        department: emp.department,
        region: emp.region,
        category: emp.isManager ? `${emp.staffCategory} (Mgr)` : emp.staffCategory,
        status: emp.approvalOutcome,
        salary: emp.salary,
        bonuses: emp.bonuses,
      })),
    [filteredEmployees],
  );

  const activeFiltersSummary = useMemo(() => {
    const parts: string[] = [];
    if (sourceFilter === 'workspace') parts.push('Test & Workspace');
    else if (sourceFilter === 'enterprise') parts.push('Enterprise Dataset');
    if (departmentFilter !== 'All') parts.push(`Dept: ${departmentFilter}`);
    if (regionFilter !== 'All') parts.push(`Region: ${regionFilter}`);
    if (roleFilter !== 'All') parts.push(`Role: ${roleFilter}`);
    if (statusFilter !== 'All') parts.push(`Status: ${statusFilter}`);
    if (searchQuery.trim()) parts.push(`Search: "${searchQuery.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : 'All employees (no filters)';
  }, [sourceFilter, departmentFilter, regionFilter, roleFilter, statusFilter, searchQuery]);

  const handleChangePage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    const el = resultsTopRef.current;
    if (el && el.getBoundingClientRect().top < 76) {
      el.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  };

  const handleChangePageSize = (nextSizeRaw: number) => {
    const normalized: 25 | 50 | 100 =
      nextSizeRaw === 100 ? 100 : nextSizeRaw === 50 ? 50 : 25;
    setPageSize(normalized);
    setCurrentPage(1);
  };

  const handleCopy = async (label: string, value: string, key: string) => {
    if (!value || value === 'Not Provided') return;
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
      onNotify?.(`Copied ${label}`, value, 'success');
    }
  };

  const handleExportExcel = () => {
    const isFull = filteredEmployees.length === summary.totalCount;
    const scopeLabel = isFull
      ? `Full ${summary.totalCount.toLocaleString()}-Employee Dataset`
      : `Filtered Rows (${filteredEmployees.length.toLocaleString()} of ${summary.totalCount.toLocaleString()})`;
    const ok = exportUnifiedEmployeesToExcel(
      filteredEmployees,
      `NexOps_Executive_Employees_${filteredEmployees.length}.xlsx`,
      scopeLabel,
      summary.totalCount,
    );
    if (ok) {
      onNotify?.(
        'Executive Employee Sheet Exported',
        `Downloaded Excel workbook with ${filteredEmployees.length.toLocaleString()} records & Salary, Bonus & Grand Total summary in PKR.`,
        'success',
      );
    } else {
      onNotify?.('Export Failed', 'Unable to build Excel workbook.', 'error');
    }
  };

  const hasActiveFilters =
    sourceFilter !== 'all' ||
    departmentFilter !== 'All' ||
    regionFilter !== 'All' ||
    roleFilter !== 'All' ||
    statusFilter !== 'All' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setSourceFilter('all');
    setDepartmentFilter('All');
    setRegionFilter('All');
    setRoleFilter('All');
    setStatusFilter('All');
    setSearchQuery('');
  };

  return (
    <section
      id="executive-employees-section"
      aria-label="Executive Test and Existing Employees Complete Directory"
      className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-800">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">
              Executive Workforce Ledger — Test &amp; Existing Employees (All Fields)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Complete employee records combining live workspace/test accounts (
              <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                {summary.workspaceCount}
              </span>
              ) and baseline enterprise roster (
              <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                {summary.enterpriseCount.toLocaleString()}
              </span>
              ) with every role, status, reporting, contact, and PKR compensation field.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Employee display layout"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'cards'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All Fields Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Compact Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPrintDialogOpen(true)}
            aria-label="Print Executive Employees with page selection"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Full Sheet (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Top PKR Compensation & Workforce Balance Strip */}
      <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50/50 p-4 sm:grid-cols-2 sm:px-6 xl:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Combined Employee Records
            </span>
            <Users className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
            {filteredEmployees.length.toLocaleString()}
            <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
              of {summary.totalCount.toLocaleString()}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {summary.workspaceCount} Test &amp; Workspace · {summary.enterpriseCount.toLocaleString()} Dataset
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Filtered Salary Pool (PKR)
            </span>
            <Wallet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-1 break-words font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
            {formatCurrency(filteredTotals.salary, 'PKR')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            Full roster: {formatCurrency(summary.salaryPoolPkr, 'PKR')}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Filtered Bonuses Pool (PKR)
            </span>
            <Wallet className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-1 break-words font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
            {formatCurrency(filteredTotals.bonuses, 'PKR')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            Full roster: {formatCurrency(summary.bonusPoolPkr, 'PKR')}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Filtered Total Package (PKR)
            </span>
            <UserCheck className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          </div>
          <p className="mt-1 break-words font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
            {formatCurrency(filteredTotals.totalPackage, 'PKR')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {summary.managersCount} Managers across {summary.departments.length} Depts
          </p>
        </div>
      </div>

      {/* Source Tabs, Search & Filters */}
      <div className="space-y-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Employee record source"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                {
                  id: 'all' as const,
                  label: `All Employees (${summary.totalCount.toLocaleString()})`,
                },
                {
                  id: 'workspace' as const,
                  label: `Test & Workspace Accounts (${summary.workspaceCount})`,
                },
                {
                  id: 'enterprise' as const,
                  label: `Existing Enterprise Dataset (${summary.enterpriseCount.toLocaleString()})`,
                },
              ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={sourceFilter === tab.id}
                onClick={() => setSourceFilter(tab.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  sourceFilter === tab.id
                    ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-indigo-500 dark:bg-indigo-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, ID, email, role, designation, phone, manager..."
              aria-label="Search executive employees"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter by department"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="All">All Departments</option>
              {summary.departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              aria-label="Filter by region"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="All">All Regions</option>
              {summary.regions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="All">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="Editor">Editor / Manager</option>
              <option value="Viewer">Viewer / Staff</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="All">All Statuses</option>
              <option value="Approved">Approved / Active</option>
              <option value="Pending">Pending Approval</option>
              <option value="Dropped/Rejected">Dropped / Rejected</option>
              <option value="Inactive/Deactivated">Inactive / Deactivated</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Body */}
      <div ref={resultsTopRef} className="scroll-mt-20" />
      {pagedEmployees.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <Filter className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            No employee records match your current filters
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Clear filters or switch source tabs to inspect test accounts and the 1,150-employee
            roster.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-3 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Show All Employees
          </button>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 gap-4 p-4 sm:p-6 xl:grid-cols-2">
          {pagedEmployees.map((emp) => {
            const isSelf =
              emp.email.toLowerCase() === currentUser.email.toLowerCase() ||
              emp.id === currentUser.id;
            const oooSummary = emp.outOfOffice
              ? `Out of Office${emp.oooStartDate || emp.oooEndDate ? ` (${emp.oooStartDate || 'Now'} to ${emp.oooEndDate || 'TBD'})` : ''}${emp.delegateApproverName ? ` · Delegate: ${emp.delegateApproverName}` : ''}${emp.oooNote ? ` · ${emp.oooNote}` : ''}`
              : 'Available · Not Out of Office';

            return (
              <article
                key={`${emp.source}-${emp.id}-${emp.employeeCode}`}
                className="nexops-cv-card flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-950/50"
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <div className="flex min-w-0 items-start gap-3">
                    <UserAvatar
                      name={emp.name}
                      avatarUrl={emp.avatarUrl}
                      sizeClass="h-10 w-10"
                      roundedClass="rounded-lg"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="break-words text-sm font-bold text-slate-900 dark:text-slate-100">
                          {emp.name}
                          {isSelf && (
                            <span className="ml-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                              (You)
                            </span>
                          )}
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleCopy('Name', emp.name, `name-${emp.id}`)}
                          title="Copy employee name"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          {copiedKey === `name-${emp.id}` ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>Copy</span>
                        </button>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                        <span className="font-mono font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
                          {emp.employeeCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            emp.source === 'Test & Workspace'
                              ? 'font-semibold text-indigo-700 dark:text-indigo-300'
                              : 'font-medium text-slate-600 dark:text-slate-400'
                          }
                        >
                          {emp.source}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${statusTextColor(emp)}`}>
                          {emp.approvalOutcome} ({emp.approvalStatus})
                        </span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectedEmployee(emp)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Inspect</span>
                  </button>
                </div>

                {/* All Employee Fields Inline Grid (Zero hidden or dropped fields) */}
                <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2 md:grid-cols-3">
                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Designation &amp; Sign-Off Title
                    </dt>
                    <dd className="mt-0.5 break-words font-semibold text-slate-900 dark:text-slate-100">
                      {emp.designation}
                      {emp.signOffTitle !== emp.designation ? ` · ${emp.signOffTitle}` : ''}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Department &amp; Category
                    </dt>
                    <dd className="mt-0.5 break-words font-medium text-slate-800 dark:text-slate-200">
                      {emp.department} · {emp.staffCategory}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Role, Tier &amp; Manager Flag
                    </dt>
                    <dd className="mt-0.5 break-words font-medium text-slate-800 dark:text-slate-200">
                      {emp.isSuperAdmin ? 'Super Admin (Root)' : emp.role} ·{' '}
                      {emp.isManager ? 'Manager / Lead' : 'Staff / IC'} ·{' '}
                      {emp.active ? 'Active' : 'Inactive'}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Region &amp; Office Location
                    </dt>
                    <dd className="mt-0.5 break-words font-medium text-slate-800 dark:text-slate-200">
                      {emp.region} · {emp.officeLocation}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Corporate Email
                    </dt>
                    <dd className="mt-0.5 flex items-center gap-1.5 break-all font-mono text-[11px] text-slate-800 dark:text-slate-200">
                      <span>{emp.email}</span>
                      {emp.email && emp.email !== 'Not Provided' && (
                        <button
                          type="button"
                          onClick={() => handleCopy('Email', emp.email, `email-${emp.id}`)}
                          title="Copy email"
                          className="shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {copiedKey === `email-${emp.id}` ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Phone &amp; Extension
                    </dt>
                    <dd className="mt-0.5 break-words font-mono text-[11px] text-slate-800 tabular-nums dark:text-slate-200">
                      {emp.mobile} · {emp.extension}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Base Salary (PKR)
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatCurrency(emp.salary, 'PKR')}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Bonuses (PKR)
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatCurrency(emp.bonuses, 'PKR')}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Total Compensation (PKR)
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
                      {formatCurrency(emp.totalCompensation, 'PKR')}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Joined / Since &amp; Record ID
                    </dt>
                    <dd className="mt-0.5 break-words font-mono text-[11px] text-slate-700 tabular-nums dark:text-slate-300">
                      {emp.sinceDate} · {emp.id}
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Reporting To &amp; Approval
                    </dt>
                    <dd className="mt-0.5 break-words text-slate-700 dark:text-slate-300">
                      {emp.reportsToName} · Approved by {emp.approvedBy} ({emp.approvedAt})
                    </dd>
                  </div>

                  <div className="min-w-0">
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Attendance, Presence &amp; OOO
                    </dt>
                    <dd className="mt-0.5 break-words text-slate-700 dark:text-slate-300">
                      {emp.presenceLabel} · {oooSummary}
                    </dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      ) : (
        <>
          {/* Desktop Structured Ledger Table */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[1140px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <th className="py-3 pr-3 pl-6">Employee &amp; ID</th>
                  <th className="px-3 py-3">Source &amp; Role</th>
                  <th className="px-3 py-3">Designation &amp; Sign-Off</th>
                  <th className="px-3 py-3">Department &amp; Region</th>
                  <th className="px-3 py-3">Email &amp; Phone</th>
                  <th className="px-3 py-3 text-right">Salary (PKR)</th>
                  <th className="px-3 py-3 text-right">Bonuses (PKR)</th>
                  <th className="px-3 py-3 text-right">Total (PKR)</th>
                  <th className="px-3 py-3">Status &amp; Reporting</th>
                  <th className="py-3 pr-6 pl-3 text-right">All Fields</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pagedEmployees.map((emp) => (
                  <tr
                    key={`${emp.source}-${emp.id}-${emp.employeeCode}`}
                    className="nexops-cv-row transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 pr-3 pl-6">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          name={emp.name}
                          avatarUrl={emp.avatarUrl}
                          sizeClass="h-8 w-8"
                          textClass="text-[11px]"
                          roundedClass="rounded-lg"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {emp.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                            {emp.employeeCode} · {emp.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <p
                        className={
                          emp.source === 'Test & Workspace'
                            ? 'font-semibold text-indigo-700 dark:text-indigo-300'
                            : 'font-medium text-slate-700 dark:text-slate-300'
                        }
                      >
                        {emp.source}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {emp.isSuperAdmin ? 'Super Admin' : emp.role} ·{' '}
                        {emp.isManager ? 'Manager' : 'Staff'}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {emp.designation}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {emp.staffCategory} · Sign-off: {emp.signOffTitle}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {emp.department}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {emp.region} · {emp.officeLocation}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {emp.email}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {emp.mobile} · {emp.extension}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap dark:text-slate-100">
                      {formatCurrency(emp.salary, 'PKR')}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap dark:text-emerald-400">
                      {formatCurrency(emp.bonuses, 'PKR')}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-indigo-700 tabular-nums whitespace-nowrap dark:text-indigo-400">
                      {formatCurrency(emp.totalCompensation, 'PKR')}
                    </td>
                    <td className="px-3 py-3">
                      <p className={`font-semibold ${statusTextColor(emp)}`}>
                        {emp.approvalOutcome} · {emp.active ? 'Active' : 'Inactive'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Since {emp.sinceDate} · Mgr: {emp.reportsToName}
                      </p>
                    </td>
                    <td className="py-3 pr-6 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectedEmployee(emp)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60"
                      >
                        <span>Details</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Fallback Full Cards when Table Mode is toggled on < lg */}
          <div className="grid grid-cols-1 gap-3 p-4 lg:hidden">
            {pagedEmployees.map((emp) => (
              <div
                key={`mobile-${emp.source}-${emp.id}`}
                className="nexops-cv-card rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words font-bold text-slate-900 dark:text-slate-100">
                      {emp.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {emp.employeeCode} · {emp.source} · {emp.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedEmployee(emp)}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    All Fields
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-200 pt-2 dark:border-slate-800">
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Salary</span>
                    <p className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatCurrency(emp.salary, 'PKR')}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Bonuses</span>
                    <p className="font-mono font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatCurrency(emp.bonuses, 'PKR')}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Final-Page Totals Summary */}
      {safePage === totalPages && filteredEmployees.length > 0 && (
        <section
          aria-label="End-of-list executive employee compensation totals"
          className="employees-totals-summary print-avoid-break border-t-2 border-[#0F172A] bg-slate-50 px-4 py-4 sm:px-6 dark:border-indigo-500/60 dark:bg-slate-950/70"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
            <h4 className="font-display text-sm font-bold text-[#0F172A] dark:text-slate-100">
              End-of-List Compensation Totals
            </h4>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {filteredEmployees.length === summary.totalCount
                ? `Scope: Full ${summary.totalCount.toLocaleString()}-employee dataset`
                : `Scope: Filtered rows (${filteredEmployees.length.toLocaleString()} of ${summary.totalCount.toLocaleString()})`}
            </span>
          </div>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Employees
              </dt>
              <dd className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                {filteredEmployees.length.toLocaleString()}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Salaries (PKR)
              </dt>
              <dd className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                {formatCurrency(filteredTotals.salary, 'PKR')}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Bonuses (PKR)
              </dt>
              <dd className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatCurrency(filteredTotals.bonuses, 'PKR')}
              </dd>
            </div>
            <div className="rounded-lg border border-[#0F172A]/25 bg-slate-100 px-3.5 py-2.5 dark:border-indigo-500/40 dark:bg-indigo-950/40">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#0F172A] dark:text-indigo-300">
                Grand Total (Salary + Bonus)
              </dt>
              <dd className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums dark:text-white">
                {formatCurrency(filteredTotals.totalPackage, 'PKR')}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Pagination Footer */}
      {filteredEmployees.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-xs sm:px-6 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-400">
            <span className="tabular-nums">
              Showing{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {(safePage - 1) * pageSize + 1}
              </strong>
              –
              <strong className="text-slate-900 dark:text-slate-100">
                {Math.min(safePage * pageSize, filteredEmployees.length)}
              </strong>{' '}
              of{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {filteredEmployees.length.toLocaleString()}
              </strong>{' '}
              records
            </span>

            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Rows per page:
              </span>
              <select
                value={pageSize}
                onChange={(e) => handleChangePageSize(Number(e.target.value))}
                aria-label="Records per page"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value={25}>25 rows</option>
                <option value={50}>50 rows</option>
                <option value={100}>100 rows</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => handleChangePage(safePage - 1)}
              aria-label="Previous executive employee page"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Previous</span>
            </button>
            <span className="px-2.5 font-mono text-xs font-semibold text-slate-800 tabular-nums dark:text-slate-200">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => handleChangePage(safePage + 1)}
              aria-label="Next executive employee page"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Full Employee Field Inspector Modal */}
      {inspectedEmployee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-4 dark:bg-slate-950/80"
          role="dialog"
          aria-modal="true"
          aria-label={`Complete employee record for ${inspectedEmployee.name}`}
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar
                  name={inspectedEmployee.name}
                  avatarUrl={inspectedEmployee.avatarUrl}
                  sizeClass="h-10 w-10"
                  roundedClass="rounded-lg"
                />
                <div className="min-w-0">
                  <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    {inspectedEmployee.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {inspectedEmployee.employeeCode} · {inspectedEmployee.source} · Complete Field
                    Inspection
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedEmployee(null)}
                aria-label="Close employee details"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    ['Record ID', inspectedEmployee.id],
                    ['Employee Code / ID', inspectedEmployee.employeeCode],
                    ['Full Name', inspectedEmployee.name],
                    ['Record Source', inspectedEmployee.source],
                    ['Corporate Email', inspectedEmployee.email],
                    ['Designation / Title', inspectedEmployee.designation],
                    ['Digital Sign-Off Title', inspectedEmployee.signOffTitle],
                    ['Department', inspectedEmployee.department],
                    ['Staff Category', inspectedEmployee.staffCategory],
                    ['Access Role', inspectedEmployee.isSuperAdmin ? 'Super Admin (Admin)' : inspectedEmployee.role],
                    ['Manager Flag', inspectedEmployee.isManager ? 'Yes — Manager / Lead' : 'No — Individual Contributor'],
                    ['Account Active Flag', inspectedEmployee.active ? 'Active' : 'Inactive'],
                    ['Approval Status', inspectedEmployee.approvalStatus],
                    ['Approval Outcome', inspectedEmployee.approvalOutcome],
                    ['Base Salary (PKR)', formatCurrency(inspectedEmployee.salary, 'PKR')],
                    ['Bonuses (PKR)', formatCurrency(inspectedEmployee.bonuses, 'PKR')],
                    ['Total Package (PKR)', formatCurrency(inspectedEmployee.totalCompensation, 'PKR')],
                    ['Currency Standard', inspectedEmployee.currency],
                    ['Region', inspectedEmployee.region],
                    ['Office Location', inspectedEmployee.officeLocation],
                    ['Mobile Number', inspectedEmployee.mobile],
                    ['Office Extension', inspectedEmployee.extension],
                    ['Joined / Since Date', inspectedEmployee.sinceDate],
                    ['Attendance, Presence / Last Active', `${inspectedEmployee.presenceLabel} (${inspectedEmployee.lastActive})`],
                    ['Reporting Manager', inspectedEmployee.reportsToName],
                    ['Approved By & Date', `${inspectedEmployee.approvedBy} · ${inspectedEmployee.approvedAt}`],
                    [
                      'Out of Office Status',
                      inspectedEmployee.outOfOffice
                        ? `Yes (${inspectedEmployee.oooStartDate || 'Now'} to ${inspectedEmployee.oooEndDate || 'TBD'})`
                        : 'No — Available',
                    ],
                    [
                      'Delegate Approver / OOO Note',
                      inspectedEmployee.delegateApproverName || inspectedEmployee.oooNote || 'None',
                    ],
                  ] as const
                ).map(([label, val]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {label}
                    </dt>
                    <dd className="mt-0.5 break-words font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {val}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-6 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleCopy('Name', inspectedEmployee.name, `modal-name-${inspectedEmployee.id}`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Name</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectedEmployee(null)}
                className="rounded-lg bg-[#0F172A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      <EmployeesPrintDialog
        open={printDialogOpen}
        onClose={() => setPrintDialogOpen(false)}
        employees={printableEmployeeRows}
        activeFiltersSummary={activeFiltersSummary}
        totalUnfilteredCount={unifiedEmployees.length}
        sectionLabel="Our Employee"
        printedBy={currentUser.name}
        initialRowsPerPage={pageSize}
        onNotify={onNotify ? (title, msg, type) => onNotify(title, msg, type) : undefined}
      />
    </section>
  );
}
