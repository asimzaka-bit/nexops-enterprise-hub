import {
  BadgeCheck,
  Building2,
  CalendarOff,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  IdCard,
  KeyRound,
  Loader2,
  PenTool,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Department, TeamMember } from '../types/nexops';
import {
  copyTextToClipboard,
  evaluatePasswordStrength,
  isSuperAdminEmail,
  resolveLivePresenceOverride,
  validateStrongPassword,
} from '../utils/storage';
import { PresenceBadge, RoleBadge } from './StatusIndicator';
import { UserAvatar } from './UserAvatar';

interface UserProfileModalProps {
  user: TeamMember;
  teamMembers: TeamMember[];
  departments?: Department[];
  pendingAssignedCount: number;
  onlinePresenceKeys?: Set<string>;
  recentlyOfflineKeys?: Set<string>;
  onClose: () => void;
  onUploadAvatar: (file: File) => Promise<void>;
  onRemoveAvatar: () => Promise<void>;
  avatarSyncError?: string | null;
  onRetryAvatarSync?: () => Promise<void>;
  onSaveSignOffTitle: (userId: string, signOffTitle: string) => void;
  onUpdateDepartment?: (userId: string, department: Department) => void;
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
  onUpdatePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  onNotify?: (
    title: string,
    description?: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
    bypassFocusSuppression?: boolean,
  ) => void;
}

export function UserProfileModal({
  user,
  teamMembers,
  departments = [],
  pendingAssignedCount,
  onlinePresenceKeys,
  recentlyOfflineKeys,
  onClose,
  onUploadAvatar,
  onRemoveAvatar,
  avatarSyncError,
  onRetryAvatarSync,
  onSaveSignOffTitle,
  onUpdateDepartment,
  onSaveDelegation,
  onUpdatePassword,
  onNotify,
}: UserProfileModalProps) {
  const isSuperAdmin = isSuperAdminEmail(user.email);
  const departmentOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...(departments.length > 0
              ? departments
              : ['Engineering', 'Operations', 'QA', 'Admin', 'Finance']),
            user.department,
          ].filter(Boolean),
        ),
      ),
    [departments, user.department],
  );
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const [signOffTitle, setSignOffTitle] = useState(user.signOffTitle || user.title);
  const [signOffError, setSignOffError] = useState<string | null>(null);
  const [signOffExpanded, setSignOffExpanded] = useState(false);
  const [oooExpanded, setOooExpanded] = useState(false);
  const [passwordExpanded, setPasswordExpanded] = useState(false);
  const [copiedField, setCopiedField] = useState<'name' | 'email' | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyField = async (field: 'name' | 'email') => {
    const text = field === 'name' ? user.name : user.email;
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopiedField(field);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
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

  const canDelegateApprovals = true;
  const eligibleDelegates = useMemo(
    () =>
      teamMembers.filter(
        (m) =>
          m.active &&
          ((m.approvalStatus ?? 'approved') === 'approved' || isSuperAdminEmail(m.email)) &&
          m.id !== user.id,
      ),
    [teamMembers, user.id],
  );
  const [outOfOffice, setOutOfOffice] = useState(Boolean(user.outOfOffice));
  const [delegateId, setDelegateId] = useState(user.delegateApproverId || '');
  const [oooStartDate, setOooStartDate] = useState(user.oooStartDate || '');
  const [oooEndDate, setOooEndDate] = useState(user.oooEndDate || '');
  const [oooNote, setOooNote] = useState(user.oooNote || '');
  const [delegationError, setDelegationError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const pwStrength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const pwCheck = useMemo(() => validateStrongPassword(newPassword), [newPassword]);
  const pwMatches = confirmPassword.length > 0 && newPassword === confirmPassword;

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
    onSaveSignOffTitle(user.id, trimmed);
  };

  const handleSaveDelegation = (e: FormEvent) => {
    e.preventDefault();
    if (oooStartDate && oooEndDate && oooEndDate < oooStartDate) {
      setDelegationError('Return / End date cannot be earlier than the Out-of-Office start date.');
      return;
    }
    setDelegationError(null);
    onSaveDelegation(
      user.id,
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
        message: 'Corporate password updated and recorded in security audit log.',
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar
              name={user.name}
              avatarUrl={user.avatarUrl}
              sizeClass="h-10 w-10"
              textClass="text-sm"
              roundedClass="rounded-xl"
            />
            <div className="min-w-0">
              <h2
                id="profile-modal-title"
                className="truncate font-display text-base font-bold text-slate-900 dark:text-slate-100"
              >
                Corporate Profile &amp; Digital Sign-Off
              </h2>
              <div className="mt-0.5 flex items-center gap-1.5">
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                <button
                  type="button"
                  onClick={() => void handleCopyField('email')}
                  title="Copy Email"
                  aria-label="Copy Email"
                  className="inline-flex shrink-0 items-center justify-center rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-[#0F172A] dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  {copiedField === 'email' ? (
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
          {/* Profile Picture Upload & Management */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  name={user.name}
                  avatarUrl={user.avatarUrl}
                  sizeClass="h-16 w-16"
                  textClass="text-lg"
                  roundedClass="rounded-2xl"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      Profile Picture
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Automatically optimized &amp; synced across the hub. Max 5 MB (JPG, PNG, WebP, GIF).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const rawUrl = typeof user.avatarUrl === 'string' ? user.avatarUrl.trim() : '';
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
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
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
            {avatarError && (
              <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                {avatarError}
              </p>
            )}
            {avatarSyncError && !avatarError && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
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
          </section>

          {/* Identity Summary Grid */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Full Name</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{user.name}</p>
                  <button
                    type="button"
                    onClick={() => void handleCopyField('name')}
                    title="Copy Name"
                    aria-label="Copy Name"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-[#0F172A]/40 hover:bg-slate-100 hover:text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white"
                  >
                    {copiedField === 'name' ? (
                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedField === 'name' ? 'Copied' : 'Copy Name'}</span>
                  </button>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Employee ID</p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  <IdCard className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>{user.employeeId}</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Department</p>
                {isSuperAdmin && onUpdateDepartment ? (
                  <div className="relative mt-1">
                    <Building2 className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
                    <select
                      aria-label="Update Department"
                      value={user.department}
                      onChange={(e) => onUpdateDepartment(user.id, e.target.value as Department)}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white pr-2.5 pl-8 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {departmentOptions.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Building2 className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                    <span>{user.department}</span>
                  </p>
                )}
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Assigned RBAC Role</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <RoleBadge role={user.role} />
                  <PresenceBadge
                    lastActiveAt={user.lastActiveAt || user.lastActive}
                    nowMs={nowMs}
                    isOnlineOverride={resolveLivePresenceOverride(
                      user,
                      onlinePresenceKeys,
                      recentlyOfflineKeys,
                    )}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Digital Approval Sign-Off Title Editor (Collapsible, hidden by default) */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
            <button
              type="button"
              id="profile-signoff-toggle"
              aria-expanded={signOffExpanded}
              aria-controls="profile-signoff-panel"
              onClick={() => setSignOffExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50/80 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-slate-800/40"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <PenTool className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Digital Approval Sign-Off Title
                  </h3>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {signOffTitle.trim() || user.role}
                  </p>
                </div>
              </div>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                  signOffExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {signOffExpanded && (
              <form
                id="profile-signoff-panel"
                aria-labelledby="profile-signoff-toggle"
                onSubmit={handleSaveSignature}
                className="border-t border-slate-200 px-5 pt-4 pb-5 dark:border-slate-800"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Automatically stamped on exported Official PDF Reports and newly recorded audit
                  trail entries.
                </p>

                <div className="mt-3">
                  <label
                    htmlFor="signoff-title-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Authorized Signatory Title
                  </label>
                  <input
                    id="signoff-title-input"
                    type="text"
                    value={signOffTitle}
                    onChange={(e) => {
                      setSignOffTitle(e.target.value);
                      setSignOffError(null);
                    }}
                    placeholder="e.g., Senior QA Lead"
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  {signOffError && (
                    <p className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                      {signOffError}
                    </p>
                  )}
                </div>

                {/* Live Signature Preview */}
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Report &amp; Audit Stamp Preview
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {user.name} · {signOffTitle.trim() || user.role} ({user.employeeId})
                    </span>
                  </p>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
                  >
                    Save Sign-Off Title
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Out-of-Office Coverage Mode (Collapsible, hidden by default) */}
          {canDelegateApprovals && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
              <button
                type="button"
                id="profile-ooo-toggle"
                aria-expanded={oooExpanded}
                aria-controls="profile-ooo-panel"
                onClick={() => setOooExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50/80 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-slate-800/40"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <CalendarOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Out-of-Office (OOO) Coverage Mode
                  </h3>
                  {outOfOffice && (
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
                      OOO Coverage Active
                    </span>
                  )}
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                    oooExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {oooExpanded && (
                <form
                  id="profile-ooo-panel"
                  aria-labelledby="profile-ooo-toggle"
                  onSubmit={handleSaveDelegation}
                  className="border-t border-slate-200 px-5 pt-4 pb-5 dark:border-slate-800"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Publish your away schedule and optional backup colleague across Org Chart, Mail, and
                    Team Chat{user.role === 'Admin' && pendingAssignedCount > 0 ? ` (${pendingAssignedCount} pending approvals can auto-route)` : ''}.
                  </p>

                  <label className="mt-3.5 flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div>
                      <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Enable Out-of-Office Mode
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Show OOO badge, dates, and coverage handoff note to teammates
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={outOfOffice}
                      onChange={(e) => {
                        setOutOfOffice(e.target.checked);
                        setDelegationError(null);
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="ooo-start-date"
                        className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Start Date (Optional)
                      </label>
                      <input
                        id="ooo-start-date"
                        type="date"
                        value={oooStartDate}
                        onChange={(e) => {
                          setOooStartDate(e.target.value);
                          setDelegationError(null);
                        }}
                        className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="ooo-end-date"
                        className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Return / End Date (Optional)
                      </label>
                      <input
                        id="ooo-end-date"
                        type="date"
                        value={oooEndDate}
                        onChange={(e) => {
                          setOooEndDate(e.target.value);
                          setDelegationError(null);
                        }}
                        className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="mt-3">
                    <label
                      htmlFor="delegate-approver-select"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Backup / Cover Colleague (Optional)
                    </label>
                    <select
                      id="delegate-approver-select"
                      value={delegateId}
                      onChange={(e) => {
                        setDelegateId(e.target.value);
                        setDelegationError(null);
                      }}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="">No specific cover colleague (status notice only)</option>
                      {eligibleDelegates.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.role} · {m.department})
                          {m.outOfOffice ? ' [Currently OOO]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mt-3">
                    <label
                      htmlFor="ooo-handoff-note"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Coverage / Handoff Note (Optional)
                    </label>
                    <input
                      id="ooo-handoff-note"
                      type="text"
                      maxLength={180}
                      value={oooNote}
                      onChange={(e) => setOooNote(e.target.value)}
                      placeholder="e.g., On annual leave; urgent client escalations covered by Operations."
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                    {delegationError && (
                      <p className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                        {delegationError}
                      </p>
                    )}
                  </div>

                  {outOfOffice && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <UserCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {delegateId ? (
                          <>
                            Coverage routed to{' '}
                            <strong>
                              {eligibleDelegates.find((d) => d.id === delegateId)?.name || 'Backup Colleague'}
                            </strong>
                            .
                          </>
                        ) : (
                          'Your OOO availability notice will display across Mail, Team Chat, and Org Chart.'
                        )}
                      </span>
                    </div>
                  )}

                  <div className="mt-4 flex justify-end">
                    <button
                      type="submit"
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      Save OOO Coverage
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Security / Password Update Section (Collapsible, hidden by default) */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
            <button
              type="button"
              id="profile-password-toggle"
              aria-expanded={passwordExpanded}
              aria-controls="profile-password-panel"
              onClick={() => setPasswordExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50/80 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-slate-800/40"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <KeyRound className="h-4 w-4 shrink-0 text-slate-700 dark:text-slate-300" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Update Account Password
                </h3>
              </div>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                  passwordExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {passwordExpanded && (
              <form
                id="profile-password-panel"
                aria-labelledby="profile-password-toggle"
                onSubmit={handlePasswordSubmit}
                className="border-t border-slate-200 px-5 pt-4 pb-5 dark:border-slate-800"
              >
                {passwordStatus && (
                  <div
                    role="status"
                    className={`mb-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                      passwordStatus.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
                    }`}
                  >
                    {passwordStatus.type === 'success' && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span>{passwordStatus.message}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="curr-pw"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Current Password
                    </label>
                    <input
                      id="curr-pw"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-pw"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      New Password
                    </label>
                    <input
                      id="new-pw"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="8+ chars, letter & number"
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="conf-pw"
                      className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="conf-pw"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                {(newPassword.length > 0 || confirmPassword.length > 0) && (
                  <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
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

                <div className="mt-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={updatingPassword || !pwCheck.valid || !pwMatches}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {updatingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
