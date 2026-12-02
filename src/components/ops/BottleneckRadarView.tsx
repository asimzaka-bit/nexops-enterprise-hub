import {
  Activity,
  ArrowRight,
  CalendarOff,
  ShieldAlert,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { useMemo } from 'react';
import {
  DocumentVaultItem,
  LeaveRequest,
  MeetingMinute,
  NavSection,
  OperationalRequest,
  PendingEditorChange,
  SlaPolicyConfig,
  SopDocument,
  TeamMember,
} from '../../types/nexops';
import { buildBottleneckRadarSummary } from '../../utils/storage';

interface BottleneckRadarViewProps {
  requests: OperationalRequest[];
  pendingEditorChanges: PendingEditorChange[];
  leaves: LeaveRequest[];
  teamMembers: TeamMember[];
  meetings: MeetingMinute[];
  sops: SopDocument[];
  vaultDocuments: DocumentVaultItem[];
  departments: string[];
  slaPolicy: SlaPolicyConfig;
  onNavigateToSection: (section: NavSection) => void;
}

export function BottleneckRadarView({
  requests,
  pendingEditorChanges,
  leaves,
  teamMembers,
  meetings,
  sops,
  vaultDocuments,
  departments,
  slaPolicy,
  onNavigateToSection,
}: BottleneckRadarViewProps) {
  const radar = useMemo(
    () =>
      buildBottleneckRadarSummary({
        requests,
        pendingEditorChanges,
        leaves,
        teamMembers,
        meetings,
        sops,
        vaultDocuments,
        departments,
        slaPolicy,
      }),
    [
      requests,
      pendingEditorChanges,
      leaves,
      teamMembers,
      meetings,
      sops,
      vaultDocuments,
      departments,
      slaPolicy,
    ],
  );

  const maxScore = useMemo(
    () => Math.max(1, ...radar.departmentHotspots.map((d) => d.hotspotScore)),
    [radar.departmentHotspots],
  );

  return (
    <div className="min-w-0 max-w-full space-y-5">
      {/* Governance Radar Header */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white dark:bg-indigo-600">
              <Activity className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
                  Bottleneck Radar
                </h1>
                <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300">
                  Super Admin Governance
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Real-time operational queue congestion, overdue SLA items, pending Maker-Checker
                reviews, and OOO coverage gaps (strictly excludes private chats &amp; mails).
              </p>
            </div>
          </div>

          {radar.hotspotDepartment ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Hotspot: <strong>{radar.hotspotDepartment.department}</strong> (
                {radar.hotspotDepartment.overdueRequests} overdue ·{' '}
                {radar.hotspotDepartment.openRequests} open)
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>All Departments Balanced</span>
            </span>
          )}
        </div>

        {/* 4 Core Radar KPIs */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Total Pending Approvals
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {radar.totalPendingApprovals}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Requests, Leaves, SOP/Vault &amp; Maker-Checker
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Overdue SLA &amp; Action Items
            </p>
            <p
              className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                radar.totalOverdueItems > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {radar.totalOverdueItems}
            </p>
            <button
              type="button"
              onClick={() => onNavigateToSection('sla_tracker')}
              className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <Timer className="h-3 w-3" />
              <span>Open SLA &amp; Deadline Tracker</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              OOO Coverage Gaps
            </p>
            <p
              className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                radar.oooCoverageGaps > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {radar.oooCoverageGaps}
            </p>
            <button
              type="button"
              onClick={() => onNavigateToSection('ooo_coverage')}
              className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <CalendarOff className="h-3 w-3" />
              <span>Inspect OOO Coverage</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Highest Load Department
            </p>
            <p className="mt-1 truncate font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {radar.hotspotDepartment?.department ?? 'Balanced'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {radar.hotspotDepartment
                ? `${radar.hotspotDepartment.openRequests} open · ${radar.hotspotDepartment.pendingLeaves} pending leaves`
                : 'No department backlog alerts'}
            </p>
          </div>
        </div>

        {/* Actionable Hotspot Signals */}
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {radar.hotspots.map((spot) => (
            <div
              key={spot.id}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 ${
                spot.severity === 'critical'
                  ? 'border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/20'
                  : spot.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/20'
                    : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {spot.title}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      spot.severity === 'critical'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : spot.severity === 'warning'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}
                  >
                    {spot.count}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-400">
                  {spot.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateToSection(spot.targetSection)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>{spot.actionLabel}</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Department Congestion Breakdown Table */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-800">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Department Bottleneck &amp; Congestion Index
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Weighted operational pressure score (overdue requests ×4, open requests ×2, pending
            leaves ×2, MoM actions ×1, OOO coverage gaps ×3)
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="py-3 pr-3 pl-6">Department</th>
                <th className="px-3 py-3 text-right">Open Queue</th>
                <th className="px-3 py-3 text-right">Overdue SLA</th>
                <th className="px-3 py-3 text-right">Pending Leaves</th>
                <th className="px-3 py-3 text-right">Open MoM Actions</th>
                <th className="px-3 py-3 text-right">OOO Gaps</th>
                <th className="py-3 pr-6 pl-3">Congestion Index</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {radar.departmentHotspots.map((row) => {
                const barPct =
                  row.hotspotScore > 0 ? Math.max(8, Math.round((row.hotspotScore / maxScore) * 100)) : 0;
                const barTone =
                  row.overdueRequests > 0 || row.hotspotScore >= 12
                    ? 'bg-rose-600'
                    : row.hotspotScore >= 5
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
                return (
                  <tr
                    key={row.department}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3.5 pr-3 pl-6 text-xs font-bold text-slate-900 whitespace-nowrap dark:text-slate-100">
                      {row.department}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                      {row.openRequests}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs font-bold tabular-nums">
                      {row.overdueRequests > 0 ? (
                        <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                          {row.overdueRequests}
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">0</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                      {row.pendingLeaves}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                      {row.openActionItems}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                      {row.oooWithoutBackupCount > 0 ? (
                        <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
                          {row.oooWithoutBackupCount}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">0</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-6 pl-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${barTone}`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-800 tabular-nums dark:text-slate-200">
                          {row.hotspotScore}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
