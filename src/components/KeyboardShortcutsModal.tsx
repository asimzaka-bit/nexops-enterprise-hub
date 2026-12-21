import { Keyboard, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { NavSection } from '../types/nexops';

export interface ShortcutNavDefinition {
  chordKey: string;
  section: NavSection;
  label: string;
  description: string;
  superAdminOnly?: boolean;
}

export const WORKSPACE_NAV_SHORTCUTS: ShortcutNavDefinition[] = [
  {
    chordKey: 'd',
    section: 'dashboard',
    label: 'Dashboard',
    description: 'Executive KPIs and operational overview',
  },
  {
    chordKey: 'r',
    section: 'requests',
    label: 'Requests & Queue',
    description: 'Workflow queue, reviews, and approvals',
  },
  {
    chordKey: 'p',
    section: 'projects',
    label: 'Projects & Clients',
    description: 'Active engagements and budgets',
  },
  {
    chordKey: 'a',
    section: 'assets',
    label: 'Assets & Inventory',
    description: 'Hardware, licenses, and custody tracking',
  },
  {
    chordKey: 's',
    section: 'sops',
    label: 'SOP & Policy Vault',
    description: 'Standard operating procedures and sign-offs',
  },
  {
    chordKey: 'v',
    section: 'vault',
    label: 'Document Vault',
    description: 'Enterprise files and storage folders',
  },
  {
    chordKey: 'l',
    section: 'leaves',
    label: 'Attendance & Leaves',
    description: 'Clock-ins, shift rosters, and time-off',
  },
  {
    chordKey: 'm',
    section: 'meetings',
    label: 'Meetings & MoM',
    description: 'Minutes of meeting and action items',
  },
  {
    chordKey: 'c',
    section: 'calendar',
    label: 'Calendar',
    description: 'Schedules, milestones, and team availability',
  },
  {
    chordKey: 'k',
    section: 'holiday_calendar',
    label: 'Holiday Calendar',
    description: 'NexOps 2026 official holiday schedule and observance notes',
  },
  {
    chordKey: 'e',
    section: 'our_people',
    label: 'Our Employee',
    description: 'Employee directory and reporting hierarchy',
  },
  {
    chordKey: 'j',
    section: 'trips',
    label: 'Trip Request',
    description: 'Submit and track official transport requests',
  },
  {
    chordKey: 'i',
    section: 'mailchat',
    label: 'Mail & Chat',
    description: 'Corporate inbox and direct channels',
  },
  {
    chordKey: 'w',
    section: 'workspace',
    label: 'Google Workspace',
    description: 'Gmail, Docs, Sheets, and Forms tools',
  },
  {
    chordKey: 'o',
    section: 'org_chart',
    label: 'Visual Org Chart',
    description: 'Reporting lines and department structure',
  },
  {
    chordKey: 'f',
    section: 'focus_mode',
    label: 'Focus Mode & Snooze',
    description: 'Quiet hours and alert deferral controls',
  },
  {
    chordKey: 't',
    section: 'sla_tracker',
    label: 'SLA & Deadlines',
    description: 'Turnaround targets and breach radar',
  },
  {
    chordKey: 'u',
    section: 'user_settings',
    label: 'Settings',
    description: 'Appearance, typography, and account preferences',
  },
  {
    chordKey: 'b',
    section: 'bottleneck_radar',
    label: 'Bottleneck Radar',
    description: 'Department throughput and escalation watch',
    superAdminOnly: true,
  },
  {
    chordKey: 'y',
    section: 'audit',
    label: 'Audit Trail',
    description: 'Immutable workspace activity log',
    superAdminOnly: true,
  },
  {
    chordKey: 'h',
    section: 'settings',
    label: 'Admin Panel',
    description: 'Users, permissions, and system diagnostics',
    superAdminOnly: true,
  },
];

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateSection: (section: NavSection) => void;
  onOpenSearch: () => void;
  onOpenCreateRequest: () => void;
  canCreateRequests: boolean;
  isSuperAdmin: boolean;
  teamChatEnabled?: boolean;
}

function KeyCap({ children }: { children: string }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-slate-300 bg-slate-100 px-1.5 font-mono text-[11px] font-semibold text-slate-800 shadow-[0_1px_0_0_rgba(15,23,42,0.08)] tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:shadow-[0_1px_0_0_rgba(0,0,0,0.45)]">
      {children}
    </kbd>
  );
}

export function KeyboardShortcutsModal({
  open,
  onClose,
  onNavigateSection,
  onOpenSearch,
  onOpenCreateRequest,
  canCreateRequests,
  isSuperAdmin,
  teamChatEnabled = true,
}: KeyboardShortcutsModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open) return null;

  const visibleNavShortcuts = WORKSPACE_NAV_SHORTCUTS.filter(
    (item) => !item.superAdminOnly || isSuperAdmin,
  ).map((item) =>
    item.section === 'mailchat' && !teamChatEnabled
      ? {
          ...item,
          label: 'Enterprise Mail',
          description: 'Corporate inbox and threaded messages',
        }
      : item,
  );

  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const modKeyLabel = isMac ? 'Cmd' : 'Ctrl';

  return (
    <div
      id="keyboard-shortcuts-overlay"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[2px] sm:p-6 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="keyboard-shortcuts-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300">
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="keyboard-shortcuts-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
              >
                Keyboard Shortcuts
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Press a key sequence or select any shortcut below to jump immediately
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Global Actions */}
          <section aria-labelledby="shortcuts-global-heading">
            <div className="flex items-baseline justify-between gap-2 pb-2">
              <h3
                id="shortcuts-global-heading"
                className="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400"
              >
                Global Actions
              </h3>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Available across workspace views
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Toggle Shortcuts Guide
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Open or dismiss this reference overlay
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  <KeyCap>Shift</KeyCap>
                  <span className="text-[10px] text-slate-400">+</span>
                  <KeyCap>/</KeyCap>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSearch();
                }}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Instant Workspace Search
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Jump to records, modules, or colleagues
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  <KeyCap>{modKeyLabel}</KeyCap>
                  <span className="text-[10px] text-slate-400">+</span>
                  <KeyCap>K</KeyCap>
                </span>
              </button>

              {canCreateRequests && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCreateRequest();
                  }}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      New Operational Request
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      Open the request creation modal
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1">
                    <KeyCap>N</KeyCap>
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Close Active Panel
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Dismiss menus, search popovers, or this guide
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  <KeyCap>Esc</KeyCap>
                </span>
              </button>
            </div>
          </section>

          {/* Navigation Chords */}
          <section aria-labelledby="shortcuts-nav-heading" className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <div className="flex items-baseline justify-between gap-2 pb-2">
              <h3
                id="shortcuts-nav-heading"
                className="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400"
              >
                Module Navigation
              </h3>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Press G followed by key
              </span>
            </div>
            <div className="grid grid-cols-1 gap-x-4 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 sm:gap-y-1.5 dark:divide-slate-800/80">
              {visibleNavShortcuts.map((item) => (
                <button
                  key={item.section}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateSection(item.section);
                  }}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100/90 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-slate-800/70"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1">
                    <KeyCap>G</KeyCap>
                    <span className="text-[10px] text-slate-400">then</span>
                    <KeyCap>{item.chordKey.toUpperCase()}</KeyCap>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-5 py-3 text-[11px] text-slate-500 sm:px-6 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
          <span>
            Shortcuts automatically pause while typing inside forms, search boxes, or editors.
          </span>
          <span className="font-mono font-semibold text-slate-600 tabular-nums dark:text-slate-300">
            Shift + / to toggle · Esc to close
          </span>
        </div>
      </div>
    </div>
  );
}
