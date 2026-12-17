import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  MessageSquareQuote,
  PauseCircle,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildDefaultWorkersView } from '../data/enterpriseDataset';
import {
  CompanyProject,
  ProjectOutcomeStatus,
  ProjectWorkHistoryEntry,
} from '../types/nexops';
import { formatCurrency } from '../utils/storage';
import { ContributorAvatar } from './ContributorAvatar';
import { ProjectVisualAsset } from './ProjectVisualAsset';

function resolveOutcome(project: CompanyProject): ProjectOutcomeStatus {
  if (project.outcomeStatus) return project.outcomeStatus;
  if (project.status === 'Completed') return 'Passed';
  if (project.status === 'On Hold') return 'Dropped';
  return 'Active';
}

interface ProjectContributorsSectionProps {
  project: CompanyProject;
  onOpenFullHistory: (project: CompanyProject) => void;
}

export function ProjectContributorsSection({
  project,
  onOpenFullHistory,
}: ProjectContributorsSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const history: ProjectWorkHistoryEntry[] = project.workHistory ?? [];

  if (history.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex -space-x-2">
            {history.slice(0, 4).map((entry) => (
              <ContributorAvatar
                key={entry.id}
                name={entry.contributorName}
                portraitKey={entry.portraitKey}
                sizeClass="h-7 w-7"
                className="ring-2 ring-white dark:ring-slate-900"
              />
            ))}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              {history.length} Contributors
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              Latest: {history[0].contributorName} · {history[0].dateLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <span>{expanded ? 'Hide Log' : 'Work Log'}</span>
            {expanded ? (
              <ChevronUp className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenFullHistory(project)}
            className="inline-flex items-center gap-1 rounded-md bg-[#0F172A] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <History className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Full History</span>
          </button>
        </div>
      </div>

      {expanded && (
        <ul className="mt-3 space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
          {history.map((entry) => (
            <li
              key={entry.id}
              className="flex items-start gap-2.5 rounded-lg border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <ContributorAvatar
                name={entry.contributorName}
                portraitKey={entry.portraitKey}
                sizeClass="h-8 w-8"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {entry.contributorName}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                    {entry.dateLabel}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400">
                  {entry.contributorRole} · {entry.milestoneTag}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {entry.workSummary}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface ProjectWorkHistoryModalProps {
  project: CompanyProject | null;
  onClose: () => void;
}

export function ProjectWorkHistoryModal({
  project,
  onClose,
}: ProjectWorkHistoryModalProps) {
  useEffect(() => {
    if (!project) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [project, onClose]);

  if (!project) return null;

  const outcome = resolveOutcome(project);
  const cur = project.currency || 'PKR';
  const received = project.amountReceived ?? project.estimatedBudget ?? 0;
  const invested = project.amountInvested ?? project.actualSpend ?? 0;
  const balance = received - invested;
  const history = project.workHistory ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-2.5 sm:p-4 dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-history-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <ProjectVisualAsset
              variant="thumbnail"
              visualKey={project.visualKey}
              projectCode={project.code}
              projectName={project.name}
              department={project.department}
              className="h-10 w-16 rounded-lg"
            />
            <div className="min-w-0">
              <h2
                id="project-history-modal-title"
                className="truncate font-display text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {project.code} · Contributor &amp; Work History
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {project.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close project work history"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {/* Project Picture Banner */}
          <ProjectVisualAsset
            visualKey={project.visualKey}
            projectCode={project.code}
            projectName={project.name}
            department={project.department}
            className="aspect-[16/9] max-h-72 w-full rounded-xl"
          />

          {/* Status & Financial Summary Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Status</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs font-bold">
                {outcome === 'Passed' ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-400">Passed / Completed</span>
                  </>
                ) : outcome === 'Dropped' ? (
                  <>
                    <XCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                    <span className="text-rose-700 dark:text-rose-400">Dropped / On Hold</span>
                  </>
                ) : (
                  <>
                    <PauseCircle className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    <span className="text-sky-700 dark:text-sky-400">Active / In Progress</span>
                  </>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Amount Received
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatCurrency(received, cur)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Amount Invested
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {formatCurrency(invested, cur)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Remaining Balance
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {formatCurrency(balance, cur)}
              </p>
            </div>
          </div>

          {/* Executive Project Summary & Workers View */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {project.summary && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/40">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Project Work Summary
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {project.summary}
                </p>
              </div>
            )}

            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/25">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-indigo-200">
                <MessageSquareQuote className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <span>Workers View</span>
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                {project.workersView || buildDefaultWorkersView(project)}
              </p>
            </div>
          </div>

          {/* Contributor & Work History Timeline */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Team Contributors &amp; Milestone Log
                </h3>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                {history.length} Verified Entries
              </span>
            </div>

            <div className="space-y-3">
              {history.map((entry, idx) => (
                <article
                  key={entry.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-start dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <div className="flex items-center gap-3 sm:shrink-0">
                    <ContributorAvatar
                      name={entry.contributorName}
                      portraitKey={entry.portraitKey}
                      sizeClass="h-12 w-12"
                    />
                    <div className="sm:hidden">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {entry.contributorName}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {entry.contributorRole}
                      </p>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="hidden min-w-0 sm:block">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {entry.contributorName}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                            <Briefcase className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{entry.contributorRole}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.contributorDepartment}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                          {String(idx + 1).padStart(2, '0')}. {entry.milestoneTag}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{entry.dateLabel}</span>
                        </span>
                      </div>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {entry.workSummary}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 px-4 py-3 sm:px-6 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Close History
          </button>
        </div>
      </div>
    </div>
  );
}
