import {
  Bell,
  BellOff,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarOff,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FolderLock,
  Globe,
  HardDrive,
  IdCard,
  KeyRound,
  Landmark,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  MoreVertical,
  Palette,
  PenTool,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Thermometer,
  Trash2,
  Type,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { ViewportInfo } from '../hooks/useViewport';
import {
  AppNotification,
  AuthSession,
  DEFAULT_FOCUS_MODE,
  Department,
  DocumentVaultFolder,
  DocumentVaultItem,
  FocusSnoozeDuration,
  FontStyleOption,
  Role,
  TeamMember,
  TemperatureUnit,
  TextScaleOption,
  ThemePreference,
  TimeFormatOption,
  UserPreferences,
} from '../types/nexops';
import {
  calculateFolderStorageStats,
  calculateVaultStorageStats,
  copyTextToClipboard,
  CORPORATE_THEME_COMBOS,
  evaluatePasswordStrength,
  formatDateTime,
  formatOooWindow,
  formatStorageInGb,
  formatStorageInMb,
  formatStorageSize,
  getFocusRemainingLabel,
  isFocusModeCurrentlyActive,
  isMaintenanceAdminEmail,
  isMemberOutOfOfficeActive,
  isSuperAdminEmail,
  normalizeCorporateThemeCombo,
  resolveFontFamilyCss,
  TEN_GB_BYTES,
  validateStrongPassword,
} from '../utils/storage';
import { RoleBadge } from './StatusIndicator';
import { ThemesIdentityPanel } from './ThemesIdentityPanel';
import { UserAvatar } from './UserAvatar';

export type SettingsTabId =
  | 'all'
  | 'appearance'
  | 'typography'
  | 'storage'
  | 'profile'
  | 'notifications'
  | 'regional';

type SettingsMenuItemId =
  | 'appearance'
  | 'typography'
  | 'storage'
  | 'profile'
  | 'team_chat'
  | 'maintenance'
  | 'ooo'
  | 'password'
  | 'security'
  | 'notifications'
  | 'regional';

const STANDARD_USER_SETTINGS_SECTIONS: SettingsMenuItemId[] = [
  'appearance',
  'storage',
  'profile',
];

interface UserSettingsViewProps {
  currentUser: TeamMember;
  teamMembers?: TeamMember[];
  activeRole: Role;
  departments: Department[];
  vaultDocuments: DocumentVaultItem[];
  notifications?: AppNotification[];
  themePreference: ThemePreference;
  isDarkMode: boolean;
  onSetThemePreference: (pref: ThemePreference) => void;
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>, feedbackLabel?: string) => void;
  onResetPreferences: () => void;
  onOpenVault: () => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onRemoveAvatar: () => Promise<void>;
  avatarSyncError?: string | null;
  onRetryAvatarSync?: () => Promise<void>;
  onSaveSignOffTitle: (userId: string, signOffTitle: string) => void;
  onUpdateDepartment: (userId: string, department: Department) => void;
  onSaveDelegation?: (
    userId: string,
    outOfOffice: boolean,
    delegateApproverId?: string,
    oooMeta?: {
      oooStartDate?: string;
      oooEndDate?: string;
      oooNote?: string;
    },
  ) => void;
  onToggleFocusMode?: (duration: FocusSnoozeDuration | 'off') => void;
  onClearFocusCatchUp?: () => void;
  onUpdatePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  authSession?: AuthSession | null;
  onSignOutAllDevices?: () => Promise<void> | void;
  teamChatEnabled?: boolean;
  onToggleTeamChat?: (enabled: boolean) => void;
  maintenanceModeEnabled?: boolean;
  maintenanceUpdating?: boolean;
  maintenanceUpdatedAt?: string | null;
  maintenanceUpdatedBy?: string | null;
  canManageMaintenance?: boolean;
  onToggleMaintenanceMode?: (locked: boolean) => void;
  onNotify?: (
    title: string,
    description?: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
    bypassFocusSuppression?: boolean,
  ) => void;
  viewport: ViewportInfo;
}

const FONT_STYLE_OPTIONS: {
  id: FontStyleOption;
  label: string;
  badge?: string;
  description: string;
}[] = [
  {
    id: 'calibri',
    label: 'Calibri (Default)',
    badge: 'Active Standard',
    description: 'Corporate standard typeface across NexOps Hub',
  },
  {
    id: 'segoe',
    label: 'Segoe UI',
    description: 'Crisp Windows desktop interface typography',
  },
  {
    id: 'inter',
    label: 'Inter',
    description: 'Modern neutral sans-serif optimized for screens',
  },
  {
    id: 'system',
    label: 'System Sans',
    description: 'Native operating system UI font stack',
  },
];

const TEXT_SCALE_OPTIONS: {
  id: TextScaleOption;
  label: string;
  note: string;
}[] = [
  { id: '95', label: '95%', note: 'Compact reading' },
  { id: '100', label: '100% Default', note: 'Balanced standard' },
  { id: '105', label: '105%', note: 'Enhanced legibility' },
];

const VAULT_CATEGORY_META: {
  folder: DocumentVaultFolder;
  icon: typeof FolderLock;
  colorClass: string;
}[] = [
  {
    folder: 'HR & Policies',
    icon: ShieldCheck,
    colorClass: 'bg-indigo-50 text-indigo-600 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  },
  {
    folder: 'Operations & SOPs',
    icon: Briefcase,
    colorClass: 'bg-sky-50 text-sky-600 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  {
    folder: 'Accounts & Finance',
    icon: Landmark,
    colorClass: 'bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  {
    folder: 'Client Contracts',
    icon: FileText,
    colorClass: 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
];

const WEATHER_CITY_PRESETS = [
  'Lahore, Pakistan',
  'Islamabad, Pakistan',
  'Karachi, Pakistan',
  'Dubai, UAE',
  'London, UK',
  'New York, USA',
];

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Karachi', label: 'Asia/Karachi (PKT · UTC+05:00)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST · UTC+04:00)' },
  { value: 'Asia/Riyadh', label: 'Asia/Riyadh (AST · UTC+03:00)' },
  { value: 'Europe/London', label: 'Europe/London (GMT / BST)' },
  { value: 'America/New_York', label: 'America/New_York (EST / EDT)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT · UTC+08:00)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
];

export function UserSettingsView({
  currentUser,
  teamMembers = [],
  activeRole,
  departments,
  vaultDocuments,
  notifications = [],
  themePreference,
  isDarkMode,
  onSetThemePreference,
  preferences,
  onUpdatePreferences,
  onResetPreferences,
  onOpenVault,
  onUploadAvatar,
  onRemoveAvatar,
  avatarSyncError,
  onRetryAvatarSync,
  onSaveSignOffTitle,
  onUpdateDepartment,
  onSaveDelegation,
  onToggleFocusMode,
  onClearFocusCatchUp,
  onUpdatePassword,
  authSession,
  onSignOutAllDevices,
  teamChatEnabled = true,
  onToggleTeamChat,
  maintenanceModeEnabled = false,
  maintenanceUpdating = false,
  maintenanceUpdatedAt = null,
  maintenanceUpdatedBy = null,
  canManageMaintenance,
  onToggleMaintenanceMode,
  onNotify,
  viewport,
}: UserSettingsViewProps) {
  const [selectedSection, setSelectedSection] = useState<SettingsMenuItemId>('appearance');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const [typographyExpanded, setTypographyExpanded] = useState(true);
  const isSuperAdmin = activeRole === 'Admin' && isSuperAdminEmail(currentUser.email);
  const isAdminOrSuperAdmin =
    activeRole === 'Admin' || isSuperAdminEmail(currentUser.email);
  const hasMaintenanceAccess =
    canManageMaintenance ?? (isAdminOrSuperAdmin || isMaintenanceAdminEmail(currentUser.email));

  const effectiveSection: SettingsMenuItemId = useMemo(() => {
    if (selectedSection === 'maintenance' && hasMaintenanceAccess && onToggleMaintenanceMode) {
      return 'maintenance';
    }
    if (!isAdminOrSuperAdmin && !STANDARD_USER_SETTINGS_SECTIONS.includes(selectedSection)) {
      return 'appearance';
    }
    if (selectedSection === 'team_chat' && !isSuperAdmin) {
      return 'appearance';
    }
    if (selectedSection === 'maintenance' && !hasMaintenanceAccess) {
      return 'appearance';
    }
    return selectedSection;
  }, [
    hasMaintenanceAccess,
    isAdminOrSuperAdmin,
    isSuperAdmin,
    onToggleMaintenanceMode,
    selectedSection,
  ]);

  useEffect(() => {
    if (effectiveSection !== selectedSection) {
      setSelectedSection(effectiveSection);
    }
  }, [effectiveSection, selectedSection]);

  // Profile Photo & Identity Copy state
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [copiedIdentityField, setCopiedIdentityField] = useState<'name' | 'email' | null>(null);
  const identityCopyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (identityCopyTimerRef.current !== null) {
        window.clearTimeout(identityCopyTimerRef.current);
      }
    };
  }, []);

  const handleCopyIdentity = async (field: 'name' | 'email') => {
    const value = field === 'name' ? currentUser.name : currentUser.email;
    const copied = await copyTextToClipboard(value);
    if (copied) {
      setCopiedIdentityField(field);
      if (identityCopyTimerRef.current !== null) {
        window.clearTimeout(identityCopyTimerRef.current);
      }
      identityCopyTimerRef.current = window.setTimeout(() => {
        setCopiedIdentityField((prev) => (prev === field ? null : prev));
      }, 2200);
      onNotify?.(
        'Success!',
        field === 'name' ? 'Name copied to clipboard' : 'Email copied to clipboard',
        'success',
        true,
      );
    } else {
      onNotify?.(
        'Copy Unavailable',
        `Select and copy ${field === 'name' ? 'your name' : 'your email'} manually.`,
        'warning',
        true,
      );
    }
  };

  // Digital Sign-Off Title state
  const [signOffTitle, setSignOffTitle] = useState(currentUser.signOffTitle || currentUser.title);
  const [signOffError, setSignOffError] = useState<string | null>(null);
  const [signOffSaved, setSignOffSaved] = useState(false);

  // Password Change & Session Control state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmRevokeOpen, setConfirmRevokeOpen] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  const pwStrength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const pwCheck = useMemo(() => validateStrongPassword(newPassword), [newPassword]);
  const pwMatches = confirmPassword.length > 0 && newPassword === confirmPassword;

  // Weather city draft
  const [weatherCityInput, setWeatherCityInput] = useState(preferences.weatherCity);

  useEffect(() => {
    setWeatherCityInput(preferences.weatherCity);
  }, [preferences.weatherCity]);

  useEffect(() => {
    setSignOffTitle(currentUser.signOffTitle || currentUser.title);
  }, [currentUser.signOffTitle, currentUser.title]);

  const activeCorporateTheme = normalizeCorporateThemeCombo(preferences.corporateTheme);
  const activeCorporateComboMeta = useMemo(
    () =>
      CORPORATE_THEME_COMBOS.find((combo) => combo.id === activeCorporateTheme) ??
      CORPORATE_THEME_COMBOS[0],
    [activeCorporateTheme],
  );

  const departmentOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...(departments.length > 0
              ? departments
              : ['Engineering', 'Operations', 'QA', 'Admin', 'Finance']),
            currentUser.department,
          ].filter(Boolean),
        ),
      ),
    [departments, currentUser.department],
  );

  const storageStats = useMemo(
    () => calculateVaultStorageStats(vaultDocuments),
    [vaultDocuments],
  );

  const categoryBreakdown = useMemo(() => {
    const byFolder = calculateFolderStorageStats(vaultDocuments);
    return VAULT_CATEGORY_META.map((meta) => {
      const fStats = byFolder[meta.folder];
      return {
        ...meta,
        count: fStats.itemCount,
        bytes: fStats.bytes,
        gbLabel: fStats.gbLabel,
        mbLabel: fStats.mbLabel,
        fileCount: fStats.fileCount,
        linkCount: fStats.linkCount,
        quotaSharePercent: fStats.quotaSharePercent,
      };
    });
  }, [vaultDocuments]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const settingsMenuItems = useMemo(() => {
    const activeFontLabel =
      FONT_STYLE_OPTIONS.find((f) => f.id === preferences.fontStyle)?.label.replace(
        ' (Default)',
        '',
      ) ?? 'Calibri';
    const items: {
      id: SettingsMenuItemId;
      label: string;
      sublabel: string;
      tab: Exclude<SettingsTabId, 'all'>;
      targetId: string;
      icon: typeof Settings;
      statusPill?: string;
    }[] = [
      {
        id: 'appearance',
        label: 'Themes & Identity',
        sublabel: `${activeCorporateComboMeta.shortLabel} · ${isDarkMode ? 'Dark' : 'Light'}`,
        tab: 'appearance',
        targetId: 'settings-section-appearance',
        icon: Palette,
      },
      ...(isAdminOrSuperAdmin
        ? [
            {
              id: 'typography' as const,
              label: 'Typography & Font Style',
              sublabel: `${activeFontLabel} · ${preferences.textScale}%`,
              tab: 'typography' as const,
              targetId: 'settings-section-typography',
              icon: Type,
            },
          ]
        : []),
      {
        id: 'storage',
        label: 'Cloud Storage & Vault Quota',
        sublabel: `${storageStats.usedPercent.toFixed(1)}% of 10.0 GB used`,
        tab: 'storage',
        targetId: 'settings-section-storage',
        icon: HardDrive,
      },
      {
        id: 'profile',
        label: 'Profile & Account Security',
        sublabel: 'Identity, photo & sign-off',
        tab: 'profile',
        targetId: 'settings-section-profile',
        icon: ShieldCheck,
      },
      ...(isSuperAdmin && onToggleTeamChat
        ? [
            {
              id: 'team_chat' as const,
              label: 'Team Chat',
              sublabel: 'Super Admin control',
              tab: 'profile' as const,
              targetId: 'settings-section-team-chat',
              icon: MessageSquare,
              statusPill: teamChatEnabled ? 'On' : 'Off',
            },
          ]
        : []),
      ...(hasMaintenanceAccess && onToggleMaintenanceMode
        ? [
            {
              id: 'maintenance' as const,
              label: 'Maintenance Mode',
              sublabel: 'Admin update lock',
              tab: 'profile' as const,
              targetId: 'settings-section-maintenance',
              icon: Wrench,
              statusPill: maintenanceModeEnabled ? 'Active' : 'Inactive',
            },
          ]
        : []),
      ...(isAdminOrSuperAdmin && onSaveDelegation
        ? [
            {
              id: 'ooo' as const,
              label: 'Out-of-Office Coverage',
              sublabel: isMemberOutOfOfficeActive(currentUser)
                ? 'Active coverage window'
                : 'Away schedule & cover',
              tab: 'profile' as const,
              targetId: 'settings-section-ooo',
              icon: CalendarOff,
            },
          ]
        : []),
      ...(isAdminOrSuperAdmin
        ? [
            {
              id: 'password' as const,
              label: 'Change Password',
              sublabel: 'Update security credentials',
              tab: 'profile' as const,
              targetId: 'settings-section-password',
              icon: KeyRound,
            },
            {
              id: 'security' as const,
              label: 'Security & Session Status',
              sublabel: 'Idle lock & active sessions',
              tab: 'profile' as const,
              targetId: 'settings-section-security',
              icon: Lock,
            },
            {
              id: 'notifications' as const,
              label: 'Notifications & Workspace Alerts',
              sublabel: 'Focus mode & live alerts',
              tab: 'notifications' as const,
              targetId: 'settings-section-notifications',
              icon: Bell,
            },
            {
              id: 'regional' as const,
              label: 'Regional & Device',
              sublabel: preferences.weatherCity || 'Timezone & viewport',
              tab: 'regional' as const,
              targetId: 'settings-section-regional',
              icon: Globe,
            },
          ]
        : []),
    ];
    return items;
  }, [
    activeCorporateComboMeta.shortLabel,
    currentUser,
    hasMaintenanceAccess,
    isAdminOrSuperAdmin,
    isDarkMode,
    isSuperAdmin,
    maintenanceModeEnabled,
    onSaveDelegation,
    onToggleMaintenanceMode,
    onToggleTeamChat,
    preferences.fontStyle,
    preferences.textScale,
    preferences.weatherCity,
    storageStats.usedPercent,
    teamChatEnabled,
  ]);

  const handleSelectMenuItem = (item: (typeof settingsMenuItems)[number]) => {
    if (!isAdminOrSuperAdmin && !STANDARD_USER_SETTINGS_SECTIONS.includes(item.id)) {
      return;
    }
    if (item.id === 'team_chat' && !isSuperAdmin) {
      return;
    }
    setSelectedSection(item.id);
    setMenuOpen(false);
    if (item.id === 'typography') {
      setTypographyExpanded(true);
    }
  };

  const handleAvatarFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      await onUploadAvatar(file);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Unable to upload profile picture.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      await onRemoveAvatar();
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Unable to remove profile picture.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRetrySync = async () => {
    if (!onRetryAvatarSync) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      await onRetryAvatarSync();
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Unable to retry cloud sync.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveSignature = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = signOffTitle.trim();
    if (!trimmed) {
      setSignOffError('Digital Approval Sign-Off Title cannot be empty.');
      return;
    }
    setSignOffError(null);
    onSaveSignOffTitle(currentUser.id, trimmed);
    setSignOffSaved(true);
    window.setTimeout(() => setSignOffSaved(false), 2400);
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    if (!currentPassword.trim()) {
      setPasswordStatus({ type: 'error', message: 'Enter your current password.' });
      return;
    }
    const validation = validateStrongPassword(newPassword);
    if (!validation.valid) {
      setPasswordStatus({
        type: 'error',
        message: validation.error || 'Password does not meet security requirements.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({
        type: 'error',
        message: 'New password and confirmation do not match.',
      });
      return;
    }

    setUpdatingPassword(true);
    try {
      await onUpdatePassword(newPassword, currentPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordStatus({
        type: 'success',
        message: 'Password updated securely and logged to audit trail.',
      });
    } catch (err) {
      setPasswordStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update password.',
      });
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!onSignOutAllDevices) return;
    setRevokingSessions(true);
    try {
      await onSignOutAllDevices();
    } finally {
      setRevokingSessions(false);
      setConfirmRevokeOpen(false);
    }
  };

  const handleApplyWeatherCity = (e: FormEvent) => {
    e.preventDefault();
    const clean = weatherCityInput.trim();
    if (!clean) return;
    onUpdatePreferences({ weatherCity: clean }, `Default Weather City set to ${clean}`);
  };

  const DeviceIcon =
    viewport.deviceType === 'mobile'
      ? Smartphone
      : viewport.deviceType === 'tablet'
        ? Tablet
        : Laptop;

  return (
    <div className="min-w-0 w-full max-w-full space-y-5 sm:space-y-6">
      {/* Page Hero Banner (Deep Navy #0F172A Branding) */}
      <section className="relative rounded-xl border border-slate-800 bg-[#0F172A] p-4 text-white shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/20 text-indigo-300">
              <Settings className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-lg font-bold text-white sm:text-xl">
                  Workspace &amp; Account Settings
                </h1>
                <span className="rounded-md border border-indigo-400/30 bg-indigo-500/20 px-2 py-0.5 text-[11px] font-semibold text-indigo-200">
                  {isSuperAdmin ? 'Super Admin' : activeRole}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-sm">
                {isAdminOrSuperAdmin
                  ? 'Personalize theme, typography, cloud vault storage visibility, alert preferences, regional weather & security credentials.'
                  : 'Manage your corporate profile, workspace themes, and cloud vault storage usage.'}
              </p>
            </div>
          </div>

          <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
            <button
              type="button"
              onClick={() => {
                onResetPreferences();
                setWeatherCityInput('Lahore, Pakistan');
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 text-xs font-semibold whitespace-nowrap text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Preferences</span>
            </button>

            {/* Three-Dots (⋮) Trigger & Exclusive Blue Settings Menu Card */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                id="settings-menu-button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls="settings-blue-menu-card"
                aria-label="Open Settings Menu"
                title="Settings Menu"
                onClick={() => setMenuOpen((prev) => !prev)}
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-blue-400 ${
                  menuOpen
                    ? 'border-blue-300 bg-blue-600 text-white shadow-sm'
                    : 'border-blue-400/50 bg-blue-600/90 text-white hover:bg-blue-500'
                }`}
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  id="settings-blue-menu-card"
                  role="menu"
                  aria-label="Settings Menu"
                  className="fixed inset-x-3 top-20 z-50 max-h-[calc(100dvh-6rem)] w-auto rounded-xl border border-blue-500 bg-blue-700 p-3 text-white shadow-2xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:max-h-[75vh] sm:w-80 dark:border-blue-600 dark:bg-blue-900"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-blue-500/60 pb-2.5 dark:border-blue-700/80">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-blue-400/50 bg-blue-800/80 text-white">
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-display text-xs font-bold tracking-tight text-white">
                          Settings Menu
                        </h2>
                        <p className="truncate text-[11px] text-blue-100">
                          Choose a section to configure
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMenuOpen(false)}
                      aria-label="Close Settings Menu"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-blue-100 transition-colors hover:bg-blue-600 hover:text-white focus-visible:outline-2 focus-visible:outline-white dark:hover:bg-blue-800"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <nav
                    aria-label="Settings Menu Options"
                    className="mt-2.5 max-h-[calc(100dvh-11rem)] space-y-1 overflow-y-auto pr-0.5 sm:max-h-[62vh]"
                  >
                    {settingsMenuItems.map((item) => {
                      const Icon = item.icon;
                      const isSelected = effectiveSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSelectMenuItem(item)}
                          aria-current={isSelected ? 'true' : undefined}
                          className={`group flex w-full items-center justify-between gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-white ${
                            isSelected
                              ? 'border-white bg-white text-blue-950 shadow-xs'
                              : 'border-transparent text-white hover:bg-blue-600/90 dark:hover:bg-blue-800/90'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              aria-hidden="true"
                              className={`h-4 w-4 shrink-0 ${
                                isSelected ? 'text-blue-700' : 'text-blue-100 group-hover:text-white'
                              }`}
                            />
                            <div className="min-w-0">
                              <span className="block truncate text-xs font-semibold">
                                {item.label}
                              </span>
                              <span
                                className={`block truncate text-[10px] ${
                                  isSelected ? 'text-blue-700' : 'text-blue-100/90'
                                }`}
                              >
                                {item.sublabel}
                              </span>
                            </div>
                          </div>
                          {item.statusPill && (
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                item.id === 'maintenance'
                                  ? isSelected
                                    ? maintenanceModeEnabled
                                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                                      : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : maintenanceModeEnabled
                                      ? 'border-amber-300/70 bg-amber-500/30 text-white'
                                      : 'border-emerald-300/60 bg-emerald-500/25 text-white'
                                  : isSelected
                                    ? teamChatEnabled
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                      : 'border-slate-300 bg-slate-100 text-slate-700'
                                    : teamChatEnabled
                                      ? 'border-emerald-300/60 bg-emerald-500/25 text-white'
                                      : 'border-blue-400/50 bg-blue-800/80 text-blue-100'
                              }`}
                            >
                              {item.statusPill}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Settings Content Canvas (Navigated via Blue Three-Dots Menu on Right) */}
      <div className="min-w-0 w-full space-y-5 sm:space-y-6">
          {/* 1. Themes & Identity */}
          {effectiveSection === 'appearance' && (
            <ThemesIdentityPanel
              currentUser={currentUser}
              activeRole={activeRole}
              themePreference={themePreference}
              isDarkMode={isDarkMode}
              preferences={preferences}
              vaultUsedPercent={storageStats.usedPercent}
              activeFontLabel={
                FONT_STYLE_OPTIONS.find((f) => f.id === preferences.fontStyle)?.label.replace(
                  ' (Default)',
                  '',
                ) ?? 'Calibri'
              }
              onSetThemePreference={onSetThemePreference}
              onUpdatePreferences={onUpdatePreferences}
              onNotify={onNotify}
            />
          )}

        {/* 2. Typography & Font Style */}
        {effectiveSection === 'typography' && isAdminOrSuperAdmin && (
          <section
            id="settings-section-typography"
            aria-label="Typography and Font Style"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div
              className={`flex flex-wrap items-center justify-between gap-2 ${
                typographyExpanded ? 'border-b border-slate-100 pb-4 dark:border-slate-800' : ''
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-900/60 dark:bg-sky-950/60 dark:text-sky-400">
                  <Type className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Typography &amp; Font Style
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Calibri is active by default across the entire hub
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {preferences.fontStyle !== 'calibri' && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePreferences(
                        { fontStyle: 'calibri', textScale: '100' },
                        'Restored Calibri (Default) typography',
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore Calibri
                  </button>
                )}
                <button
                  type="button"
                  id="settings-typography-toggle"
                  aria-expanded={typographyExpanded}
                  aria-controls="settings-typography-panel"
                  onClick={() => setTypographyExpanded((prev) => !prev)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
                >
                  <span>{typographyExpanded ? 'Hide Options' : 'Show Options'}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      typographyExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSection('appearance')}
                  aria-label="Close Typography & Font Style"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {typographyExpanded && (
              <div
                id="settings-typography-panel"
                aria-labelledby="settings-typography-toggle"
              >
                {/* Font Style Selector */}
                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Active Font Family
                  </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {FONT_STYLE_OPTIONS.map((font) => {
                  const active = preferences.fontStyle === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() =>
                        onUpdatePreferences(
                          { fontStyle: font.id },
                          `Typography updated to ${font.label}`,
                        )
                      }
                      className={`flex min-w-0 items-start justify-between gap-2 rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-indigo-600 bg-indigo-50/75 ring-1 ring-indigo-600 dark:border-indigo-500 dark:bg-indigo-950/50 dark:ring-indigo-500'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="text-xs font-bold text-slate-900 dark:text-slate-100"
                            style={{ fontFamily: resolveFontFamilyCss(font.id) }}
                          >
                            {font.label}
                          </span>
                          {font.badge && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                              {font.badge}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {font.description}
                        </p>
                      </div>
                      {active && (
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Text Scale Selector */}
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Text Scale
                </p>
                <span className="font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  {preferences.textScale}%
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5 sm:gap-2">
                {TEXT_SCALE_OPTIONS.map((opt) => {
                  const active = preferences.textScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdatePreferences(
                          { textScale: opt.id },
                          `Text scale set to ${opt.label}`,
                        )
                      }
                      className={`rounded-lg border px-1.5 py-2 text-center transition-colors sm:px-2.5 ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-600'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="block text-[11px] font-bold tabular-nums sm:text-xs">{opt.label}</span>
                      <span
                        className={`block text-[10px] leading-tight ${
                          active ? 'text-slate-200 dark:text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {opt.note}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Typography Preview */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                  Live Typography Preview
                </span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  Scale {preferences.textScale}%
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                NexOps Enterprise Hub — Operational Governance &amp; QA Review
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Sample KPI figures: <span className="font-semibold tabular-nums">99.4%</span> SLA
                compliance · <span className="font-semibold tabular-nums">10.0 GB</span> Vault Quota.
              </p>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 3. Cloud Storage & Vault Quota */}
        {effectiveSection === 'storage' && (
          <section
            id="settings-section-storage"
            aria-label="Cloud Storage and Vault Quota"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <Cloud className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Cloud Storage &amp; Vault Quota
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Live enterprise storage utilization across 10.0 GB Document Vault capacity
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenVault}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                >
                  <FolderLock className="h-3.5 w-3.5" />
                  <span>Open Document Vault</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSection('appearance')}
                  aria-label="Close Cloud Storage & Vault Quota"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* 10.0 GB Live Progress Bar */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Total Enterprise Cloud Storage
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatStorageInGb(storageStats.usedBytes)}{' '}
                    <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                      ({formatStorageInMb(storageStats.usedBytes)})
                    </span>{' '}
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      of {formatStorageSize(TEN_GB_BYTES)} stored
                    </span>
                  </p>
                </div>
                <div className="text-right">
                  <span
                    className={`inline-block rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                      storageStats.usedPercent >= 90
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                        : storageStats.usedPercent >= 70
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    }`}
                  >
                    {storageStats.usedPercent.toFixed(2)}% Used
                  </span>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {formatStorageInGb(storageStats.remainingBytes)} ({formatStorageInMb(storageStats.remainingBytes)}) remaining ·{' '}
                    {storageStats.fileCount} files · {storageStats.linkCount} external links
                  </p>
                </div>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${
                    storageStats.usedPercent >= 90
                      ? 'bg-rose-600'
                      : storageStats.usedPercent >= 70
                        ? 'bg-amber-500'
                        : 'bg-[#0F172A] dark:bg-indigo-500'
                  }`}
                  style={{
                    width: `${Math.max(storageStats.usedBytes > 0 ? 1.5 : 0, Math.min(100, storageStats.usedPercent))}%`,
                  }}
                />
              </div>
            </div>

            {/* 4 Vault Category Breakdown Cards */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {categoryBreakdown.map((cat) => {
                const Icon = cat.icon;
                const barWidth =
                  cat.bytes > 0 ? Math.max(2, Math.min(100, cat.quotaSharePercent)) : 0;
                return (
                  <div
                    key={cat.folder}
                    className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${cat.colorClass}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="text-right">
                          <span className="block font-mono text-xs font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                            {cat.gbLabel} stored
                          </span>
                          <span className="block font-mono text-[10px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                            {cat.mbLabel}
                          </span>
                        </div>
                      </div>
                      <p className="mt-2.5 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                        {cat.folder}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {cat.count} {cat.count === 1 ? 'item' : 'items'} · {cat.quotaSharePercent.toFixed(2)}% of 10 GB
                      </p>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-[#0F172A] transition-[width] duration-300 dark:bg-indigo-500"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. Profile & Account Security */}
        {effectiveSection === 'profile' && (
          <section
            id="settings-section-profile"
            aria-label="Profile and Account Security"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Profile &amp; Account Security
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Verified identity, profile photo &amp; digital sign-off credentials
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <RoleBadge role={activeRole} isSuperAdmin={isSuperAdmin} />
                <button
                  type="button"
                  onClick={() => setSelectedSection('appearance')}
                  aria-label="Close Profile & Account Security"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* Profile Photo Upload */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex min-w-0 items-center gap-3.5">
                <UserAvatar
                  name={currentUser.name}
                  avatarUrl={currentUser.avatarUrl}
                  sizeClass="h-14 w-14 shrink-0"
                  textClass="text-base"
                  roundedClass="rounded-xl"
                />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                    <Camera className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Corporate Profile Photo</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    JPG, PNG, WebP or GIF up to 5 MB (auto-optimized)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const rawUrl =
                    typeof currentUser.avatarUrl === 'string' ? currentUser.avatarUrl.trim() : '';
                  const hasCustomAvatar = Boolean(
                    rawUrl &&
                      rawUrl.toLowerCase() !== 'null' &&
                      rawUrl.toLowerCase() !== 'undefined',
                  );
                  return (
                    <>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => void handleAvatarFileChange(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {avatarBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        <span>{hasCustomAvatar ? 'Update Photo' : 'Upload Photo'}</span>
                      </button>
                      {hasCustomAvatar && (
                        <button
                          type="button"
                          disabled={avatarBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRemovePhoto();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
              {avatarError && (
                <p className="w-full rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  {avatarError}
                </p>
              )}
              {avatarSyncError && !avatarError && (
                <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <span>{avatarSyncError}</span>
                  {onRetryAvatarSync && (
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={() => void handleRetrySync()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-60 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-100 dark:hover:bg-amber-900"
                    >
                      <RefreshCw className={`h-3 w-3 ${avatarBusy ? 'animate-spin' : ''}`} />
                      <span>Retry Sync</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Verified User Metadata */}
            <div className="mt-4 grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-700/80 dark:bg-slate-950/75">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Full Name
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <p className="min-w-0 break-words text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {currentUser.name}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyIdentity('name')}
                    title="Copy Name"
                    aria-label="Copy Name"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#0F172A]/40 hover:bg-slate-100 hover:text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white"
                  >
                    {copiedIdentityField === 'name' ? (
                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedIdentityField === 'name' ? 'Copied' : 'Copy Name'}</span>
                  </button>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Corporate Email
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <p className="min-w-0 break-all font-mono text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {currentUser.email}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyIdentity('email')}
                    title="Copy Email"
                    aria-label="Copy Email"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#0F172A]/40 hover:bg-slate-100 hover:text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white"
                  >
                    {copiedIdentityField === 'email' ? (
                      <Check className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-2.5 w-2.5" />
                    )}
                    <span>{copiedIdentityField === 'email' ? 'Copied' : 'Copy Email'}</span>
                  </button>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Employee ID {isSuperAdmin ? '(Exclusive Super Admin Lock)' : '(Read-Only)'}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                  <IdCard className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <span>{currentUser.employeeId}</span>
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Department {isSuperAdmin ? '(Super Admin Control)' : '(Assigned Profile)'}
                </p>
                {isSuperAdmin ? (
                  <div className="relative mt-1">
                    <Building2 className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                    <select
                      aria-label="Department"
                      value={currentUser.department}
                      onChange={(e) =>
                        onUpdateDepartment(currentUser.id, e.target.value as Department)
                      }
                      className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pr-2.5 pl-8 text-xs font-semibold text-[#0F172A] focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-[#F8FAFC] dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                    >
                      {departmentOptions.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                    <span>{currentUser.department}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Digital Signature / Sign-Off Title */}
            <form
              onSubmit={handleSaveSignature}
              className="mt-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/50"
            >
              <label
                htmlFor="settings-signoff-title"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100"
              >
                <PenTool className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Digital Signature / Sign-Off Title</span>
              </label>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Printed on audit sign-offs, official PDF exports &amp; workflow stamps
              </p>
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <input
                  id="settings-signoff-title"
                  type="text"
                  value={signOffTitle}
                  onChange={(e) => setSignOffTitle(e.target.value)}
                  placeholder="e.g., Head of Operations"
                  className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                >
                  {signOffSaved ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <span>Save Sign-Off</span>
                  )}
                </button>
              </div>
              {signOffError && (
                <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {signOffError}
                </p>
              )}
            </form>
          </section>
        )}

        {/* Primary Super Admin Only: Team Chat Workspace On/Off Control */}
        {effectiveSection === 'team_chat' && isSuperAdmin && onToggleTeamChat && (
          <section
            id="settings-section-team-chat"
            aria-label="Team Chat Workspace Control"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Team Chat
                    </h2>
                    <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300">
                      Super Admin Only
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Global availability for Team Chat launcher, top bar, and workspace navigation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSection('appearance')}
                aria-label="Close Team Chat Settings"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Workspace-Wide Team Chat Access
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  When turned off, the floating Team Chat button, chat drawer, and Team Chat controls in navigation and top bar are hidden for all users.
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                    teamChatEnabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {teamChatEnabled ? 'On' : 'Off'}
                </span>
                <button
                  type="button"
                  id="superadmin-team-chat-toggle"
                  role="switch"
                  aria-checked={teamChatEnabled}
                  aria-label="Team Chat"
                  onClick={() => onToggleTeamChat(!teamChatEnabled)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                    teamChatEnabled
                      ? 'border-indigo-600 bg-indigo-600'
                      : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      teamChatEnabled ? 'translate-x-5.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Admin / Super Admin Only: Maintenance Mode Activate / Deactivate Controls */}
        {effectiveSection === 'maintenance' && hasMaintenanceAccess && onToggleMaintenanceMode && (
          <section
            id="settings-section-maintenance"
            aria-label="Maintenance Mode Control"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-400">
                  <Wrench className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Maintenance Mode
                    </h2>
                    <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300">
                      Admin / Super Admin Only
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Temporarily restrict non-administrator sign-ins during scheduled system updates.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSection('appearance')}
                aria-label="Close Maintenance Mode Settings"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Current Status
                  </p>
                  <span
                    id="admin-maintenance-mode-status"
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                      maintenanceUpdating
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : maintenanceModeEnabled
                          ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300'
                    }`}
                  >
                    {maintenanceUpdating
                      ? 'Updating...'
                      : maintenanceModeEnabled
                        ? 'Active'
                        : 'Inactive'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  {maintenanceModeEnabled
                    ? 'Active: Non-administrator sign-in attempts and active sessions are blocked directly on the login screen and display only "Please try again later." Administrator and Super Admin access remains available.'
                    : 'Inactive: Standard and non-administrator users may sign in normally without restriction. Click Activate to lock workspace access to administrators during scheduled updates.'}
                </p>
                {(maintenanceUpdatedAt || maintenanceUpdatedBy) && (
                  <p className="mt-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {maintenanceUpdatedAt && Number.isFinite(Date.parse(maintenanceUpdatedAt))
                      ? `Last updated ${new Date(maintenanceUpdatedAt).toLocaleString()}`
                      : 'Last updated recently'}
                    {maintenanceUpdatedBy ? ` · By ${maintenanceUpdatedBy}` : ''}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  id="admin-maintenance-mode-activate"
                  disabled={maintenanceUpdating || maintenanceModeEnabled}
                  aria-pressed={maintenanceModeEnabled}
                  onClick={() => onToggleMaintenanceMode(true)}
                  className={`inline-flex items-center justify-center rounded-lg border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-not-allowed ${
                    maintenanceModeEnabled
                      ? 'border-amber-300 bg-amber-100 text-amber-900 opacity-75 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'border-[#0F172A] bg-[#0F172A] text-white hover:bg-slate-800 dark:border-amber-500 dark:bg-amber-600 dark:text-white dark:hover:bg-amber-500'
                  }`}
                >
                  {maintenanceUpdating && !maintenanceModeEnabled ? 'Activating...' : 'Activate'}
                </button>
                <button
                  type="button"
                  id="admin-maintenance-mode-deactivate"
                  disabled={maintenanceUpdating || !maintenanceModeEnabled}
                  aria-pressed={!maintenanceModeEnabled}
                  onClick={() => onToggleMaintenanceMode(false)}
                  className={`inline-flex items-center justify-center rounded-lg border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed ${
                    !maintenanceModeEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 opacity-75 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500'
                  }`}
                >
                  {maintenanceUpdating && maintenanceModeEnabled ? 'Deactivating...' : 'Deactivate'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Out-of-Office Coverage Mode */}
        {effectiveSection === 'ooo' && isAdminOrSuperAdmin && onSaveDelegation && (
          <section
            id="settings-section-ooo"
            aria-label="Out-of-Office Coverage"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <SettingsOooCoverageCard
              currentUser={currentUser}
              teamMembers={teamMembers}
              onSaveDelegation={onSaveDelegation}
              onClose={() => setSelectedSection('appearance')}
            />
          </section>
        )}

        {/* Change Password */}
        {effectiveSection === 'password' && isAdminOrSuperAdmin && (
          <section
            id="settings-section-password"
            aria-label="Change Password"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <form onSubmit={(e) => void handlePasswordSubmit(e)}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-400">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Change Password
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Requires at least 8 characters including 1 letter and 1 number
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSection('appearance')}
                  aria-label="Close Change Password"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="settings-current-pw"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                  >
                    Current Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="settings-current-pw"
                      type={showCurrentPassword ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Current password"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword((v) => !v)}
                      aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-new-pw"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                  >
                    New Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="settings-new-pw"
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Min 8 chars, letter & number"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-confirm-pw"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                  >
                    Confirm Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="settings-confirm-pw"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {(newPassword.length > 0 || confirmPassword.length > 0) && (
                <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Password Strength</span>
                    <span className={`font-bold ${pwStrength.textClass}`}>{pwStrength.label}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className={`h-full rounded-full transition-all duration-200 ${pwStrength.barClass}`} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                    <span className={`inline-flex items-center gap-1 font-medium ${pwCheck.hasMinLength ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                      <CheckCircle2 className="h-3 w-3" />
                      <span>8+ chars</span>
                    </span>
                    <span className={`inline-flex items-center gap-1 font-medium ${pwCheck.hasLetter ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                      <CheckCircle2 className="h-3 w-3" />
                      <span>1+ letter</span>
                    </span>
                    <span className={`inline-flex items-center gap-1 font-medium ${pwCheck.hasNumber ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                      <CheckCircle2 className="h-3 w-3" />
                      <span>1+ number</span>
                    </span>
                    <span className={`inline-flex items-center gap-1 font-medium ${pwMatches ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Passwords match</span>
                    </span>
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {passwordStatus && (
                    <p
                      className={`text-xs font-medium ${
                        passwordStatus.type === 'success'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {passwordStatus.message}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={updatingPassword || !pwCheck.valid || !pwMatches}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
                >
                  {updatingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{updatingPassword ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Security & Session Status + Sign Out All Devices */}
        {effectiveSection === 'security' && isAdminOrSuperAdmin && (
          <section
            id="settings-section-security"
            aria-label="Security and Session Status"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Security &amp; Session Status
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Active session details, idle lock policy &amp; device sign-out
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                  30m Idle Lock Active
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSection('appearance')}
                  aria-label="Close Security & Session Status"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>
            </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Verified Account
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                    {currentUser.email}
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Active Role Tier
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                    {isSuperAdmin ? 'Super Admin (Employee 1)' : activeRole}
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Last Sign-In
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                    {formatDateTime(
                      authSession?.lastLoginAt ||
                        authSession?.signedInAt ||
                        currentUser.lastActiveAt ||
                        new Date().toISOString(),
                    )}
                  </p>
                </div>
              </div>

              {onSignOutAllDevices && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Immediately revoke all active browser and device sessions for your account.
                  </p>
                  {confirmRevokeOpen ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={revokingSessions}
                        onClick={() => void handleRevokeAllSessions()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                      >
                        {revokingSessions && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>Confirm Sign Out All</span>
                      </button>
                      <button
                        type="button"
                        disabled={revokingSessions}
                        onClick={() => setConfirmRevokeOpen(false)}
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRevokeOpen(true)}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out All Devices</span>
                    </button>
                  )}
                </div>
              )}
          </section>
        )}

        {/* Notifications & Workspace Alerts */}
        {effectiveSection === 'notifications' && isAdminOrSuperAdmin && (
          <section
            id="settings-section-notifications"
            aria-label="Notifications and Workspace Alerts"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-400">
                  <Bell className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Notifications &amp; Workspace Alerts
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose which real-time alerts surface in your workspace
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSection('appearance')}
                aria-label="Close Notifications & Workspace Alerts"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

              {/* Focus / Do-Not-Disturb Mode & Smart Snooze */}
              {onToggleFocusMode && (
                <SettingsFocusDndCard
                  currentUser={currentUser}
                  preferences={preferences}
                  notifications={notifications}
                  onToggleFocusMode={onToggleFocusMode}
                  onClearFocusCatchUp={onClearFocusCatchUp}
                />
              )}

              <div className="mt-4 space-y-3">
                {(
                  [
                    {
                      key: 'teamChatAlerts',
                      label: 'Team Chat Alerts',
                      desc: 'Pop-up & live alerts for incoming DM or channel messages',
                      icon: MessageSquare,
                    },
                    {
                      key: 'mailNotifications',
                      label: 'Mail Notifications',
                      desc: 'Incoming corporate mail & thread reply notifications',
                      icon: Mail,
                    },
                    {
                      key: 'approvalLeaveAlerts',
                      label: 'Approval & Leave Status Updates',
                      desc: 'Workflow stage approvals, QA reviews & leave decisions',
                      icon: CheckCircle2,
                    },
                    {
                      key: 'calendarReminders',
                      label: 'Calendar Event Reminders',
                      desc: 'New meetings, milestones & scheduled Google Meet invites',
                      icon: CalendarClock,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const enabled = preferences[item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {item.label}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {item.desc}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={item.label}
                        onClick={() =>
                          onUpdatePreferences(
                            { [item.key]: !enabled },
                            `${item.label} ${!enabled ? 'enabled' : 'muted'}`,
                          )
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                          enabled
                            ? 'border-indigo-600 bg-indigo-600'
                            : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            enabled ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

        {/* Regional, Weather & Device Info */}
        {effectiveSection === 'regional' && isAdminOrSuperAdmin && (
          <section
            id="settings-section-regional"
            aria-label="Regional, Weather and Device Info"
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-900/60 dark:bg-sky-950/60 dark:text-sky-400">
                  <Globe className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    Regional, Weather &amp; Device Info
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Dashboard weather location, units, time formatting &amp; live viewport status
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSection('appearance')}
                aria-label="Close Regional & Device"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

              {/* Default Weather City */}
              <form onSubmit={handleApplyWeatherCity} className="mt-4">
                <label
                  htmlFor="settings-weather-city"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  <MapPin className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Default Weather City</span>
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="settings-weather-city"
                    type="text"
                    value={weatherCityInput}
                    onChange={(e) => setWeatherCityInput(e.target.value)}
                    placeholder="e.g., Lahore, Pakistan"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
                  />
                  <button
                    type="submit"
                    className="h-9 shrink-0 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                  >
                    Apply City
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {WEATHER_CITY_PRESETS.map((city) => {
                    const active =
                      preferences.weatherCity.toLowerCase() === city.toLowerCase();
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => {
                          setWeatherCityInput(city);
                          onUpdatePreferences(
                            { weatherCity: city },
                            `Default Weather City set to ${city}`,
                          );
                        }}
                        className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {city}
                      </button>
                    );
                  })}
                </div>
              </form>

              {/* Weather Unit & Time Format */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Thermometer className="h-3.5 w-3.5 text-amber-500" />
                    <span>Weather Unit</span>
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950">
                    {(
                      [
                        { id: 'C', label: '°C (Celsius)' },
                        { id: 'F', label: '°F (Fahrenheit)' },
                      ] as { id: TemperatureUnit; label: string }[]
                    ).map((unit) => {
                      const active = preferences.weatherUnit === unit.id;
                      return (
                        <button
                          key={unit.id}
                          type="button"
                          onClick={() =>
                            onUpdatePreferences(
                              { weatherUnit: unit.id },
                              `Temperature unit set to °${unit.id}`,
                            )
                          }
                          className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-slate-900 text-white dark:bg-indigo-600'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {unit.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-indigo-500" />
                    <span>Time Format</span>
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950">
                    {(
                      [
                        { id: '12h', label: '12-Hour' },
                        { id: '24h', label: '24-Hour' },
                      ] as { id: TimeFormatOption; label: string }[]
                    ).map((fmt) => {
                      const active = preferences.timeFormat === fmt.id;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() =>
                            onUpdatePreferences(
                              { timeFormat: fmt.id },
                              `Time format set to ${fmt.label}`,
                            )
                          }
                          className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-slate-900 text-white dark:bg-indigo-600'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {fmt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Timezone Selector */}
              <div className="mt-4">
                <label
                  htmlFor="settings-timezone"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Regional Timezone
                </label>
                <select
                  id="settings-timezone"
                  value={preferences.timezone}
                  onChange={(e) =>
                    onUpdatePreferences(
                      { timezone: e.target.value },
                      `Timezone updated to ${e.target.value}`,
                    )
                  }
                  className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Read-Only Active Viewport / Device Mode Card */}
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                    <DeviceIcon className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <span>Active Viewport / Auto-Layout</span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {viewport.breakpoint}
                    </span>
                    <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold capitalize text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                      {viewport.deviceType}
                    </span>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 text-[11px] text-slate-600 sm:grid-cols-3 dark:text-slate-400">
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                    <span className="block text-[10px] text-slate-400">Resolution</span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums dark:text-slate-200">
                      {viewport.width} × {viewport.height}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                    <span className="block text-[10px] text-slate-400">Orientation</span>
                    <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                      {viewport.orientation}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                    <span className="block text-[10px] text-slate-400">Input Mode</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {viewport.isTouchDevice ? 'Touchscreen' : 'Pointer'}
                    </span>
                  </div>
                </div>
              </div>
            </section>
        )}

        <SettingsBuildVersionBar />
      </div>
    </div>
  );
}

function SettingsBuildVersionBar() {
  const buildInfo = typeof __NEXOPS_BUILD_INFO__ !== 'undefined'
    ? __NEXOPS_BUILD_INFO__
    : { commit: 'local', branch: 'main', builtAt: '', env: 'production' };

  const [checkState, setCheckState] = useState<'idle' | 'checking' | 'current' | 'update' | 'unavailable'>('idle');
  const [liveCommit, setLiveCommit] = useState<string | null>(null);

  const formattedBuildDate = useMemo(() => {
    if (!buildInfo.builtAt) return 'Local session';
    const d = new Date(buildInfo.builtAt);
    if (Number.isNaN(d.getTime())) return buildInfo.builtAt;
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [buildInfo.builtAt]);

  const handleCheckUpdate = async () => {
    setCheckState('checking');
    try {
      const response = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        setCheckState('unavailable');
        return;
      }
      const remote = (await response.json()) as Partial<NexOpsBuildInfo>;
      const remoteCommit = typeof remote.commit === 'string' ? remote.commit.trim() : '';
      const remoteBuiltAt = typeof remote.builtAt === 'string' ? remote.builtAt.trim() : '';
      setLiveCommit(remoteCommit || null);

      const hasNewerCommit =
        Boolean(remoteCommit && buildInfo.commit && remoteCommit !== buildInfo.commit);
      const hasNewerTimestamp =
        Boolean(
          remoteBuiltAt &&
            buildInfo.builtAt &&
            remoteCommit === buildInfo.commit &&
            remoteBuiltAt !== buildInfo.builtAt,
        );

      if (hasNewerCommit || hasNewerTimestamp) {
        setCheckState('update');
      } else {
        setCheckState('current');
      }
    } catch {
      setCheckState('unavailable');
    }
  };

  return (
    <footer
      aria-label="Application Build Information"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-[#0F172A] dark:text-slate-200">
          Deployment Version
        </span>
        <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums dark:text-slate-300">
          Build {buildInfo.commit}
        </span>
        {buildInfo.branch && (
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            ({buildInfo.branch})
          </span>
        )}
        <span className="text-slate-500 dark:text-slate-400">
          Updated {formattedBuildDate}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {checkState === 'current' && (
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            Latest version active
          </span>
        )}
        {checkState === 'unavailable' && (
          <span className="text-slate-500 dark:text-slate-400">
            Version check available on deployed host
          </span>
        )}
        {checkState === 'update' ? (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>
              Update Ready{liveCommit ? ` (${liveCommit})` : ''} · Reload
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleCheckUpdate()}
            disabled={checkState === 'checking'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#0F172A] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <RefreshCw
              className={`h-3 w-3 ${checkState === 'checking' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{checkState === 'checking' ? 'Checking...' : 'Check for Updates'}</span>
          </button>
        )}
      </div>
    </footer>
  );
}

function SettingsOooCoverageCard({
  currentUser,
  teamMembers,
  onSaveDelegation,
  onClose,
}: {
  currentUser: TeamMember;
  teamMembers: TeamMember[];
  onSaveDelegation: NonNullable<UserSettingsViewProps['onSaveDelegation']>;
  onClose?: () => void;
}) {
  const [outOfOffice, setOutOfOffice] = useState(Boolean(currentUser.outOfOffice));
  const [delegateId, setDelegateId] = useState(currentUser.delegateApproverId || '');
  const [oooStartDate, setOooStartDate] = useState(currentUser.oooStartDate || '');
  const [oooEndDate, setOooEndDate] = useState(currentUser.oooEndDate || '');
  const [oooNote, setOooNote] = useState(currentUser.oooNote || '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setOutOfOffice(Boolean(currentUser.outOfOffice));
    setDelegateId(currentUser.delegateApproverId || '');
    setOooStartDate(currentUser.oooStartDate || '');
    setOooEndDate(currentUser.oooEndDate || '');
    setOooNote(currentUser.oooNote || '');
  }, [
    currentUser.outOfOffice,
    currentUser.delegateApproverId,
    currentUser.oooStartDate,
    currentUser.oooEndDate,
    currentUser.oooNote,
  ]);

  const eligibleColleagues = useMemo(
    () =>
      teamMembers.filter(
        (m) =>
          m.active &&
          ((m.approvalStatus ?? 'approved') === 'approved' || isSuperAdminEmail(m.email)) &&
          m.id !== currentUser.id,
      ),
    [teamMembers, currentUser.id],
  );

  const activeOoo = isMemberOutOfOfficeActive(currentUser);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (oooStartDate && oooEndDate && oooEndDate < oooStartDate) {
      setError('Return / End date cannot precede Start date.');
      return;
    }
    setError(null);
    onSaveDelegation(
      currentUser.id,
      outOfOffice,
      outOfOffice && delegateId ? delegateId : undefined,
      outOfOffice
        ? {
            oooStartDate: oooStartDate.trim() || undefined,
            oooEndDate: oooEndDate.trim() || undefined,
            oooNote: oooNote.trim() || undefined,
          }
        : undefined,
    );
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-400">
            <CalendarOff className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Out-of-Office (OOO) Coverage Mode
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Display your away window, handoff note, and optional backup colleague across the workspace.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {activeOoo && (
            <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
              Active · {formatOooWindow(currentUser)}
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Out-of-Office Coverage"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Close</span>
            </button>
          )}
        </div>
      </div>

      <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/70">
        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Enable Out-of-Office Coverage
        </span>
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

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="settings-ooo-start"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
          >
            Start Date (Optional)
          </label>
          <input
            id="settings-ooo-start"
            type="date"
            value={oooStartDate}
            onChange={(e) => {
              setOooStartDate(e.target.value);
              setError(null);
            }}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
          />
        </div>
        <div>
          <label
            htmlFor="settings-ooo-end"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
          >
            Return Date (Optional)
          </label>
          <input
            id="settings-ooo-end"
            type="date"
            value={oooEndDate}
            onChange={(e) => {
              setOooEndDate(e.target.value);
              setError(null);
            }}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
          />
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="settings-ooo-cover"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
          >
            Backup / Cover Colleague (Optional)
          </label>
          <select
            id="settings-ooo-cover"
            value={delegateId}
            onChange={(e) => setDelegateId(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
          >
            <option value="">No specific cover colleague</option>
            {eligibleColleagues.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.department})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="settings-ooo-note"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
          >
            Handoff Note (Optional)
          </label>
          <input
            id="settings-ooo-note"
            type="text"
            maxLength={180}
            value={oooNote}
            onChange={(e) => setOooNote(e.target.value)}
            placeholder="Coverage instructions..."
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
          />
        </div>
      </div>

      {error && <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
        >
          {saved ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Saved</span>
            </>
          ) : (
            <span>Save OOO Coverage</span>
          )}
        </button>
      </div>
    </form>
  );
}

function SettingsFocusDndCard({
  currentUser,
  preferences,
  notifications,
  onToggleFocusMode,
  onClearFocusCatchUp,
}: {
  currentUser: TeamMember;
  preferences: UserPreferences;
  notifications: AppNotification[];
  onToggleFocusMode: (duration: FocusSnoozeDuration | 'off') => void;
  onClearFocusCatchUp?: () => void;
}) {
  const focus = preferences.focusMode ?? DEFAULT_FOCUS_MODE;
  const active = isFocusModeCurrentlyActive(focus);
  const remainingLabel = getFocusRemainingLabel(focus);
  const snoozedIds = focus.snoozedNotificationIds ?? [];

  const visibleSnoozed = useMemo(() => {
    if (snoozedIds.length === 0) return [];
    const email = currentUser.email.trim().toLowerCase();
    return notifications.filter((n) => {
      if (!snoozedIds.includes(n.id)) return false;
      if (n.recipientEmail && n.recipientEmail.trim().toLowerCase() !== email) return false;
      if (n.recipientRole && n.recipientRole !== 'all' && n.recipientRole !== currentUser.role) {
        return false;
      }
      return true;
    });
  }, [notifications, snoozedIds, currentUser.email, currentUser.role]);

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BellOff
            className={`h-4 w-4 ${
              active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          />
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Focus / Do-Not-Disturb Mode
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {active
                ? `Active (${remainingLabel}) · Non-urgent alerts snoozed for catch-up`
                : 'Pause non-urgent toast alerts and review a clean catch-up summary afterward'}
            </p>
          </div>
        </div>
        {active && (
          <button
            type="button"
            onClick={() => onToggleFocusMode('off')}
            className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
          >
            End Focus Now
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
        {(
          [
            { id: '30m', label: '30 min' },
            { id: '1h', label: '1 hour' },
            { id: 'until_off', label: 'Until Off' },
          ] as { id: FocusSnoozeDuration; label: string }[]
        ).map((opt) => {
          const isSelected = active && focus.duration === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onToggleFocusMode(opt.id)}
              className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition-colors sm:px-2.5 sm:text-xs ${
                isSelected
                  ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-indigo-500 dark:bg-indigo-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {!active && visibleSnoozed.length > 0 && (
        <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
              Snoozed Catch-Up Summary ({visibleSnoozed.length})
            </span>
            {onClearFocusCatchUp && (
              <button
                type="button"
                onClick={onClearFocusCatchUp}
                className="text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
              >
                Dismiss
              </button>
            )}
          </div>
          <ul className="mt-1.5 space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
            {visibleSnoozed.slice(0, 4).map((item) => (
              <li key={item.id} className="truncate">
                • <strong>{item.title}</strong> — {item.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
