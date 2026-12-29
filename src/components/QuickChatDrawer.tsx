import {
  AlertCircle,
  ExternalLink,
  Hash,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Send,
  Video,
  X,
} from 'lucide-react';
import { KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MeetInviteCardData, TeamChatMessage, TeamMember } from '../types/nexops';
import {
  buildChannelRoomId,
  buildDmRoomId,
  isDmParticipant,
  isStrictChatParticipant,
  isStrictDmThreadMessage,
  sanitizeExternalHttpUrl,
} from '../utils/storage';
import type { ViewportInfo } from '../hooks/useViewport';
import { SendChatMessagePayload, StartGoogleMeetPayload } from './MailChatHubView';
import { GoogleMeetColorIcon } from './GoogleWorkspaceIcons';
import { TeamChatUserPickerMenu } from './TeamChatUserPickerMenu';
import { UserAvatar } from './UserAvatar';

interface QuickChatDrawerProps {
  currentUser: TeamMember;
  teamMembers: TeamMember[];
  departments: string[];
  onlinePresenceKeys?: Set<string>;
  recentlyOfflineKeys?: Set<string>;
  chatMessages: TeamChatMessage[];
  onSendChatMessage: (payload: SendChatMessagePayload) => Promise<void> | void;
  onLoadDirectThread?: (peerEmail: string) => Promise<void>;
  onMarkChatRoomRead: (roomId: string) => void;
  onStartGoogleMeetSession: (payload: StartGoogleMeetPayload) => void;
  onOpenFullHub: () => void;
  teamChatEnabled?: boolean;
  viewport?: ViewportInfo;
}

function openExternalUrlSafely(url: string) {
  const safeUrl = sanitizeExternalHttpUrl(url);
  if (!safeUrl) return;
  const anchor = document.createElement('a');
  anchor.href = safeUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function QuickChatDrawer({
  currentUser,
  teamMembers,
  departments,
  onlinePresenceKeys,
  recentlyOfflineKeys,
  chatMessages,
  onSendChatMessage,
  onLoadDirectThread,
  onMarkChatRoomRead,
  onStartGoogleMeetSession,
  onOpenFullHub,
  teamChatEnabled = true,
  viewport,
}: QuickChatDrawerProps) {
  const isCompactMobile = viewport ? viewport.isMobile : false;
  const [open, setOpen] = useState(false);
  const [activeChannelId, setActiveChannelId] = useState<string>(() => buildChannelRoomId('General'));
  const [selectedRecipient, setSelectedRecipient] = useState<TeamMember | null>(null);
  const [draft, setDraft] = useState('');
  const [dmLoading, setDmLoading] = useState(false);
  const [dmLoadError, setDmLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const selfEmail = currentUser.email.trim().toLowerCase();

  useEffect(() => {
    if (!teamChatEnabled && open) {
      setOpen(false);
    }
  }, [teamChatEnabled, open]);

  useEffect(() => {
    if (!open || !teamChatEnabled) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [open, teamChatEnabled]);

  const activeTeammates = useMemo(
    () =>
      teamMembers.filter(
        (m) =>
          m.active &&
          (m.approvalStatus ?? 'approved') === 'approved' &&
          m.email.trim().toLowerCase() !== selfEmail,
      ),
    [teamMembers, selfEmail],
  );

  const channels = useMemo(
    () =>
      Array.from(new Set(['General', ...departments])).map((name) => ({
        roomId: buildChannelRoomId(name),
        label: name,
      })),
    [departments],
  );

  const unreadByRoom = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of chatMessages) {
      if (!isStrictChatParticipant(m, selfEmail)) continue;
      if (m.senderEmail.trim().toLowerCase() === selfEmail) continue;
      if (!m.readBy.some((e) => e.trim().toLowerCase() === selfEmail)) {
        map.set(m.roomId, (map.get(m.roomId) ?? 0) + 1);
      }
    }
    return map;
  }, [chatMessages, selfEmail]);

  const totalUnread = useMemo(() => {
    let sum = 0;
    for (const v of unreadByRoom.values()) sum += v;
    return sum;
  }, [unreadByRoom]);

  // Clear private selection automatically if the selected user becomes inactive or unapproved
  useEffect(() => {
    if (!selectedRecipient) return;
    const stillEligible = activeTeammates.some(
      (m) => m.email.trim().toLowerCase() === selectedRecipient.email.trim().toLowerCase(),
    );
    if (!stillEligible) {
      setSelectedRecipient(null);
      setDraft('');
      setDmLoading(false);
      setDmLoadError(null);
      setSendError(null);
    }
  }, [selectedRecipient, activeTeammates]);

  const activeRoom = useMemo(() => {
    if (selectedRecipient) {
      const peer = activeTeammates.find(
        (m) => m.email.trim().toLowerCase() === selectedRecipient.email.trim().toLowerCase(),
      );
      if (peer) {
        const dmRoomId = buildDmRoomId(selfEmail, peer.email);
        return {
          roomId: dmRoomId,
          roomType: 'dm' as const,
          label: peer.name,
          rawLabel: peer.name,
          peer,
        };
      }
    }
    const chan = channels.find((c) => c.roomId === activeChannelId);
    if (chan) {
      return {
        roomId: chan.roomId,
        roomType: 'channel' as const,
        label: `#${chan.label}`,
        rawLabel: chan.label,
        peer: undefined as TeamMember | undefined,
      };
    }
    return {
      roomId: buildChannelRoomId('General'),
      roomType: 'channel' as const,
      label: '#General',
      rawLabel: 'General',
      peer: undefined,
    };
  }, [selectedRecipient, activeChannelId, channels, activeTeammates, selfEmail]);

  const roomMessages = useMemo(
    () =>
      chatMessages
        .filter((m) => {
          if (activeRoom.roomType === 'dm' && activeRoom.peer) {
            return isStrictDmThreadMessage(m, selfEmail, activeRoom.peer.email);
          }
          return (
            m.roomId === activeRoom.roomId &&
            m.roomType === 'channel' &&
            !m.roomId.startsWith('dm:') &&
            isStrictChatParticipant(m, selfEmail)
          );
        })
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [chatMessages, activeRoom.roomId, activeRoom.roomType, activeRoom.peer, selfEmail],
  );

  const activePeerEmail = activeRoom.roomType === 'dm' ? activeRoom.peer?.email ?? '' : '';

  const loadActiveDirectThread = useCallback(async () => {
    if (!onLoadDirectThread || !activePeerEmail) return;
    setDmLoading(true);
    setDmLoadError(null);
    try {
      await onLoadDirectThread(activePeerEmail);
    } catch (err) {
      setDmLoadError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to load private conversation. Please try again.',
      );
    } finally {
      setDmLoading(false);
    }
  }, [onLoadDirectThread, activePeerEmail]);

  useEffect(() => {
    setSendError(null);
    setDmLoadError(null);
    if (!open || !teamChatEnabled || !onLoadDirectThread || !activePeerEmail) {
      setDmLoading(false);
      return;
    }
    let active = true;
    setDmLoading(true);
    onLoadDirectThread(activePeerEmail)
      .then(() => {
        if (!active) return;
        setDmLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setDmLoadError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Unable to load private conversation. Please try again.',
        );
      })
      .finally(() => {
        if (!active) return;
        setDmLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, teamChatEnabled, onLoadDirectThread, activePeerEmail]);

  useEffect(() => {
    if (!open || !teamChatEnabled) return;
    const hasUnread = roomMessages.some(
      (m) =>
        m.senderEmail.trim().toLowerCase() !== selfEmail &&
        !m.readBy.some((e) => e.trim().toLowerCase() === selfEmail),
    );
    if (hasUnread) {
      onMarkChatRoomRead(activeRoom.roomId);
    }
    scrollEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [open, teamChatEnabled, roomMessages, activeRoom.roomId, selfEmail, onMarkChatRoomRead]);

  const handleSelectChannel = (channelRoomId: string) => {
    if (selectedRecipient !== null) {
      setDraft('');
    }
    setSelectedRecipient(null);
    setActiveChannelId(channelRoomId);
    setDmLoading(false);
    setDmLoadError(null);
    setSendError(null);
    onMarkChatRoomRead(channelRoomId);
  };

  const handleReturnToActiveChannel = () => {
    const targetChannelId =
      channels.find((c) => c.roomId === activeChannelId)?.roomId ??
      buildChannelRoomId('General');
    setSelectedRecipient(null);
    setActiveChannelId(targetChannelId);
    setDraft('');
    setDmLoading(false);
    setDmLoadError(null);
    setSendError(null);
    onMarkChatRoomRead(targetChannelId);
  };

  const handleSelectPrivateUser = (member: TeamMember) => {
    const currentEmailLower = selectedRecipient?.email.trim().toLowerCase() ?? '';
    const nextEmailLower = member.email.trim().toLowerCase();
    if (currentEmailLower && currentEmailLower === nextEmailLower) {
      handleReturnToActiveChannel();
      return;
    }
    const dmId = buildDmRoomId(selfEmail, member.email);
    setSelectedRecipient(member);
    setDraft('');
    setDmLoadError(null);
    setSendError(null);
    onMarkChatRoomRead(dmId);
  };

  const handleSend = async () => {
    if (!teamChatEnabled || sending) return;
    const clean = draft.trim();
    if (!clean) return;
    if (activeRoom.roomType === 'dm' && !isDmParticipant(activeRoom.roomId, selfEmail)) {
      setSendError('You are not authorized to send messages in this private conversation.');
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      await onSendChatMessage({
        roomId: activeRoom.roomId,
        roomType: activeRoom.roomType,
        roomLabel: activeRoom.label,
        body: clean,
      });
      setDraft('');
    } catch (err) {
      setDraft(clean);
      setSendError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to send message. Please verify your connection and try again.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleStartMeet = async () => {
    if (!teamChatEnabled || sending) return;
    const meetUrl = 'https://meet.google.com/new';
    openExternalUrlSafely(meetUrl);
    const nowIso = new Date().toISOString();
    const title = activeRoom.peer
      ? `1:1 Google Meet — ${currentUser.name} & ${activeRoom.peer.name}`
      : `${activeRoom.label} Quick Google Meet`;
    const invite: MeetInviteCardData = {
      url: meetUrl,
      hostName: currentUser.name,
      hostEmail: currentUser.email,
      title,
      createdAt: nowIso,
    };
    setSending(true);
    setSendError(null);
    try {
      await onSendChatMessage({
        roomId: activeRoom.roomId,
        roomType: activeRoom.roomType,
        roomLabel: activeRoom.label,
        body: `Started a Google Meet video call for ${activeRoom.label}.`,
        meetInvite: invite,
      });
      if (activeRoom.roomType !== 'dm') {
        onStartGoogleMeetSession({
          title,
          department: currentUser.department,
          attendees: [currentUser.name, `${activeRoom.rawLabel} Team`],
          meetUrl,
          sourceLabel: `Quick Chat (${activeRoom.label})`,
        });
      }
    } catch (err) {
      setSendError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to share meeting invitation. Please try again.',
      );
    } finally {
      setSending(false);
    }
  };

  const isXsMobile = viewport ? viewport.isXs : false;

  if (!teamChatEnabled) return null;

  return (
    <div className="no-print fixed right-2.5 bottom-2.5 z-30 max-w-[calc(100vw-20px)] sm:right-6 sm:bottom-6">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Quick Team Chat Drawer"
          className={`inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-600 text-xs font-bold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600 ${
            isXsMobile ? 'px-3 py-2' : isCompactMobile ? 'px-3.5 py-2.5' : 'px-4 py-2.5'
          }`}
        >
          <MessageSquare className="h-4 w-4 shrink-0" />
          <span>{isXsMobile ? 'Chat' : 'Team Chat'}</span>
          {totalUnread > 0 && (
            <span className="rounded-full bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
              {totalUnread}
            </span>
          )}
        </button>
      ) : (
        <div
          className="flex h-[min(520px,calc(100dvh-5.5rem))] w-[calc(100vw-20px)] max-w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:h-[520px] sm:max-h-[80vh] sm:w-[400px] dark:border-slate-800 dark:bg-slate-900"
          role="dialog"
          aria-label="Quick Team Chat Drawer"
        >
          {/* Drawer Header */}
          <div className="border-b border-slate-200 bg-[#0F172A] text-white dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <MessageSquare className="h-4 w-4 shrink-0 text-indigo-400" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-bold">
                      {activeRoom.roomType === 'dm' ? activeRoom.label : 'Quick Team Chat'}
                    </p>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide uppercase ${
                        activeRoom.roomType === 'dm'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-indigo-500/20 text-indigo-200'
                      }`}
                    >
                      {activeRoom.roomType === 'dm' ? (
                        <>
                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Private DM</span>
                        </>
                      ) : (
                        <>
                          <Hash className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Team Channel</span>
                        </>
                      )}
                    </span>
                  </div>
                  <p className="truncate text-[10px] text-slate-300">
                    {activeRoom.roomType === 'dm' && activeRoom.peer
                      ? `${activeRoom.peer.department} · Direct conversation`
                      : activeRoom.label}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleStartMeet()}
                  disabled={sending}
                  title="Start Google Meet"
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <GoogleMeetColorIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Meet</span>
                </button>
                <TeamChatUserPickerMenu
                  currentUserEmail={currentUser.email}
                  users={teamMembers}
                  activeRoomId={activeRoom.roomId}
                  selectedRecipient={selectedRecipient}
                  isPrivateDmActive={activeRoom.roomType === 'dm'}
                  unreadByRoom={unreadByRoom}
                  nowMs={nowMs}
                  onlinePresenceKeys={onlinePresenceKeys}
                  recentlyOfflineKeys={recentlyOfflineKeys}
                  onSelectUser={handleSelectPrivateUser}
                  onReturnToTeamChat={handleReturnToActiveChannel}
                  variant="navy-header"
                />
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenFullHub();
                  }}
                  title="Open Full Mail & Chat Hub"
                  className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Quick Chat Drawer"
                  className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Public Team Channels Strip (Strictly Channels Only — No Private DM Users) */}
          <div
            role="tablist"
            aria-label="Team Channels"
            className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950"
          >
            {channels.map((chan) => {
              const isDmActive = activeRoom.roomType === 'dm';
              const isSelected = !isDmActive && activeRoom.roomId === chan.roomId;
              const unread = unreadByRoom.get(chan.roomId) ?? 0;
              return (
                <button
                  key={chan.roomId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectChannel(chan.roomId)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : isDmActive
                        ? 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <Hash className="h-3 w-3" aria-hidden="true" />
                  <span>{chan.label}</span>
                  {unread > 0 && (
                    <span className="rounded-full bg-rose-600 px-1 font-mono text-[9px] text-white tabular-nums">
                      {unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Dedicated Status Banner Above Message Feed */}
          {activeRoom.roomType === 'dm' && activeRoom.peer ? (
            <div className="flex items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-medium text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-200">
              <div className="flex min-w-0 items-center gap-1.5">
                <Lock className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="truncate">
                  Private DM with <strong>{activeRoom.peer.name}</strong> • Visible only to both participants
                </span>
              </div>
              <button
                type="button"
                onClick={handleReturnToActiveChannel}
                aria-label="Unselect private recipient and return to Team Chat"
                title="Unselect recipient and return to Team Chat"
                className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-slate-800"
              >
                <span>Unselect</span>
                <X className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-1 text-[10px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <Hash className="h-3 w-3 shrink-0 text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
              <span className="truncate">
                Public Team Channel ({activeRoom.label}) • Select ⋮ above for a private 1-on-1 chat
              </span>
            </div>
          )}

          {/* Message Feed */}
          <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3">
            {dmLoading && activeRoom.roomType === 'dm' && roomMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Loading private conversation...
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Verifying participant access for this thread.
                </p>
              </div>
            ) : dmLoadError && activeRoom.roomType === 'dm' ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
                <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {dmLoadError}
                </p>
                <button
                  type="button"
                  onClick={() => void loadActiveDirectThread()}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  Retry
                </button>
              </div>
            ) : roomMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                {activeRoom.roomType === 'dm' ? (
                  <>
                    <Lock className="mb-2 h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      No private messages with {activeRoom.label} yet
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Messages sent here remain isolated from Team Chat and are visible only to you and {activeRoom.label}.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      No messages in {activeRoom.label} yet
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                      Send a message or click Meet to launch a Google Meet call.
                    </p>
                  </>
                )}
              </div>
            ) : (
              roomMessages.map((msg) => {
                const isSelf = msg.senderEmail.trim().toLowerCase() === selfEmail;
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2 ${isSelf ? 'flex-row-reverse' : ''}`}
                  >
                    <UserAvatar
                      name={msg.senderName}
                      sizeClass="h-6 w-6"
                      textClass="text-[10px]"
                      roundedClass="rounded-md"
                    />
                    <div
                      className={`min-w-0 max-w-[82%] rounded-xl border px-3 py-2 text-xs ${
                        isSelf
                          ? 'border-indigo-200 bg-indigo-50 text-slate-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-slate-100'
                          : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                        <span className="truncate font-bold text-slate-800 dark:text-slate-200">
                          {msg.senderName}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                      {msg.meetInvite && (() => {
                        const safeMeetUrl = sanitizeExternalHttpUrl(msg.meetInvite.url);
                        if (!safeMeetUrl) return null;
                        return (
                          <a
                            href={safeMeetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                          >
                            <Video className="h-3 w-3" />
                            <span>Join Meet</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        );
                      })()}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Input Bar */}
          <div className="border-t border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
            {sendError && (
              <div
                role="alert"
                className="mb-2 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <span>{sendError}</span>
              </div>
            )}
            <div className="flex items-end gap-1.5">
              <textarea
                rows={1}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (sendError) setSendError(null);
                }}
                onKeyDown={handleKeyDown}
                disabled={sending}
                placeholder={
                  activeRoom.roomType === 'dm'
                    ? `Send a private message to ${activeRoom.label}...`
                    : `Message ${activeRoom.label}...`
                }
                className="max-h-24 min-h-[36px] flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={!draft.trim() || sending}
                aria-label="Send chat message"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
