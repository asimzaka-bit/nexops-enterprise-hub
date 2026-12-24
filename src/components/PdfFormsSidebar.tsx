import {
  Briefcase,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  Folder,
  FolderOpen,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  Table2,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { PdfWorkspaceMode } from '../utils/pdfStructureParser';
import {
  DOCUMENT_TOOLS_REGISTRY,
  FORM_REGISTRY,
  isActivePdfWorkspaceMode,
  type PdfWorkspaceMenuIconKey,
  type RegisteredFormDefinition,
  type RegisteredToolDefinition,
} from './pdfFormsRegistry';

interface PdfFormsSidebarProps {
  activeMode: PdfWorkspaceMode;
  onSelectMode: (mode: PdfWorkspaceMode) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  formsFolderOpen: boolean;
  onToggleFormsFolder: () => void;
  mobileDrawerOpen: boolean;
  onOpenMobileDrawer: () => void;
  onCloseMobileDrawer: () => void;
  formFilledCounts: Record<string, number>;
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
  formsFolderOpen,
  onToggleFormsFolder,
  mobileDrawerOpen,
  onOpenMobileDrawer,
  onCloseMobileDrawer,
  formFilledCounts,
  extractedPageCount,
  tableRowCount,
  fileName,
  totalPages,
}: PdfFormsSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');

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

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredForms = useMemo(() => {
    if (!normalizedQuery) return FORM_REGISTRY;
    return FORM_REGISTRY.filter((entry) => {
      if (entry.label.toLowerCase().includes(normalizedQuery)) return true;
      if (entry.description.toLowerCase().includes(normalizedQuery)) return true;
      if (entry.keywords.some((kw) => kw.toLowerCase().includes(normalizedQuery))) return true;
      if (entry.fields.some((f) => f.label.toLowerCase().includes(normalizedQuery))) return true;
      return false;
    });
  }, [normalizedQuery]);

  const filteredTools = useMemo(() => {
    if (!normalizedQuery) return DOCUMENT_TOOLS_REGISTRY;
    return DOCUMENT_TOOLS_REGISTRY.filter((entry) => {
      if (entry.label.toLowerCase().includes(normalizedQuery)) return true;
      if (entry.description.toLowerCase().includes(normalizedQuery)) return true;
      return entry.keywords.some((kw) => kw.toLowerCase().includes(normalizedQuery));
    });
  }, [normalizedQuery]);

  // Auto-open the Forms folder while actively searching so matching forms are visible immediately
  const isFormsExpanded = normalizedQuery.length > 0 ? true : formsFolderOpen;

  const quickMobileEntries = useMemo(() => {
    const activeForms = FORM_REGISTRY.filter((entry) => entry.status === 'active').map((f) => ({
      id: f.id as PdfWorkspaceMode,
      label: f.shortLabel,
      icon: f.icon,
      badge:
        (formFilledCounts[f.id] ?? 0) > 0
          ? `${formFilledCounts[f.id]}/${f.fields.length}`
          : null,
    }));
    const tools = DOCUMENT_TOOLS_REGISTRY.map((t) => ({
      id: t.id as PdfWorkspaceMode,
      label: t.shortLabel,
      icon: t.icon,
      badge:
        t.id === 'extract_text' && extractedPageCount > 0
          ? `${extractedPageCount}p`
          : t.id === 'create_table' && tableRowCount > 0
            ? `${tableRowCount}`
            : null,
    }));
    return [...activeForms, ...tools];
  }, [formFilledCounts, extractedPageCount, tableRowCount]);

  const getFormBadge = (entry: RegisteredFormDefinition): string | null => {
    if (entry.status === 'coming_soon') return 'Soon';
    const filled = formFilledCounts[entry.id] ?? 0;
    return filled > 0 ? `${filled}/${entry.fields.length}` : null;
  };

  const getToolBadge = (entry: RegisteredToolDefinition): string | null => {
    if (entry.id === 'extract_text' && extractedPageCount > 0) return `${extractedPageCount}p`;
    if (entry.id === 'create_table' && tableRowCount > 0) return `${tableRowCount}`;
    return null;
  };

  const renderFormButton = (
    entry: RegisteredFormDefinition,
    isCollapsed: boolean,
    closeOnSelect: boolean,
    indented: boolean,
  ) => {
    const isComingSoon = entry.status === 'coming_soon';
    const isActive = !isComingSoon && activeMode === entry.id;
    const badge = getFormBadge(entry);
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
        className={`group flex w-full items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
          indented ? 'pl-2.5' : ''
        } ${
          isActive
            ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-xs dark:border-indigo-500 dark:bg-indigo-600'
            : isComingSoon
              ? 'cursor-not-allowed border-dashed border-slate-200 bg-slate-50/70 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500'
              : 'border-transparent bg-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-100 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/80'
        }`}
      >
        <span
          className={`mt-0.5 flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-lg ${
            isActive
              ? 'bg-white/15 text-white'
              : isComingSoon
                ? 'bg-slate-200/70 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                : 'bg-[#0F172A]/8 text-[#0F172A] group-hover:bg-[#0F172A]/12 dark:bg-indigo-500/15 dark:text-indigo-300'
          }`}
        >
          {renderEntryIcon(entry.icon, 'h-3.5 w-3.5')}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate text-xs font-bold">{entry.label}</span>
            {badge && (
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums leading-none ${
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
            className={`mt-0.5 line-clamp-2 text-[10px] leading-snug ${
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

  const renderToolButton = (
    entry: RegisteredToolDefinition,
    isCollapsed: boolean,
    closeOnSelect: boolean,
  ) => {
    const isActive = activeMode === entry.id;
    const badge = getToolBadge(entry);

    if (isCollapsed) {
      return (
        <button
          key={entry.id}
          type="button"
          aria-current={isActive ? 'page' : undefined}
          title={`${entry.label} — ${entry.description}`}
          onClick={() => {
            onSelectMode(entry.id);
            if (closeOnSelect) onCloseMobileDrawer();
          }}
          className={`relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
            isActive
              ? 'bg-[#0F172A] text-white shadow-xs dark:bg-indigo-600'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
          }`}
        >
          {renderEntryIcon(entry.icon, 'h-4 w-4')}
          {badge && (
            <span className="absolute -right-1 -top-1 rounded-full bg-indigo-600 px-1 text-[9px] font-bold leading-4 text-white">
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
        aria-current={isActive ? 'page' : undefined}
        title={`${entry.label} — ${entry.description}`}
        onClick={() => {
          onSelectMode(entry.id);
          if (closeOnSelect) onCloseMobileDrawer();
        }}
        className={`group flex w-full items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
          isActive
            ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-xs dark:border-indigo-500 dark:bg-indigo-600'
            : 'border-transparent bg-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-100 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/80'
        }`}
      >
        <span
          className={`mt-0.5 flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-lg ${
            isActive
              ? 'bg-white/15 text-white'
              : 'bg-[#0F172A]/8 text-[#0F172A] group-hover:bg-[#0F172A]/12 dark:bg-indigo-500/15 dark:text-indigo-300'
          }`}
        >
          {renderEntryIcon(entry.icon, 'h-3.5 w-3.5')}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate text-xs font-bold">{entry.label}</span>
            {badge && (
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums leading-none ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                }`}
              >
                {badge}
              </span>
            )}
          </div>
          <p
            className={`mt-0.5 line-clamp-2 text-[10px] leading-snug ${
              isActive ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {entry.description}
          </p>
        </div>
      </button>
    );
  };

  const renderMenuContent = (isCollapsed: boolean, closeOnSelect: boolean) => (
    <div className="flex h-full min-h-0 flex-col">
      {/* Live Search Input inside Left Menu */}
      {!isCollapsed && (
        <div className="shrink-0 border-b border-slate-100 p-3 dark:border-slate-800">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search forms..."
              aria-label="Search forms inside the Forms folder"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear form search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation Body */}
      <nav
        aria-label="Forms folder and document tools"
        className={`flex-1 space-y-3 overflow-y-auto ${isCollapsed ? 'p-2' : 'p-3'}`}
      >
        {/* Collapsible "Forms" Folder / Directory */}
        {isCollapsed ? (
          <div className="space-y-1.5">
            {FORM_REGISTRY.map((entry) => renderFormButton(entry, true, closeOnSelect, false))}
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={onToggleFormsFolder}
              aria-expanded={isFormsExpanded}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-bold text-[#0F172A] transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                {isFormsExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                )}
                {isFormsExpanded ? (
                  <FolderOpen className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                ) : (
                  <Folder className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                )}
                <span className="truncate">Forms</span>
              </span>
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {filteredForms.length}
              </span>
            </button>

            {isFormsExpanded && (
              <div className="ml-3 mt-1 space-y-1 border-l border-slate-200 pl-2.5 dark:border-slate-800">
                {filteredForms.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center dark:border-slate-800 dark:bg-slate-900/40">
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      No forms match &ldquo;{searchQuery.trim()}&rdquo;
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="mt-2 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[10.5px] font-semibold text-[#0F172A] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Clear search
                    </button>
                  </div>
                ) : (
                  filteredForms.map((entry) =>
                    renderFormButton(entry, false, closeOnSelect, true),
                  )
                )}
              </div>
            )}
          </div>
        )}

        {/* Document Tools Section (always accessible without altering the form shell) */}
        {(!normalizedQuery || filteredTools.length > 0) && (
          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            {!isCollapsed && (
              <p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Document Tools
              </p>
            )}
            <div className="space-y-1">
              {(isCollapsed ? DOCUMENT_TOOLS_REGISTRY : filteredTools).map((entry) =>
                renderToolButton(entry, isCollapsed, closeOnSelect),
              )}
            </div>
          </div>
        )}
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
          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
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

  return (
    <>
      {/* Mobile / Tablet Compact Tabs + Forms Folder Drawer Trigger */}
      <div className="no-print flex shrink-0 items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={onOpenMobileDrawer}
          aria-expanded={mobileDrawerOpen}
          aria-label="Open Forms Folder"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Menu className="h-3.5 w-3.5" />
          <span>Forms</span>
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {quickMobileEntries.map((entry) => {
            const isActive = activeMode === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectMode(entry.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#0F172A] text-white shadow-xs dark:bg-indigo-600'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {renderEntryIcon(entry.icon, 'h-3.5 w-3.5')}
                <span>{entry.label}</span>
                {entry.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums leading-none ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {entry.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Slide-Over Forms Hub Drawer */}
      {mobileDrawerOpen && (
        <div
          className="no-print fixed inset-0 z-[80] flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Forms Folder"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
            onClick={onCloseMobileDrawer}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-[#0F172A] px-4 py-3 text-white dark:border-slate-800">
              <div>
                <p className="text-xs font-bold tracking-wide">Forms Hub</p>
                <p className="text-[10.5px] text-slate-300">Search &amp; switch without losing PDF text</p>
              </div>
              <button
                type="button"
                onClick={onCloseMobileDrawer}
                aria-label="Close Forms Folder"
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

      {/* Desktop Collapsible Left-Side Forms Hub */}
      <aside
        className={`no-print hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 ease-out lg:flex dark:border-slate-800 dark:bg-slate-900 ${
          collapsed ? 'w-14' : 'w-64'
        }`}
        aria-label="Forms Hub sidebar"
      >
        <div
          className={`flex shrink-0 items-center border-b border-slate-100 py-2.5 dark:border-slate-800 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3'
          }`}
        >
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#0F172A] dark:text-slate-100">
                Forms Hub
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                Standard PDF-to-form workspace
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
