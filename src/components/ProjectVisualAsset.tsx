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
import { ReactNode, useState } from 'react';
import aviationImg from '../assets/images/project_aviation_hangar_1797409291498.jpg';
import batteryImg from '../assets/images/project_battery_microgrid_1797409289923.jpg';
import cleanroomImg from '../assets/images/project_cleanroom_api_1797409309210.jpg';
import datacenterImg from '../assets/images/project_cloud_datacenter_1797359710681.jpg';
import coldchainImg from '../assets/images/project_coldchain_fleet_1797409306947.jpg';
import cybersecImg from '../assets/images/project_cybersec_soc_1797409289947.jpg';
import erpImg from '../assets/images/project_erp_finance_1797409289839.jpg';
import hydroImg from '../assets/images/project_hydro_irrigation_1797409308022.jpg';
import medicalImg from '../assets/images/project_medical_facility_1797359711537.jpg';
import ocrImg from '../assets/images/project_ocr_vault_1797409309473.jpg';
import pipelineImg from '../assets/images/project_pipeline_integrity_1797409308399.jpg';
import portImg from '../assets/images/project_port_logistics_1797359711001.jpg';
import railImg from '../assets/images/project_rail_transit_1797409290712.jpg';
import roboticsImg from '../assets/images/project_robotics_automation_1797409290242.jpg';
import campusImg from '../assets/images/project_smart_campus_1797359712451.jpg';
import streetlightImg from '../assets/images/project_smart_streetlight_1797409309282.jpg';
import solarImg from '../assets/images/project_solar_microgrid_1797359710414.jpg';
import telecomImg from '../assets/images/project_telecom_fiber_1797359712596.jpg';
import fulfillmentImg from '../assets/images/project_warehouse_fulfillment_1797409291052.jpg';
import desalinationImg from '../assets/images/project_water_hydro_1797409290270.jpg';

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
  cybersec: {
    src: cybersecImg,
    alt: '24/7 enterprise cybersecurity operations center with network threat displays',
  },
  erp: {
    src: erpImg,
    alt: 'Corporate finance and ERP ledger governance boardroom with analytics screens',
  },
  coldchain: {
    src: coldchainImg,
    alt: 'Pharmaceutical refrigerated cold-chain transport fleet at distribution dock',
  },
  desalination: {
    src: desalinationImg,
    alt: 'Coastal reverse-osmosis water desalination plant and filtration manifolds',
  },
  robotics: {
    src: roboticsImg,
    alt: 'Precision industrial robotics assembly line inside automated cleanroom',
  },
  aviation: {
    src: aviationImg,
    alt: 'Commercial aviation MRO maintenance hangar with inspection gantry',
  },
  fulfillment: {
    src: fulfillmentImg,
    alt: 'Automated omnichannel warehouse fulfillment center with conveyor sorting',
  },
  hydro: {
    src: hydroImg,
    alt: 'Smart canal hydro-irrigation sluice gate and solar telemetry tower',
  },
  rail: {
    src: railImg,
    alt: 'Metropolitan transit commuter rail at modern architectural station',
  },
  ocr: {
    src: ocrImg,
    alt: 'Enterprise document digitization center with high-speed archival scanners',
  },
  battery: {
    src: batteryImg,
    alt: 'Utility-scale containerized BESS lithium battery microgrid storage facility',
  },
  cleanroom: {
    src: cleanroomImg,
    alt: 'Cleanroom API gateway cabinets with brushed steel enclosures',
  },
  pipeline: {
    src: pipelineImg,
    alt: 'Cross-border energy pipeline valve station and acoustic telemetry mast',
  },
  streetlight: {
    src: streetlightImg,
    alt: 'Municipal smart LED boulevard lighting and environmental urban corridor',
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
  variant?: 'banner' | 'thumbnail';
  className?: string;
  onClick?: () => void;
  interactiveLabel?: string;
}

export function ProjectVisualAsset({
  visualKey = 'campus',
  projectCode,
  projectName,
  department,
  variant = 'banner',
  className,
  onClick,
  interactiveLabel,
}: ProjectVisualAssetProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const photo = PHOTO_ASSET_BY_KEY[visualKey] ?? PHOTO_ASSET_BY_KEY.campus;
  const themeMeta = VISUAL_THEME_META[visualKey] ?? VISUAL_THEME_META.campus;
  const Icon = themeMeta.Icon;

  const resolvedClass =
    className ?? (variant === 'thumbnail' ? 'h-11 w-16 rounded-lg' : 'h-40 w-full');

  const wrapInteractive = (content: ReactNode, extraClasses: string) => {
    if (!onClick) {
      return <div className={extraClasses}>{content}</div>;
    }
    const label =
      interactiveLabel ?? `Open full picture and contributor work history for ${projectCode} ${projectName}`;
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={`View ${projectCode} full picture & contributor history`}
        className={`group/thumb block cursor-pointer text-left transition-[border-color,box-shadow] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${extraClasses}`}
      >
        {content}
      </button>
    );
  };

  if (variant === 'thumbnail') {
    if (photo && !imgFailed) {
      return wrapInteractive(
        <img
          src={photo.src}
          alt={`${projectCode} ${projectName} thumbnail`}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center transition-transform duration-200 ease-out group-hover:scale-[1.04] group-hover/thumb:scale-[1.06]"
        />,
        `relative shrink-0 overflow-hidden border border-slate-200 bg-slate-900 dark:border-slate-700 ${
          onClick ? 'hover:border-indigo-400 hover:ring-2 hover:ring-indigo-500/25 dark:hover:border-indigo-400' : ''
        } ${resolvedClass}`,
      );
    }

    return wrapInteractive(
      <Icon className="h-4 w-4 text-slate-100" aria-hidden="true" />,
      `relative flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-gradient-to-br dark:border-slate-700 ${themeMeta.bgClass} ${
        onClick ? 'hover:border-indigo-400 hover:ring-2 hover:ring-indigo-500/25 dark:hover:border-indigo-400' : ''
      } ${resolvedClass}`,
    );
  }

  if (photo && !imgFailed) {
    return wrapInteractive(
      <>
        <img
          src={photo.src}
          alt={`${projectName} — ${photo.alt}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center transition-transform duration-200 ease-out group-hover:scale-[1.02] group-hover/thumb:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
          <span className="truncate font-mono tracking-wide">{projectCode}</span>
          <span className="truncate text-slate-200">
            {onClick ? `${themeMeta.categoryLabel} · View Details` : themeMeta.categoryLabel}
          </span>
        </div>
      </>,
      `relative overflow-hidden bg-slate-900 ${resolvedClass}`,
    );
  }

  return wrapInteractive(
    <>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-3">
        <Icon className="h-8 w-8 text-slate-100" aria-hidden="true" />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
      <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
        <span className="truncate font-mono tracking-wide">{projectCode}</span>
        <span className="truncate text-slate-200">
          {onClick ? `${themeMeta.categoryLabel} · View Details` : themeMeta.categoryLabel}
        </span>
      </div>
    </>,
    `relative overflow-hidden bg-gradient-to-br ${themeMeta.bgClass} ${resolvedClass}`,
  );
}
