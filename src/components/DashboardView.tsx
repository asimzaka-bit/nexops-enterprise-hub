import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarOff,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileOutput,
  FileText,
  Mail,
  Megaphone,
  MessageSquare,
  MessageSquareQuote,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AnnouncementPriorityTag,
  AnnouncementSeverity,
  AttendanceLog,
  CompanyAnnouncement,
  CompanyProject,
  CorporateThemeCombo,
  DEFAULT_SLA_POLICY,
  DocumentVaultItem,
  LeaveRequest,
  MeetingMinute,
  NavSection,
  OperationalRequest,
  PendingEditorChange,
  QuickBookmark,
  RequestStatus,
  Role,
  SlaPolicyConfig,
  SopDocument,
  TeamMember,
  TeamPoll,
} from '../types/nexops';
import {
  buildBottleneckRadarSummary,
  compareTeamMembersStable,
  convertCurrency,
  DepartmentScorecardRow,
  ExecutiveDepartmentAnalyticsRow,
  exportDepartmentScorecardCsv,
  exportExecutiveKpiSummaryCsv,
  formatCurrency,
  formatPresenceStatus,
  formatShortDate,
  formatTurnaroundDuration,
  getApprovalTurnaroundHours,
  getBudgetUtilizationPct,
  getOverdueDays,
  getRequestSlaStatus,
  getTimeOfDayGreeting,
  getTodayDateString,
  isRequestOverdue,
  isSuperAdminEmail,
  resolveLivePresenceOverride,
} from '../utils/storage';
import {
  BudgetHealthBar,
  OverdueBadge,
  PresenceBadge,
  PriorityBadge,
  SlaCountdownPill,
  StatusBadge,
} from './StatusIndicator';
import { UserAvatar } from './UserAvatar';
import { NexOpsLogo } from './NexOpsLogo';
import { QuickLaunchBar } from './QuickLaunchBar';
import { PinnedAnnouncementsCard } from './PinnedAnnouncementsCard';
import { WeatherAndMapSection } from './WeatherLocationWidgets';
import {
  buildDefaultWorkersView,
  CORPORATE_20_PROJECTS,
  mergeCorporateBaselineProjects,
} from '../data/enterpriseDataset';
import { ExecutiveAnalyticsCharts } from './ExecutiveAnalyticsCharts';
import { ExecutiveEmployeesSection } from './ExecutiveEmployeesSection';
import {
  buildUnifiedExecutiveEmployees,
  computeDepartmentAttendanceSummary,
  doesDepartmentMatch,
  resolveExecutiveDepartments,
} from '../utils/executiveEmployees';
import { ProjectVisualAsset } from './ProjectVisualAsset';
import { ProjectWorkHistoryModal } from './ProjectWorkHistoryModal';
import { TeamFeedbackPollsCard } from './TeamFeedbackPollsCard';

interface DashboardViewProps {
  companyName: string;
  currentUser: TeamMember;
  teamMembers?: TeamMember[];
  onlinePresenceKeys?: Set<string>;
  recentlyOfflineKeys?: Set<string>;
  requests: OperationalRequest[];
  projects: CompanyProject[];
  attendanceLogs: AttendanceLog[];
  announcements: CompanyAnnouncement[];
  teamPolls?: TeamPoll[];
  pendingEditorChanges?: PendingEditorChange[];
  leaves?: LeaveRequest[];
  meetings?: MeetingMinute[];
  sops?: SopDocument[];
  vaultDocuments?: DocumentVaultItem[];
  activeRole: Role;
  departments: string[];
  slaPolicy?: SlaPolicyConfig;
  onOpenRequest: (request: OperationalRequest) => void;
  onNavigateToQueue: (statusFilter?: RequestStatus | 'All') => void;
  onNavigateToOverdueQueue?: () => void;
  onNavigateToProjects?: () => void;
  onNavigateToSection?: (section: NavSection) => void;
  onOpenExecutiveReport: () => void;
  onExportScorecardSuccess?: (deptCount: number) => void;
  onPublishAnnouncement: (payload: {
    title: string;
    message: string;
    severity: AnnouncementSeverity;
    priorityTag: AnnouncementPriorityTag;
    pinned: boolean;
    expiresAt?: string;
  }) => void;
  onEditAnnouncement: (announcement: CompanyAnnouncement) => void;
  onDeleteAnnouncement: (announcementId: string) => void;
  onTogglePinAnnouncement: (announcementId: string) => void;
  onArchiveAnnouncement?: (announcementId: string) => void;
  onRestoreAnnouncement?: (announcementId: string) => void;
  highlightedNoticeId?: string | null;
  onClearHighlightedNotice?: () => void;
  onVoteTeamPoll?: (pollId: string, optionId: string) => Promise<void> | void;
  onCreateTeamPoll?: (payload: { question: string; subtitle?: string; options: string[] }) => void;
  onDeleteTeamPoll?: (pollId: string) => void;
  quickBookmarks?: QuickBookmark[];
  onUpdateQuickBookmarks?: (next: QuickBookmark[]) => void;
  teamChatEnabled?: boolean;
  unreadMailCount?: number;
  unreadChatCount?: number;
  onNavigateToMail?: () => void;
  onNavigateToChat?: () => void;
  weatherCity?: string;
  weatherUnit?: 'C' | 'F';
  timeFormat?: '12h' | '24h';
  timezone?: string;
  corporateTheme?: CorporateThemeCombo;
  onNotify?: (
    title: string,
    description?: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
  ) => void;
}

function LiveClockLabel({
  timeFormat = '12h',
  timezone,
}: {
  timeFormat?: '12h' | '24h';
  timezone?: string;
}) {
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTick(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formattedTime = useMemo(() => {
    const dt = new Date(tick);
    const options: Intl.DateTimeFormatOptions = {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: timeFormat !== '24h',
    };
    if (timezone && timezone.trim()) {
      try {
        return new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone }).format(dt);
      } catch {
        // Fallback to browser local timezone if custom string is invalid
      }
    }
    return new Intl.DateTimeFormat('en-US', options).format(dt);
  }, [tick, timeFormat, timezone]);

  return <span className="font-mono tabular-nums">{formattedTime}</span>;
}

const STATUS_ORDER: { status: RequestStatus; barColor: string }[] = [
  { status: 'Approved', barColor: 'bg-emerald-600' },
  { status: 'Under QA Review', barColor: 'bg-amber-500' },
  { status: 'Submitted', barColor: 'bg-indigo-600' },
  { status: 'Revision Required', barColor: 'bg-rose-600' },
  { status: 'Draft', barColor: 'bg-slate-400' },
  { status: 'Rejected', barColor: 'bg-rose-800' },
];

const DASHBOARD_THEME_MAP: Record<
  CorporateThemeCombo,
  {
    bannerShell: string;
    bannerDividerTop: string;
    salutationText: string;
    dotText: string;
    clockIcon: string;
    metaText: string;
    metaAccent: string;
    onlineCount: string;
    onlineTotal: string;
    verticalDivider: string;
    actionBtn: string;
    mailIcon: string;
    mailBadge: string;
    chatIcon: string;
    brandBadge: string;
    brandSubtext: string;
    kpiCardAccent: string;
    kpiCardHover: string;
  }
> = {
  executive_navy: {
    bannerShell: 'border-[#1E293B] bg-[#0F172A] text-white shadow-sm',
    bannerDividerTop: 'border-white/10',
    salutationText: 'text-sky-300',
    dotText: 'text-slate-500',
    clockIcon: 'text-sky-300/80',
    metaText: 'text-slate-300',
    metaAccent: 'text-white',
    onlineCount: 'text-slate-100',
    onlineTotal: 'text-slate-400',
    verticalDivider: 'bg-white/15',
    actionBtn:
      'border-white/15 bg-white/10 text-white hover:border-white/25 hover:bg-white/15 focus-visible:outline-sky-400',
    mailIcon: 'text-sky-300',
    mailBadge: 'bg-sky-400 text-slate-950',
    chatIcon: 'text-emerald-300',
    brandBadge: 'border-white/15 bg-slate-950/60 text-white',
    brandSubtext: 'text-slate-300',
    kpiCardAccent: 'border-t-2 border-t-[#1E3A8A] dark:border-t-sky-400',
    kpiCardHover: 'hover:border-sky-200 dark:hover:border-sky-800/70',
  },
  corporate_charcoal: {
    bannerShell: 'border-[#2C3440] bg-[#1F242D] text-white shadow-sm',
    bannerDividerTop: 'border-white/10',
    salutationText: 'text-[#93C5FD]',
    dotText: 'text-slate-500',
    clockIcon: 'text-[#93C5FD]/80',
    metaText: 'text-slate-300',
    metaAccent: 'text-white',
    onlineCount: 'text-slate-100',
    onlineTotal: 'text-slate-400',
    verticalDivider: 'bg-white/15',
    actionBtn:
      'border-[#3A4A5E] bg-[#28313E] text-white hover:border-[#4B6380] hover:bg-[#313D4D] focus-visible:outline-[#60A5FA]',
    mailIcon: 'text-[#93C5FD]',
    mailBadge: 'bg-[#3B6E9C] text-white',
    chatIcon: 'text-emerald-300',
    brandBadge: 'border-[#3A4A5E] bg-[#141820]/80 text-white',
    brandSubtext: 'text-slate-300',
    kpiCardAccent: 'border-t-2 border-t-[#3B6E9C] dark:border-t-[#60A5FA]',
    kpiCardHover: 'hover:border-[#93C5FD]/60 dark:hover:border-[#3B6E9C]/70',
  },
  boardroom_indigo: {
    bannerShell: 'border-[#2B336B] bg-[#1E244D] text-white shadow-sm',
    bannerDividerTop: 'border-indigo-200/15',
    salutationText: 'text-indigo-200',
    dotText: 'text-indigo-300/60',
    clockIcon: 'text-indigo-200/80',
    metaText: 'text-indigo-100/85',
    metaAccent: 'text-white',
    onlineCount: 'text-white',
    onlineTotal: 'text-indigo-200/75',
    verticalDivider: 'bg-indigo-200/20',
    actionBtn:
      'border-indigo-300/20 bg-indigo-950/50 text-white hover:border-indigo-300/35 hover:bg-indigo-900/60 focus-visible:outline-indigo-300',
    mailIcon: 'text-indigo-200',
    mailBadge: 'bg-indigo-400 text-slate-950',
    chatIcon: 'text-emerald-300',
    brandBadge: 'border-indigo-300/20 bg-[#11162B]/80 text-white',
    brandSubtext: 'text-indigo-200',
    kpiCardAccent: 'border-t-2 border-t-[#3730A3] dark:border-t-indigo-400',
    kpiCardHover: 'hover:border-indigo-200 dark:hover:border-indigo-800/80',
  },
  enterprise_forest: {
    bannerShell: 'border-[#23433B] bg-[#152E28] text-white shadow-sm',
    bannerDividerTop: 'border-emerald-200/15',
    salutationText: 'text-emerald-200',
    dotText: 'text-emerald-300/60',
    clockIcon: 'text-emerald-200/80',
    metaText: 'text-emerald-100/85',
    metaAccent: 'text-white',
    onlineCount: 'text-white',
    onlineTotal: 'text-emerald-200/75',
    verticalDivider: 'bg-emerald-200/20',
    actionBtn:
      'border-emerald-300/20 bg-[#1B3A32] text-white hover:border-emerald-300/35 hover:bg-[#21473E] focus-visible:outline-emerald-300',
    mailIcon: 'text-emerald-200',
    mailBadge: 'bg-emerald-400 text-slate-950',
    chatIcon: 'text-emerald-300',
    brandBadge: 'border-emerald-300/20 bg-[#0E201C]/80 text-white',
    brandSubtext: 'text-emerald-200',
    kpiCardAccent: 'border-t-2 border-t-[#1F5C4E] dark:border-t-emerald-400',
    kpiCardHover: 'hover:border-emerald-200 dark:hover:border-emerald-800/80',
  },
};

export function DashboardView({
  companyName,
  currentUser,
  teamMembers = [],
  onlinePresenceKeys,
  recentlyOfflineKeys,
  requests,
  projects,
  attendanceLogs,
  announcements,
  teamPolls = [],
  pendingEditorChanges = [],
  leaves = [],
  meetings = [],
  sops = [],
  vaultDocuments = [],
  activeRole,
  departments,
  slaPolicy = DEFAULT_SLA_POLICY,
  onOpenRequest,
  onNavigateToQueue,
  onNavigateToOverdueQueue,
  onNavigateToProjects,
  onNavigateToSection,
  onOpenExecutiveReport,
  onExportScorecardSuccess,
  onPublishAnnouncement,
  onEditAnnouncement,
  onDeleteAnnouncement,
  onTogglePinAnnouncement,
  onArchiveAnnouncement,
  onRestoreAnnouncement,
  highlightedNoticeId,
  onClearHighlightedNotice,
  onVoteTeamPoll,
  onCreateTeamPoll,
  onDeleteTeamPoll,
  quickBookmarks = [],
  onUpdateQuickBookmarks,
  teamChatEnabled = true,
  unreadMailCount = 0,
  unreadChatCount = 0,
  onNavigateToMail,
  onNavigateToChat,
  weatherCity,
  weatherUnit = 'C',
  timeFormat = '12h',
  timezone,
  corporateTheme = 'executive_navy',
  onNotify,
}: DashboardViewProps) {
  const dashTheme = DASHBOARD_THEME_MAP[corporateTheme] ?? DASHBOARD_THEME_MAP.executive_navy;
  const isAdmin = activeRole === 'Admin';
  const isNoticeAdmin = isAdmin && isSuperAdminEmail(currentUser.email);
  const todayStr = getTodayDateString();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dashboardTab, setDashboardTab] = useState<'overview' | 'analytics' | 'employees'>(
    'overview',
  );
  const [teamPresenceExpanded, setTeamPresenceExpanded] = useState(false);
  const [historyProject, setHistoryProject] = useState<CompanyProject | null>(null);

  const bottleneckRadar = useMemo(() => {
    if (!isNoticeAdmin) return null;
    return buildBottleneckRadarSummary({
      requests,
      pendingEditorChanges,
      leaves,
      teamMembers,
      meetings,
      sops,
      vaultDocuments,
      departments,
      slaPolicy,
      nowMs,
    });
  }, [
    isNoticeAdmin,
    requests,
    pendingEditorChanges,
    leaves,
    teamMembers,
    meetings,
    sops,
    vaultDocuments,
    departments,
    slaPolicy,
    nowMs,
  ]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const greeting = useMemo(
    () => getTimeOfDayGreeting(currentUser.name, new Date(nowMs)),
    [currentUser.name, nowMs],
  );

  const localDateLabel = useMemo(
    () =>
      new Date(nowMs).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }),
    [nowMs],
  );

  const activeDirectoryWithPresence = useMemo(() => {
    const approved = teamMembers.filter(
      (m) =>
        m.active &&
        ((m.approvalStatus ?? 'approved') === 'approved' || isSuperAdminEmail(m.email)),
    );
    return [...approved]
      .sort(compareTeamMembersStable)
      .map((member) => {
        const ts = member.lastActiveAt || member.lastActive;
        const liveOverride = resolveLivePresenceOverride(
          member,
          onlinePresenceKeys,
          recentlyOfflineKeys,
        );
        const presence = formatPresenceStatus(ts, nowMs, liveOverride);
        return {
          member,
          presence,
          liveOverride,
        };
      });
  }, [teamMembers, nowMs, onlinePresenceKeys, recentlyOfflineKeys]);

  const onlineMembersCount = useMemo(
    () => activeDirectoryWithPresence.filter((item) => item.presence.isOnline).length,
    [activeDirectoryWithPresence],
  );

  // Notice Board Modal & Confirm State (Sole Super Admin Only)
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<CompanyAnnouncement | null>(null);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [noticeTag, setNoticeTag] = useState<AnnouncementPriorityTag>('General');
  const [noticePinned, setNoticePinned] = useState(true);
  const [noticeExpiresAt, setNoticeExpiresAt] = useState('');
  const [noticeError, setNoticeError] = useState<string | null>(null);

  const openPostNotice = () => {
    setEditingNotice(null);
    setNoticeTitle('');
    setNoticeMessage('');
    setNoticeTag('General');
    setNoticePinned(true);
    setNoticeExpiresAt('');
    setNoticeError(null);
    setNoticeModalOpen(true);
  };

  const openEditNotice = (notice: CompanyAnnouncement) => {
    setEditingNotice(notice);
    setNoticeTitle(notice.title);
    setNoticeMessage(notice.message);
    setNoticeTag(
      notice.priorityTag ??
        (notice.severity === 'urgent' ? 'Urgent' : notice.severity === 'warning' ? 'HR' : 'General'),
    );
    setNoticePinned(Boolean(notice.pinned));
    if (notice.expiresAt) {
      const dt = new Date(notice.expiresAt);
      if (!Number.isNaN(dt.getTime())) {
        const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
        setNoticeExpiresAt(localIso);
      } else {
        setNoticeExpiresAt('');
      }
    } else {
      setNoticeExpiresAt('');
    }
    setNoticeError(null);
    setNoticeModalOpen(true);
  };

  const handleNoticeSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isNoticeAdmin) return;
    if (!noticeTitle.trim()) {
      setNoticeError('Notice title is required.');
      return;
    }
    if (!noticeMessage.trim()) {
      setNoticeError('Notice message body is required.');
      return;
    }

    let normalizedExpiresAt: string | undefined;
    if (noticeExpiresAt.trim()) {
      const parsedExp = new Date(noticeExpiresAt);
      if (Number.isNaN(parsedExp.getTime())) {
        setNoticeError('Please enter a valid expiry date and time.');
        return;
      }
      normalizedExpiresAt = parsedExp.toISOString();
    }

    const mappedSeverity: AnnouncementSeverity =
      noticeTag === 'Urgent' ? 'urgent' : noticeTag === 'HR' ? 'warning' : 'info';

    if (editingNotice) {
      onEditAnnouncement({
        ...editingNotice,
        title: noticeTitle.trim(),
        message: noticeMessage.trim(),
        priorityTag: noticeTag,
        severity: mappedSeverity,
        pinned: noticePinned,
        expiresAt: normalizedExpiresAt,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onPublishAnnouncement({
        title: noticeTitle.trim(),
        message: noticeMessage.trim(),
        severity: mappedSeverity,
        priorityTag: noticeTag,
        pinned: noticePinned,
        expiresAt: normalizedExpiresAt,
      });
    }

    setNoticeModalOpen(false);
    setEditingNotice(null);
  };

  const requestMetrics = useMemo(() => {
    const total = requests.length;
    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    let rejected = 0;
    let pendingApp = 0;
    let revReq = 0;
    let decided = 0;
    let submitted = 0;
    let underQa = 0;

    for (const r of requests) {
      if (r.status === 'Draft' || r.status === 'Submitted') pending += 1;
      if (r.status === 'Under QA Review' || r.status === 'Revision Required') inProgress += 1;
      if (r.status === 'Approved') {
        completed += 1;
        decided += 1;
      } else if (r.status === 'Rejected') {
        rejected += 1;
        decided += 1;
      } else if (r.status === 'Revision Required') {
        revReq += 1;
        decided += 1;
      }
      if (r.status === 'Submitted' || r.status === 'Under QA Review') pendingApp += 1;
      if (r.status === 'Submitted') submitted += 1;
      if (r.status === 'Under QA Review') underQa += 1;
    }

    return {
      totalRequests: total,
      pendingCount: pending,
      inProgressCount: inProgress,
      completedCount: completed,
      rejectedCount: rejected,
      pendingApproval: pendingApp,
      revisionRequired: revReq,
      approvedCount: completed,
      decidedCount: decided,
      submittedCount: submitted,
      underQaCount: underQa,
      approvalRate: decided > 0 ? Math.round((completed / decided) * 100) : 0,
    };
  }, [requests]);

  const {
    totalRequests,
    pendingCount,
    inProgressCount,
    completedCount,
    rejectedCount,
    pendingApproval,
    revisionRequired,
    approvedCount,
    decidedCount,
    submittedCount,
    underQaCount,
    approvalRate,
  } = requestMetrics;

  const portfolioProjects = useMemo(
    () => mergeCorporateBaselineProjects(projects.length > 0 ? projects : CORPORATE_20_PROJECTS),
    [projects],
  );

  const unifiedEmployees = useMemo(
    () =>
      buildUnifiedExecutiveEmployees({
        teamMembers,
        currentUser,
        onlinePresenceKeys,
        recentlyOfflineKeys,
      }),
    [teamMembers, currentUser, onlinePresenceKeys, recentlyOfflineKeys],
  );

  const workforceSummary = useMemo(() => {
    let workspaceCount = 0;
    let managersCount = 0;
    let clearedCount = 0;
    let pendingCount = 0;
    let droppedCount = 0;
    let salaryPoolPkr = 0;
    let bonusPoolPkr = 0;

    for (const emp of unifiedEmployees) {
      if (emp.source === 'Test & Workspace') workspaceCount += 1;
      if (emp.isManager) managersCount += 1;
      if (emp.approvalOutcome === 'Passed' || emp.approvalOutcome === 'Active') clearedCount += 1;
      else if (emp.approvalOutcome === 'Pending') pendingCount += 1;
      else droppedCount += 1;
      salaryPoolPkr += emp.salary;
      bonusPoolPkr += emp.bonuses;
    }

    const passedProjectsCount = portfolioProjects.filter(
      (p) => (p.outcomeStatus ?? (p.status === 'Completed' ? 'Passed' : 'Active')) === 'Passed',
    ).length;
    const activeProjectsCount = portfolioProjects.filter(
      (p) =>
        (p.outcomeStatus ??
          (p.status === 'Completed' ? 'Passed' : p.status === 'On Hold' ? 'Dropped' : 'Active')) ===
        'Active',
    ).length;
    const droppedProjectsCount = portfolioProjects.filter(
      (p) => (p.outcomeStatus ?? (p.status === 'On Hold' ? 'Dropped' : 'Active')) === 'Dropped',
    ).length;

    return {
      totalEmployeesCount: unifiedEmployees.length,
      workspaceCount,
      managersCount,
      clearedCount,
      pendingEmployeesCount: pendingCount,
      droppedEmployeesCount: droppedCount,
      salaryPoolPkr,
      bonusPoolPkr,
      totalCompensationPoolPkr: salaryPoolPkr + bonusPoolPkr,
      passedProjectsCount,
      activeProjectsCount,
      droppedProjectsCount,
    };
  }, [unifiedEmployees, portfolioProjects]);

  const displayDepartments = useMemo(
    () =>
      resolveExecutiveDepartments({
        configuredDepartments: departments,
        employees: unifiedEmployees,
        requestDepartments: requests.map((r) => r.department),
        attendanceDepartments: attendanceLogs.map((a) => a.department),
        projectDepartments: portfolioProjects.map((p) => p.department),
      }),
    [departments, unifiedEmployees, requests, attendanceLogs, portfolioProjects],
  );

  const todayAttendanceLogs = useMemo(
    () => attendanceLogs.filter((a) => a.attendanceDate === todayStr),
    [attendanceLogs, todayStr],
  );

  const departmentAnalyticsRows: ExecutiveDepartmentAnalyticsRow[] = useMemo(
    () =>
      displayDepartments.map((dept) => {
        const deptReqs = requests.filter((r) => doesDepartmentMatch(r.department, dept));
        const deptAttToday = todayAttendanceLogs.filter((a) =>
          doesDepartmentMatch(a.department, dept),
        );
        const deptProjects = portfolioProjects.filter((p) =>
          doesDepartmentMatch(p.department, dept),
        );
        const deptEmployees = unifiedEmployees.filter((e) =>
          doesDepartmentMatch(e.department, dept),
        );
        const uniqueAttEmails = new Set(
          deptAttToday.map((a) => a.userEmail.trim().toLowerCase()).filter(Boolean),
        );
        const liveAttCount =
          uniqueAttEmails.size > 0 ? uniqueAttEmails.size : deptAttToday.length;
        const attSummary = computeDepartmentAttendanceSummary({
          department: dept,
          employees: unifiedEmployees,
          todayLogsCount: liveAttCount,
        });

        const lateToday = deptAttToday.filter((a) => a.status === 'Late').length;
        const completedShiftToday = deptAttToday.filter((a) => a.status === 'Completed').length;
        const presentToday = Math.max(0, attSummary.presentCount - lateToday - completedShiftToday);

        if (deptReqs.length > 0) {
          return {
            department: dept,
            totalTasks: deptReqs.length,
            pendingCount: deptReqs.filter((r) => r.status === 'Draft' || r.status === 'Submitted')
              .length,
            inProgressCount: deptReqs.filter(
              (r) => r.status === 'Under QA Review' || r.status === 'Revision Required',
            ).length,
            completedCount: deptReqs.filter((r) => r.status === 'Approved').length,
            rejectedCount: deptReqs.filter((r) => r.status === 'Rejected').length,
            presentToday,
            lateToday,
            completedShiftToday,
          };
        }

        const passedInDept =
          deptEmployees.filter((e) => e.approvalOutcome === 'Passed').length +
          deptProjects.filter(
            (p) =>
              (p.outcomeStatus ?? (p.status === 'Completed' ? 'Passed' : 'Active')) === 'Passed',
          ).length;
        const activeInDept =
          deptEmployees.filter((e) => e.approvalOutcome === 'Active').length +
          deptProjects.filter(
            (p) =>
              (p.outcomeStatus ??
                (p.status === 'Completed'
                  ? 'Passed'
                  : p.status === 'On Hold'
                    ? 'Dropped'
                    : 'Active')) === 'Active',
          ).length;
        const pendingInDept = deptEmployees.filter((e) => e.approvalOutcome === 'Pending').length;
        const droppedInDept =
          deptEmployees.filter(
            (e) => e.approvalOutcome === 'Dropped' || e.approvalOutcome === 'Deactivated',
          ).length +
          deptProjects.filter(
            (p) =>
              (p.outcomeStatus ?? (p.status === 'On Hold' ? 'Dropped' : 'Active')) === 'Dropped',
          ).length;

        return {
          department: dept,
          totalTasks: passedInDept + activeInDept + pendingInDept + droppedInDept,
          pendingCount: pendingInDept,
          inProgressCount: activeInDept,
          completedCount: passedInDept,
          rejectedCount: droppedInDept,
          presentToday,
          lateToday,
          completedShiftToday,
        };
      }),
    [displayDepartments, requests, todayAttendanceLogs, portfolioProjects, unifiedEmployees],
  );

  const totalStaffPresentToday = useMemo(
    () =>
      departmentAnalyticsRows.reduce(
        (sum, row) => sum + row.presentToday + row.lateToday + row.completedShiftToday,
        0,
      ),
    [departmentAnalyticsRows],
  );

  const maxDeptCount = useMemo(
    () => Math.max(1, ...departmentAnalyticsRows.map((d) => d.totalTasks)),
    [departmentAnalyticsRows],
  );

  // SVG Donut chart geometry (r = 52, circumference = 2 * pi * 52 = 326.7256)
  const donutRadius = 52;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const hasLiveRequests = totalRequests > 0;
  const donutTotalCount = hasLiveRequests
    ? totalRequests
    : workforceSummary.totalEmployeesCount + portfolioProjects.length;
  const donutCompletedCount = hasLiveRequests
    ? completedCount
    : workforceSummary.clearedCount + workforceSummary.passedProjectsCount;
  const donutInProgressCount = hasLiveRequests
    ? inProgressCount
    : workforceSummary.activeProjectsCount;
  const donutPendingCount = hasLiveRequests
    ? pendingCount
    : workforceSummary.pendingEmployeesCount;
  const donutRejectedCount = hasLiveRequests
    ? rejectedCount
    : workforceSummary.droppedEmployeesCount + workforceSummary.droppedProjectsCount;
  const completionPct =
    donutTotalCount > 0 ? Math.round((donutCompletedCount / donutTotalCount) * 100) : 0;

  const donutSegments = useMemo(
    () => [
      {
        label: hasLiveRequests ? 'Completed' : 'Passed / Cleared',
        count: donutCompletedCount,
        stroke: '#059669',
        dotClass: 'bg-emerald-600',
        queueFilter: 'Approved' as const,
      },
      {
        label: hasLiveRequests ? 'In Progress' : 'Active Projects',
        count: donutInProgressCount,
        stroke: '#d97706',
        dotClass: 'bg-amber-600',
        queueFilter: 'Under QA Review' as const,
      },
      {
        label: hasLiveRequests ? 'Pending' : 'Pending Review',
        count: donutPendingCount,
        stroke: '#4f46e5',
        dotClass: 'bg-indigo-600',
        queueFilter: 'Submitted' as const,
      },
      {
        label: hasLiveRequests ? 'Rejected' : 'Dropped / Inactive',
        count: donutRejectedCount,
        stroke: '#be123c',
        dotClass: 'bg-rose-700',
        queueFilter: 'Rejected' as const,
      },
    ],
    [
      hasLiveRequests,
      donutCompletedCount,
      donutInProgressCount,
      donutPendingCount,
      donutRejectedCount,
    ],
  );

  const approvedActiveMembers = useMemo(
    () =>
      teamMembers.filter(
        (m) =>
          m.active &&
          ((m.approvalStatus ?? 'approved') === 'approved' || isSuperAdminEmail(m.email)),
      ),
    [teamMembers],
  );

  const scorecardRows: DepartmentScorecardRow[] = useMemo(
    () =>
      displayDepartments.map((dept) => {
        const deptRequests = requests.filter((r) => doesDepartmentMatch(r.department, dept));
        const deptProjects = portfolioProjects.filter((p) =>
          doesDepartmentMatch(p.department, dept),
        );
        const deptEmployees = unifiedEmployees.filter((e) =>
          doesDepartmentMatch(e.department, dept),
        );

        const total =
          deptRequests.length > 0
            ? deptRequests.length
            : deptEmployees.length + deptProjects.length;
        const approved =
          deptRequests.length > 0
            ? deptRequests.filter((r) => r.status === 'Approved').length
            : deptEmployees.filter((e) => e.approvalOutcome === 'Passed' || e.approvalOutcome === 'Active')
                .length +
              deptProjects.filter(
                (p) =>
                  (p.outcomeStatus ?? (p.status === 'Completed' ? 'Passed' : 'Active')) ===
                  'Passed',
              ).length;
        const decided =
          deptRequests.length > 0
            ? deptRequests.filter(
                (r) =>
                  r.status === 'Approved' ||
                  r.status === 'Rejected' ||
                  r.status === 'Revision Required',
              ).length
            : total;
        const approvalRatePct = decided > 0 ? Math.round((approved / decided) * 100) : 0;
        const overdue = deptRequests.filter((r) => isRequestOverdue(r, slaPolicy, nowMs)).length;

        const withinSlaCount = deptRequests.filter((r) => {
          const sla = getRequestSlaStatus(r, slaPolicy, nowMs);
          if (r.status === 'Approved') return sla.metSla !== false;
          if (r.status === 'Rejected') return true;
          return !sla.breached;
        }).length;
        const slaCompliancePct =
          deptRequests.length > 0 ? Math.round((withinSlaCount / deptRequests.length) * 100) : 100;

        const turnaroundValues = deptRequests
          .map((r) => getApprovalTurnaroundHours(r))
          .filter((h): h is number => h !== null);
        const avgTurnaroundHours =
          turnaroundValues.length > 0
            ? turnaroundValues.reduce((sum, h) => sum + h, 0) / turnaroundValues.length
            : null;

        const deptAttToday = todayAttendanceLogs.filter((a) =>
          doesDepartmentMatch(a.department, dept),
        );
        const uniqueAttEmails = new Set(
          deptAttToday.map((a) => a.userEmail.trim().toLowerCase()).filter(Boolean),
        );
        const liveAttCount =
          uniqueAttEmails.size > 0 ? uniqueAttEmails.size : deptAttToday.length;
        const attSummary = computeDepartmentAttendanceSummary({
          department: dept,
          employees: unifiedEmployees,
          todayLogsCount: liveAttCount,
        });
        const activeStaffCount =
          attSummary.staffCount > 0
            ? attSummary.staffCount
            : approvedActiveMembers.filter((m) => doesDepartmentMatch(m.department, dept)).length;
        const attendanceTodayCount = attSummary.presentCount;
        const attendanceRatePct = attSummary.ratePct;

        const avgChecklistPct =
          deptRequests.length > 0
            ? Math.round(
                deptRequests.reduce((sum, r) => {
                  const items = r.checklist.length;
                  if (items === 0) return sum + 100;
                  const checked = r.checklist.filter((c) => c.checked).length;
                  return sum + (checked / items) * 100;
                }, 0) / deptRequests.length,
              )
            : approvalRatePct;

        return {
          department: dept,
          totalRequests: total,
          approvedCount: approved,
          approvalRatePct,
          overdueCount: overdue,
          avgChecklistPct,
          slaCompliancePct,
          avgTurnaroundHours,
          activeStaffCount,
          attendanceTodayCount,
          attendanceRatePct,
        };
      }),
    [
      displayDepartments,
      requests,
      portfolioProjects,
      unifiedEmployees,
      slaPolicy,
      nowMs,
      approvedActiveMembers,
      todayAttendanceLogs,
    ],
  );

  const handleDownloadScorecard = () => {
    exportDepartmentScorecardCsv(scorecardRows);
    onExportScorecardSuccess?.(scorecardRows.length);
  };

  const handleExportExecutiveKpiCsv = () => {
    exportExecutiveKpiSummaryCsv({
      companyName,
      dateStamp: todayStr,
      totalTasks: donutTotalCount,
      pendingCount: donutPendingCount,
      inProgressCount: donutInProgressCount,
      completedCount: donutCompletedCount,
      rejectedCount: donutRejectedCount,
      departmentRows: departmentAnalyticsRows,
    });
    onExportScorecardSuccess?.(departmentAnalyticsRows.length);
  };

  const overdueCount = useMemo(
    () => requests.filter((r) => isRequestOverdue(r, slaPolicy, nowMs)).length,
    [requests, slaPolicy, nowMs],
  );
  const approachingSlaCount = useMemo(
    () =>
      requests.filter((r) => {
        const sla = getRequestSlaStatus(r, slaPolicy, nowMs);
        return !sla.breached && sla.approaching;
      }).length,
    [requests, slaPolicy, nowMs],
  );

  const overallSlaCompliancePct = useMemo(() => {
    if (requests.length === 0) return 100;
    const compliant = requests.filter((r) => {
      const sla = getRequestSlaStatus(r, slaPolicy, nowMs);
      if (r.status === 'Approved') return sla.metSla !== false;
      if (r.status === 'Rejected') return true;
      return !sla.breached;
    }).length;
    return Math.round((compliant / requests.length) * 100);
  }, [requests, slaPolicy, nowMs]);

  const overallAvgTurnaroundHours = useMemo(() => {
    const vals = requests
      .map((r) => getApprovalTurnaroundHours(r))
      .filter((h): h is number => h !== null);
    if (vals.length === 0) return null;
    return vals.reduce((sum, h) => sum + h, 0) / vals.length;
  }, [requests]);

  const { portfolioBudgetPkr, portfolioSpendPkr, portfolioUtilPct, overBudgetProjectsCount } =
    useMemo(() => {
      const budget = portfolioProjects.reduce(
        (sum, p) =>
          sum + convertCurrency(p.amountReceived ?? p.estimatedBudget ?? 0, p.currency || 'PKR', 'PKR'),
        0,
      );
      const spend = portfolioProjects.reduce(
        (sum, p) =>
          sum + convertCurrency(p.amountInvested ?? p.actualSpend ?? 0, p.currency || 'PKR', 'PKR'),
        0,
      );
      const util = getBudgetUtilizationPct(budget, spend);
      const overCount = portfolioProjects.filter(
        (p) =>
          getBudgetUtilizationPct(
            p.amountReceived ?? p.estimatedBudget ?? 0,
            p.amountInvested ?? p.actualSpend ?? 0,
          ) > 100,
      ).length;
      return {
        portfolioBudgetPkr: budget,
        portfolioSpendPkr: spend,
        portfolioUtilPct: util,
        overBudgetProjectsCount: overCount,
      };
    }, [portfolioProjects]);

  const urgentRequests = useMemo(
    () =>
      requests
        .filter(
          (r) =>
            r.status !== 'Approved' &&
            r.status !== 'Rejected' &&
            (isRequestOverdue(r, slaPolicy, nowMs) ||
              r.priority === 'Urgent' ||
              r.priority === 'High' ||
              r.status === 'Revision Required'),
        )
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
        .slice(0, 6),
    [requests, slaPolicy, nowMs],
  );

  const slaBreachedRequests = useMemo(
    () =>
      requests
        .filter((r) => isRequestOverdue(r, slaPolicy, nowMs))
        .sort(
          (a, b) =>
            getRequestSlaStatus(b, slaPolicy, nowMs).overdueHours -
            getRequestSlaStatus(a, slaPolicy, nowMs).overdueHours,
        ),
    [requests, slaPolicy, nowMs],
  );

  const scrollToEmployeesLedger = () => {
    const el = document.getElementById('executive-employees-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      setDashboardTab('employees');
    }
  };

  const kpis = useMemo(() => {
    const overallPassDenominator =
      decidedCount > 0
        ? decidedCount
        : workforceSummary.totalEmployeesCount + portfolioProjects.length;
    const overallPassNumerator =
      decidedCount > 0
        ? approvedCount
        : workforceSummary.clearedCount + workforceSummary.passedProjectsCount;
    const overallPassRatePct =
      overallPassDenominator > 0
        ? Math.round((overallPassNumerator / overallPassDenominator) * 100)
        : 0;

    return [
      {
        label: 'Total Workforce & Test Accounts',
        value: workforceSummary.totalEmployeesCount.toLocaleString(),
        trend: `${workforceSummary.workspaceCount} live test · ${workforceSummary.managersCount} managers`,
        trendPositive: true,
        icon: Users,
        accent: 'text-indigo-600 dark:text-indigo-400',
        onClick: scrollToEmployeesLedger,
      },
      {
        label: 'Payroll & Bonuses Balance (PKR)',
        value: formatCurrency(workforceSummary.totalCompensationPoolPkr, 'PKR'),
        trend: `Incl. ${formatCurrency(workforceSummary.bonusPoolPkr, 'PKR')} bonuses`,
        trendPositive: true,
        icon: Wallet,
        accent: 'text-emerald-600 dark:text-emerald-400',
        onClick: scrollToEmployeesLedger,
      },
      {
        label: totalRequests > 0 ? 'Projects & Active Requests' : 'Enterprise Projects Portfolio',
        value:
          totalRequests > 0
            ? `${portfolioProjects.length} / ${totalRequests}`
            : portfolioProjects.length,
        trend:
          totalRequests > 0
            ? `${pendingApproval} pending QA · ${submittedCount} awaiting`
            : `${workforceSummary.passedProjectsCount} completed · ${workforceSummary.activeProjectsCount} active`,
        trendPositive: revisionRequired === 0,
        icon: FileText,
        accent: 'text-amber-600 dark:text-amber-400',
        onClick: () =>
          totalRequests > 0
            ? onNavigateToQueue('All')
            : onNavigateToProjects?.(),
      },
      {
        label: decidedCount > 0 ? 'Overall Approval Rate' : 'Workforce & Portfolio Pass Rate',
        value: `${overallPassRatePct}%`,
        trend:
          decidedCount > 0
            ? `${approvedCount} of ${decidedCount} reviewed`
            : `${overallPassNumerator.toLocaleString()} of ${overallPassDenominator.toLocaleString()} cleared`,
        trendPositive: overallPassRatePct >= 70,
        icon: CheckCircle2,
        accent: 'text-emerald-600 dark:text-emerald-400',
        onClick: () =>
          decidedCount > 0 ? onNavigateToQueue('Approved') : scrollToEmployeesLedger(),
      },
    ];
  }, [
    workforceSummary,
    portfolioProjects.length,
    totalRequests,
    pendingApproval,
    submittedCount,
    revisionRequired,
    decidedCount,
    approvedCount,
    onNavigateToQueue,
    onNavigateToProjects,
  ]);

  let cumulativeOffset = 0;

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 overflow-x-clip sm:space-y-6">
      {/* Horizontal Top Greeting & Workspace Quick-Comms Banner */}
      <section
        aria-label="Personalized Workspace Banner"
        className={`flex min-w-0 flex-col justify-between gap-4 rounded-xl border px-4 py-4 transition-colors sm:px-6 sm:py-5 xl:flex-row xl:items-center ${dashTheme.bannerShell}`}
      >
        {/* Left: User Avatar, Time-of-Day Greeting, Live Time, Name & Workspace/Department Context */}
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <UserAvatar
            name={currentUser.name}
            avatarUrl={currentUser.avatarUrl}
            sizeClass="h-12 w-12 sm:h-14 sm:w-14"
            roundedClass="rounded-full"
          />
          <div className="min-w-0">
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium ${dashTheme.metaText}`}>
              <span className={`font-semibold ${dashTheme.salutationText}`}>
                {greeting.salutation}
              </span>
              <span aria-hidden="true" className={dashTheme.dotText}>
                ·
              </span>
              <span className={`inline-flex items-center gap-1 ${dashTheme.metaAccent}`}>
                <Clock className={`h-3.5 w-3.5 ${dashTheme.clockIcon}`} aria-hidden="true" />
                <LiveClockLabel timeFormat={timeFormat} timezone={timezone} />
              </span>
              <span aria-hidden="true" className={`hidden sm:inline ${dashTheme.dotText}`}>
                ·
              </span>
              <span className="hidden sm:inline">{localDateLabel}</span>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="break-words font-display text-lg font-bold tracking-tight text-white sm:text-xl">
                {currentUser.name}
              </h2>
              <span
                title={
                  isNoticeAdmin
                    ? currentUser.signOffTitle || 'Primary Super Administrator'
                    : currentUser.signOffTitle || currentUser.title || activeRole
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white/95"
              >
                <ShieldCheck className={`h-3 w-3 shrink-0 ${dashTheme.clockIcon}`} aria-hidden="true" />
                <span>
                  {isNoticeAdmin
                    ? 'Super Admin'
                    : currentUser.signOffTitle || currentUser.title || activeRole}
                </span>
              </span>
            </div>

            <p className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${dashTheme.metaText}`}>
              <span className={`font-semibold ${dashTheme.metaAccent}`}>{companyName}</span>
              <span aria-hidden="true" className={dashTheme.dotText}>
                ·
              </span>
              <span>{currentUser.department}</span>
              <span aria-hidden="true" className={dashTheme.dotText}>
                ·
              </span>
              <span className={`font-mono tabular-nums ${dashTheme.metaAccent}`}>
                {currentUser.employeeId}
              </span>
              <span aria-hidden="true" className={`sm:hidden ${dashTheme.dotText}`}>
                ·
              </span>
              <span className="sm:hidden">{localDateLabel}</span>
            </p>
          </div>
        </div>

        {/* Right: Online Status/Count, Email & Chat Quick Actions, and Workspace Brand Badge */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-t pt-3 xl:justify-end xl:border-t-0 xl:pt-0 ${dashTheme.bannerDividerTop}`}
        >
          {/* Online Status & Team Count */}
          <div className="flex flex-wrap items-center gap-2.5">
            <PresenceBadge
              lastActiveAt={currentUser.lastActiveAt || currentUser.lastActive}
              nowMs={nowMs}
              isOnlineOverride={resolveLivePresenceOverride(
                currentUser,
                onlinePresenceKeys,
                recentlyOfflineKeys,
              )}
            />
            <span className={`font-mono text-xs font-semibold tabular-nums ${dashTheme.onlineCount}`}>
              {onlineMembersCount} Online
              <span className={dashTheme.onlineTotal}>
                {' '}
                / {activeDirectoryWithPresence.length}
              </span>
            </span>
          </div>

          <span
            aria-hidden="true"
            className={`hidden h-7 w-px sm:inline-block ${dashTheme.verticalDivider}`}
          />

          {/* Quick Action Icons: Email & Chat (Chat gated on global Super-Admin toggle) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onNavigateToMail ? onNavigateToMail() : onNavigateToSection?.('mailchat')
              }
              title="Open Enterprise Mail"
              aria-label={
                unreadMailCount > 0
                  ? `Open Enterprise Mail (${unreadMailCount} unread)`
                  : 'Open Enterprise Mail'
              }
              className={`relative inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 ${dashTheme.actionBtn}`}
            >
              <Mail className={`h-4 w-4 shrink-0 ${dashTheme.mailIcon}`} aria-hidden="true" />
              <span className="hidden sm:inline">Email</span>
              {unreadMailCount > 0 && (
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${dashTheme.mailBadge}`}
                >
                  {unreadMailCount}
                </span>
              )}
            </button>

            {teamChatEnabled && (
              <button
                type="button"
                onClick={() =>
                  onNavigateToChat ? onNavigateToChat() : onNavigateToSection?.('mailchat')
                }
                title="Open Live Team Chat"
                aria-label={
                  unreadChatCount > 0
                    ? `Open Live Team Chat (${unreadChatCount} unread)`
                    : 'Open Live Team Chat'
                }
                className={`relative inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 ${dashTheme.actionBtn}`}
              >
                <MessageSquare
                  className={`h-4 w-4 shrink-0 ${dashTheme.chatIcon}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Chat</span>
                {unreadChatCount > 0 && (
                  <span className="rounded bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                    {unreadChatCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Workspace Brand Badge on Far Right */}
          <div
            className={`hidden items-center gap-2.5 rounded-xl border px-3.5 py-2 sm:flex ${dashTheme.brandBadge}`}
          >
            <NexOpsLogo size={30} surface="dark" title={companyName} />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-xs font-bold tracking-tight text-white">
                NexOps Hub
              </p>
              <p className={`truncate text-[10px] ${dashTheme.brandSubtext}`}>
                Enterprise Operations
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Dedicated Pin & Quick Launch Section (Scoped Strictly to Executive KPIs) */}
      {onUpdateQuickBookmarks && onNavigateToSection && (
        <QuickLaunchBar
          bookmarks={quickBookmarks}
          activeSection="dashboard"
          activeRole={activeRole}
          isSuperAdmin={isNoticeAdmin}
          teamChatEnabled={teamChatEnabled}
          onSelectSection={onNavigateToSection}
          onUpdateBookmarks={onUpdateQuickBookmarks}
        />
      )}

      {/* Executive Action Strip with Dynamic SLA Status & Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 sm:gap-3">
          <span className="font-semibold text-slate-900 dark:text-slate-100">Executive Governance Snapshot</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span className="tabular-nums">
            {overdueCount > 0 ? (
              <button
                type="button"
                onClick={() =>
                  onNavigateToOverdueQueue ? onNavigateToOverdueQueue() : onNavigateToQueue('All')
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
              >
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-600" />
                </span>
                <span>
                  {overdueCount} SLA Breach{overdueCount > 1 ? 'es' : ''} require attention
                </span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>All active SLAs on track</span>
              </span>
            )}
          </span>
          {approachingSlaCount > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 tabular-nums dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
                {approachingSlaCount} approaching SLA
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-slate-700 tabular-nums dark:text-slate-300">
            <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            {totalStaffPresentToday.toLocaleString()} Staff Active / Clocked In Today
          </span>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {/* Sub-Tab Toggle: Overview vs Department & SLA Analytics */}
          <div
            role="tablist"
            aria-label="Dashboard view mode"
            className="inline-flex max-w-full items-center overflow-x-auto rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={dashboardTab === 'overview'}
              onClick={() => setDashboardTab('overview')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                dashboardTab === 'overview'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dashboardTab === 'analytics'}
              onClick={() => setDashboardTab('analytics')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                dashboardTab === 'analytics'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Department &amp; SLA Analytics
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dashboardTab === 'employees'}
              onClick={() => setDashboardTab('employees')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                dashboardTab === 'employees'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              All Employees &amp; Fields
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExecutiveKpiCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export KPI Summary CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenExecutiveReport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 whitespace-nowrap"
          >
            <FileOutput className="h-3.5 w-3.5" />
            <span>Generate Official Report</span>
          </button>
        </div>
      </div>

      {dashboardTab === 'employees' && (
        <ExecutiveEmployeesSection
          currentUser={currentUser}
          teamMembers={teamMembers}
          onlinePresenceKeys={onlinePresenceKeys}
          recentlyOfflineKeys={recentlyOfflineKeys}
          nowMs={nowMs}
          onNotify={onNotify}
        />
      )}

      {dashboardTab === 'analytics' && (
        <ExecutiveAnalyticsCharts
          requests={requests}
          attendanceLogs={attendanceLogs}
          teamMembers={teamMembers}
          departments={departments}
          unifiedEmployees={unifiedEmployees}
          portfolioProjects={portfolioProjects}
        />
      )}

      {dashboardTab === 'overview' && (
        <>
      {/* Pinned Announcements & Team Feedback Row */}
      <section
        aria-label="Pinned Announcements and Team Feedback"
        className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2"
      >
        <PinnedAnnouncementsCard
          announcements={announcements}
          currentUserEmail={currentUser.email}
          isNoticeAdmin={isNoticeAdmin}
          nowMs={nowMs}
          highlightedNoticeId={highlightedNoticeId}
          onClearHighlightedNotice={onClearHighlightedNotice}
          onOpenPostNotice={openPostNotice}
          onOpenEditNotice={openEditNotice}
          onDeleteAnnouncement={onDeleteAnnouncement}
          onTogglePinAnnouncement={onTogglePinAnnouncement}
          onArchiveAnnouncement={onArchiveAnnouncement}
          onRestoreAnnouncement={onRestoreAnnouncement}
        />

        <TeamFeedbackPollsCard
          polls={teamPolls}
          voterKey={currentUser.email || currentUser.id}
          canManagePolls={isNoticeAdmin}
          onSubmitVote={(pollId, optionId) =>
            onVoteTeamPoll ? onVoteTeamPoll(pollId, optionId) : undefined
          }
          onCreatePoll={onCreateTeamPoll}
          onDeletePoll={onDeleteTeamPoll}
        />
      </section>

      {/* 4 Top KPI Cards */}
      <section aria-label="Key Performance Indicators" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className={`group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:bg-slate-50/40 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:p-5 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/50 ${dashTheme.kpiCardAccent} ${dashTheme.kpiCardHover}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</span>
                <Icon className={`h-4 w-4 shrink-0 ${kpi.accent}`} aria-hidden="true" />
              </div>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-display text-xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100 sm:text-2xl">
                  {kpi.value}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                    kpi.trendPositive ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{kpi.trend}</span>
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Complete Test & Existing Employee Records Section inside Executive Overview */}
      <ExecutiveEmployeesSection
        currentUser={currentUser}
        teamMembers={teamMembers}
        onlinePresenceKeys={onlinePresenceKeys}
        recentlyOfflineKeys={recentlyOfflineKeys}
        nowMs={nowMs}
        onNotify={onNotify}
      />

      {/* Executive Visual Analytics Row: Task Completion Donut + Dept Workload & Attendance */}
      <section className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Task Completion Breakdown (SVG Donut Chart) */}
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {hasLiveRequests ? 'Task Completion Breakdown' : 'Workforce & Portfolio Governance'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {hasLiveRequests
                  ? 'Pending vs. In Progress vs. Completed governance distribution'
                  : 'Passed/Cleared vs. Active Projects vs. Pending/Dropped distribution'}
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
              {donutTotalCount.toLocaleString()} total
            </span>
          </div>

          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 132 132" className="h-36 w-36 -rotate-90" aria-hidden="true">
                <circle
                  cx="66"
                  cy="66"
                  r={donutRadius}
                  fill="none"
                  className="stroke-slate-100 dark:stroke-slate-800"
                  strokeWidth="16"
                />
                {donutTotalCount > 0 &&
                  donutSegments.map((seg) => {
                    if (seg.count === 0) return null;
                    const len = (seg.count / donutTotalCount) * donutCircumference;
                    const dashArray = `${len} ${donutCircumference - len}`;
                    const dashOffset = -cumulativeOffset;
                    cumulativeOffset += len;
                    return (
                      <circle
                        key={seg.label}
                        cx="66"
                        cy="66"
                        r={donutRadius}
                        fill="none"
                        stroke={seg.stroke}
                        strokeWidth="16"
                        strokeDasharray={dashArray}
                        strokeDashoffset={dashOffset}
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {completionPct}%
                </span>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {hasLiveRequests ? 'Completed' : 'Cleared'}
                </span>
              </div>
            </div>

            <div className="w-full flex-1 divide-y divide-slate-100 dark:divide-slate-800">
              {donutSegments.map((seg) => {
                const pct =
                  donutTotalCount > 0 ? Math.round((seg.count / donutTotalCount) * 100) : 0;
                return (
                  <button
                    key={seg.label}
                    type="button"
                    onClick={() =>
                      hasLiveRequests
                        ? onNavigateToQueue(seg.queueFilter)
                        : scrollToEmployeesLedger()
                    }
                    className="flex w-full items-center justify-between py-2 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                      <span className={`h-2.5 w-2.5 rounded-xs ${seg.dotClass}`} />
                      {seg.label}
                    </span>
                    <span className="font-mono text-slate-600 tabular-nums dark:text-slate-300">
                      {seg.count.toLocaleString()}{' '}
                      <span className="text-slate-400 dark:text-slate-500">({pct}%)</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Granular pipeline bar */}
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            {hasLiveRequests ? (
              <>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  {STATUS_ORDER.map(({ status, barColor }) => {
                    const count = requests.filter((r) => r.status === status).length;
                    if (count === 0 || totalRequests === 0) return null;
                    return (
                      <div
                        key={status}
                        className={`${barColor} h-full border-r border-white last:border-r-0 dark:border-slate-900`}
                        style={{ width: `${(count / totalRequests) * 100}%` }}
                        title={`${status}: ${count}`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {STATUS_ORDER.map(({ status, barColor }) => {
                    const count = requests.filter((r) => r.status === status).length;
                    return (
                      <span key={status} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                        <span className={`h-2 w-2 rounded-xs ${barColor}`} />
                        {status}: {count}
                      </span>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  {donutSegments.map((seg) => {
                    if (seg.count === 0 || donutTotalCount === 0) return null;
                    return (
                      <div
                        key={`bar-${seg.label}`}
                        className={`${seg.dotClass} h-full border-r border-white last:border-r-0 dark:border-slate-900`}
                        style={{ width: `${(seg.count / donutTotalCount) * 100}%` }}
                        title={`${seg.label}: ${seg.count}`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {donutSegments.map((seg) => (
                    <span key={`legend-${seg.label}`} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <span className={`h-2 w-2 rounded-xs ${seg.dotClass}`} />
                      {seg.label}: {seg.count.toLocaleString()}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Department-Wise Workload & Attendance Summary */}
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Department Workload &amp; Attendance Summary
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Task volume, completion progress &amp; today&apos;s staff attendance across departments
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
              {todayStr}
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {departmentAnalyticsRows.map((item) => {
              const totalPct = Math.round((item.totalTasks / maxDeptCount) * 100);
              const approvedPct =
                item.totalTasks > 0
                  ? Math.round((item.completedCount / item.totalTasks) * 100)
                  : 0;
              const todayAttTotal =
                item.presentToday + item.lateToday + item.completedShiftToday;

              return (
                <div key={item.department} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{item.department}</span>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                      <span className="text-slate-600 dark:text-slate-400">
                        {item.totalTasks} tasks ({item.completedCount} done ·{' '}
                        {item.pendingCount + item.inProgressCount} active)
                      </span>
                      <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                        Attendance Today: {todayAttTotal}
                        {item.lateToday > 0 ? ` (${item.lateToday} Late)` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="flex h-full rounded-full bg-indigo-600 transition-[width] duration-200 ease-out"
                      style={{ width: `${Math.max(totalPct, item.totalTasks > 0 ? 8 : 0)}%` }}
                    >
                      {item.completedCount > 0 && (
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${approvedPct}%` }}
                          title={`${item.completedCount} Completed`}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-5 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" aria-hidden="true" />
              Completed tasks
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-indigo-600" aria-hidden="true" />
              Pending / In-Progress workload
            </span>
          </div>
        </div>
      </section>

      {/* Executive Analytics SVG Charts (Department Attendance, Approval Breakdown, 6-Month Trends) */}
      <ExecutiveAnalyticsCharts
        requests={requests}
        attendanceLogs={attendanceLogs}
        teamMembers={teamMembers}
        departments={departments}
        unifiedEmployees={unifiedEmployees}
        portfolioProjects={portfolioProjects}
      />

      {/* Financial Cost-Center & Budget Variance Tracker */}
      <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Wallet className="h-4 w-4 text-indigo-600 shrink-0 dark:text-indigo-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Financial Cost-Center &amp; Budget Variance Tracker
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Multi-currency project &amp; vendor budget utilization normalized in PKR equivalent
              </p>
            </div>
          </div>

          {onNavigateToProjects && (
            <button
              type="button"
              onClick={onNavigateToProjects}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              <span>Manage Cost Centers</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Portfolio Estimated Budget (PKR eq.)
            </p>
            <p className="mt-1 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
              {formatCurrency(portfolioBudgetPkr, 'PKR')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Portfolio Actual Spend (PKR eq.)
            </p>
            <p className="mt-1 font-mono text-lg font-bold tracking-tight text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
              {formatCurrency(portfolioSpendPkr, 'PKR')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Overall Utilization</p>
              <span
                className={`font-mono text-[11px] font-bold ${
                  overBudgetProjectsCount > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {overBudgetProjectsCount > 0
                  ? `${overBudgetProjectsCount} Over Budget`
                  : 'All Healthy'}
              </span>
            </div>
            <div className="mt-2">
              <BudgetHealthBar utilizationPct={portfolioUtilPct} />
            </div>
          </div>
        </div>

        {portfolioProjects.length > 0 && (
          <div className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {portfolioProjects.map((proj) => {
              const cur = proj.currency || 'PKR';
              const est = proj.amountReceived ?? proj.estimatedBudget ?? 0;
              const spend = proj.amountInvested ?? proj.actualSpend ?? 0;
              const util = getBudgetUtilizationPct(est, spend);
              return (
                <div
                  key={proj.id}
                  className="nexops-cv-card group rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProjectVisualAsset
                        variant="thumbnail"
                        visualKey={proj.visualKey}
                        projectCode={proj.code}
                        projectName={proj.name}
                        department={proj.department}
                        onClick={() => setHistoryProject(proj)}
                        className="h-10 w-14 rounded-lg"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                            {proj.code}
                          </span>
                          <span className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {cur}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {proj.name}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] font-mono font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                    <span>Invested: {formatCurrency(spend, cur)}</span>
                    <span>Budget: {formatCurrency(est, cur)}</span>
                  </div>
                  <div className="mt-2">
                    <BudgetHealthBar utilizationPct={util} />
                  </div>
                  <div className="mt-2.5 rounded-lg border border-indigo-200/70 bg-indigo-50/50 px-2.5 py-2 dark:border-indigo-900/50 dark:bg-indigo-950/25">
                    <p className="flex items-center gap-1 text-[10px] font-bold text-[#0F172A] dark:text-indigo-200">
                      <MessageSquareQuote className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      <span>Workers View</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                      {proj.workersView || buildDefaultWorkersView(proj)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Workspace Health & Bottleneck Radar (Sole Super Admin Only) */}
      {isNoticeAdmin && bottleneckRadar && (
        <section
          aria-label="Workspace Health and Bottleneck Radar"
          className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Workspace Health &amp; Bottleneck Radar
                  </h2>
                  <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300">
                    Super Admin Governance
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Live operational bottlenecks, approval queues &amp; OOO coverage gaps (excludes
                  private chats and mails)
                </p>
              </div>
            </div>

            {bottleneckRadar.hotspotDepartment ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Hotspot Dept: <strong>{bottleneckRadar.hotspotDepartment.department}</strong> (
                  {bottleneckRadar.hotspotDepartment.overdueRequests} overdue ·{' '}
                  {bottleneckRadar.hotspotDepartment.openRequests} open)
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>All Departments Clear</span>
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total Pending Approvals
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {bottleneckRadar.totalPendingApprovals}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Requests, Leaves, SOP/Vault &amp; Maker-Checker
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Overdue SLA &amp; Action Items
              </p>
              <p
                className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                  bottleneckRadar.totalOverdueItems > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {bottleneckRadar.totalOverdueItems}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Requests, MoM tasks &amp; expired Vault docs
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                OOO Coverage Gaps
              </p>
              <p
                className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                  bottleneckRadar.oooCoverageGaps > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {bottleneckRadar.oooCoverageGaps}
              </p>
              <button
                type="button"
                onClick={() => onNavigateToSection?.('ooo_coverage')}
                className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                <CalendarOff className="h-3 w-3" />
                <span>Open OOO Coverage</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Highest Load Department
              </p>
              <p className="mt-1 truncate font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {bottleneckRadar.hotspotDepartment?.department ?? 'Balanced'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {bottleneckRadar.hotspotDepartment
                  ? `${bottleneckRadar.hotspotDepartment.openRequests} open · ${bottleneckRadar.hotspotDepartment.pendingLeaves} pending leaves`
                  : 'No department backlog alerts'}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {bottleneckRadar.hotspots.map((spot) => (
              <div
                key={spot.id}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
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
                {onNavigateToSection && (
                  <button
                    type="button"
                    onClick={() => onNavigateToSection(spot.targetSection)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span>{spot.actionLabel}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

        </>
      )}

      {/* Department Performance & SLA Analytics (Visible in Overview & Analytics tabs) */}
      {dashboardTab !== 'employees' && (
      <section
        aria-label="Department Performance and SLA Analytics"
        className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-4 w-4 text-indigo-600 shrink-0 dark:text-indigo-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Department Performance &amp; SLA Analytics
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Cross-department comparison of request throughput, SLA compliance %, approval
                turnaround speed, and today&apos;s staff attendance
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Overall SLA Compliance: {overallSlaCompliancePct}%
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Avg Turnaround: {formatTurnaroundDuration(overallAvgTurnaroundHours)}
            </span>
            <button
              type="button"
              onClick={handleDownloadScorecard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Scorecard CSV</span>
            </button>
            {onNavigateToSection && (
              <button
                type="button"
                onClick={() => onNavigateToSection('sla_tracker')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
              >
                <span>Open SLA Tracker</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Responsive Department Performance Summary Cards */}
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50/40 p-3.5 sm:grid-cols-2 sm:p-6 xl:grid-cols-3 2xl:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/40">
          {scorecardRows.map((row) => {
            const slaPct = row.slaCompliancePct ?? 100;
            const attRate = row.attendanceRatePct ?? 0;
            const staffCount = row.activeStaffCount ?? 0;
            const attToday = row.attendanceTodayCount ?? 0;
            return (
              <div
                key={`card-${row.department}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{row.department}</h3>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {row.approvedCount} cleared of {row.totalRequests} total records
                      </p>
                    </div>
                    {row.overdueCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 tabular-nums dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                        {row.overdueCount} SLA Breach{row.overdueCount > 1 ? 'es' : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                        SLA Healthy
                      </span>
                    )}
                  </div>

                  {/* SLA Compliance Progress Bar */}
                  <div className="mt-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-400">SLA Compliance Rate</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                        {row.totalRequests > 0 ? `${slaPct}%` : '—'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                          slaPct >= 85
                            ? 'bg-emerald-600'
                            : slaPct >= 60
                              ? 'bg-amber-500'
                              : 'bg-rose-600'
                        }`}
                        style={{ width: `${row.totalRequests > 0 ? slaPct : 0}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Turnaround & Attendance Metrics */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Avg Turnaround</p>
                    <p className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatTurnaroundDuration(row.avgTurnaroundHours ?? null)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Staff Attendance Today</p>
                    <p className="mt-0.5 font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {attToday}/{staffCount}{' '}
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        ({attRate}%)
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Full Responsive Department Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="py-3 pr-3 pl-6">Department</th>
                <th className="px-3 py-3 text-right">Approved / Total</th>
                <th className="px-3 py-3">SLA Compliance %</th>
                <th className="px-3 py-3 text-right">Avg Turnaround</th>
                <th className="px-3 py-3 text-right">SLA Breaches</th>
                <th className="px-3 py-3">Staff Attendance Today</th>
                <th className="py-3 pr-6 pl-3">Avg QA Checklist %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scorecardRows.map((row) => {
                const slaPct = row.slaCompliancePct ?? 100;
                const attRate = row.attendanceRatePct ?? 0;
                const staffCount = row.activeStaffCount ?? 0;
                const attToday = row.attendanceTodayCount ?? 0;
                return (
                  <tr key={row.department} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 pr-3 pl-6 font-semibold text-slate-900 whitespace-nowrap dark:text-slate-100">
                      {row.department}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap dark:text-slate-200">
                      {row.approvedCount} / {row.totalRequests}
                      <span className="ml-1.5 text-[11px] font-normal text-slate-400 dark:text-slate-500">
                        ({row.approvalRatePct}%)
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              row.totalRequests === 0
                                ? 'bg-slate-300 dark:bg-slate-700'
                                : slaPct >= 85
                                  ? 'bg-emerald-600'
                                  : slaPct >= 60
                                    ? 'bg-amber-500'
                                    : 'bg-rose-600'
                            }`}
                            style={{ width: `${row.totalRequests > 0 ? slaPct : 0}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                          {row.totalRequests > 0 ? `${slaPct}%` : '—'}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap dark:text-slate-200">
                      {formatTurnaroundDuration(row.avgTurnaroundHours ?? null)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                      {row.overdueCount > 0 ? (
                        <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-bold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                          {row.overdueCount}
                        </span>
                      ) : (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">0</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                          {attToday}/{staffCount}
                        </span>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {attRate}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 pr-6 pl-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              row.avgChecklistPct >= 80
                                ? 'bg-indigo-600'
                                : row.avgChecklistPct >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-slate-400 dark:bg-slate-600'
                            }`}
                            style={{ width: `${row.avgChecklistPct}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                          {row.avgChecklistPct}%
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
      )}

      {dashboardTab === 'analytics' && (
        <section
          aria-label="Active SLA Breach Escalation Watchlist"
          className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-6">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Active SLA Escalations &amp; Breached Requests
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Requests exceeding configured SLA windows ({slaPolicy.urgentHours}h Urgent ·{' '}
                {slaPolicy.highHours}h High · {slaPolicy.mediumHours}h Medium ·{' '}
                {slaPolicy.lowHours}h Low)
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigateToOverdueQueue ? onNavigateToOverdueQueue() : onNavigateToQueue('All')
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              <span>Filter Overdue in Queue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {slaBreachedRequests.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500" />
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Zero SLA Breaches Across All Departments
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                All active requests are currently operating within target SLA response windows.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="py-3 pr-3 pl-6">Request ID</th>
                    <th className="px-3 py-3">Operational Deliverable</th>
                    <th className="px-3 py-3">Department</th>
                    <th className="px-3 py-3">Priority</th>
                    <th className="px-3 py-3">SLA Status</th>
                    <th className="py-3 pr-6 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {slaBreachedRequests.map((req) => (
                    <tr key={req.id} className="bg-rose-50/20 hover:bg-rose-50/45 dark:bg-rose-950/15 dark:hover:bg-rose-950/30">
                      <td className="py-3.5 pr-3 pl-6 font-mono text-xs font-bold text-indigo-700 tabular-nums whitespace-nowrap dark:text-indigo-400">
                        {req.id}
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="max-w-xs truncate font-semibold text-slate-900 dark:text-slate-100">{req.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {req.category} · Owner: {req.submittedBy}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 text-xs font-medium text-slate-700 whitespace-nowrap dark:text-slate-300">
                        {req.department}
                      </td>
                      <td className="px-3 py-3.5">
                        <PriorityBadge priority={req.priority} slaBreached />
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <SlaCountdownPill
                          dueDate={req.dueDate}
                          status={req.status}
                          createdAt={req.createdAt}
                          priority={req.priority}
                          slaPolicy={slaPolicy}
                          nowMs={nowMs}
                        />
                      </td>
                      <td className="py-3.5 pr-6 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenRequest(req)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 whitespace-nowrap"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {dashboardTab === 'overview' && (
        <>

      {/* Urgent Attention Table */}
      <section className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Urgent Attention Queue
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              High/Urgent priority submissions and revision blockers requiring immediate action
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToQueue('All')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            <span>View Full Queue</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {urgentRequests.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              All high-priority and urgent items have been resolved.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              New urgent requests will automatically surface here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="py-3 pr-3 pl-6">Request ID</th>
                  <th className="px-3 py-3">Operational Deliverable</th>
                  <th className="px-3 py-3">Department</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Due Date</th>
                  <th className="py-3 pr-6 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {urgentRequests.map((req) => {
                  const overdue = isRequestOverdue(req, slaPolicy, nowMs);
                  return (
                    <tr
                      key={req.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3.5 pr-3 pl-6 font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap dark:text-slate-100">
                        {req.id}
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="max-w-xs truncate font-medium text-slate-900 dark:text-slate-100">{req.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {req.category} · {req.submittedBy}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 text-xs font-medium text-slate-700 whitespace-nowrap dark:text-slate-300">
                        {req.department}
                      </td>
                      <td className="px-3 py-3.5">
                        <PriorityBadge priority={req.priority} slaBreached={overdue} />
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={req.status} />
                          {overdue && <OverdueBadge days={getOverdueDays(req.dueDate)} />}
                        </div>
                      </td>
                      <td
                        className={`px-3 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap ${
                          overdue ? 'font-semibold text-rose-700 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {formatShortDate(req.dueDate)}
                      </td>
                      <td className="py-3.5 pr-6 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenRequest(req)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300 whitespace-nowrap"
                        >
                          <span>Review</span>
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

      {/* Live Weather & Interactive Operations Map */}
      <WeatherAndMapSection
        defaultCity={weatherCity}
        temperatureUnit={weatherUnit}
        timeFormat={timeFormat}
        timezone={timezone}
      />

      {/* Team Online Presence & Active Directory Strip (Collapsible, hidden by default) */}
      <section
        aria-label="Team Online Presence"
        className="nexops-cv-section rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-3 ${
            teamPresenceExpanded ? 'border-b border-slate-100 pb-4 dark:border-slate-800' : ''
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-400">
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Team Online Presence
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live availability and recent activity across approved workspace members
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 tabular-nums dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{onlineMembersCount} Online</span>
            </span>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {activeDirectoryWithPresence.length} Active Members
            </span>
            <button
              type="button"
              id="team-presence-toggle"
              aria-expanded={teamPresenceExpanded}
              aria-controls="team-presence-panel"
              onClick={() => setTeamPresenceExpanded((prev) => !prev)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
            >
              <span>{teamPresenceExpanded ? 'Hide Members' : 'Show Members'}</span>
              <ChevronDown
                aria-hidden="true"
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  teamPresenceExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {teamPresenceExpanded && (
          <div id="team-presence-panel" aria-labelledby="team-presence-toggle">
            {activeDirectoryWithPresence.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No approved team members found in directory yet.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {activeDirectoryWithPresence.map(({ member, liveOverride }) => {
                  const isSelf =
                    member.id === currentUser.id ||
                    member.email.toLowerCase() === currentUser.email.toLowerCase();
                  return (
                    <div
                      key={member.id}
                      className={`flex items-start justify-between gap-2.5 rounded-xl border p-3.5 transition-colors ${
                        isSelf
                          ? 'border-indigo-200 bg-indigo-50/40 dark:border-indigo-800/70 dark:bg-indigo-950/30'
                          : 'border-slate-200 bg-slate-50/40 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar
                          name={member.name}
                          avatarUrl={member.avatarUrl}
                          sizeClass="h-9 w-9"
                          textClass="text-xs"
                          roundedClass="rounded-lg"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {member.name}
                            {isSelf && (
                              <span className="ml-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                (You)
                              </span>
                            )}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {member.department} · {member.role}
                          </p>
                          <div className="mt-1.5">
                            <PresenceBadge
                              lastActiveAt={member.lastActiveAt || member.lastActive}
                              nowMs={nowMs}
                              compact
                              isOnlineOverride={liveOverride}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
        </>
      )}

      {/* Post / Edit Official Notice Modal (Sole Super Admin Only) */}
      {noticeModalOpen && isNoticeAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-2.5 dark:bg-slate-950/80 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-6 sm:py-4">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {editingNotice ? 'Edit Official Company Notice' : 'Post Official Company Notice'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleNoticeSubmit} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {noticeError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  {noticeError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Headline <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="e.g., Official Holiday Notice & Updated Attendance Cutoff"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Priority Tag
                  </label>
                  <select
                    value={noticeTag}
                    onChange={(e) => setNoticeTag(e.target.value as AnnouncementPriorityTag)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="General">General</option>
                    <option value="HR">HR</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Auto-Expiry Date &amp; Time (Optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={noticeExpiresAt}
                    onChange={(e) => setNoticeExpiresAt(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={noticePinned}
                    onChange={(e) => setNoticePinned(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-950"
                  />
                  Pin to top of Notice Board
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Circular / Policy Details <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={noticeMessage}
                  onChange={(e) => setNoticeMessage(e.target.value)}
                  placeholder="Write official circular text, effective dates, and action items..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  {editingNotice ? 'Save Changes' : 'Publish Notice'}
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
    </div>
  );
}

