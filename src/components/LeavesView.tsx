import {
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileCheck2,
  Gauge,
  LogIn,
  LogOut,
  Plus,
  Printer,
  Save,
  Search,
  SlidersHorizontal,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AttendanceLog,
  Department,
  DepartmentShiftConfig,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  PermissionMatrix,
  Role,
  TeamMember,
} from '../types/nexops';
import {
  AttendanceSummaryRow,
  buildAttendanceSummaryRows,
  calculatePunctualityStats,
  evaluateAttendanceTags,
  exportAttendanceLogsCsv,
  exportAttendanceSummaryCsv,
  formatDateTime,
  formatShortDate,
  formatTime12hFromHHMM,
  getShiftForDepartment,
  getTodayDateString,
  hasWorkspacePermission,
  isLeavePendingOver24h,
  isLeavePendingStatus,
  isSuperAdminEmail,
  normalizeShiftRosters,
} from '../utils/storage';
import { DeadlineStatusBadge } from './StatusIndicator';

export interface CreateLeavePayload {
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  backupDelegateName?: string;
}

interface LeavesViewProps {
  leaves: LeaveRequest[];
  attendanceLogs: AttendanceLog[];
  activeRole: Role;
  currentUser: TeamMember;
  departments: string[];
  teamMembers: TeamMember[];
  permissionMatrix: PermissionMatrix;
  shiftRosters?: Record<string, DepartmentShiftConfig>;
  onSaveShiftRosters?: (rosters: Record<string, DepartmentShiftConfig>) => void;
  onClockIn: () => void;
  onClockOut: (attendanceId: string) => void;
  onCreateLeave: (payload: CreateLeavePayload) => void;
  onDecisionLeave: (
    leaveId: string,
    decision: 'Under Review' | 'Approved' | 'Rejected',
    reviewerNotes?: string,
  ) => void;
  onOpenAttendancePrintModal?: (payload: {
    startDate: string;
    endDate: string;
    department: string;
    rows: AttendanceSummaryRow[];
  }) => void;
  onDenyPermission?: (actionLabel: string, requiredRole: string) => void;
  jumpQuery?: string | null;
  onClearJumpQuery?: () => void;
}

const LEAVE_TYPES: LeaveType[] = ['Casual', 'Sick', 'Annual'];

function computeBusinessOrCalendarDays(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return 1;
  }
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diffDays);
}

function formatClockTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function LeavesView({
  leaves,
  attendanceLogs,
  activeRole,
  currentUser,
  departments,
  teamMembers,
  permissionMatrix,
  shiftRosters,
  onSaveShiftRosters,
  onClockIn,
  onClockOut,
  onCreateLeave,
  onDecisionLeave,
  onOpenAttendancePrintModal,
  onDenyPermission,
  jumpQuery,
  onClearJumpQuery,
}: LeavesViewProps) {
  const isAdmin = activeRole === 'Admin';
  const isSuperAdmin = isAdmin && isSuperAdminEmail(currentUser.email);
  const isViewer = activeRole === 'Viewer';
  const canSubmitLeave =
    currentUser.active !== false &&
    (activeRole === 'Admin' || activeRole === 'Editor') &&
    hasWorkspacePermission(activeRole, currentUser.email, permissionMatrix, 'create_requests');
  const canClockAction = Boolean(currentUser.email.trim()) && currentUser.active !== false;
  const canApproveLeaves =
    isAdmin &&
    hasWorkspacePermission(activeRole, currentUser.email, permissionMatrix, 'approve_leaves');

  const normalizedRosters = useMemo(
    () => normalizeShiftRosters(shiftRosters, departments),
    [shiftRosters, departments],
  );
  const myShift = useMemo(
    () => getShiftForDepartment(currentUser.department, normalizedRosters),
    [currentUser.department, normalizedRosters],
  );
  const [rosterOpen, setRosterOpen] = useState(false);
  const [leaveQueueExpanded, setLeaveQueueExpanded] = useState(false);
  const [draftRosters, setDraftRosters] = useState<Record<string, DepartmentShiftConfig>>(
    normalizedRosters,
  );
  const [rosterSavedNotice, setRosterSavedNotice] = useState(false);

  useEffect(() => {
    setDraftRosters(normalizedRosters);
  }, [normalizedRosters]);

  const [nowTick, setNowTick] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeaveStatus | 'All'>('All');
  const [departmentFilter, setDepartmentFilter] = useState<Department | 'All'>('All');

  // Attendance table filters
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceDateFilter, setAttendanceDateFilter] = useState<string>('');

  // Automated Attendance & Punctuality Summary filters
  const today = getTodayDateString();
  const [summaryStartDate, setSummaryStartDate] = useState(() => `${today.slice(0, 8)}01`);
  const [summaryEndDate, setSummaryEndDate] = useState(today);
  const [summaryDept, setSummaryDept] = useState<string>('All');

  useEffect(() => {
    if (!jumpQuery) return;
    setSearchQuery(jumpQuery);
    setAttendanceSearch(jumpQuery);
    onClearJumpQuery?.();
  }, [jumpQuery, onClearJumpQuery]);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [decisionTarget, setDecisionTarget] = useState<{
    leave: LeaveRequest;
    decision: 'Approved' | 'Rejected';
  } | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [decisionError, setDecisionError] = useState<string | null>(null);

  // Create Leave Form state
  const [leaveType, setLeaveType] = useState<LeaveType>('Casual');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [backupDelegateName, setBackupDelegateName] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const computedDays = useMemo(
    () => computeBusinessOrCalendarDays(startDate, endDate),
    [startDate, endDate],
  );

  const delegateCandidates = useMemo(
    () =>
      teamMembers.filter(
        (m) => m.active && m.id !== currentUser.id && m.name !== currentUser.name,
      ),
    [teamMembers, currentUser.id, currentUser.name],
  );

  const myTodayAttendance = useMemo(() => {
    const emailLower = currentUser.email.trim().toLowerCase();
    return attendanceLogs.find(
      (log) =>
        log.attendanceDate === today &&
        (log.userId === currentUser.id ||
          log.userEmail.trim().toLowerCase() === emailLower),
    );
  }, [attendanceLogs, today, currentUser.id, currentUser.email]);

  const visibleAttendanceLogs = useMemo(() => {
    const emailLower = currentUser.email.trim().toLowerCase();
    const scoped = isAdmin
      ? attendanceLogs
      : attendanceLogs.filter(
          (log) =>
            log.userId === currentUser.id ||
            log.userEmail.trim().toLowerCase() === emailLower,
        );

    const q = attendanceSearch.trim().toLowerCase();
    return scoped
      .filter((log) => {
        if (attendanceDateFilter && log.attendanceDate !== attendanceDateFilter) return false;
        if (!q) return true;
        return (
          log.userName.toLowerCase().includes(q) ||
          log.userEmail.toLowerCase().includes(q) ||
          log.employeeId.toLowerCase().includes(q) ||
          log.department.toLowerCase().includes(q) ||
          log.status.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.checkInTime.localeCompare(a.checkInTime));
  }, [
    attendanceLogs,
    isAdmin,
    currentUser.id,
    currentUser.email,
    attendanceSearch,
    attendanceDateFilter,
  ]);

  const scopedLeaves = useMemo(() => {
    if (isAdmin || canApproveLeaves) return leaves;
    const emailLower = currentUser.email.trim().toLowerCase();
    return leaves.filter(
      (l) =>
        (l.employeeEmail && l.employeeEmail.toLowerCase() === emailLower) ||
        l.employeeId === currentUser.employeeId ||
        l.employeeName.toLowerCase() === currentUser.name.toLowerCase(),
    );
  }, [leaves, isAdmin, canApproveLeaves, currentUser.email, currentUser.employeeId, currentUser.name]);

  const myAttendanceLogs = useMemo(() => {
    const emailLower = currentUser.email.trim().toLowerCase();
    return attendanceLogs.filter(
      (log) =>
        log.userId === currentUser.id ||
        log.userEmail.trim().toLowerCase() === emailLower,
    );
  }, [attendanceLogs, currentUser.id, currentUser.email]);

  const myPunctuality = useMemo(
    () => calculatePunctualityStats(myAttendanceLogs, normalizedRosters),
    [myAttendanceLogs, normalizedRosters],
  );

  const scopedAttendanceLogs = useMemo(() => {
    if (isAdmin) return attendanceLogs;
    const emailLower = currentUser.email.trim().toLowerCase();
    return attendanceLogs.filter(
      (log) =>
        log.userId === currentUser.id ||
        log.userEmail.trim().toLowerCase() === emailLower,
    );
  }, [attendanceLogs, isAdmin, currentUser.id, currentUser.email]);

  const teamPunctuality = useMemo(
    () => calculatePunctualityStats(scopedAttendanceLogs, normalizedRosters),
    [scopedAttendanceLogs, normalizedRosters],
  );

  const employeePunctualityMap = useMemo(() => {
    const grouped = new Map<string, AttendanceLog[]>();
    for (const log of scopedAttendanceLogs) {
      const key = (log.userEmail || log.userId || log.userName).trim().toLowerCase();
      const arr = grouped.get(key) ?? [];
      arr.push(log);
      grouped.set(key, arr);
    }
    const result = new Map<string, ReturnType<typeof calculatePunctualityStats>>();
    grouped.forEach((logs, key) => {
      result.set(key, calculatePunctualityStats(logs, normalizedRosters));
    });
    return result;
  }, [scopedAttendanceLogs, normalizedRosters]);

  const attendanceSummaryRows = useMemo(() => {
    const allRows = buildAttendanceSummaryRows({
      attendanceLogs: scopedAttendanceLogs,
      leaves: scopedLeaves,
      teamMembers: isAdmin ? teamMembers : teamMembers.filter((m) => m.id === currentUser.id),
      shiftRosters: normalizedRosters,
      startDate: summaryStartDate,
      endDate: summaryEndDate,
      department: isAdmin ? summaryDept : 'All',
    });
    if (isAdmin) return allRows;
    const emailLower = currentUser.email.trim().toLowerCase();
    const nameLower = currentUser.name.trim().toLowerCase();
    return allRows.filter(
      (r) =>
        (r.email && emailLower && r.email.trim().toLowerCase() === emailLower) ||
        r.employeeId === currentUser.employeeId ||
        r.name.trim().toLowerCase() === nameLower,
    );
  }, [
    scopedAttendanceLogs,
    scopedLeaves,
    teamMembers,
    normalizedRosters,
    summaryStartDate,
    summaryEndDate,
    isAdmin,
    summaryDept,
    currentUser.id,
    currentUser.email,
    currentUser.employeeId,
    currentUser.name,
  ]);

  const summaryTotals = useMemo(() => {
    const totalHours = attendanceSummaryRows.reduce((s, r) => s + r.totalHours, 0);
    const totalLate = attendanceSummaryRows.reduce((s, r) => s + r.lateCount, 0);
    const totalEarlyOut = attendanceSummaryRows.reduce((s, r) => s + r.earlyOutCount, 0);
    const avgPunctuality =
      attendanceSummaryRows.length > 0
        ? Math.round(
            attendanceSummaryRows.reduce((s, r) => s + r.punctualityScore, 0) /
              attendanceSummaryRows.length,
          )
        : 100;
    return {
      staffCount: attendanceSummaryRows.length,
      totalHours: Number(totalHours.toFixed(2)),
      totalLate,
      totalEarlyOut,
      avgPunctuality,
    };
  }, [attendanceSummaryRows]);

  const metrics = useMemo(() => {
    const pendingCount = scopedLeaves.filter((l) => isLeavePendingStatus(l.status)).length;
    const approvedCount = scopedLeaves.filter((l) => l.status === 'Approved').length;
    const presentTodayCount = scopedAttendanceLogs.filter(
      (a) => a.attendanceDate === today,
    ).length;
    const onLeaveTodayCount = scopedLeaves.filter(
      (l) => l.status === 'Approved' && l.startDate <= today && l.endDate >= today,
    ).length;
    return { pendingCount, approvedCount, presentTodayCount, onLeaveTodayCount };
  }, [scopedLeaves, scopedAttendanceLogs, today]);

  const filteredLeaves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const nowMs = nowTick.getTime();
    return scopedLeaves
      .filter((leave) => {
        if (statusFilter !== 'All' && leave.status !== statusFilter) return false;
        if (departmentFilter !== 'All' && leave.department !== departmentFilter) return false;
        if (!q) return true;
        return (
          leave.code.toLowerCase().includes(q) ||
          leave.employeeName.toLowerCase().includes(q) ||
          leave.employeeId.toLowerCase().includes(q) ||
          leave.leaveType.toLowerCase().includes(q) ||
          leave.reason.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aOver = isLeavePendingOver24h(a, nowMs) ? 1 : 0;
        const bOver = isLeavePendingOver24h(b, nowMs) ? 1 : 0;
        return bOver - aOver;
      });
  }, [scopedLeaves, searchQuery, statusFilter, departmentFilter, nowTick]);

  const handleOpenCreate = () => {
    if (!canSubmitLeave) {
      onDenyPermission?.('Submit Leave Request', 'Editor or Super Admin');
      return;
    }
    setLeaveType('Casual');
    setStartDate(today);
    setEndDate(today);
    setBackupDelegateName(delegateCandidates[0]?.name ?? '');
    setReason('');
    setFormError(null);
    setCreateModalOpen(true);
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitLeave) {
      onDenyPermission?.('Submit Leave Request', 'Editor or Super Admin');
      return;
    }
    if (!startDate || !endDate) {
      setFormError('Start date and end date are required.');
      return;
    }
    if (endDate < startDate) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }
    if (reason.trim().length < 5) {
      setFormError('Provide a concise handover / leave reason (at least 5 characters).');
      return;
    }

    onCreateLeave({
      leaveType,
      startDate,
      endDate,
      totalDays: computedDays,
      reason: reason.trim(),
      backupDelegateName: backupDelegateName.trim() || undefined,
    });
    setCreateModalOpen(false);
  };

  const handleDecisionSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    if (!canApproveLeaves) {
      onDenyPermission?.('Approve / Reject Leave Requests', 'Super Admin');
      return;
    }
    const trimmedNotes = decisionNotes.trim();
    if (decisionTarget.decision === 'Rejected' && trimmedNotes.length < 3) {
      setDecisionError('Please enter a clear rejection reason (minimum 3 characters).');
      return;
    }
    onDecisionLeave(
      decisionTarget.leave.id,
      decisionTarget.decision,
      trimmedNotes || undefined,
    );
    setDecisionTarget(null);
    setDecisionNotes('');
    setDecisionError(null);
  };

  const getStatusBadge = (status: LeaveStatus) => {
    if (status === 'Approved') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          Approved
        </span>
      );
    }
    if (status === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          <XCircle className="h-3 w-3" />
          Rejected
        </span>
      );
    }
    if (status === 'Under Review') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          Under Review
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300">
        <Clock className="h-3 w-3" />
        {status === 'Submitted' ? 'Submitted' : 'Pending Review'}
      </span>
    );
  };

  const getAttendanceStatusBadge = (status: AttendanceLog['status']) => {
    if (status === 'Completed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </span>
      );
    }
    if (status === 'Late') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          Late
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
        <UserCheck className="h-3 w-3" />
        Present
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Daily Staff Clock-In / Clock-Out Console */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Daily Staff Attendance
            </h2>
            {myTodayAttendance ? (
              getAttendanceStatusBadge(myTodayAttendance.status)
            ) : (
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Not Clocked In
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatShortDate(today)} · {myShift.department} Shift:{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
              {formatTime12hFromHHMM(myShift.startTime)} – {formatTime12hFromHHMM(myShift.endTime)}
            </span>{' '}
            ({myShift.graceMinutes}m grace) · Live time:{' '}
            <span className="font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
              {nowTick.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: true,
              })}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {myTodayAttendance && (
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <div>
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Check-In</p>
                <p className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {formatClockTime(myTodayAttendance.checkInTime)}
                </p>
              </div>
              <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
              <div>
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Check-Out</p>
                <p className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {myTodayAttendance.checkOutTime
                    ? formatClockTime(myTodayAttendance.checkOutTime)
                    : 'Active Shift'}
                </p>
              </div>
              <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
              <div>
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Hours</p>
                <p className="font-mono font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
                  {typeof myTodayAttendance.totalHours === 'number'
                    ? `${myTodayAttendance.totalHours.toFixed(2)} hrs`
                    : 'In Progress'}
                </p>
              </div>
            </div>
          )}

          {canClockAction ? (
            !myTodayAttendance ? (
              <button
                type="button"
                onClick={onClockIn}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <LogIn className="h-4 w-4" />
                Clock In Now
              </button>
            ) : !myTodayAttendance.checkOutTime ? (
              <button
                type="button"
                onClick={() => onClockOut(myTodayAttendance.id)}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
              >
                <LogOut className="h-4 w-4" />
                Clock Out
              </button>
            ) : (
              <span className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Shift Completed
              </span>
            )
          ) : (
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              Account inactive — Clock-in disabled
            </span>
          )}
        </div>
      </div>

      {/* Department Shift Roster & Grace Period Panel */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setRosterOpen((prev) => !prev)}
          aria-expanded={rosterOpen}
          className="flex w-full flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-700 dark:text-indigo-400" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Department Shift Roster &amp; Grace Period
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {isSuperAdmin
                  ? 'Configure start/end shift times and grace periods per department (auto-tags On Time, Late, Early Out)'
                  : `Your ${myShift.department} shift: ${formatTime12hFromHHMM(myShift.startTime)} – ${formatTime12hFromHHMM(myShift.endTime)} (${myShift.graceMinutes}m grace)`}
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <span>{rosterOpen ? 'Hide Roster' : isSuperAdmin ? 'Configure Shifts' : 'View Roster'}</span>
            {rosterOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </span>
        </button>

        {rosterOpen && (
          <div className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Object.values(draftRosters).map((cfg) => (
                <div
                  key={cfg.department}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {cfg.department}
                    </span>
                    <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {formatTime12hFromHHMM(cfg.startTime)} – {formatTime12hFromHHMM(cfg.endTime)}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Start
                      </label>
                      <input
                        type="time"
                        disabled={!isSuperAdmin}
                        value={cfg.startTime}
                        onChange={(e) =>
                          setDraftRosters((prev) => ({
                            ...prev,
                            [cfg.department]: { ...cfg, startTime: e.target.value || '09:00' },
                          }))
                        }
                        className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs text-slate-900 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        End
                      </label>
                      <input
                        type="time"
                        disabled={!isSuperAdmin}
                        value={cfg.endTime}
                        onChange={(e) =>
                          setDraftRosters((prev) => ({
                            ...prev,
                            [cfg.department]: { ...cfg, endTime: e.target.value || '17:00' },
                          }))
                        }
                        className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs text-slate-900 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Grace (m)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        disabled={!isSuperAdmin}
                        value={cfg.graceMinutes}
                        onChange={(e) => {
                          const num = Math.max(0, Math.min(120, Number(e.target.value) || 0));
                          setDraftRosters((prev) => ({
                            ...prev,
                            [cfg.department]: { ...cfg, graceMinutes: num },
                          }));
                        }}
                        className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs text-slate-900 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {isSuperAdmin && onSaveShiftRosters && (
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                {rosterSavedNotice && (
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Shift roster updated!
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSaveShiftRosters(normalizeShiftRosters(draftRosters, departments));
                    setRosterSavedNotice(true);
                    window.setTimeout(() => setRosterSavedNotice(false), 3000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Shift Roster</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isAdmin ? 'Team Punctuality Score' : 'My Punctuality Score'}
            </span>
            <Gauge className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {(isAdmin ? teamPunctuality : myPunctuality).score}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {(isAdmin ? teamPunctuality : myPunctuality).totalCount === 0
              ? 'No logs yet (100% baseline)'
              : `${(isAdmin ? teamPunctuality : myPunctuality).onTimeCount}/${(isAdmin ? teamPunctuality : myPunctuality).totalCount} on-time · ${(isAdmin ? teamPunctuality : myPunctuality).earlyOutCount} early out`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Staff Checked In Today</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {metrics.presentTodayCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Recorded on {today}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Leave Approvals</span>
            <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {metrics.pendingCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Awaiting Admin / manager sign-off</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Approved Time-Off</span>
            <CalendarCheck2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {metrics.approvedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Cleared leave applications</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Team On Leave Today</span>
            <FileCheck2 className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {metrics.onLeaveTodayCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Approved absence window today</p>
        </div>
      </div>

      {/* Automated Attendance & Punctuality Summary Reports */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-900 px-4 py-4 text-white sm:px-6 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold">
              Attendance &amp; Punctuality Summary
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              {isAdmin
                ? 'Automated per-employee total working hours, late check-ins, early outs, punctuality %, and leave status'
                : 'Your verified working hours, punctuality percentage, and leave status across the selected date window'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs">
              <span className="text-[10px] font-semibold text-slate-300">From</span>
              <input
                type="date"
                aria-label="Summary start date"
                value={summaryStartDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setSummaryStartDate(next);
                  if (summaryEndDate && next && summaryEndDate < next) {
                    setSummaryEndDate(next);
                  }
                }}
                className="bg-transparent font-mono text-xs text-white [color-scheme:dark] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs">
              <span className="text-[10px] font-semibold text-slate-300">To</span>
              <input
                type="date"
                aria-label="Summary end date"
                min={summaryStartDate}
                value={summaryEndDate}
                onChange={(e) => setSummaryEndDate(e.target.value)}
                className="bg-transparent font-mono text-xs text-white [color-scheme:dark] focus:outline-none"
              />
            </div>
            {isAdmin && (
              <select
                aria-label="Filter summary by department"
                value={summaryDept}
                onChange={(e) => setSummaryDept(e.target.value)}
                className="h-8 rounded-lg border border-white/20 bg-slate-800 px-2.5 text-xs font-medium text-white [color-scheme:dark] focus:outline-none"
              >
                <option value="All" className="bg-slate-900 text-white">
                  All Departments
                </option>
                {departments.map((dept) => (
                  <option key={dept} value={dept} className="bg-slate-900 text-white">
                    {dept}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() =>
                exportAttendanceSummaryCsv({
                  companyName: 'NexOps Enterprise Hub',
                  startDate: summaryStartDate,
                  endDate: summaryEndDate,
                  department: isAdmin
                    ? summaryDept === 'All'
                      ? 'All Departments'
                      : summaryDept
                    : currentUser.department,
                  preparedBy: `${currentUser.name} (${currentUser.employeeId})`,
                  rows: attendanceSummaryRows,
                })
              }
              disabled={attendanceSummaryRows.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            {onOpenAttendancePrintModal && (
              <button
                type="button"
                onClick={() =>
                  onOpenAttendancePrintModal({
                    startDate: summaryStartDate,
                    endDate: summaryEndDate,
                    department: isAdmin ? summaryDept : currentUser.department,
                    rows: attendanceSummaryRows,
                  })
                }
                disabled={attendanceSummaryRows.length === 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-50"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Summary</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3 sm:grid-cols-5 sm:px-6 dark:border-slate-800 dark:bg-slate-950/60">
          <div>
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Employees</p>
            <p className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
              {summaryTotals.staffCount}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Total Hours</p>
            <p className="font-mono text-sm font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
              {summaryTotals.totalHours.toFixed(2)}h
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Late Check-Ins</p>
            <p className="font-mono text-sm font-bold text-amber-700 tabular-nums dark:text-amber-400">
              {summaryTotals.totalLate}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Early Outs</p>
            <p className="font-mono text-sm font-bold text-rose-700 tabular-nums dark:text-rose-400">
              {summaryTotals.totalEarlyOut}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Avg Punctuality</p>
            <p className="font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
              {summaryTotals.avgPunctuality}%
            </p>
          </div>
        </div>

        {attendanceSummaryRows.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No attendance or team records matched the selected date range and department filter.
          </div>
        ) : (
          <>
            {/* Tablet / Desktop Summary Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="py-2.5 pr-3 pl-6">Employee</th>
                    <th className="px-3 py-2.5">Department</th>
                    <th className="px-3 py-2.5">Present Days</th>
                    <th className="px-3 py-2.5">Total Working Hours</th>
                    <th className="px-3 py-2.5">Late Count</th>
                    <th className="px-3 py-2.5">Early Out Count</th>
                    <th className="px-3 py-2.5">Punctuality %</th>
                    <th className="py-2.5 pr-6 pl-3 text-right">Leave Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attendanceSummaryRows.map((row) => (
                    <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-3 pl-6">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{row.name}</p>
                        <p className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                          {row.employeeId}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{row.department}</td>
                      <td className="px-3 py-3 font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                        {row.presentDays}
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
                        {row.totalHours.toFixed(2)} hrs
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                        {row.lateCount}
                      </td>
                      <td className="px-3 py-3 font-mono font-semibold text-rose-700 tabular-nums dark:text-rose-400">
                        {row.earlyOutCount}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                            row.punctualityScore >= 90
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : row.punctualityScore >= 70
                                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
                          }`}
                        >
                          {row.punctualityScore}%
                        </span>
                      </td>
                      <td className="py-3 pr-6 pl-3 text-right">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            row.leaveStatus.startsWith('On Leave')
                              ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300'
                              : row.leaveStatus.includes('Pending') || row.leaveStatus.includes('Review')
                                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {row.leaveStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Stack (Zero Overflow) */}
            <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
              {attendanceSummaryRows.map((row) => (
                <div key={row.key} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {row.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.employeeId} · {row.department}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                        row.punctualityScore >= 90
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : row.punctualityScore >= 70
                            ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
                      }`}
                    >
                      {row.punctualityScore}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-[11px] dark:border-slate-800 dark:bg-slate-950/60">
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Hours ({row.presentDays}d)</p>
                      <p className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                        {row.totalHours.toFixed(1)}h
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Late</p>
                      <p className="font-mono font-bold text-amber-700 dark:text-amber-400">
                        {row.lateCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Early Out</p>
                      <p className="font-mono font-bold text-rose-700 dark:text-rose-400">
                        {row.earlyOutCount}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Leave Status: <span className="font-semibold">{row.leaveStatus}</span>
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Staff Attendance Logs Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {isAdmin ? 'All Staff Attendance Logs' : 'My Attendance History'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isAdmin
                ? 'Company-wide daily clock-in, clock-out & total working hours across all staff members'
                : 'Your daily clock-in, clock-out & verified working hours'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[180px]">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="search"
                value={attendanceSearch}
                onChange={(e) => setAttendanceSearch(e.target.value)}
                placeholder="Search staff or dept..."
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pr-2.5 pl-8 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
              />
            </div>
            <input
              type="date"
              aria-label="Filter attendance by date"
              value={attendanceDateFilter}
              onChange={(e) => setAttendanceDateFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            />
            {attendanceDateFilter && (
              <button
                type="button"
                onClick={() => setAttendanceDateFilter('')}
                className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                All Dates
              </button>
            )}
            <button
              type="button"
              onClick={() => exportAttendanceLogsCsv(visibleAttendanceLogs)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Export CSV
            </button>
          </div>
        </div>

        {visibleAttendanceLogs.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <Clock className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
            <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">No attendance logs recorded</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Use &ldquo;Clock In Now&rdquo; at the start of the workday to record check-in time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="py-2.5 pr-3 pl-6">Date</th>
                  <th className="px-3 py-2.5">Staff Member</th>
                  <th className="px-3 py-2.5">Department</th>
                  <th className="px-3 py-2.5">Check-In</th>
                  <th className="px-3 py-2.5">Check-Out</th>
                  <th className="px-3 py-2.5">Working Hours</th>
                  <th className="px-3 py-2.5">Punctuality</th>
                  <th className="py-2.5 pr-6 pl-3 text-right">Shift Tags &amp; Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleAttendanceLogs.map((log) => {
                  const deptShift = getShiftForDepartment(log.department, normalizedRosters);
                  const tags = evaluateAttendanceTags(log, deptShift);
                  const empKey = (log.userEmail || log.userId || log.userName).trim().toLowerCase();
                  const empStats = employeePunctualityMap.get(empKey);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                      <td className="py-3 pr-3 pl-6 font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap dark:text-slate-200">
                        {log.attendanceDate}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{log.userName}</p>
                        <p className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                          {log.employeeId} · {log.userEmail}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-400">
                        <p>{log.department}</p>
                        <p className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                          {formatTime12hFromHHMM(tags.shiftStartTime)} – {formatTime12hFromHHMM(tags.shiftEndTime)}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-800 tabular-nums whitespace-nowrap dark:text-slate-200">
                        {formatDateTime(log.checkInTime)}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                        {log.checkOutTime ? formatDateTime(log.checkOutTime) : 'Active Shift'}
                      </td>
                      <td className="px-3 py-3 font-mono font-bold text-indigo-700 tabular-nums whitespace-nowrap dark:text-indigo-400">
                        {typeof log.totalHours === 'number' ? `${log.totalHours.toFixed(2)} hrs` : '—'}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {empStats ? (
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                              empStats.score >= 90
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : empStats.score >= 70
                                  ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
                                  : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
                            }`}
                          >
                            {empStats.score}%
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 pr-6 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <span
                            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              tags.checkInTag === 'On Time'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
                            }`}
                          >
                            {tags.checkInTag}
                          </span>
                          {tags.checkOutTag && (
                            <span
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                tags.checkOutTag === 'Early Out'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {tags.checkOutTag === 'Early Out' ? 'Early Out' : 'Full Shift'}
                            </span>
                          )}
                          {getAttendanceStatusBadge(log.status)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Filter & Action Toolbar for Leaves */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full min-w-0 flex-1 sm:min-w-[220px] sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search leave ID, employee, type..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
            />
          </div>

          <select
            aria-label="Filter by leave status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as LeaveStatus | 'All')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">All Statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Pending">Pending Review</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value as Department | 'All')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors ${
            canSubmitLeave
              ? 'bg-indigo-600 text-white hover:bg-indigo-700'
              : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Request Leave</span>
        </button>
      </div>

      {/* Leaves Registry Table (Collapsible, hidden by default) */}
      <section
        aria-labelledby="leave-queue-heading"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-6 py-4 ${
            leaveQueueExpanded ? 'border-b border-slate-200 dark:border-slate-800' : ''
          }`}
        >
          <div className="min-w-0">
            <h2
              id="leave-queue-heading"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Leave &amp; Time-Off Approval Queue
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Showing {filteredLeaves.length} of {scopedLeaves.length} leave records ·{' '}
              {canApproveLeaves
                ? 'Submitted → Under Review → Approved / Rejected workflow'
                : 'Synced to Supabase leave_requests'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!canApproveLeaves && (
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {isViewer
                  ? 'Viewer (Read-Only) — Leave submissions restricted'
                  : 'Editor — Can submit leaves; Super Admin handles final approval'}
              </span>
            )}
            <button
              type="button"
              id="leave-queue-toggle"
              aria-expanded={leaveQueueExpanded}
              aria-controls="leave-queue-panel"
              onClick={() => setLeaveQueueExpanded((prev) => !prev)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
            >
              <span>{leaveQueueExpanded ? 'Hide Queue' : 'Show Queue'}</span>
              <ChevronDown
                aria-hidden="true"
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  leaveQueueExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {leaveQueueExpanded && (
          <div id="leave-queue-panel" aria-labelledby="leave-queue-toggle">
            {filteredLeaves.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <CalendarClock className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">No leave requests match</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Adjust your filters or submit a new Casual, Sick, or Annual leave request.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="py-3 pr-3 pl-6">Leave Code</th>
                  <th className="px-3 py-3">Employee &amp; Dept</th>
                  <th className="px-3 py-3">Type &amp; Window</th>
                  <th className="px-3 py-3">Handover &amp; Reason</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="py-3 pr-6 pl-3 text-right">Approvals</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLeaves.map((leave) => {
                  const isOpenLeave = isLeavePendingStatus(leave.status);
                  const visibleRejectionText =
                    leave.status === 'Rejected' ? leave.rejectionReason || leave.reviewerNotes : undefined;
                  return (
                    <tr key={leave.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                      <td className="py-3.5 pr-3 pl-6 align-top">
                        <span className="font-mono text-xs font-bold text-indigo-700 tabular-nums whitespace-nowrap dark:text-indigo-400">
                          {leave.code}
                        </span>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                          {leave.employeeId}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{leave.employeeName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{leave.department}</p>
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <span className="inline-block rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {leave.leaveType}
                        </span>
                        <p className="mt-1 font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap dark:text-slate-300">
                          {formatShortDate(leave.startDate)} → {formatShortDate(leave.endDate)}
                        </p>
                        <p className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                          {leave.totalDays} day{leave.totalDays === 1 ? '' : 's'}
                        </p>
                      </td>
                      <td className="max-w-xs px-3 py-3.5 align-top">
                        <p className="text-xs text-slate-700 dark:text-slate-300">{leave.reason}</p>
                        {leave.backupDelegateName && (
                          <p className="mt-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-400">
                            Backup Coverage: {leave.backupDelegateName}
                          </p>
                        )}
                        {visibleRejectionText && (
                          <div className="mt-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                            <p className="font-bold">
                              Rejection Reason
                              {leave.reviewerName ? ` · ${leave.reviewerName}` : ''}
                            </p>
                            <p className="mt-0.5">{visibleRejectionText}</p>
                          </div>
                        )}
                        {!visibleRejectionText && leave.reviewerNotes && (
                          <p className="mt-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <span className="font-semibold">{leave.reviewerName || 'Reviewer'}:</span>{' '}
                            {leave.reviewerNotes}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 align-top whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {getStatusBadge(leave.status)}
                          <DeadlineStatusBadge
                            dueDate={leave.startDate}
                            completed={!isOpenLeave}
                            completedLabel={leave.status}
                            slaBreached={isLeavePendingOver24h(leave, nowTick.getTime())}
                            compact
                          />
                        </div>
                        {leave.reviewerName && !isOpenLeave && (
                          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                            By {leave.reviewerName}
                            {leave.reviewedAt ? ` · ${formatDateTime(leave.reviewedAt)}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-6 pl-3 text-right align-top whitespace-nowrap">
                        {isOpenLeave && canApproveLeaves ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {leave.status !== 'Under Review' && (
                              <button
                                type="button"
                                onClick={() => onDecisionLeave(leave.id, 'Under Review')}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300"
                              >
                                <Clock className="h-3.5 w-3.5" />
                                Review
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDecisionLeave(leave.id, 'Approved')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDecisionNotes('');
                                setDecisionError(null);
                                setDecisionTarget({ leave, decision: 'Rejected' });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                            {isOpenLeave ? 'Awaiting Super Admin Review' : 'Decision Logged'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Request Leave Modal */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-label="Request Leave"
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Request Leave
                </h3>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  Submitting as {currentUser.name} ({currentUser.employeeId} · {currentUser.department})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                aria-label="Close modal"
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Leave Type <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {LEAVE_TYPES.map((lt) => (
                      <option key={lt} value={lt}>
                        {lt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Backup / Handover Delegate
                  </label>
                  <select
                    value={backupDelegateName}
                    onChange={(e) => setBackupDelegateName(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">No backup assigned</option>
                    {delegateCandidates.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} ({m.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Start Date <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (endDate < e.target.value) setEndDate(e.target.value);
                      setFormError(null);
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    End Date <span className="text-rose-600 dark:text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={startDate}
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setFormError(null);
                    }}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-200">
                Requested Duration:{' '}
                <span className="font-mono font-bold tabular-nums">
                  {computedDays} calendar day{computedDays === 1 ? '' : 's'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Reason &amp; Operational Handover Plan <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="Describe coverage details and reason for leave..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Submit Leave Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Optional Written Remarks Leave Decision Modal */}
      {decisionTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-label="Leave Approval Decision"
        >
          <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Decision Notes · {decisionTarget.leave.code}
                </h3>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {decisionTarget.leave.employeeName} · {decisionTarget.leave.leaveType} (
                  {decisionTarget.leave.totalDays}d)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDecisionTarget(null)}
                aria-label="Close decision modal"
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleDecisionSubmit} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {decisionError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {decisionError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Decision Action
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(['Approved', 'Rejected'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setDecisionError(null);
                        setDecisionTarget((prev) => (prev ? { ...prev, decision: opt } : prev));
                      }}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                        decisionTarget.decision === opt
                          ? opt === 'Approved'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-500/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500/70 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {decisionTarget.decision === 'Rejected'
                    ? 'Mandatory Rejection Reason'
                    : 'Reviewer Decision Remarks'}{' '}
                  {decisionTarget.decision === 'Rejected' && (
                    <span className="text-rose-600 dark:text-rose-400">*</span>
                  )}
                </label>
                <textarea
                  rows={3}
                  required={decisionTarget.decision === 'Rejected'}
                  value={decisionNotes}
                  onChange={(e) => {
                    setDecisionNotes(e.target.value);
                    setDecisionError(null);
                  }}
                  placeholder={
                    decisionTarget.decision === 'Approved'
                      ? 'Optional approval confirmation or handover note...'
                      : 'Specify operational conflict or reason for rejection (min 3 characters)...'
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setDecisionTarget(null);
                    setDecisionError(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                    decisionTarget.decision === 'Approved'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  Confirm {decisionTarget.decision}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

