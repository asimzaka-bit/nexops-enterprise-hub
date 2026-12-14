import {
  Activity,
  BellOff,
  BookOpenCheck,
  Briefcase,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  Car,
  ClipboardCheck,
  FileSpreadsheet,
  FolderKanban,
  FolderLock,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Network,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Timer,
  Users,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import {
  CompanyBrandingConfig,
  CorporateThemeCombo,
  NavSection,
  Role,
  TeamMember,
  WorkspaceToolType,
} from '../types/nexops';
import type { ViewportInfo } from '../hooks/useViewport';
import {
  GmailColorIcon,
  GoogleDocsColorIcon,
  GoogleFormsColorIcon,
  GoogleSheetsColorIcon,
} from './GoogleWorkspaceIcons';
import {
  formatOooWindow,
  isMemberOutOfOfficeActive,
  isSuperAdminEmail,
} from '../utils/storage';
import { NexOpsLogo } from './NexOpsLogo';
import { UserAvatar } from './UserAvatar';

interface SidebarProps {
  branding: CompanyBrandingConfig;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  activeWorkspaceTool: WorkspaceToolType;
  onSelectWorkspaceTool: (tool: WorkspaceToolType) => void;
  activeRole: Role;
  currentUser: TeamMember;
  pendingQueueCount: number;
  activeProjectsCount?: number;
  assetAlertsCount?: number;
  pendingSopsCount?: number;
  vaultCount?: number;
  pendingLeavesCount?: number;
  pendingTripsCount?: number;
  openActionItemsCount?: number;
  upcomingCalendarCount?: number;
  unreadCommsCount?: number;
  workspaceLinksCount?: number;
  pendingUsersCount?: number;
  pendingEditorChangesCount?: number;
  focusSnoozedCount?: number;
  slaBreachedCount?: number;
  oooActiveCount?: number;
  bottleneckCount?: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  teamChatEnabled?: boolean;
  corporateTheme?: CorporateThemeCombo;
  viewport?: ViewportInfo;
}

const SIDEBAR_THEME_MAP: Record<
  CorporateThemeCombo,
  {
    shell: string;
    border: string;
    subDivider: string;
    activeItem: string;
    activeBadge: string;
    hoverItem: string;
    collapsedDot: string;
    tooltipBox: string;
    tooltipBadge: string;
    subActive: string;
    subHover: string;
    footerCard: string;
    roleAccent: string;
  }
> = {
  executive_navy: {
    shell: 'bg-[#0F172A] text-slate-100',
    border: 'border-slate-800',
    subDivider: 'border-slate-800/80',
    activeItem: 'bg-[#1E3A8A] text-white ring-1 ring-sky-400/25',
    activeBadge: 'bg-sky-500/25 text-sky-100',
    hoverItem: 'text-slate-300 hover:bg-slate-800/85 hover:text-white',
    collapsedDot: 'bg-sky-400',
    tooltipBox: 'border-slate-700 bg-slate-900',
    tooltipBadge: 'bg-[#1E3A8A]',
    subActive: 'bg-slate-800 text-white font-semibold',
    subHover: 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200',
    footerCard: 'border-slate-800 bg-slate-800/60',
    roleAccent: 'text-sky-300',
  },
  corporate_charcoal: {
    shell: 'bg-[#1A1F26] text-slate-100',
    border: 'border-[#2C3440]',
    subDivider: 'border-[#2C3440]/85',
    activeItem: 'bg-[#2B547E] text-white ring-1 ring-sky-300/25',
    activeBadge: 'bg-sky-300/20 text-sky-100',
    hoverItem: 'text-slate-300 hover:bg-[#252C36] hover:text-white',
    collapsedDot: 'bg-[#60A5FA]',
    tooltipBox: 'border-[#334155] bg-[#1F242D]',
    tooltipBadge: 'bg-[#2B547E]',
    subActive: 'bg-[#252C36] text-white font-semibold',
    subHover: 'text-slate-400 hover:bg-[#252C36]/75 hover:text-slate-200',
    footerCard: 'border-[#2C3440] bg-[#232933]/80',
    roleAccent: 'text-[#93C5FD]',
  },
  boardroom_indigo: {
    shell: 'bg-[#151A38] text-slate-100',
    border: 'border-[#262E5C]',
    subDivider: 'border-[#262E5C]/85',
    activeItem: 'bg-[#3730A3] text-white ring-1 ring-indigo-300/30',
    activeBadge: 'bg-indigo-400/25 text-indigo-100',
    hoverItem: 'text-slate-300 hover:bg-[#1F2752] hover:text-white',
    collapsedDot: 'bg-indigo-300',
    tooltipBox: 'border-[#323A6E] bg-[#1E244D]',
    tooltipBadge: 'bg-[#3730A3]',
    subActive: 'bg-[#1F2752] text-white font-semibold',
    subHover: 'text-slate-400 hover:bg-[#1F2752]/75 hover:text-slate-200',
    footerCard: 'border-[#262E5C] bg-[#1D234A]/80',
    roleAccent: 'text-indigo-200',
  },
  enterprise_forest: {
    shell: 'bg-[#11241F] text-slate-100',
    border: 'border-[#1E3B34]',
    subDivider: 'border-[#1E3B34]/85',
    activeItem: 'bg-[#1F5C4E] text-white ring-1 ring-emerald-300/25',
    activeBadge: 'bg-emerald-300/20 text-emerald-100',
    hoverItem: 'text-slate-300 hover:bg-[#19332D] hover:text-white',
    collapsedDot: 'bg-emerald-300',
    tooltipBox: 'border-[#2B544A] bg-[#152E28]',
    tooltipBadge: 'bg-[#1F5C4E]',
    subActive: 'bg-[#19332D] text-white font-semibold',
    subHover: 'text-slate-400 hover:bg-[#19332D]/75 hover:text-slate-200',
    footerCard: 'border-[#1E3B34] bg-[#17302A]/80',
    roleAccent: 'text-emerald-200',
  },
};

const WORKSPACE_SUB_TOOLS: {
  id: WorkspaceToolType;
  label: string;
  renderIcon: (className?: string) => ReactNode;
}[] = [
  { id: 'gmail', label: 'Gmail', renderIcon: (cls) => <GmailColorIcon className={cls} /> },
  {
    id: 'docs',
    label: 'Google Docs',
    renderIcon: (cls) => <GoogleDocsColorIcon className={cls} />,
  },
  {
    id: 'sheets',
    label: 'Google Sheets',
    renderIcon: (cls) => <GoogleSheetsColorIcon className={cls} />,
  },
  {
    id: 'forms',
    label: 'Google Forms',
    renderIcon: (cls) => <GoogleFormsColorIcon className={cls} />,
  },
];

interface SidebarNavItem {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  adminNotice?: boolean;
}

export function Sidebar({
  branding,
  activeSection,
  onSelectSection,
  activeWorkspaceTool,
  onSelectWorkspaceTool,
  activeRole,
  currentUser,
  pendingQueueCount,
  activeProjectsCount,
  assetAlertsCount,
  pendingSopsCount,
  vaultCount,
  pendingLeavesCount,
  pendingTripsCount,
  openActionItemsCount,
  upcomingCalendarCount,
  unreadCommsCount,
  workspaceLinksCount,
  pendingUsersCount,
  pendingEditorChangesCount,
  focusSnoozedCount,
  slaBreachedCount,
  oooActiveCount,
  bottleneckCount,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  teamChatEnabled = true,
  corporateTheme = 'executive_navy',
  viewport,
}: SidebarProps) {
  const sidebarTheme = SIDEBAR_THEME_MAP[corporateTheme] ?? SIDEBAR_THEME_MAP.executive_navy;
  const showDesktopFixedSidebar = viewport ? viewport.isDesktop : true;
  const showDrawerMode = viewport ? !viewport.isDesktop : true;
  const isSuperAdmin =
    activeRole === 'Admin' && isSuperAdminEmail(currentUser.email);

  const coreNavItems: SidebarNavItem[] = [
    {
      id: 'dashboard',
      label: 'Executive KPIs',
      icon: LayoutDashboard,
    },
    {
      id: 'requests',
      label: 'Requests & Queue',
      icon: ClipboardCheck,
      badge: pendingQueueCount,
    },
    {
      id: 'projects',
      label: 'Projects & Clients',
      icon: FolderKanban,
      badge: activeProjectsCount,
    },
    {
      id: 'assets',
      label: 'Assets & Inventory',
      icon: Package,
      badge: assetAlertsCount,
    },
    {
      id: 'sops',
      label: 'SOP & Policy Vault',
      icon: BookOpenCheck,
      badge: pendingSopsCount,
    },
    {
      id: 'vault',
      label: 'Document Vault',
      icon: FolderLock,
      badge: vaultCount,
    },
    {
      id: 'leaves',
      label: 'Attendance & Leaves',
      icon: CalendarCheck2,
      badge: pendingLeavesCount,
    },
    {
      id: 'meetings',
      label: 'Meetings & MoM',
      icon: CalendarClock,
      badge: openActionItemsCount,
    },
    {
      id: 'calendar',
      label: 'Calendar',
      icon: CalendarDays,
      badge: upcomingCalendarCount,
    },
    {
      id: 'holiday_calendar',
      label: 'Holiday Calendar',
      icon: Calendar,
    },
    {
      id: 'our_people',
      label: 'Our People',
      icon: Users,
    },
    {
      id: 'trips',
      label: 'Trip Request',
      icon: Car,
      badge: pendingTripsCount,
    },
    {
      id: 'mailchat',
      label: teamChatEnabled ? 'Mail & Chat' : 'Enterprise Mail',
      icon: teamChatEnabled ? MessageSquare : Mail,
      badge: unreadCommsCount,
    },
  ];

  const opsIntelItems: SidebarNavItem[] = [
    {
      id: 'focus_mode',
      label: 'Focus Mode & Snooze',
      icon: BellOff,
      badge: focusSnoozedCount,
    },
    {
      id: 'org_chart',
      label: 'Visual Org Chart',
      icon: Network,
    },
    {
      id: 'sla_tracker',
      label: 'SLA & Deadlines',
      icon: Timer,
      badge: slaBreachedCount,
    },
    {
      id: 'ooo_coverage',
      label: 'OOO Coverage',
      icon: CalendarOff,
      badge: oooActiveCount,
    },
    ...(isSuperAdmin
      ? [
          {
            id: 'bottleneck_radar' as NavSection,
            label: 'Bottleneck Radar',
            icon: Activity,
            badge: bottleneckCount,
          },
        ]
      : []),
  ];

  const preferencesNavItems: SidebarNavItem[] = [
    {
      id: 'user_settings',
      label: 'Settings',
      icon: Settings,
    },
  ];

  const adminNavItems: SidebarNavItem[] = isSuperAdmin
    ? [
        {
          id: 'audit',
          label: 'Audit Trail',
          icon: FileSpreadsheet,
        },
        {
          id: 'settings',
          label: 'Admin Panel',
          icon: Users,
          badge: (pendingUsersCount ?? 0) + (pendingEditorChangesCount ?? 0),
        },
      ]
    : [];

  const handleNavigate = (section: NavSection) => {
    onSelectSection(section);
    onCloseMobile();
  };

  const handleNavigateWorkspaceTool = (tool: WorkspaceToolType) => {
    onSelectWorkspaceTool(tool);
    onSelectSection('workspace');
    onCloseMobile();
  };

  const renderNavButton = (item: SidebarNavItem, isCollapsed: boolean) => {
    const Icon = item.icon;
    const isActive = activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNavigate(item.id)}
        title={isCollapsed ? item.label : undefined}
        className={`group relative flex w-full items-center rounded-lg py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-400 ${
          isCollapsed ? 'justify-center px-0' : 'justify-between px-3'
        } ${
          isActive
            ? sidebarTheme.activeItem
            : sidebarTheme.hoverItem
        }`}
      >
        <span className={`flex items-center ${isCollapsed ? '' : 'gap-3 truncate'}`}>
          <Icon
            className={`h-4 w-4 shrink-0 ${
              isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
            }`}
            aria-hidden="true"
          />
          {!isCollapsed && (
            <span className="truncate whitespace-nowrap">{item.label}</span>
          )}
        </span>

        {!isCollapsed && typeof item.badge === 'number' && item.badge > 0 && (
          <span
            className={`ml-2 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
              isActive
                ? sidebarTheme.activeBadge
                : 'bg-slate-800/80 text-slate-300'
            }`}
          >
            {item.badge}
          </span>
        )}

        {isCollapsed && typeof item.badge === 'number' && item.badge > 0 && (
          <span className={`absolute top-1.5 right-2 h-2 w-2 rounded-full ${sidebarTheme.collapsedDot}`} />
        )}

        {!isCollapsed && item.adminNotice && (
          <ShieldAlert
            className="ml-2 h-3.5 w-3.5 shrink-0 text-slate-500"
            aria-label="Admin role required for edits"
          />
        )}

        {/* Hover Tooltip when Collapsed */}
        {isCollapsed && (
          <span
            role="tooltip"
            className={`pointer-events-none absolute left-full z-50 ml-3 hidden items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shadow-xl group-hover:flex ${sidebarTheme.tooltipBox}`}
          >
            <span>{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${sidebarTheme.tooltipBadge}`}>
                {item.badge}
              </span>
            )}
          </span>
        )}
      </button>
    );
  };

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className={`flex h-full flex-col transition-colors ${sidebarTheme.shell}`}>
      {/* Brand Lockup & Collapse Toggle */}
      <div
        className={`flex h-16 shrink-0 items-center border-b ${sidebarTheme.border} ${
          isCollapsed ? 'justify-center gap-1 px-2' : 'justify-between gap-2 px-3.5'
        }`}
      >
        {isCollapsed ? (
          <div
            className="flex shrink-0 items-center justify-center"
            title={branding.companyName}
          >
            <NexOpsLogo size={30} surface="dark" title={branding.companyName} />
          </div>
        ) : (
          <NexOpsLogo
            size={34}
            showWordmark
            layout="horizontal"
            surface="dark"
            title={branding.companyName}
            tagline={branding.tagline}
            className="min-w-0 flex-1"
          />
        )}

        <div className="flex shrink-0 items-center gap-1">
          {/* Desktop Collapse / Expand Toggle Button */}
          <button
            type="button"
            onClick={onToggleCollapse}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
            className={`hidden items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white lg:inline-flex ${
              isCollapsed ? 'h-7 w-7' : 'h-8 w-8'
            }`}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          {/* Mobile Drawer Close Button */}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Navigation Links */}
      <nav
        className={`flex-1 space-y-0.5 py-3.5 ${isCollapsed ? 'px-2 overflow-visible' : 'px-3 overflow-y-auto'}`}
        aria-label="Primary Sidebar Navigation"
      >
        {!isCollapsed && (
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-400">
            Workspace Modules
          </p>
        )}

        {coreNavItems.map((item) => renderNavButton(item, isCollapsed))}

        {/* Dedicated Operations Intelligence Group */}
        <div className={`mt-3 border-t pt-3 space-y-0.5 ${sidebarTheme.subDivider}`}>
          {!isCollapsed && (
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-400">
              Operations Intelligence
            </p>
          )}
          {opsIntelItems.map((item) => renderNavButton(item, isCollapsed))}
        </div>

        {/* Dedicated Unified Workspace Section (Gmail, Google Docs, Google Sheets, Google Forms) */}
        <div className={`mt-3 border-t pt-3 ${sidebarTheme.subDivider}`}>
          {!isCollapsed ? (
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-400">
              Google Workspace
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => handleNavigate('workspace')}
            title={isCollapsed ? 'Workspace' : undefined}
            className={`group relative flex w-full items-center rounded-lg py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-400 ${
              isCollapsed ? 'justify-center px-0' : 'justify-between px-3'
            } ${
              activeSection === 'workspace'
                ? sidebarTheme.activeItem
                : sidebarTheme.hoverItem
            }`}
          >
            <span className={`flex items-center ${isCollapsed ? '' : 'gap-3 truncate'}`}>
              <Briefcase
                className={`h-4 w-4 shrink-0 ${
                  activeSection === 'workspace'
                    ? 'text-white'
                    : 'text-slate-400 group-hover:text-slate-200'
                }`}
                aria-hidden="true"
              />
              {!isCollapsed && (
                <span className="truncate whitespace-nowrap">Workspace</span>
              )}
            </span>

            {!isCollapsed && typeof workspaceLinksCount === 'number' && workspaceLinksCount > 0 && (
              <span
                className={`ml-2 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                  activeSection === 'workspace'
                    ? sidebarTheme.activeBadge
                    : 'bg-slate-800/80 text-slate-300'
                }`}
              >
                {workspaceLinksCount}
              </span>
            )}

            {isCollapsed && (
              <span
                role="tooltip"
                className={`pointer-events-none absolute left-full z-50 ml-3 hidden rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shadow-xl group-hover:flex ${sidebarTheme.tooltipBox}`}
              >
                Workspace (Gmail, Docs, Sheets, Forms)
              </span>
            )}
          </button>

          {/* 4 Integrated Workspace Tools Sub-Items */}
          <div className={`mt-1 space-y-0.5 ${isCollapsed ? '' : 'pl-3'}`}>
            {WORKSPACE_SUB_TOOLS.map((tool) => {
              const isToolActive =
                activeSection === 'workspace' && activeWorkspaceTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => handleNavigateWorkspaceTool(tool.id)}
                  title={isCollapsed ? tool.label : undefined}
                  className={`group relative flex w-full items-center rounded-lg py-1.5 text-xs font-medium transition-colors ${
                    isCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
                  } ${
                    isToolActive
                      ? sidebarTheme.subActive
                      : sidebarTheme.subHover
                  }`}
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                    {tool.renderIcon('h-4 w-4')}
                  </span>
                  {!isCollapsed && <span className="truncate">{tool.label}</span>}

                  {isCollapsed && (
                    <span
                      role="tooltip"
                      className={`pointer-events-none absolute left-full z-50 ml-3 hidden rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap shadow-xl group-hover:flex ${sidebarTheme.tooltipBox}`}
                    >
                      {tool.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferences & Account Settings (Accessible to all roles on Desktop & Mobile Drawer) */}
        <div className={`mt-3 border-t pt-3 space-y-0.5 ${sidebarTheme.subDivider}`}>
          {!isCollapsed && (
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-400">
              Preferences
            </p>
          )}
          {preferencesNavItems.map((item) => renderNavButton(item, isCollapsed))}
        </div>

        {/* Super Admin Governance Section */}
        {adminNavItems.length > 0 && (
          <div className={`mt-3 border-t pt-3 space-y-0.5 ${sidebarTheme.subDivider}`}>
            {!isCollapsed && (
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-slate-400">
                Governance &amp; Admin
              </p>
            )}
            {adminNavItems.map((item) => renderNavButton(item, isCollapsed))}
          </div>
        )}
      </nav>

      {/* Active Role Summary Footer with Profile Avatar */}
      <div className={`border-t ${sidebarTheme.border} ${isCollapsed ? 'p-2.5' : 'p-4'}`}>
        {isCollapsed ? (
          <div className="group relative flex justify-center">
            <UserAvatar
              name={currentUser.name}
              avatarUrl={currentUser.avatarUrl}
              sizeClass="h-9 w-9"
              textClass="text-xs"
              roundedClass="rounded-lg"
              className="border-slate-700"
            />
            <span
              role="tooltip"
              className={`pointer-events-none absolute bottom-1 left-full z-50 ml-3 hidden rounded-lg border px-3 py-2 text-left text-xs text-white whitespace-nowrap shadow-xl group-hover:block ${sidebarTheme.tooltipBox}`}
            >
              <span className="block font-semibold">{currentUser.name}</span>
              <span className={`block text-[11px] ${sidebarTheme.roleAccent}`}>
                {currentUser.signOffTitle || activeRole}
              </span>
              <span className="block text-[10px] text-slate-400">{activeRole}</span>
            </span>
          </div>
        ) : (
          <div className={`rounded-lg border p-3 ${sidebarTheme.footerCard}`}>
            <div className="flex items-center gap-2.5">
              <UserAvatar
                name={currentUser.name}
                avatarUrl={currentUser.avatarUrl}
                sizeClass="h-9 w-9"
                textClass="text-xs"
                roundedClass="rounded-lg"
                className="border-slate-700"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-medium text-slate-400">Active Session</p>
                  <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {currentUser.employeeId}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs font-semibold text-white">
                  {currentUser.name}
                </p>
              </div>
            </div>
            <p className={`mt-2 truncate text-xs ${sidebarTheme.roleAccent}`}>
              {currentUser.signOffTitle || activeRole}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">{activeRole}</p>
            {isMemberOutOfOfficeActive(currentUser) && (
              <p className="mt-1.5 truncate rounded border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                OOO ({formatOooWindow(currentUser)})
                {currentUser.delegateApproverName ? ` · Cover: ${currentUser.delegateApproverName}` : ''}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Collapsible Sidebar (>= 1024px) */}
      {showDesktopFixedSidebar && (
        <aside
          className={`gpu-accelerated hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:border-r transition-all duration-200 ease-in-out ${sidebarTheme.border} ${
            collapsed ? 'lg:w-20' : 'lg:w-64'
          }`}
        >
          {renderSidebarContent(collapsed)}
        </aside>
      )}

      {/* Mobile & Tablet Slide-Over Drawer (< 1024px) */}
      {showDrawerMode && mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <aside className={`gpu-accelerated fixed inset-y-0 left-0 z-50 w-72 max-w-[calc(100vw-20px)] border-r shadow-xl ${sidebarTheme.border}`}>
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
