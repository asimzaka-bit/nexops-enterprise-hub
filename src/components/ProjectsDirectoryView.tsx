import {
  Briefcase,
  CheckCircle2,
  Coins,
  Download,
  FileSpreadsheet,
  FolderKanban,
  History,
  LayoutGrid,
  MessageSquareQuote,
  PauseCircle,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Table2,
  Trash2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  buildDefaultWorkersView,
  CORPORATE_20_PROJECTS,
  ENTERPRISE_EMPLOYEES,
  mergeCorporateBaselineProjects,
} from '../data/enterpriseDataset';
import {
  CompanyProject,
  CurrencyCode,
  Department,
  OperationalRequest,
  PendingEditorChange,
  ProjectOutcomeStatus,
  ProjectStatus,
  ProjectType,
  Role,
  SUPPORTED_CURRENCIES,
  TeamMember,
} from '../types/nexops';
import {
  convertCurrency,
  formatCurrency,
  formatDateTime,
  getBudgetHealthTone,
  getBudgetUtilizationPct,
} from '../utils/storage';
import {
  exportProjectsToCsv,
  exportProjectsToExcel,
} from '../utils/excelExport';
import { ContributorAvatar } from './ContributorAvatar';
import { ProjectVisualAsset } from './ProjectVisualAsset';
import {
  ProjectContributorsSection,
  ProjectWorkHistoryModal,
} from './ProjectWorkHistoryModal';
import { ProjectsPrintHistoryModal } from './ProjectsPrintHistoryModal';
import { BudgetHealthBar, PendingApprovalBadge } from './StatusIndicator';

interface ProjectsDirectoryViewProps {
  projects: CompanyProject[];
  requests: OperationalRequest[];
  activeRole: Role;
  currentUserEmail?: string;
  currentUserName?: string;
  pendingEditorChanges?: PendingEditorChange[];
  departments: string[];
  teamMembers: TeamMember[];
  onCreateProject: (project: Omit<CompanyProject, 'id' | 'updatedAt'>) => void;
  onUpdateProject: (
    projectId: string,
    patch: Partial<Omit<CompanyProject, 'id' | 'updatedAt'>>,
  ) => void;
  onDeleteProject: (projectId: string) => void;
  onFilterQueueByProject?: (projectCode: string) => void;
}

const PROJECT_TYPES: ProjectType[] = [
  'Internal Project',
  'Client Engagement',
  'Vendor Program',
];

const PROJECT_STATUSES: ProjectStatus[] = ['Active', 'On Hold', 'Completed'];

const VISUAL_KEYS: { value: string; label: string }[] = [
  { value: 'datacenter', label: 'Data Center & Cloud' },
  { value: 'solar', label: 'Solar & Renewable Grid' },
  { value: 'port', label: 'Maritime Port & Logistics' },
  { value: 'campus', label: 'Corporate Smart Campus' },
  { value: 'medical', label: 'Diagnostic Lab & Health' },
  { value: 'telecom', label: '5G & Fiber Telecom' },
  { value: 'cybersec', label: 'Zero-Trust Cybersecurity' },
  { value: 'erp', label: 'Enterprise ERP & Finance' },
  { value: 'coldchain', label: 'Cold-Chain Fleet' },
  { value: 'desalination', label: 'Coastal Water Desalination' },
  { value: 'robotics', label: 'Industrial Robotics' },
  { value: 'aviation', label: 'Aviation Hangar MRO' },
  { value: 'fulfillment', label: 'Automated Fulfillment' },
  { value: 'hydro', label: 'Hydro Irrigation Network' },
  { value: 'rail', label: 'Transit Rail Signaling' },
  { value: 'ocr', label: 'Document Digitization Vault' },
  { value: 'battery', label: 'BESS Microgrid Storage' },
  { value: 'cleanroom', label: 'Cleanroom API Gateway' },
  { value: 'pipeline', label: 'Pipeline Telemetry' },
  { value: 'streetlight', label: 'Smart Municipal Grid' },
];

function generateNextProjectCode(projects: CompanyProject[]): string {
  const maxNum = projects.reduce((max, p) => {
    const match = p.code.match(/^PRJ-(\d+)$/i);
    if (match) {
      const n = parseInt(match[1], 10);
      return n > max ? n : max;
    }
    return max;
  }, 220);
  return `PRJ-${maxNum + 1}`;
}

function getProjectOutcome(proj: CompanyProject): ProjectOutcomeStatus {
  if (proj.outcomeStatus) return proj.outcomeStatus;
  if (proj.status === 'Completed') return 'Passed';
  if (proj.status === 'On Hold') return 'Dropped';
  return 'Active';
}

export function ProjectsDirectoryView({
  projects,
  requests,
  activeRole,
  currentUserEmail,
  currentUserName,
  pendingEditorChanges = [],
  departments,
  teamMembers,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onFilterQueueByProject,
}: ProjectsDirectoryViewProps) {
  const canManage = activeRole === 'Admin' || activeRole === 'Editor';

  const displayProjects = useMemo(
    () => mergeCorporateBaselineProjects(projects.length > 0 ? projects : CORPORATE_20_PROJECTS),
    [projects],
  );

  const pendingProjectEditIds = useMemo(() => {
    const set = new Set<string>();
    for (const chg of pendingEditorChanges) {
      if (chg.status === 'pending' && chg.module === 'projects' && chg.action !== 'create') {
        set.add(chg.targetId);
      }
    }
    return set;
  }, [pendingEditorChanges]);

  const pendingCreatedProjects = useMemo(() => {
    if (!canManage) return [];
    const emailLower = (currentUserEmail ?? '').toLowerCase();
    return pendingEditorChanges.filter(
      (chg) =>
        chg.status === 'pending' &&
        chg.module === 'projects' &&
        chg.action === 'create' &&
        (activeRole === 'Admin' || chg.editorEmail.toLowerCase() === emailLower),
    );
  }, [pendingEditorChanges, activeRole, currentUserEmail, canManage]);

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Passed' | 'Active' | 'Dropped'>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [historyProject, setHistoryProject] = useState<CompanyProject | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);

  // Modal Form State
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<ProjectType>('Internal Project');
  const [leadManager, setLeadManager] = useState('');
  const [department, setDepartment] = useState<Department>(departments[0] ?? 'Engineering');
  const [status, setStatus] = useState<ProjectStatus>('Active');
  const [budgetHours, setBudgetHours] = useState('400');
  const [currency, setCurrency] = useState<CurrencyCode>('PKR');
  const [estimatedBudget, setEstimatedBudget] = useState('500000');
  const [actualSpend, setActualSpend] = useState('125000');
  const [summary, setSummary] = useState('');
  const [workersViewInput, setWorkersViewInput] = useState('');
  const [visualKey, setVisualKey] = useState('datacenter');
  const [formError, setFormError] = useState<string | null>(null);

  const availableManagers = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const candidates = [
      ...ENTERPRISE_EMPLOYEES.filter((m) => m.isManager).slice(0, 30).map((m) => m.name),
      ...teamMembers.filter((m) => m.active).map((m) => m.name),
      ...displayProjects.map((p) => p.leadManager),
    ];
    for (const raw of candidates) {
      const clean = raw.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      list.push(clean);
    }
    return list;
  }, [teamMembers, displayProjects]);

  const availableDepartments = useMemo(
    () => Array.from(new Set([...departments, ...displayProjects.map((p) => p.department)])),
    [departments, displayProjects],
  );

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayProjects.filter((p) => {
      const outcome = getProjectOutcome(p);
      const matchesStatus = statusFilter === 'All' || outcome === statusFilter;
      const matchesSearch =
        !q ||
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.leadManager.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q) ||
        (p.summary ?? '').toLowerCase().includes(q) ||
        (p.workersView ?? '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [displayProjects, searchQuery, statusFilter]);

  const activeFiltersSummary = useMemo(() => {
    const parts: string[] = [];
    if (statusFilter !== 'All') parts.push(`Status: ${statusFilter}`);
    if (searchQuery.trim()) parts.push(`Search: "${searchQuery.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : 'All projects / clients (no filters)';
  }, [statusFilter, searchQuery]);

  const passedCount = displayProjects.filter((p) => getProjectOutcome(p) === 'Passed').length;
  const activeCount = displayProjects.filter((p) => getProjectOutcome(p) === 'Active').length;
  const droppedCount = displayProjects.filter((p) => getProjectOutcome(p) === 'Dropped').length;

  const financialRollup = useMemo(() => {
    const totalReceivedPkr = displayProjects.reduce(
      (sum, p) =>
        sum + convertCurrency(p.amountReceived ?? p.estimatedBudget ?? 0, p.currency || 'PKR', 'PKR'),
      0,
    );
    const totalInvestedPkr = displayProjects.reduce(
      (sum, p) =>
        sum + convertCurrency(p.amountInvested ?? p.actualSpend ?? 0, p.currency || 'PKR', 'PKR'),
      0,
    );
    const utilPct = getBudgetUtilizationPct(totalReceivedPkr, totalInvestedPkr);
    return {
      totalReceivedPkr,
      totalInvestedPkr,
      netBalancePkr: totalReceivedPkr - totalInvestedPkr,
      utilPct,
    };
  }, [displayProjects]);

  const getLinkedRequestsCount = (proj: CompanyProject) =>
    requests.filter(
      (r) =>
        r.projectId === proj.id ||
        (r.projectCode && r.projectCode.toLowerCase() === proj.code.toLowerCase()),
    ).length;

  const openCreateModal = () => {
    setCode(generateNextProjectCode(displayProjects));
    setName('');
    setType('Internal Project');
    setLeadManager(availableManagers[0] ?? '');
    setDepartment(availableDepartments[0] ?? 'Engineering');
    setStatus('Active');
    setBudgetHours('1200');
    setCurrency('PKR');
    setEstimatedBudget('25000000');
    setActualSpend('0');
    setSummary('');
    setWorkersViewInput('');
    setVisualKey('datacenter');
    setFormError(null);
    setModalOpen(true);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    const cleanLead = leadManager.trim();
    const cleanSummary = summary.trim();
    const cleanWorkersView = workersViewInput.trim();
    const parsedHours = Number(budgetHours);
    const parsedReceived = Number(estimatedBudget);
    const parsedInvested = Number(actualSpend);

    if (!cleanCode) {
      setFormError('Project code is required (e.g. PRJ-221).');
      return;
    }
    if (!cleanName) {
      setFormError('Project, Client, or Vendor name is required.');
      return;
    }
    if (!cleanLead) {
      setFormError('Lead Manager is required.');
      return;
    }
    if (Number.isNaN(parsedHours) || parsedHours < 0) {
      setFormError('Budget / Target Hours must be a non-negative number.');
      return;
    }
    if (Number.isNaN(parsedReceived) || parsedReceived < 0) {
      setFormError('Amount Received must be a non-negative number.');
      return;
    }
    if (Number.isNaN(parsedInvested) || parsedInvested < 0) {
      setFormError('Amount Invested must be a non-negative number.');
      return;
    }

    const duplicateCode = displayProjects.some(
      (p) => p.code.toLowerCase() === cleanCode.toLowerCase(),
    );
    if (duplicateCode) {
      setFormError(`Project code "${cleanCode}" already exists in the directory.`);
      return;
    }

    const nextOutcome: ProjectOutcomeStatus =
      status === 'Completed' ? 'Passed' : status === 'On Hold' ? 'Dropped' : 'Active';

    const payload = {
      code: cleanCode,
      name: cleanName,
      type,
      leadManager: cleanLead,
      department,
      status,
      outcomeStatus: nextOutcome,
      budgetHours: Math.round(parsedHours),
      currency,
      estimatedBudget: Math.round(parsedReceived),
      actualSpend: Math.round(parsedInvested),
      amountReceived: Math.round(parsedReceived),
      amountInvested: Math.round(parsedInvested),
      summary:
        cleanSummary ||
        `${cleanName} led by ${cleanLead} under ${department}. Funding and execution milestones are actively tracked.`,
      workersView: cleanWorkersView || undefined,
      visualKey,
    };

    onCreateProject(payload);
    setModalOpen(false);
  };

  const renderOutcomeBadge = (outcome: ProjectOutcomeStatus) => {
    if (outcome === 'Passed') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Passed / Completed</span>
        </span>
      );
    }
    if (outcome === 'Dropped') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 whitespace-nowrap dark:text-rose-400">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Dropped / On Hold</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 whitespace-nowrap dark:text-sky-400">
        <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Active / In Progress</span>
      </span>
    );
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-6 overflow-x-clip">
      {/* Summary Balance KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Enterprise Projects Portfolio
            </span>
            <FolderKanban className="h-4 w-4 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl 2xl:text-2xl dark:text-slate-100">
            {displayProjects.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {passedCount} Passed · {activeCount} Active · {droppedCount} Dropped
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Amount Received
            </span>
            <Wallet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-bold tracking-tight text-emerald-700 tabular-nums sm:text-xl 2xl:text-2xl dark:text-emerald-400">
            {formatCurrency(financialRollup.totalReceivedPkr, 'PKR')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Approved funding pool across portfolio
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Amount Invested
            </span>
            <Coins className="h-4 w-4 shrink-0 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl 2xl:text-2xl dark:text-slate-100">
            {formatCurrency(financialRollup.totalInvestedPkr, 'PKR')}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {financialRollup.utilPct}% of total funding deployed
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Net Unallocated Balance
            </span>
            <Briefcase className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl 2xl:text-2xl dark:text-slate-100">
            {formatCurrency(financialRollup.netBalancePkr, 'PKR')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Includes ring-fenced reserves from dropped initiatives
          </p>
        </div>
      </section>

      {/* Role Notice for Staff */}
      {!canManage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Viewing portfolio in read-only mode as <strong>{activeRole}</strong>.{' '}
            <strong>Admin</strong> or <strong>Editor</strong> permissions are required to add
            projects or update project statuses.
          </span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative w-full min-w-0 flex-1 sm:min-w-[240px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Project Code (PRJ-201), Name, Lead Manager, or Summary..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
            />
          </div>

          <div
            className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950"
            role="tablist"
            aria-label="Filter projects by status"
          >
            {(
              [
                { id: 'All', label: `All (${displayProjects.length})` },
                { id: 'Passed', label: `Passed (${passedCount})` },
                { id: 'Active', label: `Active (${activeCount})` },
                { id: 'Dropped', label: `Dropped (${droppedCount})` },
              ] as const
            ).map((st) => {
              const active = statusFilter === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(st.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-950"
            role="group"
            aria-label="Projects layout switcher"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'cards'}
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'cards'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'table'}
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportProjectsToExcel(
                filteredProjects,
                `NexOps_Projects_Clients_${filteredProjects.length}.xlsx`,
              )
            }
            aria-label="Export Projects and Clients to Excel"
            title="Export filtered Projects / Clients to Excel (.xlsx) with live SUM formulas"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() =>
              exportProjectsToCsv(
                filteredProjects,
                `NexOps_Projects_Clients_${filteredProjects.length}.csv`,
              )
            }
            aria-label="Export Projects and Clients to CSV"
            title="Export filtered Projects / Clients to CSV with PKR totals"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setPrintModalOpen(true)}
            aria-label="Print Projects and Clients"
            title="Choose how many pages or records to print (with optional full Employees print history)"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Pending Maker-Checker Project Proposals */}
      {pendingCreatedProjects.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/70 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center gap-2">
            <PendingApprovalBadge label={`${pendingCreatedProjects.length} Pending Super Admin Approval`} />
            <span className="text-xs font-semibold text-amber-950 dark:text-amber-200">
              New Project Submissions Awaiting Maker-Checker Review
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {pendingCreatedProjects.map((chg) => (
              <div
                key={chg.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-amber-200/90 bg-white px-3.5 py-2.5 dark:border-amber-900/60 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                      {chg.itemLabel}
                    </span>
                    <PendingApprovalBadge compact />
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{chg.summary}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    By {chg.editorName} ({chg.editorDepartment}) · {formatDateTime(chg.submittedAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Directory Display: Cards Grid OR Table View */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            No projects match your search
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Adjust your status filter or register a new corporate project.
          </p>
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((proj) => {
            const linkedCount = getLinkedRequestsCount(proj);
            const cur = proj.currency || 'PKR';
            const received = proj.amountReceived ?? proj.estimatedBudget ?? 0;
            const invested = proj.amountInvested ?? proj.actualSpend ?? 0;
            const utilPct = getBudgetUtilizationPct(received, invested);
            const tone = getBudgetHealthTone(utilPct);
            const balance = received - invested;
            const outcome = getProjectOutcome(proj);

            return (
              <article
                key={proj.id}
                className="nexops-cv-card group flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div>
                  <ProjectVisualAsset
                    visualKey={proj.visualKey}
                    projectCode={proj.code}
                    projectName={proj.name}
                    department={proj.department}
                    onClick={() => setHistoryProject(proj)}
                    className="aspect-[16/9] w-full"
                  />

                  <div className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <ProjectVisualAsset
                          variant="thumbnail"
                          visualKey={proj.visualKey}
                          projectCode={proj.code}
                          projectName={proj.name}
                          department={proj.department}
                          onClick={() => setHistoryProject(proj)}
                          className="mt-0.5 h-10 w-14 rounded-lg"
                        />
                        <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {renderOutcomeBadge(outcome)}
                          <span aria-hidden="true">·</span>
                          <span>{proj.type}</span>
                          {pendingProjectEditIds.has(proj.id) && <PendingApprovalBadge compact />}
                        </div>
                        <h3 className="mt-1.5 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                          {proj.name}
                        </h3>
                      </div>
                      </div>

                      {canManage && (
                        <select
                          aria-label={`Status for ${proj.code}`}
                          value={proj.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value as ProjectStatus;
                            onUpdateProject(proj.id, {
                              status: nextStatus,
                              outcomeStatus:
                                nextStatus === 'Completed'
                                  ? 'Passed'
                                  : nextStatus === 'On Hold'
                                    ? 'Dropped'
                                    : 'Active',
                            });
                          }}
                          className="h-7 shrink-0 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-800 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          {PROJECT_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Project Summary */}
                    {proj.summary && (
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {proj.summary}
                      </p>
                    )}

                    {/* Workers View Summary */}
                    <div className="mt-2.5 rounded-lg border border-indigo-200/70 bg-indigo-50/50 px-3 py-2 dark:border-indigo-900/50 dark:bg-indigo-950/25">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F172A] dark:text-indigo-200">
                        <MessageSquareQuote className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                        <span>Workers View</span>
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                        {proj.workersView || buildDefaultWorkersView(proj)}
                      </p>
                    </div>

                    <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          Lead Manager
                        </span>
                        <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {proj.leadManager}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          Department · Hours
                        </span>
                        <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {proj.department} ·{' '}
                          <span className="font-mono tabular-nums">
                            {proj.budgetHours.toLocaleString()}h
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Received vs Invested Balance Strip */}
                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Amount Received
                          </span>
                          <p className="mt-0.5 font-mono font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                            {formatCurrency(received, cur)}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Amount Invested
                          </span>
                          <p className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatCurrency(invested, cur)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2.5">
                        <BudgetHealthBar utilizationPct={utilPct} />
                      </div>

                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">
                          {utilPct}% invested
                        </span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            tone === 'rose'
                              ? 'text-rose-700 dark:text-rose-400'
                              : tone === 'amber'
                                ? 'text-amber-800 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {balance >= 0
                            ? `${formatCurrency(balance, cur)} remaining`
                            : `${formatCurrency(Math.abs(balance), cur)} over`}
                        </span>
                      </div>
                    </div>

                    <ProjectContributorsSection
                      project={proj}
                      onOpenFullHistory={setHistoryProject}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800">
                  <div>
                    {linkedCount > 0 && onFilterQueueByProject ? (
                      <button
                        type="button"
                        onClick={() => onFilterQueueByProject(proj.code)}
                        className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-700 tabular-nums hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
                      >
                        {linkedCount} linked request{linkedCount > 1 ? 's' : ''}
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                        0 linked requests
                      </span>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      {confirmDeleteId === proj.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProject(proj.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(proj.id)}
                          aria-label={`Delete ${proj.code}`}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="py-3 pr-3 pl-5">Code</th>
                  <th className="px-3 py-3">Project &amp; Summary</th>
                  <th className="px-3 py-3">Lead &amp; Dept</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Amount Received</th>
                  <th className="px-3 py-3 text-right">Amount Invested</th>
                  <th className="px-3 py-3 w-36">Deployment</th>
                  <th className="px-3 py-3">Work History</th>
                  {canManage && <th className="py-3 pr-5 pl-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredProjects.map((proj) => {
                  const cur = proj.currency || 'PKR';
                  const received = proj.amountReceived ?? proj.estimatedBudget ?? 0;
                  const invested = proj.amountInvested ?? proj.actualSpend ?? 0;
                  const utilPct = getBudgetUtilizationPct(received, invested);
                  const outcome = getProjectOutcome(proj);
                  return (
                    <tr key={proj.id} className="nexops-cv-row transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                      <td className="py-3.5 pr-3 pl-5 font-mono text-xs font-bold text-[#0F172A] tabular-nums whitespace-nowrap dark:text-indigo-400">
                        {proj.code}
                      </td>
                      <td className="max-w-md px-3 py-3.5">
                        <div className="flex items-start gap-3">
                          <ProjectVisualAsset
                            variant="thumbnail"
                            visualKey={proj.visualKey}
                            projectCode={proj.code}
                            projectName={proj.name}
                            department={proj.department}
                            onClick={() => setHistoryProject(proj)}
                            className="h-11 w-16 rounded-lg"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">{proj.name}</p>
                              {pendingProjectEditIds.has(proj.id) && <PendingApprovalBadge compact />}
                            </div>
                            {proj.summary && (
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                                {proj.summary}
                              </p>
                            )}
                            <p className="mt-1 line-clamp-2 text-[11px] text-slate-700 dark:text-slate-200">
                              <span className="font-bold text-[#0F172A] dark:text-indigo-300">
                                Workers View:{' '}
                              </span>
                              {proj.workersView || buildDefaultWorkersView(proj)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200">{proj.leadManager}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{proj.department}</p>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {renderOutcomeBadge(outcome)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap dark:text-emerald-400">
                        {formatCurrency(received, cur)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap dark:text-slate-100">
                        {formatCurrency(invested, cur)}
                      </td>
                      <td className="px-3 py-3.5">
                        <BudgetHealthBar utilizationPct={utilPct} />
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setHistoryProject(proj)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <span className="flex -space-x-1.5">
                            {(proj.workHistory ?? []).slice(0, 3).map((entry) => (
                              <ContributorAvatar
                                key={entry.id}
                                name={entry.contributorName}
                                portraitKey={entry.portraitKey}
                                sizeClass="h-5 w-5"
                                className="ring-1 ring-white dark:ring-slate-800"
                              />
                            ))}
                          </span>
                          <History className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>History ({proj.workHistory?.length ?? 0})</span>
                        </button>
                      </td>
                      {canManage && (
                        <td className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {confirmDeleteId === proj.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteProject(proj.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(proj.id)}
                                aria-label={`Delete ${proj.code}`}
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Register Project Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-2.5 sm:p-4 dark:bg-slate-950/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h2
                  id="project-modal-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Register Project
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Track received funding, invested capital, visual identity, and progress summary
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="prj-code" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Project Code <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <input
                    id="prj-code"
                    type="text"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="PRJ-221"
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="prj-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Project Name <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <input
                    id="prj-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="e.g. Regional Fiber Grid Expansion"
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prj-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Engagement Type
                  </label>
                  <select
                    id="prj-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as ProjectType)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prj-dept" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Primary Department
                  </label>
                  <select
                    id="prj-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value as Department)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {availableDepartments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prj-lead" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Lead Manager <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <input
                    id="prj-lead"
                    type="text"
                    list="nexops-lead-managers"
                    value={leadManager}
                    onChange={(e) => {
                      setLeadManager(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Select or enter lead manager name"
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  <datalist id="nexops-lead-managers">
                    {availableManagers.map((m, idx) => (
                      <option key={`prj-mgr-${idx}-${m}`} value={m} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="prj-status" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Status
                  </label>
                  <select
                    id="prj-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {PROJECT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st === 'Completed' ? 'Passed / Completed' : st === 'On Hold' ? 'Dropped / On Hold' : 'Active'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="prj-currency" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Currency
                  </label>
                  <select
                    id="prj-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm font-semibold text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {SUPPORTED_CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prj-budget" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Amount Received ({currency})
                  </label>
                  <input
                    id="prj-budget"
                    type="number"
                    min={0}
                    step="any"
                    value={estimatedBudget}
                    onChange={(e) => {
                      setEstimatedBudget(e.target.value);
                      setFormError(null);
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label htmlFor="prj-spend" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Amount Invested ({currency})
                  </label>
                  <input
                    id="prj-spend"
                    type="number"
                    min={0}
                    step="any"
                    value={actualSpend}
                    onChange={(e) => {
                      setActualSpend(e.target.value);
                      setFormError(null);
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prj-hours" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Allocated Target Hours
                  </label>
                  <input
                    id="prj-hours"
                    type="number"
                    min={0}
                    step={10}
                    value={budgetHours}
                    onChange={(e) => {
                      setBudgetHours(e.target.value);
                      setFormError(null);
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label htmlFor="prj-visual" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Project Visual Thumbnail
                  </label>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <ProjectVisualAsset
                      variant="thumbnail"
                      visualKey={visualKey}
                      projectCode={code || 'PRJ'}
                      projectName={name || 'Project Preview'}
                      department={department}
                      className="h-10 w-16 rounded-lg"
                    />
                    <select
                      id="prj-visual"
                      value={visualKey}
                      onChange={(e) => setVisualKey(e.target.value)}
                      className="h-10 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {VISUAL_KEYS.map((vk) => (
                        <option key={vk.value} value={vk.value}>
                          {vk.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="prj-summary" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Progress Summary / Milestones
                </label>
                <textarea
                  id="prj-summary"
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe completed milestones, work happened so far, or hold reason..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-xs text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label htmlFor="prj-workers-view" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Workers View / Ground Feedback
                </label>
                <textarea
                  id="prj-workers-view"
                  rows={2}
                  value={workersViewInput}
                  onChange={(e) => setWorkersViewInput(e.target.value)}
                  placeholder="Summarize what field & engineering workers say about this project..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-xs text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  {activeRole === 'Editor' ? 'Submit for Approval' : 'Save Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ProjectWorkHistoryModal
        project={historyProject}
        onClose={() => setHistoryProject(null)}
      />

      <ProjectsPrintHistoryModal
        open={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        projects={filteredProjects}
        requests={requests}
        totalUnfilteredCount={displayProjects.length}
        activeFiltersSummary={activeFiltersSummary}
        printedBy={currentUserName}
      />
    </div>
  );
}
