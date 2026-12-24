import {
  Briefcase,
  ClipboardList,
  FileText,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Table2,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import type { PdfWorkspaceMode } from '../utils/pdfStructureParser';
import {
  isActivePdfWorkspaceMode,
  PDF_WORKSPACE_MENU_REGISTRY,
  type PdfWorkspaceMenuEntry,
  type PdfWorkspaceMenuIconKey,
} from './pdfFormsRegistry';

interface PdfFormsSidebarProps {
  activeMode: PdfWorkspaceMode;
  onSelectMode: (mode: PdfWorkspaceMode) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileDrawerOpen: boolean;
  onOpenMobileDrawer: () => void;
  onCloseMobileDrawer: () => void;
  cvMatchedCount: number;
  cvTotalFields: number;
  extractedPageCount: number;
  tableRowCount: number;
  fileName: string;
  totalPages: number;
}

function renderEntryIcon(icon: PdfWorkspaceMenuIconKey, className = 'h-4 w-4') {
  switch (icon) {
    case 'cv':
      return <ClipboardList className={className} />;
    case 'text':
      return <FileText className={className} />;
    case 'table':
      return <Table2 className={className} />;
    case 'onboarding':
      return <UserPlus className={className} />;
    case 'client':
      return <Briefcase className={className} />;
    case 'invoice':
      return <Receipt className={className} />;
  }
}

export function PdfFormsSidebar({
  activeMode,
  onSelectMode,
  collapsed,
  onToggleCollapse,
  mobileDrawerOpen,
  onOpenMobileDrawer,
  onCloseMobileDrawer,
  cvMatchedCount,
  cvTotalFields,
  extractedPageCount,
  tableRowCount,
  fileName,
  totalPages,
}: PdfFormsSidebarProps) {
  const formEntries = PDF_WORKSPACE_MENU_REGISTRY.filter((item) => item.group === 'forms');
  const toolEntries = PDF_WORKSPACE_MENU_REGISTRY.filter((item) => item.group === 'tools');
  const upcomingEntries = PDF_WORKSPACE_MENU_REGISTRY.filter((item) => item.group === 'upcoming');
  const quickActiveEntries = [...formEntries, ...toolEntries];

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobileDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen, onCloseMobileDrawer]);

  const getBadgeText = (entry: PdfWorkspaceMenuEntry): string | null => {
    if (entry.status === 'coming_soon') return 'Soon';
    if (entry.id === 'cv_form' && cvMatchedCount > 0) {
      return `${cvMatchedCount}/${cvTotalFields}`;
    }
    if (entry.id === 'extract_text' && extractedPageCount > 0) {
      return `${extractedPageCount}p`;
    }
    if (entry.id === 'create_table' && tableRowCount > 0) {
      return `${tableRowCount}`;
    }
    return null;
  };

  const renderMenuContent = (isCollapsed: boolean, closeOnSelect: boolean) => {
    const renderEntryButton = (entry: PdfWorkspaceMenuEntry) => {
      const isComingSoon = entry.status === 'coming_soon';
      const isActive = !isComingSoon && activeMode === entry.id;
      const badge = getBadgeText(entry);
      const tooltipTitle = isComingSoon
        ? `${entry.label} — Coming Soon (${entry.description})`
        : `${entry.label} — ${entry.description}`;

      if (isCollapsed) {
        return (
          <button
            key={entry.id}
            type="button"
            disabled={isComingSoon}
            aria-disabled={isComingSoon || undefined}
            aria-current={isActive ? 'page' : undefined}
            title={tooltipTitle}
            onClick={() => {
              if (isComingSoon || !isActivePdfWorkspaceMode(entry.id)) return;
              onSelectMode(entry.id);
              if (closeOnSelect) onCloseMobileDrawer();
            }}
            className={`relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              isActive
                ? 'bg-[#0F172A] text-white shadow-xs dark:bg-indigo-600'
                : isComingSoon
                  ? 'cursor-not-allowed text-slate-300 dark:text-slate-600'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
            }`}
          >
            {renderEntryIcon(entry.icon, 'h-4 w-4')}
            {!isComingSoon && badge && (
              <span className="absolute -right-1 -top-1 rounded-full bg-emerald-600 px-1 text-[9px] font-bold leading-4 text-white">
                {badge}
              </span>
            )}
          </button>
        );
      }

      return (
        <button
          key={entry.id}
          type="button"
          disabled={isComingSoon}
          aria-disabled={isComingSoon || undefined}
          aria-current={isActive ? 'page' : undefined}
          title={tooltipTitle}
          onClick={() => {
            if (isComingSoon || !isActivePdfWorkspaceMode(entry.id)) return;
            onSelectMode(entry.id);
            if (closeOnSelect) onCloseMobileDrawer();
          }}
          className={`group flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
            isActive
              ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-xs dark:border-indigo-500 dark:bg-indigo-600'
              : isComingSoon
                ? 'cursor-not-allowed border-dashed border-slate-200 bg-slate-50/70 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500'
                : 'border-transparent bg-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-100 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/80'
          }`}
        >
          <span
            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              isActive
                ? 'bg-white/15 text-white'
                : isComingSoon
                  ? 'bg-slate-200/70 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                  : 'bg-[#0F172A]/8 text-[#0F172A] group-hover:bg-[#0F172A]/12 dark:bg-indigo-500/15 dark:text-indigo-300'
            }`}
          >
            {renderEntryIcon(entry.icon, 'h-4 w-4')}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <span className="truncate text-xs font-bold">{entry.label}</span>
              {badge && (
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                    isComingSoon
                      ? 'bg-slate-200/80 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      : isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {badge}
                </span>
              )}
            </div>
            <p
              className={`mt-0.5 line-clamp-2 text-[10.5px] leading-snug ${
                isActive
                  ? 'text-slate-200'
                  : isComingSoon
                    ? 'text-slate-400 dark:text-slate-500'
                    : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {entry.description}
            </p>
          </div>
        </button>
      );
    };

    return (
      <div className="flex h-full min-h-0 flex-col">
        {/* Sidebar Body */}
        <nav
          aria-label="Forms and document tools"
          className={`flex-1 space-y-4 overflow-y-auto ${isCollapsed ? 'p-2' : 'p-3'}`}
        >
          {/* Active Forms */}
          <div>
            {!isCollapsed && (
              <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Forms
              </p>
            )}
            <div className="space-y-1.5">{formEntries.map(renderEntryButton)}</div>
          </div>

          {/* Processing Tools */}
          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            {!isCollapsed && (
              <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Document Tools
              </p>
            )}
            <div className="space-y-1.5">{toolEntries.map(renderEntryButton)}</div>
          </div>

          {/* Extensible Future Forms Registry */}
          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            {!isCollapsed && (
              <div className="mb-1.5 flex items-center justify-between px-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  More Forms
                </p>
                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                  {upcomingEntries.length} planned
                </span>
              </div>
            )}
            <div className="space-y-1.5">{upcomingEntries.map(renderEntryButton)}</div>
          </div>
        </nav>

        {/* Active Document Summary Footer */}
        {!isCollapsed && (fileName || extractedPageCount > 0) && (
          <div className="shrink-0 border-t border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active PDF
            </p>
            <p className="mt-0.5 truncate text-[11.5px] font-semibold text-slate-800 dark:text-slate-100">
              {fileName || 'Document loaded'}
            </p>
            <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
              {extractedPageCount > 0
                ? `${extractedPageCount} page${extractedPageCount === 1 ? '' : 's'} extracted · preserved when switching`
                : totalPages > 0
                  ? `${totalPages} page${totalPages === 1 ? '' : 's'} ready`
                  : 'Ready to process'}
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Mobile / Tablet Compact Tabs + Forms Drawer Trigger */}
      <div className="no-print flex shrink-0 items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={onOpenMobileDrawer}
          aria-expanded={mobileDrawerOpen}
          aria-label="Open Forms Menu"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Menu className="h-3.5 w-3.5" />
          <span>Forms</span>
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {quickActiveEntries.map((entry) => {
            const isActive = activeMode === entry.id;
            const badge = getBadgeText(entry);
            return (
              <button
                key={entry.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (!isActivePdfWorkspaceMode(entry.id)) return;
                  onSelectMode(entry.id);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#0F172A] text-white shadow-xs dark:bg-indigo-600'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {renderEntryIcon(entry.icon, 'h-3.5 w-3.5')}
                <span>{entry.shortLabel}</span>
                {badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums leading-none ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Slide-Over Forms Menu Drawer */}
      {mobileDrawerOpen && (
        <div
          className="no-print fixed inset-0 z-[80] flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Forms Menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
            onClick={onCloseMobileDrawer}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-[#0F172A] px-4 py-3 text-white dark:border-slate-800">
              <div>
                <p className="text-xs font-bold tracking-wide">Forms Menu</p>
                <p className="text-[10.5px] text-slate-300">Switch forms without losing PDF text</p>
              </div>
              <button
                type="button"
                onClick={onCloseMobileDrawer}
                aria-label="Close Forms Menu"
                className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {renderMenuContent(false, true)}
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Collapsible Left-Side Forms Menu */}
      <aside
        className={`no-print hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 ease-out lg:flex dark:border-slate-800 dark:bg-slate-900 ${
          collapsed ? 'w-14' : 'w-64'
        }`}
        aria-label="Forms Menu sidebar"
      >
        <div
          className={`flex shrink-0 items-center border-b border-slate-100 py-2.5 dark:border-slate-800 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3'
          }`}
        >
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#0F172A] dark:text-slate-100">
                Forms Menu
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                Switch anytime · text preserved
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand Forms Menu' : 'Collapse Forms Menu'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand Forms Menu' : 'Collapse Forms Menu'}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          {renderMenuContent(collapsed, false)}
        </div>
      </aside>
    </>
  );
}
