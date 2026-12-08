import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  History,
  Megaphone,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CompanyAnnouncement } from '../types/nexops';
import {
  formatDateTime,
  isAnnouncementActive,
  loadDismissedAnnouncementIds,
  saveDismissedAnnouncementIds,
} from '../utils/storage';

interface PinnedAnnouncementsCardProps {
  announcements: CompanyAnnouncement[];
  currentUserEmail: string;
  isNoticeAdmin: boolean;
  nowMs: number;
  highlightedNoticeId?: string | null;
  onClearHighlightedNotice?: () => void;
  onOpenPostNotice: () => void;
  onOpenEditNotice: (announcement: CompanyAnnouncement) => void;
  onDeleteAnnouncement: (announcementId: string) => void;
  onTogglePinAnnouncement: (announcementId: string) => void;
  onArchiveAnnouncement?: (announcementId: string) => void;
  onRestoreAnnouncement?: (announcementId: string) => void;
}

export function PinnedAnnouncementsCard({
  announcements,
  currentUserEmail,
  isNoticeAdmin,
  nowMs,
  highlightedNoticeId,
  onClearHighlightedNotice,
  onOpenPostNotice,
  onOpenEditNotice,
  onDeleteAnnouncement,
  onTogglePinAnnouncement,
  onArchiveAnnouncement,
  onRestoreAnnouncement,
}: PinnedAnnouncementsCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>(() =>
    loadDismissedAnnouncementIds(currentUserEmail),
  );

  useEffect(() => {
    setDismissedIds(loadDismissedAnnouncementIds(currentUserEmail));
  }, [currentUserEmail]);

  const allLiveNotices = useMemo(
    () =>
      announcements
        .filter((a) => isAnnouncementActive(a, nowMs))
        .sort((a, b) => {
          const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
          if (pinDiff !== 0) return pinDiff;
          return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
        }),
    [announcements, nowMs],
  );

  const dismissedSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);

  const visibleNotices = useMemo(
    () => allLiveNotices.filter((a) => !dismissedSet.has(a.id)),
    [allLiveNotices, dismissedSet],
  );

  const archivedNotices = useMemo(
    () => announcements.filter((a) => a.archived || !isAnnouncementActive(a, nowMs)),
    [announcements, nowMs],
  );

  const safeIndex =
    visibleNotices.length > 0 ? Math.min(currentIndex, visibleNotices.length - 1) : 0;
  const activeNotice = visibleNotices[safeIndex] ?? null;

  useEffect(() => {
    if (visibleNotices.length > 0 && currentIndex >= visibleNotices.length) {
      setCurrentIndex(visibleNotices.length - 1);
    }
  }, [visibleNotices.length, currentIndex]);

  useEffect(() => {
    if (!highlightedNoticeId) return;
    let nextDismissed = dismissedIds;
    if (dismissedSet.has(highlightedNoticeId)) {
      nextDismissed = dismissedIds.filter((id) => id !== highlightedNoticeId);
      setDismissedIds(nextDismissed);
      saveDismissedAnnouncementIds(currentUserEmail, nextDismissed);
    }
    const nextSet = new Set(nextDismissed);
    const nextVisible = allLiveNotices.filter(
      (n) => n.id === highlightedNoticeId || !nextSet.has(n.id),
    );
    const idx = nextVisible.findIndex((n) => n.id === highlightedNoticeId);
    if (idx >= 0) {
      setExpanded(true);
      setCurrentIndex(idx);
    }
    onClearHighlightedNotice?.();
  }, [
    highlightedNoticeId,
    allLiveNotices,
    dismissedIds,
    dismissedSet,
    currentUserEmail,
    onClearHighlightedNotice,
  ]);

  const handleDismissNotice = (noticeId: string) => {
    const next = Array.from(new Set([...dismissedIds, noticeId]));
    setDismissedIds(next);
    saveDismissedAnnouncementIds(currentUserEmail, next);
    setConfirmDeleteId(null);
  };

  const handleRestoreDismissed = () => {
    setDismissedIds([]);
    saveDismissedAnnouncementIds(currentUserEmail, []);
    setCurrentIndex(0);
    setExpanded(true);
  };

  const handlePrev = () => {
    if (visibleNotices.length <= 1) return;
    setConfirmDeleteId(null);
    setCurrentIndex((prev) => (prev - 1 + visibleNotices.length) % visibleNotices.length);
  };

  const handleNext = () => {
    if (visibleNotices.length <= 1) return;
    setConfirmDeleteId(null);
    setCurrentIndex((prev) => (prev + 1) % visibleNotices.length);
  };

  const tag = activeNotice
    ? (activeNotice.priorityTag ??
      (activeNotice.severity === 'urgent'
        ? 'Urgent'
        : activeNotice.severity === 'warning'
          ? 'HR'
          : 'General'))
    : 'General';

  const dismissedCount = Math.max(0, allLiveNotices.length - visibleNotices.length);

  return (
    <section
      aria-label="Pinned Announcements"
      className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Card Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5 ${
          expanded ? 'border-b border-slate-100 dark:border-slate-800' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
            <Megaphone className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Pinned Announcements
              </h2>
              {visibleNotices.length > 0 && (
                <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                  ({visibleNotices.length})
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Official circulars, policy updates, and company notices
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isNoticeAdmin && (
            <>
              {archivedNotices.length > 0 && (
                <button
                  type="button"
                  onClick={() => setArchiveModalOpen(true)}
                  title="View archived circulars"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="tabular-nums">Archive ({archivedNotices.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPostNotice}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Post</span>
              </button>
            </>
          )}
          <button
            type="button"
            id="pinned-announcements-toggle"
            aria-expanded={expanded}
            aria-controls="pinned-announcements-body"
            aria-label={expanded ? 'Collapse Pinned Announcements' : 'Expand Pinned Announcements'}
            title={expanded ? 'Collapse' : 'Expand'}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <span aria-hidden="true" className="text-[11px] leading-none">
              {expanded ? '▲' : '▼'}
            </span>
          </button>
        </div>
      </div>

      {/* Collapsible Content Preview & Pagination */}
      {expanded && (
        <div
          id="pinned-announcements-body"
          aria-labelledby="pinned-announcements-toggle"
          className="p-4 sm:p-5"
        >
          {!activeNotice ? (
            <div className="py-6 text-center">
              <Megaphone className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                {dismissedCount > 0
                  ? `${dismissedCount} active announcement${dismissedCount === 1 ? '' : 's'} dismissed`
                  : 'No active pinned announcements'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {dismissedCount > 0
                  ? 'You can restore dismissed official notices anytime.'
                  : isNoticeAdmin
                    ? 'Post official circulars, policy updates, or company notices.'
                    : 'Official company notices posted by administration will appear here.'}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {dismissedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleRestoreDismissed}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Show Dismissed ({dismissedCount})</span>
                  </button>
                )}
                {isNoticeAdmin && (
                  <button
                    type="button"
                    onClick={onOpenPostNotice}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Post Announcement</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Announcement Preview Body */}
              <div
                className={`rounded-xl border p-4 ${
                  tag === 'Urgent'
                    ? 'border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/25'
                    : activeNotice.pinned
                      ? 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60'
                      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/40'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`font-bold uppercase tracking-wide ${
                        tag === 'Urgent'
                          ? 'text-rose-700 dark:text-rose-400'
                          : tag === 'HR'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-indigo-700 dark:text-indigo-400'
                      }`}
                    >
                      {tag} Notice
                    </span>
                    {activeNotice.pinned && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                          <Pin className="h-3 w-3 text-[#0F172A] dark:text-indigo-400" />
                          <span>Pinned</span>
                        </span>
                      </>
                    )}
                    {activeNotice.expiresAt && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-slate-500 tabular-nums dark:text-slate-400">
                          <Clock className="h-3 w-3" />
                          <span>Expires {formatDateTime(activeNotice.expiresAt)}</span>
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {isNoticeAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => onTogglePinAnnouncement(activeNotice.id)}
                          title={activeNotice.pinned ? 'Unpin announcement' : 'Pin announcement'}
                          aria-label={
                            activeNotice.pinned ? 'Unpin announcement' : 'Pin announcement'
                          }
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                        >
                          {activeNotice.pinned ? (
                            <PinOff className="h-3.5 w-3.5" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEditNotice(activeNotice)}
                          title="Edit announcement"
                          aria-label="Edit announcement"
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        {onArchiveAnnouncement && (
                          <button
                            type="button"
                            onClick={() => onArchiveAnnouncement(activeNotice.id)}
                            title="Archive announcement"
                            aria-label="Archive announcement"
                            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-amber-400"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {confirmDeleteId === activeNotice.id ? (
                          <div className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 dark:border-rose-900/60 dark:bg-rose-950/60">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteAnnouncement(activeNotice.id);
                                setConfirmDeleteId(null);
                              }}
                              className="text-[11px] font-bold text-rose-700 hover:underline dark:text-rose-300"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[11px] font-medium text-slate-600 dark:text-slate-300"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(activeNotice.id)}
                            title="Delete announcement"
                            aria-label="Delete announcement"
                            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDismissNotice(activeNotice.id)}
                      title="Dismiss notice from view"
                      aria-label="Dismiss announcement"
                      className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="mt-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                  {activeNotice.title}
                </h3>
                <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {activeNotice.message}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    Posted by {activeNotice.publishedBy} · {formatDateTime(activeNotice.publishedAt)}
                    {activeNotice.updatedAt && activeNotice.updatedAt !== activeNotice.publishedAt
                      ? ' (Edited)'
                      : ''}
                  </span>
                  {dismissedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleRestoreDismissed}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Restore {dismissedCount} dismissed</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Pagination Controls (< 1 / N >) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                    {safeIndex + 1} / {visibleNotices.length}
                  </span>
                  <span>
                    {visibleNotices.length === 1 ? 'active announcement' : 'pinned notices'}
                  </span>
                  {visibleNotices.length > 1 && visibleNotices.length <= 8 && (
                    <div className="ml-1 flex items-center gap-1" aria-label="Announcement pages">
                      {visibleNotices.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setCurrentIndex(idx);
                          }}
                          aria-label={`View announcement ${idx + 1}: ${item.title}`}
                          aria-current={idx === safeIndex ? 'true' : undefined}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === safeIndex
                              ? 'w-4 bg-[#0F172A] dark:bg-indigo-500'
                              : 'w-1.5 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-500'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={visibleNotices.length <= 1}
                    aria-label="Previous announcement"
                    title="Previous announcement"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={visibleNotices.length <= 1}
                    aria-label="Next announcement"
                    title="Next announcement"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Archived Circulars Modal (Super Admin Only) */}
      {archiveModalOpen && isNoticeAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pinned-archived-notices-heading"
        >
          <div className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                <h3
                  id="pinned-archived-notices-heading"
                  className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Archived &amp; Expired Circulars ({archivedNotices.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setArchiveModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
              {archivedNotices.length === 0 ? (
                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  No archived or expired circulars.
                </p>
              ) : (
                archivedNotices.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          {item.message}
                        </p>
                        <p className="mt-2 font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                          {item.publishedBy} · {formatDateTime(item.publishedAt)}
                          {item.expiresAt ? ` · Expired ${formatDateTime(item.expiresAt)}` : ''}
                        </p>
                      </div>
                      {item.archived && onRestoreAnnouncement && (
                        <button
                          type="button"
                          onClick={() => onRestoreAnnouncement(item.id)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Republish</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
