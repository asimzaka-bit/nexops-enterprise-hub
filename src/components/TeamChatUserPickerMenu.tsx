import { Check, Hash, Lock, MoreVertical, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TeamMember } from '../types/nexops';
import {
  buildDmRoomId,
  formatPresenceStatus,
  resolveLivePresenceOverride,
} from '../utils/storage';
import { UserAvatar } from './UserAvatar';

interface TeamChatUserPickerMenuProps {
  currentUserEmail: string;
  users: TeamMember[];
  activeRoomId: string;
  selectedRecipient?: TeamMember | null;
  isPrivateDmActive: boolean;
  unreadByRoom: Map<string, number>;
  nowMs: number;
  onlinePresenceKeys?: Set<string>;
  recentlyOfflineKeys?: Set<string>;
  onSelectUser: (member: TeamMember) => void;
  onReturnToTeamChat?: () => void;
  variant?: 'navy-header' | 'surface-header';
}

export function TeamChatUserPickerMenu({
  currentUserEmail,
  users,
  activeRoomId,
  selectedRecipient = null,
  isPrivateDmActive,
  unreadByRoom,
  nowMs,
  onlinePresenceKeys,
  recentlyOfflineKeys,
  onSelectUser,
  onReturnToTeamChat,
  variant = 'surface-header',
}: TeamChatUserPickerMenuProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selfLower = currentUserEmail.trim().toLowerCase();

  // Strictly active & approved users excluding the current signed-in user
  const eligibleUsers = useMemo(
    () =>
      users
        .filter(
          (m) =>
            m.active &&
            (m.approvalStatus ?? 'approved') === 'approved' &&
            m.email.trim().toLowerCase() !== selfLower,
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users, selfLower],
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return eligibleUsers;
    return eligibleUsers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q),
    );
  }, [eligibleUsers, searchQuery]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) setSearchQuery('');
      return next;
    });
  };

  const triggerClass =
    variant === 'navy-header'
      ? `inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-indigo-400 ${
          open
            ? 'border-indigo-400 bg-indigo-600 text-white'
            : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 hover:text-white'
        }`
      : `inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500 ${
          open
            ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-indigo-500 dark:bg-indigo-600'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white'
        }`;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Direct Message User Menu"
        title="Start a private 1-on-1 conversation"
        aria-haspopup="menu"
        aria-expanded={open}
        className={triggerClass}
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Start Private 1-on-1 Chat"
          className="absolute top-full right-0 z-50 mt-2 w-[min(19rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {/* Navy Header */}
          <div className="flex items-center justify-between gap-2 bg-[#0F172A] px-3 py-2.5 text-white">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Lock className="h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />
                <p className="truncate text-xs font-bold">Private Direct Messages</p>
              </div>
              <p className="truncate text-[10px] text-slate-300">
                Select an approved colleague for a 1-on-1 chat
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close user menu"
              className="rounded p-1 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Search Input */}
          <div className="border-b border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter team members by name..."
                aria-label="Filter team members by name"
                className="h-8 w-full rounded-lg border border-slate-200 bg-white pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
              />
            </div>
          </div>

          {/* Unselect Active Recipient & Return to Team Chat */}
          {isPrivateDmActive && onReturnToTeamChat && (
            <div className="border-b border-slate-200 p-1.5 dark:border-slate-800">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onReturnToTeamChat();
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-2 text-left text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Hash className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span className="truncate">Back to Team Chat</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <X className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Unselect</span>
                </span>
              </button>
            </div>
          )}

          {/* Eligible Users List */}
          <div className="max-h-64 overflow-y-auto overscroll-contain p-1.5">
            {filteredUsers.length === 0 ? (
              <div className="px-3 py-6 text-center">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  No matching team members
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {eligibleUsers.length === 0
                    ? 'No other active, approved users are available.'
                    : 'Adjust your search to locate an active colleague.'}
                </p>
              </div>
            ) : (
              filteredUsers.map((member) => {
                const dmRoomId = buildDmRoomId(selfLower, member.email);
                const selectedEmailLower = selectedRecipient?.email.trim().toLowerCase() ?? '';
                const isSelected =
                  isPrivateDmActive &&
                  (selectedEmailLower
                    ? selectedEmailLower === member.email.trim().toLowerCase()
                    : activeRoomId === dmRoomId);
                const unread = unreadByRoom.get(dmRoomId) ?? 0;
                const presence = formatPresenceStatus(
                  member.lastActiveAt || member.lastActive,
                  nowMs,
                  resolveLivePresenceOverride(member, onlinePresenceKeys, recentlyOfflineKeys),
                );
                return (
                  <button
                    key={member.id}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={isSelected}
                    title={
                      isSelected
                        ? `Unselect ${member.name} and return to Team Chat`
                        : `Start a private 1-on-1 chat with ${member.name}`
                    }
                    onClick={() => {
                      if (isSelected && onReturnToTeamChat) {
                        onReturnToTeamChat();
                      } else {
                        onSelectUser(member);
                      }
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                        : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="relative shrink-0">
                        <UserAvatar
                          name={member.name}
                          avatarUrl={member.avatarUrl}
                          sizeClass="h-7 w-7"
                          textClass="text-[11px]"
                          roundedClass="rounded-lg"
                        />
                        <span
                          title={presence.label}
                          className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 ${
                            isSelected
                              ? 'border-[#0F172A] dark:border-indigo-600'
                              : 'border-white dark:border-slate-900'
                          } ${presence.isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{member.name}</p>
                        <p
                          className={`truncate text-[10px] ${
                            isSelected
                              ? 'text-slate-200 dark:text-indigo-100'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {isSelected
                            ? 'Selected · Click to unselect'
                            : `${member.department} · ${presence.isOnline ? 'Online' : presence.label}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {unread > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            isSelected ? 'bg-white text-[#0F172A]' : 'bg-rose-600 text-white'
                          }`}
                        >
                          {unread}
                        </span>
                      )}
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                          <X className="h-3 w-3 text-slate-200" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
