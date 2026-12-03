import { useEffect, useId, useState } from 'react';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  sizeClass?: string;
  textClass?: string;
  roundedClass?: string;
  className?: string;
}

export function getUserInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || 'U'
  );
}

export function UserAvatar({
  name,
  avatarUrl,
  sizeClass = 'h-8 w-8',
  roundedClass = 'rounded-full',
  className = '',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const clipId = useId().replace(/:/g, '');

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const rawUrl = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';
  const cleanUrl =
    rawUrl && rawUrl.toLowerCase() !== 'null' && rawUrl.toLowerCase() !== 'undefined'
      ? rawUrl
      : '';

  if (cleanUrl && !imgFailed) {
    return (
      <img
        src={cleanUrl}
        alt={`${name} profile avatar`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`shrink-0 object-cover border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800 ${sizeClass} ${roundedClass} ${className}`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={`${name} default profile avatar`}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E5E7EB] ring-1 ring-black/5 select-none dark:ring-white/15 ${sizeClass} ${className}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="block h-full w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={`nexops-avatar-clip-${clipId}`}>
            <circle cx="50" cy="50" r="50" />
          </clipPath>
        </defs>
        <circle cx="50" cy="50" r="50" fill="#E5E7EB" />
        <g clipPath={`url(#nexops-avatar-clip-${clipId})`} fill="#525866">
          <circle cx="50" cy="36" r="16.5" />
          <ellipse cx="50" cy="88" rx="33" ry="27.5" />
        </g>
      </svg>
    </span>
  );
}
