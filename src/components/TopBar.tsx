import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellOff,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Cloud,
  FileSpreadsheet,
  FolderLock,
  HardDrive,
  Info,
  Keyboard,
  LayoutGrid,
  Link2,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  PenTool,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sun,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppNotification,
  AttendanceLog,
  AuditEvent,
  CalendarEvent,
  CompanyAnnouncement,
  CorporateThemeCombo,
  DEFAULT_SLA_POLICY,
  Department,
  DocumentVaultItem,
  FocusModeState,
  FocusSnoozeDuration,
  LeaveRequest,
  MeetingMinute,
  NavSection,
  OperationalRequest,
  PendingEditorChange,
  Role,
  SlaPolicyConfig,
  SopDocument,
  TeamMember,
  ThemePreference,
  WorkspaceToolType,
} from '../types/nexops';
import {
  buildShareableAppUrl,
  copyTextToClipboard,
  CORPORATE_THEME_COMBOS,
  formatDateTime,
  formatOooWindow,
  getFocusRemainingLabel,
  getRequestSlaStatus,
  isAnnouncementActive,
  isFocusModeCurrentlyActive,
  isMemberOutOfOfficeActive,
  isPrivateCommsAuditEvent,
  isRequestPendingOver24h,
  isSuperAdminEmail,
  maskSensitiveIdentifiers,
  normalizeCorporateThemeCombo,
  resolveLivePresenceOverride,
  sanitizeUserFacingErrorText,
} from '../utils/storage';
import { useContainerSize, type ViewportInfo } from '../hooks/useViewport';
import {
  GmailColorIcon,
  GoogleDocsColorIcon,
  GoogleFormsColorIcon,
  GoogleMeetColorIcon,
  GoogleSheetsColorIcon,
} from './GoogleWorkspaceIcons';
import { PresenceBadge } from './StatusIndicator';
import { UserAvatar } from './UserAvatar';

interface TopBarProps {
  activeSection: NavSection;
  activeRole: Role;
  currentUser: TeamMember;
  teamMembers?: TeamMember[];
  onlinePresenceKeys?: Set<string>;
  recentlyOfflineKeys?: Set<string>;
  departments: string[];
  requests: OperationalRequest[];
  auditLogs: AuditEvent[];
  sops?: SopDocument[];
  vaultDocuments?: DocumentVaultItem[];
  meetings?: MeetingMinute[];
  calendarEvents?: CalendarEvent[];
  announcements?: CompanyAnnouncement[];
  attendanceLogs?: AttendanceLog[];
  leaves?: LeaveRequest[];
  dbConnected: boolean;
  lastSyncError?: string | null;
  isSyncing: boolean;
  onSyncNow: () => void;
  onClearSyncWarning?: () => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  onSelectRequestById: (requestId: string) => void;
  onSelectDepartment: (department: Department) => void;
  onSelectAuditMatch: (audit: AuditEvent) => void;
  onSelectSection?: (section: NavSection) => void;
  onSelectSopById?: (sopId: string) => void;
  onSelectVaultDocById?: (docId: string) => void;
  onSelectMeetingById?: (meetingId: string) => void;
  onSelectCalendarDate?: (dateKey: string) => void;
  onSelectAnnouncementById?: (announcementId: string) => void;
  onSelectLeaveOrAttendance?: (query: string) => void;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onClearNotifications: () => void;
  onSelectNotification: (notification: AppNotification) => void;
  onOpenMobileMenu: () => void;
  onOpenCreateModal: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  activeWorkspaceTool?: WorkspaceToolType;
  onSelectWorkspaceTool?: (tool: WorkspaceToolType) => void;
  unreadCommsCount?: number;
  slaPolicy?: SlaPolicyConfig;
  pendingEditorChanges?: PendingEditorChange[];
  isDarkMode: boolean;
  themePreference?: ThemePreference;
  onToggleDarkMode: () => void;
  onSetThemePreference?: (pref: ThemePreference) => void;
  corporateTheme?: CorporateThemeCombo;
  onSelectCorporateTheme?: (theme: CorporateThemeCombo) => void;
  focusMode?: FocusModeState;
  onToggleFocusMode?: (duration: FocusSnoozeDuration | 'off') => void;
  onClearFocusCatchUp?: () => void;
  onShareLink?: (url: string, copied: boolean, customMessage?: string) => void;
  onOpenShortcuts?: () => void;
  teamChatEnabled?: boolean;
  viewport?: ViewportInfo;
}

const WORKSPACE_LAUNCHER_ITEMS: {
  id: WorkspaceToolType;
  label: string;
  description: string;
  renderIcon: (className?: string) => ReactNode;
}[] = [
  {
    id: 'gmail',
    label: 'Gmail',
    description: 'Corporate inbox, attachments & compose',
    renderIcon: (cls) => <GmailColorIcon className={cls} />,
  },
  {
    id: 'docs',
    label: 'Google Docs',
    description: 'Word studio & embedded documents',
    renderIcon: (cls) => <GoogleDocsColorIcon className={cls} />,
  },
  {
    id: 'sheets',
    label: 'Google Sheets',
    description: 'Spreadsheets, formulas & CSV studio',
    renderIcon: (cls) => <GoogleSheetsColorIcon className={cls} />,
  },
  {
    id: 'forms',
    label: 'Google Forms',
    description: 'Surveys, intake forms & responses',
    renderIcon: (cls) => <GoogleFormsColorIcon className={cls} />,
  },
];

const SECTION_TITLES: Record<
  NavSection,
  { title: string; compactTitle: string; subtitle: string }
> = {
  dashboard: {
    title: 'Executive KPI Dashboard',
    compactTitle: 'Executive KPIs',
    subtitle: 'Operational throughput, QA compliance & bottleneck visibility',
  },
  requests: {
    title: 'Requests & Workflow Queue',
    compactTitle: 'Requests Queue',
    subtitle: 'Manage submissions, QA checklists & multi-stage approvals',
  },
  projects: {
    title: 'Projects & Clients Directory',
    compactTitle: 'Projects & Clients',
    subtitle: 'Manage active engagements, client/vendor programs & budget hours',
  },
  assets: {
    title: 'Assets & Inventory Management',
    compactTitle: 'Assets & Inventory',
    subtitle: 'Track company hardware, software licenses, custody transfers & maintenance logs',
  },
  sops: {
    title: 'Corporate SOP & Knowledge Vault',
    compactTitle: 'SOP & Policy Vault',
    subtitle: 'Standard operating procedures, QA guidelines, HR policies & compliance sign-off',
  },
  vault: {
    title: 'Department Document Vault',
    compactTitle: 'Document Vault',
    subtitle: 'Centralized repository for HR policies, SOPs, finance files & client contracts',
  },
  leaves: {
    title: 'Staff Attendance & Leave Management',
    compactTitle: 'Attendance & Leaves',
    subtitle: 'Daily clock-in/clock-out attendance logs, shift hours & leave approvals',
  },
  meetings: {
    title: 'Meetings & Action Items (MoM)',
    compactTitle: 'Meetings & MoM',
    subtitle: 'Executive summaries, recorded decisions & 1-click request conversion',
  },
  calendar: {
    title: 'Enterprise Calendar',
    compactTitle: 'Calendar',
    subtitle: 'Monthly & weekly schedule, milestones, MoM sessions & leave visibility',
  },
  holiday_calendar: {
    title: 'Holiday Calendar',
    compactTitle: 'Holiday Calendar',
    subtitle: 'NexOps 2026 official corporate holidays, day counts & observance notes',
  },
  our_people: {
    title: 'Our People',
    compactTitle: 'Our People',
    subtitle: 'Employee directory, reporting hierarchy & team profiles',
  },
  trips: {
    title: 'Trip Request',
    compactTitle: 'Trip Request',
    subtitle: 'Official transport scheduling, route details & line manager approvals',
  },
  org_chart: {
    title: 'Visual Org Chart & Reporting Line',
    compactTitle: 'Visual Org Chart',
    subtitle: 'Visual hierarchy, department leads, live presence & OOO coverage',
  },
  focus_mode: {
    title: 'Focus Mode & Snooze Summary',
    compactTitle: 'Focus Mode',
    subtitle: 'Do-Not-Disturb focus timers, snoozed alerts & catch-up queue',
  },
  sla_tracker: {
    title: 'SLA & Deadline Tracker',
    compactTitle: 'SLA & Deadlines',
    subtitle: 'Live SLA compliance countdowns across Requests, MoM & Vault',
  },
  ooo_coverage: {
    title: 'Out-of-Office (OOO) Coverage',
    compactTitle: 'OOO Coverage',
    subtitle: 'Away windows, backup approval delegates & auto-reassigned workflows',
  },
  bottleneck_radar: {
    title: 'Bottleneck Radar',
    compactTitle: 'Bottleneck Radar',
    subtitle: 'Super Admin queue congestion, overdue hotspots & OOO coverage gaps',
  },
  mailchat: {
    title: 'Mail & Chat Hub',
    compactTitle: 'Mail & Chat',
    subtitle: 'Corporate inbox, real-time team chat & instant Google Meet calls',
  },
  workspace: {
    title: 'Workspace Tools',
    compactTitle: 'Workspace Tools',
    subtitle: 'Integrated Gmail corporate client, Google Docs, Google Sheets & Google Forms',
  },
  audit: {
    title: 'Activity Audit Trail & Security Logs',
    compactTitle: 'Audit Trail',
    subtitle: 'Admin-only ledger of user actions, security changes & CSV compliance exports',
  },
  user_settings: {
    title: 'Settings',
    compactTitle: 'Settings',
    subtitle: 'Appearance, typography, cloud storage quota, notifications & account security',
  },
  settings: {
    title: 'Team & Department Settings',
    compactTitle: 'Admin Settings',
    subtitle: 'RBAC directory, permission matrix, cloud health diagnostics & workspace controls',
  },
};

type CommandItem =
  | { kind: 'request'; request: OperationalRequest }
  | { kind: 'sop'; sop: SopDocument }
  | { kind: 'vault'; doc: DocumentVaultItem }
  | { kind: 'meeting'; meeting: MeetingMinute }
  | { kind: 'calendar'; event: CalendarEvent }
  | { kind: 'announcement'; announcement: CompanyAnnouncement }
  | { kind: 'leave'; leave: LeaveRequest }
  | { kind: 'attendance'; log: AttendanceLog }
  | { kind: 'department'; department: Department; count: number }
  | { kind: 'module'; section: NavSection; title: string; subtitle: string }
  | { kind: 'workspace_tool'; tool: WorkspaceToolType; title: string; subtitle: string }
  | { kind: 'user'; member: TeamMember }
  | { kind: 'audit'; audit: AuditEvent };

export function TopBar({
  activeSection,
  activeRole,
  currentUser,
  teamMembers = [],
  onlinePresenceKeys,
  recentlyOfflineKeys,
  departments,
  requests,
  auditLogs,
  sops = [],
  vaultDocuments = [],
  meetings = [],
  calendarEvents = [],
  announcements = [],
  attendanceLogs = [],
  leaves = [],
  dbConnected,
  lastSyncError,
  isSyncing,
  onSyncNow,
  onClearSyncWarning,
  globalSearch,
  onGlobalSearchChange,
  onSelectRequestById,
  onSelectDepartment,
  onSelectAuditMatch,
  onSelectSection,
  onSelectSopById,
  onSelectVaultDocById,
  onSelectMeetingById,
  onSelectCalendarDate,
  onSelectAnnouncementById,
  onSelectLeaveOrAttendance,
  notifications,
  onMarkAllRead,
  onClearNotifications,
  onSelectNotification,
  onOpenMobileMenu,
  onOpenCreateModal,
  onOpenProfile,
  onSignOut,
  activeWorkspaceTool = 'gmail',
  onSelectWorkspaceTool,
  unreadCommsCount = 0,
  slaPolicy = DEFAULT_SLA_POLICY,
  pendingEditorChanges = [],
  isDarkMode,
  themePreference = 'system',
  onToggleDarkMode,
  onSetThemePreference,
  corporateTheme = 'executive_navy',
  onSelectCorporateTheme,
  focusMode,
  onToggleFocusMode,
  onClearFocusCatchUp,
  onShareLink,
  onOpenShortcuts,
  teamChatEnabled = true,
  viewport,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileShareExpanded, setProfileShareExpanded] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [syncWarnOpen, setSyncWarnOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [instagramFeedback, setInstagramFeedback] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const copyFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 10_000);
    return () => {
      window.clearInterval(timer);
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current);
      }
    };
  }, []);

  const shareableUrl = useMemo(
    () => buildShareableAppUrl(activeSection, activeWorkspaceTool),
    [activeSection, activeWorkspaceTool],
  );

  const externalShareTargets = useMemo(() => {
    const title = 'NexOps Enterprise Hub';
    const message = `Open NexOps Enterprise Hub: ${shareableUrl}`;
    return {
      gmail: `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`,
      whatsapp: `https://wa.me/?text=${encodeURIComponent(message)}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareableUrl)}`,
      twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(shareableUrl)}`,
    };
  }, [shareableUrl]);

  const handleCopyShareLink = async (mode: 'copy' | 'instagram' = 'copy') => {
    const copied = await copyTextToClipboard(shareableUrl);
    if (copied) {
      setLinkCopied(mode === 'copy');
      setInstagramFeedback(mode === 'instagram');
      if (copyFeedbackTimerRef.current !== null) {
        window.clearTimeout(copyFeedbackTimerRef.current);
      }
      copyFeedbackTimerRef.current = window.setTimeout(() => {
        setLinkCopied(false);
        setInstagramFeedback(false);
      }, 3000);
    }
    if (mode === 'instagram') {
      onShareLink?.(
        shareableUrl,
        copied,
        copied
          ? 'Link copied — paste it in Instagram DM or Story'
          : `Copy this link to share on Instagram: ${shareableUrl}`,
      );
    } else {
      onShareLink?.(shareableUrl, copied);
    }
  };

  const [commandOpen, setCommandOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState(globalSearch);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const headerRef = useRef<HTMLElement>(null);
  const { width: measuredHeaderWidth } = useContainerSize(headerRef);
  const notifRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const workspaceMenuRef = useRef<HTMLDivElement>(null);
  const workspaceDropdownRef = useRef<HTMLDivElement>(null);
  const syncWarnRef = useRef<HTMLDivElement>(null);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!lastSyncError) {
      setSyncWarnOpen(false);
    }
  }, [lastSyncError]);

  useEffect(() => {
    setCommandQuery(globalSearch);
  }, [globalSearch]);

  const openCommandPalette = () => {
    setNotifOpen(false);
    setProfileOpen(false);
    setWorkspaceMenuOpen(false);
    setCommandOpen(true);
    const isSmallViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isSmallViewport) {
      setMobileSearchOpen(true);
      window.setTimeout(() => {
        mobileInputRef.current?.focus();
      }, 20);
    } else {
      window.setTimeout(() => {
        desktopInputRef.current?.focus();
      }, 20);
    }
  };

  const closeCommandPalette = () => {
    setCommandOpen(false);
    setMobileSearchOpen(false);
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        notifRef.current &&
        !notifRef.current.contains(target) &&
        (!notifMenuRef.current || !notifMenuRef.current.contains(target))
      ) {
        setNotifOpen(false);
      }
      if (
        profileRef.current &&
        !profileRef.current.contains(target) &&
        (!profileMenuRef.current || !profileMenuRef.current.contains(target))
      ) {
        setProfileOpen(false);
        setProfileShareExpanded(false);
      }
      if (
        workspaceMenuRef.current &&
        !workspaceMenuRef.current.contains(target) &&
        (!workspaceDropdownRef.current || !workspaceDropdownRef.current.contains(target))
      ) {
        setWorkspaceMenuOpen(false);
      }
      if (syncWarnRef.current && !syncWarnRef.current.contains(target)) {
        setSyncWarnOpen(false);
      }
      const insideDesktopSearch = Boolean(
        desktopSearchRef.current && desktopSearchRef.current.contains(target),
      );
      const insideMobileSearch = Boolean(
        mobileSearchRef.current && mobileSearchRef.current.contains(target),
      );
      if (!insideDesktopSearch && !insideMobileSearch) {
        setCommandOpen(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Global Ctrl+K / Cmd+K keyboard shortcut
  useEffect(() => {
    const focusSearchPalette = () => {
      setNotifOpen(false);
      setProfileOpen(false);
      setWorkspaceMenuOpen(false);
      setSyncWarnOpen(false);
      setCommandOpen(true);
      if (window.innerWidth < 768) {
        setMobileSearchOpen(true);
        window.setTimeout(() => {
          mobileInputRef.current?.focus();
          mobileInputRef.current?.select();
        }, 20);
      } else {
        window.setTimeout(() => {
          desktopInputRef.current?.focus();
          desktopInputRef.current?.select();
        }, 20);
      }
    };
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        focusSearchPalette();
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setMobileSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setProfileShareExpanded(false);
        setWorkspaceMenuOpen(false);
        setSyncWarnOpen(false);
      }
    };
    const handleOpenSearchEvent = () => {
      focusSearchPalette();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('nexops:open-search', handleOpenSearchEvent);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('nexops:open-search', handleOpenSearchEvent);
    };
  }, []);

  const visibleNotifications = useMemo(() => {
    const userEmail = currentUser.email.trim().toLowerCase();
    return notifications.filter((n) => {
      if (n.recipientEmail) {
        return n.recipientEmail.trim().toLowerCase() === userEmail;
      }
      if (n.recipientRole && n.recipientRole !== 'all') {
        return n.recipientRole === activeRole;
      }
      return true;
    });
  }, [notifications, currentUser.email, activeRole]);

  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  const smartSlaAlerts = useMemo(() => {
    return requests
      .filter((r) => r.status !== 'Approved' && r.status !== 'Rejected')
      .map((req) => {
        const sla = getRequestSlaStatus(req, slaPolicy, nowMs);
        const pendingOver24h = isRequestPendingOver24h(req, nowMs);
        return { request: req, sla, pendingOver24h };
      })
      .filter((entry) => entry.sla.breached || entry.pendingOver24h)
      .sort((a, b) => {
        if (a.sla.breached !== b.sla.breached) return a.sla.breached ? -1 : 1;
        if (b.sla.overdueHours !== a.sla.overdueHours) {
          return b.sla.overdueHours - a.sla.overdueHours;
        }
        return new Date(a.request.createdAt).getTime() - new Date(b.request.createdAt).getTime();
      });
  }, [requests, slaPolicy, nowMs]);

  const pendingEditorApprovals = useMemo(() => {
    if (activeRole !== 'Admin') return [];
    return pendingEditorChanges.filter((c) => c.status === 'pending');
  }, [activeRole, pendingEditorChanges]);

  const totalAlertCount = unreadCount + smartSlaAlerts.length + pendingEditorApprovals.length;
  const focusActive = isFocusModeCurrentlyActive(focusMode, nowMs);
  const focusRemainingLabel = getFocusRemainingLabel(focusMode, nowMs);
  const snoozedCatchUpNotifications = useMemo(() => {
    if (focusActive) return [];
    const ids = focusMode?.snoozedNotificationIds ?? [];
    if (ids.length === 0) return [];
    const idSet = new Set(ids);
    return visibleNotifications.filter((n) => idSet.has(n.id));
  }, [focusActive, focusMode?.snoozedNotificationIds, visibleNotifications]);
  const isSuperAdmin = isSuperAdminEmail(currentUser.email);
  const sectionMeta =
    activeSection === 'mailchat' && !teamChatEnabled
      ? {
          title: 'Enterprise Mail',
          compactTitle: 'Enterprise Mail',
          subtitle: 'Corporate inbox, attachments, compose & Google Meet calls',
        }
      : SECTION_TITLES[activeSection];

  const commandResults = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    const selfEmailLower = currentUser.email.trim().toLowerCase();

    const matchedRequests = (
      q
        ? requests.filter(
            (r) =>
              r.id.toLowerCase().includes(q) ||
              r.title.toLowerCase().includes(q) ||
              r.department.toLowerCase().includes(q) ||
              r.category.toLowerCase().includes(q) ||
              r.submittedBy.toLowerCase().includes(q),
          )
        : requests
    ).slice(0, 4);

    const matchedSops = (
      q
        ? sops.filter(
            (s) =>
              s.code.toLowerCase().includes(q) ||
              s.title.toLowerCase().includes(q) ||
              s.department.toLowerCase().includes(q) ||
              s.category.toLowerCase().includes(q) ||
              s.authorName.toLowerCase().includes(q),
          )
        : []
    ).slice(0, 4);

    const visibleVaultDocs = vaultDocuments.filter((doc) => {
      if (activeRole === 'Admin') return true;
      if (doc.accessTag === 'Admin Restricted') return false;
      if (doc.accessTag === 'Editors & Admins' && activeRole === 'Viewer') return false;
      if (doc.accessTag === 'Department Only') {
        return doc.department.toLowerCase() === currentUser.department.toLowerCase();
      }
      return true;
    });

    const matchedVaultDocs = (
      q
        ? visibleVaultDocs.filter(
            (d) =>
              d.title.toLowerCase().includes(q) ||
              d.folder.toLowerCase().includes(q) ||
              d.department.toLowerCase().includes(q) ||
              d.uploadedBy.toLowerCase().includes(q) ||
              (d.fileName ?? '').toLowerCase().includes(q),
          )
        : []
    ).slice(0, 4);

    const matchedMeetings = (
      q
        ? meetings.filter(
            (m) =>
              m.code.toLowerCase().includes(q) ||
              m.title.toLowerCase().includes(q) ||
              m.department.toLowerCase().includes(q) ||
              m.facilitator.toLowerCase().includes(q) ||
              m.summary.toLowerCase().includes(q),
          )
        : []
    ).slice(0, 4);

    const matchedCalendarEvents = (
      q
        ? calendarEvents.filter(
            (ev) =>
              ev.title.toLowerCase().includes(q) ||
              ev.type.toLowerCase().includes(q) ||
              ev.department.toLowerCase().includes(q) ||
              ev.createdBy.toLowerCase().includes(q) ||
              ev.date.toLowerCase().includes(q),
          )
        : []
    ).slice(0, 4);

    const activeAnnouncements = announcements.filter((a) => isAnnouncementActive(a, nowMs));
    const matchedAnnouncements = (
      q
        ? activeAnnouncements.filter(
            (a) =>
              a.title.toLowerCase().includes(q) ||
              a.message.toLowerCase().includes(q) ||
              a.priorityTag.toLowerCase().includes(q),
          )
        : []
    ).slice(0, 3);

    const scopedLeaves =
      activeRole === 'Admin'
        ? leaves
        : leaves.filter(
            (l) =>
              (l.employeeEmail && l.employeeEmail.trim().toLowerCase() === selfEmailLower) ||
              l.employeeId === currentUser.employeeId ||
              l.employeeName.trim().toLowerCase() === currentUser.name.trim().toLowerCase(),
          );
    const matchedLeaves = (
      q
        ? scopedLeaves.filter(
            (l) =>
              l.code.toLowerCase().includes(q) ||
              l.employeeName.toLowerCase().includes(q) ||
              l.department.toLowerCase().includes(q) ||
              l.leaveType.toLowerCase().includes(q) ||
              l.status.toLowerCase().includes(q),
          )
        : []
    ).slice(0, 3);

    const scopedAttendance =
      activeRole === 'Admin'
        ? attendanceLogs
        : attendanceLogs.filter(
            (a) =>
              a.userId === currentUser.id ||
              a.userEmail.trim().toLowerCase() === selfEmailLower,
          );
    const matchedAttendance = (
      q
        ? scopedAttendance.filter(
            (a) =>
              a.userName.toLowerCase().includes(q) ||
              a.department.toLowerCase().includes(q) ||
              a.attendanceDate.toLowerCase().includes(q) ||
              a.status.toLowerCase().includes(q),
          )
        : []
    ).slice(0, 3);

    const matchedDepartments = (
      q
        ? departments.filter((dept) => dept.toLowerCase().includes(q))
        : departments.slice(0, 4)
    ).map((department) => ({
      department,
      count: requests.filter((r) => r.department === department).length,
    }));

    const availableModules = (Object.keys(SECTION_TITLES) as NavSection[])
      .filter(
        (section) =>
          (activeRole === 'Admin' && isSuperAdmin) ||
          (section !== 'audit' && section !== 'settings' && section !== 'bottleneck_radar'),
      )
      .map((section) => ({
        section,
        title:
          section === 'mailchat' && !teamChatEnabled
            ? 'Enterprise Mail'
            : SECTION_TITLES[section].title,
        subtitle:
          section === 'mailchat' && !teamChatEnabled
            ? 'Corporate inbox, attachments, compose & Google Meet calls'
            : SECTION_TITLES[section].subtitle,
      }));

    const matchedWorkspaceTools = (
      q && onSelectWorkspaceTool
        ? WORKSPACE_LAUNCHER_ITEMS.filter(
            (item) =>
              item.label.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q) ||
              item.id.toLowerCase().includes(q),
          ).map((item) => ({
            tool: item.id,
            title: item.label,
            subtitle: item.description,
          }))
        : []
    );

    const matchedModules = (
      q
        ? availableModules.filter(
            (m) =>
              m.title.toLowerCase().includes(q) ||
              m.subtitle.toLowerCase().includes(q) ||
              m.section.toLowerCase().includes(q),
          )
        : availableModules
    ).slice(0, 6);

    const activeUsers = teamMembers.filter(
      (m) => m.active && (m.approvalStatus ?? 'approved') === 'approved',
    );
    const canInspectPeerDirectory = activeRole === 'Admin' && isSuperAdmin;
    const matchedUsers = (
      q
        ? activeUsers.filter(
            (m) =>
              m.name.toLowerCase().includes(q) ||
              m.department.toLowerCase().includes(q) ||
              ((canInspectPeerDirectory || m.id === currentUser.id) &&
                (m.email.toLowerCase().includes(q) || m.employeeId.toLowerCase().includes(q))),
          )
        : []
    ).slice(0, 4);

    const sanitizedAudits = auditLogs.filter((a) => !isPrivateCommsAuditEvent(a));
    const matchedAudits =
      activeRole === 'Admin' && isSuperAdmin && q
        ? sanitizedAudits
            .filter(
              (a) =>
                a.requestId.toLowerCase().includes(q) ||
                a.actorName.toLowerCase().includes(q) ||
                (a.actorEmail ?? '').toLowerCase().includes(q) ||
                a.actorRole.toLowerCase().includes(q) ||
                a.actionType.toLowerCase().includes(q) ||
                a.details.toLowerCase().includes(q),
            )
            .slice(0, 3)
        : [];

    const flatItems: CommandItem[] = [
      ...matchedWorkspaceTools.map((wt) => ({
        kind: 'workspace_tool' as const,
        tool: wt.tool,
        title: wt.title,
        subtitle: wt.subtitle,
      })),
      ...matchedModules.map((mod) => ({
        kind: 'module' as const,
        section: mod.section,
        title: mod.title,
        subtitle: mod.subtitle,
      })),
      ...matchedRequests.map((request) => ({ kind: 'request' as const, request })),
      ...matchedVaultDocs.map((doc) => ({ kind: 'vault' as const, doc })),
      ...matchedSops.map((sop) => ({ kind: 'sop' as const, sop })),
      ...matchedMeetings.map((meeting) => ({ kind: 'meeting' as const, meeting })),
      ...matchedCalendarEvents.map((event) => ({ kind: 'calendar' as const, event })),
      ...matchedAnnouncements.map((announcement) => ({ kind: 'announcement' as const, announcement })),
      ...matchedLeaves.map((leave) => ({ kind: 'leave' as const, leave })),
      ...matchedAttendance.map((log) => ({ kind: 'attendance' as const, log })),
      ...matchedDepartments.map((d) => ({
        kind: 'department' as const,
        department: d.department,
        count: d.count,
      })),
      ...matchedUsers.map((member) => ({ kind: 'user' as const, member })),
      ...matchedAudits.map((audit) => ({ kind: 'audit' as const, audit })),
    ];

    return {
      matchedRequests,
      matchedSops,
      matchedVaultDocs,
      matchedMeetings,
      matchedCalendarEvents,
      matchedAnnouncements,
      matchedLeaves,
      matchedAttendance,
      matchedDepartments,
      matchedWorkspaceTools,
      matchedModules,
      matchedUsers,
      matchedAudits,
      flatItems,
    };
  }, [
    commandQuery,
    requests,
    sops,
    vaultDocuments,
    meetings,
    calendarEvents,
    announcements,
    leaves,
    attendanceLogs,
    departments,
    teamMembers,
    auditLogs,
    activeRole,
    isSuperAdmin,
    onSelectWorkspaceTool,
    currentUser.department,
    currentUser.email,
    currentUser.employeeId,
    currentUser.id,
    currentUser.name,
    nowMs,
  ]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [commandQuery]);

  const executeCommandItem = (item: CommandItem) => {
    if (item.kind === 'request') {
      onSelectRequestById(item.request.id);
    } else if (item.kind === 'sop') {
      if (onSelectSopById) {
        onSelectSopById(item.sop.id);
      } else {
        onSelectSection?.('sops');
      }
    } else if (item.kind === 'vault') {
      if (onSelectVaultDocById) {
        onSelectVaultDocById(item.doc.id);
      } else {
        onSelectSection?.('vault');
      }
    } else if (item.kind === 'meeting') {
      if (onSelectMeetingById) {
        onSelectMeetingById(item.meeting.id);
      } else {
        onSelectSection?.('meetings');
      }
    } else if (item.kind === 'calendar') {
      if (onSelectCalendarDate) {
        onSelectCalendarDate(item.event.date);
      } else {
        onSelectSection?.('calendar');
      }
    } else if (item.kind === 'announcement') {
      if (onSelectAnnouncementById) {
        onSelectAnnouncementById(item.announcement.id);
      } else {
        onSelectSection?.('dashboard');
      }
    } else if (item.kind === 'leave') {
      if (onSelectLeaveOrAttendance) {
        onSelectLeaveOrAttendance(item.leave.code);
      } else {
        onSelectSection?.('leaves');
      }
    } else if (item.kind === 'attendance') {
      if (onSelectLeaveOrAttendance) {
        onSelectLeaveOrAttendance(item.log.userName);
      } else {
        onSelectSection?.('leaves');
      }
    } else if (item.kind === 'department') {
      onSelectDepartment(item.department);
    } else if (item.kind === 'workspace_tool') {
      onSelectWorkspaceTool?.(item.tool);
    } else if (item.kind === 'module') {
      onSelectSection?.(item.section);
    } else if (item.kind === 'user') {
      if (item.member.id === currentUser.id) {
        onOpenProfile();
      } else if (activeRole === 'Admin' && isSuperAdmin) {
        onSelectSection?.('settings');
      } else {
        onSelectSection?.('dashboard');
      }
    } else {
      onSelectAuditMatch(item.audit);
    }
    closeCommandPalette();
  };

  const handleSearchInputChange = (val: string) => {
    setCommandQuery(val);
    setCommandOpen(true);
    if (activeSection === 'requests') {
      onGlobalSearchChange(val);
    }
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const items = commandResults.flatItems;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % items.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) {
        setHighlightedIdx((prev) => (prev - 1 + items.length) % items.length);
      }
    } else if (e.key === 'Enter') {
      if (items.length > 0 && items[highlightedIdx]) {
        e.preventDefault();
        executeCommandItem(items[highlightedIdx]);
      }
    } else if (e.key === 'Escape') {
      closeCommandPalette();
    }
  };

  const renderCommandResultsBody = () => {
    const {
      matchedRequests,
      matchedSops,
      matchedVaultDocs,
      matchedMeetings,
      matchedCalendarEvents,
      matchedAnnouncements,
      matchedLeaves,
      matchedAttendance,
      matchedDepartments,
      matchedWorkspaceTools,
      matchedModules,
      matchedUsers,
      matchedAudits,
      flatItems,
    } = commandResults;
    if (flatItems.length === 0) {
      return (
        <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No workspace records matched &ldquo;{commandQuery}&rdquo;. Private 1-on-1 chats and direct mails are never indexed globally.
        </div>
      );
    }

    let runningIdx = 0;

    return (
      <div className="max-h-[60dvh] divide-y divide-slate-100 overflow-x-hidden overflow-y-auto dark:divide-slate-800">
        {matchedWorkspaceTools.length > 0 && onSelectWorkspaceTool && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              GOOGLE WORKSPACE TOOLS
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedWorkspaceTools.map((wt) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                const launcherItem = WORKSPACE_LAUNCHER_ITEMS.find((i) => i.id === wt.tool);
                return (
                  <button
                    key={wt.tool}
                    type="button"
                    onClick={() =>
                      executeCommandItem({
                        kind: 'workspace_tool',
                        tool: wt.tool,
                        title: wt.title,
                        subtitle: wt.subtitle,
                      })
                    }
                    className={`flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      {launcherItem ? (
                        launcherItem.renderIcon('h-4 w-4 shrink-0')
                      ) : (
                        <LayoutGrid className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {wt.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {wt.subtitle}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold whitespace-nowrap text-indigo-600 dark:text-indigo-400">
                      Open →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedModules.length > 0 && onSelectSection && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              MODULES
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedModules.map((mod) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={mod.section}
                    type="button"
                    onClick={() =>
                      executeCommandItem({
                        kind: 'module',
                        section: mod.section,
                        title: mod.title,
                        subtitle: mod.subtitle,
                      })
                    }
                    className={`flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <LayoutGrid className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {mod.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {mod.subtitle}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold whitespace-nowrap text-indigo-600 dark:text-indigo-400">
                      Jump →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedRequests.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              OPERATIONAL REQUESTS
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedRequests.map((req) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'request', request: req })}
                    className={`flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <ClipboardCheck className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 text-xs font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
                            {req.id}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {req.title}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {req.department} · {req.status} · Owner: {req.submittedBy}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedVaultDocs.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              DOCUMENT VAULT
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedVaultDocs.map((doc) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'vault', doc })}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <FolderLock className="h-4 w-4 shrink-0 text-slate-700 dark:text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {doc.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {doc.folder} · {doc.department} · {doc.currentVersion || 'v1.0'}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedSops.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              SOP &amp; POLICY VAULT
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedSops.map((sop) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={sop.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'sop', sop })}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <BookOpen className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {sop.code} · {sop.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {sop.department} · {sop.category} · {sop.version}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedMeetings.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              MEETINGS &amp; MOM
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedMeetings.map((meeting) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={meeting.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'meeting', meeting })}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Users className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {meeting.code} · {meeting.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {meeting.department} · {meeting.meetingDate} · {meeting.facilitator}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedCalendarEvents.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              CALENDAR EVENTS
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedCalendarEvents.map((ev) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'calendar', event: ev })}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Calendar className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {ev.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {ev.date} {ev.time} · {ev.type} · {ev.department}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedAnnouncements.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              CIRCULARS &amp; NOTICES
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedAnnouncements.map((ann) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={ann.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'announcement', announcement: ann })}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Megaphone className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {ann.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          [{ann.priorityTag}] · {ann.message}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(matchedLeaves.length > 0 || matchedAttendance.length > 0) && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              ATTENDANCE &amp; LEAVES
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedLeaves.map((lve) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={lve.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'leave', leave: lve })}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Clock className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {lve.code} · {lve.employeeName} ({lve.leaveType})
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {lve.startDate} → {lve.endDate} · {lve.status}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })}
              {matchedAttendance.map((att) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'attendance', log: att })}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Clock className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {att.userName} · {att.attendanceDate}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {att.department} · {att.status}
                          {typeof att.totalHours === 'number' ? ` · ${att.totalHours.toFixed(2)}h` : ''}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedDepartments.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              DEPARTMENTS
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedDepartments.map((d) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={d.department}
                    type="button"
                    onClick={() =>
                      executeCommandItem({
                        kind: 'department',
                        department: d.department,
                        count: d.count,
                      })
                    }
                    className={`flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Building2 className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {d.department} Department
                      </span>
                    </div>
                    <span className="shrink-0 text-xs font-medium whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                      {d.count} requests →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedUsers.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              TEAM DIRECTORY
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedUsers.map((member) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'user', member })}
                    className={`flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <UserAvatar
                        name={member.name}
                        avatarUrl={member.avatarUrl}
                        sizeClass="h-7 w-7 shrink-0"
                        textClass="text-[11px]"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {member.name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {activeRole === 'Admin' && isSuperAdmin || member.id === currentUser.id
                            ? `${member.department} · ${member.role} · ${member.email}`
                            : `${member.department} · ${member.role}`}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <PresenceBadge
                        lastActiveAt={member.lastActiveAt || member.lastActive}
                        nowMs={nowMs}
                        compact
                        isOnlineOverride={resolveLivePresenceOverride(
                          member,
                          onlinePresenceKeys,
                          recentlyOfflineKeys,
                        )}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {matchedAudits.length > 0 && (
          <div className="p-2">
            <p className="px-2 py-1 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">
              AUDIT LOGS
            </p>
            <div className="mt-0.5 space-y-0.5">
              {matchedAudits.map((audit) => {
                const currentIdx = runningIdx++;
                const isHighlighted = currentIdx === highlightedIdx;
                return (
                  <button
                    key={audit.id}
                    type="button"
                    onClick={() => executeCommandItem({ kind: 'audit', audit })}
                    className={`flex w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-lg px-3 py-2 text-left transition-colors ${
                      isHighlighted
                        ? 'bg-indigo-50 text-indigo-950 dark:bg-indigo-950/60 dark:text-indigo-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="max-w-[45%] shrink-0 truncate text-[11px] font-bold text-slate-700 tabular-nums dark:text-slate-300">
                            {audit.requestId}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {audit.actionType}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                          {audit.actorName}: {maskSensitiveIdentifiers(audit.details)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] whitespace-nowrap text-slate-400 tabular-nums dark:text-slate-500">
                      {formatDateTime(audit.timestamp)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const isCompactMobile = viewport ? viewport.isMobile : false;
  const isXsMobile = viewport ? viewport.isXs : false;
  const fallbackHeaderWidth = viewport
    ? viewport.isDesktop
      ? Math.max(680, viewport.width - 256)
      : viewport.width
    : 1024;
  const effectiveHeaderWidth =
    measuredHeaderWidth > 0 ? measuredHeaderWidth : fallbackHeaderWidth;
  const isUltraWideHeader = effectiveHeaderWidth >= 1180;
  const isWideHeader = effectiveHeaderWidth >= 940;
  const headerTitleText =
    (effectiveHeaderWidth < 520 ? sectionMeta.compactTitle : sectionMeta.title) ||
    'NexOps Enterprise Hub';

  return (
    <>
    <header
      ref={headerRef}
      className="gpu-accelerated sticky top-0 z-40 w-full max-w-full border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95"
    >
      <div className="mx-auto flex h-16 w-full min-w-0 max-w-[1680px] items-center justify-between gap-2 px-2.5 sm:gap-3 sm:px-5 lg:px-6 2xl:px-8">
        {/* Left: Mobile/Tablet Menu + Clean Active Module / Workspace Title (Never user name/initial) */}
        <div className="flex min-w-0 flex-1 items-center gap-2 pr-1 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 sm:h-9 sm:w-9 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1
              title={sectionMeta.title}
              className="truncate font-display text-sm font-bold tracking-tight text-slate-900 sm:text-base lg:text-[17px] dark:text-slate-100"
            >
              {headerTitleText}
            </h1>
          </div>
        </div>

        {/* Center: Live Instant Jump Search (Tablet/Desktop) */}
        <div
          ref={desktopSearchRef}
          className={`relative z-40 hidden shrink-0 md:block ${
            isUltraWideHeader ? 'w-52' : isWideHeader ? 'w-44' : 'w-40'
          }`}
        >
          <div className="flex h-8 w-full min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 transition-colors focus-within:border-indigo-500 focus-within:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus-within:border-indigo-400 dark:focus-within:bg-slate-900">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <input
              ref={desktopInputRef}
              id="global-request-search"
              type="search"
              value={commandQuery}
              onFocus={() => {
                setNotifOpen(false);
                setProfileOpen(false);
                setWorkspaceMenuOpen(false);
                setCommandOpen(true);
              }}
              onChange={(e) => handleSearchInputChange(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search workspace..."
              aria-label="Search workspace"
              aria-expanded={commandOpen}
              className="min-w-0 flex-1 bg-transparent text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 selection:bg-indigo-200 selection:text-slate-900 focus:outline-none dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:selection:bg-indigo-600 dark:selection:text-white"
            />
            {commandQuery && (
              <button
                type="button"
                onClick={() => {
                  handleSearchInputChange('');
                  desktopInputRef.current?.focus();
                }}
                aria-label="Clear workspace search"
                className="shrink-0 rounded p-0.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {commandOpen && (
            <div
              role="dialog"
              aria-label="Instant Workspace Jump Search"
              className="absolute top-[calc(100%+6px)] left-1/2 z-40 min-w-full w-[min(460px,calc(100vw-24px))] -translate-x-1/2 lg:w-[min(500px,calc(100vw-24px))] xl:w-[min(540px,calc(100vw-24px))] max-w-[calc(100vw-24px)] overflow-x-clip overflow-y-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            >
              {renderCommandResultsBody()}
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/90 px-3.5 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-400">
                <span className="min-w-0 truncate font-semibold text-slate-600 dark:text-slate-300">
                  Instant Jump Search · Modules, Records &amp; People
                </span>
                <span className="shrink-0 whitespace-nowrap">↑↓ · Enter · Esc</span>
              </div>
            </div>
          )}
        </div>

        {/* Right: DB Connection Status + Refresh, Mobile Search, Workspace, New Request, Theme Toggle, Bell, Profile */}
        <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-1.5">
          {/* Live Database Connection Status & Always-Visible Refresh Button */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {lastSyncError ? (
              <div ref={syncWarnRef} className="relative hidden shrink-0 md:block">
                <button
                  type="button"
                  onClick={() => {
                    setSyncWarnOpen((prev) => !prev);
                    setNotifOpen(false);
                    setProfileOpen(false);
                    setWorkspaceMenuOpen(false);
                  }}
                  aria-expanded={syncWarnOpen}
                  aria-label="Cloud sync notice — view details or retry"
                  title={`Cloud Sync Notice: ${sanitizeUserFacingErrorText(lastSyncError)}`}
                  className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-amber-300/80 bg-amber-50 text-xs font-semibold whitespace-nowrap text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/80 ${
                    isUltraWideHeader ? 'px-2.5' : 'w-8'
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  {isUltraWideHeader && <span>Sync Notice</span>}
                </button>
                {syncWarnOpen && (
                  <div
                    role="dialog"
                    aria-label="Cloud Sync Notice"
                    className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                        </span>
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          Cloud Sync Notice
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSyncWarnOpen(false)}
                        aria-label="Close sync notice"
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {sanitizeUserFacingErrorText(lastSyncError)}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Local workspace changes remain safely preserved.
                    </p>
                    <div className="mt-3 flex items-center justify-end gap-2">
                      {onClearSyncWarning && (
                        <button
                          type="button"
                          onClick={() => {
                            onClearSyncWarning();
                            setSyncWarnOpen(false);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          Dismiss
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => {
                          setSyncWarnOpen(false);
                          onSyncNow();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                        <span>{isSyncing ? 'Syncing' : 'Retry Sync'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <span
                title={
                  dbConnected
                    ? 'Connected to live cloud sync'
                    : 'Local workspace storage active'
                }
                className={`hidden h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border text-xs font-semibold whitespace-nowrap md:inline-flex ${
                  isUltraWideHeader ? 'px-2.5' : 'w-8'
                } ${
                  dbConnected
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {dbConnected ? (
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <HardDrive className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                )}
                {isUltraWideHeader && (
                  <span>{dbConnected ? 'Synced' : 'Offline'}</span>
                )}
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                setSyncWarnOpen(false);
                onSyncNow();
              }}
              disabled={isSyncing}
              aria-label="Sync workspace data"
              title={isSyncing ? 'Syncing workspace data...' : 'Sync workspace data'}
              className={`hidden h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60 sm:inline-flex sm:h-9 md:h-8 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white ${
                isUltraWideHeader ? 'px-2.5' : 'w-8 sm:w-9 md:w-8'
              }`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400 ${isSyncing ? 'animate-spin' : ''}`}
              />
              {isUltraWideHeader && <span>{isSyncing ? 'Syncing' : 'Refresh'}</span>}
            </button>
          </div>

          <button
            type="button"
            onClick={openCommandPalette}
            aria-label="Open command search"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 sm:h-9 sm:w-9 md:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Unified Workspace Launcher (Gmail, Google Docs, Google Sheets, Google Forms) */}
          {onSelectWorkspaceTool && (
            <div className="shrink-0" ref={workspaceMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMenuOpen((prev) => !prev);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                aria-expanded={workspaceMenuOpen}
                aria-label="Open Workspace Suite (Gmail, Docs, Sheets, Forms)"
                title="Google Workspace Suite"
                className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors sm:h-9 md:h-8 ${
                  isWideHeader && !isCompactMobile ? 'px-2.5' : 'w-8 sm:w-9 md:w-8'
                } ${
                  activeSection === 'workspace' || activeSection === 'mailchat' || workspaceMenuOpen
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/70 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Briefcase className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                {isWideHeader && !isCompactMobile && (
                  <>
                    <span>Workspace</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </>
                )}
              </button>
            </div>
          )}

          {/* Primary Create Action (Admin or Editor Maker-Checker) */}
          {(activeRole === 'Admin' || activeRole === 'Editor') && (
            <button
              type="button"
              onClick={onOpenCreateModal}
              aria-label="New Request"
              className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-indigo-600 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:h-9 sm:gap-1.5 sm:px-2.5 md:h-8 ${
                isXsMobile
                  ? 'w-8 justify-center px-0'
                  : isWideHeader
                    ? 'px-3'
                    : 'px-2 md:px-2.5'
              }`}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              {!isXsMobile && <span>{isWideHeader ? 'New Request' : 'New'}</span>}
            </button>
          )}

          {/* Global Dark Mode Toggle (Auto Device Detection + Manual Override) */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={
              themePreference === 'system'
                ? `Auto Device Theme (${isDarkMode ? 'Dark' : 'Light'}) — Click to override`
                : `Manual ${isDarkMode ? 'Dark' : 'Light'} Mode — Click to switch`
            }
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:h-9 sm:w-9 md:h-8 md:w-8 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-slate-800 dark:hover:text-amber-200"
          >
            {isDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Notification Bell */}
          <div className="relative shrink-0" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setWorkspaceMenuOpen(false);
                setProfileOpen(false);
              }}
              aria-label={`Notifications (${unreadCount} unread, ${smartSlaAlerts.length} SLA alerts${focusActive ? ', Focus Mode Active' : ''})`}
              title={
                focusActive
                  ? `Focus Mode Active (${focusRemainingLabel}) — Non-urgent alerts snoozed`
                  : 'Notifications & Focus Mode'
              }
              aria-expanded={notifOpen}
              className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 sm:h-9 sm:w-9 md:h-8 md:w-8 ${
                focusActive
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-950'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              {focusActive ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
              {totalAlertCount > 0 && (
                <span
                  className={`absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold text-white tabular-nums ${
                    focusActive ? 'bg-indigo-600' : 'bg-rose-600'
                  }`}
                >
                  {totalAlertCount}
                </span>
              )}
            </button>
          </div>

          {/* User Profile Trigger */}
          <div className="shrink-0" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setWorkspaceMenuOpen(false);
                setNotifOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-label="Open user profile menu"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 text-left whitespace-nowrap transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:h-9 sm:gap-1.5 sm:px-2 md:h-8 md:px-2 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
            >
              <UserAvatar
                name={currentUser.name}
                avatarUrl={currentUser.avatarUrl}
                sizeClass="h-5 w-5 sm:h-6 sm:w-6 md:h-5 md:w-5"
                textClass="text-[10px] sm:text-xs md:text-[10px]"
                roundedClass="rounded-md"
              />
              {isUltraWideHeader && (
                <span className="max-w-[104px] truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {currentUser.name}
                </span>
              )}
              <ChevronDown className="hidden h-3.5 w-3.5 shrink-0 text-slate-500 sm:inline dark:text-slate-400" />
            </button>
          </div>
        </div>
      </div>

      {/* Viewport-Safe Anchored Workspace Launcher Dropdown */}
      {onSelectWorkspaceTool && workspaceMenuOpen && (
        <div
          ref={workspaceDropdownRef}
          className="fixed inset-x-2.5 top-[68px] z-50 max-h-[calc(100dvh-5rem)] w-auto overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl sm:absolute sm:inset-x-auto sm:top-[calc(100%+8px)] sm:right-6 sm:w-80 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="border-b border-slate-100 px-2.5 py-2 dark:border-slate-800">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Google Workspace Suite
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Open directly inside NexOps Enterprise Hub
            </p>
          </div>
          <div className="mt-1.5 space-y-1">
            {onSelectSection && (
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  onSelectSection('mailchat');
                }}
                className={`flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  activeSection === 'mailchat'
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-100'
                    : 'border-slate-200/80 bg-slate-50/70 text-slate-800 hover:bg-indigo-50/60 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-white dark:border-indigo-800 dark:bg-slate-900">
                  {teamChatEnabled ? (
                    <MessageSquare className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  ) : (
                    <Mail className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {teamChatEnabled ? 'Mail & Chat Hub' : 'Enterprise Mail'}
                    </span>
                    {unreadCommsCount > 0 ? (
                      <span className="shrink-0 rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                        {unreadCommsCount}
                      </span>
                    ) : (
                      <GoogleMeetColorIcon className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </span>
                  <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {teamChatEnabled
                      ? 'Mail compose, live chat & Google Meet'
                      : 'Corporate inbox, compose & Google Meet'}
                  </span>
                </span>
              </button>
            )}
            {WORKSPACE_LAUNCHER_ITEMS.map((item) => {
              const isToolSelected =
                activeSection === 'workspace' && activeWorkspaceTool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setWorkspaceMenuOpen(false);
                    onSelectWorkspaceTool(item.id);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    isToolSelected
                      ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-100'
                      : 'text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                    {item.renderIcon('h-5 w-5')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Viewport-Safe Anchored Notifications Popover */}
      {notifOpen && (
        <div
          ref={notifMenuRef}
          className="fixed inset-x-2.5 top-[68px] z-50 max-h-[calc(100dvh-5rem)] w-auto overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-[calc(100%+8px)] sm:right-6 sm:w-96 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-3 sm:px-4 dark:border-slate-800">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Notifications
              </p>
              <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {unreadCount} unread · {smartSlaAlerts.length} SLA alert
                {smartSlaAlerts.length === 1 ? '' : 's'}
                {activeRole === 'Admin' && pendingEditorApprovals.length > 0
                  ? ` · ${pendingEditorApprovals.length} editor approval${pendingEditorApprovals.length === 1 ? '' : 's'}`
                  : ''}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
              {visibleNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={onClearNotifications}
                  title="Clear all notifications"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>
          <div className="max-h-[min(24rem,calc(100vh-11rem))] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {/* Focus / Do-Not-Disturb Mode & Smart Notification Snooze */}
            {onToggleFocusMode && (
              <div className="bg-slate-50/90 px-3.5 py-2.5 sm:px-4 dark:bg-slate-950/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <BellOff
                      className={`h-3.5 w-3.5 shrink-0 ${
                        focusActive
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {focusActive
                          ? `Focus / DND Active · ${focusRemainingLabel}`
                          : 'Focus / Do-Not-Disturb Mode'}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {focusActive
                          ? 'Non-urgent alerts are paused until Focus ends'
                          : 'Temporarily pause non-urgent alerts & catch up later'}
                      </p>
                    </div>
                  </div>
                  {focusActive ? (
                    <button
                      type="button"
                      onClick={() => onToggleFocusMode('off')}
                      className="shrink-0 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      Turn Off
                    </button>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1">
                      {(
                        [
                          { id: '30m', label: '30m' },
                          { id: '1h', label: '1h' },
                          { id: 'until_off', label: 'Until Off' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onToggleFocusMode(opt.id)}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {onSelectSection && (
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onSelectSection('focus_mode');
                      }}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Open Focus Mode &amp; Catch-Up →
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Snoozed Catch-Up Summary (Shown after Focus Mode ends) */}
            {snoozedCatchUpNotifications.length > 0 && (
              <div className="bg-indigo-50/70 px-3.5 py-2.5 sm:px-4 dark:bg-indigo-950/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                    Snoozed Catch-Up ({snoozedCatchUpNotifications.length} update
                    {snoozedCatchUpNotifications.length === 1 ? '' : 's'} while in Focus Mode)
                  </span>
                  {onClearFocusCatchUp && (
                    <button
                      type="button"
                      onClick={onClearFocusCatchUp}
                      className="shrink-0 text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
                <div className="mt-1.5 space-y-1">
                  {snoozedCatchUpNotifications.slice(0, 4).map((item) => (
                    <button
                      key={`catchup-${item.id}`}
                      type="button"
                      onClick={() => {
                        onSelectNotification(item);
                        setNotifOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-md border border-indigo-200/70 bg-white/80 px-2.5 py-1.5 text-left text-[11px] transition-colors hover:bg-white dark:border-indigo-800/60 dark:bg-slate-900/80 dark:hover:bg-slate-900"
                    >
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-800 dark:text-slate-200">
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">
                        {formatDateTime(item.timestamp)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {pendingEditorApprovals.length > 0 && (
              <div className="bg-amber-50/45 dark:bg-amber-950/20">
                <div className="flex items-center justify-between border-b border-amber-100 px-4 py-2 dark:border-amber-900/50">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-amber-800 dark:text-amber-300">
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Editor Change Approvals (Maker-Checker)</span>
                  </span>
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 tabular-nums dark:bg-amber-900/60 dark:text-amber-200">
                    {pendingEditorApprovals.length}
                  </span>
                </div>
                <div className="divide-y divide-amber-100/70 dark:divide-amber-900/40">
                  {pendingEditorApprovals.slice(0, 5).map((chg) => (
                    <button
                      key={`editor-chg-${chg.id}`}
                      type="button"
                      onClick={() => {
                        onSelectSection?.('settings');
                        setNotifOpen(false);
                      }}
                      className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-amber-50/80 dark:hover:bg-amber-950/40"
                    >
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100">
                            {chg.editorName} · {chg.moduleLabel}
                          </span>
                          <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                            Pending Approval
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {chg.itemLabel}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate">{chg.summary}</span>
                          <span className="shrink-0 font-semibold text-indigo-700 dark:text-indigo-400">
                            Review →
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {smartSlaAlerts.length > 0 && (
              <div className="bg-rose-50/35 dark:bg-rose-950/20">
                <div className="flex items-center justify-between border-b border-rose-100 px-4 py-2 dark:border-rose-900/50">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-rose-800 dark:text-rose-300">
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                    <span>Automated SLA &amp; Bottleneck Alerts</span>
                  </span>
                  <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-800 tabular-nums dark:bg-rose-900/60 dark:text-rose-200">
                    {smartSlaAlerts.length}
                  </span>
                </div>
                <div className="divide-y divide-rose-100/70 dark:divide-rose-900/40">
                  {smartSlaAlerts.map(({ request, sla, pendingOver24h }) => (
                    <button
                      key={`sla-alert-${request.id}`}
                      type="button"
                      onClick={() => {
                        onSelectRequestById(request.id);
                        setNotifOpen(false);
                      }}
                      className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-rose-50/80 dark:hover:bg-rose-950/40"
                    >
                      {sla.breached ? (
                        <span
                          className="relative mt-1.5 flex h-2 w-2 shrink-0"
                          aria-hidden="true"
                        >
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-600" />
                        </span>
                      ) : (
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-slate-100">
                            {request.id} · {request.department}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                              sla.breached
                                ? 'border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                                : 'border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            }`}
                          >
                            {sla.breached
                              ? sla.label
                              : pendingOver24h
                                ? 'Pending > 24h'
                                : sla.label}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {request.title}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="truncate">
                            {request.priority} · {request.status} · {request.submittedBy}
                          </span>
                          <span className="shrink-0 font-semibold text-indigo-700 dark:text-indigo-400">
                            Inspect →
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {visibleNotifications.length === 0 &&
            smartSlaAlerts.length === 0 &&
            pendingEditorApprovals.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                All active SLAs are on track and no unread notifications remain.
              </div>
            ) : visibleNotifications.length === 0 ? null : (
              visibleNotifications.map((notif) => {
                const severityIcon =
                  notif.severity === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : notif.severity === 'warning' ? (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  ) : notif.severity === 'danger' ? (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                  ) : (
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  );

                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(notif);
                      setNotifOpen(false);
                    }}
                    className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                      !notif.read
                        ? 'bg-indigo-50/40 dark:bg-indigo-950/30'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    {severityIcon}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {notif.title}
                        </span>
                        {!notif.read && (
                          <span className="shrink-0 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                            Unread
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {notif.message}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                          {formatDateTime(notif.timestamp)}
                        </span>
                        {(notif.requestId || notif.targetSection) && (
                          <span className="font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                            {notif.requestId ? `Open ${notif.requestId} →` : 'View →'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Viewport-Safe Anchored Profile Dropdown (Never clips off screen edge) */}
      {profileOpen && (
        <div
          ref={profileMenuRef}
          className="fixed inset-x-2.5 top-[68px] z-50 max-h-[calc(100dvh-5rem)] w-auto overflow-y-auto rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl sm:absolute sm:inset-x-auto sm:top-[calc(100%+8px)] sm:right-6 sm:w-[340px] dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Profile Identity Header */}
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <UserAvatar
                name={currentUser.name}
                avatarUrl={currentUser.avatarUrl}
                sizeClass="h-9 w-9 shrink-0"
                textClass="text-xs"
                roundedClass="rounded-lg"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {currentUser.name}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {currentUser.signOffTitle || currentUser.title}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {currentUser.employeeId}
            </span>
          </div>

          {/* Email & Live Online Badge */}
          <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
            <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {currentUser.email}
            </p>
            <div className="shrink-0">
              <PresenceBadge
                lastActiveAt={currentUser.lastActiveAt || currentUser.lastActive}
                nowMs={nowMs}
                compact
                isOnlineOverride={resolveLivePresenceOverride(
                  currentUser,
                  onlinePresenceKeys,
                  recentlyOfflineKeys,
                )}
              />
            </div>
          </div>

          {/* Active Permission Tier */}
          <div className="mt-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Active Permission Tier
            </p>
            <p className="mt-0.5 truncate text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              {isSuperAdmin ? 'Super Admin' : currentUser.role} · {currentUser.department}
            </p>
            {isMemberOutOfOfficeActive(currentUser) && (
              <div className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                <p className="font-semibold">
                  Out-of-Office ({formatOooWindow(currentUser)})
                  {currentUser.delegateApproverName
                    ? ` · Cover: ${currentUser.delegateApproverName}`
                    : ''}
                </p>
                {currentUser.oooNote && (
                  <p className="mt-0.5 line-clamp-2 text-[10px] font-normal">
                    {currentUser.oooNote}
                  </p>
                )}
              </div>
            )}
            {focusActive && (
              <p className="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300">
                <span>Focus Mode: {focusRemainingLabel}</span>
                {onToggleFocusMode && (
                  <button
                    type="button"
                    onClick={() => onToggleFocusMode('off')}
                    className="underline"
                  >
                    Turn Off
                  </button>
                )}
              </p>
            )}
          </div>

          {/* Compact Cloud Sync Status & Refresh on Mobile/Tablet (< xl) */}
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 xl:hidden dark:border-slate-800">
            <span
              className={`inline-flex min-w-0 items-center gap-1.5 truncate text-[11px] font-semibold ${
                lastSyncError
                  ? 'text-amber-700 dark:text-amber-300'
                  : dbConnected
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {lastSyncError ? (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              ) : dbConnected ? (
                <Cloud className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <HardDrive className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">
                {lastSyncError
                  ? 'Sync Notice'
                  : dbConnected
                    ? 'Cloud Connected: Supabase'
                    : 'Offline Storage'}
              </span>
            </span>
            <div className="flex shrink-0 items-center gap-1">
              {lastSyncError && onClearSyncWarning && (
                <button
                  type="button"
                  onClick={onClearSyncWarning}
                  className="inline-flex shrink-0 items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-900/50"
                >
                  Dismiss
                </button>
              )}
              <button
                type="button"
                onClick={onSyncNow}
                disabled={isSyncing}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Appearance Theme (Single-Line Header + Even 3-Button Grid) */}
          {onSetThemePreference && (
            <div className="mt-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Appearance Theme
                </p>
                <span className="shrink-0 text-[10px] font-semibold whitespace-nowrap text-indigo-600 dark:text-indigo-400">
                  {themePreference === 'system' ? 'Auto (Device)' : 'Manual Override'}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-950">
                {(
                  [
                    { id: 'system', label: 'System', icon: Monitor },
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'dark', label: 'Dark', icon: Moon },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = themePreference === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetThemePreference(opt.id)}
                      className={`flex min-w-0 items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-indigo-600'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
              {onSelectCorporateTheme && (
                <div className="mt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Corporate Combination
                    </span>
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {(
                        CORPORATE_THEME_COMBOS.find(
                          (c) => c.id === normalizeCorporateThemeCombo(corporateTheme),
                        ) ?? CORPORATE_THEME_COMBOS[0]
                      ).shortLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {CORPORATE_THEME_COMBOS.map((combo) => {
                      const active = normalizeCorporateThemeCombo(corporateTheme) === combo.id;
                      return (
                        <button
                          key={`topbar-combo-${combo.id}`}
                          type="button"
                          onClick={() => onSelectCorporateTheme(combo.id)}
                          title={combo.description}
                          aria-label={`Apply ${combo.name}`}
                          aria-pressed={active}
                          className={`flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                            active
                              ? 'border-indigo-600 bg-indigo-50/70 text-slate-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-white'
                              : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="flex shrink-0 items-center gap-0.5">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${combo.bannerSwatchClass}`}
                            />
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${combo.menuHighlightClass}`}
                            />
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">
                            {combo.shortLabel}
                          </span>
                          {active && (
                            <Check className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Profile & Session Actions */}
          <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setProfileShareExpanded((prev) => !prev)}
              aria-expanded={profileShareExpanded}
              className="flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Share2 className="h-3.5 w-3.5 shrink-0 text-[#0F172A] dark:text-indigo-400" />
                <span className="truncate">Share Link</span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                  profileShareExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
            {profileShareExpanded && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/70">
                <button
                  type="button"
                  onClick={() => void handleCopyShareLink('copy')}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    linkCopied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500'
                  }`}
                >
                  {linkCopied ? (
                    <Check className="h-3 w-3 shrink-0" />
                  ) : (
                    <Link2 className="h-3 w-3 shrink-0" />
                  )}
                  <span>{linkCopied ? 'Link copied' : 'Copy Link'}</span>
                </button>
                {instagramFeedback && (
                  <p className="mt-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200">
                    Link copied — paste it in Instagram DM or Story
                  </p>
                )}
                <div className="mt-1.5 grid grid-cols-2 gap-1">
                  <a
                    href={externalShareTargets.gmail}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <GmailColorIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>Gmail</span>
                  </a>
                  <a
                    href={externalShareTargets.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm bg-emerald-500 text-[8px] font-bold text-white">
                      W
                    </span>
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={externalShareTargets.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm bg-[#1877F2] text-[9px] font-bold text-white">
                      f
                    </span>
                    <span>Facebook</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink('instagram')}
                    className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-left text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm bg-gradient-to-tr from-amber-500 via-pink-500 to-violet-600 text-[8px] font-bold text-white">
                      IG
                    </span>
                    <span>Instagram</span>
                  </button>
                  <a
                    href={externalShareTargets.twitter}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setProfileOpen(false)}
                    className="col-span-2 flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm bg-[#0F172A] text-[8px] font-bold text-white dark:bg-slate-700">
                      X
                    </span>
                    <span>Twitter (X)</span>
                  </a>
                </div>
              </div>
            )}
            {onSelectSection && (
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onSelectSection('user_settings');
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                  activeSection === 'user_settings'
                    ? 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Settings className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span>Settings</span>
              </button>
            )}
            {onOpenShortcuts && (
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onOpenShortcuts();
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <span className="flex items-center gap-2">
                  <Keyboard className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <span>Keyboard Shortcuts</span>
                </span>
                <span className="font-mono text-[10px] font-medium text-slate-400 dark:text-slate-500">
                  Shift + /
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                onOpenProfile();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Camera className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>Upload / Manage Profile Photo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                onOpenProfile();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <PenTool className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>Profile &amp; Digital Signature</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Compact Expandable Instant Jump Search (< md) */}
      {mobileSearchOpen && (
        <div
          ref={mobileSearchRef}
          className="relative z-40 border-t border-slate-200 bg-white px-2.5 py-2 md:hidden dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="relative z-40">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 transition-colors focus-within:border-indigo-500 focus-within:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus-within:border-indigo-400 dark:focus-within:bg-slate-900">
              <Search className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
              <input
                ref={mobileInputRef}
                type="search"
                value={commandQuery}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search workspace..."
                aria-label="Mobile workspace search"
                className="min-w-0 flex-1 bg-transparent text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 selection:bg-indigo-200 selection:text-slate-900 focus:outline-none dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:selection:bg-indigo-600 dark:selection:text-white"
              />
              {commandQuery && (
                <button
                  type="button"
                  onClick={() => {
                    handleSearchInputChange('');
                    mobileInputRef.current?.focus();
                  }}
                  className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={closeCommandPalette}
                aria-label="Close mobile search"
                className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {commandOpen && (
              <div
                role="dialog"
                aria-label="Instant Workspace Jump Search"
                className="absolute top-[calc(100%+6px)] right-0 left-0 z-40 w-full max-w-full overflow-x-clip overflow-y-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
              >
                {renderCommandResultsBody()}
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/90 px-3.5 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-400">
                  <span className="min-w-0 truncate font-semibold text-slate-600 dark:text-slate-300">
                    Instant Jump Search · Modules, Records &amp; People
                  </span>
                  <span className="shrink-0 whitespace-nowrap">↑↓ · Enter · Esc</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
    </>
  );
}
