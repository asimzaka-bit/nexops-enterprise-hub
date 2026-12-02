import {
  AlertTriangle,
  ArrowRight,
  CalendarOff,
  CheckCircle2,
  Network,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { OperationalRequest, Role, TeamMember } from '../../types/nexops';
import {
  formatOooWindow,
  getTodayDateString,
  isMemberOutOfOfficeActive,
  isSuperAdminEmail,
} from '../../utils/storage';
import { StatusBadge } from '../StatusIndicator';
import { UserAvatar } from '../UserAvatar';

interface OooCoverageViewProps {
  currentUser: TeamMember;
  activeRole: Role;
  teamMembers: TeamMember[];
  requests: OperationalRequest[];
  onSaveDelegation: (
    userId: string,
    outOfOffice: boolean,
    delegateApproverId?: string,
    oooMeta?: {
      oooStartDate?: string;
      oooEndDate?: string;
      oooNote?: string;
    },
  ) => void;
  onOpenRequest: (req: OperationalRequest) => void;
  onOpenOrgChart: () => void;
}

export function OooCoverageView({
  currentUser,
  activeRole,
  teamMembers,
  requests,
  onSaveDelegation,
  onOpenRequest,
  onOpenOrgChart,
}: OooCoverageViewProps) {
  const isSuperAdmin =
    activeRole === 'Admin' && isSuperAdminEmail(currentUser.email);
  const todayStr = getTodayDateString();

  const [selectedMemberId, setSelectedMemberId] = useState<string>(currentUser.id);
  const targetMember = useMemo(
    () =>
      (isSuperAdmin
        ? teamMembers.find((m) => m.id === selectedMemberId)
        : undefined) ?? currentUser,
    [isSuperAdmin, teamMembers, selectedMemberId, currentUser],
  );

  const [outOfOffice, setOutOfOffice] = useState(Boolean(targetMember.outOfOffice));
  const [delegateId, setDelegateId] = useState(targetMember.delegateApproverId ?? '');
  const [oooStartDate, setOooStartDate] = useState(targetMember.oooStartDate ?? '');
  const [oooEndDate, setOooEndDate] = useState(targetMember.oooEndDate ?? '');
  const [oooNote, setOooNote] = useState(targetMember.oooNote ?? '');
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const handleSelectTarget = (nextId: string) => {
    setSelectedMemberId(nextId);
    const nextMember = teamMembers.find((m) => m.id === nextId) ?? currentUser;
    setOutOfOffice(Boolean(nextMember.outOfOffice));
    setDelegateId(nextMember.delegateApproverId ?? '');
    setOooStartDate(nextMember.oooStartDate ?? '');
    setOooEndDate(nextMember.oooEndDate ?? '');
    setOooNote(nextMember.oooNote ?? '');
    setError(null);
    setSavedBanner(false);
  };

  const approvedActiveStaff = useMemo(
    () =>
      teamMembers.filter(
        (m) =>
          m.active !== false &&
          ((m.approvalStatus ?? 'approved') === 'approved' || isSuperAdminEmail(m.email)),
      ),
    [teamMembers],
  );

  const eligibleDelegates = useMemo(
    () =>
      approvedActiveStaff.filter(
        (m) => m.id !== targetMember.id && (m.role === 'Admin' || m.role === 'Editor' || m.department === targetMember.department),
      ),
    [approvedActiveStaff, targetMember.id, targetMember.department],
  );

  const activeOooMembers = useMemo(
    () => approvedActiveStaff.filter((m) => isMemberOutOfOfficeActive(m, todayStr)),
    [approvedActiveStaff, todayStr],
  );

  const scheduledOooMembers = useMemo(
    () =>
      approvedActiveStaff.filter(
        (m) => m.outOfOffice && !isMemberOutOfOfficeActive(m, todayStr) && (!m.oooEndDate || m.oooEndDate >= todayStr),
      ),
    [approvedActiveStaff, todayStr],
  );

  const coveredCount = useMemo(
    () => activeOooMembers.filter((m) => Boolean(m.delegateApproverId || m.delegateApproverName)).length,
    [activeOooMembers],
  );
  const gapCount = activeOooMembers.length - coveredCount;

  const delegatedRequests = useMemo(
    () =>
      requests.filter(
        (r) =>
          Boolean(r.delegatedFromReviewer) &&
          r.status !== 'Approved' &&
          r.status !== 'Rejected',
      ),
    [requests],
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (outOfOffice && oooStartDate && oooEndDate && oooStartDate > oooEndDate) {
      setError('Return date must be on or after the start date.');
      return;
    }
    setError(null);
    onSaveDelegation(targetMember.id, outOfOffice, outOfOffice ? delegateId || undefined : undefined, {
      oooStartDate: outOfOffice ? oooStartDate || undefined : undefined,
      oooEndDate: outOfOffice ? oooEndDate || undefined : undefined,
      oooNote: outOfOffice ? oooNote.trim() || undefined : undefined,
    });
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 2600);
  };

  return (
    <div className="min-w-0 max-w-full space-y-5">
      {/* Header & Summary KPIs */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white dark:bg-indigo-600">
              <CalendarOff className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
                Out-of-Office (OOO) Coverage
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Configure away windows, designate backup approval delegates, and track
                auto-reassigned items across departments.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenOrgChart}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Network className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>View Visual Org Chart</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Currently Out of Office
              </span>
              <Users className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {activeOooMembers.length}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {scheduledOooMembers.length} scheduled upcoming
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                Backed Up With Delegate
              </span>
              <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
              {coveredCount}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-700/80 dark:text-emerald-400">
              Pending items auto-routed cleanly
            </p>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              gapCount > 0
                ? 'border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/20'
                : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Coverage Gaps
              </span>
              <AlertTriangle
                className={`h-4 w-4 ${
                  gapCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'
                }`}
              />
            </div>
            <p
              className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                gapCount > 0
                  ? 'text-amber-800 dark:text-amber-300'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {gapCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {gapCount > 0 ? 'OOO staff missing a backup cover' : 'Zero unbacked absences'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Auto-Delegated Requests
              </span>
              <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {delegatedRequests.length}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Currently routed to active backups
            </p>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: OOO & Delegate Configurator */}
        <form
          onSubmit={handleSubmit}
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {isSuperAdmin ? 'Configure Employee OOO Coverage' : 'My Out-of-Office Settings'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Syncs automatically across Org Chart, Team Chat, Mail, and Approval Routing
              </p>
            </div>
          </div>

          {isSuperAdmin && (
            <div className="mt-4">
              <label
                htmlFor="ooo-target-member"
                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
              >
                Staff Member
              </label>
              <select
                id="ooo-target-member"
                value={targetMember.id}
                onChange={(e) => handleSelectTarget(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:focus:border-indigo-400"
              >
                {approvedActiveStaff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.department} · {m.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div>
              <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                Enable Out-of-Office Coverage Mode
              </span>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Display OOO status and auto-forward pending approvals
              </span>
            </div>
            <input
              type="checkbox"
              checked={outOfOffice}
              onChange={(e) => {
                setOutOfOffice(e.target.checked);
                setError(null);
              }}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>

          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ooo-page-start"
                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
              >
                Start Date (Optional)
              </label>
              <input
                id="ooo-page-start"
                type="date"
                value={oooStartDate}
                onChange={(e) => {
                  setOooStartDate(e.target.value);
                  setError(null);
                }}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:focus:border-indigo-400"
              />
            </div>

            <div>
              <label
                htmlFor="ooo-page-end"
                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
              >
                Return Date (Optional)
              </label>
              <input
                id="ooo-page-end"
                type="date"
                value={oooEndDate}
                onChange={(e) => {
                  setOooEndDate(e.target.value);
                  setError(null);
                }}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:focus:border-indigo-400"
              />
            </div>
          </div>

          <div className="mt-3.5">
            <label
              htmlFor="ooo-page-delegate"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
            >
              Backup / Approval Cover Colleague
            </label>
            <select
              id="ooo-page-delegate"
              value={delegateId}
              onChange={(e) => setDelegateId(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:focus:border-indigo-400"
            >
              <option value="">No specific cover colleague</option>
              {eligibleDelegates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.department} · {m.role})
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3.5">
            <label
              htmlFor="ooo-page-note"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
            >
              Handoff Instructions (Optional)
            </label>
            <input
              id="ooo-page-note"
              type="text"
              maxLength={180}
              value={oooNote}
              onChange={(e) => setOooNote(e.target.value)}
              placeholder="e.g., Escalate urgent FinOps items to Backup Lead..."
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 selection:bg-indigo-200 selection:text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:selection:bg-indigo-600 dark:selection:text-white dark:focus:border-indigo-400"
            />
          </div>

          {error && (
            <p className="mt-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              {savedBanner ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Coverage Saved</span>
                </>
              ) : (
                <span>Save OOO Coverage</span>
              )}
            </button>
          </div>
        </form>

        {/* Right: Active Team OOO Roster & Delegated Queue */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Active &amp; Scheduled OOO Coverage Roster
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Team members currently away or scheduled for handoff coverage
                </p>
              </div>
            </div>

            {activeOooMembers.length === 0 && scheduledOooMembers.length === 0 ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500" />
                <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Full Team Available
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  No staff members currently have Out-of-Office mode active.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {[...activeOooMembers, ...scheduledOooMembers].map((member) => {
                  const isActiveNow = isMemberOutOfOfficeActive(member, todayStr);
                  const hasBackup = Boolean(member.delegateApproverName || member.delegateApproverId);
                  return (
                    <div
                      key={member.id}
                      className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5 ${
                        isActiveNow && !hasBackup
                          ? 'border-amber-200 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20'
                          : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <UserAvatar
                          name={member.name}
                          avatarUrl={member.avatarUrl}
                          sizeClass="h-9 w-9 shrink-0"
                          textClass="text-xs"
                          roundedClass="rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                              {member.name}
                            </span>
                            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                              {member.department}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                isActiveNow
                                  ? 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                              }`}
                            >
                              {isActiveNow ? 'Active OOO' : 'Scheduled'} · {formatOooWindow(member)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            {hasBackup ? (
                              <>
                                Cover Delegate:{' '}
                                <strong className="text-emerald-700 dark:text-emerald-400">
                                  {member.delegateApproverName}
                                </strong>
                              </>
                            ) : (
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                Coverage Gap — No backup delegate assigned
                              </span>
                            )}
                          </p>
                          {member.oooNote && (
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Note: {member.oooNote}
                            </p>
                          )}
                        </div>
                      </div>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => handleSelectTarget(member.id)}
                          className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          Edit Coverage
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Auto-Delegated Approval Queue */}
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Auto-Delegated Requests in Flight
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Pending workflow reviews temporarily reassigned while primary reviewers are out
            </p>

            {delegatedRequests.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                No active requests are currently awaiting delegated OOO review.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {delegatedRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-400">
                          {req.id}
                        </span>
                        <StatusBadge status={req.status} />
                      </div>
                      <p className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {req.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        From {req.delegatedFromReviewer} → Cover:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {req.assignedReviewer}
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenRequest(req)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
