import { NexOpsLogo } from './NexOpsLogo';

interface NexOpsLoadingOverlayProps {
  visible: boolean;
  fading?: boolean;
  transitionKey?: number;
  label?: string;
  companyName?: string;
  tagline?: string;
  isDark?: boolean;
}

export function NexOpsLoadingOverlay({
  visible,
  fading = false,
  transitionKey = 0,
  label = 'Loading NexOps Enterprise Hub...',
  companyName = 'NexOps Enterprise Hub',
  tagline,
  isDark = false,
}: NexOpsLoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div
      id="nexops-loading-transition"
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`no-print fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 transition-opacity duration-200 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      } ${isDark ? 'bg-[#020617] text-slate-100' : 'bg-white text-[#0F172A]'}`}
    >
      <div className="flex w-full max-w-xs flex-col items-center text-center">
        <NexOpsLogo
          size={56}
          showWordmark
          layout="stacked"
          surface={isDark ? 'dark' : 'light'}
          title={companyName}
          tagline={tagline}
        />

        <div className="mt-7 w-48">
          <div
            className={`h-1 w-full overflow-hidden rounded-full ${
              isDark ? 'bg-slate-800' : 'bg-slate-200'
            }`}
          >
            <div
              key={transitionKey}
              className="nexops-loading-bar-sweep h-full w-full origin-left rounded-full bg-blue-600"
            />
          </div>
          <p
            className={`mt-2.5 truncate text-xs font-medium ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {label}
          </p>
        </div>
      </div>
    </div>
  );
}
