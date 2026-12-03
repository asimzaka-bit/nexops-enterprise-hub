import { ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CompanyBrandingConfig, TeamMember } from '../types/nexops';
import { NexOpsLogo } from './NexOpsLogo';

interface WelcomeScreenProps {
  branding: CompanyBrandingConfig;
  user: TeamMember;
  onContinue: () => void;
  autoRedirectSeconds?: number;
}

export function WelcomeScreen({
  branding,
  user,
  onContinue,
  autoRedirectSeconds = 4,
}: WelcomeScreenProps) {
  const [secondsLeft, setSecondsLeft] = useState(autoRedirectSeconds);
  const completedRef = useRef(false);

  const handleEnterPortal = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onContinue();
  }, [onContinue]);

  useEffect(() => {
    if (autoRedirectSeconds <= 0) return;

    const countdownInterval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const redirectTimer = window.setTimeout(() => {
      handleEnterPortal();
    }, autoRedirectSeconds * 1000);

    return () => {
      window.clearInterval(countdownInterval);
      window.clearTimeout(redirectTimer);
    };
  }, [autoRedirectSeconds, handleEnterPortal]);

  const displayName = user.name?.trim() || user.email?.trim() || 'Workspace Member';

  return (
    <div className="flex min-h-screen w-full flex-col justify-center bg-white px-6 py-12 text-[#0F172A]">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
        <NexOpsLogo
          size={52}
          showWordmark
          layout="stacked"
          surface="light"
          title={branding.companyName}
          tagline={branding.tagline}
          wordmarkClassName="mt-4 font-sans text-xl font-bold tracking-tight text-[#0F172A]"
          taglineClassName="mt-1 font-sans text-xs font-normal text-slate-500"
        />

        <div className="mt-10 space-y-3">
          <h1 className="flex flex-col items-center gap-1.5 font-display leading-tight tracking-tight sm:gap-2">
            <span className="nexops-welcome-3d-blue text-5xl font-extrabold sm:text-6xl">
              Welcome
            </span>
            <span className="nexops-welcome-3d-name max-w-full break-words text-3xl font-extrabold sm:text-4xl">
              {displayName}
            </span>
          </h1>

          <p className="pt-2 text-xs font-semibold tracking-wide text-slate-500">
            {user.department} &middot; {user.employeeId} &middot; {user.role}
          </p>
        </div>

        <div className="mt-8 flex w-full max-w-[260px] flex-col items-center gap-3">
          <button
            type="button"
            id="welcome-enter-portal-btn"
            onClick={handleEnterPortal}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 focus:outline-none"
          >
            <span>Enter Portal</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          {autoRedirectSeconds > 0 && (
            <p className="text-xs font-medium text-slate-500" aria-live="polite">
              {secondsLeft > 0
                ? `Entering portal automatically in ${secondsLeft}s...`
                : 'Entering portal...'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
