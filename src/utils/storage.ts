import { DEFAULT_PERMISSION_MATRIX, DEFAULT_TEAM_POLLS } from '../data/seedData';
import {
  ApprovalStatus,
  AttendanceLog,
  AuditEvent,
  CalendarEvent,
  CompanyAnnouncement,
  CompanyAsset,
  CorporateMailMessage,
  CorporateThemeCombo,
  CurrencyCode,
  DEFAULT_FOCUS_MODE,
  DEFAULT_SHIFT_CONFIG,
  DEFAULT_SLA_POLICY,
  DEFAULT_USER_PREFERENCES,
  DbAccessRole,
  DepartmentShiftConfig,
  DocumentVaultFolder,
  DocumentVaultItem,
  FocusModeState,
  FocusSnoozeDuration,
  FontStyleOption,
  LeaveRequest,
  LeaveStatus,
  MeetingActionItem,
  MeetingActionStatus,
  MeetingMinute,
  NavSection,
  NexOpsState,
  OperationalRequest,
  PendingEditorChange,
  PermissionKey,
  PermissionMatrix,
  Priority,
  QuickBookmark,
  RecycleBinItem,
  RequestStatus,
  Role,
  SlaPolicyConfig,
  SopDocument,
  TeamChatMessage,
  TeamMember,
  TeamPoll,
  TemperatureUnit,
  TextScaleOption,
  ThemePreference,
  TripRequest,
  TripStatus,
  TripType,
  UserPreferences,
  WorkspaceEmailLog,
  WorkspaceToolType,
} from '../types/nexops';

export const SUPER_ADMIN_EMAIL = 'hassanzaka018@gmail.com';
export const SUPER_ADMIN_EMPLOYEE_ID = 'Employee 1';
export const LEGACY_DOWNGRADED_VIEWER_EMAILS = [
  'ghangster777@gmail.com',
  'asim.zaka@mmpakistan.com',
] as const;

export function isSuperAdminEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function isMaintenanceAdminEmail(email?: string | null): boolean {
  const clean = (email ?? '').trim().toLowerCase();
  if (!clean) return false;
  if (isSuperAdminEmail(clean)) return true;
  const envAdminsRaw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_NEXOPS_ADMIN_EMAILS as string | undefined) ?? ''
      : '';
  return envAdminsRaw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(clean);
}

export function isSuperAdminEmployeeId(employeeId?: string | null): boolean {
  return (employeeId ?? '').trim().toUpperCase() === 'EMPLOYEE 1';
}

export function isLegacyDowngradedViewerEmail(email?: string | null): boolean {
  const clean = (email ?? '').trim().toLowerCase();
  return LEGACY_DOWNGRADED_VIEWER_EMAILS.includes(
    clean as (typeof LEGACY_DOWNGRADED_VIEWER_EMAILS)[number],
  );
}

export function normalizeRole(raw: unknown): Role {
  if (typeof raw !== 'string') return 'Viewer';
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'admin' || cleaned === 'super admin' || cleaned === 'super_admin') {
    return 'Admin';
  }
  if (
    cleaned === 'editor' ||
    cleaned === 'manager / qa reviewer' ||
    cleaned === 'manager' ||
    cleaned === 'qa reviewer'
  ) {
    return 'Editor';
  }
  if (
    cleaned === 'viewer' ||
    cleaned === 'staff / contributor' ||
    cleaned === 'staff' ||
    cleaned === 'contributor'
  ) {
    return 'Viewer';
  }
  return 'Viewer';
}

export function toDbRole(role: Role): DbAccessRole {
  switch (role) {
    case 'Admin':
      return 'admin';
    case 'Editor':
      return 'editor';
    default:
      return 'viewer';
  }
}

export function fromDbRole(raw: unknown): Role {
  return normalizeRole(raw);
}

export function normalizeApprovalStatus(raw: unknown, email?: string | null): ApprovalStatus {
  if (isSuperAdminEmail(email)) return 'approved';
  if (typeof raw !== 'string') return 'pending';
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'approved' || cleaned === 'active') return 'approved';
  if (cleaned === 'rejected' || cleaned === 'declined') return 'rejected';
  if (cleaned === 'deactivated' || cleaned === 'inactive') return 'deactivated';
  return 'pending';
}

export function generateNextRequestId(requests: OperationalRequest[]): string {
  const year = 2026;
  const maxNum = requests.reduce((max, req) => {
    const match = req.id.match(/^REQ-\d{4}-(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      return num > max ? num : max;
    }
    return max;
  }, 0);
  const nextNum = String(maxNum + 1).padStart(3, '0');
  return `REQ-${year}-${nextNum}`;
}

export function getTodayDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSlaWindowHours(
  priority: Priority,
  slaPolicy: SlaPolicyConfig = DEFAULT_SLA_POLICY,
): number {
  switch (priority) {
    case 'Urgent':
      return Math.max(1, slaPolicy.urgentHours || DEFAULT_SLA_POLICY.urgentHours);
    case 'High':
      return Math.max(1, slaPolicy.highHours || DEFAULT_SLA_POLICY.highHours);
    case 'Medium':
      return Math.max(1, slaPolicy.mediumHours || DEFAULT_SLA_POLICY.mediumHours);
    case 'Low':
    default:
      return Math.max(1, slaPolicy.lowHours || DEFAULT_SLA_POLICY.lowHours);
  }
}

export interface RequestSlaStatus {
  state: 'on_track' | 'approaching' | 'breached' | 'completed';
  label: string;
  tone: 'emerald' | 'amber' | 'red' | 'neutral';
  breached: boolean;
  approaching: boolean;
  slaHours: number;
  deadlineMs: number;
  remainingMs: number;
  overdueHours: number;
  metSla?: boolean;
}

export function getRequestSlaStatus(
  req: Pick<
    OperationalRequest,
    'createdAt' | 'dueDate' | 'priority' | 'status' | 'updatedAt' | 'stage1Approval' | 'stage2Approval'
  >,
  slaPolicy: SlaPolicyConfig = DEFAULT_SLA_POLICY,
  nowMs: number = Date.now(),
): RequestSlaStatus {
  const slaHours = getSlaWindowHours(req.priority, slaPolicy);
  const createdParsed = req.createdAt ? new Date(req.createdAt).getTime() : NaN;
  const dueStartParsed = req.dueDate ? new Date(`${req.dueDate}T00:00:00`).getTime() : NaN;
  const baseCreatedMs = !Number.isNaN(createdParsed)
    ? createdParsed
    : !Number.isNaN(dueStartParsed)
      ? dueStartParsed
      : nowMs;
  const slaDeadlineMs = baseCreatedMs + slaHours * 3600_000;
  const dueEndMs = req.dueDate ? new Date(`${req.dueDate}T23:59:59`).getTime() : NaN;
  const todayStr = getTodayDateString();
  const isPastDueDate = Boolean(req.dueDate && req.dueDate < todayStr);
  const effectiveDeadlineMs =
    isPastDueDate && !Number.isNaN(dueEndMs)
      ? Math.min(slaDeadlineMs, dueEndMs)
      : slaDeadlineMs;

  if (req.status === 'Approved') {
    const completedIso =
      req.stage2Approval?.timestamp ||
      req.stage1Approval?.timestamp ||
      req.updatedAt ||
      req.createdAt;
    const completedMs = completedIso ? new Date(completedIso).getTime() : NaN;
    const metSla = !Number.isNaN(completedMs) ? completedMs <= slaDeadlineMs : true;
    return {
      state: 'completed',
      label: metSla ? 'SLA Met' : 'Approved (Past SLA)',
      tone: 'neutral',
      breached: false,
      approaching: false,
      slaHours,
      deadlineMs: effectiveDeadlineMs,
      remainingMs: 0,
      overdueHours: 0,
      metSla,
    };
  }

  if (req.status === 'Rejected') {
    return {
      state: 'completed',
      label: 'Closed',
      tone: 'neutral',
      breached: false,
      approaching: false,
      slaHours,
      deadlineMs: effectiveDeadlineMs,
      remainingMs: 0,
      overdueHours: 0,
    };
  }

  const remainingMs = effectiveDeadlineMs - nowMs;

  if (remainingMs <= 0 || isPastDueDate) {
    const overdueMs = Math.max(60_000, nowMs - effectiveDeadlineMs);
    const overdueHours = Math.max(1, Math.round(overdueMs / 3600_000));
    const label =
      overdueMs < 3600_000
        ? `SLA Breached (+${Math.max(1, Math.ceil(overdueMs / 60_000))}m overdue)`
        : `SLA Breached (+${overdueHours}h overdue)`;
    return {
      state: 'breached',
      label,
      tone: 'red',
      breached: true,
      approaching: false,
      slaHours,
      deadlineMs: effectiveDeadlineMs,
      remainingMs,
      overdueHours,
    };
  }

  const totalWindowMs = slaHours * 3600_000;
  const remainingRatio = remainingMs / totalWindowMs;
  const timeLeftLabel =
    remainingMs < 3600_000
      ? `${Math.max(1, Math.ceil(remainingMs / 60_000))}m`
      : `${Math.max(1, Math.round(remainingMs / 3600_000))}h`;

  if (remainingRatio < 0.25) {
    return {
      state: 'approaching',
      label: `SLA: ${timeLeftLabel} left`,
      tone: 'amber',
      breached: false,
      approaching: true,
      slaHours,
      deadlineMs: effectiveDeadlineMs,
      remainingMs,
      overdueHours: 0,
    };
  }

  return {
    state: 'on_track',
    label: `SLA: ${timeLeftLabel} left`,
    tone: 'emerald',
    breached: false,
    approaching: false,
    slaHours,
    deadlineMs: effectiveDeadlineMs,
    remainingMs,
    overdueHours: 0,
  };
}

export function isRequestOverdue(
  req: OperationalRequest,
  slaPolicy: SlaPolicyConfig = DEFAULT_SLA_POLICY,
  nowMs: number = Date.now(),
): boolean {
  if (req.status === 'Approved' || req.status === 'Rejected') {
    return false;
  }
  return getRequestSlaStatus(req, slaPolicy, nowMs).breached;
}

export function isRequestPendingOver24h(
  req: OperationalRequest,
  nowMs: number = Date.now(),
): boolean {
  if (req.status === 'Approved' || req.status === 'Rejected') {
    return false;
  }
  const createdMs = new Date(req.createdAt).getTime();
  if (Number.isNaN(createdMs)) return false;
  return nowMs - createdMs >= 24 * 3600_000;
}

export function getApprovalTurnaroundHours(req: OperationalRequest): number | null {
  if (req.status !== 'Approved') return null;
  const startMs = new Date(req.createdAt).getTime();
  const endIso =
    req.stage2Approval?.timestamp || req.stage1Approval?.timestamp || req.updatedAt;
  const endMs = endIso ? new Date(endIso).getTime() : NaN;
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return null;
  return (endMs - startMs) / 3600_000;
}

export function formatTurnaroundDuration(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return '—';
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `${mins} min${mins === 1 ? '' : 's'}`;
  }
  return `${hours.toFixed(1)} hrs`;
}

export function getOverdueDays(dueDate: string): number {
  const today = new Date(`${getTodayDateString()}T00:00:00`);
  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(today.getTime()) || Number.isNaN(due.getTime())) return 0;
  const diffMs = today.getTime() - due.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export interface SlaCountdownInfo {
  label: string;
  tone: 'emerald' | 'slate' | 'amber' | 'red' | 'neutral';
  breached: boolean;
}

export function getSlaCountdown(
  dueDate: string,
  status: RequestStatus,
  nowMs: number = Date.now(),
  createdAt?: string,
  priority?: Priority,
  slaPolicy?: SlaPolicyConfig,
): SlaCountdownInfo {
  if (createdAt && priority) {
    const res = getRequestSlaStatus(
      {
        createdAt,
        dueDate,
        priority,
        status,
        updatedAt: createdAt,
      },
      slaPolicy,
      nowMs,
    );
    return {
      label: res.label,
      tone: res.tone,
      breached: res.breached,
    };
  }

  if (status === 'Approved') {
    return { label: 'SLA Met', tone: 'neutral', breached: false };
  }
  if (status === 'Rejected') {
    return { label: 'Closed', tone: 'neutral', breached: false };
  }
  if (!dueDate) {
    return { label: 'No SLA', tone: 'neutral', breached: false };
  }

  const todayStr = getTodayDateString();
  if (dueDate < todayStr) {
    const dueEndMs = new Date(`${dueDate}T23:59:59`).getTime();
    const overdueHours = !Number.isNaN(dueEndMs)
      ? Math.max(1, Math.round((nowMs - dueEndMs) / 3600_000))
      : Math.max(1, getOverdueDays(dueDate) * 24);
    return {
      label: `SLA Breached (+${overdueHours}h overdue)`,
      tone: 'red',
      breached: true,
    };
  }

  const dueEndMs = new Date(`${dueDate}T23:59:59`).getTime();
  if (Number.isNaN(dueEndMs)) {
    return { label: dueDate, tone: 'slate', breached: false };
  }

  const diffMs = Math.max(0, dueEndMs - nowMs);
  const hoursLeft = Math.max(1, Math.round(diffMs / 3600_000));
  if (dueDate === todayStr || hoursLeft <= 6) {
    return {
      label: `SLA: ${hoursLeft}h left`,
      tone: 'amber',
      breached: false,
    };
  }

  return {
    label: `SLA: ${hoursLeft}h left`,
    tone: 'emerald',
    breached: false,
  };
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatShortDate(dateStr: string): string {
  const date = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

export type TimeOfDayPeriod = 'morning' | 'afternoon' | 'evening';

export interface TimeOfDayGreeting {
  period: TimeOfDayPeriod;
  salutation: 'Good Morning' | 'Good Afternoon' | 'Good Evening';
  fullText: string;
}

export function getTimeOfDayGreeting(
  userName: string,
  now: Date = new Date(),
): TimeOfDayGreeting {
  const hours = now.getHours();
  let period: TimeOfDayPeriod;
  let salutation: TimeOfDayGreeting['salutation'];

  if (hours >= 5 && hours < 12) {
    period = 'morning';
    salutation = 'Good Morning';
  } else if (hours >= 12 && hours < 17) {
    period = 'afternoon';
    salutation = 'Good Afternoon';
  } else {
    period = 'evening';
    salutation = 'Good Evening';
  }

  const cleanName = (userName || 'Team Member').trim() || 'Team Member';
  return {
    period,
    salutation,
    fullText: `Hello, ${cleanName} — ${salutation}`,
  };
}

export interface PresenceStatusInfo {
  isOnline: boolean;
  hasActivity: boolean;
  label: string;
  exactTitle: string;
}

export function resolveLivePresenceOverride(
  member?: { id?: string; email?: string | null } | null,
  onlinePresenceKeys?: Set<string>,
  recentlyOfflineKeys?: Set<string>,
): boolean | undefined {
  if (!member) return undefined;
  const idKey = (member.id ?? '').trim();
  const emailKey = (member.email ?? '').trim().toLowerCase();

  if (
    onlinePresenceKeys &&
    ((idKey && onlinePresenceKeys.has(idKey)) || (emailKey && onlinePresenceKeys.has(emailKey)))
  ) {
    return true;
  }
  if (
    recentlyOfflineKeys &&
    ((idKey && recentlyOfflineKeys.has(idKey)) || (emailKey && recentlyOfflineKeys.has(emailKey)))
  ) {
    return false;
  }
  return undefined;
}

export function formatPresenceStatus(
  timestamp?: string | null,
  nowMs: number = Date.now(),
  livePresenceOverride?: boolean,
): PresenceStatusInfo {
  const raw = typeof timestamp === 'string' ? timestamp.trim() : '';
  const tsMs = raw ? new Date(raw).getTime() : NaN;
  const hasValidTs = Boolean(raw) && !Number.isNaN(tsMs);
  const formattedExact = hasValidTs ? formatDateTime(raw) : '';

  if (livePresenceOverride === true) {
    return {
      isOnline: true,
      hasActivity: true,
      label: 'Online',
      exactTitle: hasValidTs
        ? `Online now · Last heartbeat ${formattedExact}`
        : 'Online now (Live connection)',
    };
  }

  if (!hasValidTs) {
    if (livePresenceOverride === false) {
      return {
        isOnline: false,
        hasActivity: true,
        label: 'Active just now',
        exactTitle: 'Signed out / left just now',
      };
    }
    return {
      isOnline: false,
      hasActivity: false,
      label: 'Never active',
      exactTitle: 'No login activity recorded yet',
    };
  }

  const diffMs = Math.max(0, nowMs - tsMs);

  if (livePresenceOverride !== false && diffMs <= 25 * 1000) {
    return {
      isOnline: true,
      hasActivity: true,
      label: 'Online',
      exactTitle: `Online · Last heartbeat ${formattedExact}`,
    };
  }

  if (diffMs < 60 * 1000) {
    return {
      isOnline: false,
      hasActivity: true,
      label: 'Active just now',
      exactTitle: `Last active ${formattedExact}`,
    };
  }

  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) {
    return {
      isOnline: false,
      hasActivity: true,
      label: `Active ${mins} min${mins === 1 ? '' : 's'} ago`,
      exactTitle: `Last active ${formattedExact}`,
    };
  }

  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 24) {
    return {
      isOnline: false,
      hasActivity: true,
      label: `Active ${hours} hour${hours === 1 ? '' : 's'} ago`,
      exactTitle: `Last active ${formattedExact}`,
    };
  }

  const days = Math.floor(hours / 24);
  if (days === 1) {
    return {
      isOnline: false,
      hasActivity: true,
      label: 'Active yesterday',
      exactTitle: `Last active ${formattedExact}`,
    };
  }

  return {
    isOnline: false,
    hasActivity: true,
    label: `Active ${days} days ago`,
    exactTitle: `Last active ${formattedExact}`,
  };
}

// Reference FX rates per 1 USD for multi-currency enterprise rollups & threshold checks
export const FX_UNITS_PER_USD: Record<CurrencyCode, number> = {
  USD: 1,
  AED: 3.6725,
  PKR: 278.5,
};

export function toUsdEquivalent(amount: number, currency: CurrencyCode = 'USD'): number {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const rate = FX_UNITS_PER_USD[currency] || 1;
  return safeAmount / rate;
}

export function convertCurrency(
  amount: number,
  from: CurrencyCode = 'USD',
  to: CurrencyCode = 'USD',
): number {
  if (from === to) return amount;
  const usd = toUsdEquivalent(amount, from);
  return usd * (FX_UNITS_PER_USD[to] || 1);
}

export function formatCurrency(amount: number, currency: CurrencyCode = 'USD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: currency === 'PKR' ? 0 : 0,
  }).format(Math.round(safe));
  return `${currency} ${formatted}`;
}

export function getBudgetUtilizationPct(estimatedBudget: number, actualSpend: number): number {
  if (!Number.isFinite(estimatedBudget) || estimatedBudget <= 0) {
    return actualSpend > 0 ? 100 : 0;
  }
  return Math.round((Math.max(0, actualSpend) / estimatedBudget) * 100);
}

export type BudgetHealthTone = 'emerald' | 'amber' | 'rose';

export function getBudgetHealthTone(utilizationPct: number): BudgetHealthTone {
  if (utilizationPct > 100) return 'rose';
  if (utilizationPct >= 80) return 'amber';
  return 'emerald';
}

export function requiresTwoTierApproval(
  req: Pick<OperationalRequest, 'priority' | 'estimatedCost' | 'currency'>,
  budgetThresholdUsd: number = 5000,
): boolean {
  if (req.priority === 'High' || req.priority === 'Urgent') {
    return true;
  }
  const costUsd = toUsdEquivalent(req.estimatedCost ?? 0, req.currency ?? 'USD');
  return costUsd > budgetThresholdUsd;
}

export function resolveEffectiveReviewer(
  intendedName: string,
  members: TeamMember[],
): { assignedReviewer: string; delegatedFromReviewer?: string } {
  const cleanIntended = intendedName.trim();
  const isApprovedMember = (m: TeamMember) =>
    m.active && (isSuperAdminEmail(m.email) || (m.approvalStatus ?? 'approved') === 'approved');
  const target = members.find(
    (m) => m.name.toLowerCase() === cleanIntended.toLowerCase() && isApprovedMember(m),
  );
  if (!target) {
    // Fallback to first active approved non-OOO Admin if intended reviewer isn't found
    const fallback =
      members.find(
        (m) =>
          isApprovedMember(m) &&
          m.role === 'Admin' &&
          !m.outOfOffice,
      ) ??
      members.find((m) => isApprovedMember(m) && m.role === 'Admin');
    return {
      assignedReviewer: fallback?.name || cleanIntended || 'Operations Administrator',
    };
  }

  if (target.outOfOffice && target.delegateApproverId) {
    const delegate = members.find(
      (m) => m.id === target.delegateApproverId && m.active && m.id !== target.id,
    );
    if (delegate) {
      return {
        assignedReviewer: delegate.name,
        delegatedFromReviewer: target.name,
      };
    }
  }
  if (target.outOfOffice && target.delegateApproverName) {
    const delegateByName = members.find(
      (m) =>
        m.name.toLowerCase() === target.delegateApproverName!.toLowerCase() &&
        m.active &&
        m.id !== target.id,
    );
    if (delegateByName) {
      return {
        assignedReviewer: delegateByName.name,
        delegatedFromReviewer: target.name,
      };
    }
  }

  return { assignedReviewer: target.name };
}

export function exportAuditLogsCsv(logs: AuditEvent[]): void {
  const headers = [
    'Audit ID',
    'Timestamp (UTC)',
    'Actor Name',
    'Actor Email',
    'Actor Sign-Off Title',
    'Actor Role',
    'Action Type',
    'Target Request ID',
    'Details',
  ];
  const safeLogs = logs.filter((ev) => !isPrivateCommsAuditEvent(ev));
  const rows = safeLogs.map((log) => [
    escapeCsvCell(log.id),
    escapeCsvCell(log.timestamp),
    escapeCsvCell(log.actorName),
    escapeCsvCell(log.actorEmail ? maskEmailForLog(log.actorEmail) : ''),
    escapeCsvCell(log.actorSignOffTitle || log.actorRole),
    escapeCsvCell(log.actorRole),
    escapeCsvCell(log.actionType),
    escapeCsvCell(log.requestId),
    escapeCsvCell(maskSensitiveIdentifiers(log.details)),
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `nexops-audit-compliance-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  const raw = String(value ?? '');
  const trimmed = raw.trimStart();
  const safe =
    /^[=+@\t\r]/.test(trimmed) || (/^-/.test(trimmed) && !/^-\d+(?:\.\d+)?$/.test(trimmed))
      ? `'${raw}`
      : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportRequestsCsv(requests: OperationalRequest[]): void {
  const headers = [
    'Request ID',
    'Title',
    'Category',
    'Department',
    'Submitted By',
    'Assigned Reviewer',
    'Priority',
    'Status',
    'Due Date',
    'Currency',
    'Estimated Cost',
    'Actual Spend',
    'QA Verified',
    'QA Total',
    'Deliverable URL',
    'Description',
  ];

  const rows = requests.map((req) => {
    const verified = req.checklist.filter((c) => c.checked).length;
    return [
      escapeCsvCell(req.id),
      escapeCsvCell(req.title),
      escapeCsvCell(req.category),
      escapeCsvCell(req.department),
      escapeCsvCell(req.submittedBy),
      escapeCsvCell(req.assignedReviewer),
      escapeCsvCell(req.priority),
      escapeCsvCell(req.status),
      escapeCsvCell(req.dueDate),
      escapeCsvCell(req.currency ?? 'USD'),
      escapeCsvCell(String(req.estimatedCost ?? 0)),
      escapeCsvCell(String(req.actualSpend ?? 0)),
      escapeCsvCell(String(verified)),
      escapeCsvCell(String(req.checklist.length)),
      escapeCsvCell(req.deliverableUrl),
      escapeCsvCell(req.description),
    ];
  });

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `nexops-requests-export-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface DepartmentScorecardRow {
  department: string;
  totalRequests: number;
  approvedCount: number;
  approvalRatePct: number;
  overdueCount: number;
  avgChecklistPct: number;
  slaCompliancePct?: number;
  avgTurnaroundHours?: number | null;
  activeStaffCount?: number;
  attendanceTodayCount?: number;
  attendanceRatePct?: number;
}

export function exportDepartmentScorecardCsv(rows: DepartmentScorecardRow[]): void {
  const headers = [
    'Department',
    'Total Requests',
    'Approved Requests',
    'Approval Rate (%)',
    'SLA Compliance Rate (%)',
    'Avg Approval Turnaround',
    'Overdue / SLA Breached Count',
    'Active Staff',
    'Clocked In Today',
    'Attendance Rate (%)',
    'Avg QA Checklist Completion (%)',
  ];

  const csvRows = rows.map((row) => [
    escapeCsvCell(row.department),
    escapeCsvCell(String(row.totalRequests)),
    escapeCsvCell(String(row.approvedCount)),
    escapeCsvCell(`${row.approvalRatePct}%`),
    escapeCsvCell(
      row.slaCompliancePct !== undefined ? `${row.slaCompliancePct}%` : '—',
    ),
    escapeCsvCell(formatTurnaroundDuration(row.avgTurnaroundHours ?? null)),
    escapeCsvCell(String(row.overdueCount)),
    escapeCsvCell(String(row.activeStaffCount ?? 0)),
    escapeCsvCell(String(row.attendanceTodayCount ?? 0)),
    escapeCsvCell(
      row.attendanceRatePct !== undefined ? `${row.attendanceRatePct}%` : '—',
    ),
    escapeCsvCell(`${row.avgChecklistPct}%`),
  ]);

  const csvContent = [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `nexops-department-scorecard-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function isAssetAlert(asset: CompanyAsset): boolean {
  if (asset.status === 'Under Maintenance' || asset.condition === 'Needs Repair') {
    return true;
  }
  if (
    typeof asset.stockQuantity === 'number' &&
    typeof asset.minStockThreshold === 'number' &&
    asset.minStockThreshold > 0 &&
    asset.stockQuantity <= asset.minStockThreshold
  ) {
    return true;
  }
  return false;
}

export function exportAssetsCsv(assets: CompanyAsset[]): void {
  const headers = [
    'Asset Tag',
    'Item Name',
    'Category',
    'Assigned To',
    'Department',
    'Condition',
    'Status',
    'Stock Qty',
    'Serial / License Ref',
    'Location',
    'Last Updated',
  ];

  const rows = assets.map((asset) => [
    escapeCsvCell(asset.tag),
    escapeCsvCell(asset.name),
    escapeCsvCell(asset.category),
    escapeCsvCell(asset.assignedTo),
    escapeCsvCell(asset.department),
    escapeCsvCell(asset.condition),
    escapeCsvCell(asset.status),
    escapeCsvCell(String(asset.stockQuantity ?? 1)),
    escapeCsvCell(asset.serialNumber ?? ''),
    escapeCsvCell(asset.location ?? ''),
    escapeCsvCell(asset.updatedAt),
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `nexops-asset-ledger-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadSampleRequestsCsvTemplate(): void {
  const headers = [
    'title',
    'category',
    'department',
    'priority',
    'status',
    'dueDate',
    'submittedBy',
    'assignedReviewer',
    'deliverableUrl',
    'description',
    'checklist',
  ];

  const sampleRows = [
    [
      'Cloud IAM Key Rotation Verification',
      'Security & Infrastructure',
      'Engineering',
      'High',
      'Submitted',
      '2026-12-05',
      'Operations Staff',
      'Operations Reviewer',
      'https://intranet.company.example/sec/iam-rotation',
      'Validate automated KMS and IAM service credential rotation across production clusters with zero service disruption.',
      'Confirm zero hardcoded secrets;Verify dual-region replication;Attach automated penetration test report',
    ],
    [
      'Vendor SLA Renewal Audit Package',
      'Compliance & Audit',
      'Operations',
      'Medium',
      'Draft',
      '2026-12-12',
      'Operations Staff',
      'Operations Reviewer',
      'https://intranet.company.example/ops/vendor-sla',
      'Annual vendor SLA compliance and uptime guarantee verification prior to finance sign-off.',
      'Confirm 99.95% uptime SLA clause;Verify SOC 2 Type II attestation',
    ],
  ];

  const csvContent = [
    headers.join(','),
    ...sampleRows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')),
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'nexops-requests-import-template.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const cleanText = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

export interface NexOpsBackupEnvelope {
  schemaVersion: 'nexops-backup-v1';
  exportedAt: string;
  exportedBy: string;
  state: NexOpsState;
}

export function downloadSystemBackupJson(state: NexOpsState, exportedBy: string): void {
  const redactedState: NexOpsState = {
    ...state,
    corporateMails: [],
    chatMessages: [],
    workspaceEmails: [],
    globalAuditLogs: Array.isArray(state.globalAuditLogs)
      ? state.globalAuditLogs.filter((ev) => !isPrivateCommsAuditEvent(ev))
      : [],
  };

  const payload: NexOpsBackupEnvelope = {
    schemaVersion: 'nexops-backup-v1',
    exportedAt: new Date().toISOString(),
    exportedBy,
    state: redactedState,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `nexops-system-backup-${dateStamp}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const VALID_ROLES: Role[] = ['Admin', 'Editor', 'Viewer'];

const PERMISSION_KEYS: PermissionKey[] = [
  'create_requests',
  'approve_requests',
  'manage_projects',
  'manage_assets',
  'publish_sops',
  'approve_leaves',
  'manage_meetings',
  'publish_announcements',
  'manage_admin_settings',
];

export function normalizePermissionMatrix(raw: unknown): PermissionMatrix {
  const base = structuredClone(DEFAULT_PERMISSION_MATRIX);
  if (!raw || typeof raw !== 'object') return base;
  const candidate = raw as Record<string, Partial<Record<PermissionKey, unknown>> | undefined>;

  const adminEntry = candidate.Admin ?? candidate.admin;
  if (adminEntry && typeof adminEntry === 'object') {
    for (const key of PERMISSION_KEYS) {
      if (typeof adminEntry[key] === 'boolean') {
        base.Admin[key] = adminEntry[key] as boolean;
      }
    }
  }

  const editorEntry = candidate.Editor ?? candidate.editor ?? candidate['Manager / QA Reviewer'];
  if (editorEntry && typeof editorEntry === 'object') {
    for (const key of PERMISSION_KEYS) {
      if (typeof editorEntry[key] === 'boolean') {
        base.Editor[key] = editorEntry[key] as boolean;
      }
    }
  }

  // Enforce strict boundaries: Admin holds full operational controls; Editor has Maker-Checker content access; Viewer is read-only.
  base.Admin.manage_admin_settings = true;
  base.Editor.approve_requests = false;
  base.Editor.approve_leaves = false;
  base.Editor.publish_announcements = false;
  base.Editor.manage_admin_settings = false;
  for (const key of PERMISSION_KEYS) {
    base.Viewer[key] = false;
  }

  return base;
}

const EDITOR_BLOCKED_PERMISSIONS = new Set<PermissionKey>([
  'approve_requests',
  'approve_leaves',
  'publish_announcements',
  'manage_admin_settings',
]);

export function hasWorkspacePermission(
  role: Role,
  email: string | null | undefined,
  matrix: PermissionMatrix | undefined,
  key: PermissionKey,
): boolean {
  if (role === 'Viewer') return false;
  if (role === 'Admin') {
    if (key === 'manage_admin_settings') {
      return isSuperAdminEmail(email);
    }
    if (isSuperAdminEmail(email)) return true;
    const safeMatrix = matrix ?? DEFAULT_PERMISSION_MATRIX;
    return Boolean(safeMatrix.Admin?.[key] ?? true);
  }
  if (role === 'Editor') {
    if (EDITOR_BLOCKED_PERMISSIONS.has(key)) return false;
    const safeMatrix = matrix ?? DEFAULT_PERMISSION_MATRIX;
    return Boolean(safeMatrix.Editor?.[key] ?? DEFAULT_PERMISSION_MATRIX.Editor[key]);
  }
  return false;
}

export function isLeavePendingStatus(status: LeaveStatus): boolean {
  return status === 'Submitted' || status === 'Pending' || status === 'Under Review';
}

export function parseSystemBackupJson(rawText: string): NexOpsState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Could not parse workspace backup.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup payload must be a JSON object.');
  }

  const candidate =
    'state' in parsed && (parsed as { state?: unknown }).state
      ? (parsed as { state: unknown }).state
      : parsed;

  if (!candidate || typeof candidate !== 'object') {
    throw new Error('Backup JSON is missing workspace state.');
  }

  const rawState = candidate as Partial<NexOpsState>;
  if (!Array.isArray(rawState.requests) || !Array.isArray(rawState.teamMembers)) {
    throw new Error('Backup file must include valid "requests" and "teamMembers" arrays.');
  }

  const normalizedRole = normalizeRole(rawState.activeRole);
  const activeRole: Role = VALID_ROLES.includes(normalizedRole) ? normalizedRole : 'Viewer';

  const normalizedMembers = rawState.teamMembers.map((m, idx) => {
    const isSuper = isSuperAdminEmail(m.email);
    const parsedRole = normalizeRole(m.role);
    const role: Role = isSuper
      ? 'Admin'
      : isLegacyDowngradedViewerEmail(m.email) && parsedRole === 'Admin'
        ? 'Viewer'
        : parsedRole === 'Editor'
          ? 'Editor'
          : 'Viewer';
    return {
      ...m,
      role,
      approvalStatus: normalizeApprovalStatus(m.approvalStatus ?? 'approved', m.email),
      isSuperAdmin: isSuper,
      active: isSuper ? true : m.active !== false,
      employeeId: m.employeeId || `NX-EMP-${String(1001 + idx * 4)}`,
      signOffTitle:
        !isSuper && (isLegacyDowngradedViewerEmail(m.email) || m.signOffTitle === 'Primary Super Administrator') && role === 'Viewer'
          ? 'Workspace Viewer'
          : m.signOffTitle || m.title || role,
    };
  });

  return {
    activeRole,
    requests: rawState.requests.map((r) => ({
      ...r,
      auditTrail: Array.isArray(r.auditTrail)
        ? r.auditTrail.map((a) => ({ ...a, actorRole: normalizeRole(a.actorRole) }))
        : [],
    })),
    projects: Array.isArray(rawState.projects)
      ? rawState.projects.map((p) => ({
          ...p,
          currency: p.currency ?? 'USD',
          estimatedBudget: typeof p.estimatedBudget === 'number' ? p.estimatedBudget : 0,
          actualSpend: typeof p.actualSpend === 'number' ? p.actualSpend : 0,
        }))
      : [],
    assets: Array.isArray(rawState.assets) ? rawState.assets : [],
    sops: Array.isArray(rawState.sops)
      ? rawState.sops.map((s) => ({
          ...s,
          acknowledgments: Array.isArray(s.acknowledgments)
            ? s.acknowledgments.map((ack) => ({ ...ack, role: normalizeRole(ack.role) }))
            : [],
        }))
      : [],
    leaves: Array.isArray(rawState.leaves) ? rawState.leaves : [],
    attendanceLogs: Array.isArray(rawState.attendanceLogs) ? rawState.attendanceLogs : [],
    announcements: Array.isArray(rawState.announcements)
      ? rawState.announcements.map((a) => ({
          ...a,
          priorityTag:
            a.priorityTag ??
            (a.severity === 'urgent' ? 'Urgent' : a.severity === 'warning' ? 'HR' : 'General'),
          pinned: Boolean(a.pinned),
          publishedByRole: normalizeRole(a.publishedByRole),
        }))
      : [],
    teamPolls: normalizeTeamPolls(rawState.teamPolls),
    tripRequests: normalizeTripRequests(rawState.tripRequests),
    meetings: Array.isArray(rawState.meetings) ? rawState.meetings : [],
    workspaceEmails: [],
    workspaceLinks: Array.isArray(rawState.workspaceLinks) ? rawState.workspaceLinks : [],
    teamMembers: normalizedMembers,
    globalAuditLogs: Array.isArray(rawState.globalAuditLogs)
      ? rawState.globalAuditLogs
          .map((a) => ({ ...a, actorRole: normalizeRole(a.actorRole) }))
          .filter((a) => !isPrivateCommsAuditEvent(a))
      : [],
    notifications: Array.isArray(rawState.notifications) ? rawState.notifications : [],
    subtasks: Array.isArray(rawState.subtasks) ? rawState.subtasks : [],
    taskComments: Array.isArray(rawState.taskComments) ? rawState.taskComments : [],
    vaultDocuments: Array.isArray(rawState.vaultDocuments) ? rawState.vaultDocuments : [],
    pendingEditorChanges: Array.isArray(rawState.pendingEditorChanges)
      ? rawState.pendingEditorChanges
      : [],
    corporateMails: [],
    chatMessages: [],
    calendarEvents: Array.isArray(rawState.calendarEvents) ? rawState.calendarEvents : [],
    recycleBin: pruneExpiredRecycleBin(
      Array.isArray(rawState.recycleBin) ? rawState.recycleBin : [],
    ),
    permissionMatrix: normalizePermissionMatrix(rawState.permissionMatrix),
  };
}

export interface ExecutiveDepartmentAnalyticsRow {
  department: string;
  totalTasks: number;
  pendingCount: number;
  inProgressCount: number;
  completedCount: number;
  rejectedCount: number;
  presentToday: number;
  lateToday: number;
  completedShiftToday: number;
}

export function exportExecutiveKpiSummaryCsv(params: {
  companyName: string;
  dateStamp: string;
  totalTasks: number;
  pendingCount: number;
  inProgressCount: number;
  completedCount: number;
  rejectedCount: number;
  departmentRows: ExecutiveDepartmentAnalyticsRow[];
}): void {
  const lines: string[] = [
    [
      escapeCsvCell(`${params.companyName} - Executive KPI Summary`),
      escapeCsvCell(`Generated ${params.dateStamp}`),
    ].join(','),
    '',
    ['Metric', 'Count', 'Share (%)'].join(','),
    [
      'Total Operational Requests',
      String(params.totalTasks),
      params.totalTasks > 0 ? '100%' : '0%',
    ].join(','),
    [
      'Pending (Draft / Submitted)',
      String(params.pendingCount),
      params.totalTasks > 0
        ? `${Math.round((params.pendingCount / params.totalTasks) * 100)}%`
        : '0%',
    ].join(','),
    [
      'In Progress (QA Review / Revision)',
      String(params.inProgressCount),
      params.totalTasks > 0
        ? `${Math.round((params.inProgressCount / params.totalTasks) * 100)}%`
        : '0%',
    ].join(','),
    [
      'Completed (Approved)',
      String(params.completedCount),
      params.totalTasks > 0
        ? `${Math.round((params.completedCount / params.totalTasks) * 100)}%`
        : '0%',
    ].join(','),
    [
      'Rejected',
      String(params.rejectedCount),
      params.totalTasks > 0
        ? `${Math.round((params.rejectedCount / params.totalTasks) * 100)}%`
        : '0%',
    ].join(','),
    '',
    [
      'Department',
      'Total Tasks',
      'Pending',
      'In Progress',
      'Completed',
      'Rejected',
      'Staff Present Today',
      'Staff Late Today',
      'Completed Shift Today',
    ].join(','),
    ...params.departmentRows.map((row) =>
      [
        escapeCsvCell(row.department),
        escapeCsvCell(String(row.totalTasks)),
        escapeCsvCell(String(row.pendingCount)),
        escapeCsvCell(String(row.inProgressCount)),
        escapeCsvCell(String(row.completedCount)),
        escapeCsvCell(String(row.rejectedCount)),
        escapeCsvCell(String(row.presentToday)),
        escapeCsvCell(String(row.lateToday)),
        escapeCsvCell(String(row.completedShiftToday)),
      ].join(','),
    ),
  ];

  const csvContent = lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `nexops-executive-kpi-summary-${params.dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportAttendanceLogsCsv(logs: AttendanceLog[]): void {
  const headers = [
    'Date',
    'Employee ID',
    'Staff Name',
    'Email',
    'Department',
    'Check-In Time',
    'Check-Out Time',
    'Total Hours',
    'Status',
  ];
  const rows = logs.map((log) => [
    escapeCsvCell(log.attendanceDate),
    escapeCsvCell(log.employeeId),
    escapeCsvCell(log.userName),
    escapeCsvCell(log.userEmail),
    escapeCsvCell(log.department),
    escapeCsvCell(formatDateTime(log.checkInTime)),
    escapeCsvCell(log.checkOutTime ? formatDateTime(log.checkOutTime) : 'Active Shift'),
    escapeCsvCell(typeof log.totalHours === 'number' ? log.totalHours.toFixed(2) : '0.00'),
    escapeCsvCell(log.status),
  ]);
  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = getTodayDateString();
  link.href = url;
  link.setAttribute('download', `nexops-staff-attendance-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const BYTES_PER_MB = 1024 * 1024;
export const BYTES_PER_GB = 1024 * 1024 * 1024;
export const TEN_GB_BYTES = 10 * BYTES_PER_GB;

export const DOCUMENT_VAULT_FOLDERS: DocumentVaultFolder[] = [
  'HR & Policies',
  'Operations & SOPs',
  'Accounts & Finance',
  'Client Contracts',
];

function getUtf8ByteLength(text: string): number {
  if (!text) return 0;
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

export function getVaultDocumentByteSize(doc: DocumentVaultItem): number {
  if (typeof doc.fileSize === 'number' && Number.isFinite(doc.fileSize) && doc.fileSize > 0) {
    return doc.fileSize;
  }
  if (typeof doc.fileDataUrl === 'string' && doc.fileDataUrl.length > 0) {
    const commaIdx = doc.fileDataUrl.indexOf(',');
    const payload = commaIdx >= 0 ? doc.fileDataUrl.slice(commaIdx + 1) : doc.fileDataUrl;
    if (commaIdx >= 0 && doc.fileDataUrl.slice(0, commaIdx).includes(';base64')) {
      const cleanLen = payload.replace(/\s+/g, '').length;
      const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
      return Math.max(0, Math.floor((cleanLen * 3) / 4) - padding);
    }
    return getUtf8ByteLength(payload);
  }
  const metadataPayload = JSON.stringify({
    title: doc.title,
    folder: doc.folder,
    department: doc.department,
    description: doc.description,
    url: doc.url ?? '',
    fileName: doc.fileName ?? '',
    accessTag: doc.accessTag,
  });
  return getUtf8ByteLength(metadataPayload);
}

export function formatStorageSize(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatStorageInGb(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '0.00 GB';
  const gb = bytes / BYTES_PER_GB;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  if (gb >= 0.01) return `${gb.toFixed(3)} GB`;
  return `${gb.toFixed(4)} GB`;
}

export function formatStorageInMb(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '0.00 MB';
  const mb = bytes / BYTES_PER_MB;
  if (mb >= 100) return `${mb.toFixed(1)} MB`;
  if (mb >= 0.01) return `${mb.toFixed(2)} MB`;
  return `${mb.toFixed(4)} MB`;
}

export function formatStorageMbAndGb(bytes?: number | null): {
  gb: string;
  mb: string;
  combined: string;
} {
  const gb = formatStorageInGb(bytes);
  const mb = formatStorageInMb(bytes);
  return {
    gb,
    mb,
    combined: `${gb} (${mb})`,
  };
}

export interface VaultStorageStats {
  usedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  usedPercent: number;
  fileCount: number;
  linkCount: number;
}

export interface FolderStorageStats {
  folder: DocumentVaultFolder;
  bytes: number;
  megabytes: number;
  gigabytes: number;
  gbLabel: string;
  mbLabel: string;
  combinedLabel: string;
  fileCount: number;
  linkCount: number;
  itemCount: number;
  quotaSharePercent: number;
}

export function calculateVaultStorageStats(documents: DocumentVaultItem[]): VaultStorageStats {
  let usedBytes = 0;
  let fileCount = 0;
  let linkCount = 0;

  for (const doc of documents) {
    const docBytes = getVaultDocumentByteSize(doc);
    usedBytes += docBytes;
    if (doc.sourceType === 'uploaded_file') {
      fileCount += 1;
    } else {
      linkCount += 1;
    }
  }

  const remainingBytes = Math.max(0, TEN_GB_BYTES - usedBytes);
  const usedPercent = Math.min(100, (usedBytes / TEN_GB_BYTES) * 100);

  return {
    usedBytes,
    quotaBytes: TEN_GB_BYTES,
    remainingBytes,
    usedPercent,
    fileCount,
    linkCount,
  };
}

export function calculateFolderStorageStats(
  documents: DocumentVaultItem[],
): Record<DocumentVaultFolder, FolderStorageStats> {
  const buckets: Record<
    DocumentVaultFolder,
    { bytes: number; fileCount: number; linkCount: number; itemCount: number }
  > = {
    'HR & Policies': { bytes: 0, fileCount: 0, linkCount: 0, itemCount: 0 },
    'Operations & SOPs': { bytes: 0, fileCount: 0, linkCount: 0, itemCount: 0 },
    'Accounts & Finance': { bytes: 0, fileCount: 0, linkCount: 0, itemCount: 0 },
    'Client Contracts': { bytes: 0, fileCount: 0, linkCount: 0, itemCount: 0 },
  };

  for (const doc of documents) {
    const bucket = buckets[doc.folder];
    if (!bucket) continue;
    bucket.bytes += getVaultDocumentByteSize(doc);
    bucket.itemCount += 1;
    if (doc.sourceType === 'uploaded_file') {
      bucket.fileCount += 1;
    } else {
      bucket.linkCount += 1;
    }
  }

  const result = {} as Record<DocumentVaultFolder, FolderStorageStats>;
  for (const folder of DOCUMENT_VAULT_FOLDERS) {
    const bucket = buckets[folder];
    const gbLabel = formatStorageInGb(bucket.bytes);
    const mbLabel = formatStorageInMb(bucket.bytes);
    result[folder] = {
      folder,
      bytes: bucket.bytes,
      megabytes: bucket.bytes / BYTES_PER_MB,
      gigabytes: bucket.bytes / BYTES_PER_GB,
      gbLabel,
      mbLabel,
      combinedLabel: `${gbLabel} (${mbLabel})`,
      fileCount: bucket.fileCount,
      linkCount: bucket.linkCount,
      itemCount: bucket.itemCount,
      quotaSharePercent: Math.min(100, (bucket.bytes / TEN_GB_BYTES) * 100),
    };
  }
  return result;
}

export function calculateAllFolderStorageStats(
  documents: DocumentVaultItem[],
): FolderStorageStats[] {
  const byFolder = calculateFolderStorageStats(documents);
  return DOCUMENT_VAULT_FOLDERS.map((folder) => byFolder[folder]);
}

export function buildDmRoomId(emailA: string, emailB: string): string {
  const cleanA = emailA.trim().toLowerCase();
  const cleanB = emailB.trim().toLowerCase();
  const pair = [cleanA, cleanB].sort();
  return `dm:${pair[0]}|${pair[1]}`;
}

export function buildChannelRoomId(channelName: string): string {
  return `channel:${channelName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

const USER_PREFS_STORAGE_PREFIX = 'nexops_user_preferences_';
const THEME_PREF_STORAGE_PREFIX = 'nexops_theme_';
const LEGACY_GLOBAL_THEME_KEYS = [
  'nexops_theme_preference_v2',
  'nexops_theme_v1',
  'nexops_user_preferences_v1:default',
] as const;

export function resolveThemeDeviceClass(): 'mobile' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  try {
    const isNarrowViewport =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(max-width: 767px)').matches
        : window.innerWidth < 768;
    if (isNarrowViewport) return 'mobile';
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    if (/iPhone|iPod|IEMobile|Opera Mini/i.test(ua)) return 'mobile';
    if (/Android/i.test(ua) && /Mobile/i.test(ua)) return 'mobile';
  } catch {
    // Default cleanly to desktop when client hints are unavailable
  }
  return 'desktop';
}

export function resolveUserThemeScopeId(
  identity?:
    | {
        userId?: string | null;
        employeeId?: string | null;
        email?: string | null;
      }
    | string
    | null,
  deviceClassOverride?: 'mobile' | 'desktop',
): string | null {
  if (!identity) return null;
  const rawPrimary =
    typeof identity === 'string'
      ? identity.trim()
      : (() => {
          const uid = (identity.userId ?? '').trim();
          if (uid && uid.toLowerCase() !== 'unauthenticated') return uid;
          const empId = (identity.employeeId ?? '').trim();
          if (empId) return empId;
          return (identity.email ?? '').trim();
        })();
  if (!rawPrimary || rawPrimary.toLowerCase() === 'unauthenticated') return null;
  const normalized = rawPrimary.toLowerCase().replace(/[^a-z0-9@._:-]+/g, '_');
  if (normalized.endsWith(':mobile') || normalized.endsWith(':desktop')) {
    return normalized;
  }
  const deviceClass = deviceClassOverride ?? resolveThemeDeviceClass();
  return `${normalized}:${deviceClass}`;
}

function getUserPreferencesStorageKey(
  scope?:
    | {
        userId?: string | null;
        employeeId?: string | null;
        email?: string | null;
      }
    | string
    | null,
): string | null {
  const scopeId = resolveUserThemeScopeId(scope);
  return scopeId ? `${USER_PREFS_STORAGE_PREFIX}${scopeId}` : null;
}

export function getThemePreferenceStorageKey(
  scope?:
    | {
        userId?: string | null;
        employeeId?: string | null;
        email?: string | null;
      }
    | string
    | null,
): string | null {
  const scopeId = resolveUserThemeScopeId(scope);
  return scopeId ? `${THEME_PREF_STORAGE_PREFIX}${scopeId}` : null;
}

export function clearLegacyGlobalThemeKeys(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_GLOBAL_THEME_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function resetDomThemeToLight(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark');
  root.dataset.workspaceActive = 'false';
  root.dataset.corporateTheme = DEFAULT_USER_PREFERENCES.corporateTheme;
  root.dataset.density = DEFAULT_USER_PREFERENCES.density;
  root.style.setProperty('--nexops-font-family', resolveFontFamilyCss(DEFAULT_USER_PREFERENCES.fontStyle));
  root.style.setProperty('--nexops-text-scale', resolveTextScaleValue(DEFAULT_USER_PREFERENCES.textScale));
}

export function loadUserThemePreference(
  scope?:
    | {
        userId?: string | null;
        employeeId?: string | null;
        email?: string | null;
      }
    | string
    | null,
): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  const key = getThemePreferenceStorageKey(scope);
  if (!key) return 'light';
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
    return 'light';
  } catch {
    return 'light';
  }
}

export function saveUserThemePreference(
  scope:
    | {
        userId?: string | null;
        employeeId?: string | null;
        email?: string | null;
      }
    | string
    | null
    | undefined,
  preference: ThemePreference,
): void {
  if (typeof window === 'undefined') return;
  const key = getThemePreferenceStorageKey(scope);
  if (!key) return;
  try {
    clearLegacyGlobalThemeKeys();
    localStorage.setItem(key, preference);
  } catch {
    // Ignore storage quota errors
  }
}

export type CorporateThemeFilterCategory =
  | 'navy_indigo'
  | 'charcoal_steel'
  | 'forest_stone';

export interface CorporateThemeOptionMeta {
  id: CorporateThemeCombo;
  name: string;
  shortLabel: string;
  description: string;
  category: CorporateThemeFilterCategory;
  categoryLabel: string;
  bannerSwatchClass: string;
  menuHighlightClass: string;
  cardLightClass: string;
  cardDarkClass: string;
  accentBarClass: string;
  bannerHex: string;
  menuHex: string;
  surfaceLightHex: string;
  surfaceDarkHex: string;
  accentHex: string;
  tags: string[];
}

export const CORPORATE_THEME_COMBOS: CorporateThemeOptionMeta[] = [
  {
    id: 'executive_navy',
    name: 'Executive Navy & Ice Slate',
    shortLabel: 'Executive Navy',
    description:
      'Deep #0F172A navy greeting banner and sidebar navigation paired with crisp ice-slate operational cards.',
    category: 'navy_indigo',
    categoryLabel: 'Navy & Indigo',
    bannerSwatchClass: 'bg-[#0F172A]',
    menuHighlightClass: 'bg-[#1E3A8A]',
    cardLightClass: 'bg-[#F7FAFC] border-[#DCE5F0]',
    cardDarkClass: 'bg-[#0F172A] border-[#1E293B]',
    accentBarClass: 'bg-[#0F172A] dark:bg-sky-400',
    bannerHex: '#0F172A',
    menuHex: '#1E3A8A',
    surfaceLightHex: '#F7FAFC',
    surfaceDarkHex: '#0F172A',
    accentHex: '#38BDF8',
    tags: ['Deep Navy', 'Ice Slate', 'Default Standard'],
  },
  {
    id: 'corporate_charcoal',
    name: 'Corporate Charcoal & Steel Blue',
    shortLabel: 'Corporate Charcoal',
    description:
      'Executive charcoal banner and navigation frame paired with balanced steel-blue card headers and neutral surfaces.',
    category: 'charcoal_steel',
    categoryLabel: 'Charcoal & Steel',
    bannerSwatchClass: 'bg-[#1F242D]',
    menuHighlightClass: 'bg-[#2B547E]',
    cardLightClass: 'bg-white border-[#C7D6E6]',
    cardDarkClass: 'bg-[#141820] border-[#2A394C]',
    accentBarClass: 'bg-[#3B6E9C] dark:bg-[#60A5FA]',
    bannerHex: '#1F242D',
    menuHex: '#2B547E',
    surfaceLightHex: '#FFFFFF',
    surfaceDarkHex: '#141820',
    accentHex: '#3B6E9C',
    tags: ['Charcoal', 'Steel Blue', 'Neutral Cards'],
  },
  {
    id: 'boardroom_indigo',
    name: 'Boardroom Indigo & Frost',
    shortLabel: 'Boardroom Indigo',
    description:
      'Refined boardroom indigo greeting banner and menu highlight paired with soft frost operational card surfaces.',
    category: 'navy_indigo',
    categoryLabel: 'Navy & Indigo',
    bannerSwatchClass: 'bg-[#1E244D]',
    menuHighlightClass: 'bg-[#3730A3]',
    cardLightClass: 'bg-[#F8FAFF] border-[#DCE2F5]',
    cardDarkClass: 'bg-[#11162B] border-[#252D52]',
    accentBarClass: 'bg-[#4338CA] dark:bg-indigo-400',
    bannerHex: '#1E244D',
    menuHex: '#3730A3',
    surfaceLightHex: '#F8FAFF',
    surfaceDarkHex: '#11162B',
    accentHex: '#4338CA',
    tags: ['Boardroom Indigo', 'Frost Surface', 'High Contrast'],
  },
  {
    id: 'enterprise_forest',
    name: 'Enterprise Forest & Warm Stone',
    shortLabel: 'Enterprise Forest',
    description:
      'Deep corporate slate-green banner and sidebar navigation paired with warm stone card surfaces for steady operational focus.',
    category: 'forest_stone',
    categoryLabel: 'Forest & Stone',
    bannerSwatchClass: 'bg-[#152E28]',
    menuHighlightClass: 'bg-[#1F5C4E]',
    cardLightClass: 'bg-[#FAF9F6] border-[#E2DFD7]',
    cardDarkClass: 'bg-[#121C1A] border-[#233833]',
    accentBarClass: 'bg-[#1F5C4E] dark:bg-emerald-400',
    bannerHex: '#152E28',
    menuHex: '#1F5C4E',
    surfaceLightHex: '#FAF9F6',
    surfaceDarkHex: '#121C1A',
    accentHex: '#1F5C4E',
    tags: ['Slate Forest', 'Warm Stone', 'Calm Focus'],
  },
];

export function normalizeCorporateThemeCombo(raw: unknown): CorporateThemeCombo {
  if (
    raw === 'executive_navy' ||
    raw === 'corporate_charcoal' ||
    raw === 'boardroom_indigo' ||
    raw === 'enterprise_forest'
  ) {
    return raw;
  }
  return DEFAULT_USER_PREFERENCES.corporateTheme;
}

export function normalizeUserPreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_USER_PREFERENCES };
  }
  const obj = raw as Partial<UserPreferences>;
  const density =
    obj.density === 'compact' || obj.density === 'comfortable' || obj.density === 'standard'
      ? obj.density
      : DEFAULT_USER_PREFERENCES.density;
  const fontStyle =
    obj.fontStyle === 'calibri' ||
    obj.fontStyle === 'segoe' ||
    obj.fontStyle === 'inter' ||
    obj.fontStyle === 'system'
      ? obj.fontStyle
      : DEFAULT_USER_PREFERENCES.fontStyle;
  const textScale =
    obj.textScale === '95' || obj.textScale === '100' || obj.textScale === '105'
      ? obj.textScale
      : DEFAULT_USER_PREFERENCES.textScale;
  const corporateTheme = normalizeCorporateThemeCombo(obj.corporateTheme);
  const weatherUnit =
    obj.weatherUnit === 'C' || obj.weatherUnit === 'F'
      ? obj.weatherUnit
      : DEFAULT_USER_PREFERENCES.weatherUnit;
  const timeFormat =
    obj.timeFormat === '12h' || obj.timeFormat === '24h'
      ? obj.timeFormat
      : DEFAULT_USER_PREFERENCES.timeFormat;

  const rawFocus = obj.focusMode;
  const focusDuration: FocusSnoozeDuration =
    rawFocus?.duration === '30m' ||
    rawFocus?.duration === '1h' ||
    rawFocus?.duration === 'until_off'
      ? rawFocus.duration
      : DEFAULT_FOCUS_MODE.duration;
  const focusMode: FocusModeState = {
    enabled: Boolean(rawFocus?.enabled),
    duration: focusDuration,
    startedAt: typeof rawFocus?.startedAt === 'string' ? rawFocus.startedAt : undefined,
    untilAt: typeof rawFocus?.untilAt === 'string' ? rawFocus.untilAt : undefined,
    snoozedNotificationIds: Array.isArray(rawFocus?.snoozedNotificationIds)
      ? rawFocus.snoozedNotificationIds.filter((id): id is string => typeof id === 'string')
      : [],
  };

  return {
    density,
    fontStyle,
    textScale,
    corporateTheme,
    teamChatAlerts:
      typeof obj.teamChatAlerts === 'boolean'
        ? obj.teamChatAlerts
        : DEFAULT_USER_PREFERENCES.teamChatAlerts,
    mailNotifications:
      typeof obj.mailNotifications === 'boolean'
        ? obj.mailNotifications
        : DEFAULT_USER_PREFERENCES.mailNotifications,
    approvalLeaveAlerts:
      typeof obj.approvalLeaveAlerts === 'boolean'
        ? obj.approvalLeaveAlerts
        : DEFAULT_USER_PREFERENCES.approvalLeaveAlerts,
    calendarReminders:
      typeof obj.calendarReminders === 'boolean'
        ? obj.calendarReminders
        : DEFAULT_USER_PREFERENCES.calendarReminders,
    weatherCity:
      typeof obj.weatherCity === 'string' && obj.weatherCity.trim()
        ? obj.weatherCity.trim()
        : DEFAULT_USER_PREFERENCES.weatherCity,
    weatherUnit,
    timeFormat,
    timezone:
      typeof obj.timezone === 'string' && obj.timezone.trim()
        ? obj.timezone.trim()
        : DEFAULT_USER_PREFERENCES.timezone,
    focusMode,
  };
}

export function loadUserPreferences(
  scope?:
    | {
        userId?: string | null;
        employeeId?: string | null;
        email?: string | null;
      }
    | string
    | null,
): UserPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_USER_PREFERENCES };
  const key = getUserPreferencesStorageKey(scope);
  if (!key) return { ...DEFAULT_USER_PREFERENCES };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_USER_PREFERENCES };
    return normalizeUserPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_USER_PREFERENCES };
  }
}

export function saveUserPreferences(
  scope:
    | {
        userId?: string | null;
        employeeId?: string | null;
        email?: string | null;
      }
    | string
    | null
    | undefined,
  prefs: UserPreferences,
): void {
  if (typeof window === 'undefined') return;
  const key = getUserPreferencesStorageKey(scope);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveFontFamilyCss(fontStyle: FontStyleOption): string {
  switch (fontStyle) {
    case 'segoe':
      return "'Segoe UI', 'Calibri', 'Carlito', sans-serif";
    case 'inter':
      return "'Inter', 'Calibri', 'Carlito', 'Segoe UI', sans-serif";
    case 'system':
      return "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    case 'calibri':
    default:
      return "'Calibri', 'Carlito', 'Segoe UI', sans-serif";
  }
}

export function resolveTextScaleValue(scale: TextScaleOption): string {
  switch (scale) {
    case '95':
      return '0.95';
    case '105':
      return '1.05';
    case '100':
    default:
      return '1';
  }
}

export function applyUserPreferencesToDom(prefs: UserPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--nexops-font-family', resolveFontFamilyCss(prefs.fontStyle));
  root.style.setProperty('--nexops-text-scale', resolveTextScaleValue(prefs.textScale));
  root.style.removeProperty('--nexops-workspace-bg');
  root.style.removeProperty('--nexops-workspace-scrim');
  root.dataset.density = prefs.density;
  root.dataset.corporateTheme = normalizeCorporateThemeCombo(prefs.corporateTheme);
}

export function formatTemperatureValue(tempC: number, unit: TemperatureUnit): number {
  if (unit === 'F') {
    return Math.round((tempC * 9) / 5 + 32);
  }
  return Math.round(tempC);
}

// ---------------------------------------------------------------------------
// Security Hardening, Password Complexity, Log Masking & Isolation Helpers
// ---------------------------------------------------------------------------

export function validateStrongPassword(password: string): {
  valid: boolean;
  error?: string;
  hasMinLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
} {
  const trimmed = password.trim();
  const hasMinLength = trimmed.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /\d/.test(password);

  if (!hasMinLength) {
    return {
      valid: false,
      error: 'Password must be at least 8 characters long.',
      hasMinLength,
      hasLetter,
      hasNumber,
    };
  }
  if (!hasLetter || !hasNumber) {
    return {
      valid: false,
      error: 'Password must include at least 1 letter and 1 number.',
      hasMinLength,
      hasLetter,
      hasNumber,
    };
  }
  return { valid: true, hasMinLength, hasLetter, hasNumber };
}

export function evaluatePasswordStrength(pw: string): {
  score: number;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  barClass: string;
  textClass: string;
} {
  const check = validateStrongPassword(pw);
  if (!check.hasMinLength || !check.hasLetter || !check.hasNumber) {
    return {
      score: 1,
      label: 'Weak',
      barClass: 'w-1/4 bg-rose-500',
      textClass: 'text-rose-600 dark:text-rose-400',
    };
  }
  let variety = 0;
  if (/[a-z]/.test(pw)) variety += 1;
  if (/[A-Z]/.test(pw)) variety += 1;
  if (/\d/.test(pw)) variety += 1;
  if (/[^a-zA-Z0-9]/.test(pw)) variety += 1;

  if (pw.length >= 12 && variety >= 3) {
    return {
      score: 4,
      label: 'Strong',
      barClass: 'w-full bg-emerald-600',
      textClass: 'text-emerald-700 dark:text-emerald-400',
    };
  }
  if (pw.length >= 10 || variety >= 3) {
    return {
      score: 3,
      label: 'Good',
      barClass: 'w-3/4 bg-indigo-600',
      textClass: 'text-indigo-700 dark:text-indigo-400',
    };
  }
  return {
    score: 2,
    label: 'Fair',
    barClass: 'w-1/2 bg-amber-500',
    textClass: 'text-amber-700 dark:text-amber-400',
  };
}

export function maskEmailForLog(email?: string | null): string {
  const raw = (email ?? '').trim();
  if (!raw || !raw.includes('@')) return raw;
  const atIdx = raw.indexOf('@');
  const local = raw.slice(0, atIdx);
  const domain = raw.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0] ?? '*'}***@${domain}`;
  }
  return `${local.slice(0, 2)}***@${domain}`;
}

export function maskSensitiveIdentifiers(text?: string | null): string {
  if (!text) return '';
  return text
    .replace(/\b([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g, (full) =>
      maskEmailForLog(full),
    )
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]{8,}\b/gi, '$1***')
    .replace(/\b((?:api[_-]?key|token|secret|password)\s*[:=]\s*)[^\s,;)]+/gi, '$1***');
}

export function sanitizePostgrestEmailFilter(email?: string | null): string | null {
  const clean = (email ?? '').trim().toLowerCase();
  if (!clean) return null;
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(clean)) {
    return null;
  }
  return clean;
}

export function extractDmPeerEmail(roomId: string, senderOrSelfEmail?: string | null): string | undefined {
  if (!roomId.startsWith('dm:')) return undefined;
  const participants = roomId
    .slice(3)
    .split('|')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (participants.length === 0) return undefined;
  const cleanSelf = (senderOrSelfEmail ?? '').trim().toLowerCase();
  if (!cleanSelf) return participants[0];
  const other = participants.find((p) => p !== cleanSelf);
  return other ?? (participants.length === 2 ? participants[0] : undefined);
}

export function normalizePrivateChatMessage(msg: TeamChatMessage): TeamChatMessage {
  const senderLower = (msg.senderEmail ?? '').trim().toLowerCase();
  const isDm = msg.roomType === 'dm' || msg.roomId.startsWith('dm:');
  if (!isDm) {
    return {
      ...msg,
      senderEmail: senderLower || msg.senderEmail,
    };
  }
  const explicitReceiver = (msg.receiverEmail ?? '').trim().toLowerCase();
  const derivedReceiver = explicitReceiver || extractDmPeerEmail(msg.roomId, senderLower) || '';
  return {
    ...msg,
    roomType: 'dm',
    senderEmail: senderLower || msg.senderEmail,
    receiverEmail: derivedReceiver || undefined,
  };
}

export function isDmParticipant(roomId: string, userEmail?: string | null): boolean {
  const cleanEmail = (userEmail ?? '').trim().toLowerCase();
  if (!cleanEmail || !roomId.startsWith('dm:')) return false;
  const participants = roomId
    .slice(3)
    .split('|')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  return participants.includes(cleanEmail);
}

export function isStrictChatParticipant(
  msg: Pick<TeamChatMessage, 'roomId' | 'roomType' | 'senderEmail' | 'receiverEmail'>,
  userEmail?: string | null,
): boolean {
  const selfLower = (userEmail ?? '').trim().toLowerCase();
  if (!selfLower) return false;

  const isDm = msg.roomType === 'dm' || msg.roomId.startsWith('dm:');
  if (!isDm) {
    return true;
  }

  const senderLower = (msg.senderEmail ?? '').trim().toLowerCase();
  const explicitReceiver = (msg.receiverEmail ?? '').trim().toLowerCase();
  const receiverLower = explicitReceiver || extractDmPeerEmail(msg.roomId, senderLower) || '';

  if (senderLower === selfLower || (Boolean(receiverLower) && receiverLower === selfLower)) {
    // Also verify roomId participants if dm: prefix is used
    if (msg.roomId.startsWith('dm:')) {
      return isDmParticipant(msg.roomId, selfLower);
    }
    return true;
  }
  return false;
}

export function isStrictDmThreadMessage(
  msg: Pick<TeamChatMessage, 'roomId' | 'roomType' | 'senderEmail' | 'receiverEmail'>,
  selfEmail?: string | null,
  peerEmail?: string | null,
): boolean {
  const selfLower = (selfEmail ?? '').trim().toLowerCase();
  const peerLower = (peerEmail ?? '').trim().toLowerCase();
  if (!selfLower || !peerLower || selfLower === peerLower) return false;

  const isDm = msg.roomType === 'dm' || msg.roomId.startsWith('dm:');
  if (!isDm) return false;

  const expectedRoomId = buildDmRoomId(selfLower, peerLower);
  if (msg.roomId !== expectedRoomId) return false;

  const senderLower = (msg.senderEmail ?? '').trim().toLowerCase();
  const explicitReceiver = (msg.receiverEmail ?? '').trim().toLowerCase();
  const receiverLower = explicitReceiver || extractDmPeerEmail(msg.roomId, senderLower) || '';

  return (
    (senderLower === selfLower && receiverLower === peerLower) ||
    (senderLower === peerLower && receiverLower === selfLower)
  );
}

export function isMailTrashedByUser(
  mail: Pick<CorporateMailMessage, 'trashedBy'>,
  userEmail?: string | null,
): boolean {
  const selfLower = (userEmail ?? '').trim().toLowerCase();
  if (!selfLower || !Array.isArray(mail.trashedBy)) return false;
  return mail.trashedBy.some((e) => e.trim().toLowerCase() === selfLower);
}

export function isMailDeletedByUser(
  mail: Pick<CorporateMailMessage, 'deletedBy'>,
  userEmail?: string | null,
): boolean {
  const selfLower = (userEmail ?? '').trim().toLowerCase();
  if (!selfLower || !Array.isArray(mail.deletedBy)) return false;
  return mail.deletedBy.some((e) => e.trim().toLowerCase() === selfLower);
}

export function isStrictMailParticipant(
  mail: Pick<
    CorporateMailMessage,
    'fromEmail' | 'receiverEmail' | 'toEmails' | 'ccEmails' | 'status' | 'deletedBy'
  >,
  userEmail?: string | null,
): boolean {
  const selfLower = (userEmail ?? '').trim().toLowerCase();
  if (!selfLower) return false;
  if (isMailDeletedByUser(mail, selfLower)) return false;
  const fromLower = (mail.fromEmail ?? '').trim().toLowerCase();
  if (mail.status === 'draft') {
    return fromLower === selfLower;
  }
  if (fromLower === selfLower) return true;
  const directReceiver = (mail.receiverEmail ?? '').trim().toLowerCase();
  if (directReceiver && directReceiver === selfLower) return true;
  const toList = Array.isArray(mail.toEmails)
    ? mail.toEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [];
  const ccList = Array.isArray(mail.ccEmails)
    ? mail.ccEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [];
  return toList.includes(selfLower) || ccList.includes(selfLower);
}

export function isStrictMailRecipient(
  mail: Pick<
    CorporateMailMessage,
    'receiverEmail' | 'toEmails' | 'ccEmails' | 'status' | 'trashedBy' | 'deletedBy'
  >,
  userEmail?: string | null,
): boolean {
  const selfLower = (userEmail ?? '').trim().toLowerCase();
  if (!selfLower || mail.status !== 'sent') return false;
  if (isMailTrashedByUser(mail, selfLower) || isMailDeletedByUser(mail, selfLower)) {
    return false;
  }
  const directReceiver = (mail.receiverEmail ?? '').trim().toLowerCase();
  if (directReceiver && directReceiver === selfLower) return true;
  const toList = Array.isArray(mail.toEmails)
    ? mail.toEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [];
  const ccList = Array.isArray(mail.ccEmails)
    ? mail.ccEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [];
  return toList.includes(selfLower) || ccList.includes(selfLower);
}

export function isStrictWorkspaceEmailParticipant(
  emailLog: Pick<WorkspaceEmailLog, 'senderEmail' | 'toRecipients' | 'ccRecipients'>,
  userEmail?: string | null,
): boolean {
  const selfLower = (userEmail ?? '').trim().toLowerCase();
  if (!selfLower) return false;
  if ((emailLog.senderEmail ?? '').trim().toLowerCase() === selfLower) {
    return true;
  }
  const parseRecipients = (raw?: string): string[] =>
    (raw ?? '')
      .split(/[,\n;<>]+/)
      .map((part) => part.trim().toLowerCase())
      .filter((part) => part.includes('@'));
  const toList = parseRecipients(emailLog.toRecipients);
  const ccList = parseRecipients(emailLog.ccRecipients);
  return toList.includes(selfLower) || ccList.includes(selfLower);
}

export function isPrivateCommsAuditEvent(ev?: Partial<AuditEvent> | null): boolean {
  if (!ev) return false;
  const action = String(ev.actionType ?? '').trim().toLowerCase();
  const reqId = String(ev.requestId ?? '').trim().toUpperCase();
  const details = String(ev.details ?? '').trim().toLowerCase();
  if (action === 'mail sent') return true;
  if (
    reqId === 'MAIL-HUB' ||
    reqId === 'WORKSPACE-GMAIL' ||
    reqId.startsWith('MAIL-') ||
    reqId.startsWith('CHAT-')
  ) {
    return true;
  }
  if (
    details.includes('sent corporate email') ||
    details.includes('sent email "') ||
    details.includes('1:1 google meet')
  ) {
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// 24h SLA Overdue Helpers, 30-Day Recycle Bin & Filtered Executive CSV
// ---------------------------------------------------------------------------

export function isLeavePendingOver24h(leave: LeaveRequest, nowMs: number = Date.now()): boolean {
  if (!isLeavePendingStatus(leave.status)) return false;
  const createdMs = new Date(leave.createdAt).getTime();
  if (Number.isNaN(createdMs)) return false;
  return nowMs - createdMs >= 24 * 60 * 60 * 1000;
}

export const RECYCLE_BIN_RETENTION_DAYS = 30;

export function createRecycleBinExpiry(deletedAtIso: string): string {
  const baseMs = new Date(deletedAtIso).getTime();
  const safeBase = Number.isNaN(baseMs) ? Date.now() : baseMs;
  return new Date(safeBase + RECYCLE_BIN_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function getRecycleBinDaysLeft(expiresAtIso: string, nowMs: number = Date.now()): number {
  const expMs = new Date(expiresAtIso).getTime();
  if (Number.isNaN(expMs)) return RECYCLE_BIN_RETENTION_DAYS;
  const remaining = Math.ceil((expMs - nowMs) / (24 * 60 * 60 * 1000));
  return Math.max(0, remaining);
}

export function pruneExpiredRecycleBin(
  items: RecycleBinItem[],
  nowMs: number = Date.now(),
): RecycleBinItem[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => {
    if (!item || !item.id || !item.itemId) return false;
    const expMs = new Date(item.expiresAt).getTime();
    if (Number.isNaN(expMs)) return true;
    return expMs > nowMs;
  });
}

export function exportFilteredExecutiveReportCsv(params: {
  companyName: string;
  departmentFilter: string;
  fromDate: string;
  toDate: string;
  preparedBy: string;
  requests: OperationalRequest[];
  attendanceLogs: AttendanceLog[];
}): void {
  const headers = [
    'Request ID',
    'Title',
    'Department',
    'Category',
    'Priority',
    'Status',
    'Submitted By',
    'Assigned Reviewer',
    'Created Date',
    'Due Date',
    'QA Verified',
    'QA Total',
  ];

  const metaHeader = [
    [
      escapeCsvCell(`${params.companyName} — Official Executive Report`),
      escapeCsvCell(`Department: ${params.departmentFilter}`),
      escapeCsvCell(`Range: ${params.fromDate || 'All'} to ${params.toDate || 'Present'}`),
      escapeCsvCell(`Prepared by: ${params.preparedBy}`),
      escapeCsvCell(`Attendance Records in Scope: ${params.attendanceLogs.length}`),
    ],
    [],
    headers,
  ];

  const rows = params.requests.map((req) => [
    escapeCsvCell(req.id),
    escapeCsvCell(req.title),
    escapeCsvCell(req.department),
    escapeCsvCell(req.category),
    escapeCsvCell(req.priority),
    escapeCsvCell(req.status),
    escapeCsvCell(req.submittedBy),
    escapeCsvCell(req.assignedReviewer),
    escapeCsvCell(req.createdAt.slice(0, 10)),
    escapeCsvCell(req.dueDate),
    escapeCsvCell(String(req.checklist.filter((c) => c.checked).length)),
    escapeCsvCell(String(req.checklist.length)),
  ]);

  const csvContent = [...metaHeader, ...rows].map((r) => r.join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = getTodayDateString();
  link.href = url;
  link.setAttribute('download', `nexops-official-report-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// 1. Shift Roster & Punctuality Score Helpers
// ---------------------------------------------------------------------------

export function normalizeTimeHHMM(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  const match = trimmed.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match) return fallback;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export function normalizeShiftRosters(
  raw: unknown,
  departments: string[] = [],
): Record<string, DepartmentShiftConfig> {
  const result: Record<string, DepartmentShiftConfig> = {};
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const allDepts = Array.from(new Set([...departments, ...Object.keys(source)])).filter(Boolean);

  for (const dept of allDepts) {
    const entry = source[dept];
    const obj = entry && typeof entry === 'object' ? (entry as Partial<DepartmentShiftConfig>) : {};
    const graceRaw = Number(obj.graceMinutes);
    const graceMinutes =
      Number.isFinite(graceRaw) && graceRaw >= 0 && graceRaw <= 180
        ? Math.round(graceRaw)
        : DEFAULT_SHIFT_CONFIG.graceMinutes;

    result[dept] = {
      department: dept,
      startTime: normalizeTimeHHMM(obj.startTime, DEFAULT_SHIFT_CONFIG.startTime),
      endTime: normalizeTimeHHMM(obj.endTime, DEFAULT_SHIFT_CONFIG.endTime),
      graceMinutes,
    };
  }
  return result;
}

export function getShiftForDepartment(
  department: string,
  shiftRosters?: Record<string, DepartmentShiftConfig>,
): DepartmentShiftConfig {
  const found = shiftRosters?.[department];
  if (found) {
    return {
      department,
      startTime: normalizeTimeHHMM(found.startTime, DEFAULT_SHIFT_CONFIG.startTime),
      endTime: normalizeTimeHHMM(found.endTime, DEFAULT_SHIFT_CONFIG.endTime),
      graceMinutes:
        typeof found.graceMinutes === 'number' && Number.isFinite(found.graceMinutes)
          ? Math.max(0, Math.min(180, Math.round(found.graceMinutes)))
          : DEFAULT_SHIFT_CONFIG.graceMinutes,
    };
  }
  return {
    department,
    ...DEFAULT_SHIFT_CONFIG,
  };
}

export function formatTime12hFromHHMM(time24: string): string {
  const normalized = normalizeTimeHHMM(time24, '09:00');
  const [hStr, mStr] = normalized.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(hour12).padStart(2, '0')}:${mStr} ${period}`;
}

function toMinutesFromHHMM(time24: string): number {
  const normalized = normalizeTimeHHMM(time24, '09:00');
  const [h, m] = normalized.split(':').map(Number);
  return h * 60 + m;
}

function getLocalMinutesFromIso(iso?: string): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() * 60 + d.getMinutes();
}

export function evaluateAttendanceTags(
  log: Pick<
    AttendanceLog,
    'checkInTime' | 'checkOutTime' | 'status' | 'checkInTag' | 'checkOutTag' | 'shiftStartTime' | 'shiftEndTime'
  >,
  shift: DepartmentShiftConfig,
): {
  checkInTag: 'On Time' | 'Late';
  checkOutTag?: 'On Time' | 'Early Out';
  shiftStartTime: string;
  shiftEndTime: string;
} {
  const shiftStartTime = log.shiftStartTime || shift.startTime;
  const shiftEndTime = log.shiftEndTime || shift.endTime;

  let checkInTag: 'On Time' | 'Late';
  if (log.checkInTag) {
    checkInTag = log.checkInTag;
  } else {
    const inMins = getLocalMinutesFromIso(log.checkInTime);
    if (inMins !== null) {
      const cutoffMins = toMinutesFromHHMM(shiftStartTime) + shift.graceMinutes;
      checkInTag = inMins > cutoffMins ? 'Late' : 'On Time';
    } else {
      checkInTag = log.status === 'Late' ? 'Late' : 'On Time';
    }
  }

  let checkOutTag: 'On Time' | 'Early Out' | undefined = log.checkOutTag;
  if (!checkOutTag && log.checkOutTime) {
    const outMins = getLocalMinutesFromIso(log.checkOutTime);
    if (outMins !== null) {
      const endMins = toMinutesFromHHMM(shiftEndTime);
      checkOutTag = outMins < endMins ? 'Early Out' : 'On Time';
    }
  }

  return {
    checkInTag,
    checkOutTag,
    shiftStartTime,
    shiftEndTime,
  };
}

export interface PunctualityStats {
  score: number;
  totalCount: number;
  onTimeCount: number;
  lateCount: number;
  earlyOutCount: number;
}

export function calculatePunctualityStats(
  logs: AttendanceLog[],
  shiftRosters?: Record<string, DepartmentShiftConfig>,
): PunctualityStats {
  if (logs.length === 0) {
    return { score: 100, totalCount: 0, onTimeCount: 0, lateCount: 0, earlyOutCount: 0 };
  }
  let onTimeCount = 0;
  let lateCount = 0;
  let earlyOutCount = 0;
  for (const log of logs) {
    const shift = getShiftForDepartment(log.department, shiftRosters);
    const evaluated = evaluateAttendanceTags(log, shift);
    if (evaluated.checkInTag === 'On Time') {
      onTimeCount += 1;
    } else {
      lateCount += 1;
    }
    if (evaluated.checkOutTag === 'Early Out') {
      earlyOutCount += 1;
    }
  }
  const score = Math.round((onTimeCount / logs.length) * 100);
  return {
    score,
    totalCount: logs.length,
    onTimeCount,
    lateCount,
    earlyOutCount,
  };
}

// ---------------------------------------------------------------------------
// 2. Meeting Action Items Tracker Helpers
// ---------------------------------------------------------------------------

export function normalizeActionItemStatus(
  status: MeetingActionStatus,
): 'Todo' | 'In Progress' | 'Done' | 'Converted to Request' {
  if (status === 'Open' || status === 'Todo') return 'Todo';
  if (status === 'In Progress') return 'In Progress';
  if (status === 'Done' || status === 'Completed') return 'Done';
  return 'Converted to Request';
}

export function getNextActionTrackerStatus(
  status: MeetingActionStatus,
): 'Todo' | 'In Progress' | 'Done' {
  const norm = normalizeActionItemStatus(status);
  if (norm === 'Todo') return 'In Progress';
  if (norm === 'In Progress') return 'Done';
  return 'Todo';
}

export function isActionItemOpen(status: MeetingActionStatus): boolean {
  const norm = normalizeActionItemStatus(status);
  return norm === 'Todo' || norm === 'In Progress';
}

export function isActionItemOverdue(
  item: Pick<MeetingActionItem, 'dueDate' | 'status'>,
  todayStr: string = getTodayDateString(),
): boolean {
  if (!item.dueDate) return false;
  const norm = normalizeActionItemStatus(item.status);
  if (norm === 'Done') return false;
  return item.dueDate.slice(0, 10) < todayStr;
}

// ---------------------------------------------------------------------------
// 3. Document Expiry Alerts Helpers
// ---------------------------------------------------------------------------

export interface DocumentExpiryInfo {
  status: 'none' | 'valid' | 'expiring_soon' | 'expired';
  daysLeft: number;
  label: string;
}

export function getDocumentExpiryInfo(
  expiryDate?: string,
  todayStr: string = getTodayDateString(),
): DocumentExpiryInfo {
  const clean = (expiryDate ?? '').trim().slice(0, 10);
  if (!clean) {
    return { status: 'none', daysLeft: 0, label: 'No Expiry' };
  }
  const expMs = new Date(`${clean}T00:00:00`).getTime();
  const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
  if (Number.isNaN(expMs) || Number.isNaN(todayMs)) {
    return { status: 'none', daysLeft: 0, label: 'No Expiry' };
  }
  const daysLeft = Math.round((expMs - todayMs) / (1000 * 60 * 60 * 24));
  if (daysLeft < 0) {
    const overdueDays = Math.abs(daysLeft);
    return {
      status: 'expired',
      daysLeft,
      label: `Expired ${overdueDays}d ago`,
    };
  }
  if (daysLeft === 0) {
    return {
      status: 'expiring_soon',
      daysLeft: 0,
      label: 'Expires Today',
    };
  }
  if (daysLeft <= 30) {
    return {
      status: 'expiring_soon',
      daysLeft,
      label: `Expiring in ${daysLeft}d`,
    };
  }
  return {
    status: 'valid',
    daysLeft,
    label: `Expires ${formatShortDate(clean)}`,
  };
}

// ---------------------------------------------------------------------------
// 4. Safe External URL Validation & Calendar Conflict Detection
// ---------------------------------------------------------------------------

export function sanitizeExternalHttpUrl(rawUrl?: string | null): string | null {
  const raw = (rawUrl ?? '').trim();
  if (!raw || /[\u0000-\u001F\u007F]/.test(raw)) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const SAFE_UPLOAD_DATA_URL_REGEX =
  /^data:(?:application\/pdf|image\/(?:png|jpeg|jpg|webp|gif)|text\/(?:plain|csv)|application\/msword|application\/zip|application\/vnd\.(?:ms-excel|openxmlformats-officedocument\.(?:wordprocessingml\.document|spreadsheetml\.sheet)))(?:;[a-z0-9.+-]+=[^;,]+)*;base64,[A-Za-z0-9+/=]+$/i;

export function sanitizeSafeUploadDataUrl(rawUrl?: string | null): string | null {
  const raw = (rawUrl ?? '').trim();
  if (!raw || /[\u0000-\u001F\u007F]/.test(raw)) return null;
  if (raw.startsWith('blob:')) {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'blob:' ? raw : null;
    } catch {
      return null;
    }
  }
  if (SAFE_UPLOAD_DATA_URL_REGEX.test(raw)) {
    return raw;
  }
  return null;
}

export function sanitizeUserFacingErrorText(
  rawMessage?: string | null,
  fallback = 'Something went wrong while completing your request. Please try again.',
): string {
  const raw = (rawMessage ?? '').trim();
  if (!raw) return fallback;
  const lower = raw.toLowerCase();

  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials') ||
    lower.includes('invalid email or password') ||
    lower.includes('invalid corporate credentials') ||
    lower.includes('invalid corporate email or password')
  ) {
    return 'Username or email password is incorrect';
  }
  if (lower.includes('email not confirmed')) {
    return raw;
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('err_network') ||
    lower.includes('timeout') ||
    lower.includes('timed out')
  ) {
    return 'Unable to reach the cloud service right now. Changes remain saved locally.';
  }
  if (
    lower.includes('permission denied') ||
    lower.includes('row-level security') ||
    lower.includes('rls') ||
    lower.includes('jwt') ||
    lower.includes('unauthorized') ||
    lower.includes('not authorized')
  ) {
    return 'You do not have permission to perform this action, or your session needs to be refreshed.';
  }
  if (lower.includes('duplicate key') || lower.includes('unique constraint')) {
    return 'A record with these details already exists.';
  }
  if (
    lower.includes('pgrst') ||
    lower.includes('postgres') ||
    lower.includes('relation "') ||
    lower.includes('column "') ||
    lower.includes('syntax error at or near') ||
    lower.includes('schema cache') ||
    lower.includes('nexops_') ||
    lower.includes('user_access') ||
    lower.includes('vite_') ||
    lower.includes('stack trace') ||
    /\bat\s+[^\s]+\s+\([^)]+:\d+:\d+\)/.test(raw)
  ) {
    return 'Unable to complete the cloud sync operation. Changes are safely preserved locally.';
  }

  const scrubbed = raw
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[redacted]')
    .replace(/\b((?:api[_-]?key|apikey|token|secret|password)\s*[:=]\s*)[^\s,;)"']+/gi, '$1[redacted]')
    .replace(/([?&](?:apikey|api_key|token|access_token|secret)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/https?:\/\/(?:ais-(?:dev|pre)-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app|localhost|127\.0\.0\.1)(?::\d+)?[^\s]*/gi, '[internal-url]')
    .replace(/\s+/g, ' ')
    .trim();

  if (!scrubbed || scrubbed.startsWith('{') || scrubbed.startsWith('[')) {
    return fallback;
  }
  return scrubbed.length > 180 ? `${scrubbed.slice(0, 177)}...` : scrubbed;
}

export interface CalendarConflictItem {
  id: string;
  title: string;
  time: string;
  source: 'calendar' | 'meeting';
  reasons: string[];
}

export function detectCalendarConflicts(
  candidate: {
    id?: string;
    date: string;
    time: string;
    locationOrLink?: string;
    attendees?: string[];
  },
  existingEvents: CalendarEvent[],
  meetings: MeetingMinute[],
): CalendarConflictItem[] {
  const cleanDate = (candidate.date ?? '').slice(0, 10);
  if (!cleanDate) return [];

  const candMins = toMinutesFromHHMM(candidate.time || '09:00');
  const candLocation = (candidate.locationOrLink ?? '').trim().toLowerCase();
  const candAttendees = new Set(
    (candidate.attendees ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean),
  );

  if (!candLocation && candAttendees.size === 0) {
    return [];
  }

  const conflicts: CalendarConflictItem[] = [];

  for (const ev of existingEvents) {
    if (candidate.id && ev.id === candidate.id) continue;
    if ((ev.date ?? '').slice(0, 10) !== cleanDate) continue;

    const evMins = toMinutesFromHHMM(ev.time || '09:00');
    if (Math.abs(candMins - evMins) >= 60) continue;

    const reasons: string[] = [];
    const evLocation = (ev.locationOrLink ?? '').trim().toLowerCase();
    if (candLocation && evLocation && candLocation === evLocation) {
      reasons.push(`Room/Link conflict (${ev.locationOrLink})`);
    }

    const evPeople = new Set(
      [
        ...(ev.attendees ?? []),
        ev.createdBy,
        ev.createdByEmail,
      ]
        .map((p) => (p ?? '').trim().toLowerCase())
        .filter(Boolean),
    );
    const sharedAttendees = Array.from(candAttendees).filter((a) => evPeople.has(a));
    if (sharedAttendees.length > 0) {
      reasons.push(`Attendee busy (${sharedAttendees.join(', ')})`);
    }

    if (reasons.length > 0) {
      conflicts.push({
        id: ev.id,
        title: ev.title,
        time: ev.time || '09:00',
        source: 'calendar',
        reasons,
      });
    }
  }

  for (const mom of meetings) {
    if ((mom.meetingDate ?? '').slice(0, 10) !== cleanDate) continue;
    const momTime = '10:00';
    const momMins = toMinutesFromHHMM(momTime);
    if (Math.abs(candMins - momMins) >= 60) continue;

    const momPeople = new Set(
      [...(mom.attendees ?? []), mom.facilitator]
        .map((p) => (p ?? '').trim().toLowerCase())
        .filter(Boolean),
    );
    const sharedAttendees = Array.from(candAttendees).filter((a) => momPeople.has(a));
    if (sharedAttendees.length > 0) {
      conflicts.push({
        id: `mom-${mom.id}`,
        title: `${mom.code}: ${mom.title}`,
        time: momTime,
        source: 'meeting',
        reasons: [`MoM attendee overlap (${sharedAttendees.join(', ')})`],
      });
    }
  }

  return conflicts;
}

// ---------------------------------------------------------------------------
// 5. Announcement Expiry & Per-User Dismiss Helpers
// ---------------------------------------------------------------------------

export function isAnnouncementActive(
  ann: Pick<CompanyAnnouncement, 'archived' | 'expiresAt'>,
  nowMs: number = Date.now(),
): boolean {
  if (ann.archived) return false;
  if (!ann.expiresAt) return true;
  const expMs = new Date(ann.expiresAt).getTime();
  if (Number.isNaN(expMs)) return true;
  return expMs > nowMs;
}

function getDismissedAnnouncementsStorageKey(email?: string | null): string {
  const safe = (email ?? 'guest').trim().toLowerCase() || 'guest';
  return `nexops_dismissed_announcements_v1_${safe}`;
}

export function loadDismissedAnnouncementIds(email?: string | null): string[] {
  try {
    const raw = localStorage.getItem(getDismissedAnnouncementsStorageKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function saveDismissedAnnouncementIds(email: string | null | undefined, ids: string[]): void {
  try {
    localStorage.setItem(
      getDismissedAnnouncementsStorageKey(email),
      JSON.stringify(Array.from(new Set(ids)).slice(0, 50)),
    );
  } catch {
    // Ignore storage errors
  }
}

// ---------------------------------------------------------------------------
// 6. Personal Bookmarks / Quick Launch Bar Helpers
// ---------------------------------------------------------------------------

export function getDefaultQuickBookmarks(
  role: Role,
  isSuperAdmin: boolean,
): QuickBookmark[] {
  const now = new Date().toISOString();
  const base: QuickBookmark[] = [
    { id: 'bm-dashboard', label: 'Executive KPIs', kind: 'module', section: 'dashboard', createdAt: now },
    { id: 'bm-requests', label: 'Requests & Queue', kind: 'module', section: 'requests', createdAt: now },
    { id: 'bm-vault', label: 'Document Vault', kind: 'module', section: 'vault', createdAt: now },
    { id: 'bm-calendar', label: 'Calendar', kind: 'module', section: 'calendar', createdAt: now },
  ];
  if (isSuperAdmin && role === 'Admin') {
    base.push({
      id: 'bm-settings',
      label: 'Admin Panel',
      kind: 'module',
      section: 'settings',
      createdAt: now,
    });
  }
  return base;
}

function getQuickBookmarksStorageKey(email?: string | null): string {
  const safe = (email ?? 'guest').trim().toLowerCase() || 'guest';
  return `nexops_quick_bookmarks_v1_${safe}`;
}

export function sanitizeQuickBookmarks(
  raw: unknown,
  role: Role,
  isSuperAdmin: boolean,
): QuickBookmark[] {
  if (!Array.isArray(raw)) {
    return getDefaultQuickBookmarks(role, isSuperAdmin);
  }
  const allowedSections = new Set<NavSection>([
    'dashboard',
    'requests',
    'projects',
    'assets',
    'sops',
    'vault',
    'pdf_extractor',
    'leaves',
    'meetings',
    'calendar',
    'holiday_calendar',
    'our_people',
    'trips',
    'mailchat',
    'org_chart',
    'focus_mode',
    'sla_tracker',
    'ooo_coverage',
    'workspace',
    'user_settings',
    ...(isSuperAdmin && role === 'Admin'
      ? (['bottleneck_radar', 'audit', 'settings'] as NavSection[])
      : []),
  ]);

  const cleaned: QuickBookmark[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const bm = item as Partial<QuickBookmark>;
    const label = typeof bm.label === 'string' ? bm.label.trim().slice(0, 40) : '';
    if (!label) continue;
    if (bm.kind === 'module' && bm.section && allowedSections.has(bm.section)) {
      cleaned.push({
        id: typeof bm.id === 'string' && bm.id ? bm.id : `bm-${bm.section}`,
        label,
        kind: 'module',
        section: bm.section,
        createdAt: typeof bm.createdAt === 'string' ? bm.createdAt : new Date().toISOString(),
      });
    } else if (bm.kind === 'url') {
      const safeUrl = sanitizeExternalHttpUrl(bm.url);
      if (!safeUrl) continue;
      cleaned.push({
        id:
          typeof bm.id === 'string' && bm.id
            ? bm.id
            : `bm-url-${Math.random().toString(36).slice(2, 8)}`,
        label,
        kind: 'url',
        url: safeUrl,
        createdAt: typeof bm.createdAt === 'string' ? bm.createdAt : new Date().toISOString(),
      });
    }
  }
  return cleaned;
}

export function loadQuickBookmarks(
  email: string | null | undefined,
  role: Role,
  isSuperAdmin: boolean,
): QuickBookmark[] {
  try {
    const raw = localStorage.getItem(getQuickBookmarksStorageKey(email));
    if (!raw) return getDefaultQuickBookmarks(role, isSuperAdmin);
    return sanitizeQuickBookmarks(JSON.parse(raw), role, isSuperAdmin);
  } catch {
    return getDefaultQuickBookmarks(role, isSuperAdmin);
  }
}

export function saveQuickBookmarks(
  email: string | null | undefined,
  bookmarks: QuickBookmark[],
): void {
  try {
    localStorage.setItem(getQuickBookmarksStorageKey(email), JSON.stringify(bookmarks));
  } catch {
    // Ignore storage errors
  }
}

// ---------------------------------------------------------------------------
// 7. Automated Shift & Attendance Summary Report Builders
// ---------------------------------------------------------------------------

export interface AttendanceSummaryRow {
  key: string;
  employeeId: string;
  name: string;
  email: string;
  department: string;
  presentDays: number;
  totalHours: number;
  lateCount: number;
  earlyOutCount: number;
  onTimeCount: number;
  punctualityScore: number;
  leaveStatus: 'On Leave' | 'Pending Leave' | 'Available';
}

export function buildAttendanceSummaryRows(params: {
  attendanceLogs: AttendanceLog[];
  leaves: LeaveRequest[];
  teamMembers: TeamMember[];
  shiftRosters?: Record<string, DepartmentShiftConfig>;
  startDate: string;
  endDate: string;
  department: string;
}): AttendanceSummaryRow[] {
  const {
    attendanceLogs,
    leaves,
    teamMembers,
    shiftRosters,
    startDate,
    endDate,
    department,
  } = params;
  const today = getTodayDateString();
  const cleanStart = startDate.trim() || '0000-01-01';
  const cleanEnd = endDate.trim() || '9999-12-31';

  const rosterMembers = teamMembers.filter(
    (m) =>
      m.active !== false &&
      (m.approvalStatus ?? 'approved') === 'approved' &&
      (department === 'All' || m.department === department),
  );

  type Bucket = {
    key: string;
    employeeId: string;
    name: string;
    email: string;
    department: string;
    logs: AttendanceLog[];
  };

  const buckets = new Map<string, Bucket>();

  for (const m of rosterMembers) {
    const emailKey = (m.email || m.id).trim().toLowerCase();
    buckets.set(emailKey, {
      key: emailKey,
      employeeId: m.employeeId,
      name: m.name,
      email: m.email,
      department: m.department,
      logs: [],
    });
  }

  for (const log of attendanceLogs) {
    const logDate = (log.attendanceDate || '').slice(0, 10);
    if (logDate < cleanStart || logDate > cleanEnd) continue;
    if (department !== 'All' && log.department !== department) continue;

    const emailKey = (log.userEmail || log.userId || log.userName).trim().toLowerCase();
    const existing = buckets.get(emailKey);
    if (existing) {
      existing.logs.push(log);
    } else {
      buckets.set(emailKey, {
        key: emailKey,
        employeeId: log.employeeId,
        name: log.userName,
        email: log.userEmail,
        department: log.department,
        logs: [log],
      });
    }
  }

  const rows: AttendanceSummaryRow[] = [];
  buckets.forEach((bucket) => {
    const stats = calculatePunctualityStats(bucket.logs, shiftRosters);
    const distinctDates = new Set(
      bucket.logs.map((l) => (l.attendanceDate || '').slice(0, 10)).filter(Boolean),
    );
    const totalHours = Number(
      bucket.logs
        .reduce((sum, l) => {
          if (typeof l.totalHours === 'number' && Number.isFinite(l.totalHours)) {
            return sum + l.totalHours;
          }
          if (l.checkInTime && l.checkOutTime) {
            const diff =
              (new Date(l.checkOutTime).getTime() - new Date(l.checkInTime).getTime()) /
              3600000;
            return sum + Math.max(0, Number.isFinite(diff) ? diff : 0);
          }
          return sum;
        }, 0)
        .toFixed(2),
    );

    const matchingLeaves = leaves.filter((lv) => {
      const emailMatch =
        lv.employeeEmail &&
        bucket.email &&
        lv.employeeEmail.trim().toLowerCase() === bucket.email.trim().toLowerCase();
      const idMatch = lv.employeeId && lv.employeeId === bucket.employeeId;
      const nameMatch = lv.employeeName.trim().toLowerCase() === bucket.name.trim().toLowerCase();
      return Boolean(emailMatch || idMatch || nameMatch);
    });

    const isOnLeaveToday = matchingLeaves.some(
      (lv) => lv.status === 'Approved' && lv.startDate <= today && lv.endDate >= today,
    );
    const isOnLeaveInWindow = matchingLeaves.some(
      (lv) => lv.status === 'Approved' && lv.startDate <= cleanEnd && lv.endDate >= cleanStart,
    );
    const hasPendingLeave = matchingLeaves.some(
      (lv) => isLeavePendingStatus(lv.status) && lv.startDate <= cleanEnd && lv.endDate >= cleanStart,
    );

    const leaveStatus: AttendanceSummaryRow['leaveStatus'] =
      isOnLeaveToday || isOnLeaveInWindow
        ? 'On Leave'
        : hasPendingLeave
          ? 'Pending Leave'
          : 'Available';

    rows.push({
      key: bucket.key,
      employeeId: bucket.employeeId,
      name: bucket.name,
      email: bucket.email,
      department: bucket.department,
      presentDays: distinctDates.size,
      totalHours,
      lateCount: stats.lateCount,
      earlyOutCount: stats.earlyOutCount,
      onTimeCount: stats.onTimeCount,
      punctualityScore: bucket.logs.length > 0 ? stats.score : 100,
      leaveStatus,
    });
  });

  return rows.sort((a, b) => {
    if (b.presentDays !== a.presentDays) return b.presentDays - a.presentDays;
    return a.name.localeCompare(b.name);
  });
}

export function exportAttendanceSummaryCsv(params: {
  companyName: string;
  startDate: string;
  endDate: string;
  department: string;
  preparedBy: string;
  rows: AttendanceSummaryRow[];
}): void {
  const lines: string[] = [
    [
      escapeCsvCell(`${params.companyName} - Shift & Attendance Summary Report`),
      escapeCsvCell(`Window: ${params.startDate} to ${params.endDate}`),
      escapeCsvCell(`Department: ${params.department}`),
      escapeCsvCell(`Prepared By: ${params.preparedBy}`),
    ].join(','),
    '',
    [
      'Employee ID',
      'Employee Name',
      'Email',
      'Department',
      'Present Days',
      'Total Working Hours',
      'On-Time Check-Ins',
      'Late Check-Ins',
      'Early Outs',
      'Punctuality Score (%)',
      'Leave Status',
    ].join(','),
    ...params.rows.map((r) =>
      [
        escapeCsvCell(r.employeeId),
        escapeCsvCell(r.name),
        escapeCsvCell(r.email),
        escapeCsvCell(r.department),
        escapeCsvCell(String(r.presentDays)),
        escapeCsvCell(r.totalHours.toFixed(2)),
        escapeCsvCell(String(r.onTimeCount)),
        escapeCsvCell(String(r.lateCount)),
        escapeCsvCell(String(r.earlyOutCount)),
        escapeCsvCell(`${r.punctualityScore}%`),
        escapeCsvCell(r.leaveStatus),
      ].join(','),
    ),
  ];

  const csvContent = lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = getTodayDateString();
  link.href = url;
  link.setAttribute('download', `nexops-attendance-summary-${dateStamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// 8. Focus / DND Mode, Smart Deadline Badges, OOO Coverage & Bottleneck Radar
// ---------------------------------------------------------------------------

export function isFocusModeCurrentlyActive(
  focusMode?: FocusModeState,
  nowMs: number = Date.now(),
): boolean {
  if (!focusMode?.enabled) return false;
  if (focusMode.duration === 'until_off' || !focusMode.untilAt) return true;
  const untilMs = new Date(focusMode.untilAt).getTime();
  if (Number.isNaN(untilMs)) return true;
  return nowMs < untilMs;
}

export function getFocusRemainingLabel(
  focusMode?: FocusModeState,
  nowMs: number = Date.now(),
): string {
  if (!isFocusModeCurrentlyActive(focusMode, nowMs)) return 'Off';
  if (!focusMode || focusMode.duration === 'until_off' || !focusMode.untilAt) {
    return 'Until Off';
  }
  const diffMs = Math.max(0, new Date(focusMode.untilAt).getTime() - nowMs);
  const mins = Math.max(1, Math.ceil(diffMs / 60_000));
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs}h ${rem}m left` : `${hrs}h left`;
  }
  return `${mins}m left`;
}

export type DeadlineBadgeKind =
  | 'Overdue'
  | 'Due Today'
  | 'Due Soon'
  | 'On Track'
  | 'Completed';

export interface DeadlineBadgeInfo {
  kind: DeadlineBadgeKind;
  label: string;
  tone: 'red' | 'amber' | 'emerald' | 'neutral';
  detail: string;
}

export function getDeadlineBadgeStatus(params: {
  dueDate?: string;
  completed?: boolean;
  completedLabel?: string;
  slaBreached?: boolean;
  slaApproaching?: boolean;
  nowMs?: number;
}): DeadlineBadgeInfo {
  const {
    dueDate,
    completed = false,
    completedLabel = 'Completed',
    slaBreached = false,
    slaApproaching = false,
    nowMs = Date.now(),
  } = params;

  if (completed) {
    return {
      kind: 'Completed',
      label: completedLabel,
      tone: 'neutral',
      detail: 'Completed / Closed',
    };
  }

  const todayStr = getTodayDateString(new Date(nowMs));
  const cleanDue = (dueDate || '').slice(0, 10);

  if (slaBreached || (cleanDue && cleanDue < todayStr)) {
    const days = cleanDue ? getOverdueDays(cleanDue) : 0;
    return {
      kind: 'Overdue',
      label: days > 0 ? `Overdue · ${days}d` : 'Overdue',
      tone: 'red',
      detail: cleanDue ? `Due ${cleanDue} (${days > 0 ? `${days}d overdue` : 'SLA breached'})` : 'SLA breached',
    };
  }

  if (cleanDue && cleanDue === todayStr) {
    return {
      kind: 'Due Today',
      label: 'Due Today',
      tone: 'amber',
      detail: `Due today (${cleanDue})`,
    };
  }

  if (cleanDue) {
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
    const dueMs = new Date(`${cleanDue}T00:00:00`).getTime();
    const diffDays =
      !Number.isNaN(todayMs) && !Number.isNaN(dueMs)
        ? Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24))
        : 99;
    if (slaApproaching || (diffDays >= 1 && diffDays <= 2)) {
      return {
        kind: 'Due Soon',
        label: diffDays <= 1 ? 'Due Soon · 1d' : `Due Soon · ${diffDays}d`,
        tone: 'amber',
        detail: `Due ${cleanDue} (${diffDays}d remaining)`,
      };
    }
    return {
      kind: 'On Track',
      label: 'On Track',
      tone: 'emerald',
      detail: `Due ${cleanDue} (${diffDays}d remaining)`,
    };
  }

  if (slaApproaching) {
    return {
      kind: 'Due Soon',
      label: 'Due Soon',
      tone: 'amber',
      detail: 'Approaching SLA deadline',
    };
  }

  return {
    kind: 'On Track',
    label: 'On Track',
    tone: 'emerald',
    detail: 'Within SLA target',
  };
}

export function isMemberOutOfOfficeActive(
  member: Pick<TeamMember, 'outOfOffice' | 'oooStartDate' | 'oooEndDate'>,
  todayStr: string = getTodayDateString(),
): boolean {
  if (!member.outOfOffice) return false;
  if (member.oooStartDate && member.oooStartDate > todayStr) return false;
  if (member.oooEndDate && member.oooEndDate < todayStr) return false;
  return true;
}

export function formatOooWindow(
  member: Pick<TeamMember, 'oooStartDate' | 'oooEndDate'>,
): string {
  const start = member.oooStartDate?.trim();
  const end = member.oooEndDate?.trim();
  if (start && end) {
    return `${formatShortDate(start)} – ${formatShortDate(end)}`;
  }
  if (end) return `Until ${formatShortDate(end)}`;
  if (start) return `From ${formatShortDate(start)}`;
  return 'Active until turned off';
}

export interface DepartmentHotspotRow {
  department: string;
  openRequests: number;
  overdueRequests: number;
  pendingLeaves: number;
  openActionItems: number;
  oooWithoutBackupCount: number;
  hotspotScore: number;
}

export interface BottleneckRadarHotspot {
  id: string;
  title: string;
  subtitle: string;
  count: number;
  severity: 'critical' | 'warning' | 'healthy';
  targetSection: NavSection;
  actionLabel: string;
}

export interface BottleneckRadarSummary {
  totalPendingApprovals: number;
  totalOverdueItems: number;
  oooCoverageGaps: number;
  hotspotDepartment: DepartmentHotspotRow | null;
  departmentHotspots: DepartmentHotspotRow[];
  hotspots: BottleneckRadarHotspot[];
}

export function buildBottleneckRadarSummary(params: {
  requests: OperationalRequest[];
  pendingEditorChanges: PendingEditorChange[];
  leaves: LeaveRequest[];
  teamMembers: TeamMember[];
  meetings: MeetingMinute[];
  sops: SopDocument[];
  vaultDocuments: DocumentVaultItem[];
  departments: string[];
  slaPolicy?: SlaPolicyConfig;
  nowMs?: number;
}): BottleneckRadarSummary {
  const {
    requests,
    pendingEditorChanges,
    leaves,
    teamMembers,
    meetings,
    sops,
    vaultDocuments,
    departments,
    slaPolicy = DEFAULT_SLA_POLICY,
    nowMs = Date.now(),
  } = params;
  const todayStr = getTodayDateString(new Date(nowMs));

  const openRequests = requests.filter(
    (r) => r.status !== 'Approved' && r.status !== 'Rejected',
  );
  const pendingApprovalRequests = openRequests.filter(
    (r) =>
      r.status === 'Submitted' ||
      r.status === 'Under QA Review' ||
      r.status === 'Revision Required',
  );
  const overdueRequests = openRequests.filter(
    (r) => getRequestSlaStatus(r, slaPolicy, nowMs).breached,
  );
  const pendingEditorCount = pendingEditorChanges.filter((c) => c.status === 'pending').length;
  const pendingLeaves = leaves.filter((l) => isLeavePendingStatus(l.status));
  const pendingUsersCount = teamMembers.filter(
    (m) => (m.approvalStatus ?? 'approved') === 'pending',
  ).length;
  const pendingSopWorkflows = sops.filter(
    (s) => s.workflowStatus === 'Submitted' || s.workflowStatus === 'Under Review',
  ).length;
  const pendingVaultWorkflows = vaultDocuments.filter(
    (d) => d.workflowStatus === 'Submitted' || d.workflowStatus === 'Under Review',
  ).length;

  const openActionItems = meetings.flatMap((m) =>
    m.actionItems.filter((a) => a.status !== 'Done' && a.status !== 'Completed'),
  );
  const overdueActionItems = openActionItems.filter(
    (a) => Boolean(a.dueDate && a.dueDate < todayStr),
  );
  const expiredVaultDocs = vaultDocuments.filter(
    (d) => Boolean(d.expiryDate && d.expiryDate < todayStr),
  );

  const oooWithoutBackupMembers = teamMembers.filter(
    (m) =>
      m.active !== false &&
      isMemberOutOfOfficeActive(m, todayStr) &&
      !m.delegateApproverId &&
      !m.delegateApproverName,
  );

  const deptSet = new Set<string>(departments);
  openRequests.forEach((r) => deptSet.add(r.department));
  pendingLeaves.forEach((l) => deptSet.add(l.department));

  const departmentHotspots: DepartmentHotspotRow[] = Array.from(deptSet)
    .map((dept) => {
      const deptOpen = openRequests.filter((r) => r.department === dept).length;
      const deptOverdue = overdueRequests.filter((r) => r.department === dept).length;
      const deptLeaves = pendingLeaves.filter((l) => l.department === dept).length;
      const deptActions = openActionItems.filter((a) => a.department === dept).length;
      const deptOooGaps = oooWithoutBackupMembers.filter((m) => m.department === dept).length;
      const hotspotScore =
        deptOverdue * 4 + deptOpen * 2 + deptLeaves * 2 + deptActions + deptOooGaps * 3;
      return {
        department: dept,
        openRequests: deptOpen,
        overdueRequests: deptOverdue,
        pendingLeaves: deptLeaves,
        openActionItems: deptActions,
        oooWithoutBackupCount: deptOooGaps,
        hotspotScore,
      };
    })
    .sort((a, b) => b.hotspotScore - a.hotspotScore);

  const hotspotDepartment =
    departmentHotspots.find((d) => d.hotspotScore > 0) ?? null;

  const totalPendingApprovals =
    pendingApprovalRequests.length +
    pendingEditorCount +
    pendingLeaves.length +
    pendingUsersCount +
    pendingSopWorkflows +
    pendingVaultWorkflows;

  const totalOverdueItems =
    overdueRequests.length + overdueActionItems.length + expiredVaultDocs.length;

  const hotspots: BottleneckRadarHotspot[] = [
    {
      id: 'overdue-requests',
      title: 'Overdue SLA Requests',
      subtitle:
        overdueRequests.length > 0
          ? `${overdueRequests.length} request${overdueRequests.length === 1 ? '' : 's'} breached SLA target`
          : 'Zero overdue operational requests',
      count: overdueRequests.length,
      severity: overdueRequests.length > 0 ? 'critical' : 'healthy',
      targetSection: 'requests',
      actionLabel: 'Open Queue',
    },
    {
      id: 'editor-approvals',
      title: 'Maker-Checker & Access Queue',
      subtitle: `${pendingEditorCount} editor change${pendingEditorCount === 1 ? '' : 's'} · ${pendingUsersCount} account approval${pendingUsersCount === 1 ? '' : 's'}`,
      count: pendingEditorCount + pendingUsersCount,
      severity: pendingEditorCount + pendingUsersCount > 0 ? 'warning' : 'healthy',
      targetSection: 'settings',
      actionLabel: 'Review Approvals',
    },
    {
      id: 'leave-approvals',
      title: 'Pending Leave Requests',
      subtitle:
        pendingLeaves.length > 0
          ? `${pendingLeaves.length} leave application${pendingLeaves.length === 1 ? '' : 's'} awaiting decision`
          : 'All leave approvals up to date',
      count: pendingLeaves.length,
      severity: pendingLeaves.length > 0 ? 'warning' : 'healthy',
      targetSection: 'leaves',
      actionLabel: 'Inspect Leaves',
    },
    {
      id: 'mom-overdue',
      title: 'Overdue MoM Action Items',
      subtitle:
        overdueActionItems.length > 0
          ? `${overdueActionItems.length} action item${overdueActionItems.length === 1 ? '' : 's'} past due date`
          : 'All meeting action items on schedule',
      count: overdueActionItems.length,
      severity: overdueActionItems.length > 0 ? 'critical' : 'healthy',
      targetSection: 'meetings',
      actionLabel: 'View MoM',
    },
  ];

  return {
    totalPendingApprovals,
    totalOverdueItems,
    oooCoverageGaps: oooWithoutBackupMembers.length,
    hotspotDepartment,
    departmentHotspots,
    hotspots,
  };
}

export const PRODUCTION_SHARE_ORIGIN = 'https://nexops-enterprise-hub.vercel.app';

export const SHAREABLE_NAV_SECTIONS: readonly NavSection[] = [
  'dashboard',
  'requests',
  'projects',
  'assets',
  'sops',
  'vault',
  'pdf_extractor',
  'leaves',
  'meetings',
  'calendar',
  'holiday_calendar',
  'our_people',
  'trips',
  'org_chart',
  'focus_mode',
  'sla_tracker',
  'ooo_coverage',
  'mailchat',
  'workspace',
];

const VALID_WORKSPACE_TOOLS: readonly WorkspaceToolType[] = [
  'gmail',
  'docs',
  'sheets',
  'forms',
];

export function resolveCleanShareOrigin(): string {
  const configuredOrigin =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env?.VITE_PUBLIC_APP_URL === 'string'
      ? import.meta.env.VITE_PUBLIC_APP_URL.trim().replace(/\/+$/, '')
      : '';
  if (configuredOrigin && /^https?:\/\//i.test(configuredOrigin)) {
    return configuredOrigin;
  }

  if (typeof window !== 'undefined' && window.location) {
    const hostname = (window.location.hostname || '').toLowerCase();
    const isEphemeralPreviewOrLocalHost =
      /^ais-(?:dev|pre)-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app$/i.test(hostname) ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0';
    if (isEphemeralPreviewOrLocalHost) {
      return PRODUCTION_SHARE_ORIGIN;
    }
    if (window.location.origin && /^https?:\/\//i.test(window.location.origin)) {
      return window.location.origin.replace(/\/+$/, '');
    }
  }

  return PRODUCTION_SHARE_ORIGIN;
}

export function buildShareableAppUrl(
  activeSection?: NavSection,
  activeWorkspaceTool?: WorkspaceToolType,
): string {
  const origin = resolveCleanShareOrigin();
  if (
    !activeSection ||
    activeSection === 'dashboard' ||
    !SHAREABLE_NAV_SECTIONS.includes(activeSection)
  ) {
    return origin;
  }

  const params = new URLSearchParams();
  params.set('section', activeSection);
  if (
    activeSection === 'workspace' &&
    activeWorkspaceTool &&
    VALID_WORKSPACE_TOOLS.includes(activeWorkspaceTool) &&
    activeWorkspaceTool !== 'gmail'
  ) {
    params.set('tool', activeWorkspaceTool);
  }
  return `${origin}/?${params.toString()}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below when iframe Permissions-Policy restricts async clipboard
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function normalizeTeamPolls(raw: unknown): TeamPoll[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return structuredClone(DEFAULT_TEAM_POLLS);
  }
  const normalized: TeamPoll[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<TeamPoll>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
    const question = typeof obj.question === 'string' && obj.question.trim() ? obj.question.trim() : '';
    const rawOpts = Array.isArray(obj.options) ? obj.options : [];
    const options = rawOpts
      .filter(
        (o): o is { id: string; label: string } =>
          Boolean(o) &&
          typeof o === 'object' &&
          typeof (o as { id?: unknown }).id === 'string' &&
          Boolean((o as { id: string }).id.trim()) &&
          typeof (o as { label?: unknown }).label === 'string' &&
          Boolean((o as { label: string }).label.trim()),
      )
      .map((o) => ({ id: o.id.trim(), label: o.label.trim() }));
    if (!id || !question || options.length < 2) continue;
    const validOptionIds = new Set(options.map((o) => o.id));
    const votesByUser: Record<string, string> = {};
    if (obj.votesByUser && typeof obj.votesByUser === 'object' && !Array.isArray(obj.votesByUser)) {
      for (const [rawVoter, rawChoice] of Object.entries(obj.votesByUser)) {
        const cleanVoter = rawVoter.trim().toLowerCase();
        if (cleanVoter && typeof rawChoice === 'string' && validOptionIds.has(rawChoice)) {
          votesByUser[cleanVoter] = rawChoice;
        }
      }
    }
    normalized.push({
      id,
      question,
      subtitle: typeof obj.subtitle === 'string' && obj.subtitle.trim() ? obj.subtitle.trim() : undefined,
      options,
      votesByUser,
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt.trim()
          ? obj.createdAt
          : new Date().toISOString(),
      createdBy:
        typeof obj.createdBy === 'string' && obj.createdBy.trim()
          ? obj.createdBy.trim()
          : 'NexOps Executive Office',
      createdByEmail:
        typeof obj.createdByEmail === 'string' && obj.createdByEmail.trim()
          ? obj.createdByEmail.trim()
          : undefined,
      active: obj.active !== false,
    });
  }
  return normalized.length > 0 ? normalized : structuredClone(DEFAULT_TEAM_POLLS);
}

const VALID_TRIP_TYPES: readonly TripType[] = [
  'One way',
  'Round trip',
  'Multi-stop / Field route',
];

const VALID_TRIP_STATUSES: readonly TripStatus[] = [
  'Pending Approval',
  'Approved',
  'In Progress',
  'Completed',
  'Rejected',
  'Cancelled',
];

export function normalizeTripRequests(raw: unknown): TripRequest[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: TripRequest[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<TripRequest>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
    const fromLocation =
      typeof obj.fromLocation === 'string' ? obj.fromLocation.trim() : '';
    const toLocation = typeof obj.toLocation === 'string' ? obj.toLocation.trim() : '';
    if (!id || !fromLocation || !toLocation || seen.has(id)) continue;
    seen.add(id);

    const tripType: TripType = VALID_TRIP_TYPES.includes(obj.tripType as TripType)
      ? (obj.tripType as TripType)
      : 'One way';
    const status: TripStatus = VALID_TRIP_STATUSES.includes(obj.status as TripStatus)
      ? (obj.status as TripStatus)
      : 'Pending Approval';

    normalized.push({
      id,
      code: typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim() : 'TRP-1000',
      requesterId: typeof obj.requesterId === 'string' ? obj.requesterId : '',
      requesterName: typeof obj.requesterName === 'string' ? obj.requesterName : 'Workspace Member',
      requesterEmail: typeof obj.requesterEmail === 'string' ? obj.requesterEmail : '',
      office: typeof obj.office === 'string' && obj.office.trim() ? obj.office.trim() : 'North Tower HQ · Main Campus',
      fromLocation,
      toLocation,
      tripType,
      requiredFrom: typeof obj.requiredFrom === 'string' ? obj.requiredFrom : new Date().toISOString().slice(0, 16),
      returnDateTime:
        tripType === 'Round trip' && typeof obj.returnDateTime === 'string' && obj.returnDateTime.trim()
          ? obj.returnDateTime.trim()
          : undefined,
      purpose: typeof obj.purpose === 'string' ? obj.purpose : '',
      projectId: typeof obj.projectId === 'string' && obj.projectId.trim() ? obj.projectId.trim() : undefined,
      projectName: typeof obj.projectName === 'string' && obj.projectName.trim() ? obj.projectName.trim() : 'General Corporate Operations',
      department: typeof obj.department === 'string' && obj.department.trim() ? obj.department.trim() : 'Operations',
      mobileNumber: typeof obj.mobileNumber === 'string' ? obj.mobileNumber : '',
      lineManagerId: typeof obj.lineManagerId === 'string' ? obj.lineManagerId : '',
      lineManagerName: typeof obj.lineManagerName === 'string' ? obj.lineManagerName : 'Line Manager',
      lineManagerEmail: typeof obj.lineManagerEmail === 'string' ? obj.lineManagerEmail : '',
      lineManagerTitle: typeof obj.lineManagerTitle === 'string' ? obj.lineManagerTitle : undefined,
      status,
      createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : new Date().toISOString(),
      updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : new Date().toISOString(),
      reviewedBy: typeof obj.reviewedBy === 'string' ? obj.reviewedBy : undefined,
      reviewedAt: typeof obj.reviewedAt === 'string' ? obj.reviewedAt : undefined,
      reviewerNotes: typeof obj.reviewerNotes === 'string' ? obj.reviewerNotes : undefined,
    });
  }
  return normalized.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/**
 * Deterministic comparator for user directory and RBAC tables.
 * Intentionally ignores presence/activity fields (lastActive, lastActiveAt, online status)
 * so rows stay still and predictable during live heartbeats and background syncs.
 */
export function compareTeamMembersStable(a: TeamMember, b: TeamMember): number {
  const aSuper = isSuperAdminEmail(a.email) || isSuperAdminEmployeeId(a.employeeId);
  const bSuper = isSuperAdminEmail(b.email) || isSuperAdminEmployeeId(b.employeeId);
  if (aSuper !== bSuper) return aSuper ? -1 : 1;

  const empA = (a.employeeId ?? '').trim();
  const empB = (b.employeeId ?? '').trim();
  if (empA && empB && empA !== empB) {
    const empDiff = empA.localeCompare(empB, undefined, {
      numeric: true,
      sensitivity: 'base',
    });
    if (empDiff !== 0) return empDiff;
  } else if (Boolean(empA) !== Boolean(empB)) {
    return empA ? -1 : 1;
  }

  const nameDiff = (a.name ?? '').localeCompare(b.name ?? '', undefined, {
    sensitivity: 'base',
  });
  if (nameDiff !== 0) return nameDiff;

  const emailDiff = (a.email ?? '')
    .trim()
    .toLowerCase()
    .localeCompare((b.email ?? '').trim().toLowerCase());
  if (emailDiff !== 0) return emailDiff;

  return (a.id ?? '').localeCompare(b.id ?? '');
}

export function sortTeamMembersStable(members: TeamMember[]): TeamMember[] {
  const seenIds = new Set<string>();
  const seenEmails = new Set<string>();
  const unique: TeamMember[] = [];
  for (const m of members) {
    const cleanId = (m.id ?? '').trim();
    const cleanEmail = (m.email ?? '').trim().toLowerCase();
    if (cleanId && seenIds.has(cleanId)) continue;
    if (cleanEmail && seenEmails.has(cleanEmail)) continue;
    if (cleanId) seenIds.add(cleanId);
    if (cleanEmail) seenEmails.add(cleanEmail);
    unique.push(m);
  }
  return unique.sort(compareTeamMembersStable);
}

export function upsertTeamMemberStable(
  members: TeamMember[],
  member: TeamMember,
  previousMatchId?: string,
): TeamMember[] {
  const cleanEmail = (member.email ?? '').trim().toLowerCase();
  const filtered = members.filter(
    (m) =>
      m.id !== member.id &&
      (!previousMatchId || m.id !== previousMatchId) &&
      (!cleanEmail || (m.email ?? '').trim().toLowerCase() !== cleanEmail),
  );
  return sortTeamMembersStable([...filtered, member]);
}

