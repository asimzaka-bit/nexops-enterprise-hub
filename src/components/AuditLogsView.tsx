import {
  Activity,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AuditActionType, AuditEvent } from '../types/nexops';
import {
  exportAuditLogsCsv,
  formatDateTime,
  isPrivateCommsAuditEvent,
  maskEmailForLog,
  maskSensitiveIdentifiers,
} from '../utils/storage';

interface AuditLogsViewProps {
  logs: AuditEvent[];
  onInspectRequest: (requestId: string) => void;
  onExportSuccess: (count: number) => void;
}

type AuditTimeRange = 'all' | '24h' | '7d' | '30d';

const ACTION_TYPES: (AuditActionType | 'All')[] = [
  'All',
  'Created',
  'Status Changed',
  'Checklist Updated',
  'Comment Added',
  'Team Updated',
  'Task Deleted',
  'Leave Submitted',
  'Leave Approved',
  'Leave Rejected',
  'Attendance Logged',
  'Role Changed',
  'Notice Posted',
  'Notice Updated',
  'Notice Deleted',
  'Vault Updated',
  'Subtask Updated',
  'Meet Session Logged',
  'Security Alert',
];

function getActionBadgeStyle(actionType: AuditActionType): string {
  switch (actionType) {
    case 'Security Alert':
      return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300';
    case 'Role Changed':
      return 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300';
    case 'Task Deleted':
    case 'Notice Deleted':
    case 'Leave Rejected':
      return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300';
    case 'Created':
    case 'Leave Approved':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300';
    default:
      return 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

export function AuditLogsView({
  logs,
  onInspectRequest,
  onExportSuccess,
}: AuditLogsViewProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<AuditActionType | 'All'>('All');
  const [timeRange, setTimeRange] = useState<AuditTimeRange>('all');

  const normalized = search.trim().toLowerCase();
  const visibleLogs = useMemo(
    () => logs.filter((log) => !isPrivateCommsAuditEvent(log)),
    [logs],
  );

  const summaryCounts = useMemo(() => {
    let securityAlerts = 0;
    let rbacChanges = 0;
    let workflowCompliance = 0;
    for (const log of visibleLogs) {
      if (log.actionType === 'Security Alert') securityAlerts += 1;
      else if (log.actionType === 'Role Changed' || log.actionType === 'Team Updated') {
        rbacChanges += 1;
      } else {
        workflowCompliance += 1;
      }
    }
    return {
      total: visibleLogs.length,
      securityAlerts,
      rbacChanges,
      workflowCompliance,
    };
  }, [visibleLogs]);

  const filteredLogs = useMemo(() => {
    const cutoffMs =
      timeRange === '24h'
        ? Date.now() - 24 * 60 * 60 * 1000
        : timeRange === '7d'
          ? Date.now() - 7 * 24 * 60 * 60 * 1000
          : timeRange === '30d'
            ? Date.now() - 30 * 24 * 60 * 60 * 1000
            : null;

    return visibleLogs.filter((log) => {
      const matchesAction = actionFilter === 'All' || log.actionType === actionFilter;
      if (!matchesAction) return false;

      if (cutoffMs !== null) {
        const ts = new Date(log.timestamp).getTime();
        if (!Number.isFinite(ts) || ts < cutoffMs) return false;
      }

      if (!normalized) return true;
      return (
        log.requestId.toLowerCase().includes(normalized) ||
        log.actorName.toLowerCase().includes(normalized) ||
        (log.actorEmail && log.actorEmail.toLowerCase().includes(normalized)) ||
        log.actorRole.toLowerCase().includes(normalized) ||
        log.actionType.toLowerCase().includes(normalized) ||
        log.details.toLowerCase().includes(normalized)
      );
    });
  }, [visibleLogs, actionFilter, timeRange, normalized]);

  const hasActiveFilters = search.trim().length > 0 || actionFilter !== 'All' || timeRange !== 'all';

  const handleResetFilters = () => {
    setSearch('');
    setActionFilter('All');
    setTimeRange('all');
  };

  const handleExport = () => {
    exportAuditLogsCsv(filteredLogs);
    onExportSuccess(filteredLogs.length);
  };

  return (
    <div className="space-y-5">
      {/* Audit Summary Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Logged Events</span>
            <Activity className="h-4 w-4 text-slate-400 dark:text-slate-500" />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {summaryCounts.total}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setActionFilter((prev) => (prev === 'Security Alert' ? 'All' : 'Security Alert'))
          }
          className={`rounded-xl border p-3.5 text-left transition-colors ${
            actionFilter === 'Security Alert'
              ? 'border-rose-400 bg-rose-50/60 dark:border-rose-700 dark:bg-rose-950/35'
              : 'border-slate-200 bg-white hover:border-rose-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-rose-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-rose-700 dark:text-rose-400">
            <span>Security Alerts</span>
            <ShieldAlert className="h-4 w-4" />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {summaryCounts.securityAlerts}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setActionFilter((prev) => (prev === 'Role Changed' ? 'All' : 'Role Changed'))
          }
          className={`rounded-xl border p-3.5 text-left transition-colors ${
            actionFilter === 'Role Changed'
              ? 'border-indigo-400 bg-indigo-50/60 dark:border-indigo-700 dark:bg-indigo-950/35'
              : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-800'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-indigo-700 dark:text-indigo-400">
            <span>RBAC &amp; Admin Events</span>
            <UserCog className="h-4 w-4" />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {summaryCounts.rbacChanges}
          </p>
        </button>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <span>Workflow &amp; Compliance</span>
            <ShieldCheck className="h-4 w-4" />
          </div>
          <p className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {summaryCounts.workflowCompliance}
          </p>
        </div>
      </div>

      {/* Header Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search security audit trail by Actor, Email, Target ID, Action, or Details..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="audit-time-filter" className="sr-only">
            Filter by Time Window
          </label>
          <select
            id="audit-time-filter"
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value as AuditTimeRange)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="all">All Time</option>
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <label htmlFor="audit-action-filter" className="sr-only">
            Filter by Action Type
          </label>
          <select
            id="audit-action-filter"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as AuditActionType | 'All')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            {ACTION_TYPES.map((type) => (
              <option key={type} value={type}>
                {type === 'All' ? 'All Event Types' : type}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={filteredLogs.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap dark:bg-indigo-600 dark:hover:bg-indigo-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV Report</span>
          </button>
        </div>
      </div>

      {/* Ledger Summary Bar */}
      <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <FileSpreadsheet className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
          <span>Admin-Only Security Audit Trail</span>
        </span>
        <span className="font-mono tabular-nums">
          Showing {filteredLogs.length} of {visibleLogs.length} immutable records
        </span>
      </div>

      {/* Audit Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filteredLogs.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              No audit records match your search criteria
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Adjust your search filter, time window, or action type to inspect historical compliance events.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <th className="py-3 pr-3 pl-5">Timestamp</th>
                  <th className="px-3 py-3">Actor &amp; Email</th>
                  <th className="px-3 py-3">Action Type</th>
                  <th className="px-3 py-3">Target ID</th>
                  <th className="py-3 pr-5 pl-3">Event Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((log) => {
                  const isRequestTarget = log.requestId.startsWith('REQ-');
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                      <td className="py-3.5 pr-3 pl-5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {log.actorName}
                        </p>
                        {log.actorEmail && (
                          <p className="font-mono text-[11px] text-indigo-700 dark:text-indigo-400">
                            {maskEmailForLog(log.actorEmail)}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {log.actorSignOffTitle
                            ? `${log.actorSignOffTitle} · ${log.actorRole}`
                            : log.actorRole}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${getActionBadgeStyle(log.actionType)}`}
                        >
                          {log.actionType}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap">
                        {isRequestTarget ? (
                          <button
                            type="button"
                            onClick={() => onInspectRequest(log.requestId)}
                            className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:text-indigo-900 hover:underline dark:text-indigo-400 dark:hover:text-indigo-300"
                          >
                            <span>{log.requestId}</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        ) : (
                          <span className="text-slate-600 dark:text-slate-300">{log.requestId}</span>
                        )}
                      </td>
                      <td className="py-3.5 pr-5 pl-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {maskSensitiveIdentifiers(log.details)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
