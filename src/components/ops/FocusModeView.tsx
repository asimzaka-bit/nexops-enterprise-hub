import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  Clock,
  Info,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  AppNotification,
  DEFAULT_FOCUS_MODE,
  FocusSnoozeDuration,
  TeamMember,
  UserPreferences,
} from '../../types/nexops';
import {
  formatDateTime,
  getFocusRemainingLabel,
  isFocusModeCurrentlyActive,
} from '../../utils/storage';

interface FocusModeViewProps {
  currentUser: TeamMember;
  preferences: UserPreferences;
  notifications: AppNotification[];
  onToggleFocusMode: (duration: FocusSnoozeDuration | 'off') => void;
  onClearFocusCatchUp: () => void;
  onSelectNotification: (notification: AppNotification) => void;
  onMarkAllRead: () => void;
  onOpenUserSettings?: () => void;
}

type CatchUpFilter = 'all' | 'unread' | 'snoozed';

export function FocusModeView({
  currentUser,
  preferences,
  notifications,
  onToggleFocusMode,
  onClearFocusCatchUp,
  onSelectNotification,
  onMarkAllRead,
  onOpenUserSettings,
}: FocusModeViewProps) {
  const [filterTab, setFilterTab] = useState<CatchUpFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const focus = preferences.focusMode ?? DEFAULT_FOCUS_MODE;
  const focusActive = isFocusModeCurrentlyActive(focus);
  const remainingLabel = getFocusRemainingLabel(focus);
  const snoozedIds = useMemo(
    () => new Set(focus.snoozedNotificationIds ?? []),
    [focus.snoozedNotificationIds],
  );

  const scopedNotifications = useMemo(() => {
    const email = currentUser.email.trim().toLowerCase();
    return notifications.filter((n) => {
      if (n.recipientEmail && n.recipientEmail.trim().toLowerCase() !== email) {
        return false;
      }
      if (n.recipientRole && n.recipientRole !== 'all' && n.recipientRole !== currentUser.role) {
        return false;
      }
      return true;
    });
  }, [notifications, currentUser.email, currentUser.role]);

  const snoozedNotifications = useMemo(
    () => scopedNotifications.filter((n) => snoozedIds.has(n.id)),
    [scopedNotifications, snoozedIds],
  );

  const unreadCount = useMemo(
    () => scopedNotifications.filter((n) => !n.read).length,
    [scopedNotifications],
  );

  const displayedItems = useMemo(() => {
    const base =
      filterTab === 'snoozed'
        ? snoozedNotifications
        : filterTab === 'unread'
          ? scopedNotifications.filter((n) => !n.read)
          : snoozedNotifications.length > 0
            ? snoozedNotifications
            : scopedNotifications.slice(0, 20);

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        (n.category ?? '').toLowerCase().includes(q) ||
        (n.requestId ?? '').toLowerCase().includes(q),
    );
  }, [filterTab, snoozedNotifications, scopedNotifications, searchQuery]);

  return (
    <div className="min-w-0 max-w-full space-y-5">
      {/* Executive Header Card */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white ${
                focusActive ? 'bg-indigo-600' : 'bg-[#0F172A] dark:bg-indigo-600'
              }`}
            >
              {focusActive ? <BellOff className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
                  Focus Mode &amp; Snooze Summary
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                    focusActive
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                      : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {focusActive ? `Active · ${remainingLabel}` : 'Standard Delivery'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Pause non-urgent toast notifications during deep operational work and catch up on
                every missed alert cleanly in one place.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {focusActive && (
              <button
                type="button"
                onClick={() => onToggleFocusMode('off')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>End Focus Now</span>
              </button>
            )}
            {onOpenUserSettings && (
              <button
                type="button"
                onClick={onOpenUserSettings}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Personal Preferences</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Focus Timer Controls */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              {
                id: '30m',
                title: '30 Minutes',
                desc: 'Quick review sprint without popup alerts',
              },
              {
                id: '1h',
                title: '1 Hour',
                desc: 'Deep audit or report preparation block',
              },
              {
                id: 'until_off',
                title: 'Until Turned Off',
                desc: 'Hold alerts until you manually resume',
              },
            ] as { id: FocusSnoozeDuration; title: string; desc: string }[]
          ).map((preset) => {
            const isSelected = focusActive && focus.duration === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onToggleFocusMode(preset.id)}
                className={`flex min-w-0 flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                  isSelected
                    ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-sm dark:border-indigo-500 dark:bg-indigo-600'
                    : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/30'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-bold">{preset.title}</span>
                  <Clock
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected ? 'text-indigo-200' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                </div>
                <span
                  className={`mt-1 text-[11px] leading-snug ${
                    isSelected ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {preset.desc}
                </span>
              </button>
            );
          })}

          <div className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Catch-Up Queue
              </span>
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {snoozedNotifications.length}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {unreadCount} total unread
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            Critical authentication, Super Admin permission, and explicit manual action feedback
            remain active even while Focus Mode is turned on.
          </span>
        </div>
      </section>

      {/* Snoozed Catch-Up & Notification Feed */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {snoozedNotifications.length > 0 && filterTab === 'all'
                ? 'Snoozed Catch-Up Summary'
                : 'Workspace Alert & Catch-Up Stream'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any item to jump straight to the linked record or module
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark All Read</span>
              </button>
            )}
            {snoozedNotifications.length > 0 && (
              <button
                type="button"
                onClick={onClearFocusCatchUp}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Snooze Summary</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs & High-Contrast Search */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/50 px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            {(
              [
                {
                  id: 'all',
                  label:
                    snoozedNotifications.length > 0
                      ? `Snoozed (${snoozedNotifications.length})`
                      : `Recent (${Math.min(scopedNotifications.length, 20)})`,
                },
                { id: 'snoozed', label: `Snoozed Only (${snoozedNotifications.length})` },
                { id: 'unread', label: `Unread (${unreadCount})` },
              ] as { id: CatchUpFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  filterTab === tab.id
                    ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full min-w-0 sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter alerts by keyword or ID..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 selection:bg-indigo-200 selection:text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:selection:bg-indigo-600 dark:selection:text-white dark:focus:border-indigo-400"
            />
          </div>
        </div>

        {/* List */}
        {displayedItems.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
            <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {filterTab === 'snoozed'
                ? 'No snoozed catch-up items waiting'
                : 'No matching alerts right now'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {focusActive
                ? 'Incoming non-urgent notifications while Focus Mode is active will be collected here.'
                : 'Activate a Focus timer above whenever you want uninterrupted deep-work blocks.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {displayedItems.map((item) => {
              const isSnoozed = snoozedIds.has(item.id);
              const Icon =
                item.severity === 'success'
                  ? CheckCircle2
                  : item.severity === 'warning'
                    ? AlertTriangle
                    : item.severity === 'danger'
                      ? XCircle
                      : Info;
              const iconTone =
                item.severity === 'success'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : item.severity === 'warning'
                    ? 'text-amber-600 dark:text-amber-400'
                    : item.severity === 'danger'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-indigo-600 dark:text-indigo-400';

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNotification(item)}
                  className={`flex w-full min-w-0 items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-6 dark:hover:bg-slate-800/50 ${
                    !item.read ? 'bg-indigo-50/35 dark:bg-indigo-950/20' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconTone}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </span>
                        {isSnoozed && (
                          <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                            Snoozed
                          </span>
                        )}
                        {!item.read && (
                          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Unread
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.message}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                        {formatDateTime(item.timestamp)}
                      </p>
                    </div>
                  </div>
                  {(item.requestId || item.targetSection) && (
                    <span className="inline-flex shrink-0 items-center gap-1 self-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <span>{item.requestId ? item.requestId : 'Open'}</span>
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
