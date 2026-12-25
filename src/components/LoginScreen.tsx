import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CompanyBrandingConfig,
  Department,
  MAINTENANCE_MODE_ERROR_MESSAGE,
} from '../types/nexops';
import { evaluatePasswordStrength, validateStrongPassword } from '../utils/storage';
import { GoogleGColorIcon } from './GoogleWorkspaceIcons';
import { NexOpsLogo } from './NexOpsLogo';

export interface InitialAdminPayload {
  fullName: string;
  email: string;
  employeeId: string;
  password: string;
  department: Department;
}

export interface RegisterUserPayload {
  fullName: string;
  email: string;
  employeeId?: string;
  password: string;
  department: Department;
}

export type SignUpOutcome =
  | { status: 'signed_in' }
  | { status: 'confirmation_required'; email: string };

interface LoginScreenProps {
  branding: CompanyBrandingConfig;
  allowInitialAdminSetup?: boolean;
  initialRecoveryMode?: boolean;
  initialRecoveryEmail?: string;
  maintenanceBlockedMessage?: string | null;
  onClearRecoveryMode?: () => void;
  onEmailSignIn: (
    email: string,
    password: string,
    rememberSession: boolean,
  ) => Promise<void>;
  onGoogleSignIn?: () => Promise<void>;
  onRegisterUser?: (
    payload: RegisterUserPayload,
    rememberSession: boolean,
  ) => Promise<SignUpOutcome>;
  onResetPassword?: (email: string) => Promise<{ emailSent: boolean; message: string } | void>;
  onCompletePasswordReset?: (
    email: string,
    newPassword: string,
  ) => Promise<{ cloudUpdated: boolean } | void>;
  onRegisterInitialAdmin?: (
    payload: InitialAdminPayload,
    rememberSession: boolean,
  ) => Promise<SignUpOutcome>;
  onBruteForceLockout?: (email: string, attempts: number) => void;
}

type AuthScreenMode = 'login' | 'forgot_email' | 'forgot_new_password' | 'forgot_done';

const LOGIN_GUARD_STORAGE_KEY = 'nexops_login_guard_v1';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60_000;

interface LoginGuardState {
  attempts: number;
  lockedUntil: number;
}

function readLoginGuard(): LoginGuardState {
  if (typeof window === 'undefined') return { attempts: 0, lockedUntil: 0 };
  try {
    const raw = localStorage.getItem(LOGIN_GUARD_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LoginGuardState>;
    const attempts = typeof parsed.attempts === 'number' ? parsed.attempts : 0;
    const lockedUntil = typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : 0;
    if (lockedUntil > 0 && lockedUntil <= Date.now()) {
      localStorage.removeItem(LOGIN_GUARD_STORAGE_KEY);
      return { attempts: 0, lockedUntil: 0 };
    }
    return { attempts, lockedUntil };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function writeLoginGuard(state: LoginGuardState): void {
  if (typeof window === 'undefined') return;
  try {
    if (state.attempts === 0 && state.lockedUntil === 0) {
      localStorage.removeItem(LOGIN_GUARD_STORAGE_KEY);
    } else {
      localStorage.setItem(LOGIN_GUARD_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage restriction
  }
}

export function LoginScreen({
  branding,
  initialRecoveryMode = false,
  initialRecoveryEmail = '',
  maintenanceBlockedMessage = null,
  onClearRecoveryMode,
  onEmailSignIn,
  onGoogleSignIn,
  onResetPassword,
  onCompletePasswordReset,
  onBruteForceLockout,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthScreenMode>(
    initialRecoveryMode ? 'forgot_new_password' : 'login',
  );
  const [email, setEmail] = useState(initialRecoveryEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [guard, setGuard] = useState<LoginGuardState>(() => readLoginGuard());
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Forgot Password / Create New Password state
  const [resetEmail, setResetEmail] = useState(initialRecoveryEmail);
  const [resetStepNote, setResetStepNote] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [completionMessage, setCompletionMessage] = useState<string>('');

  const remainingLockSeconds = Math.max(0, Math.ceil((guard.lockedUntil - nowMs) / 1000));
  const isLockedOut = remainingLockSeconds > 0;

  useEffect(() => {
    if (guard.lockedUntil <= Date.now()) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (guard.lockedUntil <= current) {
        const cleared = { attempts: 0, lockedUntil: 0 };
        writeLoginGuard(cleared);
        setGuard(cleared);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [guard.lockedUntil]);

  useEffect(() => {
    if (initialRecoveryMode) {
      if (initialRecoveryEmail) {
        setResetEmail(initialRecoveryEmail);
        setEmail(initialRecoveryEmail);
      }
      setMode('forgot_new_password');
      setResetStepNote(
        'Recovery session verified. Create your new corporate password below.',
      );
    }
  }, [initialRecoveryMode, initialRecoveryEmail]);

  useEffect(() => {
    if (!maintenanceBlockedMessage) {
      setError((prev) => (prev === MAINTENANCE_MODE_ERROR_MESSAGE ? null : prev));
    }
  }, [maintenanceBlockedMessage]);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const pwCheck = useMemo(() => validateStrongPassword(newPassword), [newPassword]);
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const currentGuard = readLoginGuard();
    if (currentGuard.lockedUntil > Date.now()) {
      const secs = Math.max(1, Math.ceil((currentGuard.lockedUntil - Date.now()) / 1000));
      setGuard(currentGuard);
      setNowMs(Date.now());
      setError(`Too many failed login attempts. Try again in ${secs}s.`);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onEmailSignIn(email, password, true);
      const resetGuard = { attempts: 0, lockedUntil: 0 };
      writeLoginGuard(resetGuard);
      setGuard(resetGuard);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Unable to authenticate.';
      if (rawMsg === MAINTENANCE_MODE_ERROR_MESSAGE) {
        const cleared = { attempts: 0, lockedUntil: 0 };
        writeLoginGuard(cleared);
        setGuard(cleared);
        setError(MAINTENANCE_MODE_ERROR_MESSAGE);
        return;
      }
      const nextAttempts = currentGuard.attempts + 1;
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        const lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
        const nextGuard = { attempts: nextAttempts, lockedUntil };
        writeLoginGuard(nextGuard);
        setGuard(nextGuard);
        setNowMs(Date.now());
        onBruteForceLockout?.(email.trim().toLowerCase(), nextAttempts);
        setError(
          '5 consecutive failed login attempts detected. Login is temporarily locked for 60 seconds.',
        );
      } else {
        const nextGuard = { attempts: nextAttempts, lockedUntil: 0 };
        writeLoginGuard(nextGuard);
        setGuard(nextGuard);
        const lowerMsg = rawMsg.toLowerCase();
        const baseMsg =
          lowerMsg.includes('invalid login credentials') ||
          lowerMsg.includes('invalid_credentials') ||
          lowerMsg.includes('invalid corporate credentials') ||
          lowerMsg.includes('invalid email or password') ||
          lowerMsg.includes('invalid corporate email or password') ||
          lowerMsg.includes('user not found') ||
          lowerMsg.includes('wrong password')
            ? 'Username or email password is incorrect'
            : rawMsg;
        const remainingTries = MAX_FAILED_ATTEMPTS - nextAttempts;
        setError(
          `${baseMsg} (${remainingTries} attempt${remainingTries === 1 ? '' : 's'} remaining before 60s security lock)`,
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLoginClick = async () => {
    if (!onGoogleSignIn || submitting || googleSubmitting) return;
    setError(null);
    setGoogleSubmitting(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setError(
        rawMsg === MAINTENANCE_MODE_ERROR_MESSAGE
          ? MAINTENANCE_MODE_ERROR_MESSAGE
          : rawMsg,
      );
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleOpenForgotPassword = () => {
    setError(null);
    setResetStepNote(null);
    setResetEmail(email.trim());
    setNewPassword('');
    setConfirmPassword('');
    setMode('forgot_email');
  };

  const handleReturnToLogin = () => {
    setError(null);
    setResetStepNote(null);
    setNewPassword('');
    setConfirmPassword('');
    setPassword('');
    if (resetEmail.trim()) {
      setEmail(resetEmail.trim());
    }
    onClearRecoveryMode?.();
    setMode('login');
  };

  const handleStepASubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = resetEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setError('Enter a valid registered corporate email address.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const outcome = onResetPassword ? await onResetPassword(clean) : undefined;
      setResetEmail(clean);
      setResetStepNote(
        outcome && typeof outcome === 'object' && outcome.message
          ? outcome.message
          : `Password recovery initiated for ${clean}. Enter your new password below.`,
      );
      setMode('forgot_new_password');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to initiate password recovery.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStepBSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('A valid account email is required to update your password.');
      return;
    }
    const validation = validateStrongPassword(newPassword);
    if (!validation.valid) {
      setError(validation.error || 'Password does not meet security requirements.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = onCompletePasswordReset
        ? await onCompletePasswordReset(cleanEmail, newPassword)
        : undefined;
      const cloudUpdated = Boolean(
        result && typeof result === 'object' && result.cloudUpdated,
      );
      setCompletionMessage(
        cloudUpdated
          ? `Your password for ${cleanEmail} has been updated in Supabase Auth. Return to login to sign in with your new password.`
          : `New password saved for ${cleanEmail}. Return to login to sign in with your updated password.`,
      );
      setPassword('');
      setEmail(cleanEmail);
      onClearRecoveryMode?.();
      setMode('forgot_done');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save your new password.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const displayedError =
    maintenanceBlockedMessage === MAINTENANCE_MODE_ERROR_MESSAGE
      ? MAINTENANCE_MODE_ERROR_MESSAGE
      : error;
  const isMaintenanceOnlyError = displayedError === MAINTENANCE_MODE_ERROR_MESSAGE;
  const isCalmNotice =
    Boolean(displayedError) &&
    !isMaintenanceOnlyError &&
    displayedError!.toLowerCase().includes('canceled before finishing');

  return (
    <div className="grid min-h-screen w-full grid-cols-1 overflow-x-clip bg-white lg:grid-cols-12">
      {/* =================================================================== */}
      {/* LEFT PANEL: #0F172A Deep Navy 3D Topographic Brand Showcase         */}
      {/* =================================================================== */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#0B1325] px-7 py-8 text-white sm:px-12 sm:py-10 lg:col-span-7 lg:min-h-screen lg:px-14 lg:py-12 xl:col-span-8">
        {/* Rich 3D Topographic Contour Depth, Wireframe Grids & Floating 3D Geometric Accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden select-none"
        >
          {/* Deep navy + cyan atmospheric depth glow */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 14% 12%, rgba(56, 189, 248, 0.2), transparent 34%), radial-gradient(circle at 52% 48%, rgba(14, 165, 233, 0.16), transparent 52%), radial-gradient(circle at 82% 84%, rgba(34, 211, 238, 0.12), transparent 46%), linear-gradient(145deg, #091020 0%, #0F172A 55%, #0B1528 100%)',
            }}
          />

          {/* Topographic Contour Lines + Technical Wireframe Grid */}
          <svg
            viewBox="0 0 1000 900"
            fill="none"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 h-full w-full"
          >
            <defs>
              <linearGradient id="topo-cyan-glow" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(56, 189, 248, 0.55)" />
                <stop offset="50%" stopColor="rgba(34, 211, 238, 0.32)" />
                <stop offset="100%" stopColor="rgba(99, 102, 241, 0.22)" />
              </linearGradient>
              <pattern id="tech-wire-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path
                  d="M 24 0 L 0 0 0 24"
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.14)"
                  strokeWidth="0.8"
                />
              </pattern>
            </defs>

            {/* Subtle Wireframe Grid Patches matching reference */}
            <rect x="690" y="36" width="216" height="192" fill="url(#tech-wire-grid)" opacity="0.7" />
            <rect x="740" y="620" width="216" height="216" fill="url(#tech-wire-grid)" opacity="0.65" />

            {/* Outer muted contour bands */}
            <g stroke="rgba(100, 116, 139, 0.28)" strokeWidth="1.05">
              <path d="M-90 140 C 80 80, 220 210, 410 155 C 580 105, 760 220, 1060 95" />
              <path d="M-90 195 C 95 130, 245 260, 435 205 C 605 155, 785 270, 1060 155" />
              <path d="M-90 255 C 110 185, 270 315, 465 258 C 635 205, 815 320, 1060 220" />
              <path d="M-90 320 C 125 245, 295 370, 495 310 C 670 255, 845 365, 1060 285" />
              <path d="M-90 485 C 145 415, 315 535, 535 468 C 720 412, 880 515, 1060 440" />
              <path d="M-90 560 C 165 495, 345 615, 565 548 C 745 495, 905 590, 1060 520" />
              <path d="M-90 640 C 185 585, 375 695, 605 628 C 775 575, 925 665, 1060 605" />
              <path d="M-90 730 C 205 680, 405 785, 640 718 C 805 668, 945 750, 1060 695" />
              <path d="M-90 820 C 225 775, 430 865, 680 805 C 835 765, 965 835, 1060 785" />
            </g>

            {/* Luminous Cyan Topographic Ridge Contours */}
            <g stroke="url(#topo-cyan-glow)" strokeWidth="1.45">
              <path d="M-60 392 C 135 318, 285 452, 505 385 C 690 328, 860 442, 1050 362" />
              <path d="M-60 432 C 150 356, 310 492, 530 424 C 710 368, 875 480, 1050 404" />
              <path d="M210 385 C 330 338, 435 398, 545 368 C 655 338, 760 402, 860 358" />
              <path d="M275 422 C 365 388, 450 434, 540 408 C 630 382, 725 432, 815 398" />
              <ellipse cx="645" cy="495" rx="260" ry="125" transform="rotate(-18 645 495)" />
              <ellipse cx="645" cy="495" rx="195" ry="90" transform="rotate(-18 645 495)" />
              <ellipse cx="645" cy="495" rx="132" ry="56" transform="rotate(-18 645 495)" />
              <ellipse cx="320" cy="790" rx="190" ry="92" transform="rotate(14 320 790)" />
              <ellipse cx="320" cy="790" rx="125" ry="56" transform="rotate(14 320 790)" />
            </g>
          </svg>

          {/* Subtle Perspective Grid Horizon */}
          <div className="nexops-3d-grid-floor absolute inset-x-0 bottom-[-14%] h-[52%] opacity-25" />

          {/* Lightweight Floating 3D Geometric Cube / Bevel Planes */}
          <div className="nexops-3d-float-layer absolute top-64 left-12 hidden sm:block">
            <div className="h-6 w-6 rotate-12 rounded-md border border-sky-300/35 bg-gradient-to-br from-slate-200/35 via-slate-500/20 to-slate-900/60 shadow-[0_8px_20px_rgba(56,189,248,0.2)]" />
          </div>
          <div
            className="nexops-3d-float-layer absolute top-14 right-[28%] hidden md:block"
            style={{ animationDelay: '-2.2s' }}
          >
            <div className="h-7 w-5 -rotate-12 rounded-md border border-white/20 bg-gradient-to-b from-slate-200/30 to-slate-800/60 shadow-lg" />
          </div>
          <div
            className="nexops-3d-float-layer absolute right-[18%] bottom-24 hidden lg:block"
            style={{ animationDelay: '-4.1s' }}
          >
            <div className="h-14 w-14 rotate-45 rounded-xl border border-cyan-300/30 bg-gradient-to-br from-cyan-400/25 via-slate-700/35 to-slate-900/75 shadow-[0_18px_36px_rgba(6,182,212,0.22)] backdrop-blur-[2px]" />
          </div>
        </div>

        {/* Top-Left "N NexOps" Logo Mark */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="rounded-xl p-0.5 shadow-[0_0_24px_rgba(56,189,248,0.28)]">
            <NexOpsLogo size={38} surface="dark" title="NexOps" />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-white">
            NexOps
          </span>
        </div>

        {/* Center Hero Headline & Supporting Enterprise Copy */}
        <div className="relative z-10 my-10 max-w-lg lg:my-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.95rem] lg:leading-[1.08]">
            Built for modern
            <br />
            operations.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300 sm:text-[15px]">
            NexOps unites operations, finance, quality, and fleet workflows in one secure
            workspace, with multi-stage approvals, SLA governance, and compliance insights
            built in.
          </p>
        </div>

        {/* Left Panel Footer */}
        <div className="relative z-10 text-xs font-medium text-slate-400/85">
          <span>NexOps Enterprise Hub</span>
        </div>
      </aside>

      {/* =================================================================== */}
      {/* RIGHT PANEL: Clean, Flat White Login Area (No Boxed Card / 3D)      */}
      {/* =================================================================== */}
      <main className="flex flex-col justify-center bg-white px-6 py-10 sm:px-10 lg:col-span-5 lg:min-h-screen lg:px-12 xl:col-span-4 xl:px-14">
        <div className="mx-auto w-full max-w-[360px]">
          {/* Clean Dark Navy "NEXOPS" Mark */}
          <div className="mb-7">
            <div className="inline-flex h-11 items-center justify-center rounded-md bg-[#0F172A] px-3.5">
              <span className="font-display text-lg font-light tracking-[0.16em] text-white uppercase">
                NEXOPS
              </span>
            </div>
          </div>

          {mode === 'login' && (
            <div className="mb-7">
              <h2 className="font-display text-[26px] font-bold tracking-tight text-[#0F172A]">
                Sign in to NexOps
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Use your work email or Google account.
              </p>
            </div>
          )}

          {displayedError && (
            <div
              role={isCalmNotice ? 'status' : 'alert'}
              className={`mb-5 flex items-start gap-2 rounded-lg border p-3 text-xs font-medium ${
                isCalmNotice
                  ? 'border-slate-200 bg-slate-50 text-slate-700'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <AlertCircle
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  isCalmNotice ? 'text-slate-500' : 'text-rose-600'
                }`}
              />
              <span>{displayedError}</span>
            </div>
          )}

          {mode === 'login' && (
            <div>
              <form onSubmit={handleSignInSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Email or username
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="name@company.com"
                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Your password"
                      className="h-11 w-full rounded-lg border border-slate-200 bg-white pr-10 pl-3.5 text-sm text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleOpenForgotPassword}
                      className="text-xs font-semibold text-[#1E3A8A] transition-colors hover:text-[#0F172A]"
                    >
                      Forgot password?
                    </button>
                  </div>
                </div>

                {isLockedOut && !isMaintenanceOnlyError && (
                  <div
                    role="status"
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
                      <span>Security lock active</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {remainingLockSeconds}s
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || googleSubmitting || isLockedOut}
                  className="flex h-11 w-full items-center justify-center rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLockedOut
                    ? `Locked (${remainingLockSeconds}s)`
                    : submitting
                      ? 'Signing in...'
                      : 'Sign in'}
                </button>
              </form>

              {/* "or" Divider */}
              <div className="relative my-5 flex items-center">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink-0 text-xs font-medium text-slate-400">
                  or
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              {/* Sign in with Google Button */}
              <button
                type="button"
                onClick={() => void handleGoogleLoginClick()}
                disabled={!onGoogleSignIn || submitting || googleSubmitting}
                className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <GoogleGColorIcon className="h-4 w-4 shrink-0" />
                <span>
                  {googleSubmitting ? 'Signing in with Google...' : 'Sign in with Google'}
                </span>
              </button>
            </div>
          )}

          {mode === 'forgot_email' && (
            <form onSubmit={handleStepASubmit} className="space-y-4">
              <div className="border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0F172A]">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0F172A]">
                      Forgot password
                    </h2>
                    <p className="text-xs text-slate-500">
                      Step 1 of 2 · Verify your registered corporate email
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-account-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Registered Account Email
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="reset-account-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={resetEmail}
                    onChange={(e) => {
                      setResetEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="name@company.com"
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 w-full items-center justify-center rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? 'Sending Reset Request...' : 'Continue to Create New Password'}
              </button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={handleReturnToLogin}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Sign in</span>
                </button>
              </div>
            </form>
          )}

          {mode === 'forgot_new_password' && (
            <form onSubmit={handleStepBSubmit} className="space-y-4">
              <div className="border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0F172A]">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-[#0F172A]">
                      Create New Password
                    </h2>
                    <p className="truncate font-mono text-[11px] text-slate-500">
                      {resetEmail || 'Account Recovery'}
                    </p>
                  </div>
                </div>
              </div>

              {resetStepNote && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                  {resetStepNote}
                </div>
              )}

              <div>
                <label
                  htmlFor="new-password-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  New Password
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="new-password-input"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="At least 8 characters"
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white pr-10 pl-9 text-sm text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {newPassword.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">Password Strength</span>
                      <span className={`font-semibold ${strength.textClass}`}>
                        {strength.label}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${strength.barClass}`}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="confirm-password-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Confirm New Password
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="confirm-password-input"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Re-enter your new password"
                    className="h-11 w-full rounded-lg border border-slate-200 bg-white pr-10 pl-9 text-sm text-slate-900 caret-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'Hide confirmation password'
                        : 'Show confirmation password'
                    }
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      pwCheck.hasMinLength ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>8+ characters</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      pwCheck.hasLetter ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>1+ letter</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      pwCheck.hasNumber ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>1+ number</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      passwordsMatch ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Passwords match</span>
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !pwCheck.valid || !passwordsMatch}
                className="flex h-11 w-full items-center justify-center rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? 'Updating Password...' : 'Save New Password'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('forgot_email');
                  }}
                  className="font-medium text-slate-500 hover:text-slate-800"
                >
                  Change Email
                </button>
                <button
                  type="button"
                  onClick={handleReturnToLogin}
                  className="font-semibold text-[#1E3A8A] hover:text-[#0F172A]"
                >
                  Back to Sign in
                </button>
              </div>
            </form>
          )}

          {mode === 'forgot_done' && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Password Reset Complete
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {completionMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={handleReturnToLogin}
                className="flex h-11 w-full items-center justify-center rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Return to Sign in
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
