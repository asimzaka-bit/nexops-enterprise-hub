import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  History,
  MessageSquareQuote,
  RotateCcw,
  Search,
  User,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CompanyProject } from '../types/nexops';
import {
  convertCurrency,
  formatCurrency,
  formatShortDate,
  getBudgetUtilizationPct,
} from '../utils/storage';
import { buildDefaultWorkersView } from '../data/enterpriseDataset';
import { BudgetHealthBar } from './StatusIndicator';
import { ProjectVisualAsset } from './ProjectVisualAsset';

interface ExecutiveProjectsCardProps {
  projects: CompanyProject[];
  portfolioBudgetPkr: number;
  portfolioSpendPkr: number;
  portfolioUtilPct: number;
  overBudgetProjectsCount: number;
  onNavigateToProjects?: () => void;
  onOpenProjectHistory: (project: CompanyProject) => void;
}

type ProjectFilterKey = 'all' | 'active' | 'passed' | 'dropped' | 'over_budget';

function resolveProjectStatusMeta(project: CompanyProject, isOverBudget: boolean): {
  label: string;
  dotClass: string;
  textClass: string;
} {
  const outcome = project.outcomeStatus;
  if (outcome === 'Passed' || project.status === 'Completed') {
    return {
      label: outcome === 'Passed' ? 'Passed' : 'Completed',
      dotClass: 'bg-emerald-500',
      textClass: 'text-emerald-700 dark:text-emerald-400',
    };
  }
  if (outcome === 'Dropped') {
    return {
      label: 'Dropped',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-700 dark:text-rose-400',
    };
  }
  if (isOverBudget) {
    return {
      label: 'Over Budget',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-700 dark:text-rose-400',
    };
  }
  if (project.status === 'On Hold') {
    return {
      label: 'On Hold',
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    label: project.status || 'Active',
    dotClass: 'bg-indigo-500',
    textClass: 'text-indigo-700 dark:text-indigo-400',
  };
}

export function ExecutiveProjectsCard({
  projects,
  portfolioBudgetPkr,
  portfolioSpendPkr,
  portfolioUtilPct,
  overBudgetProjectsCount,
  onNavigateToProjects,
  onOpenProjectHistory,
}: ExecutiveProjectsCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectFilterKey>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((proj) => {
      const received = proj.amountReceived ?? proj.estimatedBudget ?? 0;
      const invested = proj.amountInvested ?? proj.actualSpend ?? 0;
      const util = getBudgetUtilizationPct(received, invested);

      if (statusFilter === 'over_budget' && util <= 100) return false;
      if (statusFilter === 'passed') {
        const isPassed = proj.outcomeStatus === 'Passed' || proj.status === 'Completed';
        if (!isPassed) return false;
      }
      if (statusFilter === 'dropped') {
        const isDropped = proj.outcomeStatus === 'Dropped' || proj.status === 'On Hold';
        if (!isDropped) return false;
      }
      if (statusFilter === 'active') {
        const isPassed = proj.outcomeStatus === 'Passed' || proj.status === 'Completed';
        const isDropped = proj.outcomeStatus === 'Dropped' || proj.status === 'On Hold';
        if (isPassed || isDropped) return false;
      }

      if (!q) return true;
      const haystack =
        `${proj.code} ${proj.name} ${proj.department} ${proj.leadManager} ${proj.status} ${proj.outcomeStatus ?? ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [projects, searchQuery, statusFilter]);

  const selectedIndex = useMemo(() => {
    if (!selectedProjectId) return -1;
    return filteredProjects.findIndex((p) => p.id === selectedProjectId);
  }, [filteredProjects, selectedProjectId]);

  const selectedProject = selectedIndex >= 0 ? filteredProjects[selectedIndex] : null;

  useEffect(() => {
    if (selectedProjectId && selectedIndex < 0) {
      setSelectedProjectId(null);
    }
  }, [selectedProjectId, selectedIndex]);

  const hasActiveFilter = searchQuery.trim().length > 0 || statusFilter !== 'all';
  const portfolioVariancePkr = portfolioBudgetPkr - portfolioSpendPkr;

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSelectedProjectId(null);
  };

  const handlePrevProject = () => {
    if (filteredProjects.length <= 1 || selectedIndex < 0) return;
    const prevIdx = (selectedIndex - 1 + filteredProjects.length) % filteredProjects.length;
    setSelectedProjectId(filteredProjects[prevIdx].id);
  };

  const handleNextProject = () => {
    if (filteredProjects.length <= 1 || selectedIndex < 0) return;
    const nextIdx = (selectedIndex + 1) % filteredProjects.length;
    setSelectedProjectId(filteredProjects[nextIdx].id);
  };

  return (
    <section
      aria-label="Executive Projects and Budget Variance Tracker"
      className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Card Header (matches Pinned Announcements layout & controls) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5 ${
          expanded ? 'border-b border-slate-100 dark:border-slate-800' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
            <Wallet className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Projects &amp; Cost Centers
              </h2>
              {filteredProjects.length > 0 && (
                <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                  ({filteredProjects.length}
                  {hasActiveFilter ? `/${projects.length}` : ''})
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Click any project to inspect PKR budget, variance, lead &amp; timeline
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onNavigateToProjects && (
            <button
              type="button"
              onClick={onNavigateToProjects}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <span>Manage</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            id="executive-projects-toggle"
            aria-expanded={expanded}
            aria-controls="executive-projects-body"
            aria-label={
              expanded ? 'Collapse Projects & Cost Centers' : 'Expand Projects & Cost Centers'
            }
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

      {/* Collapsible Master-Detail Body (fixed height so card footprint never bloats) */}
      {expanded && (
        <div
          id="executive-projects-body"
          aria-labelledby="executive-projects-toggle"
          className="space-y-3 p-4 sm:p-5"
        >
          {/* Search & Status Filter Bar */}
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
                placeholder="Search code, project, lead..."
                aria-label="Search executive projects"
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ProjectFilterKey)}
              aria-label="Filter projects by status"
              className="h-8 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-900"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="passed">Passed / Completed</option>
              <option value="dropped">Dropped / On Hold</option>
              <option value="over_budget">Over Budget</option>
            </select>
          </div>

          {/* Fixed-Height Content Slot: List View OR Full Detail View */}
          <div className="flex h-[272px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50">
            {filteredProjects.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <Wallet className="h-7 w-7 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {hasActiveFilter
                    ? 'No projects match your current filter'
                    : 'No executive projects available'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {hasActiveFilter
                    ? 'Try adjusting your search query or resetting the status filter.'
                    : 'Open the Projects workspace to create or import cost centers.'}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset Filter</span>
                    </button>
                  )}
                  {onNavigateToProjects && (
                    <button
                      type="button"
                      onClick={onNavigateToProjects}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open Projects</span>
                    </button>
                  )}
                </div>
              </div>
            ) : selectedProject ? (
              (() => {
                const proj = selectedProject;
                const cur = proj.currency || 'PKR';
                const budgetPkr = convertCurrency(proj.estimatedBudget ?? 0, cur, 'PKR');
                const receivedRaw = proj.amountReceived ?? proj.estimatedBudget ?? 0;
                const investedRaw = proj.amountInvested ?? proj.actualSpend ?? 0;
                const receivedPkr = convertCurrency(receivedRaw, cur, 'PKR');
                const investedPkr = convertCurrency(investedRaw, cur, 'PKR');
                const variancePkr = receivedPkr - investedPkr;
                const util = getBudgetUtilizationPct(receivedRaw, investedRaw);
                const statusMeta = resolveProjectStatusMeta(proj, util > 100);
                const latestTimeline =
                  proj.workHistory && proj.workHistory.length > 0
                    ? proj.workHistory[0].dateLabel
                    : formatShortDate(proj.updatedAt);

                return (
                  <div className="flex h-full flex-col bg-white dark:bg-slate-900/90">
                    {/* Detail Bar */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/70">
                      <button
                        type="button"
                        onClick={() => setSelectedProjectId(null)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                        <span>Back to List</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenProjectHistory(proj)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400 dark:hover:bg-slate-700"
                        >
                          <History className="h-3 w-3" aria-hidden="true" />
                          <span>History</span>
                        </button>
                        <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                          {selectedIndex + 1}/{filteredProjects.length}
                        </span>
                        <button
                          type="button"
                          onClick={handlePrevProject}
                          disabled={filteredProjects.length <= 1}
                          aria-label="Previous project"
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextProject}
                          disabled={filteredProjects.length <= 1}
                          aria-label="Next project"
                          className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Scrollable Detail Content */}
                    <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
                      <div className="flex items-start gap-2.5">
                        <ProjectVisualAsset
                          variant="thumbnail"
                          visualKey={proj.visualKey}
                          projectCode={proj.code}
                          projectName={proj.name}
                          department={proj.department}
                          onClick={() => onOpenProjectHistory(proj)}
                          className="h-10 w-14 shrink-0 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                              {proj.code}
                            </span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span className={`inline-flex items-center gap-1 font-bold ${statusMeta.textClass}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} aria-hidden="true" />
                              {statusMeta.label}
                            </span>
                            {cur !== 'PKR' && (
                              <span className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] font-semibold leading-none text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {cur}
                              </span>
                            )}
                          </div>
                          <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                            {proj.name}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {proj.department} · {proj.type}
                          </p>
                        </div>
                      </div>

                      {/* Financial Grid (PKR) */}
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/60">
                        <div>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Budget (PKR)</p>
                          <p className="mt-0.5 font-mono text-[11px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatCurrency(budgetPkr, 'PKR')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Received (PKR)</p>
                          <p className="mt-0.5 font-mono text-[11px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatCurrency(receivedPkr, 'PKR')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Invested (PKR)</p>
                          <p className="mt-0.5 font-mono text-[11px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatCurrency(investedPkr, 'PKR')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Net / Variance</p>
                          <p
                            className={`mt-0.5 font-mono text-[11px] font-bold tabular-nums ${
                              variancePkr >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {variancePkr >= 0 ? '+' : ''}
                            {formatCurrency(variancePkr, 'PKR')}
                          </p>
                        </div>
                      </div>

                      <BudgetHealthBar utilizationPct={util} />

                      {/* Lead & Timeline */}
                      <div className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
                        <div className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/50">
                          <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="text-slate-500 dark:text-slate-400">Owner:</span>
                          <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                            {proj.leadManager}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-950/50">
                          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span className="text-slate-500 dark:text-slate-400">Timeline:</span>
                          <span className="truncate font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-100">
                            {latestTimeline}
                            {proj.budgetHours > 0 ? ` · ${proj.budgetHours}h` : ''}
                          </span>
                        </div>
                      </div>

                      {/* Notes / Workers View */}
                      <div className="rounded-lg border border-indigo-200/70 bg-indigo-50/40 px-3 py-2 dark:border-indigo-900/50 dark:bg-indigo-950/25">
                        <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#0F172A] dark:text-indigo-200">
                          <MessageSquareQuote className="h-3 w-3 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                          <span>Notes &amp; Workers View</span>
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                          {proj.workersView || buildDefaultWorkersView(proj)}
                        </p>
                        {proj.summary && (
                          <p className="mt-1.5 border-t border-indigo-200/60 pt-1.5 text-[11px] leading-relaxed text-slate-600 dark:border-indigo-900/40 dark:text-slate-300">
                            {proj.summary}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              /* Scrollable Master List */
              <div
                role="list"
                aria-label="Scrollable project list"
                className="flex-1 divide-y divide-slate-200/70 overflow-y-auto dark:divide-slate-800"
              >
                {filteredProjects.map((proj) => {
                  const cur = proj.currency || 'PKR';
                  const receivedRaw = proj.amountReceived ?? proj.estimatedBudget ?? 0;
                  const investedRaw = proj.amountInvested ?? proj.actualSpend ?? 0;
                  const receivedPkr = convertCurrency(receivedRaw, cur, 'PKR');
                  const investedPkr = convertCurrency(investedRaw, cur, 'PKR');
                  const variancePkr = receivedPkr - investedPkr;
                  const util = getBudgetUtilizationPct(receivedRaw, investedRaw);
                  const statusMeta = resolveProjectStatusMeta(proj, util > 100);

                  return (
                    <button
                      key={proj.id}
                      type="button"
                      role="listitem"
                      onClick={() => setSelectedProjectId(proj.id)}
                      className="group flex w-full items-center justify-between gap-3 bg-white px-3.5 py-2.5 text-left transition-colors hover:bg-indigo-50/50 focus-visible:bg-indigo-50 focus-visible:outline-none dark:bg-slate-900/50 dark:hover:bg-slate-800/80"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                              {proj.code}
                            </span>
                            <span className="truncate text-xs font-semibold text-slate-900 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300">
                              {proj.name}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {proj.department} · {proj.leadManager} ·{' '}
                            <span className={statusMeta.textClass}>{statusMeta.label}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5 text-right">
                        <div>
                          <p className="font-mono text-[11px] font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatCurrency(receivedPkr, 'PKR')}
                          </p>
                          <p
                            className={`font-mono text-[10px] font-semibold tabular-nums ${
                              variancePkr >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            Net {variancePkr >= 0 ? '+' : ''}
                            {formatCurrency(variancePkr, 'PKR')}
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

          {/* Compact Footer Summary Strip (aligns height with Employees pagination footer) */}
          <div className="flex min-h-[32px] flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500 dark:text-slate-400">
              <span>
                Budget:{' '}
                <strong className="font-mono font-bold text-slate-800 tabular-nums dark:text-slate-100">
                  {formatCurrency(portfolioBudgetPkr, 'PKR')}
                </strong>
              </span>
              <span>
                Invested:{' '}
                <strong className="font-mono font-bold text-slate-800 tabular-nums dark:text-slate-100">
                  {formatCurrency(portfolioSpendPkr, 'PKR')}
                </strong>
              </span>
              <span>
                Net:{' '}
                <strong
                  className={`font-mono font-bold tabular-nums ${
                    portfolioVariancePkr >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {portfolioVariancePkr >= 0 ? '+' : ''}
                  {formatCurrency(portfolioVariancePkr, 'PKR')}
                </strong>
              </span>
            </div>
            <span
              className={`font-mono font-bold tabular-nums ${
                overBudgetProjectsCount > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {portfolioUtilPct}% Util ·{' '}
              {overBudgetProjectsCount > 0 ? `${overBudgetProjectsCount} Over` : 'Healthy'}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
