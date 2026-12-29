import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Download, Printer, RefreshCw, ShieldAlert, ShieldCheck, WifiOff, X } from 'lucide-react';
import { AssetsInventoryView } from './components/AssetsInventoryView';
import { AuditLogsView } from './components/AuditLogsView';
import { CalendarView } from './components/CalendarView';
import { CreateRequestModal, CreateRequestPayload } from './components/CreateRequestModal';
import { DashboardView } from './components/DashboardView';
import { ImportedRequestRow, ImportRequestsModal } from './components/ImportRequestsModal';
import { HolidayCalendarView } from './components/HolidayCalendarView';
import { CreateLeavePayload, LeavesView } from './components/LeavesView';
import { DepartmentVerificationScreen } from './components/DepartmentVerificationScreen';
import {
  KeyboardShortcutsModal,
  WORKSPACE_NAV_SHORTCUTS,
} from './components/KeyboardShortcutsModal';
import { LoginScreen, InitialAdminPayload, RegisterUserPayload, SignUpOutcome } from './components/LoginScreen';
import {
  MailChatHubView,
  SaveCorporateDraftPayload,
  SendChatMessagePayload,
  SendCorporateMailPayload,
  StartGoogleMeetPayload,
} from './components/MailChatHubView';
import { CreateMeetingPayload, MeetingsMomView } from './components/MeetingsMomView';
import { NexOpsLoadingOverlay } from './components/NexOpsLoadingOverlay';
import { NexOpsLogo } from './components/NexOpsLogo';
import { OfficialReportModal } from './components/OfficialReportModal';
import { OrgChartView } from './components/OrgChartView';
import { OurPeopleView } from './components/OurPeopleView';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { ProjectsDirectoryView } from './components/ProjectsDirectoryView';
import { QuickChatDrawer } from './components/QuickChatDrawer';
import { RequestDetailDrawer } from './components/RequestDetailDrawer';
import { RequestsQueueView } from './components/RequestsQueueView';
import { Sidebar } from './components/Sidebar';
import { SopRevisionPayload, SopVaultView } from './components/SopVaultView';
import { TeamSettingsView } from './components/TeamSettingsView';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { CreateTripRequestPayload, TripRequestsView } from './components/TripRequestsView';
import { UserProfileModal } from './components/UserProfileModal';
import { UserSettingsView } from './components/UserSettingsView';
import { DocumentVaultView, VaultNewVersionPayload } from './components/DocumentVaultView';
import { PdfTextExtractorPanel } from './components/PdfTextExtractorPanel';
import type { FixedCvFormData } from './utils/pdfStructureParser';
import { WelcomeScreen } from './components/WelcomeScreen';
import { WorkspaceSkeleton } from './components/WorkspaceSkeleton';
import { WorkspaceToolsView } from './components/WorkspaceToolsView';
import { BottleneckRadarView } from './components/ops/BottleneckRadarView';
import { FocusModeView } from './components/ops/FocusModeView';
import { OooCoverageView } from './components/ops/OooCoverageView';
import { SlaDeadlineTrackerView } from './components/ops/SlaDeadlineTrackerView';
import {
  CORPORATE_20_PROJECTS,
  mergeCorporateBaselineProjects,
} from './data/enterpriseDataset';
import { useViewport } from './hooks/useViewport';
import {
  AnnouncementPriorityTag,
  AnnouncementSeverity,
  AppNotification,
  ApprovalStageSignOff,
  AssetCondition,
  AssetHistoryEntry,
  AssetStatus,
  AttendanceLog,
  AuditActionType,
  AuditEvent,
  AuthSession,
  CalendarEvent,
  CompanyAnnouncement,
  CompanyAsset,
  CompanyBrandingConfig,
  CompanyProject,
  CorporateMailMessage,
  DEFAULT_FOCUS_MODE,
  DEFAULT_SLA_POLICY,
  DEFAULT_USER_PREFERENCES,
  Department,
  DepartmentShiftConfig,
  DigitalApprovalStamp,
  DocumentSignOffRequest,
  DocumentVaultItem,
  DocumentVersionEntry,
  EditorChangePayload,
  FocusSnoozeDuration,
  LeaveRequest,
  MAINTENANCE_MODE_ERROR_MESSAGE,
  MeetingActionItem,
  MeetingActionStatus,
  MeetingMinute,
  NavSection,
  NexOpsState,
  OperationalRequest,
  PendingEditorChange,
  PendingEditorChangeAction,
  PendingEditorChangeDiff,
  PendingEditorChangeModule,
  PermissionMatrix,
  Priority,
  QuickBookmark,
  RecycleBinItem,
  RequestStatus,
  Role,
  SopAcknowledgment,
  SopDocument,
  TableSyncStatus,
  TaskComment,
  TaskSubtask,
  TeamChatMessage,
  TeamMember,
  TeamPoll,
  ThemePreference,
  ToastMessage,
  TripRequest,
  TripStatus,
  UserPreferences,
  WorkflowApprovalStatus,
  WorkspaceEmailLog,
  WorkspaceSavedLink,
  WorkspaceToolType,
} from './types/nexops';
import {
  buildMemberFromSupabaseUser,
  dataService,
  extractSupabaseErrorMessage,
  mergeCalendarEvents,
  mergeChatMessages,
  mergeCorporateMails,
  mergeMeetings,
  ProvisionEmployeePayload,
  supabase,
  SYSTEM_STATE_KEYS,
} from './services/dataService';
import {
  disconnectGoogleWorkspace,
  fetchGmailUnreadCount,
  getCurrentGoogleUser,
  getGoogleWorkspaceAccessToken,
  initGoogleWorkspaceAuth,
  signInWithGoogleAuth,
  signInWithGoogleWorkspace,
} from './services/googleWorkspaceService';
import {
  applyUserPreferencesToDom,
  AttendanceSummaryRow,
  buildBottleneckRadarSummary,
  createRecycleBinExpiry,
  downloadSystemBackupJson,
  evaluateAttendanceTags,
  exportAttendanceSummaryCsv,
  extractDmPeerEmail,
  formatCurrency,
  formatDateTime,
  generateNextRequestId,
  getDocumentExpiryInfo,
  getRequestSlaStatus,
  getShiftForDepartment,
  getTodayDateString,
  hasWorkspacePermission,
  isActionItemOpen,
  isAssetAlert,
  isDmParticipant,
  isFocusModeCurrentlyActive,
  isLeavePendingStatus,
  isMemberOutOfOfficeActive,
  isPrivateCommsAuditEvent,
  isStrictChatParticipant,
  isStrictDmThreadMessage,
  isStrictMailParticipant,
  isStrictMailRecipient,
  isStrictWorkspaceEmailParticipant,
  isMaintenanceAdminEmail,
  isSuperAdminEmail,
  isSuperAdminEmployeeId,
  clearLegacyGlobalThemeKeys,
  loadQuickBookmarks,
  loadUserPreferences,
  loadUserThemePreference,
  maskEmailForLog,
  normalizeActionItemStatus,
  normalizePermissionMatrix,
  normalizePrivateChatMessage,
  normalizeRole,
  normalizeShiftRosters,
  pruneExpiredRecycleBin,
  requiresTwoTierApproval,
  resetDomThemeToLight,
  resolveEffectiveReviewer,
  resolveUserThemeScopeId,
  sanitizeExternalHttpUrl,
  sanitizePostgrestEmailFilter,
  sanitizeQuickBookmarks,
  sanitizeSafeUploadDataUrl,
  saveQuickBookmarks,
  saveUserPreferences,
  saveUserThemePreference,
  SHAREABLE_NAV_SECTIONS,
  sortTeamMembersStable,
  SUPER_ADMIN_EMPLOYEE_ID,
  upsertTeamMemberStable,
} from './utils/storage';

export default function App() {
  const [state, setState] = useState<NexOpsState>(() => {
    const loaded = dataService.loadStateSync();
    return {
      ...loaded,
      teamMembers: sortTeamMembersStable(loaded.teamMembers),
    };
  });
  const [branding, setBranding] = useState<CompanyBrandingConfig>(() =>
    dataService.branding.loadSync(),
  );
  const isTeamChatEnabled = branding.teamChatEnabled !== false;
  const teamChatEnabledRef = useRef<boolean>(isTeamChatEnabled);
  useEffect(() => {
    teamChatEnabledRef.current = isTeamChatEnabled;
  }, [isTeamChatEnabled]);
  // Single server-backed Maintenance Mode semantics (non-inverted):
  //   true  ("Active" / Locked)   -> ONLY verified Admin / Super Admin accounts allowed; non-admins see ONLY "Please try again later."
  //   false ("Inactive" / Unlocked) -> approved standard and admin users may sign in freely
  const isMaintenanceLocked = Boolean(branding.maintenanceMode);
  const maintenanceModeRef = useRef<boolean>(isMaintenanceLocked);
  useEffect(() => {
    maintenanceModeRef.current = isMaintenanceLocked;
  }, [isMaintenanceLocked]);
  const serverAuthTokenRef = useRef<string | null>(null);
  const [maintenanceMeta, setMaintenanceMeta] = useState<{
    updated_at: string | null;
    updated_by: string | null;
  }>({ updated_at: null, updated_by: null });
  const [maintenanceBlockedMessage, setMaintenanceBlockedMessage] = useState<string | null>(() => {
    if (!branding.maintenanceMode) return null;
    const initial = dataService.auth.loadSessionSync();
    if (!initial || !initial.isAuthenticated) return null;
    const isAdmin =
      initial.userRole === 'Admin' ||
      initial.isSuperAdmin === true ||
      isMaintenanceAdminEmail(initial.userEmail);
    return isAdmin ? null : MAINTENANCE_MODE_ERROR_MESSAGE;
  });
  const [serverMaintenanceAdminAllowed, setServerMaintenanceAdminAllowed] = useState<boolean>(false);
  const [maintenanceUpdating, setMaintenanceUpdating] = useState<boolean>(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => {
    const initial = dataService.auth.loadSessionSync();
    if (!initial || !initial.isAuthenticated) return initial;
    if (branding.maintenanceMode) {
      const isAdmin =
        initial.userRole === 'Admin' ||
        initial.isSuperAdmin === true ||
        isMaintenanceAdminEmail(initial.userEmail);
      if (!isAdmin) {
        dataService.auth.clearSessionSync();
        return null;
      }
    }
    return initial;
  });
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mailChatRequestedMode, setMailChatRequestedMode] = useState<{
    mode: 'mail' | 'chat';
    nonce: number;
  } | null>(null);
  const [activeWorkspaceTool, setActiveWorkspaceTool] = useState<WorkspaceToolType>('gmail');
  const viewport = useViewport();
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nexops_sidebar_collapsed_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (viewport.isDesktop && mobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  }, [viewport.isDesktop, mobileMenuOpen]);
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => {
    clearLegacyGlobalThemeKeys();
    const scopeId = authSession?.isAuthenticated
      ? resolveUserThemeScopeId({
          userId: authSession.userId,
          employeeId: authSession.employeeId,
          email: authSession.userEmail,
        })
      : null;
    return scopeId ? loadUserThemePreference(scopeId) : 'light';
  });
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    try {
      return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemPrefersDark(e.matches);
    };
    setSystemPrefersDark(mediaQuery.matches);
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  const [passwordRecoveryState, setPasswordRecoveryState] = useState<{
    active: boolean;
    email: string;
  }>({ active: false, email: '' });
  const [welcomeStepPending, setWelcomeStepPending] = useState(false);
  const [logoTransition, setLogoTransition] = useState<{
    visible: boolean;
    fading: boolean;
    key: number;
    label: string;
  }>({
    visible: false,
    fading: false,
    key: 0,
    label: 'Loading NexOps Enterprise Hub...',
  });
  const transitionFadeTimerRef = useRef<number | null>(null);
  const transitionHideTimerRef = useRef<number | null>(null);

  const clearLogoTransition = useCallback(() => {
    if (transitionFadeTimerRef.current !== null) {
      window.clearTimeout(transitionFadeTimerRef.current);
      transitionFadeTimerRef.current = null;
    }
    if (transitionHideTimerRef.current !== null) {
      window.clearTimeout(transitionHideTimerRef.current);
      transitionHideTimerRef.current = null;
    }
    setLogoTransition((prev) =>
      prev.visible || prev.fading ? { ...prev, visible: false, fading: false } : prev,
    );
  }, []);

  const triggerLogoTransition = useCallback(
    (label = 'Loading NexOps Enterprise Hub...', durationMs = 2000) => {
      if (transitionFadeTimerRef.current !== null) {
        window.clearTimeout(transitionFadeTimerRef.current);
        transitionFadeTimerRef.current = null;
      }
      if (transitionHideTimerRef.current !== null) {
        window.clearTimeout(transitionHideTimerRef.current);
        transitionHideTimerRef.current = null;
      }
      const fadeDelay = Math.max(0, durationMs - 200);
      setLogoTransition((prev) => ({
        visible: true,
        fading: false,
        key: prev.key + 1,
        label,
      }));
      transitionFadeTimerRef.current = window.setTimeout(() => {
        transitionFadeTimerRef.current = null;
        setLogoTransition((prev) => (prev.visible ? { ...prev, fading: true } : prev));
      }, fadeDelay);
      transitionHideTimerRef.current = window.setTimeout(() => {
        transitionHideTimerRef.current = null;
        setLogoTransition((prev) => ({ ...prev, visible: false, fading: false }));
      }, durationMs);
    },
    [],
  );

  useEffect(() => {
    triggerLogoTransition('Loading NexOps Enterprise Hub...', 2000);
    return () => {
      clearLogoTransition();
    };
  }, [triggerLogoTransition, clearLogoTransition]);

  const isDarkMode = themePreference === 'system' ? systemPrefersDark : themePreference === 'dark';
  const isSessionAdminCandidate = Boolean(
    authSession?.isAuthenticated &&
      (authSession.userRole === 'Admin' ||
        authSession.isSuperAdmin ||
        isMaintenanceAdminEmail(authSession.userEmail) ||
        serverMaintenanceAdminAllowed),
  );
  const showLoginScreenGate =
    !authSession ||
    !authSession.isAuthenticated ||
    passwordRecoveryState.active ||
    (isMaintenanceLocked && !isSessionAdminCandidate);

  const activeThemeScopeId = useMemo(
    () =>
      authSession?.isAuthenticated
        ? resolveUserThemeScopeId({
            userId: authSession.userId,
            employeeId: authSession.employeeId,
            email: authSession.userEmail,
          })
        : null,
    [authSession?.isAuthenticated, authSession?.userId, authSession?.employeeId, authSession?.userEmail],
  );
  const activeThemeScopeRef = useRef<string | null>(activeThemeScopeId);
  activeThemeScopeRef.current = activeThemeScopeId;

  const [userPreferences, setUserPreferences] = useState<UserPreferences>(() =>
    activeThemeScopeId ? loadUserPreferences(activeThemeScopeId) : { ...DEFAULT_USER_PREFERENCES },
  );
  const userPrefsRef = useRef<UserPreferences>(userPreferences);

  useEffect(() => {
    userPrefsRef.current = userPreferences;
    if (authSession?.isAuthenticated && activeThemeScopeId) {
      applyUserPreferencesToDom(userPreferences);
    }
  }, [authSession?.isAuthenticated, activeThemeScopeId, userPreferences]);

  useEffect(() => {
    // Immediately clear previous user's DOM theme on sign-out or account switch
    resetDomThemeToLight();
    if (!authSession?.isAuthenticated || !activeThemeScopeId) {
      const defaults = { ...DEFAULT_USER_PREFERENCES };
      setUserPreferences(defaults);
      userPrefsRef.current = defaults;
      setThemePreference('light');
      return;
    }

    const loadedPrefs = loadUserPreferences(activeThemeScopeId);
    const loadedMode = loadUserThemePreference(activeThemeScopeId);
    setUserPreferences(loadedPrefs);
    userPrefsRef.current = loadedPrefs;
    setThemePreference(loadedMode);
  }, [authSession?.isAuthenticated, authSession?.userId, activeThemeScopeId]);

  const handleSetThemePreference = useCallback(
    (nextPref: ThemePreference) => {
      setThemePreference(nextPref);
      const scopeId = activeThemeScopeRef.current;
      if (authSession?.isAuthenticated && scopeId) {
        // Strictly per-user + per-device (mobile vs desktop); never sync theme across devices or tabs
        saveUserThemePreference(scopeId, nextPref);
      }
    },
    [authSession?.isAuthenticated],
  );

  const [quickBookmarks, setQuickBookmarks] = useState<QuickBookmark[]>(() => {
    const email = authSession?.userEmail || '';
    const role: Role = authSession?.userRole ?? 'Viewer';
    return loadQuickBookmarks(email, role, isSuperAdminEmail(email) && role === 'Admin');
  });

  useEffect(() => {
    const email = authSession?.userEmail || '';
    const role: Role = authSession?.userRole ?? 'Viewer';
    setQuickBookmarks(loadQuickBookmarks(email, role, isSuperAdminEmail(email) && role === 'Admin'));
  }, [authSession?.userEmail, authSession?.userRole]);

  const handleUpdateQuickBookmarks = useCallback(
    (next: QuickBookmark[]) => {
      const email = authSession?.userEmail || '';
      const role: Role = authSession?.userRole ?? 'Viewer';
      const isSuper = isSuperAdminEmail(email) && role === 'Admin';
      const sanitized = sanitizeQuickBookmarks(next, role, isSuper);
      saveQuickBookmarks(email, sanitized);
      setQuickBookmarks(sanitized);
    },
    [authSession?.userEmail, authSession?.userRole],
  );

  // Queue filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<RequestStatus | 'All'>('All');
  const [departmentFilter, setDepartmentFilter] = useState<Department | 'All'>('All');
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'All'>('All');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Modals & Drawers
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [shortcutsOverlayOpen, setShortcutsOverlayOpen] = useState(false);
  const [pendingShortcutPrefix, setPendingShortcutPrefix] = useState<'g' | null>(null);
  const pendingShortcutPrefixRef = useRef<'g' | null>(null);
  const pendingShortcutTimerRef = useRef<number | null>(null);
  const [templateSource, setTemplateSource] = useState<OperationalRequest | null>(null);
  const [editingRequest, setEditingRequest] = useState<OperationalRequest | null>(null);
  const [reportModalState, setReportModalState] = useState<{
    open: boolean;
    requestId: string | null;
  }>({ open: false, requestId: null });
  const [attendancePrintModal, setAttendancePrintModal] = useState<{
    open: boolean;
    startDate: string;
    endDate: string;
    department: string;
    rows: AttendanceSummaryRow[];
  } | null>(null);
  const [jumpSopId, setJumpSopId] = useState<string | null>(null);
  const [jumpVaultDocId, setJumpVaultDocId] = useState<string | null>(null);
  const [jumpMeetingId, setJumpMeetingId] = useState<string | null>(null);
  const [jumpCalendarDate, setJumpCalendarDate] = useState<string | null>(null);
  const [jumpAnnouncementId, setJumpAnnouncementId] = useState<string | null>(null);
  const [jumpLeaveQuery, setJumpLeaveQuery] = useState<string | null>(null);

  // Toast Queue, Hydration & Cloud Sync State
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isHydrating, setIsHydrating] = useState(
    () => dataService.isSupabaseConfigured(),
  );
  const [dbConnected, setDbConnected] = useState(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [avatarSyncError, setAvatarSyncError] = useState<string | null>(() =>
    dataService.profile.getPendingAvatarSync()
      ? 'Profile picture saved locally and waiting to sync to the cloud.'
      : null,
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [tableDiagnostics, setTableDiagnostics] = useState<TableSyncStatus[]>(() =>
    dataService.getOfflineDiagnostics(),
  );
  const [isAdminInitialized, setIsAdminInitialized] = useState(() =>
    dataService.auth.hasLocalAdminSync(dataService.loadStateSync().teamMembers),
  );
  const realtimeTimerRef = useRef<number | null>(null);
  const isSigningInRef = useRef(false);
  const [onlinePresenceKeys, setOnlinePresenceKeys] = useState<Set<string>>(() => new Set());
  const [recentlyOfflineKeys, setRecentlyOfflineKeys] = useState<Set<string>>(() => new Set());
  const presenceChannelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null);
  const commsChannelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null);
  const deletedMailIdsRef = useRef<Set<string>>(new Set());
  const deletedCalendarIdsRef = useRef<Set<string>>(new Set());
  const recentlyOfflineTimersRef = useRef<Map<string, number>>(new Map());

  // Unified Google Workspace OAuth session state shared across Gmail, Docs, Sheets & Forms
  const [googleToken, setGoogleToken] = useState<string | null>(() =>
    getGoogleWorkspaceAccessToken(),
  );
  const [gmailUnreadCount, setGmailUnreadCount] = useState<number>(0);
  const [googleEmail, setGoogleEmail] = useState<string | null>(
    () => getCurrentGoogleUser()?.email ?? null,
  );
  const [googleDisplayName, setGoogleDisplayName] = useState<string | null>(
    () => getCurrentGoogleUser()?.displayName ?? null,
  );
  const [googlePhotoUrl, setGooglePhotoUrl] = useState<string | null>(
    () => getCurrentGoogleUser()?.photoURL ?? null,
  );
  const [googleConnecting, setGoogleConnecting] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);

  // Network Resilience & 30-Minute Session Idle Timeout State
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('nexops_pending_sync_count_v1');
      const parsed = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  });
  const [idleWarningSecondsLeft, setIdleWarningSecondsLeft] = useState<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const idleWarningActiveRef = useRef<boolean>(false);
  const hasMountedStateRef = useRef<boolean>(false);
  const isOnlineRef = useRef<boolean>(isOnline);
  const pendingSyncCountRef = useRef<number>(pendingSyncCount);
  const isFlushingPendingRef = useRef<boolean>(false);
  const isSyncingRef = useRef<boolean>(false);
  const syncFailureStreakRef = useRef<number>(0);
  const syncCooldownUntilRef = useRef<number>(0);
  const lastSyncCompletedAtRef = useRef<number>(0);
  const lastCloudWriteAtRef = useRef<number>(0);
  const lastVisibilitySyncTsRef = useRef<number>(0);
  const lastWriteWarningToastRef = useRef<{ message: string; ts: number }>({ message: '', ts: 0 });
  const selfAvatarWriteGuardUntilRef = useRef<number>(0);
  const currentUserNameRef = useRef<string>('');
  const selfEmailRef = useRef<string>('');
  const lastSecurityAlertRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });
  const denyContextRef = useRef<{
    isAuthenticated: boolean;
    name: string;
    email: string;
    role: Role;
    signOffTitle: string;
    title: string;
  }>({
    isAuthenticated: false,
    name: 'Unauthenticated',
    email: '',
    role: 'Viewer',
    signOffTitle: 'Viewer',
    title: 'Viewer',
  });
  const syncSnapshotRef = useRef<{ state: NexOpsState; branding: CompanyBrandingConfig }>({
    state,
    branding,
  });

  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    pendingSyncCountRef.current = pendingSyncCount;
  }, [pendingSyncCount]);

  useEffect(() => {
    syncSnapshotRef.current = { state, branding };
  }, [state, branding]);

  useEffect(() => {
    try {
      localStorage.setItem('nexops_pending_sync_count_v1', String(pendingSyncCount));
    } catch {
      // Ignore storage quota errors
    }
  }, [pendingSyncCount]);

  useEffect(() => {
    dataService.saveStateSync(state);
    if (!hasMountedStateRef.current) {
      hasMountedStateRef.current = true;
      return;
    }
    if (!isOnlineRef.current) {
      setPendingSyncCount((prev) => prev + 1);
    }
  }, [state]);

  useEffect(() => {
    document.title = `${branding.companyName} — ${branding.tagline}`;
  }, [branding.companyName, branding.tagline]);

  useEffect(() => {
    try {
      localStorage.setItem('nexops_sidebar_collapsed_v1', String(sidebarCollapsed));
    } catch {
      // Ignore storage quota errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const unsubscribe = initGoogleWorkspaceAuth(
      (user, token) => {
        setGoogleToken(token);
        setGoogleEmail(user.email ?? null);
        setGoogleDisplayName(user.displayName ?? null);
        setGooglePhotoUrl(user.photoURL ?? null);
      },
      () => {
        const cur = getCurrentGoogleUser();
        setGoogleToken(getGoogleWorkspaceAccessToken());
        setGoogleEmail(cur?.email ?? null);
        setGoogleDisplayName(cur?.displayName ?? null);
        setGooglePhotoUrl(cur?.photoURL ?? null);
      },
    );
    return unsubscribe;
  }, []);

  const pushToast = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastMessage['variant'] = 'success',
      bypassFocusSuppression = false,
    ) => {
      if (
        !bypassFocusSuppression &&
        variant !== 'error' &&
        isFocusModeCurrentlyActive(userPrefsRef.current.focusMode)
      ) {
        return;
      }
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = 4200;
      setToasts((prev) => [...prev, { id, title, description, variant, durationMs }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const denyPermission = useCallback(
    (actionLabel: string, requiredRole: string) => {
      pushToast(
        'Permission Restricted',
        `${actionLabel} requires ${requiredRole} privileges.`,
        'warning',
      );
      const actor = denyContextRef.current;
      if (!actor.isAuthenticated) return;
      const nowMs = Date.now();
      if (
        lastSecurityAlertRef.current.key === actionLabel &&
        nowMs - lastSecurityAlertRef.current.ts < 5000
      ) {
        return;
      }
      lastSecurityAlertRef.current = { key: actionLabel, ts: nowMs };
      const maskedEmail = actor.email ? maskEmailForLog(actor.email) : 'unknown';
      const securityAudit: AuditEvent = {
        id: `aud-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
        requestId: 'SEC-ACCESS',
        timestamp: new Date(nowMs).toISOString(),
        actorName: actor.name,
        actorEmail: actor.email || undefined,
        actorRole: actor.role,
        actorSignOffTitle: actor.signOffTitle || actor.title,
        actionType: 'Security Alert',
        details: `Blocked unauthorized attempt by ${actor.name} (${maskedEmail}, ${actor.role}) to "${actionLabel}" — requires ${requiredRole}.`,
      };
      setState((prev) => ({
        ...prev,
        globalAuditLogs: [securityAudit, ...prev.globalAuditLogs],
      }));
      void dataService.auditLogs.append(securityAudit).catch(() => {});
    },
    [pushToast],
  );

  const handleCloudWriteError = useCallback(
    (err: unknown) => {
      const message = extractSupabaseErrorMessage(err);
      const nowMs = Date.now();
      lastCloudWriteAtRef.current = nowMs;
      console.warn('[NexOps Cloud Sync Fallback]', message);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        setDbConnected(false);
        setLastSyncError(null);
        setPendingSyncCount((prev) => prev + 1);
        return;
      }
      if (!dataService.isSupabaseConfigured()) {
        setLastSyncError(null);
        return;
      }
      setLastSyncError(message);
      if (
        lastWriteWarningToastRef.current.message !== message ||
        nowMs - lastWriteWarningToastRef.current.ts > 20_000
      ) {
        lastWriteWarningToastRef.current = { message, ts: nowMs };
        pushToast('Cloud Sync Notice', message, 'warning');
      }
    },
    [pushToast],
  );

  // Hydrate live Supabase Auth user on mount & auth state changes
  useEffect(() => {
    const client = supabase;
    if (!client) return;

    const applySupabaseUser = async (
      sbUser: Parameters<typeof buildMemberFromSupabaseUser>[0],
      isInitialHydration = false,
    ) => {
      const savedSession = dataService.auth.loadSessionSync();
      const member = buildMemberFromSupabaseUser(sbUser, dataService.loadStateSync().teamMembers);
      const isNewPendingUser =
        !dataService
          .loadStateSync()
          .teamMembers.some(
            (m) => m.id === member.id || m.email.toLowerCase() === member.email.toLowerCase(),
          ) &&
        !isSuperAdminEmail(member.email) &&
        (member.approvalStatus ?? 'pending') === 'pending';

      const pendingAdminNotif: AppNotification | null = isNewPendingUser
        ? {
            id: `notif-reg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: 'New User Awaiting Approval',
            message: `${member.name} (${member.email}) signed up and requires Admin access approval.`,
            timestamp: new Date().toISOString(),
            read: false,
            targetSection: 'settings',
            recipientRole: 'Admin',
            actorEmail: member.email,
            category: 'user_approval',
            severity: 'warning',
          }
        : null;

      setState((prev) => {
        const nowIso = new Date().toISOString();
        const existing = prev.teamMembers.find(
          (m) => m.id === member.id || m.email.toLowerCase() === member.email.toLowerCase(),
        );
        const resolvedMember: TeamMember = existing
          ? {
              ...existing,
              ...member,
              lastActive: nowIso,
              lastActiveAt: nowIso,
            }
          : member;
        return {
          ...prev,
          activeRole: member.role,
          teamMembers: upsertTeamMemberStable(prev.teamMembers, resolvedMember),
          notifications: pendingAdminNotif
            ? [pendingAdminNotif, ...prev.notifications]
            : prev.notifications,
        };
      });
      if (pendingAdminNotif) {
        void dataService.notifications.create(pendingAdminNotif);
      }

      const matchingSaved =
        savedSession &&
        savedSession.isAuthenticated &&
        (savedSession.userId === member.id ||
          (savedSession.userEmail &&
            savedSession.userEmail.toLowerCase() === member.email.toLowerCase()))
          ? savedSession
          : null;

      const preservedIdentityVerified = isInitialHydration
        ? matchingSaved
          ? matchingSaved.identityVerified ?? true
          : false
        : matchingSaved?.identityVerified ?? false;

      const isSuper = isSuperAdminEmail(member.email);
      const resolvedRole: Role = isSuper
        ? 'Admin'
        : member.role === 'Editor'
          ? 'Editor'
          : 'Viewer';
      const savedClampedRole: Role | undefined = matchingSaved?.userRole
        ? matchingSaved.userRole === 'Editor'
          ? 'Editor'
          : 'Viewer'
        : undefined;
      const nextSession: AuthSession = {
        isAuthenticated: true,
        userId: member.id,
        rememberSession: true,
        signedInAt: matchingSaved?.signedInAt ?? new Date().toISOString(),
        authProvider: 'supabase',
        employeeId: isSuper
          ? SUPER_ADMIN_EMPLOYEE_ID
          : matchingSaved?.employeeId || member.employeeId,
        userName: matchingSaved?.userName || member.name,
        userEmail: member.email,
        userRole: isSuper ? 'Admin' : savedClampedRole || resolvedRole,
        approvalStatus: isSuper
          ? 'approved'
          : matchingSaved?.approvalStatus ?? member.approvalStatus,
        isSuperAdmin: isSuper,
        userDepartment: matchingSaved?.userDepartment || member.department,
        userTitle: isSuper
          ? 'Primary Super Administrator'
          : matchingSaved?.userTitle === 'Primary Super Administrator'
            ? member.title
            : matchingSaved?.userTitle || member.title,
        avatarUrl: (() => {
          const pendingAv = dataService.profile.getPendingAvatarSync();
          const cleanMemberEmail = member.email.trim().toLowerCase();
          if (
            pendingAv &&
            pendingAv.email === cleanMemberEmail &&
            pendingAv.action === 'remove'
          ) {
            return undefined;
          }
          return matchingSaved?.avatarUrl || member.avatarUrl;
        })(),
        identityVerified: preservedIdentityVerified,
        lastLoginAt:
          (sbUser as { last_sign_in_at?: string }).last_sign_in_at ??
          matchingSaved?.lastLoginAt ??
          new Date().toISOString(),
      };
      const effectiveRole: Role = isSuper ? 'Admin' : savedClampedRole || resolvedRole;
      const isMaintenanceAdminAccount =
        isSuper || effectiveRole === 'Admin' || isMaintenanceAdminEmail(member.email);
      const authMaint = await dataService.branding.resolveAuthoritativeMaintenanceState();
      setMaintenanceMeta({
        updated_at: authMaint.updated_at,
        updated_by: authMaint.updated_by,
      });
      if (!authMaint.maintenance_mode) {
        setMaintenanceBlockedMessage(null);
      }
      setBranding((prev) => {
        if (Boolean(prev.maintenanceMode) === authMaint.maintenance_mode) return prev;
        return dataService.branding.saveSync({
          ...prev,
          maintenanceMode: authMaint.maintenance_mode,
        });
      });
      if (authMaint.maintenance_mode && !isMaintenanceAdminAccount) {
        serverAuthTokenRef.current = null;
        dataService.auth.clearSessionSync();
        clearLogoTransition();
        setWelcomeStepPending(false);
        setAuthSession(null);
        setMaintenanceBlockedMessage(MAINTENANCE_MODE_ERROR_MESSAGE);
        await client.auth.signOut().catch(() => {});
        return;
      }
      const { data: sessData } = await client.auth.getSession().catch(() => ({ data: { session: null } }));
      if (sessData?.session?.access_token) {
        serverAuthTokenRef.current = sessData.session.access_token;
      }
      dataService.auth.saveSessionSync(nextSession);
      setAuthSession(nextSession);
    };

    void client.auth.getSession().then(({ data }) => {
      // Strictly tab-isolated: never auto-restore a session in a new tab from Supabase persistent storage
      const existingTabSession = dataService.auth.loadSessionSync();
      if (data.session?.user && existingTabSession?.isAuthenticated) {
        if (data.session.access_token) {
          serverAuthTokenRef.current = data.session.access_token;
        }
        void applySupabaseUser(data.session.user, true);
      }
    });

    const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        serverAuthTokenRef.current = null;
        setPasswordRecoveryState({
          active: true,
          email: session?.user?.email ?? '',
        });
        setAuthSession(null);
        return;
      }
      if (event === 'SIGNED_IN' && session?.user) {
        if (isSigningInRef.current) return;
        const existingTabSession = dataService.auth.loadSessionSync();
        if (!existingTabSession?.isAuthenticated) return;
        if (session.access_token) {
          serverAuthTokenRef.current = session.access_token;
        }
        void applySupabaseUser(session.user, false);
      } else if (event === 'SIGNED_OUT') {
        serverAuthTokenRef.current = null;
        clearLogoTransition();
        setWelcomeStepPending(false);
        dataService.comms.purgeLocalCache();
        setPendingSyncCount(0);
        pendingSyncCountRef.current = 0;
        try {
          localStorage.removeItem('nexops_pending_sync_count_v1');
        } catch {
          // Ignore storage restrictions
        }
        deletedMailIdsRef.current.clear();
        deletedCalendarIdsRef.current.clear();
        appliedDeepLinkRef.current = null;
        isSyncingRef.current = false;
        syncFailureStreakRef.current = 0;
        syncCooldownUntilRef.current = 0;
        lastVisibilitySyncTsRef.current = 0;
        setShortcutsOverlayOpen(false);
        setLastSyncError(null);
        setAvatarSyncError(null);
        setState((prev) => ({
          ...prev,
          corporateMails: [],
          chatMessages: [],
          workspaceEmails: [],
          notifications: [],
          vaultDocuments: [],
          pendingEditorChanges: [],
          recycleBin: [],
          globalAuditLogs: [],
        }));
        setAuthSession((prev) => {
          if (prev?.authProvider === 'supabase') {
            dataService.auth.clearSessionSync();
            return null;
          }
          return prev;
        });
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Verify First-Time Admin Setup Guard against both local directory & Supabase audit ledger
  useEffect(() => {
    let active = true;
    void dataService.auth.checkAdminInitialized(state.teamMembers).then((initialized) => {
      if (active) {
        setIsAdminInitialized(initialized);
      }
    });
    return () => {
      active = false;
    };
  }, [state.teamMembers]);

  const syncFromSupabase = useCallback(
    async (
      showFeedbackToast = false,
      showSkeleton = false,
      options?: { skipFlush?: boolean },
    ) => {
      if (!dataService.isSupabaseConfigured()) {
        setDbConnected(false);
        setLastSyncError(null);
        if (pendingSyncCountRef.current > 0) {
          pendingSyncCountRef.current = 0;
          setPendingSyncCount(0);
          try {
            localStorage.removeItem('nexops_pending_sync_count_v1');
          } catch {
            // Ignore storage restrictions
          }
        }
        setIsHydrating(false);
        setTableDiagnostics(dataService.getOfflineDiagnostics());
        if (showFeedbackToast) {
          pushToast(
            'Offline Storage Active',
            'Cloud sync is not configured; running in local browser storage mode.',
            'info',
          );
        }
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        setDbConnected(false);
        setLastSyncError(null);
        setIsHydrating(false);
        if (showFeedbackToast) {
          pushToast(
            'Offline Mode',
            'Changes remain saved locally and will sync automatically when reconnected.',
            'info',
          );
        }
        return;
      }

      if (isSyncingRef.current) {
        if (showSkeleton) {
          setIsHydrating(false);
        }
        return;
      }

      const nowMs = Date.now();
      if (!showFeedbackToast && nowMs < syncCooldownUntilRef.current) {
        if (showSkeleton) {
          setIsHydrating(false);
        }
        return;
      }

      if (!showFeedbackToast && !showSkeleton && nowMs - lastSyncCompletedAtRef.current < 2500) {
        return;
      }

      isSyncingRef.current = true;
      if (showSkeleton) {
        setIsHydrating(true);
      }
      setIsSyncing(true);

      let flushFailed = false;
      let flushErrorMsg: string | null = null;

      try {
        const currentSess = dataService.auth.loadSessionSync();
        const activeEmail = sanitizePostgrestEmailFilter(currentSess?.userEmail);
        const canFlushFullBackup = Boolean(
          currentSess?.isAuthenticated && isSuperAdminEmail(currentSess.userEmail),
        );
        if (
          !options?.skipFlush &&
          pendingSyncCountRef.current > 0 &&
          canFlushFullBackup &&
          !isFlushingPendingRef.current &&
          (typeof navigator === 'undefined' || navigator.onLine)
        ) {
          isFlushingPendingRef.current = true;
          lastCloudWriteAtRef.current = Date.now();
          try {
            await dataService.restoreWorkspaceBackup(
              syncSnapshotRef.current.state,
              syncSnapshotRef.current.branding,
            );
            lastCloudWriteAtRef.current = Date.now();
            pendingSyncCountRef.current = 0;
            setPendingSyncCount(0);
            try {
              localStorage.removeItem('nexops_pending_sync_count_v1');
            } catch {
              // Ignore storage restrictions
            }
            setLastSyncError(null);
            syncFailureStreakRef.current = 0;
            syncCooldownUntilRef.current = 0;
          } catch (flushErr) {
            flushFailed = true;
            flushErrorMsg = extractSupabaseErrorMessage(flushErr);
            const streak = syncFailureStreakRef.current + 1;
            syncFailureStreakRef.current = streak;
            syncCooldownUntilRef.current =
              Date.now() + Math.min(300_000, 15_000 * 2 ** Math.min(streak - 1, 4));
            if (showFeedbackToast) {
              setLastSyncError(flushErrorMsg);
            }
          } finally {
            isFlushingPendingRef.current = false;
          }
        }

        const remote = await dataService.fetchFullWorkspaceState(activeEmail);
        if (remote.cloudHealthy && !flushFailed && pendingSyncCountRef.current > 0) {
          pendingSyncCountRef.current = 0;
          setPendingSyncCount(0);
          try {
            localStorage.removeItem('nexops_pending_sync_count_v1');
          } catch {
            // Ignore storage restrictions
          }
        }

        if (!flushFailed || !canFlushFullBackup) {
          setState((prev) => ({
            ...remote.state,
            globalAuditLogs: remote.state.globalAuditLogs.filter(
              (a) => !isPrivateCommsAuditEvent(a),
            ),
            workspaceEmails: activeEmail
              ? remote.state.workspaceEmails.filter((e) =>
                  isStrictWorkspaceEmailParticipant(e, activeEmail),
                )
              : [],
            corporateMails: activeEmail
              ? mergeCorporateMails(
                  remote.state.corporateMails,
                  prev.corporateMails,
                  deletedMailIdsRef.current,
                ).filter((m) => isStrictMailParticipant(m, activeEmail))
              : [],
            chatMessages: activeEmail
              ? mergeChatMessages(remote.state.chatMessages, prev.chatMessages).filter((m) =>
                  isStrictChatParticipant(m, activeEmail),
                )
              : [],
            meetings: mergeMeetings(remote.state.meetings, prev.meetings),
            calendarEvents: mergeCalendarEvents(
              remote.state.calendarEvents,
              prev.calendarEvents,
              deletedCalendarIdsRef.current,
            ),
          }));
        }
        const authMaint = await dataService.branding.resolveAuthoritativeMaintenanceState();
        setMaintenanceMeta({
          updated_at: authMaint.updated_at,
          updated_by: authMaint.updated_by,
        });
        const syncedBranding = dataService.branding.saveSync({
          ...remote.branding,
          maintenanceMode: authMaint.maintenance_mode,
        });
        setBranding(syncedBranding);
        if (!authMaint.maintenance_mode) {
          setMaintenanceBlockedMessage(null);
        }
        setTableDiagnostics(remote.diagnostics);
        setDbConnected(remote.cloudHealthy);
        if (remote.cloudHealthy) {
          if (!flushFailed) {
            syncFailureStreakRef.current = 0;
            syncCooldownUntilRef.current = 0;
            setLastSyncError(null);
          } else if (flushErrorMsg && showFeedbackToast) {
            setLastSyncError(flushErrorMsg);
          }
        } else {
          const streak = syncFailureStreakRef.current + 1;
          syncFailureStreakRef.current = streak;
          syncCooldownUntilRef.current =
            Date.now() + Math.min(300_000, 15_000 * 2 ** Math.min(streak - 1, 4));
          setLastSyncError('Cloud unreachable; local workspace changes preserved.');
        }

        // Keep active authSession strictly synchronized with authoritative `user_access` cloud state
        const profilesHealthy =
          remote.diagnostics.find((d) => d.tableKey === 'profiles')?.status === 'connected';
        const activeSess = dataService.auth.loadSessionSync();
        if (profilesHealthy && activeSess?.isAuthenticated) {
          const cleanSessEmail = activeSess.userEmail?.trim().toLowerCase();
          const matchedCloudUser = remote.state.teamMembers.find(
            (m) =>
              m.id === activeSess.userId ||
              (cleanSessEmail && m.email.trim().toLowerCase() === cleanSessEmail),
          );
          if (matchedCloudUser) {
            const hasPendingAvatar = Boolean(dataService.profile.getPendingAvatarSync());
            const effectiveApproval = isSuperAdminEmail(matchedCloudUser.email)
              ? ('approved' as const)
              : !matchedCloudUser.active
                ? ('deactivated' as const)
                : matchedCloudUser.approvalStatus ?? 'approved';
            const wasApproved = (activeSess.approvalStatus ?? 'pending') === 'approved';
            if (
              effectiveApproval !== activeSess.approvalStatus ||
              matchedCloudUser.role !== activeSess.userRole ||
              matchedCloudUser.department !== activeSess.userDepartment ||
              matchedCloudUser.employeeId !== activeSess.employeeId ||
              matchedCloudUser.id !== activeSess.userId ||
              (!hasPendingAvatar &&
                (matchedCloudUser.avatarUrl ?? undefined) !==
                  (activeSess.avatarUrl ?? undefined)) ||
              Boolean(matchedCloudUser.isSuperAdmin) !== Boolean(activeSess.isSuperAdmin)
            ) {
              const syncedSession: AuthSession = {
                ...activeSess,
                userId: matchedCloudUser.id,
                employeeId: matchedCloudUser.employeeId,
                userName: matchedCloudUser.name,
                userDepartment: matchedCloudUser.department,
                userRole: matchedCloudUser.role,
                approvalStatus: effectiveApproval,
                isSuperAdmin: isSuperAdminEmail(matchedCloudUser.email),
                userTitle: matchedCloudUser.title,
                avatarUrl: hasPendingAvatar
                  ? activeSess.avatarUrl
                  : matchedCloudUser.avatarUrl,
              };
              dataService.auth.saveSessionSync(syncedSession);
              setAuthSession(syncedSession);
              if (wasApproved && effectiveApproval !== 'approved') {
                dataService.comms.purgeLocalCache();
                setState((prev) => ({
                  ...prev,
                  corporateMails: [],
                  chatMessages: [],
                  workspaceEmails: [],
                  vaultDocuments: [],
                  pendingEditorChanges: [],
                  recycleBin: [],
                  globalAuditLogs: [],
                }));
                pushToast(
                  'Access Suspended',
                  'Your workspace access was updated by an Administrator.',
                  'warning',
                );
              }
            }
          } else if (cleanSessEmail && !isSuperAdminEmail(cleanSessEmail)) {
            // User was permanently deleted from `user_access` on another device
            dataService.comms.purgeLocalCache();
            void dataService.auth.signOut().finally(() => {
              setAuthSession(null);
              pushToast(
                'Access Record Removed',
                'Your user record was removed by an Administrator. Sign in again to submit a fresh approval request.',
                'warning',
              );
            });
          }
        }

        if (showFeedbackToast) {
          const healthyCount = remote.diagnostics.filter((d) => d.status === 'connected').length;
          pushToast(
            remote.cloudHealthy ? 'Cloud Synced with Supabase' : 'Cloud Sync Partial',
            `Synced ${healthyCount}/${remote.diagnostics.length} tables (${remote.state.requests.length} requests, ${remote.state.projects.length} projects, ${remote.state.assets.length} assets).`,
            remote.cloudHealthy ? 'success' : 'warning',
          );
        }
      } catch (err) {
        const message = extractSupabaseErrorMessage(err);
        const streak = syncFailureStreakRef.current + 1;
        syncFailureStreakRef.current = streak;
        syncCooldownUntilRef.current =
          Date.now() + Math.min(300_000, 15_000 * 2 ** Math.min(streak - 1, 4));
        console.warn('[NexOps Cloud Sync Fallback] Full workspace sync deferred:', message);
        setDbConnected(false);
        setLastSyncError(message);
        setTableDiagnostics(dataService.getOfflineDiagnostics());
        if (showFeedbackToast) {
          pushToast('Cloud Sync Deferred', message, 'warning');
        }
      } finally {
        lastSyncCompletedAtRef.current = Date.now();
        isSyncingRef.current = false;
        setIsSyncing(false);
        setIsHydrating(false);
      }
    },
    [pushToast],
  );

  const handleRunHealthCheck = useCallback(async () => {
    setIsCheckingHealth(true);
    try {
      const results = await dataService.diagnostics.checkAllTables(state, currentUser.email);
      setTableDiagnostics(results);
      const connectedCount = results.filter((r) => r.status === 'connected').length;
      const anyConnected = connectedCount > 0;
      setDbConnected(anyConnected);
      pushToast(
        anyConnected ? 'Database Health Check Complete' : 'Offline Diagnostics Complete',
        anyConnected
          ? `${connectedCount}/${results.length} Supabase tables healthy.`
          : 'Supabase env vars not configured; running in local fallback mode.',
        anyConnected && connectedCount === results.length ? 'success' : 'info',
      );
    } catch (err) {
      pushToast(
        'Health Check Error',
        extractSupabaseErrorMessage(err),
        'warning',
      );
    } finally {
      setIsCheckingHealth(false);
    }
  }, [pushToast, state]);

  const handleClearSyncWarning = useCallback(() => {
    setLastSyncError(null);
    syncFailureStreakRef.current = 0;
    syncCooldownUntilRef.current = 0;
    if (pendingSyncCountRef.current > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
      pendingSyncCountRef.current = 0;
      setPendingSyncCount(0);
      try {
        localStorage.removeItem('nexops_pending_sync_count_v1');
      } catch {
        // Ignore storage restrictions
      }
    }
  }, []);

  const handleForceCloudSync = useCallback(async () => {
    if (isSyncingRef.current) return;
    if (!dataService.isSupabaseConfigured()) {
      setDbConnected(false);
      setLastSyncError(null);
      pendingSyncCountRef.current = 0;
      setPendingSyncCount(0);
      try {
        localStorage.removeItem('nexops_pending_sync_count_v1');
      } catch {
        // Ignore storage restrictions
      }
      pushToast(
        'Offline Storage Active',
        'Cloud sync is not configured; running in local browser storage mode.',
        'info',
      );
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setDbConnected(false);
      setLastSyncError(null);
      pushToast('Offline Mode', 'Changes remain queued locally until internet returns.', 'info');
      return;
    }
    isSyncingRef.current = true;
    setIsSyncing(true);
    let handedOffToSync = false;
    try {
      const pendingAvatar = dataService.profile.getPendingAvatarSync();
      if (pendingAvatar) {
        lastCloudWriteAtRef.current = Date.now();
        const avatarRes = await dataService.profile.retryPendingAvatarSync(
          {
            id: pendingAvatar.userId,
            employeeId: '',
            name: pendingAvatar.userName,
            email: pendingAvatar.email,
            role: state.activeRole,
            approvalStatus: 'approved',
            isSuperAdmin: isSuperAdminEmail(pendingAvatar.email),
            department: branding.departments[0] || 'Operations',
            title: '',
            signOffTitle: '',
            active: true,
            lastActive: '',
            avatarUrl: pendingAvatar.avatarUrl ?? undefined,
          },
          state.teamMembers,
        );
        if (avatarRes.cloudSynced) {
          setAvatarSyncError(null);
        } else if (avatarRes.syncError) {
          setAvatarSyncError(avatarRes.syncError);
        }
      }
      const sess = dataService.auth.loadSessionSync();
      if (pendingSyncCountRef.current > 0 && isSuperAdminEmail(sess?.userEmail)) {
        lastCloudWriteAtRef.current = Date.now();
        await dataService.restoreWorkspaceBackup(state, branding);
        lastCloudWriteAtRef.current = Date.now();
        pendingSyncCountRef.current = 0;
        setPendingSyncCount(0);
        try {
          localStorage.removeItem('nexops_pending_sync_count_v1');
        } catch {
          // Ignore storage restrictions
        }
      }
      isSyncingRef.current = false;
      handedOffToSync = true;
      await syncFromSupabase(true, false, { skipFlush: true });
      if (!dataService.profile.getPendingAvatarSync()) {
        setAvatarSyncError(null);
      }
    } catch (err) {
      handleCloudWriteError(err);
    } finally {
      if (!handedOffToSync) {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    }
  }, [branding, handleCloudWriteError, pushToast, state, syncFromSupabase]);

  const latestSyncRef = useRef({ pendingSyncCount, state, branding, syncFromSupabase, pushToast });
  useEffect(() => {
    latestSyncRef.current = { pendingSyncCount, state, branding, syncFromSupabase, pushToast };
  }, [pendingSyncCount, state, branding, syncFromSupabase, pushToast]);

  useEffect(() => {
    const onOffline = () => {
      setIsOnline(false);
      setDbConnected(false);
    };
    const onOnline = () => {
      setIsOnline(true);
      const { pendingSyncCount: queued, state: curState, branding: curBranding, syncFromSupabase: doSync, pushToast: notify } =
        latestSyncRef.current;
      void (async () => {
        try {
          const pendingAvatar = dataService.profile.getPendingAvatarSync();
          if (pendingAvatar && dataService.isSupabaseConfigured()) {
            const avatarRes = await dataService.profile.retryPendingAvatarSync(
              {
                id: pendingAvatar.userId,
                employeeId: '',
                name: pendingAvatar.userName,
                email: pendingAvatar.email,
                role: curState.activeRole,
                approvalStatus: 'approved',
                isSuperAdmin: isSuperAdminEmail(pendingAvatar.email),
                department: curBranding.departments[0] || 'Operations',
                title: '',
                signOffTitle: '',
                active: true,
                lastActive: '',
                avatarUrl: pendingAvatar.avatarUrl ?? undefined,
              },
              curState.teamMembers,
            );
            if (avatarRes.cloudSynced) {
              setAvatarSyncError(null);
            }
          }
          const sess = dataService.auth.loadSessionSync();
          if (
            queued > 0 &&
            dataService.isSupabaseConfigured() &&
            isSuperAdminEmail(sess?.userEmail)
          ) {
            await dataService.restoreWorkspaceBackup(curState, curBranding);
          }
          await doSync(false, false, { skipFlush: true });
          if (!dataService.profile.getPendingAvatarSync()) {
            setPendingSyncCount(0);
          }
          if (queued > 0) {
            notify('Back Online · Synced', `Auto-synced ${queued} queued local change${queued === 1 ? '' : 's'}.`, 'success');
          }
        } catch {
          // Next manual sync or diagnostics check will retry
        }
      })();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (!dataService.isSupabaseConfigured()) return;
      if (isSyncingRef.current) return;
      const now = Date.now();
      if (now < syncCooldownUntilRef.current) return;
      if (now - lastVisibilitySyncTsRef.current < 15_000) return;
      const sess = dataService.auth.loadSessionSync();
      if (!sess?.isAuthenticated) return;
      const approved =
        isSuperAdminEmail(sess.userEmail) || (sess.approvalStatus ?? 'pending') === 'approved';
      if (!approved) return;
      lastVisibilitySyncTsRef.current = now;
      void latestSyncRef.current.syncFromSupabase(false, false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const autoFlushTimer = window.setInterval(() => {
      if (pendingSyncCountRef.current <= 0 || isFlushingPendingRef.current || isSyncingRef.current) {
        return;
      }
      if (Date.now() < syncCooldownUntilRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (!dataService.isSupabaseConfigured()) return;
      const sess = dataService.auth.loadSessionSync();
      if (!sess?.isAuthenticated) return;
      const approved =
        isSuperAdminEmail(sess.userEmail) || (sess.approvalStatus ?? 'pending') === 'approved';
      if (!approved) return;
      void latestSyncRef.current.syncFromSupabase(false, false);
    }, 30_000);

    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(autoFlushTimer);
    };
  }, []);

  const currentUser: TeamMember = useMemo(() => {
    if (authSession) {
      const bySessionId = state.teamMembers.find(
        (m) =>
          m.id === authSession.userId ||
          (authSession.userEmail &&
            m.email.toLowerCase() === authSession.userEmail.toLowerCase()),
      );
      if (bySessionId) {
        if (isSuperAdminEmail(bySessionId.email)) {
          return {
            ...bySessionId,
            employeeId: SUPER_ADMIN_EMPLOYEE_ID,
            role: 'Admin',
            approvalStatus: 'approved',
            isSuperAdmin: true,
            active: true,
          };
        }
        return {
          ...bySessionId,
          role: bySessionId.role === 'Editor' ? 'Editor' : 'Viewer',
          isSuperAdmin: false,
        };
      }
      const isSuper = isSuperAdminEmail(authSession.userEmail || '');
      const fallbackRole: Role = isSuper
        ? 'Admin'
        : authSession.userRole === 'Editor'
          ? 'Editor'
          : 'Viewer';
      return {
        id: authSession.userId,
        employeeId: isSuper
          ? SUPER_ADMIN_EMPLOYEE_ID
          : authSession.employeeId ||
            `EMP-${authSession.userId.slice(0, 4).toUpperCase()}`,
        name: authSession.userName || authSession.userEmail || 'Authenticated User',
        email: authSession.userEmail || '',
        role: fallbackRole,
        approvalStatus: isSuper
          ? 'approved'
          : authSession.approvalStatus ?? 'pending',
        isSuperAdmin: isSuper,
        department: authSession.userDepartment || branding.departments[0] || 'Operations',
        title:
          isSuper
            ? 'Primary Super Administrator'
            : authSession.userTitle === 'Primary Super Administrator'
              ? fallbackRole === 'Editor'
                ? 'Operations Editor'
                : 'Workspace Viewer'
              : authSession.userTitle || fallbackRole,
        signOffTitle:
          isSuper
            ? 'Primary Super Administrator'
            : authSession.userTitle === 'Primary Super Administrator'
              ? fallbackRole === 'Editor'
                ? 'Operations Editor'
                : 'Workspace Viewer'
              : authSession.userTitle || fallbackRole,
        avatarUrl: authSession.avatarUrl,
        active: true,
        lastActive: authSession.signedInAt,
      };
    }

    return {
      id: 'unauthenticated',
      employeeId: 'EMP-000',
      name: 'Unauthenticated',
      email: '',
      role: 'Viewer',
      approvalStatus: 'pending',
      isSuperAdmin: false,
      department: branding.departments[0] || 'Operations',
      title: 'Viewer',
      signOffTitle: 'Viewer',
      active: false,
      lastActive: new Date().toISOString(),
    };
  }, [authSession, state.teamMembers, branding.departments]);

  const isSuperAdminOperator = Boolean(
    authSession?.isAuthenticated &&
      currentUser.role === 'Admin' &&
      isSuperAdminEmail(currentUser.email) &&
      isSuperAdminEmployeeId(currentUser.employeeId),
  );

  const isApprovedUser = Boolean(
    authSession?.isAuthenticated &&
      (isSuperAdminEmail(currentUser.email) ||
        ((currentUser.approvalStatus ?? 'pending') === 'approved' && currentUser.active)),
  );

  useEffect(() => {
    currentUserNameRef.current = currentUser.name;
    selfEmailRef.current = currentUser.email.trim().toLowerCase();
    denyContextRef.current = {
      isAuthenticated: Boolean(authSession?.isAuthenticated),
      name: currentUser.name,
      email: currentUser.email,
      role: currentUser.role,
      signOffTitle: currentUser.signOffTitle,
      title: currentUser.title,
    };
  }, [
    authSession?.isAuthenticated,
    currentUser.name,
    currentUser.email,
    currentUser.role,
    currentUser.signOffTitle,
    currentUser.title,
  ]);

  const showWelcomeScreen = Boolean(
    !showLoginScreenGate &&
      authSession?.identityVerified !== false &&
      isApprovedUser &&
      welcomeStepPending,
  );

  const applyPostLoginWorkspaceTheme =
    !showLoginScreenGate &&
    authSession?.identityVerified !== false &&
    isApprovedUser &&
    !showWelcomeScreen;

  const applyPostLoginDarkTheme = applyPostLoginWorkspaceTheme && isDarkMode;

  const loadingOverlay = (
    <NexOpsLoadingOverlay
      visible={logoTransition.visible}
      fading={logoTransition.fading}
      transitionKey={logoTransition.key}
      label={logoTransition.label}
      companyName={branding.companyName}
      tagline={branding.tagline}
      isDark={applyPostLoginDarkTheme}
    />
  );

  useEffect(() => {
    try {
      clearLegacyGlobalThemeKeys();
      if (!applyPostLoginWorkspaceTheme) {
        resetDomThemeToLight();
        return;
      }
      document.documentElement.classList.toggle('dark', applyPostLoginDarkTheme);
      document.documentElement.dataset.workspaceActive = 'true';
      applyUserPreferencesToDom(userPreferences);
    } catch {
      // Ignore storage restrictions
    }
  }, [applyPostLoginDarkTheme, applyPostLoginWorkspaceTheme, userPreferences]);

  const pendingUsersCount = useMemo(
    () =>
      state.teamMembers.filter(
        (m) =>
          !isSuperAdminEmail(m.email) &&
          (m.approvalStatus ?? (m.active ? 'approved' : 'pending')) === 'pending',
      ).length,
    [state.teamMembers],
  );

  const pendingEditorChangesCount = useMemo(
    () => state.pendingEditorChanges.filter((c) => c.status === 'pending').length,
    [state.pendingEditorChanges],
  );

  useEffect(() => {
    if (
      authSession?.isAuthenticated &&
      authSession.identityVerified !== false &&
      isApprovedUser
    ) {
      void syncFromSupabase(false, dataService.isSupabaseConfigured());
    } else if (authSession?.isAuthenticated && !isApprovedUser) {
      setIsHydrating(false);
      void dataService.auth
        .refreshUserProfile(authSession.userId, authSession.userEmail, currentUser)
        .then((refreshed) => {
          if (!refreshed) return;
          setState((prev) => ({
            ...prev,
            teamMembers: upsertTeamMemberStable(prev.teamMembers, refreshed),
          }));
          if (
            refreshed.approvalStatus !== authSession.approvalStatus ||
            refreshed.role !== authSession.userRole ||
            refreshed.department !== authSession.userDepartment ||
            refreshed.employeeId !== authSession.employeeId
          ) {
            const nextSession: AuthSession = {
              ...authSession,
              userId: refreshed.id,
              employeeId: refreshed.employeeId,
              userName: refreshed.name,
              userDepartment: refreshed.department,
              userRole: refreshed.role,
              approvalStatus: refreshed.approvalStatus,
              isSuperAdmin: refreshed.isSuperAdmin,
            };
            dataService.auth.saveSessionSync(nextSession);
            setAuthSession(nextSession);
          }
        });
    } else {
      setIsHydrating(false);
    }
  }, [authSession?.isAuthenticated, authSession?.identityVerified, isApprovedUser, syncFromSupabase]);

  // Enforce strict role integrity from the authenticated user's profile
  useEffect(() => {
    if (authSession?.isAuthenticated && state.activeRole !== currentUser.role) {
      setState((prev) => ({ ...prev, activeRole: currentUser.role }));
    }
  }, [authSession?.isAuthenticated, currentUser.role, state.activeRole]);

  // Non-Super-Admins must NEVER remain on Admin-only sections (Settings, Audit Trail, or Bottleneck Radar)
  useEffect(() => {
    if (
      (activeSection === 'settings' ||
        activeSection === 'audit' ||
        activeSection === 'bottleneck_radar') &&
      !isSuperAdminOperator
    ) {
      setActiveSection('dashboard');
    }
  }, [activeSection, isSuperAdminOperator]);

  // Resolve QR audit verification deep-links (?section=requests&requestId=... or ?report=official) after authentication
  const appliedDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !authSession?.isAuthenticated ||
      authSession.identityVerified === false ||
      !isApprovedUser
    ) {
      return;
    }

    const search = window.location.search;
    if (!search || appliedDeepLinkRef.current === search) return;

    const params = new URLSearchParams(search);
    const reqIdParam = params.get('requestId')?.trim() || '';
    const sectionParam = params.get('section')?.trim() || '';
    const toolParam = params.get('tool')?.trim() || '';
    const deptParam = params.get('department')?.trim() || '';
    const reportParam = params.get('report')?.trim() || '';

    if (!reqIdParam && !sectionParam && !reportParam && !deptParam) {
      return;
    }

    if (reqIdParam) {
      const matchedReq = state.requests.find((r) => r.id === reqIdParam);
      if (matchedReq) {
        setActiveSection('requests');
        setSelectedRequestId(matchedReq.id);
        if (reportParam === 'official') {
          setReportModalState({ open: true, requestId: matchedReq.id });
        }
        appliedDeepLinkRef.current = search;
      } else if (!isHydrating) {
        appliedDeepLinkRef.current = search;
      }
      return;
    }

    if (sectionParam) {
      if (SHAREABLE_NAV_SECTIONS.includes(sectionParam as NavSection)) {
        setActiveSection(sectionParam as NavSection);
        if (
          sectionParam === 'workspace' &&
          (toolParam === 'gmail' ||
            toolParam === 'docs' ||
            toolParam === 'sheets' ||
            toolParam === 'forms')
        ) {
          setActiveWorkspaceTool(toolParam);
        }
      } else if (
        (sectionParam === 'settings' ||
          sectionParam === 'audit' ||
          sectionParam === 'bottleneck_radar') &&
        isSuperAdminOperator
      ) {
        setActiveSection(sectionParam as NavSection);
      } else {
        setActiveSection('dashboard');
      }
    }
    if (deptParam && (deptParam === 'All' || branding.departments.includes(deptParam))) {
      setDepartmentFilter(deptParam as Department | 'All');
    }
    if (reportParam === 'official') {
      if (isSuperAdminOperator || currentUser.role === 'Editor') {
        setReportModalState({ open: true, requestId: null });
      } else {
        denyPermission('Open org-wide executive report', 'Editor or Super Admin');
      }
    }
    appliedDeepLinkRef.current = search;
  }, [
    authSession?.isAuthenticated,
    authSession?.identityVerified,
    isApprovedUser,
    isHydrating,
    isSuperAdminOperator,
    state.requests,
    branding.departments,
  ]);

  const navigateWithLogoTransition = useCallback(
    (section: NavSection) => {
      clearLogoTransition();
      setActiveSection(section);
    },
    [clearLogoTransition],
  );

  const clearPendingShortcutPrefix = useCallback(() => {
    if (pendingShortcutTimerRef.current !== null) {
      window.clearTimeout(pendingShortcutTimerRef.current);
      pendingShortcutTimerRef.current = null;
    }
    pendingShortcutPrefixRef.current = null;
    setPendingShortcutPrefix(null);
  }, []);

  const handleSelectSection = useCallback(
    (section: NavSection) => {
      if (
        (section === 'settings' ||
          section === 'audit' ||
          section === 'bottleneck_radar') &&
        !isSuperAdminOperator
      ) {
        denyPermission(
          section === 'settings'
            ? 'Admin Control Center'
            : section === 'bottleneck_radar'
              ? 'Bottleneck Radar'
              : 'Activity Audit Trail',
          'Super Admin',
        );
        return;
      }
      navigateWithLogoTransition(section);
    },
    [denyPermission, isSuperAdminOperator, navigateWithLogoTransition],
  );

  useEffect(() => {
    if (
      activeSection === 'settings' &&
      isSuperAdminOperator &&
      authSession?.isAuthenticated &&
      isApprovedUser &&
      dataService.isSupabaseConfigured()
    ) {
      void dataService.team
        .fetchProfilesFromCloud()
        .then((freshMembers) => {
          setState((prev) => ({
            ...prev,
            teamMembers: freshMembers,
          }));
        })
        .catch(() => {});
    }
  }, [activeSection, currentUser.role, authSession?.isAuthenticated, isApprovedUser]);

  // Instant Real-Time Presence (Supabase Realtime Presence WebSocket + 15s Heartbeat + Tab-Close Beacon)
  useEffect(() => {
    if (
      !authSession?.isAuthenticated ||
      authSession.identityVerified === false ||
      !isApprovedUser ||
      currentUser.id === 'unauthenticated'
    ) {
      setOnlinePresenceKeys(new Set());
      return;
    }

    const cleanSelfEmail = currentUser.email.trim().toLowerCase();
    const userSnapshot = {
      id: currentUser.id,
      email: currentUser.email,
      name: currentUser.name,
    };

    const applyLocalTimestamp = (nowIso: string) => {
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers.map((m) =>
          m.id === userSnapshot.id ||
          (cleanSelfEmail && m.email.trim().toLowerCase() === cleanSelfEmail)
            ? { ...m, lastActive: nowIso, lastActiveAt: nowIso }
            : m,
        ),
      }));
    };

    const sendHeartbeat = () => {
      const nowIso = new Date().toISOString();
      applyLocalTimestamp(nowIso);
      void dataService.team
        .sendPresenceHeartbeat(userSnapshot)
        .then((savedIso) => {
          applyLocalTimestamp(savedIso);
        })
        .catch(() => {});
    };

    const markKeysOnline = (keys: string[]) => {
      if (keys.length === 0) return;
      for (const k of keys) {
        const existingTimer = recentlyOfflineTimersRef.current.get(k);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
          recentlyOfflineTimersRef.current.delete(k);
        }
      }
      setRecentlyOfflineKeys((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const k of keys) {
          if (next.delete(k)) changed = true;
        }
        return changed ? next : prev;
      });
    };

    const markKeysRecentlyOffline = (keys: string[]) => {
      if (keys.length === 0) return;
      setRecentlyOfflineKeys((prev) => {
        const next = new Set(prev);
        for (const k of keys) next.add(k);
        return next;
      });
      for (const k of keys) {
        const existingTimer = recentlyOfflineTimersRef.current.get(k);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
        }
        const timeoutId = window.setTimeout(() => {
          recentlyOfflineTimersRef.current.delete(k);
          setRecentlyOfflineKeys((prev) => {
            if (!prev.has(k)) return prev;
            const next = new Set(prev);
            next.delete(k);
            return next;
          });
        }, 30_000);
        recentlyOfflineTimersRef.current.set(k, timeoutId);
      }
    };

    const extractKeysFromPresences = (
      key: string,
      presences: Array<Record<string, unknown>>,
    ): string[] => {
      const out = new Set<string>();
      const cleanKey = key.trim().toLowerCase();
      if (cleanKey) out.add(cleanKey);
      for (const p of presences) {
        if (typeof p.user_id === 'string' && p.user_id.trim()) out.add(p.user_id.trim());
        if (typeof p.email === 'string' && p.email.trim()) {
          out.add(p.email.trim().toLowerCase());
        }
      }
      return Array.from(out);
    };

    const collectPresenceKeys = (
      stateMap: Record<string, Array<Record<string, unknown>>>,
    ): Set<string> => {
      const keys = new Set<string>();
      for (const [presenceKey, list] of Object.entries(stateMap)) {
        for (const k of extractKeysFromPresences(presenceKey, list)) {
          keys.add(k);
        }
      }
      return keys;
    };

    sendHeartbeat();

    const client = supabase;
    let presenceChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    const presencePayload = {
      user_id: currentUser.id,
      email: cleanSelfEmail,
      name: currentUser.name,
      department: currentUser.department,
      online_at: new Date().toISOString(),
    };

    if (client) {
      presenceChannel = client.channel('nexops-online-presence', {
        config: {
          presence: {
            key: cleanSelfEmail || currentUser.id,
          },
        },
      });
      presenceChannelRef.current = presenceChannel;

      const syncFromChannel = () => {
        if (!presenceChannel) return new Set<string>();
        const activeKeys = collectPresenceKeys(
          presenceChannel.presenceState() as Record<string, Array<Record<string, unknown>>>,
        );
        setOnlinePresenceKeys(activeKeys);
        return activeKeys;
      };

      presenceChannel
        .on('presence', { event: 'sync' }, () => {
          const activeKeys = syncFromChannel();
          markKeysOnline(Array.from(activeKeys));
        })
        .on('presence', { event: 'join' }, ({ key, newPresences }) => {
          const joined = extractKeysFromPresences(
            key,
            newPresences as Array<Record<string, unknown>>,
          );
          markKeysOnline(joined);
          syncFromChannel();
        })
        .on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
          const activeKeys = syncFromChannel();
          const leftKeys = extractKeysFromPresences(
            key,
            leftPresences as Array<Record<string, unknown>>,
          ).filter((k) => !activeKeys.has(k));

          if (leftKeys.length > 0) {
            const leftIso = new Date().toISOString();
            markKeysRecentlyOffline(leftKeys);
            setState((prev) => ({
              ...prev,
              teamMembers: prev.teamMembers.map((m) =>
                leftKeys.includes(m.id) ||
                (m.email && leftKeys.includes(m.email.trim().toLowerCase()))
                  ? { ...m, lastActive: leftIso, lastActiveAt: leftIso }
                  : m,
              ),
            }));
          }
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED' && document.visibilityState === 'visible') {
            markKeysOnline([currentUser.id, cleanSelfEmail].filter(Boolean));
            void presenceChannel?.track({
              ...presencePayload,
              online_at: new Date().toISOString(),
            });
          }
        });
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        markKeysOnline([currentUser.id, cleanSelfEmail].filter(Boolean));
        void presenceChannelRef.current?.track({
          ...presencePayload,
          online_at: new Date().toISOString(),
        });
        sendHeartbeat();
      } else {
        void presenceChannelRef.current?.untrack();
        const nowIso = dataService.team.sendPresenceBeacon(userSnapshot);
        applyLocalTimestamp(nowIso);
      }
    };

    const handlePageUnload = () => {
      void presenceChannelRef.current?.untrack();
      dataService.team.sendPresenceBeacon(userSnapshot);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageUnload);
    window.addEventListener('beforeunload', handlePageUnload);
    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    }, 15_000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageUnload);
      window.removeEventListener('beforeunload', handlePageUnload);
      window.clearInterval(heartbeatTimer);
      if (presenceChannel && client) {
        void presenceChannel.untrack();
        void client.removeChannel(presenceChannel);
      }
      if (presenceChannelRef.current === presenceChannel) {
        presenceChannelRef.current = null;
      }
    };
  }, [
    authSession?.isAuthenticated,
    authSession?.identityVerified,
    isApprovedUser,
    currentUser.id,
    currentUser.email,
    currentUser.name,
    currentUser.department,
  ]);

  useEffect(() => {
    if (!authSession?.isAuthenticated || !supabase) return;

    const client = supabase;

    if (!isApprovedUser) {
      const checkPendingProfile = () => {
        void dataService.auth
          .refreshUserProfile(authSession.userId, authSession.userEmail, currentUser)
          .then((refreshed) => {
            if (!refreshed) return;
            setState((prev) => ({
              ...prev,
              teamMembers: upsertTeamMemberStable(prev.teamMembers, refreshed),
            }));
            if (
              refreshed.approvalStatus !== authSession.approvalStatus ||
              refreshed.role !== authSession.userRole ||
              refreshed.id !== authSession.userId ||
              refreshed.department !== authSession.userDepartment ||
              refreshed.employeeId !== authSession.employeeId
            ) {
              const nextSession: AuthSession = {
                ...authSession,
                userId: refreshed.id,
                employeeId: refreshed.employeeId,
                userName: refreshed.name,
                userDepartment: refreshed.department,
                userRole: refreshed.role,
                approvalStatus: refreshed.approvalStatus,
                isSuperAdmin: refreshed.isSuperAdmin,
              };
              dataService.auth.saveSessionSync(nextSession);
              setAuthSession(nextSession);
            }
          });
      };

      const pendingChannel = client
        .channel('nexops-pending-profile-watch')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'user_access' },
          checkPendingProfile,
        )
        .subscribe();

      const pollTimer = window.setInterval(checkPendingProfile, 10000);

      return () => {
        window.clearInterval(pollTimer);
        void client.removeChannel(pendingChannel);
      };
    }
    let hadChannelDisconnect = false;
    const scheduleRealtimeRefresh = () => {
      if (!isOnlineRef.current || !dataService.isSupabaseConfigured()) return;
      const nowMs = Date.now();
      if (
        nowMs < syncCooldownUntilRef.current ||
        nowMs - lastSyncCompletedAtRef.current < 3000 ||
        nowMs - lastCloudWriteAtRef.current < 2500
      ) {
        return;
      }
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = window.setTimeout(() => {
        realtimeTimerRef.current = null;
        const ts = Date.now();
        if (
          !isSyncingRef.current &&
          isOnlineRef.current &&
          ts >= syncCooldownUntilRef.current &&
          ts - lastSyncCompletedAtRef.current >= 2500 &&
          ts - lastCloudWriteAtRef.current >= 2000
        ) {
          void syncFromSupabase(false, false);
        }
      }, 1200);
    };

    const channel = client
      .channel('nexops-live-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'operations_data' },
        (payload) => {
          const record = (payload.new ?? payload.old) as
            | { id?: string; title?: string; status?: RequestStatus; created_by?: string }
            | undefined;
          if (
            record?.id &&
            payload.eventType === 'INSERT' &&
            record.created_by &&
            record.created_by !== currentUserNameRef.current
          ) {
            const liveNotif: AppNotification = {
              id: `notif-rt-${Date.now()}`,
              title: `Live Submission: ${record.id}`,
              message: `${record.created_by} submitted "${record.title ?? record.id}" (${record.status ?? 'Submitted'}).`,
              timestamp: new Date().toISOString(),
              read: false,
              requestId: record.id,
              severity: 'info',
            };
            setState((prev) => ({
              ...prev,
              notifications: [liveNotif, ...prev.notifications],
            }));
            pushToast(`Live Update · ${record.id}`, `${record.created_by} submitted a new request.`, 'info');
          } else if (
            record?.id &&
            payload.eventType === 'UPDATE' &&
            record.status
          ) {
            setDbConnected(true);
          }
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_audit_logs' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_projects' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_assets' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_sops' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_leaves' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_moms' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_system_state' },
        (payload) => {
          const record = (payload.new ?? payload.old) as
            | { state_key?: string; payload?: unknown }
            | undefined;
          const key = record?.state_key ?? '';
          const selfLower = selfEmailRef.current;
          if (key === SYSTEM_STATE_KEYS.USER_PRESENCE) {
            return;
          }
          if (
            key === SYSTEM_STATE_KEYS.USER_AVATARS &&
            Date.now() < selfAvatarWriteGuardUntilRef.current
          ) {
            return;
          }
          if (
            key === SYSTEM_STATE_KEYS.TEAM_CHAT_ENABLED &&
            payload.new &&
            typeof record?.payload === 'object' &&
            record.payload !== null
          ) {
            const flag = (record.payload as { enabled?: unknown }).enabled;
            if (typeof flag === 'boolean') {
              setBranding((prev) =>
                dataService.branding.saveSync({
                  ...prev,
                  teamChatEnabled: flag,
                }),
              );
            }
          } else if (
            key === SYSTEM_STATE_KEYS.MAINTENANCE_MODE &&
            payload.new &&
            typeof record?.payload === 'object' &&
            record.payload !== null
          ) {
            const rawRec = record.payload as {
              maintenance_mode?: unknown;
              enabled?: unknown;
              updated_at?: unknown;
              updated_by?: unknown;
            };
            const flag =
              typeof rawRec.maintenance_mode === 'boolean'
                ? rawRec.maintenance_mode
                : typeof rawRec.enabled === 'boolean'
                  ? !rawRec.enabled
                  : undefined;
            if (typeof flag === 'boolean') {
              setBranding((prev) =>
                dataService.branding.saveSync({
                  ...prev,
                  maintenanceMode: flag,
                }),
              );
              if (typeof rawRec.updated_at === 'string' || typeof rawRec.updated_by === 'string') {
                setMaintenanceMeta({
                  updated_at: typeof rawRec.updated_at === 'string' ? rawRec.updated_at : null,
                  updated_by: typeof rawRec.updated_by === 'string' ? rawRec.updated_by : null,
                });
              }
            }
          } else if (
            key === SYSTEM_STATE_KEYS.BRANDING &&
            payload.new &&
            typeof record?.payload === 'object' &&
            record.payload !== null
          ) {
            const chatFlag = (record.payload as { teamChatEnabled?: unknown }).teamChatEnabled;
            const maintFlag = (record.payload as { maintenanceMode?: unknown }).maintenanceMode;
            if (typeof chatFlag === 'boolean' || typeof maintFlag === 'boolean') {
              setBranding((prev) =>
                dataService.branding.saveSync({
                  ...prev,
                  ...(typeof chatFlag === 'boolean' ? { teamChatEnabled: chatFlag } : {}),
                  ...(typeof maintFlag === 'boolean' ? { maintenanceMode: maintFlag } : {}),
                }),
              );
            }
          }
          if (
            key === 'nexops_mails' ||
            key === 'nexops_chats' ||
            key === 'corporate_mails' ||
            key === 'chat_messages'
          ) {
            return;
          }
          if (
            !teamChatEnabledRef.current &&
            (key === 'nexops_channel_chats' || key.startsWith('nexops_user_chats:'))
          ) {
            return;
          }
          if (
            (key.startsWith('nexops_user_mails:') || key.startsWith('nexops_user_chats:')) &&
            (!selfLower || !key.endsWith(`:${selfLower}`))
          ) {
            return;
          }
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_access' },
        (payload) => {
          if (payload.eventType === 'UPDATE' && payload.old && payload.new) {
            const prevRow = payload.old as Record<string, unknown>;
            const nextRow = payload.new as Record<string, unknown>;
            const meaningfulChanged =
              prevRow.role !== nextRow.role ||
              prevRow.approval_status !== nextRow.approval_status ||
              prevRow.active !== nextRow.active ||
              prevRow.department !== nextRow.department ||
              prevRow.full_name !== nextRow.full_name ||
              prevRow.avatar_url !== nextRow.avatar_url ||
              prevRow.sign_off_title !== nextRow.sign_off_title ||
              prevRow.out_of_office !== nextRow.out_of_office;
            if (!meaningfulChanged) {
              return;
            }
          }
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_workspace_emails' },
        (payload) => {
          const row = (payload.new ?? payload.old) as
            | { sender_email?: string; to_recipients?: string; cc_recipients?: string }
            | undefined;
          const selfLower = selfEmailRef.current;
          if (
            row &&
            !isStrictWorkspaceEmailParticipant(
              {
                senderEmail: row.sender_email ?? '',
                toRecipients: row.to_recipients ?? '',
                ccRecipients: row.cc_recipients ?? '',
              },
              selfLower,
            )
          ) {
            return;
          }
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nexops_workspace_links' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'attendance_logs' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'leave_requests' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'audit_logs' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'task_comments' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subtasks' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'document_vault' },
        () => {
          scheduleRealtimeRefresh();
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setDbConnected(true);
          if (hadChannelDisconnect) {
            hadChannelDisconnect = false;
            if (!isSyncingRef.current && Date.now() >= syncCooldownUntilRef.current) {
              void syncFromSupabase(false, false);
            }
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          hadChannelDisconnect = true;
          setDbConnected(false);
        }
      });

    return () => {
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current);
        realtimeTimerRef.current = null;
      }
      void client.removeChannel(channel);
    };
  }, [
    authSession?.isAuthenticated,
    authSession?.userId,
    authSession?.userEmail,
    authSession?.identityVerified,
    isApprovedUser,
    pushToast,
    syncFromSupabase,
  ]);

  // Sub-second Supabase Realtime Broadcast channel for Public Team Channels, Meet & Calendar,
  // plus user-scoped Realtime channels for Private 1:1 DMs and Private Corporate Mail
  useEffect(() => {
    const client = supabase;
    const selfLower = (authSession?.userEmail ?? '').trim().toLowerCase();
    if (!client || !authSession?.isAuthenticated || !isApprovedUser || !selfLower) {
      commsChannelRef.current = null;
      return;
    }

    const commsChannel = client
      .channel('nexops-live-comms', {
        config: { broadcast: { self: false } },
      })
      .on('broadcast', { event: 'chat:message' }, ({ payload }) => {
        if (!teamChatEnabledRef.current) return;
        const rawIncoming = payload as TeamChatMessage | undefined;
        if (!rawIncoming?.id) return;
        const incoming = normalizePrivateChatMessage(rawIncoming);
        // Shared public broadcast channel strictly accepts public channels only (never DMs)
        if (incoming.roomType !== 'channel' || incoming.roomId.startsWith('dm:')) {
          return;
        }
        if (!isStrictChatParticipant(incoming, selfLower)) {
          return;
        }
        setState((prev) => ({
          ...prev,
          chatMessages: mergeChatMessages(prev.chatMessages, [incoming]),
        }));
        if (
          userPrefsRef.current.teamChatAlerts &&
          incoming.senderEmail.trim().toLowerCase() !== selfLower
        ) {
          pushToast(
            `Team Chat · ${incoming.senderName}`,
            incoming.body.slice(0, 90),
            'info',
          );
        }
      })
      .on('broadcast', { event: 'meet:invite' }, ({ payload }) => {
        const incomingMeeting = payload as MeetingMinute | undefined;
        if (!incomingMeeting?.id) return;
        setState((prev) => ({
          ...prev,
          meetings: mergeMeetings(prev.meetings, [incomingMeeting]),
        }));
        if (userPrefsRef.current.calendarReminders) {
          pushToast(
            `Google Meet Invite · ${incomingMeeting.facilitator}`,
            incomingMeeting.title,
            'info',
          );
        }
      })
      .on('broadcast', { event: 'calendar:upsert' }, ({ payload }) => {
        const incomingEvent = payload as CalendarEvent | undefined;
        if (!incomingEvent?.id) return;
        deletedCalendarIdsRef.current.delete(incomingEvent.id);
        setState((prev) => ({
          ...prev,
          calendarEvents: mergeCalendarEvents(
            prev.calendarEvents,
            [incomingEvent],
            deletedCalendarIdsRef.current,
          ),
        }));
        if (
          userPrefsRef.current.calendarReminders &&
          incomingEvent.createdByEmail.trim().toLowerCase() !== selfLower
        ) {
          pushToast(
            `Calendar Update · ${incomingEvent.type}`,
            `${incomingEvent.title} (${incomingEvent.date})`,
            'info',
          );
        }
      })
      .on('broadcast', { event: 'calendar:delete' }, ({ payload }) => {
        const deletedId = (payload as { id?: string } | undefined)?.id;
        if (!deletedId) return;
        deletedCalendarIdsRef.current.add(deletedId);
        setState((prev) => ({
          ...prev,
          calendarEvents: prev.calendarEvents.filter((ev) => ev.id !== deletedId),
        }));
      })
      .on('broadcast', { event: 'chat:availability' }, ({ payload }) => {
        const update = payload as
          | { enabled?: boolean; updatedByEmail?: string }
          | undefined;
        if (
          typeof update?.enabled !== 'boolean' ||
          !isSuperAdminEmail(update?.updatedByEmail)
        ) {
          return;
        }
        const nextEnabled = update.enabled;
        setBranding((prev) =>
          dataService.branding.saveSync({
            ...prev,
            teamChatEnabled: nextEnabled,
          }),
        );
        pushToast(
          nextEnabled ? 'Team Chat Enabled' : 'Team Chat Disabled',
          nextEnabled
            ? 'Team Chat has been enabled across the workspace by Super Admin.'
            : 'Team Chat has been disabled across the workspace by Super Admin.',
          'info',
        );
      })
      .on('broadcast', { event: 'maintenance:availability' }, (payload) => {
        const update = payload.payload as
          | { maintenance_mode?: boolean; updated_at?: string | null; updated_by?: string | null }
          | undefined;
        if (typeof update?.maintenance_mode !== 'boolean') return;
        const nextLocked = update.maintenance_mode;
        setBranding((prev) =>
          dataService.branding.saveSync({
            ...prev,
            maintenanceMode: nextLocked,
          }),
        );
        setMaintenanceMeta({
          updated_at: typeof update.updated_at === 'string' ? update.updated_at : null,
          updated_by: typeof update.updated_by === 'string' ? update.updated_by : null,
        });
      })
      .subscribe();

    const userScopedChannel = client
      .channel(`nexops-comms-user:${selfLower}`, {
        config: { broadcast: { self: false } },
      })
      .on('broadcast', { event: 'chat:dm' }, ({ payload }) => {
        if (!teamChatEnabledRef.current) return;
        const rawIncoming = payload as TeamChatMessage | undefined;
        if (!rawIncoming?.id) return;
        const incoming = normalizePrivateChatMessage(rawIncoming);
        if (!isStrictChatParticipant(incoming, selfLower)) return;
        setState((prev) => ({
          ...prev,
          chatMessages: mergeChatMessages(prev.chatMessages, [incoming]),
        }));
        if (
          userPrefsRef.current.teamChatAlerts &&
          incoming.senderEmail.trim().toLowerCase() !== selfLower
        ) {
          pushToast(
            `Direct Message · ${incoming.senderName}`,
            incoming.body.slice(0, 90),
            'info',
          );
        }
      })
      .on('broadcast', { event: 'mail:upsert' }, ({ payload }) => {
        const incoming = payload as CorporateMailMessage | undefined;
        if (!incoming?.id || incoming.status !== 'sent') return;
        if (!isStrictMailParticipant(incoming, selfLower)) return;
        setState((prev) => ({
          ...prev,
          corporateMails: mergeCorporateMails(
            prev.corporateMails,
            [incoming],
            deletedMailIdsRef.current,
          ),
        }));
        const isRecipient = isStrictMailRecipient(incoming, selfLower);
        if (
          userPrefsRef.current.mailNotifications &&
          isRecipient &&
          incoming.fromEmail.trim().toLowerCase() !== selfLower
        ) {
          pushToast(`New Mail · ${incoming.fromName}`, incoming.subject, 'info');
        }
      })
      .subscribe();

    commsChannelRef.current = commsChannel;

    return () => {
      if (commsChannelRef.current === commsChannel) {
        commsChannelRef.current = null;
      }
      void client.removeChannel(commsChannel);
      void client.removeChannel(userScopedChannel);
    };
  }, [authSession?.isAuthenticated, authSession?.userEmail, isApprovedUser, pushToast]);

  // Cross-tab browser synchronization for global Team Chat & Maintenance Mode toggles
  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key !== 'nexops_enterprise_branding_v1' || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as {
          teamChatEnabled?: unknown;
          maintenanceMode?: unknown;
        };
        if (
          typeof parsed.teamChatEnabled === 'boolean' ||
          typeof parsed.maintenanceMode === 'boolean'
        ) {
          setBranding((prev) => ({
            ...prev,
            ...(typeof parsed.teamChatEnabled === 'boolean'
              ? { teamChatEnabled: parsed.teamChatEnabled }
              : {}),
            ...(typeof parsed.maintenanceMode === 'boolean'
              ? { maintenanceMode: parsed.maintenanceMode }
              : {}),
          }));
        }
      } catch {
        // Ignore malformed localStorage payload
      }
    };

    window.addEventListener('storage', handleStorageSync);
    let bc: BroadcastChannel | null = null;
    let maintBc: BroadcastChannel | null = null;
    let tabGuardBc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const TAB_ID_KEY = 'nexops_tab_instance_id_v1';
        let tabId = sessionStorage.getItem(TAB_ID_KEY);
        if (!tabId) {
          tabId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          sessionStorage.setItem(TAB_ID_KEY, tabId);
        }
        const instanceBootNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        tabGuardBc = new BroadcastChannel('nexops_tab_session_guard');
        tabGuardBc.onmessage = (evt) => {
          const msg = evt.data as
            | { type?: 'probe' | 'collision'; tabId?: string; nonce?: string }
            | undefined;
          if (!msg || msg.tabId !== tabId || msg.nonce === instanceBootNonce) return;
          if (msg.type === 'probe') {
            tabGuardBc?.postMessage({ type: 'collision', tabId, nonce: instanceBootNonce });
          } else if (msg.type === 'collision') {
            // Duplicated tab detected (cloned sessionStorage): require explicit sign-in in the duplicate tab
            dataService.auth.clearSessionSync();
            const freshId = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
            try {
              sessionStorage.setItem(TAB_ID_KEY, freshId);
              tabId = freshId;
            } catch {
              // Ignore storage restrictions
            }
            clearLogoTransition();
            setWelcomeStepPending(false);
            setAuthSession(null);
          }
        };
        if (dataService.auth.loadSessionSync()?.isAuthenticated) {
          tabGuardBc.postMessage({ type: 'probe', tabId, nonce: instanceBootNonce });
        }
      } catch {
        tabGuardBc = null;
      }
      try {
        bc = new BroadcastChannel('nexops_team_chat_control');
        bc.onmessage = (evt) => {
          const payload = evt.data as { enabled?: unknown } | undefined;
          if (typeof payload?.enabled === 'boolean') {
            const nextEnabled = payload.enabled;
            setBranding((prev) =>
              dataService.branding.saveSync({
                ...prev,
                teamChatEnabled: nextEnabled,
              }),
            );
          }
        };
      } catch {
        bc = null;
      }
      try {
        maintBc = new BroadcastChannel('nexops_maintenance_control');
        maintBc.onmessage = (evt) => {
          const payload = evt.data as
            | { maintenance_mode?: unknown; updated_at?: unknown; updated_by?: unknown }
            | undefined;
          if (typeof payload?.maintenance_mode === 'boolean') {
            const nextLocked = payload.maintenance_mode;
            setBranding((prev) =>
              dataService.branding.saveSync({
                ...prev,
                maintenanceMode: nextLocked,
              }),
            );
            setMaintenanceMeta({
              updated_at: typeof payload.updated_at === 'string' ? payload.updated_at : null,
              updated_by: typeof payload.updated_by === 'string' ? payload.updated_by : null,
            });
          }
        };
      } catch {
        maintBc = null;
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorageSync);
      tabGuardBc?.close();
      maintBc?.close();
      bc?.close();
    };
  }, []);

  const currentActor = currentUser;

  const defaultReviewerName = useMemo(() => {
    const reviewer = state.teamMembers.find(
      (m) =>
        m.active &&
        (m.approvalStatus ?? 'approved') === 'approved' &&
        m.role === 'Admin',
    );
    return reviewer?.name || currentUser.name || '';
  }, [state.teamMembers, currentUser.name]);

  const selectedRequest = useMemo(
    () => state.requests.find((r) => r.id === selectedRequestId) ?? null,
    [state.requests, selectedRequestId],
  );

  const pendingQueueCount = useMemo(
    () =>
      state.requests.filter(
        (r) =>
          r.status === 'Submitted' ||
          r.status === 'Under QA Review' ||
          r.status === 'Revision Required',
      ).length,
    [state.requests],
  );

  const nextRequestId = useMemo(
    () => generateNextRequestId(state.requests),
    [state.requests],
  );

  const activeProjectsCount = useMemo(
    () =>
      mergeCorporateBaselineProjects(state.projects).filter((p) => p.status === 'Active')
        .length,
    [state.projects],
  );

  const assetAlertsCount = useMemo(
    () => state.assets.filter((a) => isAssetAlert(a)).length,
    [state.assets],
  );

  const pendingSopsCount = useMemo(
    () =>
      state.sops.filter(
        (sop) =>
          sop.mandatoryRead &&
          !sop.acknowledgments.some(
            (ack) =>
              ack.userId === currentUser.id ||
              (Boolean(ack.employeeId) && ack.employeeId === currentUser.employeeId) ||
              ack.userName.trim().toLowerCase() === currentUser.name.trim().toLowerCase(),
          ),
      ).length,
    [state.sops, currentUser],
  );

  const pendingLeavesCount = useMemo(
    () => state.leaves.filter((l) => isLeavePendingStatus(l.status)).length,
    [state.leaves],
  );

  const pendingTripsCount = useMemo(() => {
    const myEmail = (currentUser.email || '').trim().toLowerCase();
    return (state.tripRequests ?? []).filter((trip) => {
      if (trip.status !== 'Pending Approval') return false;
      if (isSuperAdminOperator || currentUser.role === 'Admin') return true;
      return (
        trip.requesterId === currentUser.id ||
        (myEmail && trip.requesterEmail.trim().toLowerCase() === myEmail) ||
        (myEmail && trip.lineManagerEmail.trim().toLowerCase() === myEmail)
      );
    }).length;
  }, [state.tripRequests, currentUser.email, currentUser.id, currentUser.role, isSuperAdminOperator]);

  const openActionItemsCount = useMemo(
    () =>
      state.meetings.reduce(
        (sum, m) => sum + m.actionItems.filter((a) => isActionItemOpen(a.status)).length,
        0,
      ),
    [state.meetings],
  );

  const upcomingCalendarCount = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return state.calendarEvents.filter((ev) => ev.date >= todayIso).length;
  }, [state.calendarEvents]);

  const focusSnoozedCount = (userPreferences.focusMode?.snoozedNotificationIds ?? []).length;

  const slaBreachedCount = useMemo(() => {
    const policy = branding.slaPolicy ?? DEFAULT_SLA_POLICY;
    return state.requests.filter(
      (r) =>
        r.status !== 'Approved' &&
        r.status !== 'Rejected' &&
        getRequestSlaStatus(r, policy).breached,
    ).length;
  }, [state.requests, branding.slaPolicy]);

  const oooActiveCount = useMemo(() => {
    const todayStr = getTodayDateString();
    return state.teamMembers.filter(
      (m) => m.active !== false && isMemberOutOfOfficeActive(m, todayStr),
    ).length;
  }, [state.teamMembers]);

  const bottleneckCount = useMemo(() => {
    if (!isSuperAdminOperator) return 0;
    const summary = buildBottleneckRadarSummary({
      requests: state.requests,
      pendingEditorChanges: state.pendingEditorChanges,
      leaves: state.leaves,
      teamMembers: state.teamMembers,
      meetings: state.meetings,
      sops: state.sops,
      vaultDocuments: state.vaultDocuments,
      departments: branding.departments,
      slaPolicy: branding.slaPolicy ?? DEFAULT_SLA_POLICY,
    });
    return summary.totalOverdueItems + summary.oooCoverageGaps;
  }, [
    isSuperAdminOperator,
    state.requests,
    state.pendingEditorChanges,
    state.leaves,
    state.teamMembers,
    state.meetings,
    state.sops,
    state.vaultDocuments,
    branding.departments,
    branding.slaPolicy,
  ]);

  // Daily Document Vault Expiry & Renewal Alerts
  useEffect(() => {
    if (isHydrating || !isApprovedUser || !currentUser.email.trim()) return;
    const today = getTodayDateString();
    const existingIds = new Set(state.notifications.map((n) => n.id));
    const pendingExpiryNotifs: AppNotification[] = [];
    const nowIso = new Date().toISOString();

    for (const doc of state.vaultDocuments) {
      if (doc.accessTag === 'Admin Restricted' && currentUser.role !== 'Admin') continue;
      const info = getDocumentExpiryInfo(doc.expiryDate, today);
      if (info.status !== 'expired' && info.status !== 'expiring_soon') continue;
      const notifId = `notif-vault-exp-${doc.id}-${today}`;
      if (existingIds.has(notifId)) continue;
      existingIds.add(notifId);
      pendingExpiryNotifs.push({
        id: notifId,
        title:
          info.status === 'expired'
            ? `Document Expired: ${doc.title}`
            : `Document Expiring Soon: ${doc.title}`,
        message: `${doc.title} (${doc.folder} · ${doc.department}) — ${info.label}.`,
        timestamp: nowIso,
        read: false,
        targetSection: 'vault',
        recipientRole: doc.accessTag === 'Admin Restricted' ? 'Admin' : 'all',
        category: 'vault_expiry',
        severity: info.status === 'expired' ? 'danger' : 'warning',
      });
    }

    if (pendingExpiryNotifs.length === 0) return;

    setState((prev) => {
      const prevIds = new Set(prev.notifications.map((n) => n.id));
      const fresh = pendingExpiryNotifs.filter((n) => !prevIds.has(n.id));
      if (fresh.length === 0) return prev;
      return {
        ...prev,
        notifications: [...fresh, ...prev.notifications],
      };
    });

    if (dataService.isSupabaseConfigured()) {
      for (const notif of pendingExpiryNotifs) {
        void dataService.notifications.create(notif).catch(() => {});
      }
    }
  }, [
    isHydrating,
    isApprovedUser,
    currentUser.email,
    currentUser.role,
    state.vaultDocuments,
    state.notifications,
  ]);

  // Poll authenticated user's live Gmail inbox unread count (client-side Bearer token only)
  useEffect(() => {
    if (!googleToken || !currentUser.email.trim()) {
      setGmailUnreadCount(0);
      return;
    }

    let cancelled = false;
    const pollUnread = () => {
      void fetchGmailUnreadCount().then((count) => {
        if (!cancelled && count !== null) {
          setGmailUnreadCount(count);
        }
      });
    };

    pollUnread();
    const timer = window.setInterval(pollUnread, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [googleToken, currentUser.email, activeSection]);

  const { unreadMailCount, unreadChatCount, unreadCommsCount } = useMemo(() => {
    const selfEmailLower = currentUser.email.trim().toLowerCase();
    if (!selfEmailLower) {
      return { unreadMailCount: 0, unreadChatCount: 0, unreadCommsCount: 0 };
    }
    const unreadMail =
      state.corporateMails.filter((m) => {
        if (!isStrictMailRecipient(m, selfEmailLower)) return false;
        return !m.readBy.some((e) => e.trim().toLowerCase() === selfEmailLower);
      }).length + gmailUnreadCount;

    const unreadChat = isTeamChatEnabled
      ? state.chatMessages.filter((msg) => {
          if (!isStrictChatParticipant(msg, selfEmailLower)) {
            return false;
          }
          return (
            msg.senderEmail.trim().toLowerCase() !== selfEmailLower &&
            !msg.readBy.some((e) => e.trim().toLowerCase() === selfEmailLower)
          );
        }).length
      : 0;

    return {
      unreadMailCount: unreadMail,
      unreadChatCount: unreadChat,
      unreadCommsCount: unreadMail + unreadChat,
    };
  }, [state.corporateMails, state.chatMessages, currentUser.email, isTeamChatEnabled, gmailUnreadCount]);

  const pendingAssignedCount = useMemo(
    () =>
      state.requests.filter(
        (r) =>
          (r.status === 'Submitted' || r.status === 'Under QA Review') &&
          r.assignedReviewer.trim().toLowerCase() === currentUser.name.trim().toLowerCase(),
      ).length,
    [state.requests, currentUser.name],
  );

  const getActorForRole = useCallback(
    (role: Role, members: TeamMember[] = state.teamMembers) => {
      if (authSession) {
        const sessionUser = members.find(
          (m) =>
            m.id === authSession.userId ||
            (authSession.userEmail &&
              m.email.toLowerCase() === authSession.userEmail.toLowerCase()),
        );
        if (sessionUser) {
          return sessionUser;
        }
      }
      return {
        ...currentUser,
        role: currentUser.role || role,
      };
    },
    [authSession, state.teamMembers, currentUser],
  );

  const createAuditEvent = (
    requestId: string,
    actionType: AuditActionType,
    details: string,
    role: Role = currentUser.role,
    membersOverride?: TeamMember[],
  ): AuditEvent => {
    const actor = getActorForRole(role, membersOverride);
    return {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      requestId,
      timestamp: new Date().toISOString(),
      actorName: actor.name,
      actorEmail: actor.email || currentUser.email || undefined,
      actorRole: actor.role,
      actorSignOffTitle: actor.signOffTitle || actor.title,
      actionType,
      details,
    };
  };

  // Helper to resolve a fresh verified Bearer token kept strictly in JS memory
  const getFreshAdminBearerToken = useCallback(async (): Promise<string | null> => {
    try {
      const fbUser = getCurrentGoogleUser();
      if (fbUser) {
        const idToken = await fbUser.getIdToken(true);
        if (idToken) {
          serverAuthTokenRef.current = idToken;
          return idToken;
        }
      }
    } catch (err) {
      console.warn('[Maintenance Mode] Unable to refresh Google ID token:', err);
    }
    try {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) {
          serverAuthTokenRef.current = data.session.access_token;
          return data.session.access_token;
        }
      }
    } catch (err) {
      console.warn('[Maintenance Mode] Unable to read Supabase session token:', err);
    }
    return serverAuthTokenRef.current;
  }, []);

  // Keep Maintenance Mode synchronized strictly from the server-backed GET /api/maintenance endpoint
  useEffect(() => {
    let active = true;
    const syncAuthoritativeMaintenance = async () => {
      const authState = await dataService.branding.resolveAuthoritativeMaintenanceState();
      if (!active) return;
      if (authState.source === 'server') {
        setMaintenanceMeta({
          updated_at: authState.updated_at,
          updated_by: authState.updated_by,
        });
      }
      if (!authState.maintenance_mode) {
        setMaintenanceBlockedMessage(null);
      }
      setBranding((prev) => {
        if (Boolean(prev.maintenanceMode) === authState.maintenance_mode) return prev;
        return dataService.branding.saveSync({
          ...prev,
          maintenanceMode: authState.maintenance_mode,
        });
      });
    };
    const handleFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void syncAuthoritativeMaintenance();
    };
    void syncAuthoritativeMaintenance();
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    const timer = window.setInterval(() => {
      void syncAuthoritativeMaintenance();
    }, 30_000);
    return () => {
      active = false;
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!authSession?.isAuthenticated || !currentUser.email) {
      setServerMaintenanceAdminAllowed(false);
      return;
    }
    let active = true;
    void (async () => {
      const token = await getFreshAdminBearerToken();
      const allowed = await dataService.branding.fetchServerMaintenanceAccess(
        currentUser.email,
        currentUser.role,
        token,
      );
      if (!active || allowed === null) return;
      setServerMaintenanceAdminAllowed(allowed);
    })();
    return () => {
      active = false;
    };
  }, [authSession?.isAuthenticated, currentUser.email, currentUser.role, getFreshAdminBearerToken]);

  const canManageMaintenance =
    isSuperAdminOperator ||
    currentUser.role === 'Admin' ||
    isMaintenanceAdminEmail(currentUser.email) ||
    serverMaintenanceAdminAllowed;

  useEffect(() => {
    if (!isMaintenanceLocked) {
      setMaintenanceBlockedMessage(null);
      return;
    }
    if (isSigningInRef.current) return;
    if (!authSession || !authSession.isAuthenticated) return;
    const sessionIsAdmin =
      canManageMaintenance ||
      isMaintenanceAdminEmail(authSession.userEmail);
    if (!sessionIsAdmin) {
      serverAuthTokenRef.current = null;
      dataService.auth.clearSessionSync();
      void dataService.auth.signOut().catch(() => {});
      setWelcomeStepPending(false);
      setAuthSession(null);
      setMaintenanceBlockedMessage(MAINTENANCE_MODE_ERROR_MESSAGE);
    }
  }, [isMaintenanceLocked, authSession, canManageMaintenance]);

  // Authentication Handlers (Production-Only, 2-Step Login)
  const handleEmailSignIn = async (
    email: string,
    password: string,
    rememberSession: boolean,
  ) => {
    isSigningInRef.current = true;
    try {
      // Fresh uncached read directly from GET /api/maintenance
      const authoritative = await dataService.branding.resolveAuthoritativeMaintenanceState();
      setMaintenanceMeta({
        updated_at: authoritative.updated_at,
        updated_by: authoritative.updated_by,
      });
      setBranding((prev) => {
        if (Boolean(prev.maintenanceMode) === authoritative.maintenance_mode) return prev;
        return dataService.branding.saveSync({
          ...prev,
          maintenanceMode: authoritative.maintenance_mode,
        });
      });
      if (!authoritative.maintenance_mode) {
        setMaintenanceBlockedMessage(null);
      }

      const { user, session, wasInsertedPending } = await dataService.auth.signInWithEmail(
        email,
        password,
        rememberSession,
        { deferSessionSave: true },
      );

      let bearerToken: string | null = null;
      if (supabase) {
        const { data: sbSession } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        if (sbSession?.session?.access_token) {
          bearerToken = sbSession.session.access_token;
          serverAuthTokenRef.current = bearerToken;
        }
      }

      const isAdminAccount =
        user.role === 'Admin' || isMaintenanceAdminEmail(user.email);
      const serverLoginCheck = authoritative.reachable
        ? await dataService.branding.checkServerMaintenanceLogin(user.email, user.role, bearerToken)
        : {
            allowed: !authoritative.maintenance_mode || isAdminAccount,
            maintenance_mode: authoritative.maintenance_mode,
            status: 200,
          };
      const shouldBlockNonAdmin =
        (serverLoginCheck.maintenance_mode || authoritative.maintenance_mode) &&
        !serverLoginCheck.allowed &&
        !isAdminAccount;
      if (shouldBlockNonAdmin || (authoritative.maintenance_mode && !isAdminAccount)) {
        serverAuthTokenRef.current = null;
        dataService.auth.clearSessionSync();
        clearLogoTransition();
        setWelcomeStepPending(false);
        setAuthSession(null);
        setMaintenanceBlockedMessage(MAINTENANCE_MODE_ERROR_MESSAGE);
        await dataService.auth.signOut().catch(() => {});
        throw new Error(MAINTENANCE_MODE_ERROR_MESSAGE);
      }

      setMaintenanceBlockedMessage(null);
      const step1Session: AuthSession = {
        ...session,
        identityVerified: false,
      };
      dataService.auth.saveSessionSync(step1Session);
      triggerLogoTransition('Preparing Workspace Verification...', 2000);
      setAuthSession(step1Session);
      if (user.role === 'Admin') {
        setIsAdminInitialized(true);
      }
      const pendingNotif: AppNotification | null = wasInsertedPending
        ? {
            id: `notif-relogin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: 'New User Awaiting Approval',
            message: `${user.name} (${user.email}) requested workspace access and awaits Admin approval.`,
            timestamp: new Date().toISOString(),
            read: false,
            targetSection: 'settings',
            recipientRole: 'Admin',
            actorEmail: user.email,
            category: 'user_approval',
            severity: 'warning',
          }
        : null;
      setState((prev) => {
        const nowIso = new Date().toISOString();
        const existing = prev.teamMembers.find(
          (m) => m.id === user.id || m.email.toLowerCase() === user.email.toLowerCase(),
        );
        const resolvedUser: TeamMember = existing
          ? {
              ...existing,
              ...user,
              lastActive: nowIso,
              lastActiveAt: nowIso,
            }
          : user;
        return {
          ...prev,
          activeRole: user.role,
          teamMembers: upsertTeamMemberStable(prev.teamMembers, resolvedUser),
          notifications: pendingNotif
            ? [pendingNotif, ...prev.notifications]
            : prev.notifications,
        };
      });
      if (pendingNotif) {
        void dataService.notifications.create(pendingNotif);
      }
    } finally {
      isSigningInRef.current = false;
    }
  };

  const handleGoogleLoginSignIn = async () => {
    isSigningInRef.current = true;
    try {
      const { user: firebaseUser, accessToken } = await signInWithGoogleAuth();
      const googleAccountEmail = firebaseUser.email?.trim() || '';
      if (!googleAccountEmail) {
        throw new Error('Google account did not return an email address.');
      }

      const firebaseIdToken = await firebaseUser.getIdToken(true).catch(() => null);
      if (firebaseIdToken) {
        serverAuthTokenRef.current = firebaseIdToken;
      }

      const authoritative = await dataService.branding.resolveAuthoritativeMaintenanceState();
      setMaintenanceMeta({
        updated_at: authoritative.updated_at,
        updated_by: authoritative.updated_by,
      });
      setBranding((prev) => {
        if (Boolean(prev.maintenanceMode) === authoritative.maintenance_mode) return prev;
        return dataService.branding.saveSync({
          ...prev,
          maintenanceMode: authoritative.maintenance_mode,
        });
      });
      if (!authoritative.maintenance_mode) {
        setMaintenanceBlockedMessage(null);
      }

      const { user, session, wasInsertedPending } =
        await dataService.auth.signInWithGoogleUser(
          {
            email: googleAccountEmail,
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            uid: firebaseUser.uid,
          },
          true,
          { deferSessionSave: true },
        );

      const isAdminAccount =
        user.role === 'Admin' || isMaintenanceAdminEmail(user.email);
      const serverLoginCheck = authoritative.reachable
        ? await dataService.branding.checkServerMaintenanceLogin(
            user.email,
            user.role,
            firebaseIdToken,
          )
        : {
            allowed: !authoritative.maintenance_mode || isAdminAccount,
            maintenance_mode: authoritative.maintenance_mode,
            status: 200,
          };
      const shouldBlockNonAdmin =
        (serverLoginCheck.maintenance_mode || authoritative.maintenance_mode) &&
        !serverLoginCheck.allowed &&
        !isAdminAccount;
      if (shouldBlockNonAdmin || (authoritative.maintenance_mode && !isAdminAccount)) {
        serverAuthTokenRef.current = null;
        dataService.auth.clearSessionSync();
        clearLogoTransition();
        setWelcomeStepPending(false);
        setAuthSession(null);
        setMaintenanceBlockedMessage(MAINTENANCE_MODE_ERROR_MESSAGE);
        await dataService.auth.signOut().catch(() => {});
        await disconnectGoogleWorkspace().catch(() => {});
        throw new Error(MAINTENANCE_MODE_ERROR_MESSAGE);
      }

      setMaintenanceBlockedMessage(null);
      if (accessToken) {
        setGoogleToken(accessToken);
      }
      setGoogleEmail(firebaseUser.email ?? null);
      setGoogleDisplayName(firebaseUser.displayName ?? null);
      setGooglePhotoUrl(firebaseUser.photoURL ?? null);
      setGoogleAuthError(null);

      const step1Session: AuthSession = {
        ...session,
        identityVerified: false,
      };
      dataService.auth.saveSessionSync(step1Session);
      triggerLogoTransition('Preparing Workspace Verification...', 2000);
      setAuthSession(step1Session);
      if (user.role === 'Admin') {
        setIsAdminInitialized(true);
      }

      const pendingNotif: AppNotification | null = wasInsertedPending
        ? {
            id: `notif-google-login-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: 'New User Awaiting Approval',
            message: `${user.name} (${user.email}) signed in with Google and awaits Admin approval.`,
            timestamp: new Date().toISOString(),
            read: false,
            targetSection: 'settings',
            recipientRole: 'Admin',
            actorEmail: user.email,
            category: 'user_approval',
            severity: 'warning',
          }
        : null;

      setState((prev) => {
        const nowIso = new Date().toISOString();
        const existing = prev.teamMembers.find(
          (m) => m.id === user.id || m.email.toLowerCase() === user.email.toLowerCase(),
        );
        const resolvedUser: TeamMember = existing
          ? {
              ...existing,
              ...user,
              lastActive: nowIso,
              lastActiveAt: nowIso,
            }
          : user;
        return {
          ...prev,
          activeRole: user.role,
          teamMembers: upsertTeamMemberStable(prev.teamMembers, resolvedUser),
          notifications: pendingNotif
            ? [pendingNotif, ...prev.notifications]
            : prev.notifications,
        };
      });
      if (pendingNotif) {
        void dataService.notifications.create(pendingNotif);
      }
    } finally {
      isSigningInRef.current = false;
    }
  };

  const handleCompleteIdentityStep = async ({
    department,
    employeeId,
  }: {
    department: Department;
    employeeId: string;
  }) => {
    if (!authSession) return;
    const { member: updatedUser, wasInsertedPending } =
      await dataService.auth.updateUserIdentity(
        currentUser,
        department,
        employeeId,
        state.teamMembers,
      );
    const nextSession: AuthSession = {
      ...authSession,
      userId: updatedUser.id,
      employeeId: updatedUser.employeeId,
      userName: updatedUser.name,
      userEmail: updatedUser.email,
      userRole: updatedUser.role,
      approvalStatus: updatedUser.approvalStatus,
      isSuperAdmin: updatedUser.isSuperAdmin,
      userDepartment: updatedUser.department,
      userTitle: updatedUser.title,
      avatarUrl: updatedUser.avatarUrl,
      identityVerified: true,
    };
    dataService.auth.saveSessionSync(nextSession);
    setWelcomeStepPending(true);
    setAuthSession(nextSession);
    const pendingNotif: AppNotification | null = wasInsertedPending
      ? {
          id: `notif-step2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: 'New User Awaiting Approval',
          message: `${updatedUser.name} (${updatedUser.email}) submitted access request (${updatedUser.department} · ${updatedUser.employeeId}).`,
          timestamp: new Date().toISOString(),
          read: false,
          targetSection: 'settings',
          recipientRole: 'Admin',
          actorEmail: updatedUser.email,
          category: 'user_approval',
          severity: 'warning',
        }
      : null;
    setState((prev) => ({
      ...prev,
      activeRole: updatedUser.role,
      teamMembers: upsertTeamMemberStable(prev.teamMembers, updatedUser),
      notifications: pendingNotif
        ? [pendingNotif, ...prev.notifications]
        : prev.notifications,
    }));
    if (pendingNotif) {
      void dataService.notifications.create(pendingNotif);
    }
    pushToast(
      `Welcome, ${updatedUser.name}`,
      updatedUser.approvalStatus === 'approved' || isSuperAdminEmail(updatedUser.email)
        ? `${updatedUser.department} · ${updatedUser.employeeId} · ${updatedUser.role}`
        : updatedUser.approvalStatus === 'deactivated'
          ? `${updatedUser.department} · ${updatedUser.employeeId} · Account Deactivated`
          : updatedUser.approvalStatus === 'rejected'
            ? `${updatedUser.department} · ${updatedUser.employeeId} · Access Declined`
            : `${updatedUser.department} · ${updatedUser.employeeId} · Account Pending Admin Approval`,
      updatedUser.approvalStatus === 'approved' || isSuperAdminEmail(updatedUser.email)
        ? 'success'
        : 'info',
    );
  };

  const handleRegisterUser = async (
    payload: RegisterUserPayload,
    rememberSession: boolean,
  ): Promise<SignUpOutcome> => {
    const authoritative = await dataService.branding.resolveAuthoritativeMaintenanceState();
    const isAdminCandidate = isMaintenanceAdminEmail(payload.email);
    if (authoritative.maintenance_mode && !isAdminCandidate) {
      serverAuthTokenRef.current = null;
      dataService.auth.clearSessionSync();
      clearLogoTransition();
      setWelcomeStepPending(false);
      setAuthSession(null);
      setMaintenanceBlockedMessage(MAINTENANCE_MODE_ERROR_MESSAGE);
      throw new Error(MAINTENANCE_MODE_ERROR_MESSAGE);
    }
    const result = await dataService.auth.registerUser(payload, rememberSession);
    const registered = result.user;

    const pendingAdminNotif: AppNotification | null =
      !isSuperAdminEmail(registered.email) && (registered.approvalStatus ?? 'pending') === 'pending'
        ? {
            id: `notif-reg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: 'New User Awaiting Approval',
            message: `${registered.name} (${registered.email}) registered and awaits Admin approval.`,
            timestamp: new Date().toISOString(),
            read: false,
            targetSection: 'settings',
            recipientRole: 'Admin',
            actorEmail: registered.email,
            category: 'user_approval',
            severity: 'warning',
          }
        : null;

    setState((prev) => ({
      ...prev,
      teamMembers: upsertTeamMemberStable(prev.teamMembers, registered),
      notifications: pendingAdminNotif
        ? [pendingAdminNotif, ...prev.notifications]
        : prev.notifications,
    }));

    if (pendingAdminNotif) {
      void dataService.notifications.create(pendingAdminNotif);
    }

    if (result.status === 'confirmation_required') {
      pushToast(
        'Account Registered (Pending Verification)',
        `Verify ${result.email} and wait for Admin approval before accessing company data.`,
        'info',
      );
      return { status: 'confirmation_required', email: result.email };
    }

    setAuthSession(result.session);
    if (registered.role === 'Admin') {
      setIsAdminInitialized(true);
    }
    pushToast(
      isSuperAdminEmail(registered.email)
        ? 'Super Admin Verified'
        : 'Account Pending Admin Approval',
      isSuperAdminEmail(registered.email)
        ? `${registered.email} signed in with permanent Super Admin rights.`
        : 'Please contact your administrator to approve your account and assign your role.',
      isSuperAdminEmail(registered.email) ? 'success' : 'info',
    );
    return { status: 'signed_in' };
  };

  const handleRefreshApprovalStatus = async () => {
    if (!authSession) return;
    let refreshed: TeamMember | null = null;
    try {
      refreshed = await dataService.auth.refreshUserProfile(
        authSession.userId,
        authSession.userEmail,
        currentUser,
        true,
      );
    } catch (err) {
      pushToast(
        'Unable to Check Cloud Status',
        extractSupabaseErrorMessage(err),
        'error',
      );
      return;
    }

    if (!refreshed) {
      pushToast(
        'No Active Access Record Found',
        'Sign out and log in again to submit a fresh approval request.',
        'info',
      );
      return;
    }

    setState((prev) => ({
      ...prev,
      activeRole: refreshed.role,
      teamMembers: upsertTeamMemberStable(prev.teamMembers, refreshed),
    }));

    const updatedSession: AuthSession = {
      ...authSession,
      userId: refreshed.id,
      employeeId: refreshed.employeeId,
      userName: refreshed.name,
      userDepartment: refreshed.department,
      userRole: refreshed.role,
      approvalStatus: refreshed.approvalStatus,
      isSuperAdmin: refreshed.isSuperAdmin,
    };
    dataService.auth.saveSessionSync(updatedSession);
    setAuthSession(updatedSession);

    if (refreshed.approvalStatus === 'approved' && refreshed.active) {
      pushToast(
        'Account Approved',
        `Access granted as ${refreshed.role}. Loading NexOps workspace...`,
        'success',
      );
      void syncFromSupabase(false, true);
    } else if (refreshed.approvalStatus === 'rejected') {
      pushToast(
        'Access Request Declined',
        'Please contact your System Administrator.',
        'error',
      );
    } else {
      pushToast(
        'Still Pending Admin Approval',
        'Your administrator has not approved this account yet.',
        'info',
      );
    }
  };

  const handleResetPassword = async (email: string) => {
    const res = await dataService.auth.resetPasswordForEmail(email);
    pushToast(
      res.emailSent ? 'Password Reset Email Sent' : 'Password Recovery Ready',
      res.message,
      'info',
    );
    return res;
  };

  const handleCompletePasswordReset = async (email: string, newPassword: string) => {
    const res = await dataService.auth.completePasswordReset(email, newPassword);
    setPasswordRecoveryState({ active: false, email: '' });
    pushToast(
      'Password Updated',
      res.cloudUpdated
        ? `Supabase password updated for ${email.trim().toLowerCase()}.`
        : `New password saved for ${email.trim().toLowerCase()}.`,
      'success',
    );
    return res;
  };

  const handleRegisterInitialAdmin = async (
    payload: InitialAdminPayload,
    rememberSession: boolean,
  ): Promise<SignUpOutcome> => {
    const result = await dataService.auth.registerInitialAdmin(payload, rememberSession);
    const adminUser = result.user;

    const initAudit: AuditEvent = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      requestId: 'AUTH-PRIMARY-ADMIN',
      timestamp: new Date().toISOString(),
      actorName: adminUser.name,
      actorRole: 'Admin',
      actorSignOffTitle: adminUser.signOffTitle || adminUser.title,
      actionType: 'Team Updated',
      details: `Initialized Primary System Administrator ${adminUser.name} (${adminUser.employeeId}, ${adminUser.email}). Registration locked to Admin-only.`,
    };

    setIsAdminInitialized(true);

    if (result.status === 'confirmation_required') {
      setState((prev) => ({
        ...prev,
        teamMembers: upsertTeamMemberStable(prev.teamMembers, adminUser),
        globalAuditLogs: [initAudit, ...prev.globalAuditLogs],
      }));
      pushToast(
        'Administrator Created',
        `Confirm ${result.email} to activate your session. Public registration is now locked.`,
        'info',
      );
      return { status: 'confirmation_required', email: result.email };
    }

    setAuthSession(result.session);
    setState((prev) => ({
      ...prev,
      activeRole: 'Admin',
      teamMembers: upsertTeamMemberStable(prev.teamMembers, adminUser),
      globalAuditLogs: [initAudit, ...prev.globalAuditLogs],
    }));
    void dataService.auditLogs.append(initAudit).catch(handleCloudWriteError);
    pushToast(
      'Primary Administrator Initialized',
      `${adminUser.name} (${adminUser.employeeId}) signed in. Registration locked to Admin-only.`,
      'success',
    );
    return { status: 'signed_in' };
  };

  const handleSignOut = useCallback(() => {
    if (currentUser.id !== 'unauthenticated') {
      void presenceChannelRef.current?.untrack();
      dataService.team.sendPresenceBeacon({
        id: currentUser.id,
        email: currentUser.email,
        name: currentUser.name,
      });
    }
    dataService.comms.purgeLocalCache();
    setPendingSyncCount(0);
    pendingSyncCountRef.current = 0;
    try {
      localStorage.removeItem('nexops_pending_sync_count_v1');
    } catch {
      // Ignore storage restrictions
    }
    deletedMailIdsRef.current.clear();
    deletedCalendarIdsRef.current.clear();
    appliedDeepLinkRef.current = null;
    isSyncingRef.current = false;
    syncFailureStreakRef.current = 0;
    syncCooldownUntilRef.current = 0;
    lastVisibilitySyncTsRef.current = 0;
    setShortcutsOverlayOpen(false);
    setLastSyncError(null);
    setAvatarSyncError(null);
    setState((prev) => ({
      ...prev,
      corporateMails: [],
      chatMessages: [],
      workspaceEmails: [],
      notifications: [],
      vaultDocuments: [],
      pendingEditorChanges: [],
      recycleBin: [],
      globalAuditLogs: [],
    }));
    setIdleWarningSecondsLeft(null);
    idleWarningActiveRef.current = false;
    setOnlinePresenceKeys(new Set());
    serverAuthTokenRef.current = null;
    setGoogleToken(null);
    setGoogleEmail(null);
    setGoogleDisplayName(null);
    setGooglePhotoUrl(null);
    setGoogleAuthError(null);
    clearLogoTransition();
    setWelcomeStepPending(false);
    resetDomThemeToLight();
    setThemePreference('light');
    setUserPreferences({ ...DEFAULT_USER_PREFERENCES });
    setAuthSession(null);
    setSelectedRequestId(null);
    setCreateModalOpen(false);
    setImportModalOpen(false);
    setTemplateSource(null);
    setEditingRequest(null);
    setProfileModalOpen(false);
    setReportModalState({ open: false, requestId: null });
    setMobileMenuOpen(false);
    pushToast('Signed Out', 'Corporate session closed securely.', 'info');
    void dataService.auth.signOut().catch(() => {});
    void disconnectGoogleWorkspace().catch(() => {});
  }, [currentUser.email, currentUser.id, currentUser.name, pushToast]);

  const handleSignOutAllDevices = async () => {
    const masked = maskEmailForLog(currentUser.email || 'account');
    const auditEntry = createAuditEvent(
      'AUTH-SESSION-REVOKE',
      'Security Alert',
      `Global session revocation triggered by ${currentUser.name} (${masked}). Invalidated all active sessions.`,
    );
    setState((prev) => ({
      ...prev,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    await dataService.auditLogs.append(auditEntry).catch(() => {});
    dataService.comms.purgeLocalCache();
    setPendingSyncCount(0);
    pendingSyncCountRef.current = 0;
    try {
      localStorage.removeItem('nexops_pending_sync_count_v1');
    } catch {
      // Ignore storage restrictions
    }
    deletedMailIdsRef.current.clear();
    deletedCalendarIdsRef.current.clear();
    appliedDeepLinkRef.current = null;
    isSyncingRef.current = false;
    syncFailureStreakRef.current = 0;
    syncCooldownUntilRef.current = 0;
    lastVisibilitySyncTsRef.current = 0;
    setShortcutsOverlayOpen(false);
    try {
      await dataService.auth.signOutAllDevices();
    } catch (err) {
      handleCloudWriteError(err);
    }
    setLastSyncError(null);
    setAvatarSyncError(null);
    setState((prev) => ({
      ...prev,
      corporateMails: [],
      chatMessages: [],
      workspaceEmails: [],
      notifications: [],
      vaultDocuments: [],
      pendingEditorChanges: [],
      recycleBin: [],
      globalAuditLogs: [],
    }));
    setIdleWarningSecondsLeft(null);
    idleWarningActiveRef.current = false;
    setOnlinePresenceKeys(new Set());
    serverAuthTokenRef.current = null;
    setGoogleToken(null);
    setGoogleEmail(null);
    setGoogleDisplayName(null);
    setGooglePhotoUrl(null);
    setGoogleAuthError(null);
    clearLogoTransition();
    setWelcomeStepPending(false);
    resetDomThemeToLight();
    setThemePreference('light');
    setUserPreferences({ ...DEFAULT_USER_PREFERENCES });
    setAuthSession(null);
    setSelectedRequestId(null);
    setCreateModalOpen(false);
    setImportModalOpen(false);
    setTemplateSource(null);
    setEditingRequest(null);
    setProfileModalOpen(false);
    setReportModalState({ open: false, requestId: null });
    setMobileMenuOpen(false);
    pushToast('All Devices Signed Out', 'Revoked all active sessions securely.', 'success');
    void disconnectGoogleWorkspace().catch(() => {});
  };

  const handleLogBruteForceLockout = useCallback(
    (email: string, attempts: number) => {
      const masked = maskEmailForLog(email || 'unknown');
      const auditEntry: AuditEvent = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        requestId: 'AUTH-LOCKOUT',
        timestamp: new Date().toISOString(),
        actorName: masked,
        actorEmail: email || undefined,
        actorRole: 'Viewer',
        actorSignOffTitle: 'Authentication Guard',
        actionType: 'Security Alert',
        details: `Brute-force protection activated for ${masked} after ${attempts} consecutive failed sign-in attempts (60s lockout).`,
      };
      setState((prev) => ({
        ...prev,
        globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      }));
      void dataService.auditLogs.append(auditEntry).catch(() => {});
      pushToast(
        'Login Temporarily Locked',
        `Too many failed attempts for ${masked}. Wait 60 seconds before retrying.`,
        'warning',
      );
    },
    [pushToast],
  );

  const handleStaySignedIn = useCallback(() => {
    lastActivityRef.current = Date.now();
    idleWarningActiveRef.current = false;
    setIdleWarningSecondsLeft(null);
  }, []);

  // 30-Minute Session Idle Timeout with 60-Second Warning Banner
  useEffect(() => {
    if (!authSession?.isAuthenticated) {
      idleWarningActiveRef.current = false;
      setIdleWarningSecondsLeft(null);
      return;
    }
    const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
    const WARNING_WINDOW_MS = 60 * 1000;
    lastActivityRef.current = Date.now();
    idleWarningActiveRef.current = false;
    setIdleWarningSecondsLeft(null);

    let activityCooldown = false;
    let cooldownTimer: number | null = null;
    const bumpActivity = () => {
      if (activityCooldown || idleWarningActiveRef.current) return;
      activityCooldown = true;
      lastActivityRef.current = Date.now();
      cooldownTimer = window.setTimeout(() => {
        activityCooldown = false;
        cooldownTimer = null;
      }, 2000);
    };

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((evt) => window.addEventListener(evt, bumpActivity, { passive: true }));

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= IDLE_TIMEOUT_MS) {
        const masked = maskEmailForLog(currentUser.email || authSession.userEmail || 'session');
        const timeoutAudit: AuditEvent = {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          requestId: 'AUTH-IDLE-TIMEOUT',
          timestamp: new Date().toISOString(),
          actorName: currentUser.name || masked,
          actorEmail: currentUser.email || authSession.userEmail,
          actorRole: currentUser.role || 'Viewer',
          actorSignOffTitle: currentUser.signOffTitle || currentUser.title,
          actionType: 'Security Alert',
          details: `Session automatically signed out for ${masked} after 30 minutes of inactivity.`,
        };
        setState((prev) => ({
          ...prev,
          globalAuditLogs: [timeoutAudit, ...prev.globalAuditLogs],
        }));
        void dataService.auditLogs.append(timeoutAudit).catch(() => {});
        handleSignOut();
        return;
      }
      if (elapsed >= IDLE_TIMEOUT_MS - WARNING_WINDOW_MS) {
        const secs = Math.max(1, Math.ceil((IDLE_TIMEOUT_MS - elapsed) / 1000));
        idleWarningActiveRef.current = true;
        setIdleWarningSecondsLeft(secs);
      } else if (idleWarningActiveRef.current) {
        idleWarningActiveRef.current = false;
        setIdleWarningSecondsLeft(null);
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
      if (cooldownTimer !== null) window.clearTimeout(cooldownTimer);
      events.forEach((evt) => window.removeEventListener(evt, bumpActivity));
    };
  }, [
    authSession?.isAuthenticated,
    authSession?.userEmail,
    currentUser.email,
    currentUser.name,
    currentUser.role,
    currentUser.signOffTitle,
    currentUser.title,
    handleSignOut,
  ]);

  const handleGoogleWorkspaceSignIn = async () => {
    setGoogleConnecting(true);
    setGoogleAuthError(null);
    try {
      const { user, accessToken } = await signInWithGoogleWorkspace();
      setGoogleToken(accessToken);
      setGoogleEmail(user.email ?? null);
      setGoogleDisplayName(user.displayName ?? null);
      setGooglePhotoUrl(user.photoURL ?? null);
      setGoogleAuthError(null);
      pushToast(
        'Google Workspace Verified',
        `Connected as ${user.email || 'Google Account'} across Gmail, Docs, Sheets & Forms.`,
        'success',
        true,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to verify Google account.';
      setGoogleAuthError(message);
      pushToast('Google Verification Issue', message, 'warning', true);
    } finally {
      setGoogleConnecting(false);
    }
  };

  const handleGoogleWorkspaceDisconnect = async () => {
    await disconnectGoogleWorkspace();
    setGoogleToken(null);
    setGoogleEmail(null);
    setGoogleDisplayName(null);
    setGooglePhotoUrl(null);
    setGoogleAuthError(null);
    pushToast('Google Account Disconnected', 'Cleared active Google Workspace access token.', 'info', true);
  };

  // Global search from TopBar
  const handleGlobalSearchChange = (val: string) => {
    setSearchQuery(val);
    if (val.trim().length > 0 && activeSection !== 'requests') {
      setActiveSection('requests');
    }
  };

  // Navigate to queue with optional status preset
  const handleNavigateToQueue = (status: RequestStatus | 'All' = 'All') => {
    setStatusFilter(status);
    setOverdueOnly(false);
    navigateWithLogoTransition('requests');
  };

  // Maker-Checker Governance Helper for Editor Role
  const submitEditorChangeProposal = (params: {
    module: PendingEditorChangeModule;
    moduleLabel: string;
    action: PendingEditorChangeAction;
    targetId: string;
    itemLabel: string;
    summary: string;
    diffs: PendingEditorChangeDiff[];
    payload: EditorChangePayload;
  }) => {
    const now = new Date().toISOString();
    const changeId = `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const pendingChange: PendingEditorChange = {
      id: changeId,
      module: params.module,
      moduleLabel: params.moduleLabel,
      action: params.action,
      targetId: params.targetId,
      itemLabel: params.itemLabel,
      summary: params.summary,
      diffs: params.diffs,
      editorId: currentUser.id,
      editorName: currentUser.name,
      editorEmail: currentUser.email,
      editorDepartment: currentUser.department,
      submittedAt: now,
      status: 'pending',
      payload: params.payload,
    };

    const adminNotif: AppNotification = {
      id: `notif-ed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Editor Approval Needed · ${params.moduleLabel}`,
      message: `${currentUser.name} proposed: ${params.summary}`,
      timestamp: now,
      read: false,
      targetSection: 'settings',
      recipientRole: 'Admin',
      actorEmail: currentUser.email,
      category: 'editor_approval',
      severity: 'warning',
    };

    const auditEntry = createAuditEvent(
      params.targetId || params.module.toUpperCase(),
      'Team Updated',
      `[Maker-Checker Pending] Editor ${currentUser.name} (${currentUser.email}) submitted ${params.action} proposal in ${params.moduleLabel}: ${params.summary}`,
    );

    const nextPendingChanges = [pendingChange, ...state.pendingEditorChanges];
    setState((prev) => ({
      ...prev,
      pendingEditorChanges: [pendingChange, ...prev.pendingEditorChanges],
      notifications: [adminNotif, ...prev.notifications],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void Promise.all([
      dataService.editorChanges.saveAll(nextPendingChanges, currentUser.name, auditEntry),
      dataService.notifications.create(adminNotif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      'Submitted!',
      'Your edit has been sent to the Super Admin for approval.',
      'info',
    );
  };

  // Open Create / Edit Modal fresh, from template, or in Edit mode
  const handleOpenBlankCreateModal = useCallback(() => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Create operational requests', 'Editor or Super Admin');
      return;
    }
    setEditingRequest(null);
    setTemplateSource(null);
    setCreateModalOpen(true);
  }, [currentUser.role, currentUser.email, state.permissionMatrix, denyPermission]);

  // Global Keyboard Shortcuts ('Shift + /' overlay & 'G + <key>' module navigation)
  const isPortalActiveForShortcuts = Boolean(
    authSession?.isAuthenticated &&
      authSession.identityVerified !== false &&
      isApprovedUser &&
      !passwordRecoveryState.active &&
      !showWelcomeScreen,
  );

  useEffect(() => {
    if (!isPortalActiveForShortcuts) {
      setShortcutsOverlayOpen(false);
      clearPendingShortcutPrefix();
    }
  }, [isPortalActiveForShortcuts, clearPendingShortcutPrefix]);

  useEffect(() => {
    if (!isPortalActiveForShortcuts) return;

    const isEditableElement = (node: EventTarget | null): boolean => {
      if (!(node instanceof HTMLElement)) return false;
      const tag = node.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') {
        return true;
      }
      if (node.isContentEditable) return true;
      return Boolean(
        node.closest(
          '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"], [role="combobox"], [role="searchbox"]',
        ),
      );
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      if (e.key === 'Escape') {
        if (shortcutsOverlayOpen) {
          e.preventDefault();
          setShortcutsOverlayOpen(false);
          clearPendingShortcutPrefix();
          return;
        }
        if (pendingShortcutPrefixRef.current) {
          clearPendingShortcutPrefix();
        }
        return;
      }

      if (e.defaultPrevented) {
        clearPendingShortcutPrefix();
        return;
      }

      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
        clearPendingShortcutPrefix();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) {
        clearPendingShortcutPrefix();
        return;
      }

      const isQuestionToggle =
        e.key === '?' || (e.shiftKey && (e.key === '/' || e.code === 'Slash'));
      if (isQuestionToggle) {
        e.preventDefault();
        clearPendingShortcutPrefix();
        setShortcutsOverlayOpen((prev) => !prev);
        return;
      }

      const hasBlockingModal = Boolean(
        createModalOpen ||
          importModalOpen ||
          profileModalOpen ||
          reportModalState.open ||
          attendancePrintModal?.open,
      );
      if (hasBlockingModal) {
        clearPendingShortcutPrefix();
        return;
      }

      const keyLower = e.key.toLowerCase();

      if (pendingShortcutPrefixRef.current === 'g') {
        clearPendingShortcutPrefix();
        if (!e.shiftKey && keyLower.length === 1) {
          const match = WORKSPACE_NAV_SHORTCUTS.find(
            (item) =>
              item.chordKey === keyLower &&
              (!item.superAdminOnly || isSuperAdminOperator),
          );
          if (match) {
            e.preventDefault();
            setShortcutsOverlayOpen(false);
            setSelectedRequestId(null);
            setMobileMenuOpen(false);
            handleSelectSection(match.section);
            return;
          }
        }
      }

      if (!e.shiftKey && keyLower === 'g' && !e.repeat) {
        e.preventDefault();
        clearPendingShortcutPrefix();
        pendingShortcutPrefixRef.current = 'g';
        setPendingShortcutPrefix('g');
        pendingShortcutTimerRef.current = window.setTimeout(() => {
          clearPendingShortcutPrefix();
        }, 1200);
        return;
      }

      if (!e.shiftKey && keyLower === 'n' && !e.repeat && !shortcutsOverlayOpen) {
        e.preventDefault();
        handleOpenBlankCreateModal();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [
    isPortalActiveForShortcuts,
    shortcutsOverlayOpen,
    createModalOpen,
    importModalOpen,
    profileModalOpen,
    reportModalState.open,
    attendancePrintModal,
    isSuperAdminOperator,
    clearPendingShortcutPrefix,
    handleSelectSection,
    handleOpenBlankCreateModal,
  ]);

  useEffect(() => {
    return () => {
      clearPendingShortcutPrefix();
    };
  }, [clearPendingShortcutPrefix]);

  const handleDuplicateRequest = (req: OperationalRequest) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Duplicate operational requests', 'Editor or Super Admin');
      return;
    }
    setSelectedRequestId(null);
    setEditingRequest(null);
    setTemplateSource(req);
    setCreateModalOpen(true);
  };

  const handleOpenEditRequestModal = (req: OperationalRequest) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Edit operational requests', 'Editor or Super Admin');
      return;
    }
    setSelectedRequestId(null);
    setTemplateSource(null);
    setEditingRequest(req);
    setCreateModalOpen(true);
  };

  // Create new request (Admin direct or Editor Maker-Checker)
  const handleCreateRequest = (payload: CreateRequestPayload) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Create operational requests', 'Editor or Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const newId = generateNextRequestId(state.requests);
    const initialStatus: RequestStatus = payload.submitImmediately ? 'Submitted' : 'Draft';

    const templateNote = payload.clonedFromId
      ? ` (duplicated from template ${payload.clonedFromId})`
      : '';
    const projectNote = payload.projectCode ? ` [Project: ${payload.projectCode}]` : '';
    const assetNote = payload.assetTag ? ` [Asset: ${payload.assetTag}]` : '';
    const budgetNote =
      payload.estimatedCost > 0
        ? ` [Budget: ${payload.currency} ${payload.estimatedCost.toLocaleString()}]`
        : '';

    const reviewerResolution = resolveEffectiveReviewer(defaultReviewerName, state.teamMembers);
    const delegateNote = reviewerResolution.delegatedFromReviewer
      ? ` (Auto-delegated from ${reviewerResolution.delegatedFromReviewer} OOO to ${reviewerResolution.assignedReviewer})`
      : '';

    const auditEntry = createAuditEvent(
      newId,
      'Created',
      payload.submitImmediately
        ? `Created operational request ${newId}${templateNote}${projectNote}${assetNote}${budgetNote} and submitted directly for QA review.${delegateNote}`
        : `Saved draft operational request ${newId}${templateNote}${projectNote}${assetNote}${budgetNote}.${delegateNote}`,
    );

    const newRequest: OperationalRequest = {
      id: newId,
      title: payload.title,
      category: payload.category,
      department: payload.department,
      submittedBy: currentActor.name,
      submitterId: currentActor.id,
      assignedReviewer: reviewerResolution.assignedReviewer,
      delegatedFromReviewer: reviewerResolution.delegatedFromReviewer,
      priority: payload.priority,
      status: initialStatus,
      dueDate: payload.dueDate,
      createdAt: now,
      updatedAt: now,
      description: payload.description,
      deliverableUrl: sanitizeExternalHttpUrl(payload.deliverableUrl) ?? '',
      projectId: payload.projectId,
      projectCode: payload.projectCode,
      projectName: payload.projectName,
      assetId: payload.assetId,
      assetTag: payload.assetTag,
      assetName: payload.assetName,
      currency: payload.currency,
      estimatedCost: payload.estimatedCost,
      actualSpend: payload.actualSpend,
      checklist: payload.checklist.map((item, idx) => ({
        id: `chk-${newId}-${idx + 1}`,
        label: item.label,
        mandatory: item.mandatory,
        checked: false,
      })),
      auditTrail: [auditEntry],
    };

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'create',
        targetId: newId,
        itemLabel: `${newId} · ${payload.title}`,
        summary: `Create operational request "${payload.title}" (${payload.department}, Priority: ${payload.priority}, Status: ${initialStatus})`,
        diffs: [
          { field: 'Title', before: '— (New Request)', after: payload.title },
          { field: 'Department', before: '—', after: payload.department },
          { field: 'Category', before: '—', after: payload.category },
          { field: 'Priority', before: '—', after: payload.priority },
          { field: 'Due Date', before: '—', after: payload.dueDate },
          ...(payload.estimatedCost > 0
            ? [
                {
                  field: 'Estimated Budget',
                  before: '—',
                  after: formatCurrency(payload.estimatedCost, payload.currency),
                },
              ]
            : []),
        ],
        payload: {
          op: 'request_create',
          request: newRequest,
        },
      });
      setCreateModalOpen(false);
      setTemplateSource(null);
      setEditingRequest(null);
      setActiveSection('requests');
      return;
    }

    const reviewerMember = state.teamMembers.find(
      (m) => m.name.trim().toLowerCase() === reviewerResolution.assignedReviewer.trim().toLowerCase(),
    );

    const notification: AppNotification | null =
      payload.submitImmediately || reviewerMember
        ? {
            id: `notif-${Date.now()}`,
            title: payload.submitImmediately
              ? `Task Assigned & Submitted: ${newId}`
              : `Draft Task Assigned: ${newId}`,
            message: `${currentActor.name} created ${newId} ("${payload.title}") assigned to ${reviewerResolution.assignedReviewer || 'Operations QA'}.`,
            timestamp: now,
            read: false,
            requestId: newId,
            targetSection: 'requests',
            recipientEmail: reviewerMember?.email,
            recipientRole: reviewerMember ? undefined : 'Admin',
            actorEmail: currentActor.email,
            category: 'task',
            severity: payload.priority === 'Urgent' ? 'warning' : 'info',
          }
        : null;

    const linkedUpdatedAsset: CompanyAsset | undefined = payload.assetId
      ? state.assets.find((ast) => ast.id === payload.assetId || ast.tag === payload.assetTag)
      : undefined;

    const updatedAssetWithHistory: CompanyAsset | undefined = linkedUpdatedAsset
      ? {
          ...linkedUpdatedAsset,
          updatedAt: now,
          history: [
            {
              id: `ah-req-${Date.now()}`,
              timestamp: now,
              actorName: currentActor.name,
              eventType: 'Request Linked',
              details: `Linked to ${payload.category} ${newId} ("${payload.title}") — Status: ${initialStatus}.`,
              requestId: newId,
            },
            ...linkedUpdatedAsset.history,
          ],
        }
      : undefined;

    setState((prev) => ({
      ...prev,
      requests: [newRequest, ...prev.requests],
      assets: updatedAssetWithHistory
        ? prev.assets.map((ast) =>
            ast.id === updatedAssetWithHistory.id ? updatedAssetWithHistory : ast,
          )
        : prev.assets,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: notification ? [notification, ...prev.notifications] : prev.notifications,
    }));

    void Promise.all([
      dataService.requests.create(newRequest, auditEntry, notification),
      notification ? dataService.notifications.create(notification) : Promise.resolve(),
      updatedAssetWithHistory
        ? dataService.assets.upsert(updatedAssetWithHistory)
        : Promise.resolve(),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    setCreateModalOpen(false);
    setTemplateSource(null);
    setEditingRequest(null);
    setActiveSection('requests');
    setSelectedRequestId(newId);
    pushToast(
      payload.submitImmediately ? `Submitted ${newId}` : `Saved Draft ${newId}`,
      payload.title,
      'success',
    );
  };

  // Edit existing operational request (Admin direct or Editor Maker-Checker)
  const handleEditRequest = (requestId: string, payload: CreateRequestPayload) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Edit operational requests', 'Editor or Super Admin');
      return;
    }
    const target = state.requests.find((r) => r.id === requestId);
    if (!target) return;

    const nextChecklist = payload.checklist.map((item, idx) => {
      const existing = target.checklist.find(
        (c) => c.label.trim().toLowerCase() === item.label.trim().toLowerCase(),
      );
      return (
        existing ?? {
          id: `chk-${requestId}-${Date.now()}-${idx + 1}`,
          label: item.label,
          mandatory: item.mandatory,
          checked: false,
        }
      );
    });

    const diffs: PendingEditorChangeDiff[] = [];
    if (target.title !== payload.title) {
      diffs.push({ field: 'Title', before: target.title, after: payload.title });
    }
    if (target.category !== payload.category) {
      diffs.push({ field: 'Category', before: target.category, after: payload.category });
    }
    if (target.department !== payload.department) {
      diffs.push({ field: 'Department', before: target.department, after: payload.department });
    }
    if (target.priority !== payload.priority) {
      diffs.push({ field: 'Priority', before: target.priority, after: payload.priority });
    }
    if (target.dueDate !== payload.dueDate) {
      diffs.push({ field: 'Due Date', before: target.dueDate, after: payload.dueDate });
    }
    if (target.description !== payload.description) {
      diffs.push({
        field: 'Description',
        before: target.description.slice(0, 80) || '—',
        after: payload.description.slice(0, 80) || '—',
      });
    }
    if ((target.deliverableUrl || '') !== (payload.deliverableUrl || '')) {
      diffs.push({
        field: 'Deliverable URL',
        before: target.deliverableUrl || '—',
        after: payload.deliverableUrl || '—',
      });
    }
    if ((target.projectCode || '') !== (payload.projectCode || '')) {
      diffs.push({
        field: 'Linked Project',
        before: target.projectCode || 'None',
        after: payload.projectCode || 'None',
      });
    }
    if ((target.assetTag || '') !== (payload.assetTag || '')) {
      diffs.push({
        field: 'Linked Asset',
        before: target.assetTag || 'None',
        after: payload.assetTag || 'None',
      });
    }
    if ((target.currency || 'USD') !== payload.currency) {
      diffs.push({
        field: 'Currency',
        before: target.currency || 'USD',
        after: payload.currency,
      });
    }
    if ((target.estimatedCost ?? 0) !== payload.estimatedCost) {
      diffs.push({
        field: 'Estimated Budget',
        before: formatCurrency(target.estimatedCost ?? 0, target.currency || 'USD'),
        after: formatCurrency(payload.estimatedCost, payload.currency),
      });
    }
    if ((target.actualSpend ?? 0) !== payload.actualSpend) {
      diffs.push({
        field: 'Actual Spend',
        before: formatCurrency(target.actualSpend ?? 0, target.currency || 'USD'),
        after: formatCurrency(payload.actualSpend, payload.currency),
      });
    }
    const prevChecklistSig = target.checklist.map((c) => `${c.label}:${c.mandatory}`).join('|');
    const nextChecklistSig = nextChecklist.map((c) => `${c.label}:${c.mandatory}`).join('|');
    if (prevChecklistSig !== nextChecklistSig) {
      diffs.push({
        field: 'QA Checklist Gates',
        before: `${target.checklist.length} gates`,
        after: `${nextChecklist.length} gates`,
      });
    }

    if (diffs.length === 0) {
      setCreateModalOpen(false);
      setEditingRequest(null);
      pushToast('No Changes Detected', `${requestId} details remain unchanged.`, 'info');
      return;
    }

    const patch = {
      title: payload.title,
      category: payload.category,
      department: payload.department,
      priority: payload.priority,
      dueDate: payload.dueDate,
      description: payload.description,
      deliverableUrl: sanitizeExternalHttpUrl(payload.deliverableUrl) ?? '',
      projectId: payload.projectId,
      projectCode: payload.projectCode,
      projectName: payload.projectName,
      assetId: payload.assetId,
      assetTag: payload.assetTag,
      assetName: payload.assetName,
      currency: payload.currency,
      estimatedCost: payload.estimatedCost,
      actualSpend: payload.actualSpend,
      checklist: nextChecklist,
    };

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'update',
        targetId: requestId,
        itemLabel: `${requestId} · ${target.title}`,
        summary: `Edit ${requestId} (${diffs.map((d) => d.field).join(', ')})`,
        diffs,
        payload: {
          op: 'request_update',
          requestId,
          patch,
        },
      });
      setCreateModalOpen(false);
      setEditingRequest(null);
      return;
    }

    const now = new Date().toISOString();
    const auditEntry = createAuditEvent(
      requestId,
      'Comment Added',
      `Updated request ${requestId} fields (${diffs.map((d) => d.field).join(', ')}).`,
    );
    const updatedRequest: OperationalRequest = {
      ...target,
      ...patch,
      updatedAt: now,
      auditTrail: [...target.auditTrail, auditEntry],
    };

    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) => (r.id === requestId ? updatedRequest : r)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.requests
      .updateContent(updatedRequest, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    setCreateModalOpen(false);
    setEditingRequest(null);
    setSelectedRequestId(requestId);
    pushToast(`Updated ${requestId}`, `Saved ${diffs.length} field update(s).`, 'success');
  };

  // Delete operational request
  const handleDeleteRequest = (requestId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Delete operational requests', 'Editor or Super Admin');
      return;
    }
    const target = state.requests.find((r) => r.id === requestId);
    if (!target) return;

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'delete',
        targetId: requestId,
        itemLabel: `${requestId} · ${target.title}`,
        summary: `Delete operational request ${requestId} ("${target.title}")`,
        diffs: [
          {
            field: 'Record Status',
            before: `${target.status} (${target.department})`,
            after: 'Delete Requested',
          },
        ],
        payload: {
          op: 'request_delete',
          requestId,
        },
      });
      if (selectedRequestId === requestId) {
        setSelectedRequestId(null);
      }
      return;
    }

    const auditEntry = createAuditEvent(
      requestId,
      'Task Deleted',
      `Deleted operational request ${requestId} ("${target.title}", Department: ${target.department}, Status: ${target.status}).`,
    );

    setState((prev) => ({
      ...prev,
      requests: prev.requests.filter((r) => r.id !== requestId),
      subtasks: prev.subtasks.filter((st) => st.requestId !== requestId),
      taskComments: prev.taskComments.filter((cmt) => cmt.requestId !== requestId),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    if (selectedRequestId === requestId) {
      setSelectedRequestId(null);
    }

    void dataService.requests
      .remove(requestId, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(`Deleted ${requestId}`, `"${target.title}" removed from queue.`, 'info');
  };

  // Toggle QA checklist item
  const handleToggleChecklistItem = (requestId: string, itemId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Verify QA checklist gates', 'Editor or Super Admin');
      return;
    }
    const target = state.requests.find((r) => r.id === requestId);
    if (!target) return;
    const item = target.checklist.find((c) => c.id === itemId);
    if (!item) return;

    const toggledLabel = item.label;
    const nextChecked = !item.checked;

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'update',
        targetId: requestId,
        itemLabel: `${requestId} · QA Gate`,
        summary: `${nextChecked ? 'Verify' : 'Uncheck'} QA gate "${toggledLabel}" on ${requestId}`,
        diffs: [
          {
            field: `QA Gate: ${toggledLabel}`,
            before: item.checked ? 'Verified' : 'Unchecked',
            after: nextChecked ? 'Verified' : 'Unchecked',
          },
        ],
        payload: {
          op: 'request_toggle_checklist',
          requestId,
          itemId,
          nextChecked,
          label: toggledLabel,
        },
      });
      return;
    }

    const now = new Date().toISOString();
    const verifier = getActorForRole(state.activeRole, state.teamMembers);

    const updatedChecklist = target.checklist.map((chk) =>
      chk.id === itemId
        ? {
            ...chk,
            checked: nextChecked,
            verifiedBy: nextChecked ? verifier.name : undefined,
            verifiedAt: nextChecked ? now : undefined,
          }
        : chk,
    );

    const auditEntry = createAuditEvent(
      requestId,
      'Checklist Updated',
      `${nextChecked ? 'Verified' : 'Unchecked'} QA gate: "${toggledLabel}"`,
      state.activeRole,
      state.teamMembers,
    );

    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((req) =>
        req.id === requestId
          ? {
              ...req,
              updatedAt: now,
              checklist: updatedChecklist,
              auditTrail: [...req.auditTrail, auditEntry],
            }
          : req,
      ),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.checklists
      .updateRequestChecklist(requestId, updatedChecklist, now, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      nextChecked ? 'QA Gate Verified' : 'QA Gate Unchecked',
      toggledLabel,
      nextChecked ? 'success' : 'info',
    );
  };

  // Stage 1 Editor / QA Sign-Off for Two-Tier Escalated Approval Chain
  const handleStage1SignOff = (requestId: string, comment?: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'approve_requests')) {
      denyPermission('Complete Stage 1 QA approval sign-off', 'Super Admin');
      return;
    }
    const target = state.requests.find((r) => r.id === requestId);
    if (!target) return;
    const actor = getActorForRole(state.activeRole, state.teamMembers);
    const now = new Date().toISOString();

    const stage1SignOff: ApprovalStageSignOff = {
      actorName: actor.name,
      actorRole: actor.role,
      signOffTitle: actor.signOffTitle || actor.title,
      timestamp: now,
    };

    const detailText = comment
      ? `Stage 1 Approved (Manager / QA Review) by ${actor.name}. Awaiting Executive / Admin Stage 2 Final Sign-Off. Remarks: ${comment}`
      : `Stage 1 Approved (Manager / QA Review) by ${actor.name}. Routed to Executive / Admin for Stage 2 Final Sign-Off.`;

    const auditEntry = createAuditEvent(requestId, 'Status Changed', detailText, state.activeRole);
    const notification: AppNotification = {
      id: `notif-s1-${Date.now()}`,
      title: `${requestId} Stage 1 Approved`,
      message: `${actor.name} completed QA Stage 1 review. Awaiting Executive / Admin final sign-off.`,
      timestamp: now,
      read: false,
      requestId,
      severity: 'info',
    };

    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((req) =>
        req.id === requestId
          ? {
              ...req,
              status: 'Under QA Review',
              updatedAt: now,
              stage1Approval: stage1SignOff,
              auditTrail: [...req.auditTrail, auditEntry],
            }
          : req,
      ),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notification, ...prev.notifications],
    }));

    dataService.requests.updateMetaSync(requestId, { stage1Approval: stage1SignOff });
    void dataService.requests
      .updateStatus(requestId, 'Under QA Review', undefined, now, auditEntry, notification)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Stage 1 Signed Off · ${requestId}`,
      'Routed to Executive / Admin for Stage 2 final approval.',
      'info',
    );
  };

  // Update Cost-Center Actual Spend on an individual request
  const handleUpdateRequestFinancials = (requestId: string, actualSpend: number) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Update cost-center spend', 'Editor or Super Admin');
      return;
    }
    const target = state.requests.find((r) => r.id === requestId);
    if (!target) return;
    const cur = target.currency || 'USD';

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'update',
        targetId: requestId,
        itemLabel: `${requestId} · Financials`,
        summary: `Update actual spend on ${requestId} to ${formatCurrency(actualSpend, cur)}`,
        diffs: [
          {
            field: 'Actual Spend',
            before: formatCurrency(target.actualSpend ?? 0, cur),
            after: formatCurrency(actualSpend, cur),
          },
        ],
        payload: {
          op: 'request_update_financials',
          requestId,
          actualSpend,
        },
      });
      return;
    }

    const now = new Date().toISOString();
    const auditEntry = createAuditEvent(
      requestId,
      'Comment Added',
      `Updated cost-center actual spend on ${requestId} to ${formatCurrency(actualSpend, cur)} (Estimated Budget: ${formatCurrency(target.estimatedCost ?? 0, cur)}).`,
      state.activeRole,
    );

    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((req) =>
        req.id === requestId
          ? {
              ...req,
              actualSpend,
              updatedAt: now,
              auditTrail: [...req.auditTrail, auditEntry],
            }
          : req,
      ),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    dataService.requests.updateMetaSync(requestId, { actualSpend });
    void Promise.all([
      dataService.auditLogs.append(auditEntry),
      dataService.requests.syncMetaCloud(requestId, { actualSpend }, currentUser.name),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Actual Spend Updated · ${requestId}`,
      `Recorded ${formatCurrency(actualSpend, cur)}.`,
      'success',
    );
  };

  // Transition request workflow status
  const handleTransitionStatus = (
    requestId: string,
    nextStatus: RequestStatus,
    comment?: string,
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'approve_requests')) {
      denyPermission('Approve, reject, or transition workflow status', 'Super Admin');
      return;
    }
    const targetBefore = state.requests.find((r) => r.id === requestId);
    if (!targetBefore) return;

    const cleanComment = comment?.trim() || undefined;
    if (nextStatus === 'Rejected' && (!cleanComment || cleanComment.length < 3)) {
      pushToast(
        'Rejection Reason Required',
        `Please enter a clear rejection reason (at least 3 characters) before rejecting ${requestId}.`,
        'warning',
      );
      return;
    }

    const thresholdUsd = branding.approvalBudgetThresholdUsd ?? 5000;
    const isTwoTier = requiresTwoTierApproval(targetBefore, thresholdUsd);

    if (nextStatus === 'Approved' && isTwoTier) {
      if (!targetBefore.stage1Approval) {
        pushToast(
          'Two-Tier Approval Enforced',
          `Complete Stage 1 (Manager / QA Review) before granting final approval on ${requestId}.`,
          'warning',
        );
        return;
      }
      if (currentUser.role !== 'Admin') {
        pushToast(
          'Admin Sign-Off Required',
          `Stage 2 Executive Final Sign-Off on ${requestId} requires an Admin account.`,
          'warning',
        );
        return;
      }
    }

    const now = new Date().toISOString();
    const actor = getActorForRole(state.activeRole, state.teamMembers);
    const stage2SignOff: ApprovalStageSignOff | undefined =
      nextStatus === 'Approved' && isTwoTier
        ? {
            actorName: actor.name,
            actorRole: actor.role,
            signOffTitle: actor.signOffTitle || actor.title,
            timestamp: now,
          }
        : undefined;
    const shouldClearStages =
      nextStatus === 'Revision Required' || nextStatus === 'Submitted' || nextStatus === 'Draft';

    const detailText =
      nextStatus === 'Rejected'
        ? `Rejected from ${targetBefore.status} by ${actor.name} (${actor.email}). Rejection Reason: ${cleanComment}`
        : nextStatus === 'Approved' && isTwoTier
          ? `Stage 2 Executive Final Sign-Off & Approved from ${targetBefore.status} by ${actor.name}.${cleanComment ? ` Remarks: ${cleanComment}` : ''}`
          : cleanComment
            ? `Transitioned status from ${targetBefore.status} to ${nextStatus} by ${actor.name}. Remarks: ${cleanComment}`
            : `Transitioned status from ${targetBefore.status} to ${nextStatus} by ${actor.name}.`;

    const syncAudit = createAuditEvent(requestId, 'Status Changed', detailText, state.activeRole);

    const submitterMember = state.teamMembers.find(
      (m) =>
        m.id === targetBefore.submitterId ||
        m.name.trim().toLowerCase() === targetBefore.submittedBy.trim().toLowerCase(),
    );

    const statusNotifId = `notif-${Date.now()}`;
    const statusNotifSeverity: AppNotification['severity'] =
      nextStatus === 'Approved'
        ? 'success'
        : nextStatus === 'Revision Required'
          ? 'warning'
          : nextStatus === 'Rejected'
            ? 'danger'
            : 'info';

    const syncNotif: AppNotification = {
      id: statusNotifId,
      title:
        nextStatus === 'Approved'
          ? `Task Completed: ${requestId}`
          : nextStatus === 'Rejected'
            ? `Request Rejected: ${requestId}`
            : `${requestId} marked ${nextStatus}`,
      message:
        nextStatus === 'Rejected'
          ? `Rejected by ${actor.name} — Reason: ${cleanComment}`
          : cleanComment
            ? `${actor.name}: ${cleanComment}`
            : `${actor.name} moved ${requestId} ("${targetBefore.title}") to ${nextStatus}.`,
      timestamp: now,
      read: false,
      requestId,
      targetSection: 'requests',
      recipientEmail: submitterMember?.email,
      actorEmail: actor.email,
      category: 'task',
      severity: statusNotifSeverity,
    };

    setState((prev) => {
      const target = prev.requests.find((r) => r.id === requestId);
      if (!target) return prev;

      const updatedRequests = prev.requests.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          status: nextStatus,
          updatedAt: now,
          stage1Approval: shouldClearStages ? undefined : req.stage1Approval,
          stage2Approval: shouldClearStages
            ? undefined
            : stage2SignOff ?? req.stage2Approval,
          revisionReason:
            nextStatus === 'Revision Required'
              ? cleanComment
              : nextStatus === 'Submitted' || nextStatus === 'Approved'
                ? undefined
                : req.revisionReason,
          rejectionReason:
            nextStatus === 'Rejected'
              ? cleanComment
              : nextStatus === 'Submitted' || nextStatus === 'Approved' || nextStatus === 'Under QA Review'
                ? undefined
                : req.rejectionReason,
          reviewedBy:
            nextStatus === 'Approved' || nextStatus === 'Rejected' || nextStatus === 'Under QA Review'
              ? actor.name
              : req.reviewedBy,
          reviewedAt:
            nextStatus === 'Approved' || nextStatus === 'Rejected' || nextStatus === 'Under QA Review'
              ? now
              : req.reviewedAt,
          auditTrail: [...req.auditTrail, syncAudit],
        };
      });

      const shouldLogAssetApproval =
        nextStatus === 'Approved' && Boolean(target.assetId || target.assetTag);

      const updatedAssets = shouldLogAssetApproval
        ? prev.assets.map((ast) => {
            if (ast.id !== target.assetId && ast.tag !== target.assetTag) return ast;
            const historyEntry: AssetHistoryEntry = {
              id: `ah-app-${Date.now()}`,
              timestamp: now,
              actorName: actor.name,
              eventType: 'Request Approved',
              details: `Approved ${target.category} ${requestId} ("${target.title}") for ${target.submittedBy}${cleanComment ? ` — Remarks: ${cleanComment}` : '.'}`,
              requestId,
            };
            return {
              ...ast,
              updatedAt: now,
              history: [historyEntry, ...ast.history],
            };
          })
        : prev.assets;

      return {
        ...prev,
        requests: updatedRequests,
        assets: updatedAssets,
        globalAuditLogs: [syncAudit, ...prev.globalAuditLogs],
        notifications: [syncNotif, ...prev.notifications],
      };
    });

    if (shouldClearStages) {
      dataService.requests.updateMetaSync(requestId, {
        stage1Approval: null,
        stage2Approval: null,
      });
    } else if (stage2SignOff) {
      dataService.requests.updateMetaSync(requestId, {
        stage2Approval: stage2SignOff,
      });
    }

    const approvedLinkedAssetBefore =
      nextStatus === 'Approved' && (targetBefore.assetId || targetBefore.assetTag)
        ? state.assets.find(
            (ast) => ast.id === targetBefore.assetId || ast.tag === targetBefore.assetTag,
          )
        : undefined;
    const approvedLinkedAssetNext: CompanyAsset | undefined = approvedLinkedAssetBefore
      ? {
          ...approvedLinkedAssetBefore,
          updatedAt: now,
          history: [
            {
              id: `ah-app-${Date.now()}`,
              timestamp: now,
              actorName: actor.name,
              eventType: 'Request Approved',
              details: `Approved ${targetBefore.category} ${requestId} ("${targetBefore.title}") for ${targetBefore.submittedBy}${cleanComment ? ` — Remarks: ${cleanComment}` : '.'}`,
              requestId,
            },
            ...approvedLinkedAssetBefore.history,
          ],
        }
      : undefined;

    void Promise.all([
      dataService.requests.updateStatus(
        requestId,
        nextStatus,
        nextStatus === 'Revision Required' || nextStatus === 'Rejected' ? cleanComment : undefined,
        now,
        syncAudit,
        syncNotif,
      ),
      dataService.notifications.create(syncNotif),
      approvedLinkedAssetNext
        ? dataService.assets.upsert(approvedLinkedAssetNext)
        : Promise.resolve(),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    const toastVariant: ToastMessage['variant'] =
      nextStatus === 'Approved'
        ? 'success'
        : nextStatus === 'Rejected'
          ? 'error'
          : nextStatus === 'Revision Required'
            ? 'warning'
            : 'info';

    pushToast(`${requestId} → ${nextStatus}`, cleanComment || 'Workflow state updated and logged.', toastVariant);
  };

  // Add comment to audit trail
  const handleAddComment = (requestId: string, comment: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Add audit notes', 'Editor or Super Admin');
      return;
    }
    if (currentUser.role === 'Editor') {
      const target = state.requests.find((r) => r.id === requestId);
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'update',
        targetId: requestId,
        itemLabel: `${requestId} · Audit Note`,
        summary: `Add audit note to ${requestId}: "${comment.slice(0, 80)}${comment.length > 80 ? '...' : ''}"`,
        diffs: [{ field: 'Audit Trail Note', before: '—', after: comment }],
        payload: {
          op: 'request_add_comment',
          requestId,
          comment,
        },
      });
      if (target) return;
      return;
    }
    const now = new Date().toISOString();
    setState((prev) => {
      const auditEntry = createAuditEvent(
        requestId,
        'Comment Added',
        comment,
        prev.activeRole,
      );
      return {
        ...prev,
        requests: prev.requests.map((req) =>
          req.id === requestId
            ? { ...req, updatedAt: now, auditTrail: [...req.auditTrail, auditEntry] }
            : req,
        ),
        globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      };
    });
    const syncAudit = createAuditEvent(requestId, 'Comment Added', comment, state.activeRole);
    void dataService.auditLogs
      .append(syncAudit)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Audit Note Recorded', `Comment added to ${requestId}`, 'info');
  };

  // Escalate high-priority or overdue request to Admin
  const handleEscalateRequest = (requestId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'approve_requests')) {
      denyPermission('Escalate operational requests', 'Super Admin');
      return;
    }
    const target = state.requests.find((r) => r.id === requestId);
    if (!target) return;

    const now = new Date().toISOString();
    const actor = getActorForRole(state.activeRole, state.teamMembers);
    const auditEntry = createAuditEvent(
      requestId,
      'Status Changed',
      `Escalated ${requestId} to System Admin by ${actor.name} (${actor.role}). Priority elevated from ${target.priority} to Urgent for immediate SLA resolution.`,
      state.activeRole,
      state.teamMembers,
    );

    const escalationNotification: AppNotification = {
      id: `notif-esc-${Date.now()}`,
      title: `SLA Escalation: ${requestId}`,
      message: `${actor.name} escalated "${target.title}" to Admin (Priority: Urgent, Due: ${target.dueDate}).`,
      timestamp: now,
      read: false,
      requestId,
      severity: 'danger',
    };

    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((req) =>
        req.id === requestId
          ? {
              ...req,
              priority: 'Urgent',
              updatedAt: now,
              auditTrail: [...req.auditTrail, auditEntry],
            }
          : req,
      ),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [escalationNotification, ...prev.notifications],
    }));

    void dataService.requests
      .escalateToAdmin(requestId, now, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Escalated ${requestId} to Admin`,
      'Priority set to Urgent, audit event logged, and high-priority alert dispatched.',
      'warning',
    );
  };

  // Projects & Clients Directory Handlers
  const handleCreateProject = (
    projectInput: Omit<CompanyProject, 'id' | 'updatedAt'>,
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_projects')) {
      denyPermission('Create project or client record', 'Editor or Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const newProject: CompanyProject = {
      ...projectInput,
      id: `prj-${Date.now()}`,
      updatedAt: now,
    };

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'projects',
        moduleLabel: 'Projects & Clients',
        action: 'create',
        targetId: newProject.id,
        itemLabel: `${newProject.code} · ${newProject.name}`,
        summary: `Register ${newProject.type} ${newProject.code} ("${newProject.name}")`,
        diffs: [
          { field: 'Project Code', before: '— (New Project)', after: newProject.code },
          { field: 'Name', before: '—', after: newProject.name },
          { field: 'Department', before: '—', after: newProject.department },
          { field: 'Lead Manager', before: '—', after: newProject.leadManager },
          {
            field: 'Estimated Budget',
            before: '—',
            after: formatCurrency(newProject.estimatedBudget, newProject.currency),
          },
        ],
        payload: {
          op: 'project_create',
          project: newProject,
        },
      });
      return;
    }

    const auditEntry = createAuditEvent(
      'PRJ-DIRECTORY',
      'Team Updated',
      `Registered ${newProject.type} ${newProject.code} ("${newProject.name}", Lead: ${newProject.leadManager}, Budget: ${newProject.budgetHours}h).`,
    );
    setState((prev) => ({
      ...prev,
      projects: [newProject, ...prev.projects],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.projects
      .upsert(newProject, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `Registered ${newProject.code}`,
      `${newProject.name} added to Projects & Clients directory.`,
      'success',
    );
  };

  const handleUpdateProject = (
    projectId: string,
    patch: Partial<Omit<CompanyProject, 'id' | 'updatedAt'>>,
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_projects')) {
      denyPermission('Update project record', 'Editor or Super Admin');
      return;
    }
    const target =
      state.projects.find((p) => p.id === projectId) ??
      CORPORATE_20_PROJECTS.find((p) => p.id === projectId);
    if (!target) return;

    if (currentUser.role === 'Editor') {
      const diffs: PendingEditorChangeDiff[] = [];
      if (patch.name !== undefined && patch.name !== target.name) {
        diffs.push({ field: 'Project Name', before: target.name, after: patch.name });
      }
      if (patch.status !== undefined && patch.status !== target.status) {
        diffs.push({ field: 'Status', before: target.status, after: patch.status });
      }
      if (patch.leadManager !== undefined && patch.leadManager !== target.leadManager) {
        diffs.push({ field: 'Lead Manager', before: target.leadManager, after: patch.leadManager });
      }
      if (patch.department !== undefined && patch.department !== target.department) {
        diffs.push({ field: 'Department', before: target.department, after: patch.department });
      }
      if (patch.budgetHours !== undefined && patch.budgetHours !== target.budgetHours) {
        diffs.push({
          field: 'Budget Hours',
          before: `${target.budgetHours}h`,
          after: `${patch.budgetHours}h`,
        });
      }
      if (patch.estimatedBudget !== undefined && patch.estimatedBudget !== target.estimatedBudget) {
        diffs.push({
          field: 'Estimated Budget',
          before: formatCurrency(target.estimatedBudget, target.currency),
          after: formatCurrency(patch.estimatedBudget, patch.currency ?? target.currency),
        });
      }
      if (patch.actualSpend !== undefined && patch.actualSpend !== target.actualSpend) {
        diffs.push({
          field: 'Actual Spend',
          before: formatCurrency(target.actualSpend, target.currency),
          after: formatCurrency(patch.actualSpend, patch.currency ?? target.currency),
        });
      }
      if (diffs.length === 0) {
        diffs.push({ field: 'Project Record', before: target.status, after: patch.status ?? target.status });
      }
      submitEditorChangeProposal({
        module: 'projects',
        moduleLabel: 'Projects & Clients',
        action: 'update',
        targetId: projectId,
        itemLabel: `${target.code} · ${target.name}`,
        summary: `Update project ${target.code} (${diffs.map((d) => d.field).join(', ')})`,
        diffs,
        payload: {
          op: 'project_update',
          projectId,
          patch,
        },
      });
      return;
    }

    const now = new Date().toISOString();
    const updatedProject: CompanyProject = {
      ...target,
      ...patch,
      updatedAt: now,
    };
    const auditEntry = createAuditEvent(
      'PRJ-DIRECTORY',
      'Team Updated',
      `Updated project ${updatedProject.code} ("${updatedProject.name}") — Status: ${updatedProject.status}, Lead: ${updatedProject.leadManager}, Budget: ${updatedProject.budgetHours}h.`,
    );
    setState((prev) => ({
      ...prev,
      projects: prev.projects.some((p) => p.id === projectId)
        ? prev.projects.map((p) => (p.id === projectId ? updatedProject : p))
        : [updatedProject, ...prev.projects],
      requests: prev.requests.map((r) =>
        r.projectId === projectId
          ? {
              ...r,
              projectCode: updatedProject.code,
              projectName: updatedProject.name,
            }
          : r,
      ),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.projects
      .upsert(updatedProject, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `Updated ${updatedProject.code}`,
      `${updatedProject.name} (${updatedProject.status}).`,
      'success',
    );
  };

  const handleDeleteProject = (projectId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_projects')) {
      denyPermission('Delete project record', 'Editor or Super Admin');
      return;
    }
    const target = state.projects.find((p) => p.id === projectId);
    if (!target) return;

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'projects',
        moduleLabel: 'Projects & Clients',
        action: 'delete',
        targetId: projectId,
        itemLabel: `${target.code} · ${target.name}`,
        summary: `Delete project ${target.code} ("${target.name}")`,
        diffs: [
          {
            field: 'Project Status',
            before: `${target.status} (${target.department})`,
            after: 'Delete Requested',
          },
        ],
        payload: {
          op: 'project_delete',
          projectId,
        },
      });
      return;
    }

    const auditEntry = createAuditEvent(
      'PRJ-DIRECTORY',
      'Team Updated',
      `Removed ${target.code} ("${target.name}") from Projects & Clients directory.`,
    );
    setState((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== projectId),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.projects
      .remove(projectId, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(`Removed ${target.code}`, `${target.name} removed from directory.`, 'info');
  };

  // Assets & Inventory Management Handlers
  const handleRegisterAsset = (
    assetInput: Omit<CompanyAsset, 'id' | 'updatedAt' | 'history'>,
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_assets')) {
      denyPermission('Register inventory asset', 'Editor or Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const actor = getActorForRole(state.activeRole, state.teamMembers);
    const initialHistory: AssetHistoryEntry = {
      id: `ah-reg-${Date.now()}`,
      timestamp: now,
      actorName: actor.name,
      eventType: 'Registered',
      details: `Registered ${assetInput.category} asset ${assetInput.tag} ("${assetInput.name}") as ${assetInput.status} (${assetInput.condition}).`,
    };
    const newAsset: CompanyAsset = {
      ...assetInput,
      id: `ast-${Date.now()}`,
      updatedAt: now,
      history: [initialHistory],
    };

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'assets',
        moduleLabel: 'Assets & Inventory',
        action: 'create',
        targetId: newAsset.id,
        itemLabel: `${newAsset.tag} · ${newAsset.name}`,
        summary: `Register asset ${newAsset.tag} ("${newAsset.name}", ${newAsset.category})`,
        diffs: [
          { field: 'Asset Tag', before: '— (New Asset)', after: newAsset.tag },
          { field: 'Name', before: '—', after: newAsset.name },
          { field: 'Category', before: '—', after: newAsset.category },
          { field: 'Assigned To', before: '—', after: newAsset.assignedTo || 'Inventory' },
          { field: 'Status', before: '—', after: `${newAsset.status} (${newAsset.condition})` },
        ],
        payload: {
          op: 'asset_create',
          asset: newAsset,
        },
      });
      return;
    }

    const auditEntry = createAuditEvent(
      newAsset.tag,
      'Team Updated',
      `Registered inventory asset ${newAsset.tag} ("${newAsset.name}", ${newAsset.category}, Status: ${newAsset.status}).`,
    );

    setState((prev) => ({
      ...prev,
      assets: [newAsset, ...prev.assets],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.assets
      .upsert(newAsset, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `Registered ${newAsset.tag}`,
      `${newAsset.name} added to Assets & Inventory registry.`,
      'success',
    );
  };

  const handleTransferAsset = (
    assetId: string,
    payload: {
      assignedTo: string;
      department: Department;
      condition: AssetCondition;
      status: AssetStatus;
      notes?: string;
    },
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_assets')) {
      denyPermission('Transfer asset custody', 'Editor or Super Admin');
      return;
    }
    const target = state.assets.find((a) => a.id === assetId);
    if (!target) return;

    if (currentUser.role === 'Editor') {
      const diffs: PendingEditorChangeDiff[] = [];
      if (target.assignedTo !== payload.assignedTo) {
        diffs.push({ field: 'Custodian', before: target.assignedTo, after: payload.assignedTo });
      }
      if (target.department !== payload.department) {
        diffs.push({ field: 'Department', before: target.department, after: payload.department });
      }
      if (target.status !== payload.status) {
        diffs.push({ field: 'Status', before: target.status, after: payload.status });
      }
      if (target.condition !== payload.condition) {
        diffs.push({ field: 'Condition', before: target.condition, after: payload.condition });
      }
      if (payload.notes) {
        diffs.push({ field: 'Transfer Notes', before: '—', after: payload.notes });
      }
      submitEditorChangeProposal({
        module: 'assets',
        moduleLabel: 'Assets & Inventory',
        action: 'update',
        targetId: assetId,
        itemLabel: `${target.tag} · ${target.name}`,
        summary: `Transfer/update custody for ${target.tag} to ${payload.assignedTo} (${payload.status})`,
        diffs: diffs.length > 0 ? diffs : [{ field: 'Custodian', before: target.assignedTo, after: payload.assignedTo }],
        payload: {
          op: 'asset_transfer',
          assetId,
          patch: payload,
        },
      });
      return;
    }

    const now = new Date().toISOString();
    const actor = getActorForRole(state.activeRole, state.teamMembers);
    const noteSuffix = payload.notes ? ` Note: ${payload.notes}` : '';
    const detailMsg = `Custody updated from "${target.assignedTo}" to "${payload.assignedTo}" (${payload.department}, Status: ${payload.status}, Condition: ${payload.condition}).${noteSuffix}`;

    const historyEntry: AssetHistoryEntry = {
      id: `ah-tx-${Date.now()}`,
      timestamp: now,
      actorName: actor.name,
      eventType: 'Assigned / Transferred',
      details: detailMsg,
    };

    const auditEntry = createAuditEvent(
      target.tag,
      'Team Updated',
      `${target.tag} (${target.name}): ${detailMsg}`,
    );

    const updatedAsset: CompanyAsset = {
      ...target,
      assignedTo: payload.assignedTo,
      department: payload.department,
      condition: payload.condition,
      status: payload.status,
      updatedAt: now,
      history: [historyEntry, ...target.history],
    };

    setState((prev) => ({
      ...prev,
      assets: prev.assets.map((a) => (a.id === assetId ? updatedAsset : a)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.assets
      .upsert(updatedAsset, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `Updated Custody · ${target.tag}`,
      `Assigned to ${payload.assignedTo} (${payload.status}).`,
      'success',
    );
  };

  const handleLogAssetMaintenance = (
    assetId: string,
    payload: {
      condition: AssetCondition;
      status: AssetStatus;
      notes: string;
    },
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_assets')) {
      denyPermission('Log asset maintenance', 'Editor or Super Admin');
      return;
    }
    const target = state.assets.find((a) => a.id === assetId);
    if (!target) return;

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'assets',
        moduleLabel: 'Assets & Inventory',
        action: 'update',
        targetId: assetId,
        itemLabel: `${target.tag} · ${target.name}`,
        summary: `Log maintenance on ${target.tag} (${payload.status}, ${payload.condition})`,
        diffs: [
          { field: 'Status', before: target.status, after: payload.status },
          { field: 'Condition', before: target.condition, after: payload.condition },
          { field: 'Maintenance Notes', before: '—', after: payload.notes },
        ],
        payload: {
          op: 'asset_maintenance',
          assetId,
          patch: payload,
        },
      });
      return;
    }

    const now = new Date().toISOString();
    const actor = getActorForRole(state.activeRole, state.teamMembers);
    const detailMsg = `Maintenance log (${payload.status} · Condition: ${payload.condition}): ${payload.notes}`;

    const historyEntry: AssetHistoryEntry = {
      id: `ah-mnt-${Date.now()}`,
      timestamp: now,
      actorName: actor.name,
      eventType: 'Maintenance Logged',
      details: detailMsg,
    };

    const auditEntry = createAuditEvent(
      target.tag,
      'Team Updated',
      `${target.tag} (${target.name}): ${detailMsg}`,
    );

    const updatedAsset: CompanyAsset = {
      ...target,
      condition: payload.condition,
      status: payload.status,
      updatedAt: now,
      history: [historyEntry, ...target.history],
    };

    setState((prev) => ({
      ...prev,
      assets: prev.assets.map((a) => (a.id === assetId ? updatedAsset : a)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.assets
      .upsert(updatedAsset, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `Maintenance Logged · ${target.tag}`,
      `${payload.status} (${payload.condition})`,
      payload.status === 'Under Maintenance' ? 'warning' : 'success',
    );
  };

  // Corporate SOP & Knowledge Vault Handlers
  const handlePublishSop = (
    sopInput: Omit<SopDocument, 'id' | 'acknowledgments' | 'updatedAt'>,
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'publish_sops')) {
      denyPermission('Publish SOP or policy document', 'Editor or Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const newSop: SopDocument = {
      ...sopInput,
      id: `sop-${Date.now()}`,
      acknowledgments: [],
      workflowStatus: sopInput.workflowStatus ?? (currentUser.role === 'Admin' ? 'Approved' : 'Submitted'),
      reviewedBy: currentUser.role === 'Admin' ? currentUser.name : sopInput.reviewedBy,
      reviewedAt: currentUser.role === 'Admin' ? now : sopInput.reviewedAt,
      updatedAt: now,
    };

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'sops',
        moduleLabel: 'SOP & Policy Vault',
        action: 'create',
        targetId: newSop.id,
        itemLabel: `${newSop.code} · ${newSop.title}`,
        summary: `Publish ${newSop.category} ${newSop.code} ${newSop.version} ("${newSop.title}")`,
        diffs: [
          { field: 'SOP Code', before: '— (New Policy)', after: `${newSop.code} (${newSop.version})` },
          { field: 'Title', before: '—', after: newSop.title },
          { field: 'Department', before: '—', after: newSop.department },
          { field: 'Mandatory Read', before: '—', after: newSop.mandatoryRead ? 'Yes' : 'No' },
        ],
        payload: {
          op: 'sop_create',
          sop: newSop,
        },
      });
      return;
    }

    const auditEntry = createAuditEvent(
      newSop.code,
      'Team Updated',
      `Published ${newSop.category} ${newSop.code} ${newSop.version} ("${newSop.title}", Dept: ${newSop.department}, Mandatory: ${newSop.mandatoryRead ? 'Yes' : 'No'}).`,
    );

    setState((prev) => ({
      ...prev,
      sops: [newSop, ...prev.sops],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.sops
      .upsert(newSop, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `Published ${newSop.code}`,
      `${newSop.title} (${newSop.version}) added to Knowledge Vault.`,
      'success',
    );
  };

  const handleToggleSopMandatory = (sopId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'publish_sops')) {
      denyPermission('Update SOP compliance policy', 'Editor or Super Admin');
      return;
    }
    const target = state.sops.find((s) => s.id === sopId);
    if (!target) return;
    const nextMandatory = !target.mandatoryRead;

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'sops',
        moduleLabel: 'SOP & Policy Vault',
        action: 'update',
        targetId: sopId,
        itemLabel: `${target.code} · ${target.title}`,
        summary: `Set ${target.code} read policy to ${nextMandatory ? 'Mandatory Read' : 'Optional Reference'}`,
        diffs: [
          {
            field: 'Mandatory Read',
            before: target.mandatoryRead ? 'Mandatory Read' : 'Optional Reference',
            after: nextMandatory ? 'Mandatory Read' : 'Optional Reference',
          },
        ],
        payload: {
          op: 'sop_toggle_mandatory',
          sopId,
          nextMandatory,
        },
      });
      return;
    }

    const now = new Date().toISOString();
    const auditEntry = createAuditEvent(
      target.code,
      'Team Updated',
      `Updated ${target.code} ("${target.title}") read requirement to ${nextMandatory ? 'Mandatory Read' : 'Optional Reference'}.`,
    );

    const updatedSop: SopDocument = {
      ...target,
      mandatoryRead: nextMandatory,
      updatedAt: now,
    };

    setState((prev) => ({
      ...prev,
      sops: prev.sops.map((s) => (s.id === sopId ? updatedSop : s)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.sops
      .upsert(updatedSop, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `${target.code} Updated`,
      nextMandatory
        ? 'Marked as Mandatory Read with employee compliance tracking.'
        : 'Marked as Optional Reference.',
      'info',
    );
  };

  const handleAcknowledgeSop = (sopId: string) => {
    if (!isApprovedUser) return;
    if (currentUser.role !== 'Admin' && currentUser.role !== 'Editor') {
      denyPermission('Sign SOP compliance acknowledgment', 'Editor or Super Admin');
      return;
    }
    const target = state.sops.find((s) => s.id === sopId);
    if (!target) return;

    const alreadySigned = target.acknowledgments.some(
      (ack) =>
        ack.userId === currentUser.id ||
        (Boolean(ack.employeeId) && ack.employeeId === currentUser.employeeId) ||
        ack.userName.trim().toLowerCase() === currentUser.name.trim().toLowerCase(),
    );
    if (alreadySigned) return;

    const now = new Date().toISOString();
    const acknowledgment: SopAcknowledgment = {
      userId: currentUser.id,
      employeeId: currentUser.employeeId,
      userName: currentUser.name,
      role: currentUser.role,
      signOffTitle: currentUser.signOffTitle || currentUser.title,
      department: currentUser.department,
      acknowledgedAt: now,
    };

    const auditEntry = createAuditEvent(
      target.code,
      'Team Updated',
      `${currentUser.name} (${currentUser.signOffTitle || currentUser.role}) digitally acknowledged compliance for ${target.code} ${target.version} ("${target.title}").`,
    );

    const updatedSop: SopDocument = {
      ...target,
      updatedAt: now,
      acknowledgments: [acknowledgment, ...target.acknowledgments],
    };

    setState((prev) => ({
      ...prev,
      sops: prev.sops.map((s) => (s.id === sopId ? updatedSop : s)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.sops
      .upsert(updatedSop, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `Compliance Signed · ${target.code}`,
      `Recorded digital sign-off for ${currentUser.name}.`,
      'success',
    );
  };

  const buildDigitalApprovalStamp = (): DigitalApprovalStamp => ({
    stampedBy: currentUser.name,
    stampedByEmail: currentUser.email,
    stampedByEmployeeId: SUPER_ADMIN_EMPLOYEE_ID,
    stampedAt: new Date().toISOString(),
    badgeLabel: 'VERIFIED & APPROVED • Super Admin (Employee 1)',
  });

  const handleReviseSop = (sopId: string, patch: SopRevisionPayload) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'publish_sops')) {
      denyPermission('Publish SOP revision', 'Editor or Super Admin');
      return;
    }
    const target = state.sops.find((s) => s.id === sopId);
    if (!target) return;
    const now = new Date().toISOString();
    const priorEntry: DocumentVersionEntry = {
      version: target.version,
      updatedAt: target.updatedAt,
      updatedBy: target.authorName,
      changeNote: patch.changeNote || `Archived version ${target.version}`,
      purpose: target.purpose,
      scope: target.scope,
      procedureSteps: target.procedureSteps,
      complianceRules: target.complianceRules,
    };
    const nextVersions = [priorEntry, ...(target.versions ?? [])];
    const updatedSop: SopDocument = {
      ...target,
      version: patch.version.trim() || target.version,
      effectiveDate: patch.effectiveDate || target.effectiveDate,
      purpose: patch.purpose.trim() || target.purpose,
      scope: patch.scope.trim() || target.scope,
      procedureSteps: patch.procedureSteps.length > 0 ? patch.procedureSteps : target.procedureSteps,
      complianceRules: patch.complianceRules.length > 0 ? patch.complianceRules : target.complianceRules,
      authorName: currentUser.name,
      versions: nextVersions,
      approvalStamp: undefined,
      workflowStatus: currentUser.role === 'Admin' ? 'Approved' : 'Submitted',
      rejectionReason: undefined,
      reviewedBy: currentUser.role === 'Admin' ? currentUser.name : undefined,
      reviewedAt: currentUser.role === 'Admin' ? now : undefined,
      updatedAt: now,
    };
    const auditEntry = createAuditEvent(
      target.code,
      'Team Updated',
      `Published revision ${updatedSop.version} for ${target.code} ("${target.title}") — Note: ${patch.changeNote}.`,
    );
    const nextSops = state.sops.map((s) => (s.id === sopId ? updatedSop : s));
    setState((prev) => ({
      ...prev,
      sops: prev.sops.map((s) => (s.id === sopId ? updatedSop : s)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.sops
      .upsert(updatedSop, auditEntry, nextSops)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(`SOP Revised · ${target.code}`, `Updated to ${updatedSop.version}.`, 'success');
  };

  const handleTransitionSopWorkflow = (
    sopId: string,
    nextStatus: WorkflowApprovalStatus,
    reason?: string,
  ) => {
    if (!isSuperAdminOperator) {
      denyPermission('Approve, reject, or review SOP documents', 'Super Admin');
      return;
    }
    const target = state.sops.find((s) => s.id === sopId);
    if (!target) return;
    const cleanReason = reason?.trim() || undefined;
    if (nextStatus === 'Rejected' && (!cleanReason || cleanReason.length < 3)) {
      pushToast(
        'Rejection Reason Required',
        'Please provide a clear rejection reason (at least 3 characters).',
        'warning',
      );
      return;
    }

    const now = new Date().toISOString();
    const updatedSop: SopDocument = {
      ...target,
      workflowStatus: nextStatus,
      rejectionReason: nextStatus === 'Rejected' ? cleanReason : undefined,
      reviewedBy: currentUser.name,
      reviewedAt: now,
      approvalStamp: nextStatus === 'Rejected' ? undefined : target.approvalStamp,
      updatedAt: now,
    };

    const auditEntry = createAuditEvent(
      target.code,
      'Team Updated',
      nextStatus === 'Rejected'
        ? `${currentUser.name} (${currentUser.email}) marked SOP ${target.code} ("${target.title}") as Rejected. Reason: ${cleanReason}`
        : `${currentUser.name} (${currentUser.email}) marked SOP ${target.code} ("${target.title}") as ${nextStatus}.`,
    );

    const authorMember = state.teamMembers.find(
      (m) => m.name.trim().toLowerCase() === target.authorName.trim().toLowerCase(),
    );
    const notif: AppNotification = {
      id: `notif-sop-wf-${Date.now()}`,
      title: `SOP ${nextStatus}: ${target.code}`,
      message:
        nextStatus === 'Rejected'
          ? `Rejected by ${currentUser.name} — Reason: ${cleanReason}`
          : `${currentUser.name} marked ${target.code} ("${target.title}") as ${nextStatus}.`,
      timestamp: now,
      read: false,
      targetSection: 'sops',
      recipientEmail: authorMember?.email,
      recipientRole: authorMember?.email ? undefined : 'all',
      actorEmail: currentUser.email,
      category: 'system',
      severity: nextStatus === 'Rejected' ? 'danger' : nextStatus === 'Approved' ? 'success' : 'info',
    };

    const nextSops = state.sops.map((s) => (s.id === sopId ? updatedSop : s));
    setState((prev) => ({
      ...prev,
      sops: nextSops,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notif, ...prev.notifications],
    }));

    void Promise.all([
      dataService.sops.upsert(updatedSop, auditEntry, nextSops),
      dataService.notifications.create(notif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `SOP ${nextStatus} · ${target.code}`,
      nextStatus === 'Rejected' ? `Reason: ${cleanReason}` : `${target.title} marked ${nextStatus}.`,
      nextStatus === 'Rejected' ? 'error' : nextStatus === 'Approved' ? 'success' : 'info',
    );
  };

  const handleStampSop = (sopId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Digitally stamp SOP documents', 'Super Admin');
      return;
    }
    const target = state.sops.find((s) => s.id === sopId);
    if (!target) return;
    const stamp = buildDigitalApprovalStamp();
    const updatedSop: SopDocument = {
      ...target,
      approvalStamp: stamp,
      workflowStatus: 'Approved',
      rejectionReason: undefined,
      reviewedBy: currentUser.name,
      reviewedAt: stamp.stampedAt,
      updatedAt: stamp.stampedAt,
    };
    const auditEntry = createAuditEvent(
      target.code,
      'Team Updated',
      `Applied Super Admin Digital Approval Stamp to ${target.code} ${target.version} ("${target.title}").`,
    );
    const notif: AppNotification = {
      id: `notif-sop-stamp-${Date.now()}`,
      title: `SOP Digitally Stamped: ${target.code}`,
      message: `${currentUser.name} verified & approved ${target.code} (${target.version}).`,
      timestamp: stamp.stampedAt,
      read: false,
      targetSection: 'sops',
      recipientRole: 'all',
      actorEmail: currentUser.email,
      category: 'system',
      severity: 'success',
    };
    const nextSops = state.sops.map((s) => (s.id === sopId ? updatedSop : s));
    setState((prev) => ({
      ...prev,
      sops: prev.sops.map((s) => (s.id === sopId ? updatedSop : s)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notif, ...prev.notifications],
    }));
    void Promise.all([
      dataService.sops.upsert(updatedSop, auditEntry, nextSops),
      dataService.notifications.create(notif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Verified & Stamped', `${target.code} stamped by Super Admin (Employee 1).`, 'success');
  };

  // Staff Attendance (Clock-In / Clock-Out) & Leave Management Handlers
  const handleClockIn = () => {
    if (!isApprovedUser || !currentUser.email.trim()) return;
    const today = getTodayDateString();
    const existing = state.attendanceLogs.find(
      (log) =>
        log.attendanceDate === today &&
        (log.userEmail.toLowerCase() === currentUser.email.toLowerCase() ||
          log.userId === currentUser.id),
    );
    if (existing) {
      pushToast('Already Clocked In', 'Attendance log already started for today.', 'info');
      return;
    }

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const deptShift = getShiftForDepartment(currentUser.department, branding.shiftRosters);
    const shiftTags = evaluateAttendanceTags(
      {
        checkInTime: nowIso,
        status: 'Present',
        shiftStartTime: deptShift.startTime,
        shiftEndTime: deptShift.endTime,
      },
      deptShift,
    );
    const isLate = shiftTags.checkInTag === 'Late';
    const status = isLate ? 'Late' : 'Present';

    const newLog: AttendanceLog = {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: currentUser.id,
      employeeId: currentUser.employeeId,
      userName: currentUser.name,
      userEmail: currentUser.email,
      department: currentUser.department,
      attendanceDate: today,
      checkInTime: nowIso,
      status,
      checkInTag: shiftTags.checkInTag,
      shiftStartTime: deptShift.startTime,
      shiftEndTime: deptShift.endTime,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const auditEntry = createAuditEvent(
      `ATT-${today}`,
      'Attendance Logged',
      `${currentUser.name} (${maskEmailForLog(currentUser.email)}) clocked in at ${nowDate.toLocaleTimeString()} — ${shiftTags.checkInTag} (Shift ${deptShift.startTime}–${deptShift.endTime}, +${deptShift.graceMinutes}m grace).`,
    );

    setState((prev) => ({
      ...prev,
      attendanceLogs: [newLog, ...prev.attendanceLogs],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.attendance
      .upsert(newLog, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Clocked In · ${shiftTags.checkInTag}`,
      `Recorded check-in for ${today} (Shift ${deptShift.startTime}).`,
      isLate ? 'warning' : 'success',
    );
  };

  const handleClockOut = (attendanceId: string) => {
    if (!isApprovedUser || !currentUser.email.trim()) return;
    const target = state.attendanceLogs.find((a) => a.id === attendanceId);
    if (!target || target.checkOutTime) return;
    if (target.userEmail.trim().toLowerCase() !== currentUser.email.trim().toLowerCase()) {
      pushToast('Personal Attendance Only', 'You can only clock out your own attendance record.', 'warning');
      return;
    }

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const inMs = new Date(target.checkInTime).getTime();
    const outMs = nowDate.getTime();
    const totalHours = Number(Math.max(0, (outMs - inMs) / 3600000).toFixed(2));
    const deptShift = getShiftForDepartment(target.department, branding.shiftRosters);
    const shiftTags = evaluateAttendanceTags(
      {
        checkInTime: target.checkInTime,
        checkOutTime: nowIso,
        status: target.status,
        checkInTag: target.checkInTag,
        shiftStartTime: target.shiftStartTime ?? deptShift.startTime,
        shiftEndTime: target.shiftEndTime ?? deptShift.endTime,
      },
      deptShift,
    );

    const updatedLog: AttendanceLog = {
      ...target,
      checkOutTime: nowIso,
      totalHours,
      status: 'Completed',
      checkInTag: target.checkInTag ?? shiftTags.checkInTag,
      checkOutTag: shiftTags.checkOutTag,
      shiftStartTime: target.shiftStartTime ?? deptShift.startTime,
      shiftEndTime: target.shiftEndTime ?? deptShift.endTime,
      updatedAt: nowIso,
    };

    const auditEntry = createAuditEvent(
      `ATT-${target.attendanceDate}`,
      'Attendance Logged',
      `${target.userName} (${maskEmailForLog(target.userEmail)}) clocked out at ${nowDate.toLocaleTimeString()} — Total Worked: ${totalHours.toFixed(2)}h (${shiftTags.checkOutTag}).`,
    );

    setState((prev) => ({
      ...prev,
      attendanceLogs: prev.attendanceLogs.map((a) => (a.id === attendanceId ? updatedLog : a)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.attendance
      .upsert(updatedLog, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Clocked Out · ${shiftTags.checkOutTag}`,
      `Completed shift (${totalHours.toFixed(2)} hrs logged).`,
      shiftTags.checkOutTag === 'Early Out' ? 'warning' : 'success',
    );
  };

  // Leave & Time-Off Approvals Handlers (`leave_requests` + `nexops_leaves`)
  const handleCreateLeave = (payload: CreateLeavePayload) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Submit leave request', 'Editor or Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const maxNum = state.leaves.reduce((max, l) => {
      const match = l.code.match(/^LVE-\d{4}-(\d+)$/);
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 0);
    const code = `LVE-2026-${String(maxNum + 1).padStart(3, '0')}`;
    const newLeave: LeaveRequest = {
      id: `lve-${Date.now()}`,
      code,
      employeeId: currentUser.employeeId,
      employeeEmail: currentUser.email,
      employeeName: currentUser.name,
      department: currentUser.department,
      leaveType: payload.leaveType,
      startDate: payload.startDate,
      endDate: payload.endDate,
      totalDays: payload.totalDays,
      reason: payload.reason,
      status: 'Submitted',
      backupDelegateName: payload.backupDelegateName,
      createdAt: now,
      updatedAt: now,
    };

    const auditEntry = createAuditEvent(
      code,
      'Leave Submitted',
      `${currentUser.name} (${currentUser.email}) submitted ${payload.leaveType} leave ${code} (${payload.startDate} to ${payload.endDate}, ${payload.totalDays}d)${payload.backupDelegateName ? ` · Backup: ${payload.backupDelegateName}` : ''}.`,
    );

    const notification: AppNotification = {
      id: `notif-lve-${Date.now()}`,
      title: `Leave Request Submitted: ${code}`,
      message: `${currentUser.name} applied for ${payload.totalDays}d ${payload.leaveType} (${payload.startDate}–${payload.endDate}).`,
      timestamp: now,
      read: false,
      targetSection: 'leaves',
      recipientRole: 'Admin',
      actorEmail: currentUser.email,
      category: 'leave',
      severity: 'info',
    };

    setState((prev) => ({
      ...prev,
      leaves: [newLeave, ...prev.leaves],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notification, ...prev.notifications],
    }));

    void Promise.all([
      dataService.leaves.upsert(newLeave, auditEntry),
      dataService.notifications.create(notification),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(`Submitted ${code}`, `${payload.leaveType} (${payload.totalDays} days) awaiting Admin review.`, 'success');
  };

  const handleDecisionLeave = (
    leaveId: string,
    decision: 'Under Review' | 'Approved' | 'Rejected',
    reviewerNotes?: string,
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'approve_leaves')) {
      denyPermission('Review, approve, or reject leave requests', 'Super Admin');
      return;
    }
    const target = state.leaves.find((l) => l.id === leaveId);
    if (!target) return;
    const cleanNotes = reviewerNotes?.trim() || undefined;
    if (decision === 'Rejected' && (!cleanNotes || cleanNotes.length < 3)) {
      pushToast(
        'Rejection Reason Required',
        'Please provide a clear rejection reason (at least 3 characters).',
        'warning',
      );
      return;
    }

    const now = new Date().toISOString();
    const updatedLeave: LeaveRequest = {
      ...target,
      status: decision,
      reviewerName: currentUser.name,
      reviewerEmail: currentUser.email,
      reviewerNotes: cleanNotes,
      rejectionReason: decision === 'Rejected' ? cleanNotes : undefined,
      reviewedAt: now,
      updatedAt: now,
    };

    const auditAction: AuditActionType =
      decision === 'Approved'
        ? 'Leave Approved'
        : decision === 'Rejected'
          ? 'Leave Rejected'
          : 'Team Updated';

    const auditEntry = createAuditEvent(
      target.code,
      auditAction,
      decision === 'Rejected'
        ? `${currentUser.name} (${currentUser.email}) marked leave request ${target.code} (${target.employeeName}, ${target.totalDays}d ${target.leaveType}) as Rejected. Rejection Reason: ${cleanNotes}`
        : `${currentUser.name} (${currentUser.email}) marked leave request ${target.code} (${target.employeeName}, ${target.totalDays}d ${target.leaveType}) as ${decision}.${cleanNotes ? ` Remarks: ${cleanNotes}` : ''}`,
    );

    const employeeMember = state.teamMembers.find(
      (m) =>
        (target.employeeEmail && m.email.toLowerCase() === target.employeeEmail.toLowerCase()) ||
        m.employeeId === target.employeeId ||
        m.name.trim().toLowerCase() === target.employeeName.trim().toLowerCase(),
    );

    const notification: AppNotification = {
      id: `notif-lve-dec-${Date.now()}`,
      title: `Leave ${decision}: ${target.code}`,
      message:
        decision === 'Rejected'
          ? `Rejected by ${currentUser.name} — Reason: ${cleanNotes}`
          : decision === 'Under Review'
            ? `${currentUser.name} moved your ${target.leaveType} leave (${target.startDate}–${target.endDate}) to Under Review.`
            : `${currentUser.name} approved your ${target.leaveType} leave (${target.startDate}–${target.endDate}).`,
      timestamp: now,
      read: false,
      targetSection: 'leaves',
      recipientEmail: target.employeeEmail || employeeMember?.email,
      actorEmail: currentUser.email,
      category: 'leave',
      severity: decision === 'Approved' ? 'success' : decision === 'Rejected' ? 'danger' : 'info',
    };

    setState((prev) => ({
      ...prev,
      leaves: prev.leaves.map((l) => (l.id === leaveId ? updatedLeave : l)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notification, ...prev.notifications],
    }));

    void Promise.all([
      dataService.leaves.upsert(updatedLeave, auditEntry),
      dataService.notifications.create(notification),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    if (userPrefsRef.current.approvalLeaveAlerts || decision === 'Rejected') {
      pushToast(
        `${target.code} ${decision}`,
        decision === 'Rejected'
          ? `Reason: ${cleanNotes}`
          : `${target.employeeName} (${target.totalDays}d ${target.leaveType})`,
        decision === 'Approved' ? 'success' : decision === 'Rejected' ? 'error' : 'info',
      );
    }
  };

  // Admin-Only Team, Approval & Master Key Management Handlers (Zero-Lag Optimistic UI + Rollback)
  const handleUpdateMemberRole = (memberId: string, role: Role) => {
    if (!isSuperAdminOperator) {
      denyPermission('Modify user RBAC roles', 'Super Admin');
      return;
    }
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    if (isSuperAdminEmail(target.email)) {
      pushToast('Permanent Super Admin', `${target.email} is permanently locked as Admin.`, 'warning');
      return;
    }
    const effectiveRole: Role = role === 'Editor' ? 'Editor' : 'Viewer';
    const prevMembers = state.teamMembers;
    const prevAudits = state.globalAuditLogs;
    const auditEntry = createAuditEvent(
      'TEAM-RBAC',
      'Role Changed',
      `Updated ${target.name} (${target.email}) role from ${target.role} to ${effectiveRole}.`,
      state.activeRole,
    );
    const nextMembers = prevMembers.map((m) =>
      m.id === memberId ? { ...m, role: effectiveRole } : m,
    );
    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    pushToast('RBAC Role Updated', `Assigned ${effectiveRole} permissions.`, 'success');
    void dataService.team
      .updateMember(memberId, { role: effectiveRole }, auditEntry, nextMembers)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          teamMembers: prevMembers,
          globalAuditLogs: prevAudits,
        }));
        handleCloudWriteError(err);
      });
  };

  const handleUpdateMemberDepartment = (memberId: string, department: Department) => {
    if (!isSuperAdminOperator) {
      denyPermission('Reassign employee department', 'Super Admin');
      return;
    }
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    const prevMembers = state.teamMembers;
    const prevAudits = state.globalAuditLogs;
    const auditEntry = createAuditEvent(
      'TEAM-DEPT',
      'Team Updated',
      `Reassigned ${target.name} from ${target.department} to ${department}.`,
      state.activeRole,
    );
    const nextMembers = prevMembers.map((m) =>
      m.id === memberId ? { ...m, department } : m,
    );
    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    if (
      authSession &&
      (memberId === authSession.userId ||
        target.email.trim().toLowerCase() === (authSession.userEmail ?? '').trim().toLowerCase())
    ) {
      const updatedSession: AuthSession = {
        ...authSession,
        userDepartment: department,
      };
      dataService.auth.saveSessionSync(updatedSession);
      setAuthSession(updatedSession);
    }
    pushToast('Department Updated', `Reassigned member to ${department}.`, 'success');
    void dataService.team
      .updateMember(memberId, { department }, auditEntry, nextMembers)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          teamMembers: prevMembers,
          globalAuditLogs: prevAudits,
        }));
        handleCloudWriteError(err);
      });
  };

  const handleToggleMemberActive = (memberId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Activate or deactivate user accounts', 'Super Admin');
      return;
    }
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    if (isSuperAdminEmail(target.email)) {
      pushToast('Permanent Super Admin', `${target.email} cannot be deactivated.`, 'warning');
      return;
    }
    const prevMembers = state.teamMembers;
    const prevAudits = state.globalAuditLogs;
    const nextActiveState = !target.active;
    const nextApprovalStatus = nextActiveState ? ('approved' as const) : ('deactivated' as const);
    const now = new Date().toISOString();
    const auditEntry = createAuditEvent(
      'TEAM-STATUS',
      'Team Updated',
      `${nextActiveState ? 'Activated' : 'Deactivated'} corporate account for ${target.name} (${target.email}).`,
      state.activeRole,
    );
    const nextMembers = prevMembers.map((m) =>
      m.id === memberId
        ? {
            ...m,
            active: nextActiveState,
            approvalStatus: nextApprovalStatus,
            ...(nextActiveState ? { approvedBy: currentUser.name, approvedAt: now } : {}),
          }
        : m,
    );
    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    pushToast(
      nextActiveState ? 'Account Activated' : 'Account Deactivated',
      `${target.name} status updated (${nextApprovalStatus}).`,
      nextActiveState ? 'success' : 'warning',
    );
    void dataService.team
      .updateMember(
        memberId,
        {
          active: nextActiveState,
          approvalStatus: nextApprovalStatus,
          ...(nextActiveState ? { approvedBy: currentUser.name, approvedAt: now } : {}),
        },
        auditEntry,
        nextMembers,
      )
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          teamMembers: prevMembers,
          globalAuditLogs: prevAudits,
        }));
        handleCloudWriteError(err);
      });
  };

  const handleRefreshUsersFromCloud = async (silent = false) => {
    if (!isSuperAdminOperator) return;
    try {
      const freshMembers = await dataService.team.fetchProfilesFromCloud(state.teamMembers);
      setState((prev) => ({
        ...prev,
        teamMembers: freshMembers,
      }));
      if (!silent) {
        const pendingCount = freshMembers.filter(
          (m) =>
            !isSuperAdminEmail(m.email) &&
            (m.approvalStatus ?? (m.active ? 'approved' : 'pending')) === 'pending',
        ).length;
        pushToast(
          'Users Synced from Supabase',
          `Loaded ${freshMembers.length} registered profiles (${pendingCount} pending approval).`,
          'success',
        );
      }
    } catch (err) {
      if (!silent) {
        handleCloudWriteError(err);
      }
    }
  };

  const handlePreApproveUser = async (payload: {
    email: string;
    fullName?: string;
    department: Department;
    role: Role;
  }) => {
    if (!isSuperAdminOperator) {
      throw new Error('Only the verified Super Admin can pre-approve or add users.');
    }
    const cleanEmail = payload.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('A valid corporate email address is required.');
    }

    const prevMembers = state.teamMembers;
    const prevAudits = state.globalAuditLogs;
    const isSuper = isSuperAdminEmail(cleanEmail);
    const requestedRole = normalizeRole(payload.role);
    const effectiveRole: Role = isSuper
      ? 'Admin'
      : requestedRole === 'Editor'
        ? 'Editor'
        : 'Viewer';
    const now = new Date().toISOString();
    const localExisting = prevMembers.find(
      (m) => m.email.trim().toLowerCase() === cleanEmail,
    );
    const optimisticMember: TeamMember = {
      id:
        localExisting?.id ||
        `pre-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId:
        localExisting?.employeeId ||
        `EMP-${String(100 + (prevMembers.length % 899)).padStart(3, '0')}`,
      name: payload.fullName?.trim() || localExisting?.name || cleanEmail.split('@')[0],
      email: cleanEmail,
      role: effectiveRole,
      approvalStatus: 'approved',
      isSuperAdmin: isSuper,
      approvedBy: currentUser.name,
      approvedAt: now,
      department: payload.department || localExisting?.department || branding.departments[0],
      title:
        isSuper
          ? 'Primary Super Administrator'
          : effectiveRole === 'Admin'
            ? 'Operations Administrator'
            : effectiveRole === 'Editor'
              ? 'Operations Editor'
              : 'Workspace Viewer',
      signOffTitle: localExisting?.signOffTitle || currentUser.signOffTitle,
      avatarUrl: localExisting?.avatarUrl,
      active: true,
      lastActive: localExisting?.lastActiveAt || '',
      lastActiveAt: localExisting?.lastActiveAt,
    };

    const optimisticAudit = createAuditEvent(
      'TEAM-PREAPPROVE',
      'Role Changed',
      localExisting
        ? `Admin ${currentUser.name} approved & assigned ${effectiveRole} access for ${optimisticMember.name} (${cleanEmail}).`
        : `Admin ${currentUser.name} pre-approved ${cleanEmail} (${effectiveRole} · ${optimisticMember.department}).`,
      currentUser.role,
    );

    setState((prev) => ({
      ...prev,
      teamMembers: upsertTeamMemberStable(prev.teamMembers, optimisticMember),
      globalAuditLogs: [optimisticAudit, ...prev.globalAuditLogs],
    }));

    pushToast(
      localExisting ? `Approved ${cleanEmail}` : `Pre-Approved ${cleanEmail}`,
      `Assigned ${effectiveRole} access (${optimisticMember.department}).`,
      'success',
    );

    void dataService.team
      .preApproveUserByEmail(
        payload,
        currentUser.name,
        currentUser.role,
        currentUser.signOffTitle || currentUser.title,
        prevMembers,
      )
      .then(({ member }) => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
        setState((prev) => ({
          ...prev,
          teamMembers: upsertTeamMemberStable(
            prev.teamMembers,
            member,
            optimisticMember.id,
          ),
        }));
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          teamMembers: prevMembers,
          globalAuditLogs: prevAudits,
        }));
        handleCloudWriteError(err);
      });
  };

  const handleApproveUser = (memberId: string, assignedRole: Role) => {
    if (!isSuperAdminOperator) {
      denyPermission('Approve pending user accounts', 'Super Admin');
      return;
    }
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    const prevMembers = state.teamMembers;
    const prevAudits = state.globalAuditLogs;
    const effectiveRole: Role = isSuperAdminEmail(target.email)
      ? 'Admin'
      : assignedRole === 'Editor'
        ? 'Editor'
        : 'Viewer';
    const now = new Date().toISOString();

    const auditEntry = createAuditEvent(
      'TEAM-APPROVAL',
      'Role Changed',
      `Admin ${currentUser.name} approved ${target.name} (${target.email}) with role ${effectiveRole}.`,
      currentUser.role,
    );

    const nextMembers = prevMembers.map((m) =>
      m.id === memberId
        ? {
            ...m,
            role: effectiveRole,
            approvalStatus: 'approved' as const,
            active: true,
            approvedBy: currentUser.name,
            approvedAt: now,
          }
        : m,
    );

    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    pushToast(
      `Approved ${target.name}`,
      `Assigned ${effectiveRole} access (${target.email}).`,
      'success',
    );

    void dataService.team
      .updateMember(
        memberId,
        {
          role: effectiveRole,
          approvalStatus: 'approved',
          active: true,
          approvedBy: currentUser.name,
          approvedAt: now,
        },
        auditEntry,
        nextMembers,
      )
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          teamMembers: prevMembers,
          globalAuditLogs: prevAudits,
        }));
        handleCloudWriteError(err);
      });
  };

  const handleRejectUser = (memberId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Reject pending user accounts', 'Super Admin');
      return;
    }
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    if (isSuperAdminEmail(target.email)) {
      pushToast('Permanent Super Admin', `${target.email} cannot be rejected.`, 'warning');
      return;
    }

    const prevMembers = state.teamMembers;
    const prevAudits = state.globalAuditLogs;
    const auditEntry = createAuditEvent(
      'TEAM-APPROVAL',
      'Role Changed',
      `Admin ${currentUser.name} rejected access request for ${target.name} (${target.email}).`,
      currentUser.role,
    );

    const nextMembers = prevMembers.map((m) =>
      m.id === memberId
        ? {
            ...m,
            approvalStatus: 'rejected' as const,
            active: false,
          }
        : m,
    );

    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    pushToast(
      `Rejected ${target.name}`,
      `Access denied for ${target.email}.`,
      'warning',
    );

    void dataService.team
      .updateMember(
        memberId,
        {
          approvalStatus: 'rejected',
          active: false,
        },
        auditEntry,
        nextMembers,
      )
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          teamMembers: prevMembers,
          globalAuditLogs: prevAudits,
        }));
        handleCloudWriteError(err);
      });
  };

  const handleDeleteMember = (memberId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Delete user directory records', 'Super Admin');
      return;
    }
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    if (isSuperAdminEmail(target.email)) {
      pushToast('Permanent Super Admin', `${target.email} cannot be deleted.`, 'warning');
      return;
    }

    const prevMembers = state.teamMembers;
    const prevAudits = state.globalAuditLogs;
    const auditEntry = createAuditEvent(
      'TEAM-DELETE',
      'Team Updated',
      `Admin ${currentUser.name} permanently deleted user record for ${target.name} (${target.email}).`,
      currentUser.role,
    );

    const nextMembers = prevMembers.filter(
      (m) =>
        m.id !== memberId &&
        m.email.trim().toLowerCase() !== target.email.trim().toLowerCase(),
    );

    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    pushToast(
      `Deleted ${target.name}`,
      `Removed ${target.email} from directory.`,
      'success',
    );

    void dataService.team
      .deleteMember(memberId, target.email, auditEntry, nextMembers)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          teamMembers: prevMembers,
          globalAuditLogs: prevAudits,
        }));
        handleCloudWriteError(err);
      });
  };

  const handleProvisionEmployee = async (payload: ProvisionEmployeePayload) => {
    if (!isSuperAdminOperator) {
      throw new Error('Only the authorized Super Admin can create employee accounts.');
    }

    const { member, emailConfirmationPending } =
      await dataService.auth.provisionEmployeeAccount(payload, state.teamMembers);

    const auditEntry = createAuditEvent(
      'TEAM-PROVISION',
      'Team Updated',
      `Admin ${currentUser.name} provisioned employee account for ${member.name} (${member.employeeId}, ${member.email}, ${member.role}, ${member.department}).`,
      currentUser.role,
    );

    const nextMembers = upsertTeamMemberStable(state.teamMembers, member);
    setState((prev) => ({
      ...prev,
      teamMembers: upsertTeamMemberStable(prev.teamMembers, member),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.team
      .createMember(member, auditEntry, nextMembers)
      .catch(handleCloudWriteError);

    pushToast(
      `Employee Account Created (${member.employeeId})`,
      emailConfirmationPending
        ? `Verification invite dispatched to ${member.email} (${member.role}).`
        : `${member.name} (${member.role} · ${member.department}) can now sign in.`,
      'success',
    );
  };

  // Profile Digital Approval Sign-Off Title & Password Handlers
  const handleSaveSignOffTitle = (userId: string, signOffTitle: string) => {
    if (!isApprovedUser) return;
    if (userId !== currentUser.id && !isSuperAdminOperator) {
      denyPermission('Update another employee sign-off title', 'Account Owner or Super Admin');
      return;
    }
    const targetMember = state.teamMembers.find((m) => m.id === userId) ?? currentUser;
    const auditEntry: AuditEvent = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      requestId: 'PROFILE-SIGNOFF',
      timestamp: new Date().toISOString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      actorSignOffTitle: signOffTitle,
      actionType: 'Team Updated',
      details: `Updated Digital Approval Sign-Off Title for ${targetMember.name} (${targetMember.employeeId}) to "${signOffTitle}".`,
    };
    const nextMembers = state.teamMembers.map((m) =>
      m.id === userId ? { ...m, signOffTitle } : m,
    );
    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.team
      .updateMember(userId, { signOffTitle }, auditEntry, nextMembers)
      .catch(handleCloudWriteError);
    pushToast(
      'Digital Sign-Off Title Saved',
      `Reports and audit logs will now show "${signOffTitle}".`,
      'success',
    );
  };

  const handleSaveDelegation = (
    userId: string,
    outOfOffice: boolean,
    delegateApproverId?: string,
    oooMeta?: {
      oooStartDate?: string;
      oooEndDate?: string;
      oooNote?: string;
    },
  ) => {
    if (!isApprovedUser) return;
    if (userId !== currentUser.id && !isSuperAdminOperator) {
      denyPermission('Update another employee out-of-office status', 'Account Owner or Super Admin');
      return;
    }
    const target = state.teamMembers.find((m) => m.id === userId) ?? currentUser;
    const delegate = delegateApproverId
      ? state.teamMembers.find((m) => m.id === delegateApproverId && m.id !== userId)
      : undefined;

    const now = new Date().toISOString();
    const reassignedIds: string[] = [];

    const nextRequests = state.requests.map((req) => {
      const isPending = req.status === 'Submitted' || req.status === 'Under QA Review';
      if (!isPending) return req;

      if (
        outOfOffice &&
        delegate &&
        req.assignedReviewer.trim().toLowerCase() === target.name.trim().toLowerCase()
      ) {
        reassignedIds.push(req.id);
        dataService.requests.updateMetaSync(req.id, {
          assignedReviewer: delegate.name,
          delegatedFromReviewer: target.name,
        });
        return {
          ...req,
          assignedReviewer: delegate.name,
          delegatedFromReviewer: target.name,
          updatedAt: now,
        };
      }

      if (
        (!outOfOffice || !delegate) &&
        req.delegatedFromReviewer?.trim().toLowerCase() === target.name.trim().toLowerCase()
      ) {
        reassignedIds.push(req.id);
        dataService.requests.updateMetaSync(req.id, {
          assignedReviewer: target.name,
          delegatedFromReviewer: undefined,
        });
        return {
          ...req,
          assignedReviewer: target.name,
          delegatedFromReviewer: undefined,
          updatedAt: now,
        };
      }

      return req;
    });

    const cleanStart = outOfOffice ? oooMeta?.oooStartDate?.trim() || undefined : undefined;
    const cleanEnd = outOfOffice ? oooMeta?.oooEndDate?.trim() || undefined : undefined;
    const cleanNote = outOfOffice ? oooMeta?.oooNote?.trim() || undefined : undefined;

    const auditEntry = createAuditEvent(
      'PROFILE-DELEGATION',
      'Team Updated',
      outOfOffice
        ? `${target.name} enabled Out-of-Office Coverage Mode${
            delegate
              ? ` with cover ${delegate.name}${
                  reassignedIds.length > 0
                    ? ` (${reassignedIds.length} pending item${reassignedIds.length === 1 ? '' : 's'} reassigned)`
                    : ''
                }`
              : ''
          }.`
        : `${target.name} disabled Out-of-Office Coverage Mode (${reassignedIds.length} item${reassignedIds.length === 1 ? '' : 's'} restored).`,
    );

    const notification: AppNotification | null = outOfOffice
      ? {
          id: `notif-ooo-${Date.now()}`,
          title: `OOO Coverage Active · ${target.name}`,
          message: delegate
            ? `Cover colleague: ${delegate.name}${reassignedIds.length > 0 ? ` (${reassignedIds.length} pending transferred)` : ''}.`
            : cleanNote || 'Away coverage notice active across workspace.',
          timestamp: now,
          read: false,
          severity: 'info',
        }
      : null;

    const nextMembers = state.teamMembers.map((m) =>
      m.id === userId
        ? {
            ...m,
            outOfOffice,
            delegateApproverId: outOfOffice && delegate ? delegate.id : undefined,
            delegateApproverName: outOfOffice && delegate ? delegate.name : undefined,
            oooStartDate: cleanStart,
            oooEndDate: cleanEnd,
            oooNote: cleanNote,
          }
        : m,
    );

    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      requests: nextRequests,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: notification ? [notification, ...prev.notifications] : prev.notifications,
    }));

    void Promise.all([
      dataService.team.updateMember(
        userId,
        {
          outOfOffice,
          delegateApproverId: outOfOffice && delegate ? delegate.id : undefined,
          delegateApproverName: outOfOffice && delegate ? delegate.name : undefined,
          oooStartDate: cleanStart,
          oooEndDate: cleanEnd,
          oooNote: cleanNote,
        },
        auditEntry,
        nextMembers,
      ),
      reassignedIds.length > 0
        ? dataService.requests.syncRequestMetaBundle(currentUser.name)
        : Promise.resolve(),
    ]).catch(handleCloudWriteError);

    pushToast(
      outOfOffice ? 'Out-of-Office Coverage Active' : 'Out-of-Office Disabled',
      outOfOffice
        ? delegate
          ? `Cover assigned to ${delegate.name}${reassignedIds.length > 0 ? ` (${reassignedIds.length} pending transferred)` : ''}.`
          : 'Your OOO notice is now visible across Org Chart, Mail, and Team Chat.'
        : 'Normal availability restored.',
      outOfOffice ? 'info' : 'success',
    );
  };

  const handleUpdateReportingLine = (memberId: string, reportsToId?: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Update organizational reporting lines', 'Super Admin');
      return;
    }
    const target = state.teamMembers.find((m) => m.id === memberId);
    if (!target) return;
    const manager =
      reportsToId && reportsToId !== memberId
        ? state.teamMembers.find((m) => m.id === reportsToId)
        : undefined;

    const auditEntry = createAuditEvent(
      'ORG-REPORTING-LINE',
      'Team Updated',
      manager
        ? `Assigned ${manager.name} (${manager.department}) as reporting lead for ${target.name}.`
        : `Cleared explicit reporting lead for ${target.name} (auto department lead routing).`,
    );

    const nextMembers = state.teamMembers.map((m) =>
      m.id === memberId
        ? {
            ...m,
            reportsToId: manager ? manager.id : undefined,
            reportsToName: manager ? manager.name : undefined,
          }
        : m,
    );

    setState((prev) => ({
      ...prev,
      teamMembers: nextMembers,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.team
      .updateMember(
        memberId,
        {
          reportsToId: manager ? manager.id : undefined,
          reportsToName: manager ? manager.name : undefined,
        },
        auditEntry,
        nextMembers,
      )
      .catch(handleCloudWriteError);

    pushToast(
      'Reporting Line Updated',
      manager
        ? `${target.name} now reports to ${manager.name}.`
        : `${target.name} reverted to department lead routing.`,
      'success',
    );
  };

  // Company Notice Board & Announcements Handlers (Sole Super Admin Only)
  const handlePublishAnnouncement = (payload: {
    title: string;
    message: string;
    severity: AnnouncementSeverity;
    priorityTag: AnnouncementPriorityTag;
    pinned: boolean;
    expiresAt?: string;
  }) => {
    if (!isSuperAdminOperator) {
      denyPermission('Publish official announcements', 'Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const cleanExpiresAt = payload.expiresAt?.trim() || undefined;
    const notice: CompanyAnnouncement = {
      id: `ann-${Date.now()}`,
      title: payload.title,
      message: payload.message,
      severity: payload.severity,
      priorityTag: payload.priorityTag,
      pinned: payload.pinned,
      expiresAt: cleanExpiresAt,
      publishedBy: currentUser.name,
      publishedByEmail: currentUser.email,
      publishedByRole: currentUser.role,
      publishedAt: now,
      updatedAt: now,
      archived: false,
    };
    const auditEntry = createAuditEvent(
      'EXEC-CIRCULAR',
      'Notice Posted',
      `Posted company notice [${payload.priorityTag}${payload.pinned ? ' · Pinned' : ''}]: "${payload.title}"${cleanExpiresAt ? ` (expires ${cleanExpiresAt})` : ''}.`,
    );
    const circularNotif: AppNotification = {
      id: `notif-circ-${Date.now()}`,
      title: `Official Circular: ${payload.title}`,
      message: `${currentUser.name} published [${payload.priorityTag}]: ${payload.message.slice(0, 120)}`,
      timestamp: now,
      read: false,
      targetSection: 'dashboard',
      recipientRole: 'all',
      actorEmail: currentUser.email,
      category: 'system',
      severity: payload.severity === 'urgent' ? 'danger' : payload.severity === 'warning' ? 'warning' : 'info',
    };
    const nextAnnouncements = [notice, ...state.announcements];
    setState((prev) => ({
      ...prev,
      announcements: nextAnnouncements,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [circularNotif, ...prev.notifications],
    }));
    void Promise.all([
      dataService.announcements.upsert(notice, nextAnnouncements, auditEntry),
      dataService.notifications.create(circularNotif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Company Notice Posted', payload.title, 'success');
  };

  const handleEditAnnouncement = (updatedNotice: CompanyAnnouncement) => {
    if (!isSuperAdminOperator) {
      denyPermission('Edit official announcements', 'Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const nextNotice: CompanyAnnouncement = {
      ...updatedNotice,
      updatedAt: now,
    };
    const auditEntry = createAuditEvent(
      'EXEC-CIRCULAR',
      'Notice Updated',
      `Updated company notice "${nextNotice.title}" [${nextNotice.priorityTag}${nextNotice.pinned ? ' · Pinned' : ''}].`,
    );
    const nextAnnouncements = state.announcements.map((a) =>
      a.id === nextNotice.id ? nextNotice : a,
    );
    setState((prev) => ({
      ...prev,
      announcements: nextAnnouncements,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.announcements
      .upsert(nextNotice, nextAnnouncements, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Notice Updated', nextNotice.title, 'success');
  };

  const handleTogglePinAnnouncement = (announcementId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Pin or unpin announcements', 'Super Admin');
      return;
    }
    const target = state.announcements.find((a) => a.id === announcementId);
    if (!target) return;
    const nextPinned = !target.pinned;
    const now = new Date().toISOString();
    const nextNotice: CompanyAnnouncement = {
      ...target,
      pinned: nextPinned,
      updatedAt: now,
    };
    const auditEntry = createAuditEvent(
      'EXEC-CIRCULAR',
      'Notice Updated',
      `${nextPinned ? 'Pinned' : 'Unpinned'} company notice "${target.title}".`,
    );
    const nextAnnouncements = state.announcements.map((a) =>
      a.id === announcementId ? nextNotice : a,
    );
    setState((prev) => ({
      ...prev,
      announcements: nextAnnouncements,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.announcements
      .upsert(nextNotice, nextAnnouncements, auditEntry)
      .catch(handleCloudWriteError);
    pushToast(nextPinned ? 'Notice Pinned' : 'Notice Unpinned', target.title, 'info');
  };

  const handleDeleteAnnouncement = (announcementId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Delete announcements', 'Super Admin');
      return;
    }
    const target = state.announcements.find((a) => a.id === announcementId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const binEntry: RecycleBinItem = {
      id: `bin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemType: 'announcement',
      itemId: target.id,
      title: target.title,
      deletedBy: currentUser.name,
      deletedByEmail: currentUser.email,
      deletedAt: nowIso,
      expiresAt: createRecycleBinExpiry(nowIso),
      payload: target,
    };
    const nextRecycleBin = pruneExpiredRecycleBin([binEntry, ...(state.recycleBin ?? [])]);
    const auditEntry = createAuditEvent(
      'EXEC-CIRCULAR',
      'Notice Deleted',
      `Moved company notice "${target.title}" to 30-day Recycle Bin.`,
    );
    const nextAnnouncements = state.announcements.filter((a) => a.id !== announcementId);
    setState((prev) => ({
      ...prev,
      announcements: nextAnnouncements,
      recycleBin: nextRecycleBin,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all([
      dataService.announcements.remove(announcementId, nextAnnouncements, currentUser.name, auditEntry),
      dataService.recycleBin.saveAll(nextRecycleBin, currentUser.name),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Moved to Recycle Bin', `${target.title} (30-day retention).`, 'info');
  };

  const handleArchiveAnnouncement = (announcementId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Archive announcements', 'Super Admin');
      return;
    }
    const target = state.announcements.find((a) => a.id === announcementId);
    if (!target) return;
    const nextNotice: CompanyAnnouncement = {
      ...target,
      archived: true,
      updatedAt: new Date().toISOString(),
    };
    const auditEntry = createAuditEvent(
      'EXEC-CIRCULAR',
      'Notice Updated',
      `Archived company notice "${target.title}".`,
    );
    const nextAnnouncements = state.announcements.map((a) =>
      a.id === announcementId ? nextNotice : a,
    );
    setState((prev) => ({
      ...prev,
      announcements: nextAnnouncements,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.announcements
      .upsert(nextNotice, nextAnnouncements, auditEntry)
      .catch(handleCloudWriteError);
    pushToast('Circular Archived', `"${target.title}" moved to archive.`, 'info');
  };

  const handleRestoreAnnouncement = (announcementId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Republish archived announcements', 'Super Admin');
      return;
    }
    const target = state.announcements.find((a) => a.id === announcementId);
    if (!target) return;
    const nextNotice: CompanyAnnouncement = {
      ...target,
      archived: false,
      updatedAt: new Date().toISOString(),
    };
    const auditEntry = createAuditEvent(
      'EXEC-CIRCULAR',
      'Notice Updated',
      `Restored company notice "${target.title}" to banner.`,
    );
    const nextAnnouncements = state.announcements.map((a) =>
      a.id === announcementId ? nextNotice : a,
    );
    setState((prev) => ({
      ...prev,
      announcements: nextAnnouncements,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.announcements
      .upsert(nextNotice, nextAnnouncements, auditEntry)
      .catch(handleCloudWriteError);
    pushToast('Circular Republished', `"${target.title}" restored to top notice banner.`, 'success');
  };

  // Team Feedback & Polls Handlers
  const handleVoteTeamPoll = async (pollId: string, optionId: string) => {
    if (!isApprovedUser) {
      denyPermission('Vote on team polls', 'Approved Workspace Member');
      return;
    }
    const voterKey = (currentUser.email || currentUser.id || '').trim().toLowerCase();
    if (!voterKey || voterKey === 'unauthenticated') return;

    const targetPoll = state.teamPolls.find((p) => p.id === pollId);
    if (!targetPoll || !targetPoll.options.some((o) => o.id === optionId)) return;

    const alreadySame = targetPoll.votesByUser[voterKey] === optionId;
    if (alreadySame) return;

    const nextPolls = state.teamPolls.map((p) =>
      p.id === pollId
        ? {
            ...p,
            votesByUser: {
              ...p.votesByUser,
              [voterKey]: optionId,
            },
          }
        : p,
    );

    setState((prev) => ({
      ...prev,
      teamPolls: nextPolls,
    }));

    try {
      const syncedPolls = await dataService.polls.castVote(
        pollId,
        voterKey,
        optionId,
        nextPolls,
        currentUser.name,
      );
      setState((prev) => ({
        ...prev,
        teamPolls: syncedPolls,
      }));
      if (dataService.isSupabaseConfigured()) setDbConnected(true);
    } catch {
      // Preserve vote cleanly in local browser storage when offline or restricted
    }

    pushToast('Vote Recorded', 'Thank you for sharing your feedback on this initiative.', 'success');
  };

  const handleCreateTeamPoll = (payload: {
    question: string;
    subtitle?: string;
    options: string[];
  }) => {
    if (!isSuperAdminOperator) {
      denyPermission('Create team poll', 'Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const newPoll: TeamPoll = {
      id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      question: payload.question.trim(),
      subtitle: payload.subtitle?.trim() || 'Voice your opinion on current initiatives',
      options: payload.options.map((label, idx) => ({
        id: `opt-${Date.now()}-${idx + 1}`,
        label: label.trim(),
      })),
      votesByUser: {},
      createdAt: now,
      createdBy: currentUser.name,
      createdByEmail: currentUser.email,
      active: true,
    };
    const nextPolls = [newPoll, ...state.teamPolls];
    const auditEntry = createAuditEvent(
      'EXEC-POLL',
      'Notice Posted',
      `Published team feedback poll: "${newPoll.question}".`,
    );
    setState((prev) => ({
      ...prev,
      teamPolls: nextPolls,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.polls
      .saveAll(nextPolls, currentUser.name, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Team Poll Published', newPoll.question, 'success');
  };

  const handleDeleteTeamPoll = (pollId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Remove team poll', 'Super Admin');
      return;
    }
    const target = state.teamPolls.find((p) => p.id === pollId);
    if (!target) return;
    const nextPolls = state.teamPolls.filter((p) => p.id !== pollId);
    const auditEntry = createAuditEvent(
      'EXEC-POLL',
      'Notice Deleted',
      `Removed team feedback poll: "${target.question}".`,
    );
    setState((prev) => ({
      ...prev,
      teamPolls: nextPolls,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.polls
      .saveAll(nextPolls, currentUser.name, auditEntry)
      .catch(handleCloudWriteError);
    pushToast('Poll Removed', target.question, 'info');
  };

  // Trip Request & Fleet Dispatch Handlers
  const handleCreateTrip = (payload: CreateTripRequestPayload): TripRequest => {
    const now = new Date().toISOString();
    const existing = state.tripRequests ?? [];
    const maxNum = existing.reduce((max, t) => {
      const m = t.code.match(/^TRP-(\d+)$/);
      return m ? Math.max(max, parseInt(m[1], 10)) : max;
    }, 1000);
    const code = `TRP-${maxNum + 1}`;
    const newTrip: TripRequest = {
      id: `trip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code,
      requesterId: currentUser.id,
      requesterName: currentUser.name,
      requesterEmail: currentUser.email,
      office: payload.office,
      fromLocation: payload.fromLocation,
      toLocation: payload.toLocation,
      tripType: payload.tripType,
      requiredFrom: payload.requiredFrom,
      returnDateTime: payload.returnDateTime,
      purpose: payload.purpose,
      projectId: payload.projectId,
      projectName: payload.projectName,
      department: payload.department,
      mobileNumber: payload.mobileNumber,
      lineManagerId: payload.lineManagerId,
      lineManagerName: payload.lineManagerName,
      lineManagerEmail: payload.lineManagerEmail,
      lineManagerTitle: payload.lineManagerTitle,
      status: 'Pending Approval',
      createdAt: now,
      updatedAt: now,
    };

    const nextTrips = [newTrip, ...existing];
    const auditEntry = createAuditEvent(
      newTrip.code,
      'Created',
      `Submitted trip request ${newTrip.code} (${newTrip.fromLocation} → ${newTrip.toLocation}) to ${newTrip.lineManagerName}.`,
    );

    setState((prev) => ({
      ...prev,
      tripRequests: nextTrips,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.trips
      .saveAll(nextTrips, currentUser.name, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      'Trip Request Submitted',
      `${newTrip.code} routed to ${newTrip.lineManagerName} for approval.`,
      'success',
    );
    return newTrip;
  };

  const handleUpdateTripStatus = (
    tripId: string,
    nextStatus: TripStatus,
    note?: string,
  ) => {
    const existing = state.tripRequests ?? [];
    const target = existing.find((t) => t.id === tripId);
    if (!target) return;

    const myEmail = (currentUser.email || '').trim().toLowerCase();
    const isRequester =
      target.requesterId === currentUser.id ||
      (myEmail && target.requesterEmail.trim().toLowerCase() === myEmail);
    const isAssignedManager =
      Boolean(myEmail) && target.lineManagerEmail.trim().toLowerCase() === myEmail;
    const isTripReviewer = isSuperAdminOperator || currentUser.role === 'Admin' || isAssignedManager;

    if (nextStatus === 'Cancelled') {
      if (!isRequester && !isTripReviewer) {
        denyPermission('Cancel trip request', 'Requester or Admin');
        return;
      }
    } else if (!isTripReviewer) {
      denyPermission('Review trip request', 'Assigned Line Manager or Admin');
      return;
    }

    const now = new Date().toISOString();
    const nextTrips = existing.map((t) =>
      t.id === tripId
        ? {
            ...t,
            status: nextStatus,
            updatedAt: now,
            reviewedBy: currentUser.name,
            reviewedAt: now,
            reviewerNotes: note ?? t.reviewerNotes,
          }
        : t,
    );
    const auditEntry = createAuditEvent(
      target.code,
      'Status Changed',
      `Trip request ${target.code} marked "${nextStatus}" by ${currentUser.name}.`,
    );

    setState((prev) => ({
      ...prev,
      tripRequests: nextTrips,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.trips
      .saveAll(nextTrips, currentUser.name, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast('Trip Status Updated', `${target.code} is now ${nextStatus}.`, 'info');
  };

  // Meetings & Action Items (MoM) Tracker Handlers
  const handleCreateMeeting = (payload: CreateMeetingPayload) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_meetings')) {
      denyPermission('Create meeting minutes', 'Editor or Super Admin');
      return;
    }
    const now = new Date().toISOString();
    const maxNum = state.meetings.reduce((max, m) => {
      const match = m.code.match(/^MOM-\d{4}-(\d+)$/);
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 0);
    const code = `MOM-2026-${String(maxNum + 1).padStart(3, '0')}`;
    const newMeeting: MeetingMinute = {
      id: `mom-${Date.now()}`,
      code,
      title: payload.title,
      meetingDate: payload.meetingDate,
      department: payload.department,
      facilitator: payload.facilitator,
      attendees: payload.attendees,
      summary: payload.summary,
      decisions: payload.decisions,
      actionItems: payload.actionItems.map((item, idx) => ({
        id: `act-${Date.now()}-${idx + 1}`,
        title: item.title?.trim() || undefined,
        description: item.description,
        ownerName: item.ownerName,
        department: item.department,
        priority: item.priority,
        dueDate: item.dueDate,
        status: item.status ?? 'Todo',
      })),
      createdAt: now,
      updatedAt: now,
    };

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'meetings',
        moduleLabel: 'Meetings & MoM',
        action: 'create',
        targetId: newMeeting.id,
        itemLabel: `${code} · ${payload.title}`,
        summary: `Log Meeting Minutes ${code} ("${payload.title}", ${newMeeting.actionItems.length} action items)`,
        diffs: [
          { field: 'MoM Code', before: '— (New Meeting)', after: code },
          { field: 'Title', before: '—', after: payload.title },
          { field: 'Department', before: '—', after: payload.department },
          { field: 'Meeting Date', before: '—', after: payload.meetingDate },
          { field: 'Action Items', before: '—', after: `${newMeeting.actionItems.length} item(s)` },
        ],
        payload: {
          op: 'meeting_create',
          meeting: newMeeting,
        },
      });
      return;
    }

    const auditEntry = createAuditEvent(
      code,
      'Team Updated',
      `Logged Meeting Minutes ${code} ("${payload.title}", ${payload.department}, ${newMeeting.actionItems.length} action item${newMeeting.actionItems.length === 1 ? '' : 's'}).`,
    );

    setState((prev) => ({
      ...prev,
      meetings: [newMeeting, ...prev.meetings],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.meetings
      .upsert(newMeeting, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(`Meeting Logged · ${code}`, payload.title, 'success');
  };

  const handleAddMeetingActionItem = (
    meetingId: string,
    item: {
      title?: string;
      description: string;
      ownerName: string;
      department: Department;
      priority: Priority;
      dueDate: string;
      status?: MeetingActionStatus;
    },
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_meetings')) {
      denyPermission('Add MoM action items', 'Editor or Super Admin');
      return;
    }
    const meeting = state.meetings.find((m) => m.id === meetingId);
    if (!meeting) return;
    const actionLabel = item.title?.trim() || item.description;
    const newAction: MeetingActionItem = {
      id: `act-${Date.now()}`,
      title: item.title?.trim() || undefined,
      description: item.description,
      ownerName: item.ownerName,
      department: item.department,
      priority: item.priority,
      dueDate: item.dueDate,
      status: item.status ?? 'Todo',
    };

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'meetings',
        moduleLabel: 'Meetings & MoM',
        action: 'update',
        targetId: meetingId,
        itemLabel: `${meeting.code} · New Action Item`,
        summary: `Add action item to ${meeting.code}: "${actionLabel}" (Owner: ${item.ownerName})`,
        diffs: [
          { field: 'Action Item', before: '—', after: actionLabel },
          { field: 'Owner', before: '—', after: item.ownerName },
          { field: 'Status', before: '—', after: newAction.status },
          { field: 'Priority / Due', before: '—', after: `${item.priority} · ${item.dueDate}` },
        ],
        payload: {
          op: 'meeting_add_action',
          meetingId,
          actionItem: newAction,
        },
      });
      return;
    }

    const auditEntry = createAuditEvent(
      meeting.code,
      'Team Updated',
      `Added MoM action item to ${meeting.code}: "${actionLabel}" (Owner: ${item.ownerName}, Status: ${newAction.status}).`,
    );
    const now = new Date().toISOString();
    const updatedMeeting: MeetingMinute = {
      ...meeting,
      updatedAt: now,
      actionItems: [...meeting.actionItems, newAction],
    };
    setState((prev) => ({
      ...prev,
      meetings: prev.meetings.map((m) => (m.id === meetingId ? updatedMeeting : m)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.meetings
      .upsert(updatedMeeting, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(`Action Item Added · ${meeting.code}`, actionLabel, 'success');
  };

  const handleUpdateMeetingActionStatus = (
    meetingId: string,
    actionItemId: string,
    nextStatus: MeetingActionStatus,
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_meetings')) {
      denyPermission('Update MoM action item status', 'Editor or Super Admin');
      return;
    }
    const meeting = state.meetings.find((m) => m.id === meetingId);
    const actionItem = meeting?.actionItems.find((a) => a.id === actionItemId);
    if (!meeting || !actionItem) return;
    const actionLabel = actionItem.title || actionItem.description;

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'meetings',
        moduleLabel: 'Meetings & MoM',
        action: 'update',
        targetId: meetingId,
        itemLabel: `${meeting.code} · Action Status`,
        summary: `Update MoM action item in ${meeting.code} ("${actionLabel}") to ${nextStatus}`,
        diffs: [
          {
            field: actionLabel,
            before: normalizeActionItemStatus(actionItem.status),
            after: nextStatus,
          },
        ],
        payload: {
          op: 'meeting_update_action_status',
          meetingId,
          actionItemId,
          nextStatus,
        },
      });
      return;
    }

    const auditEntry = createAuditEvent(
      meeting.code,
      'Team Updated',
      `Updated MoM action item status in ${meeting.code} ("${actionLabel}") to ${nextStatus}.`,
    );
    const now = new Date().toISOString();
    const updatedMeeting: MeetingMinute = {
      ...meeting,
      updatedAt: now,
      actionItems: meeting.actionItems.map((a) =>
        a.id === actionItemId ? { ...a, status: nextStatus } : a,
      ),
    };
    setState((prev) => ({
      ...prev,
      meetings: prev.meetings.map((m) => (m.id === meetingId ? updatedMeeting : m)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.meetings
      .upsert(updatedMeeting, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(`Action Updated · ${nextStatus}`, actionLabel, 'success');
  };

  const handleConvertActionToRequest = (meetingId: string, actionItemId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_meetings')) {
      denyPermission('Convert MoM action item to request', 'Editor or Super Admin');
      return;
    }
    const meeting = state.meetings.find((m) => m.id === meetingId);
    const actionItem = meeting?.actionItems.find((a) => a.id === actionItemId);
    if (!meeting || !actionItem || actionItem.linkedRequestId) return;

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'meetings',
        moduleLabel: 'Meetings & MoM',
        action: 'update',
        targetId: meetingId,
        itemLabel: `${meeting.code} · Convert Action`,
        summary: `Convert ${meeting.code} action item "${actionItem.description}" into an operational request`,
        diffs: [
          { field: 'Action Status', before: actionItem.status, after: 'Converted to Request' },
          { field: 'Action Description', before: actionItem.description, after: `${actionItem.description} (Owner: ${actionItem.ownerName})` },
        ],
        payload: {
          op: 'meeting_convert_action',
          meetingId,
          actionItemId,
        },
      });
      return;
    }

    const now = new Date().toISOString();
    const newId = generateNextRequestId(state.requests);
    const reviewerResolution = resolveEffectiveReviewer(defaultReviewerName, state.teamMembers);
    const ownerMember = state.teamMembers.find(
      (m) => m.name.toLowerCase() === actionItem.ownerName.toLowerCase(),
    );

    const auditEntry = createAuditEvent(
      newId,
      'Created',
      `Converted MoM action item from ${meeting.code} ("${meeting.title}") into tracked operational request ${newId} [MoM: ${meeting.code}]. Assigned to ${actionItem.ownerName}.`,
    );

    const newRequest: OperationalRequest = {
      id: newId,
      title: actionItem.description,
      category: branding.categories[0] || 'Operational Change',
      department: actionItem.department,
      submittedBy: actionItem.ownerName,
      submitterId: ownerMember?.id || currentUser.id,
      assignedReviewer: reviewerResolution.assignedReviewer,
      delegatedFromReviewer: reviewerResolution.delegatedFromReviewer,
      priority: actionItem.priority,
      status: 'Submitted',
      dueDate: actionItem.dueDate,
      createdAt: now,
      updatedAt: now,
      description: `Converted from Executive Meeting Minutes ${meeting.code} (${meeting.title}, held ${meeting.meetingDate}).\n\nMeeting Summary: ${meeting.summary}`,
      deliverableUrl: '',
      momCode: meeting.code,
      checklist: [
        {
          id: `chk-${newId}-1`,
          label: `MoM ${meeting.code} action item execution verified`,
          mandatory: true,
          checked: false,
        },
        {
          id: `chk-${newId}-2`,
          label: 'Department Lead & QA sign-off attached',
          mandatory: true,
          checked: false,
        },
      ],
      auditTrail: [auditEntry],
    };

    const notification: AppNotification = {
      id: `notif-mom-${Date.now()}`,
      title: `MoM Action Converted: ${newId}`,
      message: `${meeting.code} action "${actionItem.description}" is now tracked as ${newId}.`,
      timestamp: now,
      read: false,
      requestId: newId,
      severity: actionItem.priority === 'Urgent' ? 'warning' : 'info',
    };

    const updatedMeeting: MeetingMinute = {
      ...meeting,
      updatedAt: now,
      actionItems: meeting.actionItems.map((a) =>
        a.id === actionItemId
          ? { ...a, status: 'Converted to Request', linkedRequestId: newId }
          : a,
      ),
    };

    setState((prev) => ({
      ...prev,
      requests: [newRequest, ...prev.requests],
      meetings: prev.meetings.map((m) => (m.id === meetingId ? updatedMeeting : m)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notification, ...prev.notifications],
    }));

    void Promise.all([
      dataService.requests.create(newRequest, auditEntry, notification),
      dataService.meetings.upsert(updatedMeeting),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Converted to ${newId}`,
      `Action item from ${meeting.code} is now live in Requests & Queue.`,
      'success',
    );
  };

  const handleCompleteMeetingActionItem = (meetingId: string, actionItemId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'manage_meetings')) {
      denyPermission('Complete MoM action items', 'Editor or Super Admin');
      return;
    }
    const meeting = state.meetings.find((m) => m.id === meetingId);
    const actionItem = meeting?.actionItems.find((a) => a.id === actionItemId);
    if (!meeting || !actionItem) return;

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'meetings',
        moduleLabel: 'Meetings & MoM',
        action: 'update',
        targetId: meetingId,
        itemLabel: `${meeting.code} · Complete Action`,
        summary: `Mark MoM action item completed in ${meeting.code}: "${actionItem.description}"`,
        diffs: [
          {
            field: actionItem.description,
            before: actionItem.status,
            after: 'Completed',
          },
        ],
        payload: {
          op: 'meeting_complete_action',
          meetingId,
          actionItemId,
        },
      });
      return;
    }

    const auditEntry = createAuditEvent(
      meeting.code,
      'Team Updated',
      `Marked MoM action item completed in ${meeting.code}: "${actionItem.description}".`,
    );

    const now = new Date().toISOString();
    const updatedMeeting: MeetingMinute = {
      ...meeting,
      updatedAt: now,
      actionItems: meeting.actionItems.map((a) =>
        a.id === actionItemId ? { ...a, status: 'Completed' } : a,
      ),
    };
    setState((prev) => ({
      ...prev,
      meetings: prev.meetings.map((m) => (m.id === meetingId ? updatedMeeting : m)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.meetings
      .upsert(updatedMeeting, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(`Action Completed · ${meeting.code}`, actionItem.description, 'success');
  };

  const handleStampMeeting = (meetingId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Digitally stamp meeting minutes', 'Super Admin');
      return;
    }
    const target = state.meetings.find((m) => m.id === meetingId);
    if (!target) return;
    const stamp = buildDigitalApprovalStamp();
    const updatedMeeting: MeetingMinute = {
      ...target,
      approvalStamp: stamp,
      updatedAt: stamp.stampedAt,
    };
    const auditEntry = createAuditEvent(
      target.code,
      'Team Updated',
      `Applied Super Admin Digital Approval Stamp to Meeting Minutes ${target.code} ("${target.title}").`,
    );
    const notif: AppNotification = {
      id: `notif-mom-stamp-${Date.now()}`,
      title: `MoM Digitally Stamped: ${target.code}`,
      message: `${currentUser.name} verified & approved ${target.title}.`,
      timestamp: stamp.stampedAt,
      read: false,
      targetSection: 'meetings',
      recipientRole: 'all',
      actorEmail: currentUser.email,
      category: 'system',
      severity: 'success',
    };
    setState((prev) => ({
      ...prev,
      meetings: prev.meetings.map((m) => (m.id === meetingId ? updatedMeeting : m)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notif, ...prev.notifications],
    }));
    void Promise.all([
      dataService.meetings.upsert(updatedMeeting, auditEntry),
      dataService.notifications.create(notif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('MoM Verified & Stamped', `${target.code} digitally signed by Super Admin.`, 'success');
  };

  const handleDeleteMeeting = (meetingId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Delete meeting minutes', 'Super Admin');
      return;
    }
    const target = state.meetings.find((m) => m.id === meetingId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const binEntry: RecycleBinItem = {
      id: `bin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemType: 'meeting',
      itemId: target.id,
      title: `${target.code} · ${target.title}`,
      department: target.department,
      deletedBy: currentUser.name,
      deletedByEmail: currentUser.email,
      deletedAt: nowIso,
      expiresAt: createRecycleBinExpiry(nowIso),
      payload: target,
    };
    const nextRecycleBin = pruneExpiredRecycleBin([binEntry, ...(state.recycleBin ?? [])]);
    const remainingMeetings = state.meetings.filter((m) => m.id !== meetingId);
    const auditEntry = createAuditEvent(
      target.code,
      'Team Updated',
      `Moved Meeting Minutes ${target.code} ("${target.title}") to 30-day Recycle Bin.`,
    );
    setState((prev) => ({
      ...prev,
      meetings: remainingMeetings,
      recycleBin: nextRecycleBin,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all([
      dataService.meetings.remove(meetingId, remainingMeetings, currentUser.name, auditEntry),
      dataService.recycleBin.saveAll(nextRecycleBin, currentUser.name),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Moved to Recycle Bin', `${target.code} (30-day retention).`, 'info');
  };

  const handleUpdateUserPreferences = useCallback(
    (patch: Partial<UserPreferences>, feedbackLabel?: string) => {
      const scopeId = activeThemeScopeRef.current;
      setUserPreferences((prev) => {
        const next = { ...prev, ...patch };
        if (scopeId) {
          saveUserPreferences(scopeId, next);
        }
        return next;
      });
      if (feedbackLabel) {
        pushToast('Settings Saved', feedbackLabel, 'success');
      }
    },
    [pushToast],
  );

  const handleResetUserPreferences = useCallback(() => {
    const defaults = { ...DEFAULT_USER_PREFERENCES };
    const scopeId = activeThemeScopeRef.current;
    setUserPreferences(defaults);
    if (scopeId) {
      saveUserPreferences(scopeId, defaults);
    }
    handleSetThemePreference('light');
    pushToast('Preferences Restored', 'Reset personal settings to Calibri & Light Mode defaults.', 'info', true);
  }, [handleSetThemePreference, pushToast]);

  const handleToggleFocusMode = useCallback(
    (duration: FocusSnoozeDuration | 'off') => {
      const scopeId = activeThemeScopeRef.current;
      if (duration === 'off') {
        const currentFocus = userPrefsRef.current.focusMode ?? DEFAULT_FOCUS_MODE;
        const snoozedCount = (currentFocus.snoozedNotificationIds ?? []).length;
        setUserPreferences((prev) => {
          const prevFocus = prev.focusMode ?? DEFAULT_FOCUS_MODE;
          const next: UserPreferences = {
            ...prev,
            focusMode: {
              ...prevFocus,
              enabled: false,
              untilAt: undefined,
            },
          };
          if (scopeId) saveUserPreferences(scopeId, next);
          return next;
        });
        pushToast(
          'Focus Mode Ended',
          snoozedCount > 0
            ? `${snoozedCount} snoozed alert${snoozedCount === 1 ? '' : 's'} ready in Snoozed Catch-Up.`
            : 'Real-time notifications resumed.',
          'info',
          true,
        );
        return;
      }

      const nowMs = Date.now();
      const durationMs =
        duration === '30m' ? 30 * 60 * 1000 : duration === '1h' ? 60 * 60 * 1000 : null;
      const untilAt = durationMs ? new Date(nowMs + durationMs).toISOString() : undefined;

      setUserPreferences((prev) => {
        const next: UserPreferences = {
          ...prev,
          focusMode: {
            enabled: true,
            duration,
            startedAt: new Date(nowMs).toISOString(),
            untilAt,
            snoozedNotificationIds: [],
          },
        };
        if (scopeId) saveUserPreferences(scopeId, next);
        return next;
      });

      const label =
        duration === '30m' ? '30 minutes' : duration === '1h' ? '1 hour' : 'until turned off';
      pushToast(
        'Focus / Do-Not-Disturb Active',
        `Non-urgent alerts paused ${label}.`,
        'info',
        true,
      );
    },
    [pushToast],
  );

  const handleClearFocusCatchUp = useCallback(() => {
    const scopeId = activeThemeScopeRef.current;
    setUserPreferences((prev) => {
      const prevFocus = prev.focusMode ?? DEFAULT_FOCUS_MODE;
      const next: UserPreferences = {
        ...prev,
        focusMode: {
          ...prevFocus,
          snoozedNotificationIds: [],
        },
      };
      if (scopeId) saveUserPreferences(scopeId, next);
      return next;
    });
  }, []);

  useEffect(() => {
    const focus = userPreferences.focusMode;
    if (!focus?.enabled || !focus.untilAt) return;
    const msLeft = new Date(focus.untilAt).getTime() - Date.now();
    if (msLeft <= 0) {
      handleToggleFocusMode('off');
      return;
    }
    const timer = window.setTimeout(() => {
      handleToggleFocusMode('off');
    }, msLeft);
    return () => window.clearTimeout(timer);
  }, [userPreferences.focusMode, handleToggleFocusMode]);

  useEffect(() => {
    const focus = userPreferences.focusMode;
    if (!focus || !isFocusModeCurrentlyActive(focus) || !focus.startedAt) return;
    const activatedMs = new Date(focus.startedAt).getTime();
    if (Number.isNaN(activatedMs)) return;
    const userEmail = currentUser.email.trim().toLowerCase();
    const existingIds = new Set(focus.snoozedNotificationIds ?? []);
    const newlySnoozed: string[] = [];

    for (const n of state.notifications) {
      if (existingIds.has(n.id)) continue;
      if (n.recipientEmail && n.recipientEmail.trim().toLowerCase() !== userEmail) continue;
      if (n.recipientRole && n.recipientRole !== 'all' && n.recipientRole !== currentUser.role) {
        continue;
      }
      const ts = new Date(n.timestamp).getTime();
      if (!Number.isNaN(ts) && ts >= activatedMs) {
        newlySnoozed.push(n.id);
      }
    }

    if (newlySnoozed.length === 0) return;
    const scopeId = activeThemeScopeRef.current;
    setUserPreferences((prev) => {
      const prevFocus = prev.focusMode ?? DEFAULT_FOCUS_MODE;
      const merged = Array.from(
        new Set([...newlySnoozed, ...(prevFocus.snoozedNotificationIds ?? [])]),
      ).slice(0, 50);
      const next: UserPreferences = {
        ...prev,
        focusMode: {
          ...prevFocus,
          snoozedNotificationIds: merged,
        },
      };
      if (scopeId) saveUserPreferences(scopeId, next);
      return next;
    });
  }, [state.notifications, userPreferences.focusMode, currentUser.email, currentUser.role]);

  const handleUpdatePassword = async (newPassword: string, currentPassword?: string) => {
    if (!isApprovedUser) {
      throw new Error('Approved active account required before updating credentials.');
    }
    await dataService.auth.updatePassword(newPassword, currentUser.email, currentPassword);
    const auditEntry = createAuditEvent(
      'AUTH-CREDENTIAL',
      'Team Updated',
      `Updated corporate account password for ${currentUser.name} (${currentUser.employeeId}).`,
      currentUser.role,
    );
    setState((prev) => ({
      ...prev,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    await dataService.auditLogs.append(auditEntry).catch(handleCloudWriteError);
    pushToast('Password Updated', 'Corporate credentials updated securely.', 'success');
  };

  // Profile Picture Upload, Removal & Cloud Sync Recovery
  const handleUploadAvatar = async (file: File) => {
    if (!isApprovedUser) {
      throw new Error('Approved active account required to update profile picture.');
    }
    selfAvatarWriteGuardUntilRef.current = Date.now() + 2500;
    const result = await dataService.profile.uploadAvatar(
      currentUser,
      file,
      (resolvedUrl) =>
        state.teamMembers.map((m) =>
          m.id === currentUser.id ||
          (currentUser.email &&
            m.email.toLowerCase() === currentUser.email.toLowerCase())
            ? { ...m, avatarUrl: resolvedUrl }
            : m,
        ),
    );

    const auditEntry = createAuditEvent(
      'PROFILE-AVATAR',
      'Team Updated',
      `Updated corporate profile picture for ${currentUser.name} (${currentUser.employeeId}).`,
    );

    setState((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.map((m) =>
        m.id === currentUser.id ||
        (currentUser.email &&
          m.email.toLowerCase() === currentUser.email.toLowerCase())
          ? { ...m, avatarUrl: result.avatarUrl }
          : m,
      ),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    setAuthSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, avatarUrl: result.avatarUrl };
      dataService.auth.saveSessionSync(updated);
      return updated;
    });

    void dataService.auditLogs.append(auditEntry).catch((auditErr) => {
      console.warn(
        '[NexOps Audit] Non-blocking avatar audit log skipped:',
        extractSupabaseErrorMessage(auditErr),
      );
    });

    if (result.cloudSynced) {
      setAvatarSyncError(null);
      setLastSyncError(null);
      if (dataService.isSupabaseConfigured()) setDbConnected(true);
      pushToast(
        'Profile Picture Updated',
        result.storageTier === 'supabase_storage'
          ? 'Synced to cloud storage across header, sidebar, and team directory.'
          : 'Synced across header, sidebar, and team directory.',
        'success',
      );
    } else {
      const warnMsg =
        result.syncError || 'Saved locally; unable to complete cloud sync right now.';
      setAvatarSyncError(warnMsg);
      setLastSyncError(warnMsg);
      setPendingSyncCount((prev) => Math.max(prev, 1));
      pushToast(
        'Saved Locally · Cloud Sync Pending',
        'Your profile picture was saved locally. Use Retry Sync to update the cloud.',
        'warning',
      );
    }
  };

  const handleRemoveAvatar = async () => {
    if (!isApprovedUser) return;
    const cleanSelfEmail = currentUser.email.trim().toLowerCase();
    const matchTarget = (m: TeamMember) =>
      m.id === currentUser.id ||
      (cleanSelfEmail !== '' && m.email.trim().toLowerCase() === cleanSelfEmail);

    const previousAvatarUrl = currentUser.avatarUrl;
    const nextMembers = state.teamMembers.map((m) =>
      matchTarget(m) ? { ...m, avatarUrl: undefined } : m,
    );

    const auditEntry = createAuditEvent(
      'PROFILE-AVATAR',
      'Team Updated',
      `Removed profile picture for ${currentUser.name} (${currentUser.employeeId}).`,
    );

    selfAvatarWriteGuardUntilRef.current = Date.now() + 2500;
    dataService.profile.markLocalAvatarRemoved(currentUser, nextMembers);

    setState((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.map((m) =>
        matchTarget(m) ? { ...m, avatarUrl: undefined } : m,
      ),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    setAuthSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, avatarUrl: undefined };
      dataService.auth.saveSessionSync(updated);
      return updated;
    });

    let result: { cloudSynced: boolean; syncError?: string };
    try {
      result = await dataService.profile.removeAvatar(
        { ...currentUser, avatarUrl: previousAvatarUrl },
        nextMembers,
      );
    } catch (err) {
      result = {
        cloudSynced: false,
        syncError: extractSupabaseErrorMessage(err),
      };
    }

    void dataService.auditLogs.append(auditEntry).catch((auditErr) => {
      console.warn(
        '[NexOps Audit] Non-blocking avatar removal audit log skipped:',
        extractSupabaseErrorMessage(auditErr),
      );
    });

    if (result.cloudSynced) {
      setAvatarSyncError(null);
      setLastSyncError(null);
      pushToast('Profile Picture Removed', 'Reverted to default user avatar.', 'info');
    } else {
      const warnMsg =
        result.syncError || 'Removed locally; waiting to sync removal to the cloud.';
      setAvatarSyncError(warnMsg);
      setLastSyncError(warnMsg);
      setPendingSyncCount((prev) => Math.max(prev, 1));
      pushToast(
        'Removed Locally · Cloud Sync Pending',
        'Reverted to default avatar locally. Use Retry Sync to update the cloud.',
        'warning',
      );
    }
  };

  const handleRetryAvatarSync = async () => {
    const result = await dataService.profile.retryPendingAvatarSync(
      currentUser,
      state.teamMembers,
    );
    if (result.cloudSynced) {
      setAvatarSyncError(null);
      setLastSyncError(null);
      setPendingSyncCount((prev) => (prev <= 1 ? 0 : prev - 1));
      if (dataService.isSupabaseConfigured()) setDbConnected(true);
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers.map((m) =>
          m.id === currentUser.id ||
          (currentUser.email &&
            m.email.toLowerCase() === currentUser.email.toLowerCase())
            ? { ...m, avatarUrl: result.avatarUrl }
            : m,
        ),
      }));
      setAuthSession((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, avatarUrl: result.avatarUrl };
        dataService.auth.saveSessionSync(updated);
        return updated;
      });
      pushToast(
        'Profile Picture Synced',
        'Your profile picture change is now synchronized with the cloud.',
        'success',
      );
    } else {
      const warnMsg =
        result.syncError || 'Cloud service is still unreachable. Changes remain saved locally.';
      setAvatarSyncError(warnMsg);
      setLastSyncError(warnMsg);
      pushToast('Cloud Sync Retry Failed', warnMsg, 'warning');
    }
  };

  // Workspace Tools Handlers (Gmail, Google Docs, Google Sheets, Google Forms)
  const handleSaveEmailLog = (emailLog: WorkspaceEmailLog) => {
    if (!isApprovedUser) return;
    if (!isStrictWorkspaceEmailParticipant(emailLog, currentUser.email)) return;

    setState((prev) => ({
      ...prev,
      workspaceEmails: [emailLog, ...prev.workspaceEmails],
    }));

    void dataService.workspaceEmails
      .append(emailLog)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      'Corporate Email Recorded',
      `${emailLog.subject} → ${emailLog.toRecipients}`,
      'success',
    );
  };

  // Unified Mail, Live Team Chat & Google Meet Hub Handlers (Zero-Knowledge Participant-Only)
  const handleSendCorporateMail = (payload: SendCorporateMailPayload) => {
    if (!isApprovedUser) return;
    const now = new Date().toISOString();
    const selfEmailLower = currentUser.email.trim().toLowerCase();
    const sanitizedTo = payload.toEmails
      .map((e) => e.trim().toLowerCase())
      .filter((e) => Boolean(e) && e.includes('@') && e !== 'all@nexops.company' && !e.startsWith('dept:'));
    const sanitizedCc = payload.ccEmails
      .map((e) => e.trim().toLowerCase())
      .filter((e) => Boolean(e) && e.includes('@') && e !== 'all@nexops.company' && !e.startsWith('dept:'));
    if (sanitizedTo.length === 0 && sanitizedCc.length === 0) {
      pushToast('Recipient Required', 'Specify at least one valid corporate recipient email.', 'warning');
      return;
    }
    const safeMeetUrl = payload.meetInvite?.url
      ? sanitizeExternalHttpUrl(payload.meetInvite.url)
      : null;
    const safeMeetInvite =
      payload.meetInvite && safeMeetUrl ? { ...payload.meetInvite, url: safeMeetUrl } : undefined;
    const messageId =
      payload.draftId || `mail-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newMail: CorporateMailMessage = {
      id: messageId,
      threadId: payload.threadId || `thr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      parentId: payload.parentId,
      fromUserId: currentUser.id,
      fromName: currentUser.name,
      fromEmail: currentUser.email,
      receiverEmail: sanitizedTo.length === 1 ? sanitizedTo[0] : undefined,
      toEmails: sanitizedTo,
      ccEmails: sanitizedCc,
      subject: payload.subject,
      body: payload.body,
      status: 'sent',
      readBy: [selfEmailLower],
      meetInvite: safeMeetInvite,
      deliveryMethod: payload.deliveryMethod,
      createdAt: now,
      updatedAt: now,
    };

    setState((prev) => ({
      ...prev,
      corporateMails: mergeCorporateMails(prev.corporateMails, [newMail], deletedMailIdsRef.current).filter(
        (m) => isStrictMailParticipant(m, selfEmailLower),
      ),
    }));

    const sendTargetedCommsEvent = (
      recipientEmail: string,
      event: 'mail:upsert' | 'chat:dm',
      payload: unknown,
    ) => {
      const client = supabase;
      const cleanRecipient = recipientEmail.trim().toLowerCase();
      if (!client || !cleanRecipient || cleanRecipient === selfEmailLower) return;
      const targetChannel = client.channel(`nexops-comms-user:${cleanRecipient}`);
      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        void client.removeChannel(targetChannel);
      };
      const timeoutId = window.setTimeout(cleanup, 4000);
      targetChannel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void targetChannel
            .send({ type: 'broadcast', event, payload })
            .finally(() => {
              window.clearTimeout(timeoutId);
              cleanup();
            });
        }
      });
    };

    const uniqueMailRecipients = Array.from(new Set([...sanitizedTo, ...sanitizedCc]));
    for (const recipient of uniqueMailRecipients) {
      sendTargetedCommsEvent(recipient, 'mail:upsert', newMail);
    }

    void dataService.comms
      .saveCorporateMails(
        [newMail],
        currentUser.name,
        undefined,
        Array.from(deletedMailIdsRef.current),
        currentUser.email,
        true,
      )
      .then((syncedMails) => {
        if (dataService.isSupabaseConfigured()) {
          setDbConnected(true);
          setLastSyncError(null);
        }
        setState((prev) => ({
          ...prev,
          corporateMails: mergeCorporateMails(
            syncedMails,
            prev.corporateMails,
            deletedMailIdsRef.current,
          ).filter((m) => isStrictMailParticipant(m, selfEmailLower)),
        }));
      })
      .catch(handleCloudWriteError);

    pushToast('Email Sent', `"${payload.subject}" delivered to ${sanitizedTo.join(', ')}`, 'success');
  };

  const handleSaveCorporateDraft = (payload: SaveCorporateDraftPayload) => {
    if (!isApprovedUser) return;
    const now = new Date().toISOString();
    const selfEmailLower = currentUser.email.trim().toLowerCase();
    const draftId =
      payload.draftId || `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const existing = state.corporateMails.find((m) => m.id === draftId);
    const draft: CorporateMailMessage = {
      id: draftId,
      threadId: payload.threadId || existing?.threadId || `thr-${Date.now()}`,
      parentId: payload.parentId || existing?.parentId,
      fromUserId: currentUser.id,
      fromName: currentUser.name,
      fromEmail: currentUser.email,
      toEmails: payload.toEmails,
      ccEmails: payload.ccEmails,
      subject: payload.subject,
      body: payload.body,
      status: 'draft',
      readBy: [selfEmailLower],
      meetInvite: payload.meetInvite,
      deliveryMethod: 'NexOps Mail',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    deletedMailIdsRef.current.delete(draftId);

    setState((prev) => ({
      ...prev,
      corporateMails: mergeCorporateMails(prev.corporateMails, [draft], deletedMailIdsRef.current).filter(
        (m) => isStrictMailParticipant(m, selfEmailLower),
      ),
    }));

    void dataService.comms
      .saveCorporateMails(
        [draft],
        currentUser.name,
        undefined,
        Array.from(deletedMailIdsRef.current),
        currentUser.email,
        false,
      )
      .then(() => {
        if (dataService.isSupabaseConfigured()) {
          setDbConnected(true);
          setLastSyncError(null);
        }
      })
      .catch(handleCloudWriteError);

    pushToast('Draft Saved', payload.subject || 'Untitled Draft', 'info');
  };

  const handleDeleteCorporateDraft = (draftId: string) => {
    if (!isApprovedUser) return;
    const target = state.corporateMails.find((m) => m.id === draftId);
    const selfLower = currentUser.email.trim().toLowerCase();
    if (!target || target.status !== 'draft' || target.fromEmail.trim().toLowerCase() !== selfLower) {
      denyPermission('Delete another user mail draft', 'Draft Owner');
      return;
    }
    deletedMailIdsRef.current.add(draftId);
    setState((prev) => ({
      ...prev,
      corporateMails: prev.corporateMails.filter((m) => m.id !== draftId),
    }));
    void dataService.comms
      .saveCorporateMails(
        [],
        currentUser.name,
        undefined,
        Array.from(deletedMailIdsRef.current),
        currentUser.email,
        false,
      )
      .then(() => {
        if (dataService.isSupabaseConfigured()) {
          setDbConnected(true);
          setLastSyncError(null);
        }
      })
      .catch(handleCloudWriteError);
    pushToast('Success!', 'Draft permanently deleted.', 'success');
  };

  const handleMoveMailsToTrash = (mailIds: string[]) => {
    if (!isApprovedUser || mailIds.length === 0) return;
    const selfLower = currentUser.email.trim().toLowerCase();
    if (!selfLower) return;
    const idSet = new Set(mailIds);
    const now = new Date().toISOString();
    const changedMails: CorporateMailMessage[] = [];
    const nextMails = state.corporateMails.map((m) => {
      if (!idSet.has(m.id) || !isStrictMailParticipant(m, selfLower)) return m;
      const existingTrashed = Array.isArray(m.trashedBy) ? m.trashedBy : [];
      if (existingTrashed.some((e) => e.trim().toLowerCase() === selfLower)) return m;
      const updated: CorporateMailMessage = {
        ...m,
        trashedBy: [...existingTrashed, selfLower],
        updatedAt: now,
      };
      changedMails.push(updated);
      return updated;
    });
    if (changedMails.length === 0) return;
    setState((prev) => ({
      ...prev,
      corporateMails: nextMails,
    }));
    void dataService.comms
      .saveCorporateMails(
        changedMails,
        currentUser.name,
        undefined,
        Array.from(deletedMailIdsRef.current),
        currentUser.email,
        false,
      )
      .then(() => {
        if (dataService.isSupabaseConfigured()) {
          setDbConnected(true);
          setLastSyncError(null);
        }
      })
      .catch(handleCloudWriteError);
    pushToast(
      'Success!',
      `${changedMails.length} email${changedMails.length === 1 ? '' : 's'} moved to Deleted.`,
      'success',
    );
  };

  const handleRestoreMailsFromTrash = (mailIds: string[]) => {
    if (!isApprovedUser || mailIds.length === 0) return;
    const selfLower = currentUser.email.trim().toLowerCase();
    if (!selfLower) return;
    const idSet = new Set(mailIds);
    const now = new Date().toISOString();
    const changedMails: CorporateMailMessage[] = [];
    const nextMails = state.corporateMails.map((m) => {
      if (!idSet.has(m.id) || !isStrictMailParticipant(m, selfLower)) return m;
      const existingTrashed = Array.isArray(m.trashedBy) ? m.trashedBy : [];
      if (!existingTrashed.some((e) => e.trim().toLowerCase() === selfLower)) return m;
      const updated: CorporateMailMessage = {
        ...m,
        trashedBy: existingTrashed.filter((e) => e.trim().toLowerCase() !== selfLower),
        updatedAt: now,
      };
      changedMails.push(updated);
      return updated;
    });
    if (changedMails.length === 0) return;
    setState((prev) => ({
      ...prev,
      corporateMails: nextMails,
    }));
    void dataService.comms
      .saveCorporateMails(
        changedMails,
        currentUser.name,
        undefined,
        Array.from(deletedMailIdsRef.current),
        currentUser.email,
        false,
      )
      .then(() => {
        if (dataService.isSupabaseConfigured()) {
          setDbConnected(true);
          setLastSyncError(null);
        }
      })
      .catch(handleCloudWriteError);
    pushToast(
      'Success!',
      `${changedMails.length} email${changedMails.length === 1 ? '' : 's'} restored from Deleted.`,
      'success',
    );
  };

  const handleDeleteMailsPermanently = (mailIds: string[]) => {
    if (!isApprovedUser || mailIds.length === 0) return;
    const selfLower = currentUser.email.trim().toLowerCase();
    if (!selfLower) return;
    const idSet = new Set(mailIds);
    const removableIds = state.corporateMails
      .filter((m) => idSet.has(m.id) && isStrictMailParticipant(m, selfLower))
      .map((m) => m.id);
    if (removableIds.length === 0) return;
    const removeSet = new Set(removableIds);
    for (const id of removableIds) {
      deletedMailIdsRef.current.add(id);
    }
    setState((prev) => ({
      ...prev,
      corporateMails: prev.corporateMails.filter((m) => !removeSet.has(m.id)),
    }));
    void dataService.comms
      .saveCorporateMails(
        [],
        currentUser.name,
        undefined,
        Array.from(deletedMailIdsRef.current),
        currentUser.email,
        false,
      )
      .then(() => {
        if (dataService.isSupabaseConfigured()) {
          setDbConnected(true);
          setLastSyncError(null);
        }
      })
      .catch(handleCloudWriteError);
    pushToast(
      'Success!',
      `${removableIds.length} email${removableIds.length === 1 ? '' : 's'} permanently deleted.`,
      'success',
    );
  };

  const handleMarkMailRead = useCallback(
    (mailId: string) => {
      if (!isApprovedUser) return;
      const selfEmailLower = currentUser.email.trim().toLowerCase();
      if (!selfEmailLower) return;
      let changedMail: CorporateMailMessage | null = null;
      setState((prev) => {
        const nextMails = prev.corporateMails.map((m) => {
          if (m.id !== mailId) return m;
          if (!isStrictMailParticipant(m, selfEmailLower)) return m;
          if (m.readBy.some((e) => e.trim().toLowerCase() === selfEmailLower)) return m;
          changedMail = { ...m, readBy: [...m.readBy, selfEmailLower] };
          return changedMail;
        });
        return changedMail ? { ...prev, corporateMails: nextMails } : prev;
      });
      if (changedMail) {
        void dataService.comms
          .saveCorporateMails(
            [changedMail],
            currentUser.name,
            undefined,
            Array.from(deletedMailIdsRef.current),
            currentUser.email,
            false,
          )
          .catch(() => {});
      }
    },
    [currentUser.email, currentUser.name, isApprovedUser],
  );

  const handleLoadDirectThread = useCallback(
    async (peerEmail: string): Promise<void> => {
      if (!isApprovedUser || !teamChatEnabledRef.current) return;
      const selfEmailLower = currentUser.email.trim().toLowerCase();
      const peerEmailLower = peerEmail.trim().toLowerCase();
      if (!selfEmailLower || !peerEmailLower || selfEmailLower === peerEmailLower) {
        return;
      }
      const dmMessages = await dataService.comms.fetchDirectThreadMessages(
        selfEmailLower,
        peerEmailLower,
      );
      const strictlyScoped = dmMessages.filter((m) =>
        isStrictDmThreadMessage(m, selfEmailLower, peerEmailLower),
      );
      setState((prev) => ({
        ...prev,
        chatMessages: mergeChatMessages(prev.chatMessages, strictlyScoped).filter((m) =>
          isStrictChatParticipant(m, selfEmailLower),
        ),
      }));
    },
    [currentUser.email, isApprovedUser],
  );

  const handleSendChatMessage = async (payload: SendChatMessagePayload): Promise<void> => {
    if (!isApprovedUser || !teamChatEnabledRef.current) {
      throw new Error('Messaging is unavailable for your current session.');
    }
    if (payload.roomType === 'dm' && !isDmParticipant(payload.roomId, currentUser.email)) {
      const restrictedMessage = 'You cannot post in a private conversation you are not part of.';
      pushToast('Private DM Restricted', restrictedMessage, 'warning');
      throw new Error(restrictedMessage);
    }
    const now = new Date().toISOString();
    const selfEmailLower = currentUser.email.trim().toLowerCase();
    const receiverEmail =
      payload.roomType === 'dm'
        ? extractDmPeerEmail(payload.roomId, selfEmailLower)
        : undefined;
    if (payload.roomType === 'dm' && (!receiverEmail || receiverEmail === selfEmailLower)) {
      throw new Error('Invalid direct message recipient.');
    }
    const safeChatMeetUrl = payload.meetInvite?.url
      ? sanitizeExternalHttpUrl(payload.meetInvite.url)
      : null;
    const msg: TeamChatMessage = {
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      roomId: payload.roomId,
      roomType: payload.roomType,
      roomLabel: payload.roomLabel,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderEmail: currentUser.email,
      receiverEmail,
      senderRole: currentUser.role,
      senderDepartment: currentUser.department,
      body: payload.body,
      meetInvite:
        payload.meetInvite && safeChatMeetUrl
          ? { ...payload.meetInvite, url: safeChatMeetUrl }
          : undefined,
      readBy: [selfEmailLower],
      createdAt: now,
    };

    if (!isStrictChatParticipant(msg, selfEmailLower)) {
      throw new Error('Message failed participant authorization checks.');
    }

    setState((prev) => ({
      ...prev,
      chatMessages: mergeChatMessages(prev.chatMessages, [msg]).filter((m) =>
        isStrictChatParticipant(m, selfEmailLower),
      ),
    }));

    try {
      const syncedMessages = await dataService.comms.saveChatMessages(
        [msg],
        currentUser.name,
        currentUser.email,
        true,
      );
      if (dataService.isSupabaseConfigured()) {
        setDbConnected(true);
        setLastSyncError(null);
      }
      setState((prev) => ({
        ...prev,
        chatMessages: mergeChatMessages(syncedMessages, prev.chatMessages).filter((m) =>
          isStrictChatParticipant(m, selfEmailLower),
        ),
      }));
    } catch (err) {
      // Roll back optimistic message so failed sends never appear sent
      setState((prev) => ({
        ...prev,
        chatMessages: prev.chatMessages.filter((m) => m.id !== msg.id),
      }));
      handleCloudWriteError(err);
      throw new Error(
        'Unable to send message. Please verify your connection and try again.',
      );
    }

    if (msg.roomType === 'channel' && !msg.roomId.startsWith('dm:')) {
      void commsChannelRef.current?.send({
        type: 'broadcast',
        event: 'chat:message',
        payload: msg,
      });
    } else if (supabase && receiverEmail && receiverEmail !== selfEmailLower) {
      const client = supabase;
      const peerChannel = client.channel(`nexops-comms-user:${receiverEmail}`);
      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        void client.removeChannel(peerChannel);
      };
      const timeoutId = window.setTimeout(cleanup, 4000);
      peerChannel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void peerChannel
            .send({ type: 'broadcast', event: 'chat:dm', payload: msg })
            .finally(() => {
              window.clearTimeout(timeoutId);
              cleanup();
            });
        }
      });
    }
  };

  const handleMarkChatRoomRead = useCallback(
    (roomId: string) => {
      if (!isApprovedUser || !teamChatEnabledRef.current) return;
      const selfEmailLower = currentUser.email.trim().toLowerCase();
      if (!selfEmailLower) return;
      const changedMessages: TeamChatMessage[] = [];
      setState((prev) => {
        const nextMessages = prev.chatMessages.map((msg) => {
          if (msg.roomId !== roomId) return msg;
          if (!isStrictChatParticipant(msg, selfEmailLower)) return msg;
          if (msg.readBy.some((e) => e.trim().toLowerCase() === selfEmailLower)) return msg;
          const updated = { ...msg, readBy: [...msg.readBy, selfEmailLower] };
          changedMessages.push(updated);
          return updated;
        });
        return changedMessages.length > 0 ? { ...prev, chatMessages: nextMessages } : prev;
      });
      if (changedMessages.length > 0) {
        void dataService.comms
          .saveChatMessages(changedMessages, currentUser.name, currentUser.email, false)
          .catch(() => {});
      }
    },
    [currentUser.email, currentUser.name, isApprovedUser],
  );

  const handleStartGoogleMeetSession = (payload: StartGoogleMeetPayload) => {
    if (!isApprovedUser) return;
    const safeMeetUrl = sanitizeExternalHttpUrl(payload.meetUrl);
    if (!safeMeetUrl) {
      pushToast('Invalid Meeting Link', 'Please enter a valid http:// or https:// Google Meet link.', 'warning');
      return;
    }
    const now = new Date().toISOString();
    const maxNum = state.meetings.reduce((max, m) => {
      const match = m.code.match(/^MOM-\d{4}-(\d+)$/);
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 0);
    const code = `MOM-2026-${String(maxNum + 1).padStart(3, '0')}`;
    const newMeeting: MeetingMinute = {
      id: `mom-meet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code,
      title: payload.title,
      meetingDate: getTodayDateString(),
      department: payload.department || currentUser.department,
      facilitator: currentUser.name,
      attendees: payload.attendees.length > 0 ? payload.attendees : [currentUser.name],
      summary: `Google Meet video call launched from ${payload.sourceLabel}.\nMeet Link: ${safeMeetUrl}`,
      decisions: [`Google Meet URL: ${safeMeetUrl}`],
      actionItems: [],
      createdAt: now,
      updatedAt: now,
    };

    const auditEntry = createAuditEvent(
      code,
      'Meet Session Logged',
      `${currentUser.name} started Google Meet "${payload.title}" (${safeMeetUrl}) from ${payload.sourceLabel} and logged MoM ${code}.`,
    );

    setState((prev) => ({
      ...prev,
      meetings: mergeMeetings(prev.meetings, [newMeeting]),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void commsChannelRef.current?.send({
      type: 'broadcast',
      event: 'meet:invite',
      payload: newMeeting,
    });

    void dataService.comms
      .saveMeetSession(newMeeting, currentUser.name, auditEntry)
      .then((syncedMeetings) => {
        if (dataService.isSupabaseConfigured()) {
          setDbConnected(true);
          setLastSyncError(null);
        }
        setState((prev) => ({
          ...prev,
          meetings: mergeMeetings(syncedMeetings, prev.meetings),
        }));
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Google Meet Logged · ${code}`,
      `Opened Meet and recorded session in Meetings & MoM.`,
      'success',
    );
  };

  const handleSaveWorkspaceLink = (link: WorkspaceSavedLink) => {
    if (!isSuperAdminOperator) {
      denyPermission('Add shared workspace links', 'Super Admin');
      return;
    }
    const toolLabel =
      link.toolType === 'docs'
        ? 'Google Docs'
        : link.toolType === 'sheets'
          ? 'Google Sheets'
          : 'Google Forms';
    const auditEntry = createAuditEvent(
      `WORKSPACE-${link.toolType.toUpperCase()}`,
      'Team Updated',
      `Added ${toolLabel} link "${link.title}" (${link.department}) to Workspace Tools.`,
    );

    setState((prev) => ({
      ...prev,
      workspaceLinks: [
        link,
        ...prev.workspaceLinks.filter((existing) => existing.id !== link.id),
      ],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.workspaceLinks
      .upsert(link, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(`${toolLabel} Linked`, link.title, 'success');
  };

  const handleDeleteWorkspaceLink = (linkId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Delete shared workspace links', 'Super Admin');
      return;
    }
    const target = state.workspaceLinks.find((l) => l.id === linkId);
    if (!target) return;
    const auditEntry = createAuditEvent(
      `WORKSPACE-${target.toolType.toUpperCase()}`,
      'Team Updated',
      `Removed shared link "${target.title}" from Workspace Tools.`,
    );

    setState((prev) => ({
      ...prev,
      workspaceLinks: prev.workspaceLinks.filter((l) => l.id !== linkId),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void dataService.workspaceLinks
      .remove(linkId, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast('Workspace Link Removed', target.title, 'info');
  };

  // Task Sub-Tasks Checklist & Threaded Team Comments (@mentions)
  const handleAddSubtask = (requestId: string, title: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Add task sub-tasks', 'Editor or Super Admin');
      return;
    }
    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'update',
        targetId: requestId,
        itemLabel: `${requestId} · Sub-Task`,
        summary: `Add sub-task "${title}" to ${requestId}`,
        diffs: [{ field: 'New Sub-Task', before: '—', after: title }],
        payload: {
          op: 'request_add_subtask',
          requestId,
          title,
        },
      });
      return;
    }
    const now = new Date().toISOString();
    const subtask: TaskSubtask = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      requestId,
      title,
      completed: false,
      createdBy: currentUser.name,
      createdAt: now,
    };
    const auditEntry = createAuditEvent(
      requestId,
      'Subtask Updated',
      `Added sub-task "${title}" to ${requestId}.`,
    );
    setState((prev) => ({
      ...prev,
      subtasks: [...prev.subtasks, subtask],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.subtasks
      .upsert(subtask, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Sub-Task Added', title, 'success');
  };

  const handleToggleSubtask = (subtaskId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Toggle task sub-tasks', 'Editor or Super Admin');
      return;
    }
    const target = state.subtasks.find((s) => s.id === subtaskId);
    if (!target) return;
    const nextCompleted = !target.completed;
    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'update',
        targetId: target.requestId,
        itemLabel: `${target.requestId} · Sub-Task`,
        summary: `${nextCompleted ? 'Complete' : 'Reopen'} sub-task "${target.title}" on ${target.requestId}`,
        diffs: [
          {
            field: target.title,
            before: target.completed ? 'Completed' : 'Open',
            after: nextCompleted ? 'Completed' : 'Open',
          },
        ],
        payload: {
          op: 'request_toggle_subtask',
          requestId: target.requestId,
          subtaskId,
          nextCompleted,
        },
      });
      return;
    }
    const now = new Date().toISOString();
    const updatedSubtask: TaskSubtask = {
      ...target,
      completed: nextCompleted,
      completedBy: nextCompleted ? currentUser.name : undefined,
      completedAt: nextCompleted ? now : undefined,
    };
    const auditEntry = createAuditEvent(
      target.requestId,
      'Subtask Updated',
      `${nextCompleted ? 'Completed' : 'Reopened'} sub-task "${target.title}" on ${target.requestId}.`,
    );
    setState((prev) => ({
      ...prev,
      subtasks: prev.subtasks.map((s) => (s.id === subtaskId ? updatedSubtask : s)),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.subtasks
      .upsert(updatedSubtask, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
  };

  const handleDeleteSubtask = (subtaskId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Remove task sub-tasks', 'Editor or Super Admin');
      return;
    }
    const target = state.subtasks.find((s) => s.id === subtaskId);
    if (!target) return;
    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'update',
        targetId: target.requestId,
        itemLabel: `${target.requestId} · Sub-Task`,
        summary: `Remove sub-task "${target.title}" from ${target.requestId}`,
        diffs: [{ field: 'Sub-Task', before: target.title, after: 'Delete Requested' }],
        payload: {
          op: 'request_delete_subtask',
          requestId: target.requestId,
          subtaskId,
        },
      });
      return;
    }
    const auditEntry = createAuditEvent(
      target.requestId,
      'Subtask Updated',
      `Removed sub-task "${target.title}" from ${target.requestId}.`,
    );
    setState((prev) => ({
      ...prev,
      subtasks: prev.subtasks.filter((s) => s.id !== subtaskId),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.subtasks
      .remove(subtaskId, auditEntry)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
  };

  const handleAddTaskComment = (requestId: string, body: string, mentions: string[]) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Post task discussion comments', 'Editor or Super Admin');
      return;
    }
    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'update',
        targetId: requestId,
        itemLabel: `${requestId} · Discussion Comment`,
        summary: `Post discussion comment on ${requestId}: "${body.slice(0, 80)}${body.length > 80 ? '...' : ''}"`,
        diffs: [{ field: 'Discussion Comment', before: '—', after: body }],
        payload: {
          op: 'request_add_task_comment',
          requestId,
          body,
          mentions,
        },
      });
      return;
    }
    const now = new Date().toISOString();
    const comment: TaskComment = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      requestId,
      authorId: currentUser.id,
      authorName: currentUser.name,
      authorEmail: currentUser.email,
      authorRole: currentUser.role,
      body,
      mentions,
      createdAt: now,
    };
    const auditEntry = createAuditEvent(
      requestId,
      'Comment Added',
      `${currentUser.name} posted team discussion comment on ${requestId}: "${body.slice(0, 120)}${body.length > 120 ? '...' : ''}"`,
    );

    const uniqueMentionEmails = Array.from(
      new Set(
        mentions
          .map((m) => m.trim().toLowerCase())
          .filter((email) => email && email !== currentUser.email.trim().toLowerCase()),
      ),
    );

    const mentionNotifs: AppNotification[] = uniqueMentionEmails.map((recipientEmail, idx) => ({
      id: `notif-mnt-${Date.now()}-${idx}`,
      title: `Mentioned in ${requestId}`,
      message: `${currentUser.name} mentioned you: "${body.slice(0, 100)}${body.length > 100 ? '...' : ''}"`,
      timestamp: now,
      read: false,
      requestId,
      targetSection: 'requests',
      recipientEmail,
      actorEmail: currentUser.email,
      category: 'mention',
      severity: 'info',
    }));

    setState((prev) => ({
      ...prev,
      taskComments: [...prev.taskComments, comment],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [...mentionNotifs, ...prev.notifications],
    }));

    void Promise.all([
      dataService.taskComments.create(comment, auditEntry),
      mentionNotifs.length > 0
        ? dataService.notifications.createMany(mentionNotifs)
        : Promise.resolve(),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      'Comment Posted',
      mentionNotifs.length > 0
        ? `Notified ${mentionNotifs.length} mentioned teammate${mentionNotifs.length === 1 ? '' : 's'}.`
        : `Added discussion note to ${requestId}.`,
      'success',
    );
  };

  // Department Document Vault Handlers
  const handleAddVaultDocument = (item: DocumentVaultItem) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'publish_sops')) {
      denyPermission('Upload Document Vault files', 'Editor or Super Admin');
      return;
    }
    const normalizedItem: DocumentVaultItem = {
      ...item,
      url: sanitizeExternalHttpUrl(item.url) ?? undefined,
      fileDataUrl:
        item.sourceType === 'uploaded_file'
          ? sanitizeSafeUploadDataUrl(item.fileDataUrl) ?? undefined
          : undefined,
      workflowStatus: item.workflowStatus ?? (currentUser.role === 'Admin' ? 'Approved' : 'Submitted'),
      reviewedBy: currentUser.role === 'Admin' ? currentUser.name : item.reviewedBy,
      reviewedAt: currentUser.role === 'Admin' ? item.updatedAt : item.reviewedAt,
    };
    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'vault',
        moduleLabel: 'Document Vault',
        action: 'create',
        targetId: normalizedItem.id,
        itemLabel: normalizedItem.title,
        summary: `Add document "${normalizedItem.title}" to ${normalizedItem.folder} (${normalizedItem.accessTag}, ${normalizedItem.department})`,
        diffs: [
          { field: 'Title', before: '— (New Document)', after: normalizedItem.title },
          { field: 'Folder', before: '—', after: normalizedItem.folder },
          { field: 'Department', before: '—', after: normalizedItem.department },
          { field: 'Access Policy', before: '—', after: normalizedItem.accessTag },
          ...(normalizedItem.fileName ? [{ field: 'File Name', before: '—', after: normalizedItem.fileName }] : []),
        ],
        payload: {
          op: 'vault_create',
          document: normalizedItem,
        },
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const auditEntry = createAuditEvent(
      'DOC-VAULT',
      'Vault Updated',
      `Added "${normalizedItem.title}" to ${normalizedItem.folder} (${normalizedItem.accessTag}, ${normalizedItem.department}).`,
    );
    const vaultNotif: AppNotification = {
      id: `notif-vault-${Date.now()}`,
      title: `Document Uploaded: ${normalizedItem.title}`,
      message: `${currentUser.name} uploaded "${normalizedItem.title}" to ${normalizedItem.folder}.`,
      timestamp: nowIso,
      read: false,
      targetSection: 'vault',
      recipientRole: 'all',
      actorEmail: currentUser.email,
      category: 'system',
      severity: 'info',
    };
    const nextVaultDocs = [normalizedItem, ...state.vaultDocuments];
    setState((prev) => ({
      ...prev,
      vaultDocuments: [normalizedItem, ...prev.vaultDocuments],
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [vaultNotif, ...prev.notifications],
    }));
    void Promise.all([
      dataService.documentVault.upsert(normalizedItem, auditEntry, nextVaultDocs),
      dataService.notifications.create(vaultNotif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Document Added to Vault', `${normalizedItem.title} (${normalizedItem.folder})`, 'success');
  };

  const handleUploadVaultNewVersion = (docId: string, versionMeta: VaultNewVersionPayload) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'publish_sops')) {
      denyPermission('Upload new document version', 'Editor or Super Admin');
      return;
    }
    const target = state.vaultDocuments.find((d) => d.id === docId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const priorVersionEntry: DocumentVersionEntry = {
      version: target.currentVersion || 'v1.0',
      updatedAt: target.updatedAt,
      updatedBy: target.uploadedBy,
      updatedByEmail: target.uploadedByEmail,
      changeNote: versionMeta.changeNote || `Superseded by ${versionMeta.version}`,
      url: target.url,
      fileName: target.fileName,
      fileSize: target.fileSize,
      mimeType: target.mimeType,
      fileDataUrl: target.fileDataUrl,
      storageBucket: target.storageBucket,
      storagePath: target.storagePath,
    };
    const safeNextUrl =
      versionMeta.url !== undefined
        ? sanitizeExternalHttpUrl(versionMeta.url) ?? undefined
        : target.url;
    const safeNextDataUrl =
      versionMeta.fileDataUrl !== undefined
        ? sanitizeSafeUploadDataUrl(versionMeta.fileDataUrl) ?? undefined
        : target.fileDataUrl;
    const updatedDoc: DocumentVaultItem = {
      ...target,
      currentVersion: versionMeta.version.trim() || 'v1.1',
      sourceType: versionMeta.sourceType,
      expiryDate:
        versionMeta.expiryDate !== undefined
          ? versionMeta.expiryDate.trim() || undefined
          : target.expiryDate,
      url: safeNextUrl,
      fileName:
        versionMeta.sourceType === 'uploaded_file'
          ? versionMeta.fileName ?? target.fileName
          : undefined,
      fileSize:
        versionMeta.sourceType === 'uploaded_file'
          ? versionMeta.fileSize ?? target.fileSize
          : undefined,
      mimeType:
        versionMeta.sourceType === 'uploaded_file'
          ? versionMeta.mimeType ?? target.mimeType
          : undefined,
      fileDataUrl: versionMeta.sourceType === 'uploaded_file' ? safeNextDataUrl : undefined,
      storageBucket: versionMeta.storageBucket ?? target.storageBucket,
      storagePath: versionMeta.storagePath ?? target.storagePath,
      storageProvider: versionMeta.storageProvider ?? target.storageProvider,
      uploadedBy: currentUser.name,
      uploadedByEmail: currentUser.email,
      versions: [priorVersionEntry, ...(target.versions ?? [])],
      approvalStamp: undefined,
      updatedAt: nowIso,
    };
    const auditEntry = createAuditEvent(
      'DOC-VAULT',
      'Vault Updated',
      `Uploaded ${updatedDoc.currentVersion} of "${target.title}" (${versionMeta.changeNote || 'Version update'}).`,
    );
    const notif: AppNotification = {
      id: `notif-vault-ver-${Date.now()}`,
      title: `New Version: ${target.title}`,
      message: `${currentUser.name} published ${updatedDoc.currentVersion} in ${target.folder}.`,
      timestamp: nowIso,
      read: false,
      targetSection: 'vault',
      recipientRole: 'all',
      actorEmail: currentUser.email,
      category: 'system',
      severity: 'info',
    };
    const nextVaultDocs = state.vaultDocuments.map((d) => (d.id === docId ? updatedDoc : d));
    setState((prev) => ({
      ...prev,
      vaultDocuments: nextVaultDocs,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notif, ...prev.notifications],
    }));
    void Promise.all([
      dataService.documentVault.upsert(updatedDoc, auditEntry, nextVaultDocs),
      dataService.notifications.create(notif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('New Version Published', `${target.title} (${updatedDoc.currentVersion})`, 'success');
  };

  const handleRequestVaultSignOff = (
    docId: string,
    reviewers: { email: string; name: string }[],
    note?: string,
  ) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'publish_sops')) {
      denyPermission('Request document sign-off', 'Editor or Super Admin');
      return;
    }
    const target = state.vaultDocuments.find((d) => d.id === docId);
    if (!target || reviewers.length === 0) return;

    const nowIso = new Date().toISOString();
    const existingPendingEmails = new Set(
      (target.signOffRequests ?? [])
        .filter((r) => r.status === 'Pending')
        .map((r) => r.reviewerEmail.trim().toLowerCase()),
    );
    const cleanNote = note?.trim() || undefined;
    const newEntries: DocumentSignOffRequest[] = [];
    for (let idx = 0; idx < reviewers.length; idx += 1) {
      const r = reviewers[idx];
      const email = r.email.trim().toLowerCase();
      if (!email || existingPendingEmails.has(email)) continue;
      existingPendingEmails.add(email);
      newEntries.push({
        id: `signoff-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        reviewerEmail: email,
        reviewerName: r.name.trim() || email,
        requestedBy: currentUser.name,
        requestedByEmail: currentUser.email,
        requestedAt: nowIso,
        status: 'Pending',
        note: cleanNote,
      });
    }

    if (newEntries.length === 0) {
      pushToast('Already Pending', 'Selected reviewers already have pending sign-off requests.', 'info');
      return;
    }

    const updatedDoc: DocumentVaultItem = {
      ...target,
      signOffRequests: [...newEntries, ...(target.signOffRequests ?? [])],
      updatedAt: nowIso,
    };

    const auditEntry = createAuditEvent(
      'DOC-VAULT',
      'Vault Updated',
      `Requested sign-off on "${target.title}" from ${newEntries.map((r) => r.reviewerName).join(', ')}${cleanNote ? ` (${cleanNote})` : ''}.`,
    );

    const signOffNotifs: AppNotification[] = newEntries.map((entry, idx) => ({
      id: `notif-signoff-req-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Sign-Off Requested: ${target.title}`,
      message: `${currentUser.name} requested your review & sign-off on "${target.title}" (${target.folder})${cleanNote ? ` — "${cleanNote}"` : ''}.`,
      timestamp: nowIso,
      read: false,
      targetSection: 'vault',
      recipientEmail: entry.reviewerEmail,
      actorEmail: currentUser.email,
      category: 'signoff',
      severity: 'warning',
    }));

    const nextVaultDocs = state.vaultDocuments.map((d) => (d.id === docId ? updatedDoc : d));
    setState((prev) => ({
      ...prev,
      vaultDocuments: nextVaultDocs,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [...signOffNotifs, ...prev.notifications],
    }));

    void Promise.all([
      dataService.documentVault.upsert(updatedDoc, auditEntry, nextVaultDocs),
      ...signOffNotifs.map((n) => dataService.notifications.create(n)),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      'Sign-Off Requested',
      `Notified ${newEntries.length} reviewer${newEntries.length === 1 ? '' : 's'} for "${target.title}".`,
      'success',
    );
  };

  const handleAcknowledgeVaultSignOff = (docId: string, signOffId: string) => {
    if (!isApprovedUser || !currentUser.email.trim()) return;
    const target = state.vaultDocuments.find((d) => d.id === docId);
    const req = target?.signOffRequests?.find((r) => r.id === signOffId);
    if (!target || !req || req.status === 'Acknowledged') return;

    const selfEmail = currentUser.email.trim().toLowerCase();
    if (req.reviewerEmail.trim().toLowerCase() !== selfEmail && !isSuperAdminOperator) {
      pushToast('Assigned Reviewer Only', 'Only the assigned reviewer can sign off this request.', 'warning');
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedDoc: DocumentVaultItem = {
      ...target,
      signOffRequests: (target.signOffRequests ?? []).map((r) =>
        r.id === signOffId ? { ...r, status: 'Acknowledged', signedOffAt: nowIso } : r,
      ),
      updatedAt: nowIso,
    };

    const auditEntry = createAuditEvent(
      'DOC-VAULT',
      'Vault Updated',
      `${currentUser.name} (${currentUser.employeeId}) signed off document "${target.title}" (${target.currentVersion || 'v1.0'}).`,
    );

    const notif: AppNotification = {
      id: `notif-signoff-done-${Date.now()}`,
      title: `Document Signed Off: ${target.title}`,
      message: `${currentUser.name} completed sign-off on "${target.title}" (${target.folder}).`,
      timestamp: nowIso,
      read: false,
      targetSection: 'vault',
      recipientEmail: req.requestedByEmail || undefined,
      recipientRole: req.requestedByEmail ? undefined : 'Admin',
      actorEmail: currentUser.email,
      category: 'signoff',
      severity: 'success',
    };

    const nextVaultDocs = state.vaultDocuments.map((d) => (d.id === docId ? updatedDoc : d));
    setState((prev) => ({
      ...prev,
      vaultDocuments: nextVaultDocs,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notif, ...prev.notifications],
    }));

    void Promise.all([
      dataService.documentVault.upsert(updatedDoc, auditEntry, nextVaultDocs),
      dataService.notifications.create(notif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast('Document Signed Off', `Recorded sign-off for "${target.title}".`, 'success');
  };

  const handleTransitionVaultWorkflow = (
    docId: string,
    nextStatus: WorkflowApprovalStatus,
    reason?: string,
  ) => {
    if (!isSuperAdminOperator) {
      denyPermission('Approve, reject, or review vault documents', 'Super Admin');
      return;
    }
    const target = state.vaultDocuments.find((d) => d.id === docId);
    if (!target) return;
    const cleanReason = reason?.trim() || undefined;
    if (nextStatus === 'Rejected' && (!cleanReason || cleanReason.length < 3)) {
      pushToast(
        'Rejection Reason Required',
        'Please provide a clear rejection reason (at least 3 characters).',
        'warning',
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedDoc: DocumentVaultItem = {
      ...target,
      workflowStatus: nextStatus,
      rejectionReason: nextStatus === 'Rejected' ? cleanReason : undefined,
      reviewedBy: currentUser.name,
      reviewedAt: nowIso,
      approvalStamp: nextStatus === 'Rejected' ? undefined : target.approvalStamp,
      updatedAt: nowIso,
    };

    const auditEntry = createAuditEvent(
      'DOC-VAULT',
      'Vault Updated',
      nextStatus === 'Rejected'
        ? `${currentUser.name} (${currentUser.email}) marked document "${target.title}" as Rejected. Reason: ${cleanReason}`
        : `${currentUser.name} (${currentUser.email}) marked document "${target.title}" as ${nextStatus}.`,
    );

    const notif: AppNotification = {
      id: `notif-vault-wf-${Date.now()}`,
      title: `Document ${nextStatus}: ${target.title}`,
      message:
        nextStatus === 'Rejected'
          ? `Rejected by ${currentUser.name} — Reason: ${cleanReason}`
          : `${currentUser.name} marked "${target.title}" (${target.folder}) as ${nextStatus}.`,
      timestamp: nowIso,
      read: false,
      targetSection: 'vault',
      recipientEmail: target.uploadedByEmail || undefined,
      recipientRole: target.uploadedByEmail ? undefined : 'all',
      actorEmail: currentUser.email,
      category: 'signoff',
      severity: nextStatus === 'Rejected' ? 'danger' : nextStatus === 'Approved' ? 'success' : 'info',
    };

    const nextVaultDocs = state.vaultDocuments.map((d) => (d.id === docId ? updatedDoc : d));
    setState((prev) => ({
      ...prev,
      vaultDocuments: nextVaultDocs,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notif, ...prev.notifications],
    }));

    void Promise.all([
      dataService.documentVault.upsert(updatedDoc, auditEntry, nextVaultDocs),
      dataService.notifications.create(notif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Document ${nextStatus}`,
      nextStatus === 'Rejected' ? `${target.title} — Reason: ${cleanReason}` : `${target.title} marked ${nextStatus}.`,
      nextStatus === 'Rejected' ? 'error' : nextStatus === 'Approved' ? 'success' : 'info',
    );
  };

  const handleDecisionVaultSignOff = (
    docId: string,
    signOffId: string,
    decision: 'Under Review' | 'Approved' | 'Rejected',
    reason?: string,
  ) => {
    if (!isApprovedUser || !currentUser.email.trim()) return;
    const target = state.vaultDocuments.find((d) => d.id === docId);
    const req = target?.signOffRequests?.find((r) => r.id === signOffId);
    if (!target || !req) return;

    const selfEmail = currentUser.email.trim().toLowerCase();
    if (req.reviewerEmail.trim().toLowerCase() !== selfEmail && !isSuperAdminOperator) {
      denyPermission('Review or reject this sign-off request', 'Assigned Reviewer or Super Admin');
      return;
    }

    const cleanReason = reason?.trim() || undefined;
    if (decision === 'Rejected' && (!cleanReason || cleanReason.length < 3)) {
      pushToast(
        'Rejection Reason Required',
        'Please provide a clear rejection reason (at least 3 characters).',
        'warning',
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedDoc: DocumentVaultItem = {
      ...target,
      signOffRequests: (target.signOffRequests ?? []).map((r) =>
        r.id === signOffId
          ? {
              ...r,
              status: decision,
              reviewedBy: currentUser.name,
              reviewedAt: nowIso,
              signedOffAt: decision === 'Approved' ? nowIso : r.signedOffAt,
              rejectionReason: decision === 'Rejected' ? cleanReason : undefined,
            }
          : r,
      ),
      updatedAt: nowIso,
    };

    const auditEntry = createAuditEvent(
      'DOC-VAULT',
      'Vault Updated',
      decision === 'Rejected'
        ? `${currentUser.name} (${currentUser.email}) rejected sign-off on "${target.title}" (${target.currentVersion || 'v1.0'}). Reason: ${cleanReason}`
        : `${currentUser.name} (${currentUser.email}) marked sign-off on "${target.title}" (${target.currentVersion || 'v1.0'}) as ${decision}.`,
    );

    const notif: AppNotification = {
      id: `notif-signoff-dec-${Date.now()}`,
      title: `Document Sign-Off ${decision}: ${target.title}`,
      message:
        decision === 'Rejected'
          ? `Rejected by ${currentUser.name} — Reason: ${cleanReason}`
          : `${currentUser.name} marked sign-off on "${target.title}" as ${decision}.`,
      timestamp: nowIso,
      read: false,
      targetSection: 'vault',
      recipientEmail: req.requestedByEmail || target.uploadedByEmail || undefined,
      recipientRole: req.requestedByEmail || target.uploadedByEmail ? undefined : 'Admin',
      actorEmail: currentUser.email,
      category: 'signoff',
      severity: decision === 'Approved' ? 'success' : decision === 'Rejected' ? 'danger' : 'info',
    };

    const nextVaultDocs = state.vaultDocuments.map((d) => (d.id === docId ? updatedDoc : d));
    setState((prev) => ({
      ...prev,
      vaultDocuments: nextVaultDocs,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notif, ...prev.notifications],
    }));

    void Promise.all([
      dataService.documentVault.upsert(updatedDoc, auditEntry, nextVaultDocs),
      dataService.notifications.create(notif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast(
      `Sign-Off ${decision}`,
      decision === 'Rejected' ? `Reason: ${cleanReason}` : `"${target.title}" updated.`,
      decision === 'Rejected' ? 'error' : decision === 'Approved' ? 'success' : 'info',
    );
  };

  const handleStampVaultDocument = (docId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Digitally stamp Document Vault files', 'Super Admin');
      return;
    }
    const target = state.vaultDocuments.find((d) => d.id === docId);
    if (!target) return;
    const stamp = buildDigitalApprovalStamp();
    const updatedDoc: DocumentVaultItem = {
      ...target,
      approvalStamp: stamp,
      updatedAt: stamp.stampedAt,
    };
    const auditEntry = createAuditEvent(
      'DOC-VAULT',
      'Vault Updated',
      `Applied Super Admin Digital Approval Stamp to "${target.title}" (${target.currentVersion || 'v1.0'}).`,
    );
    const notif: AppNotification = {
      id: `notif-vault-stamp-${Date.now()}`,
      title: `Document Stamped: ${target.title}`,
      message: `${currentUser.name} verified & approved "${target.title}".`,
      timestamp: stamp.stampedAt,
      read: false,
      targetSection: 'vault',
      recipientEmail: target.uploadedByEmail || undefined,
      recipientRole: target.uploadedByEmail ? undefined : 'all',
      actorEmail: currentUser.email,
      category: 'system',
      severity: 'success',
    };
    const nextVaultDocs = state.vaultDocuments.map((d) => (d.id === docId ? updatedDoc : d));
    setState((prev) => ({
      ...prev,
      vaultDocuments: nextVaultDocs,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [notif, ...prev.notifications],
    }));
    void Promise.all([
      dataService.documentVault.upsert(updatedDoc, auditEntry, nextVaultDocs),
      dataService.notifications.create(notif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Document Verified & Stamped', `${target.title} signed by Super Admin.`, 'success');
  };

  const handleDeleteVaultDocument = (itemId: string) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'publish_sops')) {
      denyPermission('Delete Document Vault items', 'Editor or Super Admin');
      return;
    }
    const target = state.vaultDocuments.find((d) => d.id === itemId);
    if (!target) return;
    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'vault',
        moduleLabel: 'Document Vault',
        action: 'delete',
        targetId: itemId,
        itemLabel: target.title,
        summary: `Delete document "${target.title}" from ${target.folder}`,
        diffs: [
          {
            field: 'Document Record',
            before: `${target.title} (${target.folder})`,
            after: 'Delete Requested',
          },
        ],
        payload: {
          op: 'vault_delete',
          documentId: itemId,
        },
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const binEntry: RecycleBinItem = {
      id: `bin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemType: 'vault',
      itemId: target.id,
      title: target.title,
      department: target.department,
      deletedBy: currentUser.name,
      deletedByEmail: currentUser.email,
      deletedAt: nowIso,
      expiresAt: createRecycleBinExpiry(nowIso),
      payload: target,
    };
    const nextRecycleBin = pruneExpiredRecycleBin([binEntry, ...(state.recycleBin ?? [])]);
    const auditEntry = createAuditEvent(
      'DOC-VAULT',
      'Vault Updated',
      `Moved "${target.title}" from ${target.folder} to 30-day Recycle Bin.`,
    );
    const remainingVaultDocs = state.vaultDocuments.filter((d) => d.id !== itemId);
    setState((prev) => ({
      ...prev,
      vaultDocuments: remainingVaultDocs,
      recycleBin: nextRecycleBin,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all([
      dataService.documentVault.remove(itemId, auditEntry, undefined, remainingVaultDocs),
      dataService.recycleBin.saveAll(nextRecycleBin, currentUser.name),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Moved to Recycle Bin', `${target.title} (30-day retention).`, 'info');
  };

  const handleRestoreRecycleItem = (binId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Restore Recycle Bin items', 'Super Admin');
      return;
    }
    const binEntry = (state.recycleBin ?? []).find((b) => b.id === binId);
    if (!binEntry) return;
    const nowIso = new Date().toISOString();
    const nextRecycleBin = (state.recycleBin ?? []).filter((b) => b.id !== binId);
    const auditEntry = createAuditEvent(
      'SYS-RECYCLE-BIN',
      'Team Updated',
      `Restored ${binEntry.itemType} item "${binEntry.title}" from 30-day Recycle Bin.`,
    );
    const cloudTasks: Promise<unknown>[] = [
      dataService.recycleBin.saveAll(nextRecycleBin, currentUser.name, auditEntry),
    ];

    let nextVaultDocs = state.vaultDocuments;
    let nextAnnouncements = state.announcements;
    let nextCalendarEvents = state.calendarEvents;
    let nextMeetings = state.meetings;

    if (binEntry.itemType === 'vault') {
      const restoredDoc: DocumentVaultItem = {
        ...(binEntry.payload as DocumentVaultItem),
        updatedAt: nowIso,
      };
      nextVaultDocs = state.vaultDocuments.some((d) => d.id === restoredDoc.id)
        ? state.vaultDocuments
        : [restoredDoc, ...state.vaultDocuments];
      cloudTasks.push(dataService.documentVault.upsert(restoredDoc, undefined, nextVaultDocs));
    } else if (binEntry.itemType === 'announcement') {
      const restoredAnn: CompanyAnnouncement = {
        ...(binEntry.payload as CompanyAnnouncement),
        updatedAt: nowIso,
      };
      nextAnnouncements = state.announcements.some((a) => a.id === restoredAnn.id)
        ? state.announcements
        : [restoredAnn, ...state.announcements];
      cloudTasks.push(dataService.announcements.upsert(restoredAnn, nextAnnouncements));
    } else if (binEntry.itemType === 'calendar') {
      const restoredEv: CalendarEvent = {
        ...(binEntry.payload as CalendarEvent),
        updatedAt: nowIso,
      };
      deletedCalendarIdsRef.current.delete(restoredEv.id);
      nextCalendarEvents = mergeCalendarEvents(
        state.calendarEvents,
        [restoredEv],
        deletedCalendarIdsRef.current,
      );
      cloudTasks.push(
        dataService.calendar.saveEvents(
          nextCalendarEvents,
          currentUser.name,
          undefined,
          Array.from(deletedCalendarIdsRef.current),
        ),
      );
    } else if (binEntry.itemType === 'meeting') {
      const restoredMom: MeetingMinute = {
        ...(binEntry.payload as MeetingMinute),
        updatedAt: nowIso,
      };
      nextMeetings = mergeMeetings(state.meetings, [restoredMom]);
      cloudTasks.push(dataService.meetings.upsert(restoredMom));
    }

    setState((prev) => ({
      ...prev,
      vaultDocuments: nextVaultDocs,
      announcements: nextAnnouncements,
      calendarEvents: nextCalendarEvents,
      meetings: nextMeetings,
      recycleBin: nextRecycleBin,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    void Promise.all(cloudTasks)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Item Restored', `"${binEntry.title}" restored to workspace.`, 'success');
  };

  const handlePurgeRecycleItem = (binId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Permanently purge Recycle Bin items', 'Super Admin');
      return;
    }
    const binEntry = (state.recycleBin ?? []).find((b) => b.id === binId);
    if (!binEntry) return;
    const nextRecycleBin = (state.recycleBin ?? []).filter((b) => b.id !== binId);
    const auditEntry = createAuditEvent(
      'SYS-RECYCLE-BIN',
      'Team Updated',
      `Permanently purged ${binEntry.itemType} item "${binEntry.title}" from Recycle Bin.`,
    );
    const cloudTasks: Promise<unknown>[] = [
      dataService.recycleBin.saveAll(nextRecycleBin, currentUser.name, auditEntry),
    ];
    if (binEntry.itemType === 'vault') {
      cloudTasks.push(
        dataService.documentVault.remove(
          binEntry.itemId,
          undefined,
          binEntry.payload as DocumentVaultItem,
          state.vaultDocuments,
        ),
      );
    }
    setState((prev) => ({
      ...prev,
      recycleBin: nextRecycleBin,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all(cloudTasks)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast('Permanently Purged', `"${binEntry.title}" deleted permanently.`, 'info');
  };

  const handleSaveCvToEmployee = (
    cv: FixedCvFormData,
  ): { employeeId: string; name: string } | null => {
    const cleanName = cv.fullName.trim();
    if (!cleanName) return null;
    const slug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.+|\.+$/g, '') || 'candidate';
    const cleanEmail = cv.email.trim() || `${slug}@nexops-enterprise.local`;
    const seqNum = state.teamMembers.length + 1;
    const employeeId = `NX-CV-${String(seqNum).padStart(4, '0')}`;
    const member: TeamMember = {
      id: `cv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      employeeId,
      name: cleanName,
      email: cleanEmail,
      role: 'Viewer',
      approvalStatus: 'approved',
      isSuperAdmin: false,
      approvedBy: currentUser.name,
      approvedAt: new Date().toISOString(),
      department: branding.departments[0] || 'Operations',
      title: cv.designation.trim() || 'Candidate',
      signOffTitle: cv.designation.trim() || 'Employee',
      active: true,
      lastActive: 'Just added from CV',
      lastActiveAt: new Date().toISOString(),
    };
    const summaryBits = [
      cv.phone.trim() ? `Phone: ${cv.phone.trim()}` : '',
      cv.cityLocation.trim() ? `Location: ${cv.cityLocation.trim()}` : '',
      cv.yearsOfExperience.trim() ? `Exp: ${cv.yearsOfExperience.trim()}` : '',
      cv.education.trim()
        ? `Education: ${cv.education.trim().replace(/\s+/g, ' ').slice(0, 120)}`
        : '',
      cv.skills.trim()
        ? `Skills: ${cv.skills.trim().replace(/\s+/g, ' ').slice(0, 120)}`
        : '',
    ].filter(Boolean);
    const auditEntry = createAuditEvent(
      'CV-EMPLOYEE-ADD',
      'Team Updated',
      `${currentUser.name} saved CV record for ${member.name} (${employeeId}, ${member.email})${summaryBits.length > 0 ? ` — ${summaryBits.join(' | ')}` : ''}.`,
      currentUser.role,
    );
    setState((prev) => ({
      ...prev,
      teamMembers: upsertTeamMemberStable(prev.teamMembers, member),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    pushToast(
      `Saved to Our Employee (${employeeId})`,
      `${member.name} (${member.title}) has been added to Our Employee.`,
      'success',
    );
    return { employeeId, name: member.name };
  };

  const getScopedNotificationIds = () => {
    const userEmail = currentUser.email.trim().toLowerCase();
    return state.notifications
      .filter((n) => {
        if (n.recipientEmail) {
          return n.recipientEmail.trim().toLowerCase() === userEmail;
        }
        if (n.recipientRole && n.recipientRole !== 'all') {
          return n.recipientRole === currentUser.role;
        }
        return true;
      })
      .map((n) => n.id);
  };

  const handleMarkAllRead = () => {
    const visibleIds = getScopedNotificationIds();
    if (visibleIds.length === 0) return;
    void dataService.notifications.markAllRead(visibleIds);
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        visibleIds.includes(n.id) ? { ...n, read: true } : n,
      ),
    }));
    pushToast('Notifications Read', 'All notifications marked as read.', 'info');
  };

  const handleClearNotifications = () => {
    const visibleIds = getScopedNotificationIds();
    if (visibleIds.length === 0) return;
    void dataService.notifications.clearAll(visibleIds);
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => !visibleIds.includes(n.id)),
    }));
    pushToast('Notifications Cleared', 'Cleared your notification feed.', 'info');
  };

  const handleSelectNotification = (notification: AppNotification) => {
    if (
      notification.recipientEmail &&
      notification.recipientEmail.trim().toLowerCase() !== currentUser.email.trim().toLowerCase()
    ) {
      return;
    }
    if (
      notification.recipientRole &&
      notification.recipientRole !== 'all' &&
      !isSuperAdminOperator &&
      notification.recipientRole !== currentUser.role
    ) {
      return;
    }
    void dataService.notifications.markRead(notification.id);
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notification.id ? { ...n, read: true } : n,
      ),
    }));
    if (notification.requestId) {
      navigateWithLogoTransition('requests');
      setSelectedRequestId(notification.requestId);
    } else if (notification.targetSection) {
      if (
        (notification.targetSection === 'settings' ||
          notification.targetSection === 'audit' ||
          notification.targetSection === 'bottleneck_radar') &&
        !isSuperAdminOperator
      ) {
        denyPermission(
          notification.targetSection === 'settings'
            ? 'Admin Control Center'
            : notification.targetSection === 'bottleneck_radar'
              ? 'Bottleneck Radar'
              : 'Activity Audit Trail',
          'Super Admin',
        );
        return;
      }
      navigateWithLogoTransition(notification.targetSection);
    }
  };

  const handleInspectRequestById = (requestId: string) => {
    const found = state.requests.find((r) => r.id === requestId);
    if (found) {
      navigateWithLogoTransition('requests');
      setSelectedRequestId(found.id);
    } else {
      pushToast('Request Not Found', `${requestId} is not present in the active queue.`, 'warning');
    }
  };

  // Bulk Priority Update
  const handleBulkUpdatePriority = (requestIds: string[], nextPriority: Priority) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'approve_requests')) {
      denyPermission('Bulk-update request priority', 'Super Admin');
      return;
    }
    if (requestIds.length === 0) return;
    const now = new Date().toISOString();
    const auditEntries: AuditEvent[] = [];

    setState((prev) => {
      const updatedRequests = prev.requests.map((req) => {
        if (!requestIds.includes(req.id)) return req;
        const entry = createAuditEvent(
          req.id,
          'Status Changed',
          `Bulk priority update: ${req.priority} → ${nextPriority}.`,
          prev.activeRole,
          prev.teamMembers,
        );
        auditEntries.push(entry);
        return {
          ...req,
          priority: nextPriority,
          updatedAt: now,
          auditTrail: [...req.auditTrail, entry],
        };
      });

      return {
        ...prev,
        requests: updatedRequests,
        globalAuditLogs: [...auditEntries.slice().reverse(), ...prev.globalAuditLogs],
      };
    });

    const syncEntries = requestIds.map((id) =>
      createAuditEvent(
        id,
        'Status Changed',
        `Bulk priority update to ${nextPriority}.`,
        state.activeRole,
      ),
    );
    void dataService.requests
      .bulkUpdatePriority(requestIds, nextPriority, now, syncEntries)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      `Updated ${requestIds.length} Request${requestIds.length > 1 ? 's' : ''}`,
      `Assigned ${nextPriority} priority and recorded audit entries.`,
      'success',
    );
  };

  // Bulk CSV Import
  const handleImportRequests = (rows: ImportedRequestRow[]) => {
    if (!hasWorkspacePermission(currentUser.role, currentUser.email, state.permissionMatrix, 'create_requests')) {
      denyPermission('Bulk-import operational requests', 'Editor or Super Admin');
      return;
    }
    if (rows.length === 0) return;
    const now = new Date().toISOString();
    const baseId = generateNextRequestId(state.requests);
    const idMatch = baseId.match(/^(REQ-\d{4}-)(\d+)$/);
    const startNumber = idMatch ? parseInt(idMatch[2], 10) : 1;
    const prefix = idMatch ? idMatch[1] : 'REQ-2026-';

    const newRequests: OperationalRequest[] = [];
    const auditEntries: AuditEvent[] = [];

    rows.forEach((row, idx) => {
      const newId = `${prefix}${String(startNumber + idx).padStart(3, '0')}`;
      const reviewerResolution = resolveEffectiveReviewer(
        row.assignedReviewer || defaultReviewerName,
        state.teamMembers,
      );
      const auditEntry = createAuditEvent(
        newId,
        'Created',
        `Imported operational request ${newId} ("${row.title}") via CSV bulk upload (${row.status}).`,
      );
      const newReq: OperationalRequest = {
        id: newId,
        title: row.title,
        category: row.category,
        department: row.department,
        submittedBy: row.submittedBy || currentActor.name,
        submitterId: currentActor.id,
        assignedReviewer: reviewerResolution.assignedReviewer,
        delegatedFromReviewer: reviewerResolution.delegatedFromReviewer,
        priority: row.priority,
        status: row.status,
        dueDate: row.dueDate,
        createdAt: now,
        updatedAt: now,
        description: row.description,
        deliverableUrl: sanitizeExternalHttpUrl(row.deliverableUrl) ?? '',
        checklist: row.checklist.map((item, cIdx) => ({
          id: `chk-${newId}-${cIdx + 1}`,
          label: item.label,
          mandatory: item.mandatory,
          checked: false,
        })),
        auditTrail: [auditEntry],
      };
      newRequests.push(newReq);
      auditEntries.push(auditEntry);
    });

    if (currentUser.role === 'Editor') {
      submitEditorChangeProposal({
        module: 'requests',
        moduleLabel: 'Operational Requests',
        action: 'create',
        targetId: newRequests[0]?.id || 'CSV-IMPORT',
        itemLabel: `CSV Bulk Import (${newRequests.length} Requests)`,
        summary: `Import ${newRequests.length} operational request(s) via CSV (${newRequests[0]?.id}–${newRequests[newRequests.length - 1]?.id})`,
        diffs: [
          {
            field: 'Batch Size',
            before: '— (CSV Import)',
            after: `${newRequests.length} operational requests`,
          },
          ...newRequests.slice(0, 4).map((r) => ({
            field: r.id,
            before: '—',
            after: `${r.title} (${r.department} · ${r.priority})`,
          })),
        ],
        payload: {
          op: 'request_bulk_import',
          requests: newRequests,
        },
      });
      setImportModalOpen(false);
      setActiveSection('requests');
      return;
    }

    const notification: AppNotification = {
      id: `notif-${Date.now()}`,
      title: `CSV Bulk Import (${newRequests.length} Requests)`,
      message: `${currentActor.name} imported ${newRequests.length} operational requests (${newRequests[0].id}–${newRequests[newRequests.length - 1].id}).`,
      timestamp: now,
      read: false,
      requestId: newRequests[0].id,
      severity: 'info',
    };

    setState((prev) => ({
      ...prev,
      requests: [...newRequests, ...prev.requests],
      globalAuditLogs: [...auditEntries, ...prev.globalAuditLogs],
      notifications: [notification, ...prev.notifications],
    }));

    void dataService.requests
      .bulkCreate(newRequests, auditEntries, notification)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    setImportModalOpen(false);
    setActiveSection('requests');
    pushToast(
      `Imported ${newRequests.length} Requests`,
      `Assigned IDs ${newRequests[0].id} through ${newRequests[newRequests.length - 1].id}.`,
      'success',
    );
  };

  // Super Admin Maker-Checker Approval & Rejection Handlers
  const handleApproveEditorChange = (changeId: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Approve Editor Maker-Checker changes', 'Super Admin');
      return;
    }
    const chg = state.pendingEditorChanges.find((c) => c.id === changeId);
    if (!chg || chg.status !== 'pending') return;

    const now = new Date().toISOString();
    const targetSectionMap: Record<PendingEditorChangeModule, NavSection> = {
      requests: 'requests',
      projects: 'projects',
      assets: 'assets',
      sops: 'sops',
      vault: 'vault',
      meetings: 'meetings',
    };

    const approvalAudit = createAuditEvent(
      chg.targetId || chg.module.toUpperCase(),
      'Team Updated',
      `Approved & applied Editor proposal by ${chg.editorName} (${chg.editorEmail}) in ${chg.moduleLabel}: ${chg.summary}`,
    );

    const editorNotif: AppNotification = {
      id: `notif-ed-app-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Edit Approved · ${chg.moduleLabel}`,
      message: `${currentUser.name} approved and published your change: ${chg.summary}`,
      timestamp: now,
      read: false,
      targetSection: targetSectionMap[chg.module],
      recipientEmail: chg.editorEmail,
      actorEmail: currentUser.email,
      category: 'editor_approval',
      severity: 'success',
    };

    const nextPendingChanges: PendingEditorChange[] = state.pendingEditorChanges.map((c) =>
      c.id === changeId
        ? { ...c, status: 'approved', reviewedBy: currentUser.name, reviewedAt: now }
        : c,
    );

    let nextRequests = state.requests;
    let nextProjects = state.projects;
    let nextAssets = state.assets;
    let nextSops = state.sops;
    let nextVault = state.vaultDocuments;
    let nextMeetings = state.meetings;
    let nextSubtasks = state.subtasks;
    let nextTaskComments = state.taskComments;
    let nextRecycleBin = state.recycleBin ?? [];
    const extraNotifications: AppNotification[] = [editorNotif];
    const cloudTasks: Promise<unknown>[] = [
      dataService.editorChanges.saveAll(nextPendingChanges, currentUser.name, approvalAudit),
      dataService.notifications.create(editorNotif),
    ];

    const p = chg.payload;
    switch (p.op) {
      case 'request_create': {
        const collision = state.requests.some((r) => r.id === p.request.id);
        const resolvedId = collision ? generateNextRequestId(state.requests) : p.request.id;
        const createdReq: OperationalRequest = {
          ...p.request,
          id: resolvedId,
          updatedAt: now,
          checklist: p.request.checklist.map((c, idx) => ({
            ...c,
            id: collision ? `chk-${resolvedId}-${idx + 1}` : c.id,
          })),
          auditTrail: [...p.request.auditTrail, approvalAudit],
        };
        nextRequests = [createdReq, ...state.requests];
        if (createdReq.assetId || createdReq.assetTag) {
          const linkedAsset = state.assets.find(
            (ast) => ast.id === createdReq.assetId || ast.tag === createdReq.assetTag,
          );
          if (linkedAsset) {
            const updatedAst: CompanyAsset = {
              ...linkedAsset,
              updatedAt: now,
              history: [
                {
                  id: `ah-req-${Date.now()}`,
                  timestamp: now,
                  actorName: chg.editorName,
                  eventType: 'Request Linked',
                  details: `Linked to ${createdReq.category} ${resolvedId} ("${createdReq.title}") — Approved by ${currentUser.name}.`,
                  requestId: resolvedId,
                },
                ...linkedAsset.history,
              ],
            };
            nextAssets = state.assets.map((ast) => (ast.id === updatedAst.id ? updatedAst : ast));
            cloudTasks.push(dataService.assets.upsert(updatedAst));
          }
        }
        cloudTasks.push(dataService.requests.create(createdReq, approvalAudit, null));
        break;
      }
      case 'request_bulk_import': {
        const baseId = generateNextRequestId(state.requests);
        const idMatch = baseId.match(/^(REQ-\d{4}-)(\d+)$/);
        const startNum = idMatch ? parseInt(idMatch[2], 10) : 1;
        const prefix = idMatch ? idMatch[1] : 'REQ-2026-';
        const importedReqs = p.requests.map((r, idx) => {
          const exists = state.requests.some((ex) => ex.id === r.id);
          const resolvedId = exists ? `${prefix}${String(startNum + idx).padStart(3, '0')}` : r.id;
          return {
            ...r,
            id: resolvedId,
            updatedAt: now,
            checklist: r.checklist.map((c, cIdx) => ({
              ...c,
              id: exists ? `chk-${resolvedId}-${cIdx + 1}` : c.id,
            })),
            auditTrail: [...r.auditTrail, approvalAudit],
          };
        });
        nextRequests = [...importedReqs, ...state.requests];
        cloudTasks.push(dataService.requests.bulkCreate(importedReqs, [approvalAudit], null));
        break;
      }
      case 'request_update': {
        const target = state.requests.find((r) => r.id === p.requestId);
        if (target) {
          const updatedReq: OperationalRequest = {
            ...target,
            ...p.patch,
            updatedAt: now,
            auditTrail: [...target.auditTrail, approvalAudit],
          };
          nextRequests = state.requests.map((r) => (r.id === p.requestId ? updatedReq : r));
          cloudTasks.push(dataService.requests.updateContent(updatedReq, approvalAudit));
        }
        break;
      }
      case 'request_delete': {
        nextRequests = state.requests.filter((r) => r.id !== p.requestId);
        nextSubtasks = state.subtasks.filter((st) => st.requestId !== p.requestId);
        nextTaskComments = state.taskComments.filter((cmt) => cmt.requestId !== p.requestId);
        if (selectedRequestId === p.requestId) setSelectedRequestId(null);
        cloudTasks.push(dataService.requests.remove(p.requestId, approvalAudit));
        break;
      }
      case 'request_toggle_checklist': {
        const target = state.requests.find((r) => r.id === p.requestId);
        if (target) {
          const updatedChecklist = target.checklist.map((chk) =>
            chk.id === p.itemId
              ? {
                  ...chk,
                  checked: p.nextChecked,
                  verifiedBy: p.nextChecked ? `${chg.editorName} (Approved by ${currentUser.name})` : undefined,
                  verifiedAt: p.nextChecked ? now : undefined,
                }
              : chk,
          );
          nextRequests = state.requests.map((r) =>
            r.id === p.requestId
              ? { ...r, updatedAt: now, checklist: updatedChecklist, auditTrail: [...r.auditTrail, approvalAudit] }
              : r,
          );
          cloudTasks.push(
            dataService.checklists.updateRequestChecklist(
              p.requestId,
              updatedChecklist,
              now,
              approvalAudit,
            ),
          );
        }
        break;
      }
      case 'request_update_financials': {
        const target = state.requests.find((r) => r.id === p.requestId);
        if (target) {
          nextRequests = state.requests.map((r) =>
            r.id === p.requestId
              ? { ...r, actualSpend: p.actualSpend, updatedAt: now, auditTrail: [...r.auditTrail, approvalAudit] }
              : r,
          );
          dataService.requests.updateMetaSync(p.requestId, { actualSpend: p.actualSpend });
          cloudTasks.push(
            dataService.requests.syncMetaCloud(p.requestId, { actualSpend: p.actualSpend }, currentUser.name),
          );
        }
        break;
      }
      case 'request_add_subtask': {
        const subtask: TaskSubtask = {
          id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          requestId: p.requestId,
          title: p.title,
          completed: false,
          createdBy: chg.editorName,
          createdAt: now,
        };
        nextSubtasks = [...state.subtasks, subtask];
        cloudTasks.push(dataService.subtasks.upsert(subtask, approvalAudit));
        break;
      }
      case 'request_toggle_subtask': {
        const target = state.subtasks.find((s) => s.id === p.subtaskId);
        if (target) {
          const updatedSubtask: TaskSubtask = {
            ...target,
            completed: p.nextCompleted,
            completedBy: p.nextCompleted ? chg.editorName : undefined,
            completedAt: p.nextCompleted ? now : undefined,
          };
          nextSubtasks = state.subtasks.map((s) => (s.id === p.subtaskId ? updatedSubtask : s));
          cloudTasks.push(dataService.subtasks.upsert(updatedSubtask, approvalAudit));
        }
        break;
      }
      case 'request_delete_subtask': {
        nextSubtasks = state.subtasks.filter((s) => s.id !== p.subtaskId);
        cloudTasks.push(dataService.subtasks.remove(p.subtaskId, approvalAudit));
        break;
      }
      case 'request_add_comment': {
        nextRequests = state.requests.map((r) =>
          r.id === p.requestId
            ? {
                ...r,
                updatedAt: now,
                auditTrail: [
                  ...r.auditTrail,
                  {
                    ...approvalAudit,
                    actionType: 'Comment Added',
                    actorName: chg.editorName,
                    actorEmail: chg.editorEmail,
                    actorRole: 'Editor',
                    details: `${p.comment} (Approved by ${currentUser.name})`,
                  },
                ],
              }
            : r,
        );
        break;
      }
      case 'request_add_task_comment': {
        const comment: TaskComment = {
          id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          requestId: p.requestId,
          authorId: chg.editorId,
          authorName: chg.editorName,
          authorEmail: chg.editorEmail,
          authorRole: 'Editor',
          body: p.body,
          mentions: p.mentions,
          createdAt: now,
        };
        nextTaskComments = [...state.taskComments, comment];
        const uniqueMentionEmails = Array.from(
          new Set(
            p.mentions
              .map((m) => m.trim().toLowerCase())
              .filter((email) => email && email !== chg.editorEmail.trim().toLowerCase()),
          ),
        );
        const mentionNotifs: AppNotification[] = uniqueMentionEmails.map((recipientEmail, idx) => ({
          id: `notif-mnt-${Date.now()}-${idx}`,
          title: `Mentioned in ${p.requestId}`,
          message: `${chg.editorName} mentioned you: "${p.body.slice(0, 100)}${p.body.length > 100 ? '...' : ''}"`,
          timestamp: now,
          read: false,
          requestId: p.requestId,
          targetSection: 'requests',
          recipientEmail,
          actorEmail: chg.editorEmail,
          category: 'mention',
          severity: 'info',
        }));
        extraNotifications.push(...mentionNotifs);
        cloudTasks.push(dataService.taskComments.create(comment, approvalAudit));
        if (mentionNotifs.length > 0) {
          cloudTasks.push(dataService.notifications.createMany(mentionNotifs));
        }
        break;
      }
      case 'project_create': {
        const createdProject: CompanyProject = { ...p.project, updatedAt: now };
        nextProjects = [createdProject, ...state.projects];
        cloudTasks.push(dataService.projects.upsert(createdProject, approvalAudit));
        break;
      }
      case 'project_update': {
        const target = state.projects.find((pr) => pr.id === p.projectId);
        if (target) {
          const updatedProject: CompanyProject = { ...target, ...p.patch, updatedAt: now };
          nextProjects = state.projects.map((pr) => (pr.id === p.projectId ? updatedProject : pr));
          nextRequests = state.requests.map((r) =>
            r.projectId === p.projectId
              ? { ...r, projectCode: updatedProject.code, projectName: updatedProject.name }
              : r,
          );
          cloudTasks.push(dataService.projects.upsert(updatedProject, approvalAudit));
        }
        break;
      }
      case 'project_delete': {
        nextProjects = state.projects.filter((pr) => pr.id !== p.projectId);
        cloudTasks.push(dataService.projects.remove(p.projectId, approvalAudit));
        break;
      }
      case 'asset_create': {
        const createdAsset: CompanyAsset = { ...p.asset, updatedAt: now };
        nextAssets = [createdAsset, ...state.assets];
        cloudTasks.push(dataService.assets.upsert(createdAsset, approvalAudit));
        break;
      }
      case 'asset_transfer': {
        const target = state.assets.find((a) => a.id === p.assetId);
        if (target) {
          const noteSuffix = p.patch.notes ? ` Note: ${p.patch.notes}` : '';
          const historyEntry: AssetHistoryEntry = {
            id: `ah-tx-${Date.now()}`,
            timestamp: now,
            actorName: `${chg.editorName} (Approved by ${currentUser.name})`,
            eventType: 'Assigned / Transferred',
            details: `Custody updated from "${target.assignedTo}" to "${p.patch.assignedTo}" (${p.patch.department}, Status: ${p.patch.status}, Condition: ${p.patch.condition}).${noteSuffix}`,
          };
          const updatedAsset: CompanyAsset = {
            ...target,
            assignedTo: p.patch.assignedTo,
            department: p.patch.department,
            condition: p.patch.condition,
            status: p.patch.status,
            updatedAt: now,
            history: [historyEntry, ...target.history],
          };
          nextAssets = state.assets.map((a) => (a.id === p.assetId ? updatedAsset : a));
          cloudTasks.push(dataService.assets.upsert(updatedAsset, approvalAudit));
        }
        break;
      }
      case 'asset_maintenance': {
        const target = state.assets.find((a) => a.id === p.assetId);
        if (target) {
          const historyEntry: AssetHistoryEntry = {
            id: `ah-mnt-${Date.now()}`,
            timestamp: now,
            actorName: `${chg.editorName} (Approved by ${currentUser.name})`,
            eventType: 'Maintenance Logged',
            details: `Maintenance log (${p.patch.status} · Condition: ${p.patch.condition}): ${p.patch.notes}`,
          };
          const updatedAsset: CompanyAsset = {
            ...target,
            condition: p.patch.condition,
            status: p.patch.status,
            updatedAt: now,
            history: [historyEntry, ...target.history],
          };
          nextAssets = state.assets.map((a) => (a.id === p.assetId ? updatedAsset : a));
          cloudTasks.push(dataService.assets.upsert(updatedAsset, approvalAudit));
        }
        break;
      }
      case 'sop_create': {
        const createdSop: SopDocument = { ...p.sop, updatedAt: now };
        nextSops = [createdSop, ...state.sops];
        cloudTasks.push(dataService.sops.upsert(createdSop, approvalAudit));
        break;
      }
      case 'sop_toggle_mandatory': {
        const target = state.sops.find((s) => s.id === p.sopId);
        if (target) {
          const updatedSop: SopDocument = {
            ...target,
            mandatoryRead: p.nextMandatory,
            updatedAt: now,
          };
          nextSops = state.sops.map((s) => (s.id === p.sopId ? updatedSop : s));
          cloudTasks.push(dataService.sops.upsert(updatedSop, approvalAudit));
        }
        break;
      }
      case 'vault_create': {
        const createdDoc: DocumentVaultItem = { ...p.document, updatedAt: now };
        nextVault = [createdDoc, ...state.vaultDocuments];
        cloudTasks.push(dataService.documentVault.upsert(createdDoc, approvalAudit, nextVault));
        break;
      }
      case 'vault_delete': {
        const target = state.vaultDocuments.find((d) => d.id === p.documentId);
        nextVault = state.vaultDocuments.filter((d) => d.id !== p.documentId);
        if (target) {
          const binEntry: RecycleBinItem = {
            id: `bin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            itemType: 'vault',
            itemId: target.id,
            title: target.title,
            department: target.department,
            deletedBy: chg.editorName,
            deletedByEmail: chg.editorEmail,
            deletedAt: now,
            expiresAt: createRecycleBinExpiry(now),
            payload: target,
          };
          nextRecycleBin = pruneExpiredRecycleBin([binEntry, ...nextRecycleBin]);
          cloudTasks.push(dataService.recycleBin.saveAll(nextRecycleBin, currentUser.name));
        }
        cloudTasks.push(dataService.documentVault.remove(p.documentId, approvalAudit, undefined, nextVault));
        break;
      }
      case 'meeting_create': {
        const createdMeeting: MeetingMinute = { ...p.meeting, updatedAt: now };
        nextMeetings = [createdMeeting, ...state.meetings];
        cloudTasks.push(dataService.meetings.upsert(createdMeeting, approvalAudit));
        break;
      }
      case 'meeting_add_action': {
        const target = state.meetings.find((m) => m.id === p.meetingId);
        if (target) {
          const updatedMeeting: MeetingMinute = {
            ...target,
            updatedAt: now,
            actionItems: [...target.actionItems, p.actionItem],
          };
          nextMeetings = state.meetings.map((m) => (m.id === p.meetingId ? updatedMeeting : m));
          cloudTasks.push(dataService.meetings.upsert(updatedMeeting, approvalAudit));
        }
        break;
      }
      case 'meeting_convert_action': {
        const targetMeeting = state.meetings.find((m) => m.id === p.meetingId);
        const actionItem = targetMeeting?.actionItems.find((a) => a.id === p.actionItemId);
        if (targetMeeting && actionItem && !actionItem.linkedRequestId) {
          const newId = generateNextRequestId(state.requests);
          const reviewerResolution = resolveEffectiveReviewer(defaultReviewerName, state.teamMembers);
          const ownerMember = state.teamMembers.find(
            (m) => m.name.toLowerCase() === actionItem.ownerName.toLowerCase(),
          );
          const newRequest: OperationalRequest = {
            id: newId,
            title: actionItem.description,
            category: branding.categories[0] || 'Operational Change',
            department: actionItem.department,
            submittedBy: actionItem.ownerName,
            submitterId: ownerMember?.id || chg.editorId,
            assignedReviewer: reviewerResolution.assignedReviewer,
            delegatedFromReviewer: reviewerResolution.delegatedFromReviewer,
            priority: actionItem.priority,
            status: 'Submitted',
            dueDate: actionItem.dueDate,
            createdAt: now,
            updatedAt: now,
            description: `Converted from Executive Meeting Minutes ${targetMeeting.code} (${targetMeeting.title}, held ${targetMeeting.meetingDate}).\n\nMeeting Summary: ${targetMeeting.summary}`,
            deliverableUrl: '',
            momCode: targetMeeting.code,
            checklist: [
              {
                id: `chk-${newId}-1`,
                label: `MoM ${targetMeeting.code} action item execution verified`,
                mandatory: true,
                checked: false,
              },
              {
                id: `chk-${newId}-2`,
                label: 'Department Lead & QA sign-off attached',
                mandatory: true,
                checked: false,
              },
            ],
            auditTrail: [approvalAudit],
          };
          const updatedMeeting: MeetingMinute = {
            ...targetMeeting,
            updatedAt: now,
            actionItems: targetMeeting.actionItems.map((a) =>
              a.id === p.actionItemId
                ? { ...a, status: 'Converted to Request', linkedRequestId: newId }
                : a,
            ),
          };
          nextRequests = [newRequest, ...state.requests];
          nextMeetings = state.meetings.map((m) => (m.id === p.meetingId ? updatedMeeting : m));
          cloudTasks.push(
            dataService.requests.create(newRequest, approvalAudit, null),
            dataService.meetings.upsert(updatedMeeting),
          );
        }
        break;
      }
      case 'meeting_complete_action': {
        const target = state.meetings.find((m) => m.id === p.meetingId);
        if (target) {
          const updatedMeeting: MeetingMinute = {
            ...target,
            updatedAt: now,
            actionItems: target.actionItems.map((a) =>
              a.id === p.actionItemId ? { ...a, status: 'Completed' } : a,
            ),
          };
          nextMeetings = state.meetings.map((m) => (m.id === p.meetingId ? updatedMeeting : m));
          cloudTasks.push(dataService.meetings.upsert(updatedMeeting, approvalAudit));
        }
        break;
      }
      case 'meeting_update_action_status': {
        const target = state.meetings.find((m) => m.id === p.meetingId);
        if (target) {
          const updatedMeeting: MeetingMinute = {
            ...target,
            updatedAt: now,
            actionItems: target.actionItems.map((a) =>
              a.id === p.actionItemId ? { ...a, status: p.nextStatus } : a,
            ),
          };
          nextMeetings = state.meetings.map((m) => (m.id === p.meetingId ? updatedMeeting : m));
          cloudTasks.push(dataService.meetings.upsert(updatedMeeting, approvalAudit));
        }
        break;
      }
    }

    setState((prev) => ({
      ...prev,
      requests: nextRequests,
      projects: nextProjects,
      assets: nextAssets,
      sops: nextSops,
      vaultDocuments: nextVault,
      meetings: nextMeetings,
      subtasks: nextSubtasks,
      taskComments: nextTaskComments,
      recycleBin: nextRecycleBin,
      pendingEditorChanges: nextPendingChanges,
      globalAuditLogs: [approvalAudit, ...prev.globalAuditLogs],
      notifications: [...extraNotifications, ...prev.notifications],
    }));

    void Promise.all(cloudTasks)
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast('Change Approved & Applied', `${chg.itemLabel} published live.`, 'success');
  };

  const handleRejectEditorChange = (changeId: string, reason?: string) => {
    if (!isSuperAdminOperator) {
      denyPermission('Reject Editor Maker-Checker changes', 'Super Admin');
      return;
    }
    const chg = state.pendingEditorChanges.find((c) => c.id === changeId);
    if (!chg || chg.status !== 'pending') return;

    const now = new Date().toISOString();
    const cleanReason = reason?.trim() || undefined;
    if (!cleanReason || cleanReason.length < 3) {
      pushToast(
        'Rejection Reason Required',
        'Please provide a clear rejection reason (at least 3 characters) before declining this Editor proposal.',
        'warning',
      );
      return;
    }
    const targetSectionMap: Record<PendingEditorChangeModule, NavSection> = {
      requests: 'requests',
      projects: 'projects',
      assets: 'assets',
      sops: 'sops',
      vault: 'vault',
      meetings: 'meetings',
    };

    const rejectionAudit = createAuditEvent(
      chg.targetId || chg.module.toUpperCase(),
      'Team Updated',
      `Declined Editor proposal by ${chg.editorName} (${chg.editorEmail}) in ${chg.moduleLabel}: ${chg.summary}${cleanReason ? ` — Reason: ${cleanReason}` : ''}`,
    );

    const editorNotif: AppNotification = {
      id: `notif-ed-rej-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Edit Declined · ${chg.moduleLabel}`,
      message: `${currentUser.name} declined your proposed edit (${chg.itemLabel})${cleanReason ? `: ${cleanReason}` : '.'}`,
      timestamp: now,
      read: false,
      targetSection: targetSectionMap[chg.module],
      recipientEmail: chg.editorEmail,
      actorEmail: currentUser.email,
      category: 'editor_approval',
      severity: 'warning',
    };

    const nextPendingChanges: PendingEditorChange[] = state.pendingEditorChanges.map((c) =>
      c.id === changeId
        ? {
            ...c,
            status: 'rejected',
            reviewedBy: currentUser.name,
            reviewedAt: now,
            rejectionReason: cleanReason,
          }
        : c,
    );

    setState((prev) => ({
      ...prev,
      pendingEditorChanges: nextPendingChanges,
      globalAuditLogs: [rejectionAudit, ...prev.globalAuditLogs],
      notifications: [editorNotif, ...prev.notifications],
    }));

    void Promise.all([
      dataService.editorChanges.saveAll(nextPendingChanges, currentUser.name, rejectionAudit),
      dataService.notifications.create(editorNotif),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);

    pushToast('Editor Proposal Declined', `${chg.itemLabel} was not applied.`, 'warning');
  };

  // Command Search Quick Actions
  const handleSelectDepartmentFromSearch = (department: Department) => {
    setDepartmentFilter(department);
    setStatusFilter('All');
    setSearchQuery('');
    setActiveSection('requests');
    pushToast('Department Filtered', `Showing operational requests for ${department}.`, 'info');
  };

  const handleSelectAuditFromSearch = (audit: AuditEvent) => {
    const matchedRequest = state.requests.find((r) => r.id === audit.requestId);
    if (matchedRequest) {
      setSelectedRequestId(matchedRequest.id);
    } else if (isSuperAdminOperator) {
      setActiveSection('audit');
      pushToast('Opened Audit Ledger', `${audit.actionType} · ${audit.actorName}`, 'info');
    }
  };

  // System Backup Export / Restore (Super Admin Only)
  const handleDownloadBackup = () => {
    if (!isSuperAdminOperator) {
      denyPermission('Export system backup', 'Super Admin');
      return;
    }
    downloadSystemBackupJson(state, `${currentUser.name} (${currentUser.employeeId})`);
    const auditEntry = createAuditEvent(
      'SYS-BACKUP',
      'Team Updated',
      `Exported full JSON workspace backup (${state.requests.length} requests, ${state.globalAuditLogs.length} audit logs).`,
    );
    setState((prev) => ({
      ...prev,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void dataService.auditLogs.append(auditEntry).catch(handleCloudWriteError);
    pushToast(
      'System Backup Downloaded',
      'Full workspace snapshot saved as JSON.',
      'success',
    );
  };

  const handleRestoreBackup = async (restoredState: NexOpsState) => {
    if (!isSuperAdminOperator) {
      denyPermission('Restore system backup', 'Super Admin');
      return;
    }
    const restoreEvent = createAuditEvent(
      'SYS-RESTORE',
      'Team Updated',
      `Restored workspace from JSON backup (${restoredState.requests.length} requests, ${restoredState.teamMembers.length} team members).`,
    );
    const mergedState: NexOpsState = {
      ...restoredState,
      workspaceEmails: state.workspaceEmails,
      corporateMails: state.corporateMails,
      chatMessages: state.chatMessages,
      globalAuditLogs: [
        restoreEvent,
        ...restoredState.globalAuditLogs.filter((a) => !isPrivateCommsAuditEvent(a)),
      ],
    };
    try {
      const persisted = await dataService.restoreWorkspaceBackup(mergedState, branding);
      if (dataService.isSupabaseConfigured()) {
        setDbConnected(true);
        void handleRunHealthCheck();
      }
      setState(persisted);
    } catch (err) {
      handleCloudWriteError(err);
      setState(mergedState);
    }
    setSelectedRequestId(null);
    setSearchQuery('');
    setStatusFilter('All');
    setDepartmentFilter('All');
    setPriorityFilter('All');
    setOverdueOnly(false);
    pushToast(
      'Workspace Backup Restored',
      `Loaded ${mergedState.requests.length} requests and ${mergedState.teamMembers.length} directory accounts.`,
      'success',
    );
  };

  // White-Label Branding, Custom Lists & Permission Matrix Handlers (Admin Only)
  const handleUpdateBranding = (nextBranding: CompanyBrandingConfig) => {
    if (!isSuperAdminOperator) {
      denyPermission('Update company branding and SLA configuration', 'Super Admin');
      return;
    }
    const saved = dataService.branding.saveSync({
      ...branding,
      ...nextBranding,
      teamChatEnabled:
        typeof nextBranding.teamChatEnabled === 'boolean'
          ? nextBranding.teamChatEnabled
          : branding.teamChatEnabled ?? true,
      maintenanceMode:
        typeof nextBranding.maintenanceMode === 'boolean'
          ? nextBranding.maintenanceMode
          : Boolean(branding.maintenanceMode),
    });
    setBranding(saved);
    const sla = saved.slaPolicy ?? DEFAULT_SLA_POLICY;
    const auditEntry = createAuditEvent(
      'SYS-BRANDING',
      'Team Updated',
      `Updated white-label branding ("${saved.companyName}"), ${saved.departments.length} departments, ${saved.categories.length} categories, and SLA windows (${sla.urgentHours}h/${sla.highHours}h/${sla.mediumHours}h/${sla.lowHours}h).`,
    );
    setState((prev) => ({
      ...prev,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all([
      dataService.auditLogs.append(auditEntry),
      dataService.branding.saveCloud(saved, currentUser.name),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      'Company Branding Saved',
      `${saved.companyName} synced across Login, Sidebar, Forms, and Reports.`,
      'success',
    );
  };

  const handleResetBranding = () => {
    if (!isSuperAdminOperator) {
      denyPermission('Reset company branding', 'Super Admin');
      return;
    }
    const defaults = dataService.branding.resetSync();
    const preserved = dataService.branding.saveSync({
      ...defaults,
      teamChatEnabled: branding.teamChatEnabled ?? true,
      maintenanceMode: Boolean(branding.maintenanceMode),
    });
    setBranding(preserved);
    const auditEntry = createAuditEvent(
      'SYS-BRANDING',
      'Team Updated',
      `Restored default NexOps white-label branding, departments, and categories by ${currentUser.name}.`,
    );
    setState((prev) => ({
      ...prev,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all([
      dataService.auditLogs.append(auditEntry),
      dataService.branding.saveCloud(preserved, currentUser.name),
    ]).catch(handleCloudWriteError);
    pushToast(
      'Branding Restored to Defaults',
      'Restored default NexOps Enterprise Hub branding, departments, and categories.',
      'info',
    );
  };

  const handleSaveShiftRosters = (nextRosters: Record<string, DepartmentShiftConfig>) => {
    if (!isSuperAdminOperator) {
      denyPermission('Edit department shift rosters', 'Super Admin');
      return;
    }
    const normalizedRosters = normalizeShiftRosters(nextRosters, branding.departments);
    const saved = dataService.branding.saveSync({
      ...branding,
      shiftRosters: normalizedRosters,
    });
    setBranding(saved);
    const auditEntry = createAuditEvent(
      'SYS-SHIFT-ROSTER',
      'Team Updated',
      `Updated department shift rosters & grace periods across ${saved.departments.length} departments.`,
    );
    setState((prev) => ({
      ...prev,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all([
      dataService.auditLogs.append(auditEntry),
      dataService.branding.saveCloud(saved, currentUser.name),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      'Shift Rosters Saved',
      'Department shift start/end times and grace periods updated.',
      'success',
    );
  };

  const handleToggleTeamChat = (enabled: boolean) => {
    if (!isSuperAdminOperator) {
      denyPermission('Toggle workspace Team Chat availability', 'Super Admin');
      return;
    }
    const saved = dataService.branding.saveSync({
      ...branding,
      teamChatEnabled: enabled,
    });
    setBranding(saved);
    if (commsChannelRef.current) {
      void commsChannelRef.current.send({
        type: 'broadcast',
        event: 'chat:availability',
        payload: {
          enabled,
          updatedByEmail: currentUser.email,
          updatedAt: new Date().toISOString(),
        },
      });
    }
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const bc = new BroadcastChannel('nexops_team_chat_control');
        bc.postMessage({ enabled });
        bc.close();
      } catch {
        // Ignore BroadcastChannel errors
      }
    }
    const auditEntry = createAuditEvent(
      'SYS-TEAM-CHAT',
      'Team Updated',
      `${enabled ? 'Enabled' : 'Disabled'} workspace Team Chat floating launcher and live chat panel by ${currentUser.name}.`,
    );
    setState((prev) => ({
      ...prev,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all([
      dataService.auditLogs.append(auditEntry),
      dataService.branding.saveTeamChatEnabledCloud(enabled, currentUser.name),
      dataService.branding.saveCloud(saved, currentUser.name).catch(() => {}),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      enabled ? 'Team Chat Enabled' : 'Team Chat Disabled',
      enabled
        ? 'Floating Team Chat button and chat panel are now active for all users across the workspace.'
        : 'Floating Team Chat button and chat panel are now hidden for all users across the workspace.',
      enabled ? 'success' : 'info',
    );
  };

  const handleToggleMaintenanceMode = async (locked: boolean) => {
    if (maintenanceUpdating) return;
    if (!canManageMaintenance) {
      denyPermission('Toggle Maintenance Mode', 'Admin');
      return;
    }
    setMaintenanceUpdating(true);
    try {
      const token = await getFreshAdminBearerToken();
      const serverRes = await dataService.branding.updateMaintenanceMode(locked, token);
      if (!serverRes.ok) {
        console.error('[Maintenance Mode] Update rejected by server:', {
          actorEmail: currentUser.email,
          actorRole: currentUser.role,
          requestedMaintenanceMode: locked,
          status: serverRes.status,
          unauthorized: serverRes.unauthorized,
          forbidden: serverRes.forbidden,
          error: serverRes.error,
        });
        const actualAuth = await dataService.branding.resolveAuthoritativeMaintenanceState();
        setMaintenanceMeta({
          updated_at: actualAuth.updated_at,
          updated_by: actualAuth.updated_by,
        });
        setBranding((prev) =>
          dataService.branding.saveSync({
            ...prev,
            maintenanceMode: actualAuth.maintenance_mode,
          }),
        );
        pushToast(
          'Maintenance Mode Update Failed',
          serverRes.error || 'Unable to update Maintenance Mode on the server.',
          'error',
        );
        return;
      }

      const verifiedState = serverRes.state;
      const persistedLocked = verifiedState.maintenance_mode;
      const updatedAt = verifiedState.updated_at ?? new Date().toISOString();
      const updatedBy = verifiedState.updated_by ?? currentUser.email;

      setMaintenanceMeta({
        updated_at: updatedAt,
        updated_by: updatedBy,
      });
      const saved = dataService.branding.saveSync({
        ...branding,
        maintenanceMode: persistedLocked,
      });
      setBranding(saved);
      if (!persistedLocked) {
        setMaintenanceBlockedMessage(null);
      }

      if (commsChannelRef.current) {
        void commsChannelRef.current.send({
          type: 'broadcast',
          event: 'maintenance:availability',
          payload: {
            maintenance_mode: persistedLocked,
            updated_at: updatedAt,
            updated_by: updatedBy,
          },
        });
      }
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          const bc = new BroadcastChannel('nexops_maintenance_control');
          bc.postMessage({
            maintenance_mode: persistedLocked,
            updated_at: updatedAt,
            updated_by: updatedBy,
          });
          bc.close();
        } catch {
          // Ignore BroadcastChannel errors
        }
      }

      const auditEntry = createAuditEvent(
        'SYS-MAINTENANCE',
        'Team Updated',
        `${persistedLocked ? 'Activated' : 'Deactivated'} Maintenance Mode by ${updatedBy} (store: ${verifiedState.store ?? 'file'}).`,
      );
      setState((prev) => ({
        ...prev,
        globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      }));
      try {
        await Promise.all([
          dataService.auditLogs.append(auditEntry),
          dataService.branding
            .saveMaintenanceModeCloud(persistedLocked, updatedBy, updatedAt)
            .catch((err) => {
              console.warn('[Maintenance Mode] Optional cloud mirror failed:', err);
            }),
        ]);
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      } catch (err) {
        console.warn('[Maintenance Mode] Audit append warning:', err);
      }

      pushToast(
        persistedLocked ? 'Maintenance Mode Activated' : 'Maintenance Mode Deactivated',
        persistedLocked
          ? 'Non-administrator sign-ins are now blocked on the login screen. Administrator access remains active.'
          : 'Standard users may now sign in normally without restriction.',
        persistedLocked ? 'warning' : 'success',
      );
    } finally {
      setMaintenanceUpdating(false);
    }
  };

  const handleUpdatePermissionMatrix = (nextMatrix: PermissionMatrix) => {
    if (!isSuperAdminOperator) {
      denyPermission('Modify role permission matrix', 'Super Admin');
      return;
    }
    const normalized = normalizePermissionMatrix(nextMatrix);
    const auditEntry = createAuditEvent(
      'SYS-RBAC-MATRIX',
      'Team Updated',
      `Updated Role Permission Matrix across corporate RBAC tiers by ${currentUser.name}.`,
    );
    setState((prev) => ({
      ...prev,
      permissionMatrix: normalized,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));
    void Promise.all([
      dataService.auditLogs.append(auditEntry),
      dataService.systemState.upsertKey(
        SYSTEM_STATE_KEYS.PERMISSION_MATRIX,
        normalized,
        currentUser.name,
      ),
    ])
      .then(() => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
      })
      .catch(handleCloudWriteError);
    pushToast(
      'Permission Matrix Saved',
      'Role capabilities synced across all connected devices.',
      'success',
    );
  };

  // Enterprise Calendar Event Handlers
  const handleSaveCalendarEvent = (event: CalendarEvent) => {
    if (!isApprovedUser) return;
    if (currentUser.role !== 'Admin' && currentUser.role !== 'Editor') {
      denyPermission('Create or edit Calendar events', 'Editor or Super Admin');
      return;
    }
    const isEdit = state.calendarEvents.some((ev) => ev.id === event.id);
    deletedCalendarIdsRef.current.delete(event.id);
    const nextEvents = mergeCalendarEvents(
      state.calendarEvents,
      [event],
      deletedCalendarIdsRef.current,
    );
    const auditEntry = createAuditEvent(
      event.id,
      'Team Updated',
      `${isEdit ? 'Updated' : 'Scheduled'} ${event.type} calendar event "${event.title}" on ${event.date} at ${event.time} (${event.department}).`,
    );
    const calNotif: AppNotification = {
      id: `notif-cal-${Date.now()}`,
      title: isEdit ? `Calendar Updated: ${event.title}` : `Event Scheduled: ${event.title}`,
      message: `${currentUser.name} ${isEdit ? 'updated' : 'scheduled'} ${event.type} on ${event.date} at ${event.time}.`,
      timestamp: new Date().toISOString(),
      read: false,
      targetSection: 'calendar',
      recipientRole: 'all',
      actorEmail: currentUser.email,
      category: 'system',
      severity: 'info',
    };

    setState((prev) => ({
      ...prev,
      calendarEvents: mergeCalendarEvents(
        prev.calendarEvents,
        [event],
        deletedCalendarIdsRef.current,
      ),
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
      notifications: [calNotif, ...prev.notifications],
    }));

    if (commsChannelRef.current) {
      void commsChannelRef.current.send({
        type: 'broadcast',
        event: 'calendar:upsert',
        payload: event,
      });
    }

    void Promise.all([
      dataService.calendar.saveEvents(
        nextEvents,
        currentUser.name,
        auditEntry,
        Array.from(deletedCalendarIdsRef.current),
      ),
      dataService.notifications.create(calNotif),
    ])
      .then(([synced]) => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
        setLastSyncError(null);
        setState((prev) => ({
          ...prev,
          calendarEvents: mergeCalendarEvents(
            synced,
            prev.calendarEvents,
            deletedCalendarIdsRef.current,
          ),
        }));
      })
      .catch(handleCloudWriteError);

    pushToast(
      isEdit ? 'Calendar Event Updated' : 'Calendar Event Scheduled',
      `${event.title} · ${event.date} at ${event.time}`,
      'success',
    );
  };

  const handleDeleteCalendarEvent = (eventId: string) => {
    if (!isApprovedUser) return;
    if (currentUser.role !== 'Admin' && currentUser.role !== 'Editor') {
      denyPermission('Delete Calendar events', 'Editor or Super Admin');
      return;
    }
    const target = state.calendarEvents.find((ev) => ev.id === eventId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const binEntry: RecycleBinItem = {
      id: `bin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemType: 'calendar',
      itemId: target.id,
      title: `${target.title} (${target.date})`,
      department: target.department,
      deletedBy: currentUser.name,
      deletedByEmail: currentUser.email,
      deletedAt: nowIso,
      expiresAt: createRecycleBinExpiry(nowIso),
      payload: target,
    };
    const nextRecycleBin = pruneExpiredRecycleBin([binEntry, ...(state.recycleBin ?? [])]);
    deletedCalendarIdsRef.current.add(eventId);
    const remaining = state.calendarEvents.filter((ev) => ev.id !== eventId);
    const auditEntry = createAuditEvent(
      eventId,
      'Team Updated',
      `Moved calendar event "${target.title}" (${target.date}) to 30-day Recycle Bin.`,
    );

    setState((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.filter((ev) => ev.id !== eventId),
      recycleBin: nextRecycleBin,
      globalAuditLogs: [auditEntry, ...prev.globalAuditLogs],
    }));

    if (commsChannelRef.current) {
      void commsChannelRef.current.send({
        type: 'broadcast',
        event: 'calendar:delete',
        payload: { id: eventId },
      });
    }

    void Promise.all([
      dataService.calendar.saveEvents(
        remaining,
        currentUser.name,
        auditEntry,
        Array.from(deletedCalendarIdsRef.current),
      ),
      dataService.recycleBin.saveAll(nextRecycleBin, currentUser.name),
    ])
      .then(([synced]) => {
        if (dataService.isSupabaseConfigured()) setDbConnected(true);
        setLastSyncError(null);
        setState((prev) => ({
          ...prev,
          calendarEvents: synced,
        }));
      })
      .catch(handleCloudWriteError);

    pushToast('Moved to Recycle Bin', `${target.title} (30-day retention).`, 'info');
  };

  // Step 1 Guard: unauthenticated users, password recovery, or non-admins while restricted see ONLY the Login screen
  if (showLoginScreenGate) {
    return (
      <>
        <LoginScreen
          branding={branding}
          allowInitialAdminSetup={!isAdminInitialized}
          initialRecoveryMode={passwordRecoveryState.active}
          initialRecoveryEmail={passwordRecoveryState.email}
          maintenanceBlockedMessage={maintenanceBlockedMessage}
          onClearRecoveryMode={() =>
            setPasswordRecoveryState({ active: false, email: '' })
          }
          onEmailSignIn={handleEmailSignIn}
          onGoogleSignIn={handleGoogleLoginSignIn}
          onRegisterUser={handleRegisterUser}
          onResetPassword={handleResetPassword}
          onCompletePasswordReset={handleCompletePasswordReset}
          onRegisterInitialAdmin={handleRegisterInitialAdmin}
          onBruteForceLockout={handleLogBruteForceLockout}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        {loadingOverlay}
      </>
    );
  }

  // Step 2 Guard: authenticated users confirm Department & Employee ID before proceeding
  if (authSession.identityVerified === false) {
    return (
      <>
        <DepartmentVerificationScreen
          branding={branding}
          userEmail={currentUser.email}
          initialDepartment={currentUser.department}
          assignedEmployeeId={currentUser.employeeId}
          teamMembers={state.teamMembers}
          onContinue={handleCompleteIdentityStep}
          onBackToLogin={handleSignOut}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        {loadingOverlay}
      </>
    );
  }

  // Pending / Rejected Approval Gate: block company workspace & records until Admin approves
  if (!isApprovedUser) {
    return (
      <>
        <PendingApprovalScreen
          branding={branding}
          user={currentUser}
          onRefreshStatus={handleRefreshApprovalStatus}
          onSignOut={handleSignOut}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        {loadingOverlay}
      </>
    );
  }

  // Step 3 Guard: clean white Welcome screen with blue 3D heading before entering portal
  if (showWelcomeScreen) {
    return (
      <>
        <WelcomeScreen
          branding={branding}
          user={currentUser}
          onContinue={() => {
            setWelcomeStepPending(false);
            triggerLogoTransition('Entering NexOps Enterprise Hub...', 2000);
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        {loadingOverlay}
      </>
    );
  }

  return (
    <div className="nexops-workspace-shell min-h-screen w-full max-w-full overflow-x-clip bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Main App Shell (hidden during window.print() when OfficialReportModal or AttendanceSummaryPrint is open) */}
      <div className={reportModalState.open || attendancePrintModal?.open ? 'no-print' : ''}>
        {/* Fixed Left Sidebar (Desktop >= 1024px) & Slide-Over Drawer (Mobile/Tablet < 1024px) */}
        <Sidebar
          branding={branding}
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          activeWorkspaceTool={activeWorkspaceTool}
          onSelectWorkspaceTool={(tool) => {
            setActiveWorkspaceTool(tool);
            handleSelectSection('workspace');
          }}
          activeRole={currentUser.role}
          currentUser={currentUser}
          pendingQueueCount={pendingQueueCount}
          activeProjectsCount={activeProjectsCount}
          assetAlertsCount={assetAlertsCount}
          pendingSopsCount={pendingSopsCount}
          vaultCount={state.vaultDocuments.length}
          pendingLeavesCount={pendingLeavesCount}
          pendingTripsCount={pendingTripsCount}
          openActionItemsCount={openActionItemsCount}
          upcomingCalendarCount={upcomingCalendarCount}
          unreadCommsCount={unreadCommsCount}
          workspaceLinksCount={state.workspaceLinks.length}
          pendingUsersCount={pendingUsersCount}
          pendingEditorChangesCount={pendingEditorChangesCount}
          focusSnoozedCount={focusSnoozedCount}
          slaBreachedCount={slaBreachedCount}
          oooActiveCount={oooActiveCount}
          bottleneckCount={bottleneckCount}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          teamChatEnabled={isTeamChatEnabled}
          corporateTheme={userPreferences.corporateTheme}
          viewport={viewport}
        />

        {/* Main Content Shell */}
        <div
          className={`nexops-main-print-shell flex min-h-screen w-full min-w-0 max-w-full flex-col transition-[padding] duration-200 ease-out ${
            sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
          }`}
        >
          <TopBar
            activeSection={activeSection}
            activeRole={currentUser.role}
            currentUser={currentUser}
            teamMembers={state.teamMembers}
            onlinePresenceKeys={onlinePresenceKeys}
            recentlyOfflineKeys={recentlyOfflineKeys}
            departments={branding.departments}
            requests={state.requests}
            auditLogs={state.globalAuditLogs.filter((a) => !isPrivateCommsAuditEvent(a))}
            sops={state.sops}
            vaultDocuments={state.vaultDocuments}
            meetings={state.meetings}
            calendarEvents={state.calendarEvents}
            announcements={state.announcements}
            attendanceLogs={state.attendanceLogs}
            leaves={state.leaves}
            pendingEditorChanges={state.pendingEditorChanges}
            dbConnected={dbConnected}
            lastSyncError={lastSyncError}
            isSyncing={isSyncing}
            onSyncNow={() => void handleForceCloudSync()}
            onClearSyncWarning={handleClearSyncWarning}
            globalSearch={searchQuery}
            onGlobalSearchChange={handleGlobalSearchChange}
            onSelectRequestById={handleInspectRequestById}
            onSelectDepartment={handleSelectDepartmentFromSearch}
            onSelectAuditMatch={handleSelectAuditFromSearch}
            onSelectSection={handleSelectSection}
            onSelectSopById={(sopId) => {
              setJumpSopId(sopId);
              handleSelectSection('sops');
            }}
            onSelectVaultDocById={(docId) => {
              setJumpVaultDocId(docId);
              handleSelectSection('vault');
            }}
            onSelectMeetingById={(meetingId) => {
              setJumpMeetingId(meetingId);
              handleSelectSection('meetings');
            }}
            onSelectCalendarDate={(dateKey) => {
              setJumpCalendarDate(dateKey);
              handleSelectSection('calendar');
            }}
            onSelectAnnouncementById={(annId) => {
              setJumpAnnouncementId(annId);
              handleSelectSection('dashboard');
            }}
            onSelectLeaveOrAttendance={(query) => {
              setJumpLeaveQuery(query);
              handleSelectSection('leaves');
            }}
            notifications={state.notifications}
            onMarkAllRead={handleMarkAllRead}
            onClearNotifications={handleClearNotifications}
            onSelectNotification={handleSelectNotification}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenCreateModal={handleOpenBlankCreateModal}
            onOpenProfile={() => setProfileModalOpen(true)}
            onSignOut={handleSignOut}
            activeWorkspaceTool={activeWorkspaceTool}
            unreadCommsCount={unreadCommsCount}
            slaPolicy={branding.slaPolicy ?? DEFAULT_SLA_POLICY}
            isDarkMode={isDarkMode}
            themePreference={themePreference}
            onToggleDarkMode={() => {
              const nextMode = isDarkMode ? 'light' : 'dark';
              handleSetThemePreference(nextMode);
              pushToast(
                'Success!',
                `${nextMode === 'dark' ? 'Dark Mode' : 'Light Mode'} applied`,
                'success',
                true,
              );
            }}
            focusMode={userPreferences.focusMode}
            onToggleFocusMode={handleToggleFocusMode}
            onClearFocusCatchUp={handleClearFocusCatchUp}
            onNotify={pushToast}
            teamChatEnabled={isTeamChatEnabled}
            onShareLink={(url, copied, customMessage) => {
              if (customMessage) {
                pushToast(
                  copied ? 'Link Copied' : 'Share Link',
                  customMessage,
                  copied ? 'success' : 'info',
                  true,
                );
              } else if (copied) {
                pushToast(
                  'Link Copied',
                  `Shareable link ready to paste: ${url}`,
                  'success',
                  true,
                );
              } else {
                pushToast(
                  'Share Link Ready',
                  `Copy this link to share: ${url}`,
                  'info',
                  true,
                );
              }
            }}
            viewport={viewport}
            onSelectWorkspaceTool={(tool) => {
              setActiveWorkspaceTool(tool);
              handleSelectSection('workspace');
            }}
          />

          {!isOnline && (
            <div className="mx-auto mt-3 w-full min-w-0 max-w-[1680px] px-2.5 sm:px-6 lg:px-8 2xl:px-10">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 shadow-xs dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
                <div className="flex min-w-0 items-center gap-2 font-medium">
                  <WifiOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Offline Mode — Changes queued locally and will auto-sync when reconnected
                    {pendingSyncCount > 0 ? ` (${pendingSyncCount} pending)` : ''}.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleForceCloudSync()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/70 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-900/40"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry Sync
                </button>
              </div>
            </div>
          )}

          {idleWarningSecondsLeft !== null && (
            <div className="mx-auto mt-3 w-full min-w-0 max-w-[1680px] px-2.5 sm:px-6 lg:px-8 2xl:px-10">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-900 shadow-xs dark:border-rose-700/70 dark:bg-rose-950/70 dark:text-rose-200">
                <div className="flex min-w-0 items-center gap-2 font-medium">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    Session inactivity timeout: automatically signing out in{' '}
                    <strong className="font-bold tabular-nums">{idleWarningSecondsLeft}s</strong>.
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStaySignedIn}
                    className="rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                  >
                    Stay Signed In
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-900/40"
                  >
                    Sign Out Now
                  </button>
                </div>
              </div>
            </div>
          )}

          <main
            className={`mx-auto w-full min-w-0 max-w-[1680px] flex-1 overflow-x-clip ${
              viewport.breakpoint === 'xs'
                ? 'px-2.5 py-3'
                : viewport.breakpoint === 'sm'
                  ? 'px-3.5 py-4'
                  : viewport.breakpoint === 'md'
                    ? 'px-5 py-5'
                    : viewport.breakpoint === 'xl'
                      ? 'px-8 py-6 2xl:px-10'
                      : 'px-6 py-6 lg:px-8'
            }`}
          >
            {isHydrating ? (
              <WorkspaceSkeleton />
            ) : (
              <>
                {activeSection === 'dashboard' && (
                  <DashboardView
                    companyName={branding.companyName}
                    currentUser={currentUser}
                    teamMembers={state.teamMembers}
                    onlinePresenceKeys={onlinePresenceKeys}
                    recentlyOfflineKeys={recentlyOfflineKeys}
                    requests={state.requests}
                    projects={state.projects}
                    attendanceLogs={state.attendanceLogs}
                    announcements={state.announcements}
                    teamPolls={state.teamPolls}
                    pendingEditorChanges={state.pendingEditorChanges}
                    leaves={state.leaves}
                    meetings={state.meetings}
                    sops={state.sops}
                    vaultDocuments={state.vaultDocuments}
                    activeRole={currentUser.role}
                    departments={branding.departments}
                    slaPolicy={branding.slaPolicy ?? DEFAULT_SLA_POLICY}
                    onOpenRequest={(req) => setSelectedRequestId(req.id)}
                    onNavigateToQueue={handleNavigateToQueue}
                    onNavigateToOverdueQueue={() => {
                      setStatusFilter('All');
                      setOverdueOnly(true);
                      navigateWithLogoTransition('requests');
                    }}
                    onNavigateToProjects={() => navigateWithLogoTransition('projects')}
                    onNavigateToSection={handleSelectSection}
                    onOpenExecutiveReport={() =>
                      setReportModalState({ open: true, requestId: null })
                    }
                    onExportScorecardSuccess={(deptCount) =>
                      pushToast(
                        'Department Scorecard Exported',
                        `Downloaded performance CSV across ${deptCount} corporate departments.`,
                        'success',
                      )
                    }
                    onPublishAnnouncement={handlePublishAnnouncement}
                    onEditAnnouncement={handleEditAnnouncement}
                    onDeleteAnnouncement={handleDeleteAnnouncement}
                    onTogglePinAnnouncement={handleTogglePinAnnouncement}
                    onArchiveAnnouncement={handleArchiveAnnouncement}
                    onRestoreAnnouncement={handleRestoreAnnouncement}
                    highlightedNoticeId={jumpAnnouncementId}
                    onClearHighlightedNotice={() => setJumpAnnouncementId(null)}
                    onVoteTeamPoll={handleVoteTeamPoll}
                    onCreateTeamPoll={handleCreateTeamPoll}
                    onDeleteTeamPoll={handleDeleteTeamPoll}
                    quickBookmarks={quickBookmarks}
                    onUpdateQuickBookmarks={handleUpdateQuickBookmarks}
                    teamChatEnabled={isTeamChatEnabled}
                    unreadMailCount={unreadMailCount}
                    unreadChatCount={unreadChatCount}
                    onNavigateToMail={() => {
                      setMailChatRequestedMode({ mode: 'mail', nonce: Date.now() });
                      handleSelectSection('mailchat');
                    }}
                    onNavigateToChat={() => {
                      if (!isTeamChatEnabled) return;
                      setMailChatRequestedMode({ mode: 'chat', nonce: Date.now() });
                      handleSelectSection('mailchat');
                    }}
                    weatherCity={userPreferences.weatherCity}
                    weatherUnit={userPreferences.weatherUnit}
                    timeFormat={userPreferences.timeFormat}
                    timezone={userPreferences.timezone}
                    corporateTheme={userPreferences.corporateTheme}
                    onNotify={pushToast}
                  />
                )}

                {activeSection === 'org_chart' && (
                  <OrgChartView
                    teamMembers={state.teamMembers}
                    departments={branding.departments}
                    currentUser={currentUser}
                    activeRole={currentUser.role}
                    onlinePresenceKeys={onlinePresenceKeys}
                    recentlyOfflineKeys={recentlyOfflineKeys}
                    onUpdateReportingLine={handleUpdateReportingLine}
                  />
                )}

                {activeSection === 'focus_mode' && (
                  <FocusModeView
                    currentUser={currentUser}
                    preferences={userPreferences}
                    notifications={state.notifications}
                    onToggleFocusMode={handleToggleFocusMode}
                    onClearFocusCatchUp={handleClearFocusCatchUp}
                    onSelectNotification={handleSelectNotification}
                    onMarkAllRead={handleMarkAllRead}
                    onOpenUserSettings={() => handleSelectSection('user_settings')}
                  />
                )}

                {activeSection === 'sla_tracker' && (
                  <SlaDeadlineTrackerView
                    requests={state.requests}
                    meetings={state.meetings}
                    vaultDocuments={state.vaultDocuments}
                    departments={branding.departments}
                    slaPolicy={branding.slaPolicy ?? DEFAULT_SLA_POLICY}
                    onOpenRequest={(req) => setSelectedRequestId(req.id)}
                    onSelectSection={handleSelectSection}
                    onExportSuccess={(deptCount) =>
                      pushToast(
                        'SLA Scorecard Exported',
                        `Downloaded SLA tracking CSV across ${deptCount} departments.`,
                        'success',
                      )
                    }
                  />
                )}

                {activeSection === 'ooo_coverage' && (
                  <OooCoverageView
                    currentUser={currentUser}
                    activeRole={currentUser.role}
                    teamMembers={state.teamMembers}
                    requests={state.requests}
                    onSaveDelegation={handleSaveDelegation}
                    onOpenRequest={(req) => setSelectedRequestId(req.id)}
                    onOpenOrgChart={() => handleSelectSection('org_chart')}
                  />
                )}

                {activeSection === 'bottleneck_radar' && isSuperAdminOperator && (
                  <BottleneckRadarView
                    requests={state.requests}
                    pendingEditorChanges={state.pendingEditorChanges}
                    leaves={state.leaves}
                    teamMembers={state.teamMembers}
                    meetings={state.meetings}
                    sops={state.sops}
                    vaultDocuments={state.vaultDocuments}
                    departments={branding.departments}
                    slaPolicy={branding.slaPolicy ?? DEFAULT_SLA_POLICY}
                    onNavigateToSection={handleSelectSection}
                  />
                )}

                {activeSection === 'requests' && (
                  <RequestsQueueView
                    requests={state.requests}
                    departments={branding.departments}
                    activeRole={currentUser.role}
                    currentUserEmail={currentUser.email}
                    approvalBudgetThresholdUsd={branding.approvalBudgetThresholdUsd ?? 5000}
                    slaPolicy={branding.slaPolicy ?? DEFAULT_SLA_POLICY}
                    pendingEditorChanges={state.pendingEditorChanges}
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                    statusFilter={statusFilter}
                    onStatusFilterChange={setStatusFilter}
                    departmentFilter={departmentFilter}
                    onDepartmentFilterChange={setDepartmentFilter}
                    priorityFilter={priorityFilter}
                    onPriorityFilterChange={setPriorityFilter}
                    overdueOnly={overdueOnly}
                    onOverdueOnlyChange={setOverdueOnly}
                    onSelectRequest={(req) => setSelectedRequestId(req.id)}
                    onDuplicateRequest={handleDuplicateRequest}
                    onBulkUpdatePriority={handleBulkUpdatePriority}
                    onBulkExportSuccess={(count) =>
                      pushToast(
                        'CSV Export Complete',
                        `Exported ${count} selected operational request${count > 1 ? 's' : ''}.`,
                        'success',
                      )
                    }
                    onOpenImportModal={() => setImportModalOpen(true)}
                    onOpenCreateModal={handleOpenBlankCreateModal}
                  />
                )}

                {activeSection === 'projects' && (
                  <ProjectsDirectoryView
                    projects={state.projects}
                    requests={state.requests}
                    activeRole={currentUser.role}
                    currentUserEmail={currentUser.email}
                    currentUserName={currentUser.name}
                    departments={branding.departments}
                    teamMembers={state.teamMembers}
                    pendingEditorChanges={state.pendingEditorChanges}
                    onCreateProject={handleCreateProject}
                    onUpdateProject={handleUpdateProject}
                    onDeleteProject={handleDeleteProject}
                    onFilterQueueByProject={(projectCode) => {
                      setSearchQuery(projectCode);
                      setStatusFilter('All');
                      setDepartmentFilter('All');
                      setPriorityFilter('All');
                      setOverdueOnly(false);
                      navigateWithLogoTransition('requests');
                    }}
                  />
                )}

                {activeSection === 'assets' && (
                  <AssetsInventoryView
                    assets={state.assets}
                    activeRole={currentUser.role}
                    currentUserEmail={currentUser.email}
                    departments={branding.departments}
                    teamMembers={state.teamMembers}
                    pendingEditorChanges={state.pendingEditorChanges}
                    onRegisterAsset={handleRegisterAsset}
                    onTransferAsset={handleTransferAsset}
                    onLogMaintenance={handleLogAssetMaintenance}
                    onExportSuccess={(count) =>
                      pushToast(
                        'Asset Ledger Exported',
                        `Downloaded ${count} inventory asset record${count === 1 ? '' : 's'} as CSV.`,
                        'success',
                      )
                    }
                    onInspectRequest={handleInspectRequestById}
                  />
                )}

                {activeSection === 'sops' && (
                  <SopVaultView
                    sops={state.sops}
                    activeRole={currentUser.role}
                    currentUser={currentUser}
                    departments={branding.departments}
                    teamMembers={state.teamMembers}
                    pendingEditorChanges={state.pendingEditorChanges}
                    onPublishSop={handlePublishSop}
                    onToggleMandatory={handleToggleSopMandatory}
                    onAcknowledgeSop={handleAcknowledgeSop}
                    onReviseSop={handleReviseSop}
                    onStampSop={handleStampSop}
                    onTransitionSopWorkflow={handleTransitionSopWorkflow}
                    jumpToSopId={jumpSopId}
                    onClearJumpSop={() => setJumpSopId(null)}
                  />
                )}

                {activeSection === 'vault' && (
                  <DocumentVaultView
                    documents={state.vaultDocuments}
                    departments={branding.departments}
                    activeRole={currentUser.role}
                    currentUser={currentUser}
                    teamMembers={state.teamMembers}
                    pendingEditorChanges={state.pendingEditorChanges}
                    recycleBin={state.recycleBin}
                    onAddDocument={handleAddVaultDocument}
                    onUploadNewVersion={handleUploadVaultNewVersion}
                    onStampDocument={handleStampVaultDocument}
                    onDeleteDocument={handleDeleteVaultDocument}
                    onRequestSignOff={handleRequestVaultSignOff}
                    onAcknowledgeSignOff={handleAcknowledgeVaultSignOff}
                    onDecisionSignOff={handleDecisionVaultSignOff}
                    onTransitionVaultWorkflow={handleTransitionVaultWorkflow}
                    jumpToDocId={jumpVaultDocId}
                    onClearJumpDoc={() => setJumpVaultDocId(null)}
                    onRestoreRecycleItem={handleRestoreRecycleItem}
                    onPurgeRecycleItem={handlePurgeRecycleItem}
                    onSaveCvToEmployee={handleSaveCvToEmployee}
                    onNavigateToOurEmployee={() => handleSelectSection('dashboard')}
                  />
                )}

                {activeSection === 'leaves' && (
                  <LeavesView
                    leaves={state.leaves}
                    attendanceLogs={state.attendanceLogs}
                    activeRole={currentUser.role}
                    currentUser={currentUser}
                    departments={branding.departments}
                    teamMembers={state.teamMembers}
                    permissionMatrix={state.permissionMatrix}
                    shiftRosters={branding.shiftRosters}
                    onSaveShiftRosters={handleSaveShiftRosters}
                    onClockIn={handleClockIn}
                    onClockOut={handleClockOut}
                    onCreateLeave={handleCreateLeave}
                    onDecisionLeave={handleDecisionLeave}
                    onOpenAttendancePrintModal={(payload) =>
                      setAttendancePrintModal({ open: true, ...payload })
                    }
                    onDenyPermission={denyPermission}
                    jumpQuery={jumpLeaveQuery}
                    onClearJumpQuery={() => setJumpLeaveQuery(null)}
                  />
                )}

                {activeSection === 'meetings' && (
                  <MeetingsMomView
                    meetings={state.meetings}
                    activeRole={currentUser.role}
                    currentUser={currentUser}
                    departments={branding.departments}
                    teamMembers={state.teamMembers}
                    pendingEditorChanges={state.pendingEditorChanges}
                    onCreateMeeting={handleCreateMeeting}
                    onAddActionItem={handleAddMeetingActionItem}
                    onUpdateActionItemStatus={handleUpdateMeetingActionStatus}
                    onConvertActionToRequest={handleConvertActionToRequest}
                    onCompleteActionItem={handleCompleteMeetingActionItem}
                    onInspectRequest={handleInspectRequestById}
                    onStampMeeting={handleStampMeeting}
                    onDeleteMeeting={handleDeleteMeeting}
                    jumpToMeetingId={jumpMeetingId}
                    onClearJumpMeeting={() => setJumpMeetingId(null)}
                  />
                )}

                {activeSection === 'calendar' && (
                  <CalendarView
                    calendarEvents={state.calendarEvents}
                    meetings={state.meetings}
                    leaves={state.leaves}
                    departments={branding.departments}
                    teamMembers={state.teamMembers}
                    activeRole={currentUser.role}
                    currentUser={currentUser}
                    onSaveEvent={handleSaveCalendarEvent}
                    onDeleteEvent={handleDeleteCalendarEvent}
                    jumpToDate={jumpCalendarDate}
                    onClearJumpCalendar={() => setJumpCalendarDate(null)}
                  />
                )}

                {activeSection === 'pdf_extractor' && (
                  <PdfTextExtractorPanel
                    variant="page"
                    userKey={currentUser.email || currentUser.id}
                    onClose={() => handleSelectSection('vault')}
                    onSaveCvToEmployee={handleSaveCvToEmployee}
                    onNavigateToOurEmployee={() => handleSelectSection('dashboard')}
                  />
                )}

                {activeSection === 'holiday_calendar' && (
                  <HolidayCalendarView
                    companyName={branding.companyName}
                    onSelectSection={handleSelectSection}
                  />
                )}

                {activeSection === 'our_people' && (
                  <OurPeopleView
                    companyName={branding.companyName}
                    currentUser={currentUser}
                    projects={state.projects}
                    onNavigateToProjects={() => handleSelectSection('projects')}
                    onNavigateToMail={() => {
                      setMailChatRequestedMode({ mode: 'mail', nonce: Date.now() });
                      handleSelectSection('mailchat');
                    }}
                    onNotify={pushToast}
                  />
                )}

                {activeSection === 'trips' && (
                  <TripRequestsView
                    companyName={branding.companyName}
                    currentUser={currentUser}
                    teamMembers={state.teamMembers}
                    projects={state.projects}
                    departments={branding.departments}
                    tripRequests={state.tripRequests ?? []}
                    isAdmin={isSuperAdminOperator || currentUser.role === 'Admin'}
                    onCreateTrip={handleCreateTrip}
                    onUpdateTripStatus={handleUpdateTripStatus}
                  />
                )}

                {activeSection === 'audit' && isSuperAdminOperator && (
                  <AuditLogsView
                    logs={state.globalAuditLogs.filter((a) => !isPrivateCommsAuditEvent(a))}
                    onInspectRequest={handleInspectRequestById}
                    onExportSuccess={(count) =>
                      pushToast(
                        'CSV Compliance Report Exported',
                        `Downloaded ${count} filtered audit records.`,
                        'success',
                      )
                    }
                  />
                )}

                {activeSection === 'mailchat' && (
                  <MailChatHubView
                    currentUser={currentUser}
                    activeRole={currentUser.role}
                    teamMembers={state.teamMembers}
                    departments={branding.departments}
                    onlinePresenceKeys={onlinePresenceKeys}
                    recentlyOfflineKeys={recentlyOfflineKeys}
                    corporateMails={state.corporateMails.filter((m) =>
                      isStrictMailParticipant(m, currentUser.email),
                    )}
                    chatMessages={state.chatMessages.filter((msg) =>
                      isStrictChatParticipant(msg, currentUser.email),
                    )}
                    googleToken={googleToken}
                    googleEmail={googleEmail}
                    googleConnecting={googleConnecting}
                    onGoogleSignIn={handleGoogleWorkspaceSignIn}
                    onSendMail={handleSendCorporateMail}
                    onSaveDraft={handleSaveCorporateDraft}
                    onDeleteDraft={handleDeleteCorporateDraft}
                    onMoveMailsToTrash={handleMoveMailsToTrash}
                    onRestoreMailsFromTrash={handleRestoreMailsFromTrash}
                    onDeleteMailsPermanently={handleDeleteMailsPermanently}
                    onMarkMailRead={handleMarkMailRead}
                    onSendChatMessage={handleSendChatMessage}
                    onLoadDirectThread={handleLoadDirectThread}
                    onMarkChatRoomRead={handleMarkChatRoomRead}
                    onStartGoogleMeetSession={handleStartGoogleMeetSession}
                    teamChatEnabled={isTeamChatEnabled}
                    requestedViewMode={mailChatRequestedMode}
                    onNotify={pushToast}
                  />
                )}

                {activeSection === 'workspace' && (
                  <WorkspaceToolsView
                    activeTool={activeWorkspaceTool}
                    onSelectTool={setActiveWorkspaceTool}
                    activeRole={currentUser.role}
                    currentUser={currentUser}
                    teamMembers={state.teamMembers}
                    departments={branding.departments}
                    emails={state.workspaceEmails.filter((e) =>
                      isStrictWorkspaceEmailParticipant(e, currentUser.email),
                    )}
                    links={state.workspaceLinks}
                    googleToken={googleToken}
                    googleEmail={googleEmail}
                    googleDisplayName={googleDisplayName}
                    googlePhotoUrl={googlePhotoUrl}
                    googleConnecting={googleConnecting}
                    googleAuthError={googleAuthError}
                    onGoogleSignIn={handleGoogleWorkspaceSignIn}
                    onGoogleDisconnect={handleGoogleWorkspaceDisconnect}
                    onSaveEmailLog={handleSaveEmailLog}
                    onSaveWorkspaceLink={handleSaveWorkspaceLink}
                    onDeleteWorkspaceLink={handleDeleteWorkspaceLink}
                    onNotify={pushToast}
                    onGmailUnreadChange={setGmailUnreadCount}
                  />
                )}

                {activeSection === 'user_settings' && (
                  <UserSettingsView
                    currentUser={currentUser}
                    teamMembers={state.teamMembers}
                    activeRole={currentUser.role}
                    departments={branding.departments}
                    vaultDocuments={state.vaultDocuments}
                    notifications={state.notifications}
                    themePreference={themePreference}
                    isDarkMode={isDarkMode}
                    onSetThemePreference={handleSetThemePreference}
                    preferences={userPreferences}
                    onUpdatePreferences={handleUpdateUserPreferences}
                    onResetPreferences={handleResetUserPreferences}
                    onOpenVault={() => navigateWithLogoTransition('vault')}
                    onUploadAvatar={handleUploadAvatar}
                    onRemoveAvatar={handleRemoveAvatar}
                    avatarSyncError={avatarSyncError}
                    onRetryAvatarSync={handleRetryAvatarSync}
                    onSaveSignOffTitle={handleSaveSignOffTitle}
                    onUpdateDepartment={handleUpdateMemberDepartment}
                    onSaveDelegation={handleSaveDelegation}
                    onToggleFocusMode={handleToggleFocusMode}
                    onClearFocusCatchUp={handleClearFocusCatchUp}
                    onUpdatePassword={handleUpdatePassword}
                    authSession={authSession}
                    onSignOutAllDevices={handleSignOutAllDevices}
                    teamChatEnabled={isTeamChatEnabled}
                    onToggleTeamChat={isSuperAdminOperator ? handleToggleTeamChat : undefined}
                    maintenanceModeEnabled={isMaintenanceLocked}
                    maintenanceUpdating={maintenanceUpdating}
                    maintenanceUpdatedAt={maintenanceMeta.updated_at}
                    maintenanceUpdatedBy={maintenanceMeta.updated_by}
                    canManageMaintenance={canManageMaintenance}
                    onToggleMaintenanceMode={
                      canManageMaintenance
                        ? (locked) => void handleToggleMaintenanceMode(locked)
                        : undefined
                    }
                    onNotify={pushToast}
                    viewport={viewport}
                  />
                )}

                {activeSection === 'settings' && isSuperAdminOperator && (
                  <TeamSettingsView
                    activeRole={currentUser.role}
                    currentUserEmail={currentUser.email}
                    branding={branding}
                    permissionMatrix={state.permissionMatrix}
                    tableDiagnostics={tableDiagnostics}
                    isCheckingHealth={isCheckingHealth}
                    teamMembers={state.teamMembers}
                    onlinePresenceKeys={onlinePresenceKeys}
                    recentlyOfflineKeys={recentlyOfflineKeys}
                    requests={state.requests}
                    auditLogs={state.globalAuditLogs.filter((a) => !isPrivateCommsAuditEvent(a))}
                    notificationsCount={state.notifications.length}
                    vaultDocuments={state.vaultDocuments}
                    recycleBin={state.recycleBin}
                    isOnline={isOnline}
                    pendingSyncCount={pendingSyncCount}
                    dbConnected={dbConnected}
                    onUpdateBranding={handleUpdateBranding}
                    onResetBranding={handleResetBranding}
                    onUpdatePermissionMatrix={handleUpdatePermissionMatrix}
                    onRunHealthCheck={() => void handleRunHealthCheck()}
                    onForceCloudSync={() => void handleForceCloudSync()}
                    onRestoreRecycleItem={handleRestoreRecycleItem}
                    onPurgeRecycleItem={handlePurgeRecycleItem}
                    onUpdateMemberRole={handleUpdateMemberRole}
                    onUpdateMemberDepartment={handleUpdateMemberDepartment}
                    onToggleMemberActive={handleToggleMemberActive}
                    onApproveUser={handleApproveUser}
                    onRejectUser={handleRejectUser}
                    onDeleteMember={handleDeleteMember}
                    onRefreshUsers={() => handleRefreshUsersFromCloud(false)}
                    onPreApproveUser={handlePreApproveUser}
                    onProvisionEmployee={handleProvisionEmployee}
                    onDownloadBackup={handleDownloadBackup}
                    onRestoreBackup={handleRestoreBackup}
                    onBackupError={(msg) => pushToast('Backup Restore Failed', msg, 'error')}
                    pendingEditorChanges={state.pendingEditorChanges}
                    onApproveEditorChange={handleApproveEditorChange}
                    onRejectEditorChange={handleRejectEditorChange}
                    onOpenOrgChart={() => handleSelectSection('org_chart')}
                  />
                )}
              </>
            )}
          </main>
        </div>

        {/* Create / Edit Request Modal */}
        {createModalOpen &&
          hasWorkspacePermission(
            currentUser.role,
            currentUser.email,
            state.permissionMatrix,
            'create_requests',
          ) && (
          <CreateRequestModal
            nextRequestId={nextRequestId}
            departments={branding.departments}
            categories={branding.categories}
            projects={state.projects}
            assets={state.assets}
            activeRole={currentUser.role}
            approvalBudgetThresholdUsd={branding.approvalBudgetThresholdUsd ?? 5000}
            templateSource={templateSource}
            editingRequest={editingRequest}
            onClose={() => {
              setCreateModalOpen(false);
              setTemplateSource(null);
              setEditingRequest(null);
            }}
            onCreate={handleCreateRequest}
            onEdit={handleEditRequest}
          />
        )}

        {/* CSV Bulk Import Modal */}
        {importModalOpen &&
          hasWorkspacePermission(
            currentUser.role,
            currentUser.email,
            state.permissionMatrix,
            'create_requests',
          ) && (
          <ImportRequestsModal
            nextRequestId={nextRequestId}
            departments={branding.departments}
            activeRole={currentUser.role}
            onClose={() => setImportModalOpen(false)}
            onImport={handleImportRequests}
          />
        )}

        {/* User Profile & Digital Sign-Off Modal */}
        {profileModalOpen && (
          <UserProfileModal
            user={currentUser}
            teamMembers={state.teamMembers}
            departments={branding.departments}
            pendingAssignedCount={pendingAssignedCount}
            onlinePresenceKeys={onlinePresenceKeys}
            recentlyOfflineKeys={recentlyOfflineKeys}
            onClose={() => setProfileModalOpen(false)}
            onUploadAvatar={handleUploadAvatar}
            onRemoveAvatar={handleRemoveAvatar}
            avatarSyncError={avatarSyncError}
            onRetryAvatarSync={handleRetryAvatarSync}
            onSaveSignOffTitle={handleSaveSignOffTitle}
            onUpdateDepartment={handleUpdateMemberDepartment}
            onSaveDelegation={handleSaveDelegation}
            onUpdatePassword={handleUpdatePassword}
            onNotify={pushToast}
          />
        )}

        {/* Detailed Record Drawer */}
        {selectedRequest && (
          <RequestDetailDrawer
            request={selectedRequest}
            activeRole={currentUser.role}
            approvalBudgetThresholdUsd={branding.approvalBudgetThresholdUsd ?? 5000}
            slaPolicy={branding.slaPolicy ?? DEFAULT_SLA_POLICY}
            pendingEditorChanges={state.pendingEditorChanges}
            subtasks={state.subtasks}
            taskComments={state.taskComments}
            teamMembers={state.teamMembers}
            onClose={() => setSelectedRequestId(null)}
            onEditRequest={handleOpenEditRequestModal}
            onToggleChecklistItem={handleToggleChecklistItem}
            onTransitionStatus={handleTransitionStatus}
            onStage1Approve={handleStage1SignOff}
            onUpdateRequestFinancials={handleUpdateRequestFinancials}
            onAddComment={handleAddComment}
            onDeleteRequest={handleDeleteRequest}
            onAddSubtask={handleAddSubtask}
            onToggleSubtask={handleToggleSubtask}
            onDeleteSubtask={handleDeleteSubtask}
            onAddTaskComment={handleAddTaskComment}
            onExportReport={(requestId) =>
              setReportModalState({ open: true, requestId })
            }
            onDuplicateRequest={handleDuplicateRequest}
            onEscalateRequest={handleEscalateRequest}
          />
        )}

        {/* Quick-Access Floating Team Chat & Google Meet Drawer */}
        {isTeamChatEnabled && activeSection !== 'mailchat' && (
          <QuickChatDrawer
            currentUser={currentUser}
            teamMembers={state.teamMembers}
            departments={branding.departments}
            onlinePresenceKeys={onlinePresenceKeys}
            recentlyOfflineKeys={recentlyOfflineKeys}
            chatMessages={state.chatMessages.filter((msg) =>
              isStrictChatParticipant(msg, currentUser.email),
            )}
            onSendChatMessage={handleSendChatMessage}
            onLoadDirectThread={handleLoadDirectThread}
            onMarkChatRoomRead={handleMarkChatRoomRead}
            onStartGoogleMeetSession={handleStartGoogleMeetSession}
            onOpenFullHub={() => navigateWithLogoTransition('mailchat')}
            teamChatEnabled={isTeamChatEnabled}
            viewport={viewport}
          />
        )}

        {/* Toast Notifications */}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>

      {/* Print-Ready Official Report Modal */}
      {reportModalState.open && (
        <OfficialReportModal
          branding={branding}
          requests={state.requests}
          attendanceLogs={state.attendanceLogs}
          teamMembers={state.teamMembers}
          initialRequestId={reportModalState.requestId}
          currentUser={currentUser}
          onClose={() => setReportModalState({ open: false, requestId: null })}
          onPrintTriggered={(reportTitle) =>
            pushToast('Print Dialog Opened', `Preparing ${reportTitle} for PDF/Print.`, 'info')
          }
        />
      )}

      {/* Print-Ready Attendance & Punctuality Summary Modal */}
      {attendancePrintModal?.open && (
        <div
          className="print-report-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-2.5 sm:p-4 dark:bg-slate-950/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendance-summary-print-heading"
        >
          <div className="print-report-dialog flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            {/* Non-Printable Action Bar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="min-w-0">
                <h2
                  id="attendance-summary-print-heading"
                  className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  Shift &amp; Attendance Summary Report
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {attendancePrintModal.startDate} to {attendancePrintModal.endDate} · Department:{' '}
                  {attendancePrintModal.department === 'All'
                    ? 'All Departments'
                    : attendancePrintModal.department}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportAttendanceSummaryCsv({
                      companyName: branding.companyName,
                      startDate: attendancePrintModal.startDate,
                      endDate: attendancePrintModal.endDate,
                      department:
                        attendancePrintModal.department === 'All'
                          ? 'All Departments'
                          : attendancePrintModal.department,
                      preparedBy: `${currentUser.name} (${currentUser.employeeId})`,
                      rows: attendancePrintModal.rows,
                    });
                    pushToast(
                      'Attendance CSV Exported',
                      `Exported ${attendancePrintModal.rows.length} employee summary row(s).`,
                      'success',
                    );
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pushToast(
                      'Print Dialog Opened',
                      'Preparing Shift & Attendance Summary Report for PDF/Print.',
                      'info',
                    );
                    window.print();
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-indigo-600 dark:hover:bg-indigo-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAttendancePrintModal(null)}
                  aria-label="Close attendance summary print preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Printable Report Body */}
            <div className="print-report-scroll flex-1 overflow-y-auto bg-white p-4 text-slate-900 sm:p-8">
              {/* Branded Deep Navy Header (#0F172A) */}
              <div className="rounded-xl bg-[#0F172A] px-5 py-4 text-white">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10">
                      <NexOpsLogo className="h-7 w-7 text-white" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold tracking-widest text-indigo-300 uppercase">
                        {branding.companyName} · Official Attendance Governance
                      </p>
                      <h3 className="text-lg font-bold tracking-tight text-white">
                        Shift &amp; Attendance Summary Report
                      </h3>
                    </div>
                  </div>
                  <div className="text-right text-[11px] text-slate-300">
                    <p>
                      Period:{' '}
                      <strong className="text-white">
                        {attendancePrintModal.startDate} → {attendancePrintModal.endDate}
                      </strong>
                    </p>
                    <p>
                      Scope:{' '}
                      <strong className="text-white">
                        {attendancePrintModal.department === 'All'
                          ? 'All Departments'
                          : attendancePrintModal.department}
                      </strong>
                    </p>
                    <p>Generated: {formatDateTime(new Date().toISOString())}</p>
                  </div>
                </div>
              </div>

              {/* KPI Totals Strip */}
              {(() => {
                const rows = attendancePrintModal.rows;
                const totalHours = rows.reduce((s, r) => s + r.totalHours, 0);
                const totalLate = rows.reduce((s, r) => s + r.lateCount, 0);
                const totalEarlyOut = rows.reduce((s, r) => s + r.earlyOutCount, 0);
                const avgPunctuality =
                  rows.length > 0
                    ? Math.round(
                        rows.reduce((s, r) => s + r.punctualityScore, 0) / rows.length,
                      )
                    : 100;
                return (
                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                        Personnel Covered
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                        {rows.length}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                        Total Hours Logged
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                        {totalHours.toFixed(1)}h
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                        Late / Early Out
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-amber-700 tabular-nums">
                        {totalLate} / {totalEarlyOut}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                        Avg Punctuality
                      </p>
                      <p className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums">
                        {avgPunctuality}%
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Summary Table */}
              <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-100 text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                      <th className="px-3 py-2.5">Employee</th>
                      <th className="px-3 py-2.5">Department</th>
                      <th className="px-3 py-2.5 text-right">Present Days</th>
                      <th className="px-3 py-2.5 text-right">Total Hours</th>
                      <th className="px-3 py-2.5 text-right">Late</th>
                      <th className="px-3 py-2.5 text-right">Early Out</th>
                      <th className="px-3 py-2.5 text-right">Punctuality %</th>
                      <th className="px-3 py-2.5">Leave Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {attendancePrintModal.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-4 py-6 text-center text-xs text-slate-500"
                        >
                          No attendance or roster records match this period and department.
                        </td>
                      </tr>
                    ) : (
                      attendancePrintModal.rows.map((row) => (
                        <tr key={row.key} className="hover:bg-slate-50/60">
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {row.name}
                            <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                              ({row.employeeId})
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-700">{row.department}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {row.presentDays}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {row.totalHours.toFixed(2)}h
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-amber-700">
                            {row.lateCount}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-orange-700">
                            {row.earlyOutCount}
                          </td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums text-emerald-700">
                            {row.punctualityScore}%
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                row.leaveStatus === 'On Leave'
                                  ? 'bg-amber-100 text-amber-800'
                                  : row.leaveStatus === 'Pending Leave'
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {row.leaveStatus}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Official Super Admin Verification Footer */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-[11px] text-slate-600">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>
                    Verified by{' '}
                    <strong className="text-slate-900">
                      {currentUser.name} ({currentUser.employeeId})
                    </strong>
                    {isSuperAdminOperator ? ' · Primary Super Administrator' : ''}
                  </span>
                </div>
                <span className="text-slate-400">
                  {branding.companyName} · Confidential Enterprise Record
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
      {pendingShortcutPrefix === 'g' && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-5 left-1/2 z-[65] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs text-slate-100 shadow-xl"
        >
          <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-slate-600 bg-slate-800 px-1.5 font-mono text-[11px] font-bold text-white">
            G
          </kbd>
          <span className="text-slate-300">
            then press <strong className="text-white">D</strong> Dashboard,{' '}
            <strong className="text-white">R</strong> Requests,{' '}
            <strong className="text-white">P</strong> Projects,{' '}
            <strong className="text-white">C</strong> Calendar, or{' '}
            <strong className="text-white">?</strong> for all
          </span>
        </div>
      )}
      <KeyboardShortcutsModal
        open={shortcutsOverlayOpen}
        onClose={() => setShortcutsOverlayOpen(false)}
        onNavigateSection={(section) => {
          setSelectedRequestId(null);
          setMobileMenuOpen(false);
          handleSelectSection(section);
        }}
        onOpenSearch={() => window.dispatchEvent(new CustomEvent('nexops:open-search'))}
        onOpenCreateRequest={handleOpenBlankCreateModal}
        canCreateRequests={hasWorkspacePermission(
          currentUser.role,
          currentUser.email,
          state.permissionMatrix,
          'create_requests',
        )}
        isSuperAdmin={isSuperAdminOperator}
        teamChatEnabled={isTeamChatEnabled}
      />
      {loadingOverlay}
    </div>
  );
}
