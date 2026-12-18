import { ArrowRight } from 'lucide-react';
import { PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CompanyBrandingConfig, TeamMember } from '../types/nexops';
import { NexOpsLogo } from './NexOpsLogo';

interface WelcomeScreenProps {
  branding: CompanyBrandingConfig;
  user: TeamMember;
  onContinue: () => void;
  autoRedirectSeconds?: number;
}

const WELCOME_WORD = 'Welcome';
const WELCOME_START_MS = 90;
const WELCOME_STEP_MS = 70;
const NAME_START_MS = WELCOME_START_MS + WELCOME_WORD.length * WELCOME_STEP_MS + 60;

export function WelcomeScreen({
  branding,
  user,
  onContinue,
  autoRedirectSeconds = 4,
}: WelcomeScreenProps) {
  const [secondsLeft, setSecondsLeft] = useState(autoRedirectSeconds);
  const completedRef = useRef(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rafTiltRef = useRef<number | null>(null);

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

  useEffect(() => {
    return () => {
      if (rafTiltRef.current !== null) {
        window.cancelAnimationFrame(rafTiltRef.current);
      }
    };
  }, []);

  const handleStagePointerMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    const rotateY = Number((relX * 7).toFixed(2));
    const rotateX = Number((-relY * 5).toFixed(2));

    if (rafTiltRef.current !== null) {
      window.cancelAnimationFrame(rafTiltRef.current);
    }
    rafTiltRef.current = window.requestAnimationFrame(() => {
      stage.style.setProperty('--welcome-tilt-x', `${rotateX}deg`);
      stage.style.setProperty('--welcome-tilt-y', `${rotateY}deg`);
      rafTiltRef.current = null;
    });
  }, []);

  const handleStagePointerLeave = useCallback(() => {
    if (rafTiltRef.current !== null) {
      window.cancelAnimationFrame(rafTiltRef.current);
      rafTiltRef.current = null;
    }
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.setProperty('--welcome-tilt-x', '0deg');
    stage.style.setProperty('--welcome-tilt-y', '0deg');
  }, []);

  const displayName = user.name?.trim() || user.email?.trim() || 'Workspace Member';

  const welcomeLetters = useMemo(
    () =>
      Array.from(WELCOME_WORD).map((char, index) => ({
        char,
        key: `w-${index}`,
        delayMs: WELCOME_START_MS + index * WELCOME_STEP_MS,
      })),
    [],
  );

  const nameWords = useMemo(() => {
    const words = displayName.split(/\s+/).filter(Boolean);
    const totalChars = words.reduce((sum, w) => sum + Array.from(w).length, 0);
    const stepMs = Math.max(28, Math.min(55, Math.round(920 / Math.max(1, totalChars))));
    let cursor = 0;

    return words.map((word, wordIdx) => ({
      wordIdx,
      letters: Array.from(word).map((char, charIdx) => {
        const delayMs = NAME_START_MS + cursor * stepMs;
        cursor += 1;
        return {
          char,
          key: `n-${wordIdx}-${charIdx}`,
          delayMs,
        };
      }),
    }));
  }, [displayName]);

  return (
    <div className="flex min-h-screen w-full flex-col justify-center overflow-x-clip bg-white px-6 py-12 text-[#0F172A]">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
        <div className="nexops-welcome-enter">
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
        </div>

        <div
          ref={stageRef}
          onPointerMove={handleStagePointerMove}
          onPointerLeave={handleStagePointerLeave}
          className="nexops-welcome-3d-stage mt-10 w-full space-y-3 py-2"
        >
          <h1
            aria-label={`${WELCOME_WORD} ${displayName}`}
            className="flex flex-col items-center gap-1.5 font-display leading-tight tracking-tight sm:gap-2.5"
          >
            <span
              aria-hidden="true"
              className="nexops-welcome-3d-blue text-5xl font-extrabold sm:text-6xl"
            >
              {welcomeLetters.map((item) => (
                <span
                  key={item.key}
                  className="nexops-welcome-letter"
                  style={{ animationDelay: `${item.delayMs}ms` }}
                >
                  {item.char}
                </span>
              ))}
            </span>

            <span
              aria-hidden="true"
              className="nexops-welcome-3d-name max-w-full text-3xl font-extrabold sm:text-4xl"
            >
              {nameWords.map((word) => (
                <span key={word.wordIdx} className="inline-flex max-w-full flex-wrap justify-center">
                  {word.letters.map((item) => (
                    <span
                      key={item.key}
                      className="nexops-welcome-letter"
                      style={{ animationDelay: `${item.delayMs}ms` }}
                    >
                      {item.char}
                    </span>
                  ))}
                </span>
              ))}
            </span>
          </h1>

          <p className="nexops-welcome-enter pt-2 text-xs font-semibold tracking-wide text-slate-500">
            {user.department} &middot; {user.employeeId} &middot; {user.role}
          </p>
        </div>

        <div className="nexops-welcome-enter mt-8 flex w-full max-w-[260px] flex-col items-center gap-3">
          <button
            type="button"
            id="welcome-enter-portal-btn"
            onClick={handleEnterPortal}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 text-sm font-semibold text-white transition-[background-color,transform] duration-200 hover:bg-slate-800 active:scale-[0.98] focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 focus:outline-none"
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
