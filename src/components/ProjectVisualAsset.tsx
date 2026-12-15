import {
  Activity,
  Building2,
  Cpu,
  Database,
  Droplets,
  FileCheck2,
  FlaskConical,
  Gauge,
  Globe,
  HardHat,
  Layers,
  Lock,
  Plane,
  Server,
  ShieldCheck,
  Sun,
  TrainFront,
  Truck,
  Warehouse,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import campusImg from '../assets/images/project_smart_campus_1797359712451.jpg';
import datacenterImg from '../assets/images/project_cloud_datacenter_1797359710681.jpg';
import medicalImg from '../assets/images/project_medical_facility_1797359711537.jpg';
import portImg from '../assets/images/project_port_logistics_1797359711001.jpg';
import solarImg from '../assets/images/project_solar_microgrid_1797359710414.jpg';
import telecomImg from '../assets/images/project_telecom_fiber_1797359712596.jpg';

const PHOTO_ASSET_BY_KEY: Record<string, { src: string; alt: string }> = {
  datacenter: {
    src: datacenterImg,
    alt: 'Enterprise data center server racks and optical infrastructure corridor',
  },
  solar: {
    src: solarImg,
    alt: 'Utility-scale solar photovoltaic grid station and transformer substation',
  },
  port: {
    src: portImg,
    alt: 'Automated maritime cargo container port terminal with gantry cranes',
  },
  campus: {
    src: campusImg,
    alt: 'Contemporary glass and steel corporate enterprise headquarters campus',
  },
  medical: {
    src: medicalImg,
    alt: 'Modern clinical diagnostic laboratory and biomedical testing equipment',
  },
  telecom: {
    src: telecomImg,
    alt: 'Telecommunications network operations center and transmission tower',
  },
};

const VISUAL_THEME_META: Record<
  string,
  {
    bgClass: string;
    accentHex: string;
    secondaryHex: string;
    categoryLabel: string;
    Icon: typeof Server;
  }
> = {
  datacenter: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#1E3A8A]',
    accentHex: '#38BDF8',
    secondaryHex: '#60A5FA',
    categoryLabel: 'Cloud & Infrastructure',
    Icon: Server,
  },
  solar: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#065F46]',
    accentHex: '#FBBF24',
    secondaryHex: '#34D399',
    categoryLabel: 'Renewable Energy',
    Icon: Sun,
  },
  port: {
    bgClass: 'from-[#0F172A] via-[#1E3A5F] to-[#0369A1]',
    accentHex: '#38BDF8',
    secondaryHex: '#E0F2FE',
    categoryLabel: 'Maritime & Logistics',
    Icon: Globe,
  },
  campus: {
    bgClass: 'from-[#0F172A] via-[#334155] to-[#1E40AF]',
    accentHex: '#93C5FD',
    secondaryHex: '#E2E8F0',
    categoryLabel: 'Corporate Facilities',
    Icon: Building2,
  },
  medical: {
    bgClass: 'from-[#0F172A] via-[#164E63] to-[#0F766E]',
    accentHex: '#2DD4BF',
    secondaryHex: '#CCFBF1',
    categoryLabel: 'Clinical Diagnostics',
    Icon: FlaskConical,
  },
  telecom: {
    bgClass: 'from-[#0F172A] via-[#1E1B4B] to-[#312E81]',
    accentHex: '#818CF8',
    secondaryHex: '#C7D2FE',
    categoryLabel: '5G & Fiber Network',
    Icon: Activity,
  },
  cybersec: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#312E81]',
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    categoryLabel: 'Zero-Trust Security',
    Icon: ShieldCheck,
  },
  erp: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#1D4ED8]',
    accentHex: '#60A5FA',
    secondaryHex: '#93C5FD',
    categoryLabel: 'Finance & ERP Ledger',
    Icon: Database,
  },
  coldchain: {
    bgClass: 'from-[#0F172A] via-[#164E63] to-[#1E3A8A]',
    accentHex: '#67E8F9',
    secondaryHex: '#BAE6FD',
    categoryLabel: 'Cold-Chain Fleet',
    Icon: Truck,
  },
  desalination: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#0E7490]',
    accentHex: '#22D3EE',
    secondaryHex: '#A5F3FC',
    categoryLabel: 'Water Engineering',
    Icon: Droplets,
  },
  robotics: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#4338CA]',
    accentHex: '#A5B4FC',
    secondaryHex: '#38BDF8',
    categoryLabel: 'Industrial Robotics',
    Icon: Cpu,
  },
  aviation: {
    bgClass: 'from-[#0F172A] via-[#334155] to-[#475569]',
    accentHex: '#FBBF24',
    secondaryHex: '#CBD5E1',
    categoryLabel: 'Aviation Hangar MRO',
    Icon: Plane,
  },
  fulfillment: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#0F766E]',
    accentHex: '#34D399',
    secondaryHex: '#93C5FD',
    categoryLabel: 'Automated Warehouse',
    Icon: Warehouse,
  },
  hydro: {
    bgClass: 'from-[#0F172A] via-[#1E3A5F] to-[#047857]',
    accentHex: '#38BDF8',
    secondaryHex: '#6EE7B7',
    categoryLabel: 'Hydro Telemetry',
    Icon: Gauge,
  },
  rail: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#1E40AF]',
    accentHex: '#60A5FA',
    secondaryHex: '#FCD34D',
    categoryLabel: 'Transit Signaling',
    Icon: TrainFront,
  },
  ocr: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#3730A3]',
    accentHex: '#818CF8',
    secondaryHex: '#34D399',
    categoryLabel: 'Document Governance',
    Icon: FileCheck2,
  },
  battery: {
    bgClass: 'from-[#0F172A] via-[#064E3B] to-[#0F766E]',
    accentHex: '#34D399',
    secondaryHex: '#FDE047',
    categoryLabel: 'Microgrid Storage',
    Icon: Zap,
  },
  cleanroom: {
    bgClass: 'from-[#0F172A] via-[#334155] to-[#1E293B]',
    accentHex: '#94A3B8',
    secondaryHex: '#F59E0B',
    categoryLabel: 'Cleanroom & API Audit',
    Icon: Lock,
  },
  pipeline: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#0369A1]',
    accentHex: '#38BDF8',
    secondaryHex: '#FBBF24',
    categoryLabel: 'Pipeline Integrity',
    Icon: Layers,
  },
  streetlight: {
    bgClass: 'from-[#0F172A] via-[#1E293B] to-[#3F6212]',
    accentHex: '#FACC15',
    secondaryHex: '#94A3B8',
    categoryLabel: 'Municipal Smart Grid',
    Icon: HardHat,
  },
};

interface ProjectVisualAssetProps {
  visualKey?: string;
  projectCode: string;
  projectName: string;
  department: string;
  className?: string;
}

function renderCustomDomainVector(visualKey: string, accentHex: string, secondaryHex: string) {
  switch (visualKey) {
    case 'cybersec':
      return (
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <pattern id="grid-cyber" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="360" height="180" fill="url(#grid-cyber)" />
          <circle cx="180" cy="86" r="56" fill="none" stroke={accentHex} strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="4 4" />
          <circle cx="180" cy="86" r="38" fill="none" stroke={secondaryHex} strokeOpacity="0.4" strokeWidth="1.5" />
          <path d="M180 46 L212 60 V90 C212 110 198 124 180 130 C162 124 148 110 148 90 V60 Z" fill="rgba(15,23,42,0.75)" stroke={accentHex} strokeWidth="2" />
          <path d="M169 88 L177 96 L193 78" fill="none" stroke={secondaryHex} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="48" y1="86" x2="124" y2="86" stroke={accentHex} strokeOpacity="0.35" strokeWidth="1.5" />
          <line x1="236" y1="86" x2="312" y2="86" stroke={accentHex} strokeOpacity="0.35" strokeWidth="1.5" />
          <rect x="34" y="70" width="44" height="32" rx="4" fill="rgba(15,23,42,0.85)" stroke="rgba(148,163,184,0.35)" />
          <rect x="282" y="70" width="44" height="32" rx="4" fill="rgba(15,23,42,0.85)" stroke="rgba(148,163,184,0.35)" />
        </svg>
      );
    case 'erp':
      return (
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden="true">
          <rect x="44" y="34" width="272" height="114" rx="8" fill="rgba(15,23,42,0.7)" stroke="rgba(148,163,184,0.28)" />
          <rect x="60" y="52" width="76" height="44" rx="5" fill="rgba(30,58,138,0.45)" stroke={accentHex} strokeOpacity="0.6" />
          <rect x="148" y="52" width="152" height="14" rx="3" fill={accentHex} fillOpacity="0.3" />
          <rect x="148" y="74" width="112" height="10" rx="3" fill={secondaryHex} fillOpacity="0.22" />
          <path d="M64 128 L108 110 L152 118 L198 96 L248 104 L296 80" fill="none" stroke={accentHex} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="198" cy="96" r="4" fill={secondaryHex} />
          <circle cx="296" cy="80" r="4" fill={accentHex} />
        </svg>
      );
    case 'coldchain':
      return (
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden="true">
          <line x1="28" y1="132" x2="332" y2="132" stroke="rgba(148,163,184,0.35)" strokeWidth="2" />
          <rect x="68" y="56" width="144" height="64" rx="6" fill="rgba(15,23,42,0.8)" stroke={accentHex} strokeWidth="2" />
          <path d="M212 72 H256 L278 92 V120 H212 Z" fill="rgba(30,58,138,0.65)" stroke={secondaryHex} strokeWidth="1.8" />
          <circle cx="106" cy="126" r="11" fill="#0F172A" stroke={accentHex} strokeWidth="2.5" />
          <circle cx="176" cy="126" r="11" fill="#0F172A" stroke={accentHex} strokeWidth="2.5" />
          <circle cx="248" cy="126" r="11" fill="#0F172A" stroke={accentHex} strokeWidth="2.5" />
          <path d="M114 88 H168 M141 72 V104" stroke={accentHex} strokeWidth="2" strokeLinecap="round" />
          <path d="M90 40 C138 28 214 28 272 44" fill="none" stroke={secondaryHex} strokeDasharray="5 4" strokeOpacity="0.6" />
        </svg>
      );
    case 'robotics':
      return (
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden="true">
          <rect x="40" y="130" width="280" height="12" rx="3" fill="rgba(148,163,184,0.22)" />
          <rect x="96" y="112" width="44" height="18" rx="4" fill="rgba(15,23,42,0.9)" stroke={accentHex} strokeWidth="1.8" />
          <path d="M118 112 L148 64 L212 74 L228 96" fill="none" stroke={accentHex} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="148" cy="64" r="8" fill="#0F172A" stroke={secondaryHex} strokeWidth="2.5" />
          <circle cx="212" cy="74" r="7" fill="#0F172A" stroke={secondaryHex} strokeWidth="2.5" />
          <rect x="218" y="98" width="26" height="22" rx="3" fill="rgba(56,189,248,0.25)" stroke={secondaryHex} strokeWidth="1.5" />
          <circle cx="272" cy="62" r="22" fill="none" stroke={secondaryHex} strokeOpacity="0.4" strokeDasharray="3 3" />
          <line x1="252" y1="62" x2="292" y2="62" stroke={secondaryHex} strokeOpacity="0.65" strokeWidth="1.5" />
        </svg>
      );
    case 'rail':
      return (
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden="true">
          <line x1="24" y1="126" x2="336" y2="126" stroke={accentHex} strokeOpacity="0.45" strokeWidth="3" />
          <line x1="24" y1="134" x2="336" y2="134" stroke="rgba(148,163,184,0.3)" strokeWidth="2" />
          <path d="M72 68 H246 C268 68 286 84 294 114 H66 C66 86 68 68 72 68 Z" fill="rgba(15,23,42,0.85)" stroke={accentHex} strokeWidth="2" />
          <rect x="86" y="80" width="38" height="16" rx="3" fill={accentHex} fillOpacity="0.35" />
          <rect x="134" y="80" width="38" height="16" rx="3" fill={accentHex} fillOpacity="0.35" />
          <rect x="182" y="80" width="38" height="16" rx="3" fill={accentHex} fillOpacity="0.35" />
          <path d="M234 80 H262 L274 96 H234 Z" fill={secondaryHex} fillOpacity="0.45" />
          <circle cx="312" cy="54" r="9" fill={secondaryHex} fillOpacity="0.85" />
          <line x1="312" y1="63" x2="312" y2="126" stroke="rgba(148,163,184,0.5)" strokeWidth="2" />
        </svg>
      );
    case 'battery':
      return (
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden="true">
          <rect x="64" y="54" width="68" height="80" rx="6" fill="rgba(15,23,42,0.85)" stroke={accentHex} strokeWidth="2" />
          <rect x="146" y="54" width="68" height="80" rx="6" fill="rgba(15,23,42,0.85)" stroke={accentHex} strokeWidth="2" />
          <rect x="228" y="54" width="68" height="80" rx="6" fill="rgba(15,23,42,0.85)" stroke={accentHex} strokeWidth="2" />
          <rect x="76" y="70" width="44" height="12" rx="2" fill={accentHex} fillOpacity="0.55" />
          <rect x="76" y="88" width="44" height="12" rx="2" fill={accentHex} fillOpacity="0.4" />
          <rect x="158" y="70" width="44" height="12" rx="2" fill={accentHex} fillOpacity="0.55" />
          <rect x="158" y="88" width="44" height="12" rx="2" fill={accentHex} fillOpacity="0.4" />
          <path d="M264 66 L252 90 H266 L258 116 L278 86 H262 Z" fill={secondaryHex} />
        </svg>
      );
    case 'fulfillment':
      return (
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden="true">
          <path d="M48 76 L180 34 L312 76 V136 H48 Z" fill="rgba(15,23,42,0.75)" stroke={accentHex} strokeWidth="2" />
          <rect x="84" y="88" width="38" height="36" rx="3" fill="rgba(52,211,153,0.22)" stroke={accentHex} strokeWidth="1.4" />
          <rect x="134" y="88" width="38" height="36" rx="3" fill="rgba(52,211,153,0.22)" stroke={accentHex} strokeWidth="1.4" />
          <rect x="184" y="88" width="38" height="36" rx="3" fill="rgba(52,211,153,0.22)" stroke={accentHex} strokeWidth="1.4" />
          <rect x="234" y="88" width="42" height="48" rx="3" fill="rgba(147,197,253,0.2)" stroke={secondaryHex} strokeWidth="1.4" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden="true">
          <defs>
            <pattern id={`grid-${visualKey}`} width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="360" height="180" fill={`url(#grid-${visualKey})`} />
          <circle cx="285" cy="52" r="64" fill={accentHex} fillOpacity="0.1" />
          <circle cx="88" cy="128" r="54" fill={secondaryHex} fillOpacity="0.08" />
          <path
            d="M36 122 C88 86 138 112 184 74 C228 38 278 78 326 48"
            fill="none"
            stroke={accentHex}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M36 138 C98 116 154 134 216 98 C258 74 294 96 326 84"
            fill="none"
            stroke={secondaryHex}
            strokeOpacity="0.55"
            strokeWidth="1.8"
            strokeDasharray="5 4"
          />
          <rect x="136" y="48" width="88" height="62" rx="10" fill="rgba(15,23,42,0.82)" stroke={accentHex} strokeOpacity="0.55" strokeWidth="1.5" />
        </svg>
      );
  }
}

export function ProjectVisualAsset({
  visualKey = 'campus',
  projectCode,
  projectName,
  department,
  className = 'h-40 w-full',
}: ProjectVisualAssetProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const photo = PHOTO_ASSET_BY_KEY[visualKey];
  const themeMeta = VISUAL_THEME_META[visualKey] ?? VISUAL_THEME_META.campus;
  const Icon = themeMeta.Icon;

  if (photo && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
        <img
          src={photo.src}
          alt={`${projectName} — ${photo.alt}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
          <span className="truncate font-mono tracking-wide">{projectCode}</span>
          <span className="truncate text-slate-200">{themeMeta.categoryLabel}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${themeMeta.bgClass} ${className}`}
      role="img"
      aria-label={`${projectName} architectural visual (${department})`}
    >
      <div className="absolute inset-0">
        {renderCustomDomainVector(visualKey, themeMeta.accentHex, themeMeta.secondaryHex)}
      </div>
      {!['cybersec', 'erp', 'coldchain', 'robotics', 'rail', 'battery', 'fulfillment'].includes(
        visualKey,
      ) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-3">
          <Icon className="h-8 w-8 text-slate-100" aria-hidden="true" />
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
      <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
        <span className="truncate font-mono tracking-wide">{projectCode}</span>
        <span className="truncate text-slate-200">{themeMeta.categoryLabel}</span>
      </div>
    </div>
  );
}
