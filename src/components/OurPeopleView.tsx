import {
  ArrowUpRight,
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  FileSpreadsheet,
  Filter,
  FolderKanban,
  Globe2,
  LocateFixed,
  Mail,
  MapPin,
  MessageSquareQuote,
  Network,
  PauseCircle,
  Phone,
  Printer,
  RotateCcw,
  Search,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildDefaultWorkersView,
  CORPORATE_20_PROJECTS,
  ENTERPRISE_EMPLOYEES,
  EnterpriseEmployeeRecord,
  mergeCorporateBaselineProjects,
} from '../data/enterpriseDataset';
import {
  NEXOPS_SAMPLE_PEOPLE,
  PeopleDirectoryMember,
  StaffCategory,
} from '../data/ourPeopleSample';
import { CompanyProject, TeamMember } from '../types/nexops';
import { exportEmployeesToExcel } from '../utils/excelExport';
import { convertCurrency, copyTextToClipboard, formatCurrency } from '../utils/storage';
import { EmployeesPrintDialog, type PrintableEmployeeRow } from './EmployeesPrintDialog';
import { OrgHierarchyTreePanel } from './OrgHierarchyTreePanel';
import { ProjectVisualAsset } from './ProjectVisualAsset';
import {
  ProjectContributorsSection,
  ProjectWorkHistoryModal,
} from './ProjectWorkHistoryModal';
import { UserAvatar } from './UserAvatar';

interface OurPeopleViewProps {
  companyName: string;
  currentUser: TeamMember;
  projects?: CompanyProject[];
  onNavigateToMail?: () => void;
  onNavigateToProjects?: () => void;
  onNotify?: (
    title: string,
    description?: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
    bypassFocusSuppression?: boolean,
  ) => void;
}

type PeopleWorkspaceTab = 'employees' | 'projects' | 'hierarchy';
type CounterScopeFilter =
  | 'all_employees'
  | 'managers'
  | 'staff_employees'
  | 'projects'
  | 'passed'
  | 'dropped';

function formatTenureLabel(sinceIso: string): string {
  const start = new Date(`${sinceIso}T00:00:00`);
  if (Number.isNaN(start.getTime())) return sinceIso;

  const formattedDate = start.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });

  const now = new Date();
  let totalMonths =
    (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (totalMonths < 0) totalMonths = 0;
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  const durationParts: string[] = [];
  if (years > 0) durationParts.push(`${years} yr${years > 1 ? 's' : ''}`);
  if (months > 0 || years === 0) durationParts.push(`${months} mo${months === 1 ? '' : 's'}`);

  return `Since ${formattedDate} (${durationParts.join(' ')})`;
}

function resolveProjectOutcome(proj: CompanyProject): 'Passed' | 'Active' | 'Dropped' {
  if (proj.outcomeStatus) return proj.outcomeStatus;
  if (proj.status === 'Completed') return 'Passed';
  if (proj.status === 'On Hold') return 'Dropped';
  return 'Active';
}

export function OurPeopleView({
  companyName,
  currentUser,
  projects = CORPORATE_20_PROJECTS,
  onNavigateToMail,
  onNavigateToProjects,
  onNotify,
}: OurPeopleViewProps) {
  const [activeTab, setActiveTab] = useState<PeopleWorkspaceTab>('employees');
  const [counterScope, setCounterScope] = useState<CounterScopeFilter>('all_employees');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [regionFilter, setRegionFilter] = useState<string>('All');
  const [outcomeSubFilter, setOutcomeSubFilter] = useState<'all' | 'employees' | 'projects'>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const deferredLedgerSearch = useDeferredValue(ledgerSearch);
  const [pageSize, setPageSize] = useState<25 | 50 | 100>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const employeeTableContainerRef = useRef<HTMLDivElement | null>(null);
  const [copiedFieldKey, setCopiedFieldKey] = useState<string | null>(null);
  const [historyProject, setHistoryProject] = useState<CompanyProject | null>(null);
  const [printDialogOpen, setPrintDialogOpen] = useState(false);
  const [selectedEmployeeRecord, setSelectedEmployeeRecord] =
    useState<EnterpriseEmployeeRecord | null>(null);

  const portfolioProjects = useMemo(
    () => mergeCorporateBaselineProjects(projects),
    [projects],
  );

  // Workforce & Financial Totals
  const ledgerMetrics = useMemo(() => {
    const totalEmployees = ENTERPRISE_EMPLOYEES.length;
    const managerCount = ENTERPRISE_EMPLOYEES.filter((e) => e.isManager).length;
    const staffOnlyCount = totalEmployees - managerCount;
    const passedEmployeesCount = ENTERPRISE_EMPLOYEES.filter(
      (e) => e.approvalOutcome === 'Passed',
    ).length;
    const droppedEmployeesCount = ENTERPRISE_EMPLOYEES.filter(
      (e) => e.approvalOutcome === 'Dropped',
    ).length;

    const totalSalaryPool = ENTERPRISE_EMPLOYEES.reduce((sum, e) => sum + e.salary, 0);
    const totalBonusesPool = ENTERPRISE_EMPLOYEES.reduce((sum, e) => sum + e.bonuses, 0);

    const totalProjects = portfolioProjects.length;
    const passedProjectsCount = portfolioProjects.filter(
      (p) => resolveProjectOutcome(p) === 'Passed',
    ).length;
    const droppedProjectsCount = portfolioProjects.filter(
      (p) => resolveProjectOutcome(p) === 'Dropped',
    ).length;
    const activeProjectsCount = totalProjects - passedProjectsCount - droppedProjectsCount;

    const totalReceivedPkr = portfolioProjects.reduce(
      (sum, p) =>
        sum +
        convertCurrency(p.amountReceived ?? p.estimatedBudget ?? 0, p.currency || 'PKR', 'PKR'),
      0,
    );
    const totalInvestedPkr = portfolioProjects.reduce(
      (sum, p) =>
        sum +
        convertCurrency(p.amountInvested ?? p.actualSpend ?? 0, p.currency || 'PKR', 'PKR'),
      0,
    );

    const deptCounts = new Map<string, number>();
    const regionCounts = new Map<string, number>();
    for (const emp of ENTERPRISE_EMPLOYEES) {
      deptCounts.set(emp.department, (deptCounts.get(emp.department) ?? 0) + 1);
      regionCounts.set(emp.region, (regionCounts.get(emp.region) ?? 0) + 1);
    }

    return {
      totalEmployees,
      managerCount,
      staffOnlyCount,
      passedEmployeesCount,
      droppedEmployeesCount,
      totalSalaryPool,
      totalBonusesPool,
      totalProjects,
      passedProjectsCount,
      droppedProjectsCount,
      activeProjectsCount,
      totalReceivedPkr,
      totalInvestedPkr,
      netBalancePkr: totalReceivedPkr - totalInvestedPkr,
      passedTotalCount: passedProjectsCount + passedEmployeesCount,
      droppedTotalCount: droppedProjectsCount + droppedEmployeesCount,
      deptOptions: Array.from(deptCounts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
      regionOptions: Array.from(regionCounts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
    };
  }, [portfolioProjects]);

  const handleSelectCounterScope = (nextScope: CounterScopeFilter) => {
    setCounterScope(nextScope);
    setCurrentPage(1);
    if (nextScope === 'projects') {
      setActiveTab('projects');
    } else if (nextScope === 'passed' || nextScope === 'dropped') {
      if (outcomeSubFilter === 'projects') {
        setActiveTab('projects');
      } else {
        setActiveTab('employees');
      }
    } else {
      setActiveTab('employees');
    }
  };

  const employeeSearchIndex = useMemo(() => {
    const index = new Map<string, string>();
    for (const emp of ENTERPRISE_EMPLOYEES) {
      index.set(
        emp.id,
        `${emp.name} ${emp.designation} ${emp.department} ${emp.region} ${emp.employeeCode}`.toLowerCase(),
      );
    }
    return index;
  }, []);

  const filteredEmployees = useMemo(() => {
    const q = deferredLedgerSearch.trim().toLowerCase();
    return ENTERPRISE_EMPLOYEES.filter((emp) => {
      if (counterScope === 'managers' && !emp.isManager) return false;
      if (counterScope === 'staff_employees' && emp.isManager) return false;
      if (counterScope === 'passed' && emp.approvalOutcome !== 'Passed') return false;
      if (counterScope === 'dropped' && emp.approvalOutcome !== 'Dropped') return false;
      if (departmentFilter !== 'All' && emp.department !== departmentFilter) return false;
      if (regionFilter !== 'All' && emp.region !== regionFilter) return false;
      if (!q) return true;
      return (employeeSearchIndex.get(emp.id) ?? '').includes(q);
    });
  }, [counterScope, departmentFilter, regionFilter, deferredLedgerSearch, employeeSearchIndex]);

  const filteredProjects = useMemo(() => {
    const q = deferredLedgerSearch.trim().toLowerCase();
    return portfolioProjects.filter((proj) => {
      const outcome = resolveProjectOutcome(proj);
      if (counterScope === 'passed' && outcome !== 'Passed') return false;
      if (counterScope === 'dropped' && outcome !== 'Dropped') return false;
      if (departmentFilter !== 'All' && proj.department !== departmentFilter) return false;
      if (!q) return true;
      return (
        proj.name.toLowerCase().includes(q) ||
        proj.code.toLowerCase().includes(q) ||
        proj.leadManager.toLowerCase().includes(q) ||
        proj.department.toLowerCase().includes(q) ||
        (proj.summary ?? '').toLowerCase().includes(q)
      );
    });
  }, [portfolioProjects, counterScope, departmentFilter, deferredLedgerSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedEmployees = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, safePage, pageSize]);

  const filteredEmployeeTotals = useMemo(() => {
    let salary = 0;
    let bonuses = 0;
    for (const emp of filteredEmployees) {
      salary += emp.salary;
      bonuses += emp.bonuses;
    }
    return {
      count: filteredEmployees.length,
      salary,
      bonuses,
      grandTotal: salary + bonuses,
      isFullDataset: filteredEmployees.length === ENTERPRISE_EMPLOYEES.length,
    };
  }, [filteredEmployees]);

  const printableEmployeeRows = useMemo<PrintableEmployeeRow[]>(
    () =>
      filteredEmployees.map((emp) => ({
        id: emp.id,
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
    if (counterScope === 'managers') parts.push('Managers only');
    else if (counterScope === 'staff_employees') parts.push('Staff only');
    else if (counterScope === 'passed') parts.push('Outcome: Passed');
    else if (counterScope === 'dropped') parts.push('Outcome: Dropped');
    if (departmentFilter !== 'All') parts.push(`Dept: ${departmentFilter}`);
    if (regionFilter !== 'All') parts.push(`Region: ${regionFilter}`);
    if (ledgerSearch.trim()) parts.push(`Search: "${ledgerSearch.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : 'All employees (no filters)';
  }, [counterScope, departmentFilter, regionFilter, ledgerSearch]);

  const handleChangePage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    const el = employeeTableContainerRef.current;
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

  const handleExportAllEmployeesExcel = () => {
    const ok = exportEmployeesToExcel(
      ENTERPRISE_EMPLOYEES,
      'NexOps_Enterprise_Employees_1150.xlsx',
      `Full ${ENTERPRISE_EMPLOYEES.length.toLocaleString()}-Employee Dataset`,
    );
    if (ok) {
      onNotify?.(
        'Success!',
        `Exported all ${ENTERPRISE_EMPLOYEES.length.toLocaleString()} Muslim employees to Excel (.xlsx) with Salary, Bonus & Grand Total summary`,
        'success',
        true,
      );
    } else {
      onNotify?.(
        'Export Failed',
        'Unable to generate the Excel workbook. Please try again.',
        'error',
        true,
      );
    }
  };

  const handleResetFilters = () => {
    setCounterScope('all_employees');
    setDepartmentFilter('All');
    setRegionFilter('All');
    setOutcomeSubFilter('all');
    setLedgerSearch('');
    setCurrentPage(1);
    setActiveTab('employees');
  };

  // --- Existing Organization Hierarchy State & Logic ---
  const directoryPeople: PeopleDirectoryMember[] = useMemo(() => {
    const cleanEmail = currentUser.email.trim().toLowerCase();
    const existingIdx = NEXOPS_SAMPLE_PEOPLE.findIndex(
      (p) =>
        p.email.trim().toLowerCase() === cleanEmail ||
        p.employeeCode.toLowerCase() === currentUser.employeeId.trim().toLowerCase(),
    );

    if (existingIdx >= 0) {
      return NEXOPS_SAMPLE_PEOPLE.map((p, idx) =>
        idx === existingIdx
          ? {
              ...p,
              name: currentUser.name || p.name,
              avatarUrl: currentUser.avatarUrl ?? p.avatarUrl,
              isCurrentUser: true,
            }
          : p,
      );
    }

    const mappedCategory: StaffCategory =
      currentUser.role === 'Admin'
        ? 'Executive Leadership'
        : currentUser.role === 'Editor'
          ? 'Department Lead'
          : 'Full-Time Staff';

    const selfEntry: PeopleDirectoryMember = {
      id: `self-${currentUser.id}`,
      employeeCode: currentUser.employeeId || 'NEX-200',
      name: currentUser.name,
      title: currentUser.signOffTitle || currentUser.title || currentUser.role,
      department: currentUser.department || 'Operations & QA',
      officeLocation: 'North Tower HQ · Suite 500',
      sinceDate: (currentUser.approvedAt || '2024-01-15').slice(0, 10),
      email: currentUser.email,
      extension: 'Ext. 1005',
      mobile: '+1 (555) 010-2000',
      staffCategory: mappedCategory,
      managerId: NEXOPS_SAMPLE_PEOPLE[0]?.id ?? null,
      avatarUrl: currentUser.avatarUrl,
      isCurrentUser: true,
    };

    return [NEXOPS_SAMPLE_PEOPLE[0], selfEntry, ...NEXOPS_SAMPLE_PEOPLE.slice(1)];
  }, [currentUser]);

  const currentUserEntry = useMemo(
    () => directoryPeople.find((p) => p.isCurrentUser) ?? directoryPeople[0],
    [directoryPeople],
  );

  const peopleById = useMemo(() => {
    const map = new Map<string, PeopleDirectoryMember>();
    for (const p of directoryPeople) {
      map.set(p.id, p);
    }
    return map;
  }, [directoryPeople]);

  const childrenByManager = useMemo(() => {
    const map = new Map<string, PeopleDirectoryMember[]>();
    for (const p of directoryPeople) {
      if (!p.managerId || !peopleById.has(p.managerId)) continue;
      const list = map.get(p.managerId) ?? [];
      list.push(p);
      map.set(p.managerId, list);
    }
    return map;
  }, [directoryPeople, peopleById]);

  const roots = useMemo(
    () => directoryPeople.filter((p) => !p.managerId || !peopleById.has(p.managerId)),
    [directoryPeople, peopleById],
  );

  const [selectedPersonId, setSelectedPersonId] = useState<string>(
    () => currentUserEntry?.id ?? directoryPeople[0]?.id ?? '',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const r of roots) {
      initial[r.id] = true;
    }
    if (currentUserEntry?.managerId) {
      initial[currentUserEntry.managerId] = true;
    }
    return initial;
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!peopleById.has(selectedPersonId) && directoryPeople[0]) {
      setSelectedPersonId(directoryPeople[0].id);
    }
  }, [peopleById, selectedPersonId, directoryPeople]);

  const selectedPerson = peopleById.get(selectedPersonId) ?? directoryPeople[0] ?? null;

  const matchedIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const set = new Set<string>();
    for (const p of directoryPeople) {
      if (
        p.name.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.officeLocation.toLowerCase().includes(q) ||
        p.employeeCode.toLowerCase().includes(q) ||
        p.staffCategory.toLowerCase().includes(q)
      ) {
        set.add(p.id);
      }
    }
    return set;
  }, [directoryPeople, searchQuery]);

  const visibleBranchIds = useMemo(() => {
    if (!matchedIds) return null;
    const visible = new Set<string>();
    for (const id of matchedIds) {
      let cursor: PeopleDirectoryMember | undefined = peopleById.get(id);
      const guard = new Set<string>();
      while (cursor && !guard.has(cursor.id)) {
        guard.add(cursor.id);
        visible.add(cursor.id);
        cursor = cursor.managerId ? peopleById.get(cursor.managerId) : undefined;
      }
    }
    return visible;
  }, [matchedIds, peopleById]);

  const expandAncestorsAndSelect = (personId: string) => {
    const nextExpanded: Record<string, boolean> = { ...expandedIds };
    let cursor = peopleById.get(personId);
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor.id)) {
      guard.add(cursor.id);
      if (cursor.managerId) {
        nextExpanded[cursor.managerId] = true;
      }
      cursor = cursor.managerId ? peopleById.get(cursor.managerId) : undefined;
    }
    setExpandedIds(nextExpanded);
    setSelectedPersonId(personId);
  };

  const handleFindMe = () => {
    if (!currentUserEntry) return;
    setSearchQuery('');
    expandAncestorsAndSelect(currentUserEntry.id);
  };

  const handleExpandAll = () => {
    const next: Record<string, boolean> = {};
    for (const p of directoryPeople) {
      if ((childrenByManager.get(p.id)?.length ?? 0) > 0) {
        next[p.id] = true;
      }
    }
    setExpandedIds(next);
  };

  const handleCollapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const r of roots) {
      next[r.id] = false;
    }
    setExpandedIds(next);
  };

  const toggleNodeExpand = (personId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [personId]: !prev[personId],
    }));
  };

  const handleCopyField = async (
    personId: string,
    field: 'name' | 'email',
    value: string,
  ) => {
    const copied = await copyTextToClipboard(value);
    if (copied) {
      const key = `${personId}:${field}`;
      setCopiedFieldKey(key);
      window.setTimeout(() => {
        setCopiedFieldKey((prev) => (prev === key ? null : prev));
      }, 2000);
      onNotify?.(
        'Success!',
        field === 'name' ? 'Name copied to clipboard' : 'Email copied to clipboard',
        'success',
        true,
      );
    }
  };

  const handleCopyInfo = async (person: PeopleDirectoryMember) => {
    const summary = `${person.name} (${person.employeeCode}) — ${person.title}, ${person.department} | ${person.officeLocation} | ${person.email} | ${person.extension}`;
    const copied = await copyTextToClipboard(summary);
    if (copied) {
      setCopiedId(person.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === person.id ? null : prev));
      }, 2000);
      onNotify?.(
        'Success!',
        `${person.name}'s profile info copied to clipboard`,
        'success',
        true,
      );
    }
  };

  const selectedManager = selectedPerson?.managerId
    ? peopleById.get(selectedPerson.managerId) ?? null
    : null;
  const selectedDirectReports = selectedPerson
    ? childrenByManager.get(selectedPerson.id) ?? []
    : [];

  const renderTreeNode = (person: PeopleDirectoryMember, depth = 0): ReactNode => {
    if (visibleBranchIds && !visibleBranchIds.has(person.id)) {
      return null;
    }
    const allChildren = childrenByManager.get(person.id) ?? [];
    const visibleChildren = visibleBranchIds
      ? allChildren.filter((c) => visibleBranchIds.has(c.id))
      : allChildren;
    const hasChildren = allChildren.length > 0;
    const isExpanded = Boolean(visibleBranchIds ? visibleChildren.length > 0 : expandedIds[person.id]);
    const isSelected = selectedPerson?.id === person.id;
    const isMatch = matchedIds ? matchedIds.has(person.id) : false;

    return (
      <div key={person.id} className="select-none">
        <div
          style={{ paddingLeft: `${depth * 14 + 6}px` }}
          className={`group flex items-center gap-1.5 rounded-lg py-1.5 pr-2 transition-colors ${
            isSelected
              ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
              : isMatch
                ? 'bg-indigo-50/80 text-slate-900 hover:bg-indigo-100/70 dark:bg-indigo-950/40 dark:text-slate-100 dark:hover:bg-indigo-950/60'
                : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800/70'
          }`}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleNodeExpand(person.id);
              }}
              aria-label={isExpanded ? `Collapse ${person.name}'s team` : `Expand ${person.name}'s team`}
              aria-expanded={isExpanded}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                isSelected
                  ? 'text-slate-200 hover:bg-white/15 hover:text-white'
                  : 'text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white'
              }`}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="inline-block h-6 w-6 shrink-0" aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={() => setSelectedPersonId(person.id)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <UserAvatar
              name={person.name}
              avatarUrl={person.avatarUrl}
              sizeClass="h-7 w-7"
              roundedClass="rounded-full"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`truncate text-xs font-semibold ${
                    isSelected ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {person.name}
                </span>
                {person.isCurrentUser && (
                  <span
                    className={`shrink-0 text-[10px] font-bold ${
                      isSelected ? 'text-indigo-200' : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    (You)
                  </span>
                )}
              </div>
              <p
                className={`truncate text-[11px] ${
                  isSelected ? 'text-slate-300 dark:text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {person.title}
              </p>
            </div>
            {hasChildren && (
              <span
                className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                  isSelected ? 'text-slate-200' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {allChildren.length}
              </span>
            )}
          </button>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {visibleChildren.map((child) => renderTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const renderProjectOutcomeBadge = (outcome: 'Passed' | 'Active' | 'Dropped') => {
    if (outcome === 'Passed') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Passed / Completed</span>
        </span>
      );
    }
    if (outcome === 'Dropped') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-400">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Dropped / On Hold</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400">
        <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Active / In Progress</span>
      </span>
    );
  };

  const showProjectsPanel =
    activeTab === 'projects' ||
    ((counterScope === 'passed' || counterScope === 'dropped') && outcomeSubFilter === 'projects');

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 overflow-x-clip sm:space-y-6">
      {/* Top Balances Summary Cards (PKR) */}
      <section
        aria-label="Employee & Project Financial Balances"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Payroll / Salary Pool
            </span>
            <Wallet className="h-4 w-4 shrink-0 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl 2xl:text-2xl dark:text-slate-100">
            {formatCurrency(ledgerMetrics.totalSalaryPool, 'PKR')}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {ledgerMetrics.totalEmployees.toLocaleString()} Employees ·{' '}
            {ledgerMetrics.managerCount.toLocaleString()} Managers
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Bonuses Allocated
            </span>
            <Coins className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-bold tracking-tight text-emerald-700 tabular-nums sm:text-xl 2xl:text-2xl dark:text-emerald-400">
            {formatCurrency(ledgerMetrics.totalBonusesPool, 'PKR')}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Avg {formatCurrency(Math.round(ledgerMetrics.totalBonusesPool / ledgerMetrics.totalEmployees), 'PKR')} / employee
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Project Funding Received
            </span>
            <FolderKanban className="h-4 w-4 shrink-0 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl 2xl:text-2xl dark:text-slate-100">
            {formatCurrency(ledgerMetrics.totalReceivedPkr, 'PKR')}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Across {ledgerMetrics.totalProjects} Enterprise Projects
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Project Invested &amp; Net Balance
            </span>
            <Building2 className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl 2xl:text-2xl dark:text-slate-100">
            {formatCurrency(ledgerMetrics.totalInvestedPkr, 'PKR')}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Remaining Balance:{' '}
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(ledgerMetrics.netBalancePkr, 'PKR')}
            </span>
          </p>
        </div>
      </section>

      {/* Top Header & Mode Switcher + Export to Excel */}
      <section
        aria-label="Our Employee and Employee Data Header"
        className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6 sm:py-5 lg:flex-row lg:items-center"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white dark:bg-indigo-600">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl">
              Employee Data &amp; People Directory
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{companyName}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span>{ledgerMetrics.totalEmployees.toLocaleString()} Employees</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span>{ledgerMetrics.managerCount} Managers</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span>{ledgerMetrics.totalProjects} Projects</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented Section Tabs */}
          <div
            role="tablist"
            aria-label="Employee workspace views"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'employees'}
              onClick={() => {
                setActiveTab('employees');
                if (counterScope === 'projects') setCounterScope('all_employees');
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'employees'
                  ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Employee Data ({ledgerMetrics.totalEmployees.toLocaleString()})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'projects'}
              onClick={() => setActiveTab('projects')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'projects'
                  ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              20 Projects ({ledgerMetrics.totalProjects})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'hierarchy'}
              onClick={() => setActiveTab('hierarchy')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'hierarchy'
                  ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Org Hierarchy
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintDialogOpen(true)}
              aria-label="Print Our Employee with page selection"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleExportAllEmployeesExcel}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Export to Excel (1,150)</span>
            </button>
          </div>
        </div>
      </section>

      {activeTab === 'hierarchy' ? (
        /* Organization Hierarchy Tree + Directory View */
        <div className="space-y-4">
          <OrgHierarchyTreePanel
            finalBossName={currentUser.role === 'Admin' ? currentUser.name : undefined}
            companyName={companyName}
            printedBy={currentUser.name}
          />
          <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
            <div className="relative w-full sm:w-80">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search hierarchy name, role, or department..."
                aria-label="Search Our Employee hierarchy"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-8 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear hierarchy search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleFindMe}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
            >
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Find me</span>
            </button>
          </div>

          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <section
              aria-label="Organization Hierarchy"
              className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5 xl:col-span-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Network className="h-4 w-4 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Organization Hierarchy
                  </h3>
                  <span className="font-mono text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                    ({matchedIds ? matchedIds.size : directoryPeople.length})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={handleExpandAll}
                    className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Expand all
                  </button>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Collapse
                  </button>
                </div>
              </div>

              <div className="max-h-[620px] space-y-0.5 overflow-y-auto p-3">
                {matchedIds && matchedIds.size === 0 ? (
                  <div className="py-10 text-center">
                    <Users className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
                    <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      No employees matched &ldquo;{searchQuery}&rdquo;
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Try searching another name, department, or role title.
                    </p>
                  </div>
                ) : (
                  roots.map((root) => renderTreeNode(root, 0))
                )}
              </div>
            </section>

            <div className="min-w-0 space-y-5 lg:col-span-7 xl:col-span-8">
              {selectedPerson && (
                <>
                  <section
                    aria-label="Employee Profile Details"
                    className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start dark:border-slate-800">
                      <div className="flex min-w-0 items-center gap-4">
                        <UserAvatar
                          name={selectedPerson.name}
                          avatarUrl={selectedPerson.avatarUrl}
                          sizeClass="h-16 w-16"
                          roundedClass="rounded-full"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
                              {selectedPerson.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyField(selectedPerson.id, 'name', selectedPerson.name)
                              }
                              title="Copy Name"
                              aria-label="Copy Name"
                              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-[#0F172A]/40 hover:bg-slate-100 hover:text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white"
                            >
                              {copiedFieldKey === `${selectedPerson.id}:name` ? (
                                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>
                                {copiedFieldKey === `${selectedPerson.id}:name` ? 'Copied' : 'Copy Name'}
                              </span>
                            </button>
                            {selectedPerson.isCurrentUser && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>You</span>
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                            {selectedPerson.title}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                            <span>{selectedPerson.department}</span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                              {selectedPerson.employeeCode}
                            </span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                              ·
                            </span>
                            <span>{selectedPerson.staffCategory}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        {selectedManager && (
                          <button
                            type="button"
                            onClick={() => expandAncestorsAndSelect(selectedManager.id)}
                            title={`View manager: ${selectedManager.name}`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                            <span>Up to Manager</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleCopyInfo(selectedPerson)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                        >
                          {copiedId === selectedPerson.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Info</span>
                            </>
                          )}
                        </button>

                        {onNavigateToMail && (
                          <button
                            type="button"
                            onClick={onNavigateToMail}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            <span>Message</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                        <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Department</span>
                        </dt>
                        <dd className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                          {selectedPerson.department}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                        <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Office / Location</span>
                        </dt>
                        <dd className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                          {selectedPerson.officeLocation}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                        <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tenure</span>
                        </dt>
                        <dd className="mt-1 text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatTenureLabel(selectedPerson.sinceDate)}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                        <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Corporate Email</span>
                        </dt>
                        <dd className="mt-1 flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {selectedPerson.email}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyField(selectedPerson.id, 'email', selectedPerson.email)
                            }
                            title="Copy Email"
                            aria-label="Copy Email"
                            className="inline-flex shrink-0 items-center justify-center rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-[#0F172A] dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            {copiedFieldKey === `${selectedPerson.id}:email` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </dd>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                        <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Contact / Extension</span>
                        </dt>
                        <dd className="mt-1 font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                          {selectedPerson.mobile} · {selectedPerson.extension}
                        </dd>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                        <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reporting Manager</span>
                        </dt>
                        <dd className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                          {selectedManager ? (
                            <button
                              type="button"
                              onClick={() => expandAncestorsAndSelect(selectedManager.id)}
                              className="inline-flex items-center gap-1 text-left text-indigo-700 hover:underline dark:text-indigo-400"
                            >
                              <span>{selectedManager.name}</span>
                              <ArrowUpRight className="h-3 w-3 shrink-0" />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                              <BadgeCheck className="h-3.5 w-3.5 text-[#0F172A] dark:text-indigo-400" />
                              Executive Leadership Root
                            </span>
                          )}
                        </dd>
                      </div>

                      {(() => {
                        const matchedEmp =
                          ENTERPRISE_EMPLOYEES.find(
                            (e) =>
                              e.name.toLowerCase() === selectedPerson.name.toLowerCase(),
                          ) ??
                          ENTERPRISE_EMPLOYEES.find(
                            (e) => e.staffCategory === selectedPerson.staffCategory,
                          ) ??
                          ENTERPRISE_EMPLOYEES[0];
                        return (
                          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                            <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Compensation (PKR)</span>
                            </dt>
                            <dd className="mt-1 font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                              {formatCurrency(matchedEmp.salary, 'PKR')}{' '}
                              <span className="font-normal text-slate-400">·</span>{' '}
                              <span className="text-emerald-700 dark:text-emerald-400">
                                +{formatCurrency(matchedEmp.bonuses, 'PKR')} bonus
                              </span>
                            </dd>
                          </div>
                        );
                      })()}
                    </dl>
                  </section>

                  <section
                    aria-label="Direct Reports"
                    className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                          Direct Reports &amp; Team
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {selectedDirectReports.length > 0
                            ? `Select a team member reporting to ${selectedPerson.name} to inspect their profile and sub-team`
                            : `Reporting structure details for ${selectedPerson.name}`}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                        {selectedDirectReports.length} Direct{' '}
                        {selectedDirectReports.length === 1 ? 'Report' : 'Reports'}
                      </span>
                    </div>

                    {selectedDirectReports.length === 0 ? (
                      <div className="py-8 text-center">
                        <Users className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
                        <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          No direct reports assigned
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {selectedPerson.name} operates as an individual specialist within{' '}
                          {selectedPerson.department}.
                        </p>
                        {selectedManager && (
                          <button
                            type="button"
                            onClick={() => expandAncestorsAndSelect(selectedManager.id)}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                            <span>View {selectedManager.name}&apos;s Team</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {selectedDirectReports.map((report) => {
                          const subTeamCount = childrenByManager.get(report.id)?.length ?? 0;
                          return (
                            <button
                              key={report.id}
                              type="button"
                              onClick={() => expandAncestorsAndSelect(report.id)}
                              className="group flex min-w-0 items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-left transition-colors hover:border-[#0F172A]/40 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-indigo-500/60 dark:hover:bg-slate-800/60"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <UserAvatar
                                  name={report.name}
                                  avatarUrl={report.avatarUrl}
                                  sizeClass="h-10 w-10"
                                  roundedClass="rounded-full"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-slate-900 group-hover:text-[#0F172A] dark:text-slate-100 dark:group-hover:text-indigo-300">
                                    {report.name}
                                  </p>
                                  <p className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                    {report.title}
                                  </p>
                                  <p className="mt-1 truncate text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                    {report.department} · {report.employeeCode}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 flex-col items-end gap-1">
                                <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-indigo-300" />
                                {subTeamCount > 0 && (
                                  <span className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                                    {subTeamCount} team
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Main Employee Data Ledger + Left-Side Dropdown Counters + 20 Projects View */
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Left-Side Dropdown Counters & Quick Filtering Sidebar */}
          <aside
            aria-label="Left-Side Counters and Filters"
            className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-20 lg:col-span-4 xl:col-span-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Live Counters &amp; Filters
                </h3>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            {/* Primary Counter Scope Dropdown */}
            <div>
              <label
                htmlFor="left-counter-scope-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Filter by Category &amp; Count
              </label>
              <select
                id="left-counter-scope-select"
                value={counterScope}
                onChange={(e) => handleSelectCounterScope(e.target.value as CounterScopeFilter)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-500"
              >
                <option value="all_employees">
                  Number of Employees ({ledgerMetrics.totalEmployees.toLocaleString()})
                </option>
                <option value="managers">
                  Number of Managers ({ledgerMetrics.managerCount.toLocaleString()})
                </option>
                <option value="staff_employees">
                  Individual Staff ({ledgerMetrics.staffOnlyCount.toLocaleString()})
                </option>
                <option value="projects">
                  Number of Projects ({ledgerMetrics.totalProjects})
                </option>
                <option value="passed">
                  Number of Passed / Approved ({ledgerMetrics.passedTotalCount.toLocaleString()})
                </option>
                <option value="dropped">
                  Number of Dropped / Rejected ({ledgerMetrics.droppedTotalCount.toLocaleString()})
                </option>
              </select>
            </div>

            {/* Interactive Counter Breakdown Selector Buttons */}
            <div className="space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Quick Counter Selectors
              </p>

              {(
                [
                  {
                    id: 'managers' as CounterScopeFilter,
                    label: 'Number of Managers',
                    count: ledgerMetrics.managerCount.toLocaleString(),
                  },
                  {
                    id: 'all_employees' as CounterScopeFilter,
                    label: 'Number of Employees',
                    count: ledgerMetrics.totalEmployees.toLocaleString(),
                  },
                  {
                    id: 'projects' as CounterScopeFilter,
                    label: 'Number of Projects',
                    count: String(ledgerMetrics.totalProjects),
                  },
                  {
                    id: 'passed' as CounterScopeFilter,
                    label: 'Passed / Approved Items',
                    count: `${ledgerMetrics.passedProjectsCount}P · ${ledgerMetrics.passedEmployeesCount}E`,
                  },
                  {
                    id: 'dropped' as CounterScopeFilter,
                    label: 'Dropped / Rejected Items',
                    count: `${ledgerMetrics.droppedProjectsCount}P · ${ledgerMetrics.droppedEmployeesCount}E`,
                  },
                ]
              ).map((item) => {
                const isSelected = counterScope === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectCounterScope(item.id)}
                    aria-pressed={isSelected}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span
                      className={`shrink-0 font-mono text-[11px] tabular-nums ${
                        isSelected ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Passed / Dropped Target View Dropdown when Passed or Dropped is chosen */}
            {(counterScope === 'passed' || counterScope === 'dropped') && (
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <label
                  htmlFor="outcome-target-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Inspect {counterScope === 'passed' ? 'Passed' : 'Dropped'} Records
                </label>
                <select
                  id="outcome-target-select"
                  value={outcomeSubFilter}
                  onChange={(e) => {
                    const next = e.target.value as 'all' | 'employees' | 'projects';
                    setOutcomeSubFilter(next);
                    setActiveTab(next === 'projects' ? 'projects' : 'employees');
                    setCurrentPage(1);
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="employees">
                    Employee Records (
                    {counterScope === 'passed'
                      ? ledgerMetrics.passedEmployeesCount
                      : ledgerMetrics.droppedEmployeesCount}
                    )
                  </option>
                  <option value="projects">
                    Project Records (
                    {counterScope === 'passed'
                      ? ledgerMetrics.passedProjectsCount
                      : ledgerMetrics.droppedProjectsCount}
                    )
                  </option>
                </select>
              </div>
            )}

            {/* Department Filter Dropdown */}
            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <label
                htmlFor="left-dept-filter"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Department Filter
              </label>
              <select
                id="left-dept-filter"
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="All">
                  All Departments ({ledgerMetrics.totalEmployees.toLocaleString()})
                </option>
                {ledgerMetrics.deptOptions.map(([dept, count]) => (
                  <option key={dept} value={dept}>
                    {dept} ({count})
                  </option>
                ))}
              </select>
            </div>

            {/* Region Filter Dropdown */}
            {!showProjectsPanel && (
              <div>
                <label
                  htmlFor="left-region-filter"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Region Filter
                </label>
                <select
                  id="left-region-filter"
                  value={regionFilter}
                  onChange={(e) => {
                    setRegionFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="All">
                    All Regions ({ledgerMetrics.totalEmployees.toLocaleString()})
                  </option>
                  {ledgerMetrics.regionOptions.map(([reg, count]) => (
                    <option key={reg} value={reg}>
                      {reg} ({count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {onNavigateToProjects && (
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onNavigateToProjects}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Full Projects Module</span>
                </button>
              </div>
            )}
          </aside>

          {/* Right Main Data Workspace */}
          <div className="min-w-0 space-y-4 lg:col-span-8 xl:col-span-9">
            {/* Search & Status Strip */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={ledgerSearch}
                  onChange={(e) => {
                    setLedgerSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={
                    showProjectsPanel
                      ? 'Search 20 projects by name, code, lead manager, or summary...'
                      : 'Search 1,150 employees by Muslim name, designation, department, or region...'
                  }
                  aria-label="Search employee or project records"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-8 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-500"
                />
                {ledgerSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerSearch('');
                      setCurrentPage(1);
                    }}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums dark:text-slate-300">
                <span className="font-semibold">
                  {showProjectsPanel
                    ? `${filteredProjects.length} of ${portfolioProjects.length} Projects`
                    : `${filteredEmployees.length.toLocaleString()} of ${ledgerMetrics.totalEmployees.toLocaleString()} Employees`}
                </span>
                {!showProjectsPanel && (
                  <label className="inline-flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Rows:
                    </span>
                    <select
                      aria-label="Rows per page"
                      value={pageSize}
                      onChange={(e) => handleChangePageSize(Number(e.target.value))}
                      className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value={25}>25 / page</option>
                      <option value={50}>50 / page</option>
                      <option value={100}>100 / page</option>
                    </select>
                  </label>
                )}
              </div>
            </div>

            {showProjectsPanel ? (
              /* 20 Detailed Projects Grid with Pictures, Amounts, Summaries */
              filteredProjects.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
                  <FolderKanban className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                  <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    No projects match the current filter
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-3 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredProjects.map((proj) => {
                    const outcome = resolveProjectOutcome(proj);
                    const received = proj.amountReceived ?? proj.estimatedBudget ?? 0;
                    const invested = proj.amountInvested ?? proj.actualSpend ?? 0;
                    const cur = proj.currency || 'PKR';
                    return (
                      <article
                        key={proj.id}
                        className="nexops-cv-card group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                      >
                        <ProjectVisualAsset
                          visualKey={proj.visualKey}
                          projectCode={proj.code}
                          projectName={proj.name}
                          department={proj.department}
                          onClick={() => setHistoryProject(proj)}
                          className="aspect-[16/9] w-full shrink-0"
                        />
                        <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {renderProjectOutcomeBadge(outcome)}
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {proj.department}
                              </span>
                            </div>

                            <div className="mt-2.5 flex items-center gap-2.5">
                              <ProjectVisualAsset
                                variant="thumbnail"
                                visualKey={proj.visualKey}
                                projectCode={proj.code}
                                projectName={proj.name}
                                department={proj.department}
                                onClick={() => setHistoryProject(proj)}
                                className="h-10 w-14 rounded-lg"
                              />
                              <h3 className="min-w-0 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                                {proj.name}
                              </h3>
                            </div>

                            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                              {proj.summary}
                            </p>

                            <div className="mt-2.5 rounded-lg border border-indigo-200/70 bg-indigo-50/50 px-3 py-2 dark:border-indigo-900/50 dark:bg-indigo-950/25">
                              <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F172A] dark:text-indigo-200">
                                <MessageSquareQuote className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                                <span>Workers View</span>
                              </p>
                              <p className="mt-1 text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                                {proj.workersView || buildDefaultWorkersView(proj)}
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                            <div className="grid grid-cols-2 gap-3 text-xs">
                              <div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Amount Received
                                </p>
                                <p className="mt-0.5 font-mono font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                  {formatCurrency(received, cur)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Amount Invested
                                </p>
                                <p className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                                  {formatCurrency(invested, cur)}
                                </p>
                              </div>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Lead Manager:{' '}
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                {proj.leadManager}
                              </span>
                            </p>

                            <ProjectContributorsSection
                              project={proj}
                              onOpenFullHistory={setHistoryProject}
                            />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            ) : (
              /* High-Density 1,150 Muslim Employee Data Table */
              <div
                ref={employeeTableContainerRef}
                className="scroll-mt-20 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              >
                {paginatedEmployees.length === 0 ? (
                  <div className="px-6 py-14 text-center">
                    <Users className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      No employee records match your filter
                    </p>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="mt-3 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Mobile Card List (< md) — Zero Horizontal Overflow */}
                    <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
                      {paginatedEmployees.map((emp: EnterpriseEmployeeRecord) => (
                        <div
                          key={emp.id}
                          className="nexops-cv-card space-y-3 p-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <UserAvatar
                                name={emp.name}
                                sizeClass="h-9 w-9"
                                roundedClass="rounded-full"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedEmployeeRecord(emp)}
                                    className="truncate text-left text-xs font-bold text-slate-900 hover:text-indigo-700 dark:text-slate-100 dark:hover:text-indigo-400"
                                  >
                                    {emp.name}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyField(emp.id, 'name', emp.name)
                                    }
                                    title="Copy Name"
                                    aria-label={`Copy ${emp.name}`}
                                    className="inline-flex shrink-0 items-center rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-[#0F172A] dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-white"
                                  >
                                    {copiedFieldKey === `${emp.id}:name` ? (
                                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                  </button>
                                </div>
                                <p className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                  {emp.designation}
                                </p>
                                <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                  {emp.employeeCode} · {emp.isManager ? 'Manager' : 'Staff'}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`shrink-0 text-[11px] font-semibold ${
                                emp.approvalOutcome === 'Passed'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : emp.approvalOutcome === 'Dropped'
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-sky-700 dark:text-sky-400'
                              }`}
                            >
                              {emp.approvalOutcome}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div className="min-w-0">
                              <span className="text-slate-500 dark:text-slate-400">Department</span>
                              <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                                {emp.department}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <span className="text-slate-500 dark:text-slate-400">Region</span>
                              <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                                {emp.region}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <span className="text-slate-500 dark:text-slate-400">Salary</span>
                              <p className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                                {formatCurrency(emp.salary, 'PKR')}
                              </p>
                            </div>
                            <div className="min-w-0">
                              <span className="text-slate-500 dark:text-slate-400">Bonuses</span>
                              <p className="font-mono font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                                {formatCurrency(emp.bonuses, 'PKR')}
                              </p>
                            </div>
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setSelectedEmployeeRecord(emp)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              <span>View Details</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop High-Density Table (>= md) */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                            <th className="py-3 pr-3 pl-4">Employee</th>
                            <th className="px-3 py-3">Designation</th>
                            <th className="px-3 py-3">Department</th>
                            <th className="px-3 py-3">Region</th>
                            <th className="px-3 py-3 text-right">Salary (PKR)</th>
                            <th className="px-3 py-3 text-right">Bonuses (PKR)</th>
                            <th className="py-3 pr-4 pl-3 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {paginatedEmployees.map((emp: EnterpriseEmployeeRecord) => (
                            <tr
                              key={emp.id}
                              onClick={() => setSelectedEmployeeRecord(emp)}
                              className="nexops-cv-row cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/45"
                            >
                              <td className="py-2.5 pr-3 pl-4">
                                <div className="flex items-center gap-2.5">
                                  <UserAvatar
                                    name={emp.name}
                                    sizeClass="h-8 w-8"
                                    roundedClass="rounded-full"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                        {emp.name}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleCopyField(emp.id, 'name', emp.name);
                                        }}
                                        title="Copy Name"
                                        aria-label={`Copy ${emp.name}`}
                                        className="inline-flex shrink-0 items-center rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-[#0F172A] dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-white"
                                      >
                                        {copiedFieldKey === `${emp.id}:name` ? (
                                          <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                        ) : (
                                          <Copy className="h-3 w-3" />
                                        )}
                                      </button>
                                    </div>
                                    <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                      {emp.employeeCode} · {emp.isManager ? 'Manager' : 'Staff'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                                {emp.designation}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                                {emp.department}
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                                <span className="inline-flex items-center gap-1">
                                  <Globe2 className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                                  <span>{emp.region}</span>
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap dark:text-slate-100">
                                {formatCurrency(emp.salary, 'PKR')}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap dark:text-emerald-400">
                                {formatCurrency(emp.bonuses, 'PKR')}
                              </td>
                              <td className="py-2.5 pr-4 pl-3 text-right whitespace-nowrap">
                                <span
                                  className={`font-semibold ${
                                    emp.approvalOutcome === 'Passed'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : emp.approvalOutcome === 'Dropped'
                                        ? 'text-rose-700 dark:text-rose-400'
                                        : 'text-sky-700 dark:text-sky-400'
                                  }`}
                                >
                                  {emp.approvalOutcome}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Final-Page Totals Summary */}
                    {safePage === totalPages && filteredEmployees.length > 0 && (
                      <section
                        aria-label="End-of-list employee compensation totals"
                        className="employees-totals-summary print-avoid-break border-t-2 border-[#0F172A] bg-slate-50 px-4 py-4 dark:border-indigo-500/60 dark:bg-slate-950/70"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                          <h4 className="font-display text-sm font-bold text-[#0F172A] dark:text-slate-100">
                            End-of-List Compensation Totals
                          </h4>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                            {filteredEmployeeTotals.isFullDataset
                              ? `Scope: Full ${ENTERPRISE_EMPLOYEES.length.toLocaleString()}-employee dataset`
                              : `Scope: Filtered rows (${filteredEmployeeTotals.count.toLocaleString()} of ${ENTERPRISE_EMPLOYEES.length.toLocaleString()})`}
                          </span>
                        </div>
                        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Total Employees
                            </dt>
                            <dd className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                              {filteredEmployeeTotals.count.toLocaleString()}
                            </dd>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Total Salaries (PKR)
                            </dt>
                            <dd className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                              {formatCurrency(filteredEmployeeTotals.salary, 'PKR')}
                            </dd>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                            <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Total Bonuses (PKR)
                            </dt>
                            <dd className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                              {formatCurrency(filteredEmployeeTotals.bonuses, 'PKR')}
                            </dd>
                          </div>
                          <div className="rounded-lg border border-[#0F172A]/25 bg-slate-100 px-3.5 py-2.5 dark:border-indigo-500/40 dark:bg-indigo-950/40">
                            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#0F172A] dark:text-indigo-300">
                              Grand Total (Salary + Bonus)
                            </dt>
                            <dd className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums dark:text-white">
                              {formatCurrency(filteredEmployeeTotals.grandTotal, 'PKR')}
                            </dd>
                          </div>
                        </dl>
                      </section>
                    )}

                    {/* Pagination Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
                      <div className="flex flex-wrap items-center gap-3">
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
                            aria-label="Employee table rows per page"
                            value={pageSize}
                            onChange={(e) => handleChangePageSize(Number(e.target.value))}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                          aria-label="Previous employee page"
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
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
                          aria-label="Next employee page"
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <span>Next</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <ProjectWorkHistoryModal
        project={historyProject}
        onClose={() => setHistoryProject(null)}
      />

      {selectedEmployeeRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-2.5 sm:p-4 dark:bg-slate-950/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-detail-modal-title"
          onClick={() => setSelectedEmployeeRecord(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-3.5">
                <UserAvatar
                  name={selectedEmployeeRecord.name}
                  sizeClass="h-12 w-12"
                  roundedClass="rounded-full"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="employee-detail-modal-title"
                      className="truncate font-display text-base font-bold text-slate-900 dark:text-slate-100"
                    >
                      {selectedEmployeeRecord.name}
                    </h2>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyField(
                          selectedEmployeeRecord.id,
                          'name',
                          selectedEmployeeRecord.name,
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      {copiedFieldKey === `${selectedEmployeeRecord.id}:name` ? (
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>
                        {copiedFieldKey === `${selectedEmployeeRecord.id}:name`
                          ? 'Copied'
                          : 'Copy Name'}
                      </span>
                    </button>
                  </div>
                  <p className="mt-0.5 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {selectedEmployeeRecord.designation}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {selectedEmployeeRecord.employeeCode} ·{' '}
                    {selectedEmployeeRecord.isManager ? 'Manager' : 'Staff'} ·{' '}
                    {selectedEmployeeRecord.approvalOutcome}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedEmployeeRecord(null)}
                aria-label="Close employee details"
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {/* PKR Compensation Breakdown */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Monthly Salary (PKR)
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatCurrency(selectedEmployeeRecord.salary, 'PKR')}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Allocated Bonuses (PKR)
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {formatCurrency(selectedEmployeeRecord.bonuses, 'PKR')}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Total Compensation
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-[#0F172A] tabular-nums dark:text-indigo-400">
                    {formatCurrency(
                      selectedEmployeeRecord.salary + selectedEmployeeRecord.bonuses,
                      'PKR',
                    )}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Department
                  </dt>
                  <dd className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                    {selectedEmployeeRecord.department}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Region &amp; Office
                  </dt>
                  <dd className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                    {selectedEmployeeRecord.region} · {selectedEmployeeRecord.officeLocation}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Corporate Email
                  </dt>
                  <dd className="mt-1 flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {selectedEmployeeRecord.email}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyField(
                          selectedEmployeeRecord.id,
                          'email',
                          selectedEmployeeRecord.email,
                        )
                      }
                      aria-label="Copy Email"
                      className="inline-flex shrink-0 items-center rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      {copiedFieldKey === `${selectedEmployeeRecord.id}:email` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Tenure &amp; Contact
                  </dt>
                  <dd className="mt-1 text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatTenureLabel(selectedEmployeeRecord.sinceDate)} ·{' '}
                    {selectedEmployeeRecord.extension}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex items-center justify-end border-t border-slate-200 px-4 py-3 sm:px-6 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedEmployeeRecord(null)}
                className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                Close Details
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
        totalUnfilteredCount={ENTERPRISE_EMPLOYEES.length}
        sectionLabel="Our Employee"
        companyName={companyName}
        printedBy={currentUser.name}
        initialRowsPerPage={pageSize}
        onNotify={onNotify}
      />
    </div>
  );
}
