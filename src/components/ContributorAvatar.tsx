import { useState } from 'react';
import engFemaleImg from '../assets/images/contributor_eng_female_1797360131909.jpg';
import engMaleImg from '../assets/images/contributor_eng_male_1797360132473.jpg';
import execFemaleImg from '../assets/images/contributor_exec_female_1797360133136.jpg';
import execMaleImg from '../assets/images/contributor_exec_male_1797360131361.jpg';
import opsFemaleImg from '../assets/images/contributor_ops_female_1797360134835.jpg';
import opsMaleImg from '../assets/images/contributor_ops_male_1797360134184.jpg';

export type ContributorPortraitKey =
  | 'exec_male'
  | 'exec_female'
  | 'eng_male'
  | 'eng_female'
  | 'ops_male'
  | 'ops_female';

const PORTRAIT_SRC_BY_KEY: Record<ContributorPortraitKey, string> = {
  exec_male: execMaleImg,
  exec_female: execFemaleImg,
  eng_male: engMaleImg,
  eng_female: engFemaleImg,
  ops_male: opsMaleImg,
  ops_female: opsFemaleImg,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ContributorAvatarProps {
  name: string;
  portraitKey?: ContributorPortraitKey;
  sizeClass?: string;
  className?: string;
}

export function ContributorAvatar({
  name,
  portraitKey = 'ops_male',
  sizeClass = 'h-10 w-10',
  className = '',
}: ContributorAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = PORTRAIT_SRC_BY_KEY[portraitKey] ?? execMaleImg;

  if (!imgFailed && src) {
    return (
      <img
        src={src}
        alt={`${name} portrait`}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-200 object-cover object-top bg-slate-100 dark:border-slate-700 dark:bg-slate-800 ${className}`}
      />
    );
  }

  return (
    <span
      aria-label={name}
      className={`inline-flex ${sizeClass} shrink-0 items-center justify-center rounded-full border border-slate-300 bg-[#0F172A] text-xs font-bold text-white dark:border-slate-700 dark:bg-indigo-600 ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
