import {
  Check,
  CheckCircle2,
  Eye,
  Layers,
  LayoutDashboard,
  Lock,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  CorporateThemeCombo,
  InterfaceDensity,
  Role,
  TeamMember,
  ThemePreference,
  UserPreferences,
} from '../types/nexops';
import {
  CORPORATE_THEME_COMBOS,
  CorporateThemeOptionMeta,
  normalizeCorporateThemeCombo,
} from '../utils/storage';

interface ThemesIdentityPanelProps {
  currentUser: TeamMember;
  activeRole: Role;
  themePreference: ThemePreference;
  isDarkMode: boolean;
  preferences: UserPreferences;
  vaultUsedPercent: number;
  activeFontLabel: string;
  onSetThemePreference: (pref: ThemePreference) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>, feedbackLabel?: string) => void;
  onNotify?: (
    title: string,
    description?: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
    bypassFocusSuppression?: boolean,
  ) => void;
}

type AppearanceStudioTab = 'predefined' | 'community' | 'custom';

type AppearanceFilterId =
  | 'all'
  | 'corporate_tech'
  | 'executive_slate'
  | 'dynamic_warm'
  | 'sustainability'
  | 'high_contrast';

interface ThemeCatalogCard {
  uid: string;
  targetComboId: CorporateThemeCombo;
  title: string;
  categoryLabel: string;
  filterCategories: Exclude<AppearanceFilterId, 'all'>[];
  description: string;
  sourceNote?: string;
}

const MODE_TABS: {
  id: ThemePreference;
  label: string;
  shortLabel: string;
  icon: typeof Monitor;
}[] = [
  { id: 'system', label: 'System Auto', shortLabel: 'Auto', icon: Monitor },
  { id: 'light', label: 'Light Mode', shortLabel: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark Mode', shortLabel: 'Dark', icon: Moon },
];

const STUDIO_TABS: {
  id: AppearanceStudioTab;
  label: string;
  shortLabel: string;
  icon: typeof Palette;
}[] = [
  { id: 'predefined', label: 'Predefined Themes', shortLabel: 'Predefined', icon: Palette },
  { id: 'community', label: 'Community Palettes', shortLabel: 'Community', icon: Users },
  { id: 'custom', label: 'Custom Palette Studio', shortLabel: 'Studio', icon: Sliders },
];

const APPEARANCE_FILTERS: {
  id: AppearanceFilterId;
  label: string;
}[] = [
  { id: 'all', label: 'All Themes' },
  { id: 'corporate_tech', label: 'Corporate & Tech' },
  { id: 'executive_slate', label: 'Executive & Slate' },
  { id: 'dynamic_warm', label: 'Dynamic & Warm' },
  { id: 'sustainability', label: 'Sustainability' },
  { id: 'high_contrast', label: 'High Contrast' },
];

const PREDEFINED_THEME_CARDS: ThemeCatalogCard[] = [
  {
    uid: 'predefined-executive-navy',
    targetComboId: 'executive_navy',
    title: 'Executive Navy & Ice Slate',
    categoryLabel: 'Corporate & Tech',
    filterCategories: ['corporate_tech', 'high_contrast'],
    description:
      'Deep #0F172A navy greeting banner and sidebar menu paired with crisp ice-slate operational cards.',
  },
  {
    uid: 'predefined-corporate-charcoal',
    targetComboId: 'corporate_charcoal',
    title: 'Corporate Charcoal & Steel Blue',
    categoryLabel: 'Executive & Slate',
    filterCategories: ['executive_slate', 'corporate_tech'],
    description:
      'Executive charcoal banner and navigation frame paired with steel-blue card headers and neutral surfaces.',
  },
  {
    uid: 'predefined-boardroom-indigo',
    targetComboId: 'boardroom_indigo',
    title: 'Boardroom Indigo & Frost',
    categoryLabel: 'High Contrast',
    filterCategories: ['high_contrast', 'corporate_tech'],
    description:
      'Refined boardroom indigo greeting banner and menu highlight paired with soft frost operational cards.',
  },
  {
    uid: 'predefined-enterprise-forest',
    targetComboId: 'enterprise_forest',
    title: 'Enterprise Forest & Warm Stone',
    categoryLabel: 'Sustainability',
    filterCategories: ['sustainability', 'dynamic_warm'],
    description:
      'Deep corporate slate-green banner and sidebar navigation paired with warm stone card surfaces.',
  },
];

const COMMUNITY_PALETTE_CARDS: ThemeCatalogCard[] = [
  {
    uid: 'community-ops-command',
    targetComboId: 'executive_navy',
    title: 'Operations Command Navy',
    categoryLabel: 'Corporate & Tech',
    filterCategories: ['corporate_tech', 'high_contrast'],
    description:
      'Built for workflow queues and SLA oversight using the Executive Navy banner and high-clarity ice-slate cards.',
    sourceNote: 'Operations Team Preset',
  },
  {
    uid: 'community-finance-slate',
    targetComboId: 'corporate_charcoal',
    title: 'Executive Audit & Steel',
    categoryLabel: 'Executive & Slate',
    filterCategories: ['executive_slate', 'corporate_tech'],
    description:
      'Balanced charcoal and steel-blue card framing tailored for budget tracking and departmental scorecards.',
    sourceNote: 'Finance & Audit Preset',
  },
  {
    uid: 'community-qa-frost',
    targetComboId: 'boardroom_indigo',
    title: 'QA Governance Frost',
    categoryLabel: 'High Contrast',
    filterCategories: ['high_contrast'],
    description:
      'Crisp indigo navigation emphasis paired with clean frost card borders for policy review and sign-offs.',
    sourceNote: 'QA Review Preset',
  },
  {
    uid: 'community-warm-logistics',
    targetComboId: 'enterprise_forest',
    title: 'Field Dispatch & Warm Stone',
    categoryLabel: 'Dynamic & Warm',
    filterCategories: ['dynamic_warm', 'sustainability'],
    description:
      'Warm stone card surfaces and slate-green banner framing designed for calm focus across trip & asset logs.',
    sourceNote: 'Logistics Team Preset',
  },
  {
    uid: 'community-eco-facilities',
    targetComboId: 'enterprise_forest',
    title: 'Facilities & ESG Forest',
    categoryLabel: 'Sustainability',
    filterCategories: ['sustainability'],
    description:
      'Deep corporate forest palette tuned for facilities management, compliance vaults, and resource audits.',
    sourceNote: 'Facilities Preset',
  },
];

const DENSITY_OPTIONS: {
  id: InterfaceDensity;
  label: string;
  description: string;
}[] = [
  { id: 'compact', label: 'Compact', description: 'Tighter table & queue rows' },
  { id: 'standard', label: 'Standard', description: 'Balanced enterprise spacing' },
  { id: 'comfortable', label: 'Comfortable', description: 'Extra breathing room' },
];

const PREVIEW_STYLE_MAP: Record<
  CorporateThemeCombo,
  {
    sidebarShell: string;
    sidebarBorder: string;
    sidebarActive: string;
    sidebarMuted: string;
    bannerShell: string;
    bannerSalutation: string;
    bannerSubtext: string;
    kpiAccent: string;
  }
> = {
  executive_navy: {
    sidebarShell: 'bg-[#0F172A] text-slate-100',
    sidebarBorder: 'border-slate-800',
    sidebarActive: 'bg-[#1E3A8A] text-white',
    sidebarMuted: 'text-slate-300',
    bannerShell: 'border-[#1E293B] bg-[#0F172A] text-white',
    bannerSalutation: 'text-sky-300',
    bannerSubtext: 'text-slate-300',
    kpiAccent: 'border-t-2 border-t-[#1E3A8A] dark:border-t-sky-400',
  },
  corporate_charcoal: {
    sidebarShell: 'bg-[#1A1F26] text-slate-100',
    sidebarBorder: 'border-[#2C3440]',
    sidebarActive: 'bg-[#2B547E] text-white',
    sidebarMuted: 'text-slate-300',
    bannerShell: 'border-[#2C3440] bg-[#1F242D] text-white',
    bannerSalutation: 'text-[#93C5FD]',
    bannerSubtext: 'text-slate-300',
    kpiAccent: 'border-t-2 border-t-[#3B6E9C] dark:border-t-[#60A5FA]',
  },
  boardroom_indigo: {
    sidebarShell: 'bg-[#151A38] text-slate-100',
    sidebarBorder: 'border-[#262E5C]',
    sidebarActive: 'bg-[#3730A3] text-white',
    sidebarMuted: 'text-indigo-200/80',
    bannerShell: 'border-[#2B336B] bg-[#1E244D] text-white',
    bannerSalutation: 'text-indigo-200',
    bannerSubtext: 'text-indigo-100/85',
    kpiAccent: 'border-t-2 border-t-[#3730A3] dark:border-t-indigo-400',
  },
  enterprise_forest: {
    sidebarShell: 'bg-[#11241F] text-slate-100',
    sidebarBorder: 'border-[#1E3B34]',
    sidebarActive: 'bg-[#1F5C4E] text-white',
    sidebarMuted: 'text-emerald-200/80',
    bannerShell: 'border-[#23433B] bg-[#152E28] text-white',
    bannerSalutation: 'text-emerald-200',
    bannerSubtext: 'text-emerald-100/85',
    kpiAccent: 'border-t-2 border-t-[#1F5C4E] dark:border-t-emerald-400',
  },
};

const PALETTE_ACTION_STYLES: Record<
  CorporateThemeCombo,
  {
    solidButton: string;
    activeBadge: string;
    activeDot: string;
    previewBadge: string;
    previewButton: string;
    cardActiveRing: string;
    cardPreviewRing: string;
    sampleHoverBorder: string;
    iconAccent: string;
  }
> = {
  executive_navy: {
    solidButton:
      'bg-[#0F172A] text-white hover:bg-[#1E293B] focus-visible:outline-[#0F172A] dark:bg-[#1E3A8A] dark:text-white dark:hover:bg-[#1D4ED8] dark:focus-visible:outline-sky-400',
    activeBadge:
      'border-[#BFDBFE] bg-[#EFF6FF] text-[#0F172A] dark:border-sky-700/80 dark:bg-sky-950/70 dark:text-sky-200',
    activeDot: 'bg-[#0F172A] dark:bg-sky-400',
    previewBadge:
      'border-[#93C5FD] bg-[#EFF6FF] text-[#1E3A8A] dark:border-sky-700/70 dark:bg-sky-950/60 dark:text-sky-200',
    previewButton:
      'border-[#93C5FD] bg-[#EFF6FF] text-[#0F172A] dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200',
    cardActiveRing:
      'border-[#0F172A] ring-1 ring-[#0F172A]/25 dark:border-sky-400 dark:ring-sky-400/35',
    cardPreviewRing:
      'border-[#1E3A8A]/70 ring-1 ring-[#1E3A8A]/20 dark:border-sky-500/80 dark:ring-sky-500/30',
    sampleHoverBorder:
      'hover:border-[#1E3A8A]/70 focus-visible:outline-[#1E3A8A] dark:hover:border-sky-400/70 dark:focus-visible:outline-sky-400',
    iconAccent: 'text-[#1E3A8A] dark:text-sky-400',
  },
  corporate_charcoal: {
    solidButton:
      'bg-[#2B547E] text-white hover:bg-[#1F3F60] focus-visible:outline-[#2B547E] dark:bg-[#3B6E9C] dark:text-white dark:hover:bg-[#2B547E] dark:focus-visible:outline-[#60A5FA]',
    activeBadge:
      'border-[#B3C8DE] bg-[#EEF4FA] text-[#1F3F60] dark:border-[#4A7FB0] dark:bg-[#182635] dark:text-[#BAE6FD]',
    activeDot: 'bg-[#2B547E] dark:bg-[#60A5FA]',
    previewBadge:
      'border-[#B3C8DE] bg-[#EEF4FA] text-[#2B547E] dark:border-[#4A7FB0]/80 dark:bg-[#182635]/80 dark:text-[#BAE6FD]',
    previewButton:
      'border-[#93B4D4] bg-[#EEF4FA] text-[#1F3F60] dark:border-[#4A7FB0] dark:bg-[#182635] dark:text-[#BAE6FD]',
    cardActiveRing:
      'border-[#2B547E] ring-1 ring-[#2B547E]/25 dark:border-[#60A5FA] dark:ring-[#60A5FA]/35',
    cardPreviewRing:
      'border-[#3B6E9C]/75 ring-1 ring-[#3B6E9C]/25 dark:border-[#60A5FA]/75 dark:ring-[#60A5FA]/30',
    sampleHoverBorder:
      'hover:border-[#3B6E9C] focus-visible:outline-[#2B547E] dark:hover:border-[#60A5FA] dark:focus-visible:outline-[#60A5FA]',
    iconAccent: 'text-[#2B547E] dark:text-[#60A5FA]',
  },
  boardroom_indigo: {
    solidButton:
      'bg-[#3730A3] text-white hover:bg-[#312E81] focus-visible:outline-[#3730A3] dark:bg-[#4338CA] dark:text-white dark:hover:bg-[#4F46E5] dark:focus-visible:outline-indigo-400',
    activeBadge:
      'border-[#C7D2FE] bg-[#EEF2FF] text-[#312E81] dark:border-indigo-700/80 dark:bg-indigo-950/70 dark:text-indigo-200',
    activeDot: 'bg-[#3730A3] dark:bg-indigo-400',
    previewBadge:
      'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3] dark:border-indigo-700/80 dark:bg-indigo-950/60 dark:text-indigo-200',
    previewButton:
      'border-[#A5B4FC] bg-[#EEF2FF] text-[#312E81] dark:border-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-200',
    cardActiveRing:
      'border-[#3730A3] ring-1 ring-[#3730A3]/25 dark:border-indigo-400 dark:ring-indigo-400/35',
    cardPreviewRing:
      'border-[#4338CA]/75 ring-1 ring-[#4338CA]/25 dark:border-indigo-500/80 dark:ring-indigo-500/30',
    sampleHoverBorder:
      'hover:border-[#4338CA] focus-visible:outline-[#3730A3] dark:hover:border-indigo-400 dark:focus-visible:outline-indigo-400',
    iconAccent: 'text-[#3730A3] dark:text-indigo-400',
  },
  enterprise_forest: {
    solidButton:
      'bg-[#1F5C4E] text-white hover:bg-[#16453A] focus-visible:outline-[#1F5C4E] dark:bg-[#1F5C4E] dark:text-white dark:hover:bg-[#26705F] dark:focus-visible:outline-emerald-400',
    activeBadge:
      'border-[#A7D3C7] bg-[#ECF5F2] text-[#154238] dark:border-emerald-700/80 dark:bg-emerald-950/70 dark:text-emerald-200',
    activeDot: 'bg-[#1F5C4E] dark:bg-emerald-400',
    previewBadge:
      'border-[#A7D3C7] bg-[#ECF5F2] text-[#1F5C4E] dark:border-emerald-700/80 dark:bg-emerald-950/60 dark:text-emerald-200',
    previewButton:
      'border-[#8FC6B7] bg-[#ECF5F2] text-[#154238] dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200',
    cardActiveRing:
      'border-[#1F5C4E] ring-1 ring-[#1F5C4E]/25 dark:border-emerald-400 dark:ring-emerald-400/35',
    cardPreviewRing:
      'border-[#1F5C4E]/75 ring-1 ring-[#1F5C4E]/20 dark:border-emerald-500/80 dark:ring-emerald-500/30',
    sampleHoverBorder:
      'hover:border-[#1F5C4E] focus-visible:outline-[#1F5C4E] dark:hover:border-emerald-400 dark:focus-visible:outline-emerald-400',
    iconAccent: 'text-[#1F5C4E] dark:text-emerald-400',
  },
};

export function ThemesIdentityPanel({
  currentUser,
  activeRole,
  themePreference,
  isDarkMode,
  preferences,
  vaultUsedPercent,
  activeFontLabel,
  onSetThemePreference,
  onUpdatePreferences,
  onNotify,
}: ThemesIdentityPanelProps) {
  const activeCorporateTheme = normalizeCorporateThemeCombo(preferences.corporateTheme);

  const [studioTab, setStudioTab] = useState<AppearanceStudioTab>('predefined');
  const [categoryFilter, setCategoryFilter] = useState<AppearanceFilterId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewThemeId, setPreviewThemeId] = useState<CorporateThemeCombo>(activeCorporateTheme);
  const [studioDraftComboId, setStudioDraftComboId] =
    useState<CorporateThemeCombo>(activeCorporateTheme);

  useEffect(() => {
    setPreviewThemeId(activeCorporateTheme);
    setStudioDraftComboId(activeCorporateTheme);
  }, [activeCorporateTheme]);

  const activeCatalogSource =
    studioTab === 'community' ? COMMUNITY_PALETTE_CARDS : PREDEFINED_THEME_CARDS;

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeCatalogSource.filter((card) => {
      if (categoryFilter !== 'all' && !card.filterCategories.includes(categoryFilter)) {
        return false;
      }
      if (!q) return true;
      const meta = CORPORATE_THEME_COMBOS.find((c) => c.id === card.targetComboId);
      return (
        card.title.toLowerCase().includes(q) ||
        card.categoryLabel.toLowerCase().includes(q) ||
        card.description.toLowerCase().includes(q) ||
        (card.sourceNote?.toLowerCase().includes(q) ?? false) ||
        (meta?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeCatalogSource, categoryFilter, searchQuery]);

  const filterCounts = useMemo(() => {
    const counts: Record<AppearanceFilterId, number> = {
      all: activeCatalogSource.length,
      corporate_tech: 0,
      executive_slate: 0,
      dynamic_warm: 0,
      sustainability: 0,
      high_contrast: 0,
    };
    for (const card of activeCatalogSource) {
      for (const cat of card.filterCategories) {
        counts[cat] += 1;
      }
    }
    return counts;
  }, [activeCatalogSource]);

  const activeComboMeta: CorporateThemeOptionMeta = useMemo(
    () =>
      CORPORATE_THEME_COMBOS.find((c) => c.id === activeCorporateTheme) ?? CORPORATE_THEME_COMBOS[0],
    [activeCorporateTheme],
  );

  const previewCombo: CorporateThemeOptionMeta = useMemo(
    () =>
      CORPORATE_THEME_COMBOS.find((c) => c.id === previewThemeId) ?? CORPORATE_THEME_COMBOS[0],
    [previewThemeId],
  );

  const studioDraftCombo: CorporateThemeOptionMeta = useMemo(
    () =>
      CORPORATE_THEME_COMBOS.find((c) => c.id === studioDraftComboId) ?? CORPORATE_THEME_COMBOS[0],
    [studioDraftComboId],
  );

  const previewStyles = PREVIEW_STYLE_MAP[previewCombo.id] ?? PREVIEW_STYLE_MAP.executive_navy;
  const firstName = useMemo(() => {
    const clean = (currentUser.name || 'Executive User').trim();
    return clean.split(/\s+/)[0] || clean;
  }, [currentUser.name]);

  const handleApplyCombo = (comboId: CorporateThemeCombo, labelOverride?: string) => {
    const meta =
      CORPORATE_THEME_COMBOS.find((c) => c.id === comboId) ?? CORPORATE_THEME_COMBOS[0];
    setPreviewThemeId(comboId);
    setStudioDraftComboId(comboId);
    onUpdatePreferences(
      { corporateTheme: comboId },
      `${labelOverride || meta.shortLabel} applied`,
    );
  };

  return (
    <section
      id="settings-section-appearance"
      aria-label="Workspace Appearance and Themes"
      className="min-w-0 space-y-4 sm:space-y-5"
    >
      {/* Top Workspace Appearance Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-col gap-3.5 border-b border-slate-100 pb-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-[#0F172A] text-white dark:border-indigo-500/40 dark:bg-indigo-600">
              <Palette className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">
                  Workspace Appearance
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold ${PALETTE_ACTION_STYLES[activeCorporateTheme].activeBadge}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${PALETTE_ACTION_STYLES[activeCorporateTheme].activeDot}`}
                  />
                  <span>Active: {activeComboMeta.name}</span>
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Customize the front-page greeting banner, navigation menu, and operational card accents across light and dark modes while keeping the page background steady and text legible.
              </p>
            </div>
          </div>

          {/* Light / Dark / System Mode Switcher */}
          <div
            role="tablist"
            aria-label="Color Mode Tabs"
            className="grid w-full shrink-0 grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-950 lg:w-auto"
          >
            {MODE_TABS.map((mode) => {
              const Icon = mode.icon;
              const active = themePreference === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onSetThemePreference(mode.id);
                    onNotify?.('Success!', `${mode.label} applied`, 'success', true);
                  }}
                  className={`inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                    active
                      ? 'bg-[#0F172A] text-white shadow-xs dark:bg-indigo-600 dark:text-white'
                      : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden truncate sm:inline">{mode.label}</span>
                  <span className="truncate sm:hidden">{mode.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Studio Mode Tabs: Predefined Themes / Community Palettes / Custom Palette Studio */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Appearance Categories"
            className="flex flex-wrap items-center gap-1.5"
          >
            {STUDIO_TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = studioTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setStudioTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-2xs dark:border-indigo-500 dark:bg-indigo-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {activeCorporateTheme !== 'executive_navy' && (
            <button
              type="button"
              onClick={() => handleApplyCombo('executive_navy', 'Executive Navy & Ice Slate')}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset to Default</span>
            </button>
          )}
        </div>

        {/* Filter Pills & Search Input (Shown for Predefined Themes & Community Palettes) */}
        {studioTab !== 'custom' && (
          <div className="mt-3.5 flex flex-col gap-3 border-t border-slate-100 pt-3.5 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Theme Category Filters"
              className="flex flex-wrap items-center gap-1.5"
            >
              {APPEARANCE_FILTERS.map((filter) => {
                const isSelected = categoryFilter === filter.id;
                const count = filterCounts[filter.id];
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setCategoryFilter(filter.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      isSelected
                        ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-indigo-500 dark:bg-indigo-600'
                        : 'border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{filter.label}</span>
                    <span
                      className={`rounded px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full min-w-0 lg:w-64">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search NexOps themes..."
                aria-label="Search corporate themes"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-8 pl-8 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear theme search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Split Workspace: Left Multi-Column Cards / Studio + Right-Side Live Preview Panel */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_328px] 2xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left/Main Area */}
        <div className="min-w-0 space-y-4">
          {studioTab === 'custom' ? (
            <div className="nexops-theme-preview-card rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                <div className="min-w-0">
                  <span className="inline-block rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold tracking-wide text-indigo-700 uppercase dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                    Custom Palette Studio
                  </span>
                  <h3 className="mt-1.5 font-display text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
                    Banner, Menu &amp; Card Combination Builder
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Select any verified corporate palette below to inspect how the greeting banner, sidebar menu, and content cards pair in real time without changing page background or text colors.
                  </p>
                </div>

                {studioDraftCombo.id === activeCorporateTheme ? (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase ${PALETTE_ACTION_STYLES[studioDraftCombo.id].activeBadge}`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Active Palette</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleApplyCombo(studioDraftCombo.id, studioDraftCombo.shortLabel)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 ${PALETTE_ACTION_STYLES[studioDraftCombo.id].solidButton}`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Apply Theme</span>
                  </button>
                )}
              </div>

              {/* Palette Selector Tiles */}
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {CORPORATE_THEME_COMBOS.map((combo) => {
                  const isDraft = studioDraftComboId === combo.id;
                  const isApplied = activeCorporateTheme === combo.id;
                  return (
                    <button
                      key={`studio-${combo.id}`}
                      type="button"
                      onClick={() => {
                        setStudioDraftComboId(combo.id);
                        setPreviewThemeId(combo.id);
                      }}
                      className={`nexops-theme-preview-card flex min-w-0 flex-col rounded-xl border p-3 text-left transition-[border-color,background-color] ${
                        isDraft
                          ? `${PALETTE_ACTION_STYLES[combo.id].cardActiveRing} bg-slate-50/90 dark:bg-slate-900/90`
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {combo.name}
                        </span>
                        {isApplied && (
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${PALETTE_ACTION_STYLES[combo.id].activeBadge}`}
                          >
                            APPLIED
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5 grid w-full grid-cols-4 gap-1.5">
                        <div className="rounded border border-slate-200/80 p-1 text-center dark:border-slate-700/80">
                          <span
                            className="mx-auto block h-4 w-full rounded-xs"
                            style={{ backgroundColor: combo.bannerHex }}
                          />
                          <span className="mt-1 block text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                            Banner
                          </span>
                        </div>
                        <div className="rounded border border-slate-200/80 p-1 text-center dark:border-slate-700/80">
                          <span
                            className="mx-auto block h-4 w-full rounded-xs"
                            style={{ backgroundColor: combo.menuHex }}
                          />
                          <span className="mt-1 block text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                            Menu
                          </span>
                        </div>
                        <div className="rounded border border-slate-200/80 p-1 text-center dark:border-slate-700/80">
                          <span
                            className="mx-auto block h-4 w-full rounded-xs border border-slate-300 dark:border-slate-600"
                            style={{
                              backgroundColor: isDarkMode
                                ? combo.surfaceDarkHex
                                : combo.surfaceLightHex,
                            }}
                          />
                          <span className="mt-1 block text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                            Cards
                          </span>
                        </div>
                        <div className="rounded border border-slate-200/80 p-1 text-center dark:border-slate-700/80">
                          <span
                            className="mx-auto block h-4 w-full rounded-xs"
                            style={{ backgroundColor: combo.accentHex }}
                          />
                          <span className="mt-1 block text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                            Accent
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Surface Sample & Lock Check */}
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Selected Studio Combination: {studioDraftCombo.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Main workspace canvas remains steady; text colors stay locked for crisp contrast.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyCombo(studioDraftCombo.id, studioDraftCombo.shortLabel)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 ${PALETTE_ACTION_STYLES[studioDraftCombo.id].solidButton}`}
                  >
                    {studioDraftCombo.id === activeCorporateTheme ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Active Palette</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Apply Theme</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : filteredCards.length === 0 ? (
            <div className="nexops-theme-preview-card flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
              <Palette className="h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                No NexOps themes match the current filter
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Clear your search or reset the category pill to view all corporate themes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Show All Themes</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {filteredCards.map((card) => {
                const combo =
                  CORPORATE_THEME_COMBOS.find((c) => c.id === card.targetComboId) ??
                  CORPORATE_THEME_COMBOS[0];
                const isActive = activeCorporateTheme === combo.id;
                const isPreviewing = previewThemeId === combo.id;
                const miniCardClass = isDarkMode ? combo.cardDarkClass : combo.cardLightClass;
                const cardTokens = PALETTE_ACTION_STYLES[combo.id];

                return (
                  <article
                    key={card.uid}
                    className={`nexops-theme-preview-card flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border transition-[border-color,box-shadow] ${
                      isActive
                        ? `${cardTokens.cardActiveRing} bg-white shadow-sm dark:bg-slate-900`
                        : isPreviewing
                          ? `${cardTokens.cardPreviewRing} bg-white shadow-xs dark:bg-slate-900`
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                    }`}
                  >
                    <div>
                      {/* Top Color Accent Strip */}
                      <div className="flex h-1.5 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <div className={`w-2/5 ${combo.bannerSwatchClass}`} />
                        <div className={`w-1/4 ${combo.menuHighlightClass}`} />
                        <div className={`w-1/5 ${combo.accentBarClass}`} />
                        <div
                          className="w-[15%]"
                          style={{
                            backgroundColor: isDarkMode
                              ? combo.surfaceDarkHex
                              : combo.surfaceLightHex,
                          }}
                        />
                      </div>

                      <div className="p-3.5 sm:p-4">
                        {/* Category Tag + APPLIED Badge */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-block rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-600 uppercase dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {card.categoryLabel}
                              </span>
                              {card.sourceNote && (
                                <span className="inline-block rounded border border-indigo-200 bg-indigo-50/70 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-900/60 dark:bg-indigo-950/60 dark:text-indigo-300">
                                  {card.sourceNote}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1.5 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                              {card.title}
                            </h3>
                          </div>

                          {isActive ? (
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${cardTokens.activeBadge}`}
                            >
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              <span>APPLIED</span>
                            </span>
                          ) : isPreviewing ? (
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${cardTokens.previewBadge}`}
                            >
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              <span>PREVIEW</span>
                            </span>
                          ) : null}
                        </div>

                        {/* Short Description */}
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {card.description}
                        </p>

                        {/* Color Swatches */}
                        <div className="mt-3 flex flex-wrap items-center gap-2.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            <span
                              className="h-3 w-3 rounded-xs border border-black/15"
                              style={{ backgroundColor: combo.bannerHex }}
                            />
                            <span>Banner</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            <span
                              className="h-3 w-3 rounded-xs border border-black/15"
                              style={{ backgroundColor: combo.menuHex }}
                            />
                            <span>Menu</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            <span
                              className="h-3 w-3 rounded-xs border border-slate-300 dark:border-slate-600"
                              style={{
                                backgroundColor: isDarkMode
                                  ? combo.surfaceDarkHex
                                  : combo.surfaceLightHex,
                              }}
                            />
                            <span>Cards</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            <span
                              className="h-3 w-3 rounded-xs border border-black/10"
                              style={{ backgroundColor: combo.accentHex }}
                            />
                            <span>Accent</span>
                          </span>
                        </div>

                        {/* "Surface Sample" Preview Bar */}
                        <button
                          type="button"
                          onClick={() => setPreviewThemeId(combo.id)}
                          aria-label={`Preview ${card.title} surface sample`}
                          className={`mt-3 block w-full rounded-lg border border-slate-200 bg-[#F8FAFC] p-2 text-left transition-colors focus-visible:outline-2 dark:border-slate-700/90 dark:bg-[#020617] ${cardTokens.sampleHoverBorder}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                              Surface Sample
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {isDarkMode ? combo.surfaceDarkHex : combo.surfaceLightHex}
                            </span>
                          </div>
                          <div className="mt-1.5 flex h-9 w-full overflow-hidden rounded-md border border-slate-200/80 dark:border-slate-700/80">
                            <div
                              className={`flex w-10 shrink-0 flex-col justify-center gap-1 px-1.5 ${PREVIEW_STYLE_MAP[combo.id].sidebarShell}`}
                            >
                              <span
                                className={`h-1.5 w-full rounded-xs ${combo.menuHighlightClass}`}
                              />
                              <span className="h-1 w-4/5 rounded-xs bg-white/25" />
                            </div>
                            <div
                              className={`flex w-20 shrink-0 items-center justify-center px-2 ${combo.bannerSwatchClass}`}
                            >
                              <span className="truncate text-[9px] font-bold text-white">
                                Greeting
                              </span>
                            </div>
                            <div
                              className={`flex min-w-0 flex-1 items-center justify-between border-l px-2 ${miniCardClass}`}
                            >
                              <span className="truncate text-[10px] font-bold text-slate-900 dark:text-slate-100">
                                Card Surface
                              </span>
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${combo.accentBarClass}`}
                              />
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Action Footer: Preview & Apply Theme / Active Palette */}
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <button
                        type="button"
                        onClick={() => setPreviewThemeId(combo.id)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                          isPreviewing
                            ? cardTokens.previewButton
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isPreviewing ? 'Previewing' : 'Preview'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleApplyCombo(combo.id, card.title)}
                        aria-pressed={isActive}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 ${cardTokens.solidButton} ${
                          isActive ? 'shadow-2xs ring-1 ring-black/15 dark:ring-white/20' : ''
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Active Palette</span>
                          </>
                        ) : (
                          <span>Apply Theme</span>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Interface Density Control Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers
                  className="h-4 w-4 text-slate-600 dark:text-slate-300"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Workspace Interface Density
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Controls row padding across queues, tables, and operational lists
                  </p>
                </div>
              </div>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 capitalize dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Active: {preferences.density}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {DENSITY_OPTIONS.map((opt) => {
                const active = preferences.density === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdatePreferences(
                        { density: opt.id },
                        `Interface density set to ${opt.label}`,
                      )
                    }
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-indigo-500 dark:bg-indigo-600'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="block text-xs font-bold">{opt.label}</span>
                    <span
                      className={`mt-0.5 block text-[11px] ${
                        active
                          ? 'text-slate-200 dark:text-indigo-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right-Side Live Preview Panel */}
        <aside
          aria-label="Live Preview"
          className="nexops-theme-preview-card w-full min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 xl:sticky xl:top-20"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Sparkles
                  className={`h-3.5 w-3.5 shrink-0 ${PALETTE_ACTION_STYLES[previewCombo.id].iconAccent}`}
                  aria-hidden="true"
                />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Live Preview
                </h3>
              </div>
              <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {previewCombo.name} · {isDarkMode ? 'Dark Mode' : 'Light Mode'}
              </p>
            </div>

            {previewCombo.id === activeCorporateTheme ? (
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold tracking-wider uppercase ${PALETTE_ACTION_STYLES[previewCombo.id].activeBadge}`}
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>APPLIED</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => handleApplyCombo(previewCombo.id, previewCombo.shortLabel)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 ${PALETTE_ACTION_STYLES[previewCombo.id].solidButton}`}
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                <span>Apply Theme</span>
              </button>
            )}
          </div>

          {/* Interactive Workspace Mockup Frame (Steady Main Canvas) */}
          <div
            className={`mt-3.5 overflow-hidden rounded-xl border ${
              isDarkMode
                ? 'border-slate-800 bg-[#020617]'
                : 'border-slate-200 bg-[#F8FAFC]'
            }`}
          >
            {/* Mock Top Indicator Strip */}
            <div
              className={`flex items-center justify-between border-b px-2.5 py-1.5 text-[10px] font-semibold ${
                isDarkMode
                  ? 'border-slate-800 bg-slate-900/90 text-slate-300'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <span className="truncate font-bold text-slate-900 dark:text-slate-100">
                NexOps Enterprise Hub
              </span>
              <span className="shrink-0 font-mono text-[9px] text-slate-500 dark:text-slate-400">
                Steady Canvas
              </span>
            </div>

            {/* Mock Sidebar + Dashboard Greeting + Cards */}
            <div className="flex min-h-[220px] min-w-0">
              {/* Mock Sidebar */}
              <div
                className={`flex w-[92px] shrink-0 flex-col justify-between border-r p-2 ${previewStyles.sidebarShell} ${previewStyles.sidebarBorder}`}
              >
                <div className="space-y-1">
                  <div className="mb-1.5 flex items-center gap-1 px-1">
                    <span className="h-2 w-2 rounded-xs bg-white/80" />
                    <span className="truncate text-[9px] font-bold tracking-wide text-white/90">
                      Modules
                    </span>
                  </div>
                  <div
                    className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[9px] font-semibold ${previewStyles.sidebarActive}`}
                  >
                    <LayoutDashboard className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">KPIs</span>
                  </div>
                  <div
                    className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[9px] font-medium ${previewStyles.sidebarMuted}`}
                  >
                    <ShieldCheck className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">Queue</span>
                  </div>
                  <div
                    className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[9px] font-medium ${previewStyles.sidebarMuted}`}
                  >
                    <Lock className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">Vault</span>
                  </div>
                </div>
                <div className="truncate border-t border-white/10 pt-1.5 text-[8px] font-semibold text-white/75">
                  {activeRole}
                </div>
              </div>

              {/* Mock Front-Page Workspace Content */}
              <div className="min-w-0 flex-1 space-y-2 p-2.5">
                {/* Front-Page Name / Greeting Banner */}
                <div className={`rounded-lg border p-2.5 ${previewStyles.bannerShell}`}>
                  <p className={`text-[9px] font-bold uppercase ${previewStyles.bannerSalutation}`}>
                    Executive Workspace
                  </p>
                  <p className="mt-0.5 truncate text-xs font-bold text-white">
                    Welcome, {firstName}
                  </p>
                  <p className={`mt-0.5 truncate text-[9px] ${previewStyles.bannerSubtext}`}>
                    {currentUser.department} · {activeRole}
                  </p>
                </div>

                {/* Operational KPI Cards */}
                <div className="grid grid-cols-2 gap-2">
                  <div
                    className={`nexops-theme-preview-card min-w-0 rounded-lg border p-2 ${
                      isDarkMode ? previewCombo.cardDarkClass : previewCombo.cardLightClass
                    } ${previewStyles.kpiAccent}`}
                  >
                    <span className="block truncate text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                      SLA Status
                    </span>
                    <span className="mt-0.5 block text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      Compliant
                    </span>
                  </div>

                  <div
                    className={`nexops-theme-preview-card min-w-0 rounded-lg border p-2 ${
                      isDarkMode ? previewCombo.cardDarkClass : previewCombo.cardLightClass
                    } ${previewStyles.kpiAccent}`}
                  >
                    <span className="block truncate text-[9px] font-semibold text-slate-500 dark:text-slate-400">
                      Vault Usage
                    </span>
                    <span className="mt-0.5 block text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {vaultUsedPercent.toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Operational Governance Row Card */}
                <div
                  className={`nexops-theme-preview-card flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                    isDarkMode ? previewCombo.cardDarkClass : previewCombo.cardLightClass
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-bold text-slate-900 dark:text-slate-100">
                      Governance &amp; Approvals
                    </p>
                    <p className="truncate text-[9px] text-slate-500 dark:text-slate-400">
                      Text colors stay fixed &amp; legible
                    </p>
                  </div>
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                </div>
              </div>
            </div>
          </div>

          {/* Identity & Contrast Guarantee Checklist */}
          <dl className="mt-3.5 space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-[11px] dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Page Background</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                Steady ({isDarkMode ? '#020617' : '#F8FAFC'})
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Text Legibility</dt>
              <dd className="font-semibold text-emerald-700 dark:text-emerald-400">
                Locked High-Contrast
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Typography</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                {activeFontLabel} · {preferences.textScale}%
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Styled Elements</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                Banner, Menu &amp; Cards
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </section>
  );
}
