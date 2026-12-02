import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileWarning,
  FolderLock,
  Search,
  Timer,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DocumentVaultItem,
  MeetingMinute,
  NavSection,
  OperationalRequest,
  SlaPolicyConfig,
} from '../../types/nexops';
import {
  formatShortDate,
  getDeadlineBadgeStatus,
  getRequestSlaStatus,
  getTodayDateString,
} from '../../utils/storage';
import { PriorityBadge, SlaCountdownPill, StatusBadge } from '../StatusIndicator';

interface SlaDeadlineTrackerViewProps {
  requests: OperationalRequest[];
  meetings: MeetingMinute[];
  vaultDocuments: DocumentVaultItem[];
  departments: string[];
  slaPolicy: SlaPolicyConfig;
  onOpenRequest: (req: OperationalRequest) => void;
  onSelectSection: (section: NavSection) => void;
  onExportSuccess?: (deptCount: number) => void;
}

type SourceFilter = 'all' | 'requests' | 'meetings' | 'vault';
type UrgencyFilter = 'all' | 'overdue' | 'due_soon' | 'on_track';

interface DeadlineTrackRow {
  id: string;
  code: string;
  source: 'requests' | 'meetings' | 'vault';
  title: string;
  owner: string;
  department: string;
  dueDate: string;
  urgency: 'overdue' | 'due_soon' | 'on_track';
  badgeLabel: string;
  badgeDetail: string;
  request?: OperationalRequest;
}

export function SlaDeadlineTrackerView({
  requests,
  meetings,
  vaultDocuments,
  departments,
  slaPolicy,
  onOpenRequest,
  onSelectSection,
  onExportSuccess,
}: SlaDeadlineTrackerViewProps) {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>('all');
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const nowMs = Date.now();
  const todayStr = getTodayDateString(new Date(nowMs));

  const openRequests = useMemo(
    () => requests.filter((r) => r.status !== 'Approved' && r.status !== 'Rejected'),
    [requests],
  );

  const trackRows = useMemo<DeadlineTrackRow[]>(() => {
    const items: DeadlineTrackRow[] = [];

    for (const req of openRequests) {
      const sla = getRequestSlaStatus(req, slaPolicy, nowMs);
      const badge = getDeadlineBadgeStatus({
        dueDate: req.dueDate,
        completed: false,
        slaBreached: sla.breached,
        slaApproaching: sla.approaching,
        nowMs,
      });
      const urgency: DeadlineTrackRow['urgency'] =
        badge.kind === 'Overdue'
          ? 'overdue'
          : badge.kind === 'Due Today' || badge.kind === 'Due Soon'
            ? 'due_soon'
            : 'on_track';
      items.push({
        id: `req-${req.id}`,
        code: req.id,
        source: 'requests',
        title: req.title,
        owner: req.assignedReviewer || req.submittedBy,
        department: req.department,
        dueDate: req.dueDate,
        urgency,
        badgeLabel: badge.label,
        badgeDetail: badge.detail,
        request: req,
      });
    }

    for (const meeting of meetings) {
      for (const action of meeting.actionItems) {
        if (action.status === 'Done' || action.status === 'Completed') continue;
        const badge = getDeadlineBadgeStatus({
          dueDate: action.dueDate,
          completed: false,
          nowMs,
        });
        const urgency: DeadlineTrackRow['urgency'] =
          badge.kind === 'Overdue'
            ? 'overdue'
            : badge.kind === 'Due Today' || badge.kind === 'Due Soon'
              ? 'due_soon'
              : 'on_track';
        items.push({
          id: `mom-${meeting.id}-${action.id}`,
          code: meeting.code,
          source: 'meetings',
          title: action.title || action.description,
          owner: action.ownerName || meeting.facilitator,
          department: action.department || meeting.department,
          dueDate: action.dueDate,
          urgency,
          badgeLabel: badge.label,
          badgeDetail: badge.detail,
        });
      }
    }

    for (const doc of vaultDocuments) {
      if (!doc.expiryDate) continue;
      const badge = getDeadlineBadgeStatus({
        dueDate: doc.expiryDate,
        completed: false,
        nowMs,
      });
      const urgency: DeadlineTrackRow['urgency'] =
        badge.kind === 'Overdue'
          ? 'overdue'
          : badge.kind === 'Due Today' || badge.kind === 'Due Soon'
            ? 'due_soon'
            : 'on_track';
      items.push({
        id: `vault-${doc.id}`,
        code: doc.folder,
        source: 'vault',
        title: `${doc.title} (Compliance Expiry)`,
        owner: doc.uploadedBy,
        department: doc.department,
        dueDate: doc.expiryDate,
        urgency,
        badgeLabel: badge.label,
        badgeDetail: badge.detail,
      });
    }

    const order: Record<DeadlineTrackRow['urgency'], number> = {
      overdue: 0,
      due_soon: 1,
      on_track: 2,
    };

    return items.sort((a, b) => {
      if (order[a.urgency] !== order[b.urgency]) return order[a.urgency] - order[b.urgency];
      return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
    });
  }, [openRequests, meetings, vaultDocuments, slaPolicy, nowMs]);

  const counts = useMemo(() => {
    const overdue = trackRows.filter((r) => r.urgency === 'overdue').length;
    const dueSoon = trackRows.filter((r) => r.urgency === 'due_soon').length;
    const onTrack = trackRows.filter((r) => r.urgency === 'on_track').length;
    const reqTotal = requests.filter((r) => r.status !== 'Draft').length;
    const reqOverdue = openRequests.filter((r) => getRequestSlaStatus(r, slaPolicy, nowMs).breached).length;
    const slaPct = reqTotal > 0 ? Math.max(0, Math.round(((reqTotal - reqOverdue) / reqTotal) * 100)) : 100;
    return { overdue, dueSoon, onTrack, slaPct };
  }, [trackRows, requests, openRequests, slaPolicy, nowMs]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trackRows.filter((row) => {
      if (sourceFilter !== 'all' && row.source !== sourceFilter) return false;
      if (urgencyFilter !== 'all' && row.urgency !== urgencyFilter) return false;
      if (deptFilter !== 'All' && row.department !== deptFilter) return false;
      if (!q) return true;
      return (
        row.code.toLowerCase().includes(q) ||
        row.title.toLowerCase().includes(q) ||
        row.owner.toLowerCase().includes(q) ||
        row.department.toLowerCase().includes(q)
      );
    });
  }, [trackRows, sourceFilter, urgencyFilter, deptFilter, searchQuery]);

  const handleExportCsv = () => {
    const escapeCell = (val: string) => {
      const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = ['Source', 'Ref', 'Title', 'Owner', 'Department', 'Due Date', 'Status'];
    const lines = [
      headers.map(escapeCell).join(','),
      ...filteredRows.map((row) =>
        [
          row.source === 'requests'
            ? 'Request'
            : row.source === 'meetings'
              ? 'MoM Action'
              : 'Vault Expiry',
          row.code,
          row.title,
          row.owner,
          row.department,
          row.dueDate || '',
          row.badgeLabel,
        ]
          .map(escapeCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nexops_sla_deadlines_${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onExportSuccess?.(departments.length);
  };

  return (
    <div className="min-w-0 max-w-full space-y-5">
      {/* Header & SLA Policy Banner */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white dark:bg-indigo-600">
              <Timer className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
                SLA &amp; Deadline Tracker
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Live compliance countdowns across Requests, MoM Action Items, and Document Vault
                expiries · Reference Date: {formatShortDate(todayStr)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Policy: Urgent {slaPolicy.urgentHours}h · High {slaPolicy.highHours}h · Med{' '}
              {slaPolicy.mediumHours}h · Low {slaPolicy.lowHours}h
            </span>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export SLA CSV</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Overall SLA Compliance
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {counts.slaPct}%
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-400">
              Active requests within policy window
            </p>
          </div>

          <button
            type="button"
            onClick={() => setUrgencyFilter(urgencyFilter === 'overdue' ? 'all' : 'overdue')}
            className={`rounded-xl border p-4 text-left transition-colors ${
              urgencyFilter === 'overdue'
                ? 'border-rose-400 bg-rose-50 dark:border-rose-700 dark:bg-rose-950/40'
                : 'border-rose-200 bg-rose-50/40 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/20'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                Overdue / SLA Breached
              </p>
              <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-rose-700 tabular-nums dark:text-rose-300">
              {counts.overdue}
            </p>
            <p className="mt-0.5 text-[11px] text-rose-600/90 dark:text-rose-400">
              Immediate escalation attention required
            </p>
          </button>

          <button
            type="button"
            onClick={() => setUrgencyFilter(urgencyFilter === 'due_soon' ? 'all' : 'due_soon')}
            className={`rounded-xl border p-4 text-left transition-colors ${
              urgencyFilter === 'due_soon'
                ? 'border-amber-400 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40'
                : 'border-amber-200 bg-amber-50/40 hover:bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/20'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                Due Today / Approaching
              </p>
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-amber-800 tabular-nums dark:text-amber-300">
              {counts.dueSoon}
            </p>
            <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">
              Deadlines within 48 hours
            </p>
          </button>

          <button
            type="button"
            onClick={() => setUrgencyFilter(urgencyFilter === 'on_track' ? 'all' : 'on_track')}
            className={`rounded-xl border p-4 text-left transition-colors ${
              urgencyFilter === 'on_track'
                ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40'
                : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-950/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                On Track Deliverables
              </p>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
              {counts.onTrack}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Healthy SLA buffer remaining
            </p>
          </button>
        </div>
      </section>

      {/* Filter Bar & Live Deadlines Table */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3.5 sm:px-6 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
              {(
                [
                  { id: 'all', label: `All (${trackRows.length})` },
                  { id: 'requests', label: 'Requests' },
                  { id: 'meetings', label: 'MoM Actions' },
                  { id: 'vault', label: 'Vault Expiries' },
                ] as { id: SourceFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    sourceFilter === tab.id
                      ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label="Filter by department"
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="All">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full min-w-0 sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search deliverable, owner, ID..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 selection:bg-indigo-200 selection:text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:selection:bg-indigo-600 dark:selection:text-white dark:focus:border-indigo-400"
            />
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
            <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              No SLA or deadline records match the current filter
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Adjust your urgency filter or search query to inspect other tracked commitments.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="py-3 pr-3 pl-6">Source / Ref</th>
                  <th className="px-3 py-3">Item &amp; Owner</th>
                  <th className="px-3 py-3">Department</th>
                  <th className="px-3 py-3">Priority / Status</th>
                  <th className="px-3 py-3">Deadline &amp; SLA</th>
                  <th className="py-3 pr-6 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRows.map((row) => {
                  const sourceMeta =
                    row.source === 'requests'
                      ? { label: 'Request', icon: Clock, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800' }
                      : row.source === 'meetings'
                        ? { label: 'MoM Action', icon: CalendarClock, cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' }
                        : { label: 'Vault Expiry', icon: FolderLock, cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' };
                  const SourceIcon = sourceMeta.icon;

                  return (
                    <tr
                      key={row.id}
                      className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                        row.urgency === 'overdue' ? 'bg-rose-50/20 dark:bg-rose-950/10' : ''
                      }`}
                    >
                      <td className="py-3.5 pr-3 pl-6 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${sourceMeta.cls}`}
                          >
                            <SourceIcon className="h-3 w-3" />
                            <span>{sourceMeta.label}</span>
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                            {row.code}
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <p className="max-w-xs truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {row.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Owner: {row.owner}
                        </p>
                      </td>

                      <td className="px-3 py-3.5 text-xs font-medium text-slate-700 whitespace-nowrap dark:text-slate-300">
                        {row.department}
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {row.request ? (
                          <div className="flex items-center gap-1.5">
                            <PriorityBadge
                              priority={row.request.priority}
                              slaBreached={row.urgency === 'overdue'}
                            />
                            <StatusBadge status={row.request.status} />
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <FileWarning className="h-3 w-3" />
                            {row.source === 'meetings' ? 'Action Item Open' : 'Renewal Tracking'}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {row.request ? (
                          <div className="flex flex-col items-start gap-1">
                            <SlaCountdownPill
                              dueDate={row.request.dueDate}
                              status={row.request.status}
                              createdAt={row.request.createdAt}
                              priority={row.request.priority}
                              slaPolicy={slaPolicy}
                              nowMs={nowMs}
                            />
                            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              Due {formatShortDate(row.dueDate)}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                row.urgency === 'overdue'
                                  ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                  : row.urgency === 'due_soon'
                                    ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              <span>{row.badgeLabel}</span>
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {row.dueDate ? formatShortDate(row.dueDate) : 'No date set'}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 pr-6 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            if (row.request) {
                              onOpenRequest(row.request);
                            } else if (row.source === 'meetings') {
                              onSelectSection('meetings');
                            } else {
                              onSelectSection('vault');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
