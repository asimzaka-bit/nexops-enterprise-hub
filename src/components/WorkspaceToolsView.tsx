import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  FileEdit,
  FileText,
  Forward,
  Inbox,
  Info,
  Link2,
  Loader2,
  LogOut,
  Maximize2,
  Minimize2,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  Send,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  ClipboardEvent,
  DragEvent,
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createGoogleDoc,
  createGoogleForm,
  createGoogleSheet,
  extractGoogleFileId,
  fetchGmailLabels,
  fetchGmailMessageDetail,
  fetchGoogleResourceMetadata,
  fetchRecentGmailMessages,
  getGoogleEmbedUrl,
  GmailAttachmentMeta,
  GmailFolderKey,
  GmailLabelItem,
  GmailRecentMessage,
  GoogleResourceMetadata,
  sendEmailViaGmailApi,
} from '../services/googleWorkspaceService';
import {
  Department,
  Role,
  TeamMember,
  WorkspaceDocToolType,
  WorkspaceEmailAttachmentMeta,
  WorkspaceEmailLog,
  WorkspaceSavedLink,
  WorkspaceToolType,
} from '../types/nexops';
import { getFirebaseDiagnostics } from '../config/firebaseConfig';
import {
  formatDateTime,
  isStrictWorkspaceEmailParticipant,
  sanitizeExternalHttpUrl,
  sanitizeUserFacingErrorText,
} from '../utils/storage';
import {
  GmailColorIcon,
  GoogleDocsColorIcon,
  GoogleFormsColorIcon,
  GoogleGColorIcon,
  GoogleSheetsColorIcon,
} from './GoogleWorkspaceIcons';
import { UserAvatar } from './UserAvatar';
import { DocsStudioEditor } from './workspace/DocsStudioEditor';
import { FormsStudioEditor } from './workspace/FormsStudioEditor';
import { SheetsStudioEditor } from './workspace/SheetsStudioEditor';

interface WorkspaceToolsViewProps {
  activeTool: WorkspaceToolType;
  onSelectTool: (tool: WorkspaceToolType) => void;
  activeRole: Role;
  currentUser: TeamMember;
  teamMembers: TeamMember[];
  departments: string[];
  emails: WorkspaceEmailLog[];
  links: WorkspaceSavedLink[];
  googleToken: string | null;
  googleEmail: string | null;
  googleDisplayName: string | null;
  googlePhotoUrl: string | null;
  googleConnecting: boolean;
  googleAuthError?: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleDisconnect: () => Promise<void>;
  onSaveEmailLog: (emailLog: WorkspaceEmailLog) => void;
  onSaveWorkspaceLink: (link: WorkspaceSavedLink) => void;
  onDeleteWorkspaceLink: (linkId: string) => void;
  onNotify: (
    title: string,
    description: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
  ) => void;
  onGmailUnreadChange?: (count: number) => void;
}

type PendingConfirmation =
  | {
      kind: 'send_gmail';
      to: string;
      cc: string;
      subject: string;
      body: string;
      fromEmail: string;
      fromName: string;
      attachments: File[];
    }
  | {
      kind: 'create_google_doc';
      toolType: WorkspaceDocToolType;
      title: string;
      department: Department;
      notes: string;
    }
  | {
      kind: 'delete_link';
      link: WorkspaceSavedLink;
    };

interface UnifiedMailRow {
  id: string;
  source: 'gmail' | 'nexops_log';
  threadId?: string;
  senderDisplay: string;
  senderEmail: string;
  to: string;
  cc?: string;
  subject: string;
  snippet: string;
  bodyText?: string;
  dateRaw: string;
  isUnread: boolean;
  isStarred: boolean;
  labels: string[];
  deliveryMethod?: string;
  attachments?: (GmailAttachmentMeta | WorkspaceEmailAttachmentMeta)[];
}

const TOOL_TABS: {
  id: WorkspaceToolType;
  label: string;
  renderIcon: (className?: string) => ReactNode;
}[] = [
  {
    id: 'gmail',
    label: 'Gmail',
    renderIcon: (cls) => <GmailColorIcon className={cls} />,
  },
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

const DOC_TOOL_META: Record<
  WorkspaceDocToolType,
  {
    singular: string;
    plural: string;
    placeholderUrl: string;
    primaryBtnClass: string;
    badgeClass: string;
    subtitle: string;
    renderIcon: (className?: string) => ReactNode;
  }
> = {
  docs: {
    singular: 'Google Doc',
    plural: 'Google Docs',
    placeholderUrl: 'https://docs.google.com/document/d/.../edit',
    primaryBtnClass: 'bg-[#1A73E8] hover:bg-[#1557B0] text-white',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300',
    subtitle: 'Create, edit, and collaborate on live Google Documents inside NexOps',
    renderIcon: (cls) => <GoogleDocsColorIcon className={cls} />,
  },
  sheets: {
    singular: 'Google Sheet',
    plural: 'Google Sheets',
    placeholderUrl: 'https://docs.google.com/spreadsheets/d/.../edit',
    primaryBtnClass: 'bg-[#0F9D58] hover:bg-[#0B8043] text-white',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300',
    subtitle: 'Live financial spreadsheets, operational ledgers, and departmental matrices',
    renderIcon: (cls) => <GoogleSheetsColorIcon className={cls} />,
  },
  forms: {
    singular: 'Google Form',
    plural: 'Google Forms',
    placeholderUrl: 'https://docs.google.com/forms/d/.../edit',
    primaryBtnClass: 'bg-[#7248B9] hover:bg-[#5E35B1] text-white',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200 dark:border-violet-900/60 dark:bg-violet-950/60 dark:text-violet-300',
    subtitle: 'Build and fill out live Google Forms, surveys, and QA intake sheets',
    renderIcon: (cls) => <GoogleFormsColorIcon className={cls} />,
  },
};

function GoogleSignInButton({
  loading,
  onClick,
  label = 'Sign in with Google / Verify Gmail Account',
  compact = false,
}: {
  loading: boolean;
  onClick: () => void;
  label?: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className={`inline-flex items-center gap-2.5 rounded-full border border-[#747775]/40 bg-white font-medium text-[#1F1F1F] transition-colors hover:bg-[#F8FAFD] focus-visible:outline-2 focus-visible:outline-[#0B57D0] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 ${
        compact ? 'h-9 px-3.5 text-xs' : 'h-10 px-4 text-xs'
      }`}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-[#0B57D0] shrink-0 dark:text-indigo-400" />
      ) : (
        <GoogleGColorIcon className="h-4 w-4 shrink-0" />
      )}
      <span>{loading ? 'Verifying Google Account...' : label}</span>
    </button>
  );
}

function parseSenderParts(rawFrom: string): { name: string; email: string } {
  const trimmed = rawFrom.trim();
  if (!trimmed) return { name: 'Unknown Sender', email: '' };
  const match = trimmed.match(/^(.*?)<([^>]+)>$/);
  if (match) {
    const cleanName = match[1].replace(/^["']|["']$/g, '').trim();
    const cleanEmail = match[2].trim();
    return { name: cleanName || cleanEmail, email: cleanEmail };
  }
  return { name: trimmed, email: trimmed.includes('@') ? trimmed : '' };
}

function formatGmailShortDate(raw: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 12);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderLinkedEmailBody(text: string): ReactNode[] {
  const tokenRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"']+)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    if (match[1] && match[2]) {
      const safeHref = sanitizeExternalHttpUrl(match[2]);
      if (safeHref) {
        parts.push(
          <a
            key={`lnk-${keyIdx++}`}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#0B57D0] underline hover:text-[#0842A0]"
          >
            {match[1]}
          </a>,
        );
      } else {
        parts.push(match[1]);
      }
    } else if (match[3]) {
      const safeHref = sanitizeExternalHttpUrl(match[3]);
      if (safeHref) {
        parts.push(
          <a
            key={`lnk-${keyIdx++}`}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#0B57D0] underline hover:text-[#0842A0]"
          >
            {match[3]}
          </a>,
        );
      } else {
        parts.push(match[3]);
      }
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export function WorkspaceToolsView({
  activeTool,
  onSelectTool,
  activeRole,
  currentUser,
  teamMembers,
  departments,
  emails,
  links,
  googleToken,
  googleEmail,
  googleDisplayName,
  googlePhotoUrl,
  googleConnecting,
  googleAuthError,
  onGoogleSignIn,
  onGoogleDisconnect,
  onSaveEmailLog,
  onSaveWorkspaceLink,
  onDeleteWorkspaceLink,
  onNotify,
  onGmailUnreadChange,
}: WorkspaceToolsViewProps) {
  const isViewer = activeRole !== 'Admin';
  const firebaseDiagnostics = getFirebaseDiagnostics();

  const scopedEmails = useMemo(
    () => emails.filter((e) => isStrictWorkspaceEmailParticipant(e, currentUser.email)),
    [emails, currentUser.email],
  );

  // =========================================================================
  // 1. GMAIL AUTHENTIC CLIENT STATE
  // =========================================================================
  const [gmailFolder, setGmailFolder] = useState<GmailFolderKey>('inbox');
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [gmailSearchInput, setGmailSearchInput] = useState('');
  const [gmailSearchSubmitted, setGmailSearchSubmitted] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const [gmailMessages, setGmailMessages] = useState<GmailRecentMessage[]>([]);
  const [gmailLabels, setGmailLabels] = useState<GmailLabelItem[]>([]);
  const [inboxUnreadCount, setInboxUnreadCount] = useState(0);
  const [loadingMailbox, setLoadingMailbox] = useState(false);
  const [mailboxError, setMailboxError] = useState<string | null>(null);

  const [starredIds, setStarredIds] = useState<Record<string, boolean>>({});
  const [snoozedMap, setSnoozedMap] = useState<Record<string, UnifiedMailRow>>({});
  const selfMailKeySuffix = currentUser.email.trim().toLowerCase() || 'guest';
  const trashedStorageKey = `nexops_workspace_mail_trashed_${selfMailKeySuffix}`;
  const purgedStorageKey = `nexops_workspace_mail_purged_${selfMailKeySuffix}`;
  const [trashedMailMap, setTrashedMailMap] = useState<Record<string, UnifiedMailRow>>(() => {
    try {
      const raw = localStorage.getItem(trashedStorageKey);
      return raw ? (JSON.parse(raw) as Record<string, UnifiedMailRow>) : {};
    } catch {
      return {};
    }
  });
  const [purgedMailIds, setPurgedMailIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(purgedStorageKey);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [checkedRowIds, setCheckedRowIds] = useState<string[]>([]);
  const gmailSelectAllRef = useRef<HTMLInputElement | null>(null);
  const [openedMessage, setOpenedMessage] = useState<UnifiedMailRow | null>(null);
  const [loadingMessageBody, setLoadingMessageBody] = useState(false);

  useEffect(() => {
    try {
      const rawTrashed = localStorage.getItem(trashedStorageKey);
      setTrashedMailMap(rawTrashed ? (JSON.parse(rawTrashed) as Record<string, UnifiedMailRow>) : {});
    } catch {
      setTrashedMailMap({});
    }
    try {
      const rawPurged = localStorage.getItem(purgedStorageKey);
      setPurgedMailIds(rawPurged ? (JSON.parse(rawPurged) as Record<string, boolean>) : {});
    } catch {
      setPurgedMailIds({});
    }
    setCheckedRowIds([]);
  }, [trashedStorageKey, purgedStorageKey]);

  const persistTrashedMap = useCallback(
    (next: Record<string, UnifiedMailRow>) => {
      try {
        localStorage.setItem(trashedStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota restrictions
      }
    },
    [trashedStorageKey],
  );

  const persistPurgedIds = useCallback(
    (next: Record<string, boolean>) => {
      try {
        localStorage.setItem(purgedStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota restrictions
      }
    },
    [purgedStorageKey],
  );

  // Floating Bottom-Right Gmail Compose Window State
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeMinimized, setComposeMinimized] = useState(false);
  const [composeExpanded, setComposeExpanded] = useState(false);
  const [showCcField, setShowCcField] = useState(false);
  const [mailTo, setMailTo] = useState('');
  const [mailCc, setMailCc] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [mailAttachments, setMailAttachments] = useState<File[]>([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [showInsertLinkPopover, setShowInsertLinkPopover] = useState(false);
  const [composeLinkText, setComposeLinkText] = useState('');
  const [composeLinkUrl, setComposeLinkUrl] = useState('');
  const [sendingMail, setSendingMail] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // =========================================================================
  // 2. GOOGLE DOCS, SHEETS & FORMS WORKSPACE STATE
  // =========================================================================
  const [docSearch, setDocSearch] = useState('');
  const [activeDocPanel, setActiveDocPanel] = useState<'none' | 'create_api' | 'add_link'>('none');
  const [createTitle, setCreateTitle] = useState('');
  const [createDept, setCreateDept] = useState<Department>(
    currentUser.department || departments[0] || 'Operations',
  );
  const [createNotes, setCreateNotes] = useState('');
  const [creatingDoc, setCreatingDoc] = useState(false);

  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteUrl, setPasteUrl] = useState('');
  const [pasteDept, setPasteDept] = useState<Department>(
    currentUser.department || departments[0] || 'Operations',
  );
  const [pasteNotes, setPasteNotes] = useState('');
  const [adHocUrl, setAdHocUrl] = useState('');
  const [adHocActiveUrl, setAdHocActiveUrl] = useState<string | null>(null);

  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [docViewMode, setDocViewMode] = useState<'studio' | 'edit' | 'preview'>(
    isViewer ? 'preview' : 'studio',
  );
  const [viewerFullscreen, setViewerFullscreen] = useState(false);

  useEffect(() => {
    if (isViewer) {
      setDocViewMode((prev) => (prev === 'edit' ? 'preview' : prev));
      setComposeOpen(false);
      setActiveDocPanel('none');
    }
  }, [isViewer]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [liveMetadata, setLiveMetadata] = useState<GoogleResourceMetadata | null>(null);
  const [loadingMetadata, setLoadingMetadata] = useState(false);
  const [metadataError, setMetadataError] = useState<string | null>(null);

  // Explicit User Confirmation Modal (Mandatory for Workspace API mutations)
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);
  const [executingConfirm, setExecutingConfirm] = useState(false);

  const loadMailboxFolder = useCallback(
    async (folder: GmailFolderKey, searchQuery: string, labelId: string | null) => {
      if (!googleToken) return;
      if (folder === 'snoozed') {
        setMailboxError(null);
        return;
      }

      setLoadingMailbox(true);
      setMailboxError(null);
      try {
        const q = searchQuery.trim();
        let labelIds: string[] | undefined;

        if (folder === 'inbox') {
          labelIds = ['INBOX'];
        } else if (folder === 'starred') {
          labelIds = ['STARRED'];
        } else if (folder === 'sent') {
          labelIds = ['SENT'];
        } else if (folder === 'drafts') {
          labelIds = ['DRAFT'];
        } else if (folder === 'trash') {
          labelIds = ['TRASH'];
        } else if (folder === 'label' && labelId) {
          labelIds = [labelId];
        }

        const [msgs, labelInfo] = await Promise.all([
          fetchRecentGmailMessages(20, q, labelIds),
          fetchGmailLabels(),
        ]);

        setGmailMessages(msgs);
        setGmailLabels(labelInfo.labels);
        setInboxUnreadCount(labelInfo.inboxUnread);
        onGmailUnreadChange?.(labelInfo.inboxUnread);
      } catch (err) {
        setMailboxError(
          sanitizeUserFacingErrorText(
            err instanceof Error ? err.message : undefined,
            'Unable to fetch Gmail messages.',
          ),
        );
      } finally {
        setLoadingMailbox(false);
      }
    },
    [googleToken, onGmailUnreadChange],
  );

  // Automatically load real Inbox when Google account connects or folder/search changes
  useEffect(() => {
    if (activeTool === 'gmail' && googleToken) {
      void loadMailboxFolder(gmailFolder, gmailSearchSubmitted, selectedLabelId);
    }
  }, [activeTool, googleToken, gmailFolder, gmailSearchSubmitted, selectedLabelId, loadMailboxFolder]);

  const handleDisconnectClick = async () => {
    await onGoogleDisconnect();
    setGmailMessages([]);
    setGmailLabels([]);
    setInboxUnreadCount(0);
    onGmailUnreadChange?.(0);
    setOpenedMessage(null);
    setLiveMetadata(null);
  };

  // Unified list of rows for active Gmail folder
  const displayedMailRows = useMemo<UnifiedMailRow[]>(() => {
    const q = gmailSearchSubmitted.trim().toLowerCase();

    if (gmailFolder === 'trash') {
      const byId = new Map<string, UnifiedMailRow>();
      for (const row of Object.values(trashedMailMap)) {
        if (!purgedMailIds[row.id]) {
          byId.set(row.id, row);
        }
      }
      if (googleToken) {
        for (const msg of gmailMessages) {
          if (purgedMailIds[msg.id] || byId.has(msg.id)) continue;
          const parsedFrom = parseSenderParts(msg.from);
          byId.set(msg.id, {
            id: msg.id,
            source: 'gmail',
            threadId: msg.threadId,
            senderDisplay: parsedFrom.name,
            senderEmail: parsedFrom.email,
            to: msg.to,
            cc: msg.cc,
            subject: msg.subject,
            snippet: msg.snippet,
            bodyText: msg.bodyText,
            dateRaw: msg.date,
            isUnread: msg.isUnread,
            isStarred: starredIds[msg.id] ?? msg.isStarred,
            labels: msg.labelIds.filter((l) => !['UNREAD', 'STARRED', 'CATEGORY_PERSONAL'].includes(l)),
          });
        }
      }
      return Array.from(byId.values()).filter((row) => {
        if (unreadOnly && !row.isUnread) return false;
        if (!q) return true;
        return (
          row.subject.toLowerCase().includes(q) ||
          row.senderDisplay.toLowerCase().includes(q) ||
          row.to.toLowerCase().includes(q) ||
          row.snippet.toLowerCase().includes(q)
        );
      });
    }

    if (gmailFolder === 'snoozed') {
      const snoozedList = Object.values(snoozedMap).filter(
        (row) => !trashedMailMap[row.id] && !purgedMailIds[row.id],
      );
      return snoozedList.filter((row) => {
        if (unreadOnly && !row.isUnread) return false;
        if (!q) return true;
        return (
          row.subject.toLowerCase().includes(q) ||
          row.senderDisplay.toLowerCase().includes(q) ||
          row.snippet.toLowerCase().includes(q)
        );
      });
    }

    const mappedGmail: UnifiedMailRow[] = gmailMessages
      .filter((msg) => !trashedMailMap[msg.id] && !purgedMailIds[msg.id])
      .map((msg) => {
        const parsedFrom = parseSenderParts(msg.from);
        const effectiveStarred = starredIds[msg.id] ?? msg.isStarred;
        return {
          id: msg.id,
          source: 'gmail',
          threadId: msg.threadId,
          senderDisplay:
            gmailFolder === 'sent'
              ? msg.to
                ? `To: ${parseSenderParts(msg.to).name}`
                : parsedFrom.name
              : parsedFrom.name,
          senderEmail: parsedFrom.email,
          to: msg.to,
          cc: msg.cc,
          subject: msg.subject,
          snippet: msg.snippet,
          bodyText: msg.bodyText,
          dateRaw: msg.date,
          isUnread: msg.isUnread,
          isStarred: effectiveStarred,
          labels: msg.labelIds.filter((l) => !['UNREAD', 'STARRED', 'CATEGORY_PERSONAL'].includes(l)),
        };
      });

    if (gmailFolder === 'sent') {
      const seenSubjects = new Set(
        mappedGmail.map((m) => `${m.subject}::${m.to}`.toLowerCase()),
      );
      const nexopsSent: UnifiedMailRow[] = scopedEmails
        .filter(
          (e) =>
            !trashedMailMap[e.id] &&
            !purgedMailIds[e.id] &&
            !seenSubjects.has(`${e.subject}::${e.toRecipients}`.toLowerCase()),
        )
        .map((e) => ({
          id: e.id,
          source: 'nexops_log',
          senderDisplay: `To: ${e.toRecipients}`,
          senderEmail: e.senderEmail,
          to: e.toRecipients,
          cc: e.ccRecipients,
          subject: e.subject,
          snippet: e.body.replace(/\s+/g, ' ').slice(0, 140),
          bodyText: e.body,
          dateRaw: e.sentAt,
          isUnread: false,
          isStarred: starredIds[e.id] ?? false,
          labels: ['SENT'],
          deliveryMethod: e.deliveryMethod,
          attachments: e.attachments,
        }));

      const combined = [...mappedGmail, ...nexopsSent];
      return combined.filter((row) => {
        if (unreadOnly && !row.isUnread) return false;
        if (!q) return true;
        return (
          row.subject.toLowerCase().includes(q) ||
          row.senderDisplay.toLowerCase().includes(q) ||
          row.to.toLowerCase().includes(q) ||
          row.snippet.toLowerCase().includes(q)
        );
      });
    }

    return mappedGmail.filter((row) => {
      if (unreadOnly && !row.isUnread) return false;
      return true;
    });
  }, [
    gmailFolder,
    gmailMessages,
    scopedEmails,
    starredIds,
    snoozedMap,
    trashedMailMap,
    purgedMailIds,
    googleToken,
    gmailSearchSubmitted,
    unreadOnly,
  ]);

  const validCheckedRowIds = useMemo(() => {
    const visibleSet = new Set(displayedMailRows.map((r) => r.id));
    return checkedRowIds.filter((id) => visibleSet.has(id));
  }, [checkedRowIds, displayedMailRows]);

  const allGmailRowsSelected =
    displayedMailRows.length > 0 && validCheckedRowIds.length === displayedMailRows.length;
  const someGmailRowsSelected =
    validCheckedRowIds.length > 0 && validCheckedRowIds.length < displayedMailRows.length;

  useEffect(() => {
    if (gmailSelectAllRef.current) {
      gmailSelectAllRef.current.indeterminate = someGmailRowsSelected;
    }
  }, [someGmailRowsSelected]);

  const toggleCheckWorkspaceRow = (rowId: string) => {
    setCheckedRowIds((prev) =>
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId],
    );
  };

  const toggleSelectAllWorkspaceRows = () => {
    if (displayedMailRows.length === 0) return;
    if (allGmailRowsSelected) {
      setCheckedRowIds([]);
    } else {
      setCheckedRowIds(displayedMailRows.map((r) => r.id));
    }
  };

  const handleMoveWorkspaceRowsToTrash = (rows: UnifiedMailRow[]) => {
    if (rows.length === 0) return;
    setTrashedMailMap((prev) => {
      const next = { ...prev };
      for (const row of rows) {
        next[row.id] = row;
      }
      persistTrashedMap(next);
      return next;
    });
    const rowIdSet = new Set(rows.map((r) => r.id));
    setSnoozedMap((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const id of rowIdSet) {
        if (next[id]) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setCheckedRowIds((prev) => prev.filter((id) => !rowIdSet.has(id)));
    if (openedMessage && rowIdSet.has(openedMessage.id)) {
      setOpenedMessage(null);
    }
    onNotify(
      'Success!',
      `${rows.length} email${rows.length === 1 ? '' : 's'} moved to Deleted.`,
      'success',
    );
  };

  const handleRestoreWorkspaceRows = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    setTrashedMailMap((prev) => {
      const next = { ...prev };
      for (const id of idSet) {
        delete next[id];
      }
      persistTrashedMap(next);
      return next;
    });
    setCheckedRowIds((prev) => prev.filter((id) => !idSet.has(id)));
    if (openedMessage && idSet.has(openedMessage.id)) {
      setOpenedMessage(null);
    }
    onNotify(
      'Success!',
      `${ids.length} email${ids.length === 1 ? '' : 's'} restored from Deleted.`,
      'success',
    );
  };

  const handlePermanentDeleteWorkspaceRows = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    setTrashedMailMap((prev) => {
      const next = { ...prev };
      for (const id of idSet) {
        delete next[id];
      }
      persistTrashedMap(next);
      return next;
    });
    setPurgedMailIds((prev) => {
      const next = { ...prev };
      for (const id of idSet) {
        next[id] = true;
      }
      persistPurgedIds(next);
      return next;
    });
    setCheckedRowIds((prev) => prev.filter((id) => !idSet.has(id)));
    if (openedMessage && idSet.has(openedMessage.id)) {
      setOpenedMessage(null);
    }
    onNotify(
      'Success!',
      `${ids.length} email${ids.length === 1 ? '' : 's'} permanently deleted.`,
      'success',
    );
  };

  const handleOpenEmailRow = async (row: UnifiedMailRow) => {
    setOpenedMessage(row);
    if (row.source === 'gmail' && !row.bodyText && googleToken) {
      setLoadingMessageBody(true);
      try {
        const full = await fetchGmailMessageDetail(row.id);
        setOpenedMessage((prev) =>
          prev && prev.id === row.id
            ? {
                ...prev,
                bodyText: full.bodyText || row.snippet,
                cc: full.cc || row.cc,
                attachments: full.attachments,
              }
            : prev,
        );
      } catch {
        // Fallback to snippet silently
      } finally {
        setLoadingMessageBody(false);
      }
    }
  };

  const handleToggleStar = (id: string, current: boolean) => {
    if (isViewer) return;
    setStarredIds((prev) => ({ ...prev, [id]: !current }));
    setOpenedMessage((prev) => (prev && prev.id === id ? { ...prev, isStarred: !current } : prev));
  };

  const handleToggleSnooze = (row: UnifiedMailRow) => {
    if (isViewer) return;
    setSnoozedMap((prev) => {
      const next = { ...prev };
      if (next[row.id]) {
        delete next[row.id];
        onNotify('Removed from Snoozed', row.subject, 'info');
      } else {
        next[row.id] = row;
        onNotify('Snoozed for Follow-Up', `${row.subject} moved to Snoozed list.`, 'info');
      }
      return next;
    });
  };

  const handleSelectFolder = (folder: GmailFolderKey, labelId: string | null = null) => {
    setGmailFolder(folder);
    setSelectedLabelId(labelId);
    setOpenedMessage(null);
    setCheckedRowIds([]);
  };

  const handleGmailSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setGmailSearchSubmitted(gmailSearchInput.trim());
    setOpenedMessage(null);
  };

  const handleOpenCompose = (prefill?: {
    to?: string;
    subject?: string;
    body?: string;
    cc?: string;
  }) => {
    if (isViewer) return;
    if (prefill) {
      if (prefill.to !== undefined) setMailTo(prefill.to);
      if (prefill.cc !== undefined) {
        setMailCc(prefill.cc);
        setShowCcField(Boolean(prefill.cc));
      }
      if (prefill.subject !== undefined) setMailSubject(prefill.subject);
      if (prefill.body !== undefined) setMailBody(prefill.body);
    }
    setComposeOpen(true);
    setComposeMinimized(false);
  };

  const appendComposeAttachments = useCallback(
    (incoming: File[]) => {
      if (isViewer || incoming.length === 0) return;
      const MAX_TOTAL_BYTES = 18 * 1024 * 1024; // Safe ceiling for Gmail API raw MIME base64
      setMailAttachments((prev) => {
        const currentTotal = prev.reduce((acc, f) => acc + f.size, 0);
        let running = currentTotal;
        const accepted: File[] = [];
        for (const f of incoming) {
          if (running + f.size > MAX_TOTAL_BYTES) {
            onNotify(
              'Attachment Size Limit',
              `"${f.name}" exceeds the 18 MB Gmail API attachment payload ceiling.`,
              'warning',
            );
            continue;
          }
          accepted.push(f);
          running += f.size;
        }
        if (accepted.length > 0) {
          onNotify(
            `${accepted.length} File${accepted.length === 1 ? '' : 's'} Attached`,
            accepted.map((a) => a.name).join(', '),
            'info',
          );
        }
        return [...prev, ...accepted];
      });
    },
    [isViewer, onNotify],
  );

  const handleComposePaste = (e: ClipboardEvent<HTMLElement>) => {
    if (isViewer) return;
    const filesFromClipboard: File[] = [];
    const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');

    if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
      for (let i = 0; i < e.clipboardData.files.length; i += 1) {
        const f = e.clipboardData.files[i];
        if (!f) continue;
        if (!f.name || f.name === 'image.png' || f.name === 'blob') {
          const ext = f.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png';
          filesFromClipboard.push(
            new File([f], `pasted-file-${stamp}-${i + 1}.${ext}`, {
              type: f.type || 'image/png',
            }),
          );
        } else {
          filesFromClipboard.push(f);
        }
      }
    } else if (e.clipboardData?.items) {
      for (let i = 0; i < e.clipboardData.items.length; i += 1) {
        const item = e.clipboardData.items[i];
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) {
            const ext = f.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'bin';
            const fileName =
              f.name && f.name !== 'image.png'
                ? f.name
                : `clipboard-paste-${stamp}-${i + 1}.${ext}`;
            filesFromClipboard.push(
              new File([f], fileName, { type: f.type || 'application/octet-stream' }),
            );
          }
        }
      }
    }

    if (filesFromClipboard.length > 0) {
      e.preventDefault();
      appendComposeAttachments(filesFromClipboard);
    }
  };

  const handleComposeDragOver = (e: DragEvent<HTMLFormElement>) => {
    if (isViewer) return;
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      setIsDraggingFiles(true);
    }
  };

  const handleComposeDragLeave = (e: DragEvent<HTMLFormElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDraggingFiles(false);
    }
  };

  const handleComposeDrop = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    if (isViewer) return;
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      appendComposeAttachments(Array.from(e.dataTransfer.files));
    }
  };

  const handleInsertLinkInCompose = (e: FormEvent) => {
    e.preventDefault();
    const rawUrl = composeLinkUrl.trim();
    if (!rawUrl) return;
    const normalized =
      rawUrl.startsWith('http://') || rawUrl.startsWith('https://')
        ? rawUrl
        : `https://${rawUrl}`;
    const snippet = composeLinkText.trim()
      ? `[${composeLinkText.trim()}](${normalized})`
      : normalized;

    const textarea = bodyTextareaRef.current;
    if (textarea && typeof textarea.selectionStart === 'number') {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const before = mailBody.slice(0, start);
      const after = mailBody.slice(end);
      const spacer = before && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : '';
      setMailBody(`${before}${spacer}${snippet} ${after}`);
    } else {
      setMailBody((prev) => (prev ? `${prev}\n${snippet}` : snippet));
    }
    setComposeLinkText('');
    setComposeLinkUrl('');
    setShowInsertLinkPopover(false);
  };

  const handleRequestGmailSend = (e: FormEvent) => {
    e.preventDefault();
    if (!mailTo.trim() || !mailTo.includes('@')) {
      onNotify('Recipient Required', 'Enter a valid recipient email address in To.', 'warning');
      return;
    }
    if (!mailSubject.trim()) {
      onNotify('Subject Required', 'Enter an email subject line before sending.', 'warning');
      return;
    }
    if (!mailBody.trim()) {
      onNotify('Message Body Required', 'Write email message content before sending.', 'warning');
      return;
    }
    if (!googleToken) {
      onNotify(
        'Verify Gmail Account First',
        'Click "Sign in with Google / Verify Gmail Account" to send directly via Gmail API, or use Mail App.',
        'warning',
      );
      return;
    }

    setConfirmation({
      kind: 'send_gmail',
      to: mailTo.trim(),
      cc: mailCc.trim(),
      subject: mailSubject.trim(),
      body: mailBody.trim(),
      fromEmail: googleEmail || currentUser.email,
      fromName: googleDisplayName || currentUser.name,
      attachments: mailAttachments,
    });
  };

  const handleMailtoDispatchLog = () => {
    if (!mailTo.trim() || !mailSubject.trim()) {
      onNotify(
        'To & Subject Required',
        'Fill in at least Recipient (To) and Subject before opening your mail app.',
        'warning',
      );
      return;
    }
    if (mailAttachments.length > 0) {
      onNotify(
        'Verify Gmail Account to Send Attachments',
        'Standard mailto: links cannot send attached files. Click "Sign in with Google" to transmit attachments via Gmail API.',
        'warning',
      );
      return;
    }

    const params = new URLSearchParams();
    if (mailCc.trim()) params.set('cc', mailCc.trim());
    params.set('subject', mailSubject.trim());
    params.set('body', mailBody.trim());
    const mailtoHref = `mailto:${encodeURIComponent(mailTo.trim())}?${params.toString()}`;

    const a = document.createElement('a');
    a.href = mailtoHref;
    a.click();

    const log: WorkspaceEmailLog = {
      id: `eml-${Date.now()}`,
      senderEmail: googleEmail || currentUser.email,
      senderName: currentUser.name,
      toRecipients: mailTo.trim(),
      ccRecipients: mailCc.trim(),
      subject: mailSubject.trim(),
      body: mailBody.trim(),
      deliveryMethod: 'Mail Client (mailto)',
      status: 'Dispatched via Mail Client',
      sentAt: new Date().toISOString(),
    };
    onSaveEmailLog(log);
    setComposeOpen(false);
  };

  const applyEmailTemplate = (template: 'followup' | 'sla' | 'digest') => {
    if (template === 'followup') {
      setMailSubject('[NexOps] Operational Request QA Review Follow-Up');
      setMailBody(
        `Hello,\n\nPlease review the pending operational request assigned in NexOps Enterprise Hub and confirm QA verification at your earliest convenience.\n\nBest regards,\n${currentUser.name}\n${currentUser.signOffTitle || currentUser.title}`,
      );
    } else if (template === 'sla') {
      setMailSubject('[URGENT SLA] Escalation Notice — Action Required');
      setMailBody(
        `Hello Team,\n\nAn active deliverable is approaching or has breached its SLA target window. Kindly inspect the item inside NexOps Enterprise Hub and record your Stage sign-off.\n\nRegards,\n${currentUser.name}\n${currentUser.department}`,
      );
    } else {
      setMailSubject('[NexOps Weekly] Departmental Operations Summary');
      setMailBody(
        `Team,\n\nHere is our weekly operations summary across active requests, budget utilization, and SOP compliance items.\n\n1. Priority Deliverables:\n2. Open Action Items:\n3. Upcoming Milestones:\n\nBest regards,\n${currentUser.name}`,
      );
    }
  };

  // =========================================================================
  // DOCS / SHEETS / FORMS HANDLERS (100% In-App, No External Tabs)
  // =========================================================================
  const docTool: WorkspaceDocToolType = activeTool === 'gmail' ? 'docs' : activeTool;
  const docMeta = DOC_TOOL_META[docTool];

  const filteredLinks = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return links.filter((link) => {
      if (link.toolType !== docTool) return false;
      if (!q) return true;
      return (
        link.title.toLowerCase().includes(q) ||
        link.department.toLowerCase().includes(q) ||
        link.addedBy.toLowerCase().includes(q) ||
        link.notes.toLowerCase().includes(q)
      );
    });
  }, [links, docTool, docSearch]);

  const selectedLink = useMemo(() => {
    if (selectedLinkId) {
      const match = filteredLinks.find((l) => l.id === selectedLinkId);
      if (match) return match;
    }
    return filteredLinks[0] ?? null;
  }, [filteredLinks, selectedLinkId]);

  const activeDocumentUrl = adHocActiveUrl || selectedLink?.url || null;
  const activeDocumentTitle = adHocActiveUrl
    ? `Live Embedded ${docMeta.singular}`
    : selectedLink?.title || docMeta.singular;

  useEffect(() => {
    setLiveMetadata(null);
    setMetadataError(null);
    setViewerFullscreen(false);
  }, [selectedLink?.id, activeTool, adHocActiveUrl]);

  const selectedStudioDocId = adHocActiveUrl
    ? `adhoc-${btoa(unescape(encodeURIComponent(adHocActiveUrl))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`
    : selectedLink?.id || `default-${docTool}`;
  const isGoogleHttpUrl = Boolean(
    activeDocumentUrl &&
      (activeDocumentUrl.startsWith('https://') || activeDocumentUrl.startsWith('http://')),
  );

  useEffect(() => {
    if (isViewer) {
      setDocViewMode(isGoogleHttpUrl ? 'preview' : 'studio');
    } else if (!isGoogleHttpUrl) {
      setDocViewMode('studio');
    }
  }, [isViewer, isGoogleHttpUrl, selectedLink?.id, activeTool]);

  const handleQuickCreateInApp = () => {
    if (isViewer) return;
    const dateStamp = new Date().toLocaleDateString([], { month: 'short', day: 'numeric' });
    const defaultTitle = `NexOps ${docMeta.singular} — ${dateStamp}`;

    if (!googleToken) {
      // Immediately create an interactive NexOps Studio Doc / Sheet / Form right inside the app!
      const now = new Date().toISOString();
      const id = `lnk-${Date.now()}`;
      const newLink: WorkspaceSavedLink = {
        id,
        toolType: docTool,
        title: defaultTitle,
        url: `nexops://studio/${docTool}/${id}`,
        department: currentUser.department || departments[0] || 'Operations',
        notes: `Interactive ${docMeta.singular} Studio`,
        addedBy: currentUser.name,
        createdAt: now,
        updatedAt: now,
      };
      onSaveWorkspaceLink(newLink);
      setAdHocActiveUrl(null);
      setSelectedLinkId(newLink.id);
      setDocViewMode('studio');
      onNotify(
        `${docMeta.singular} Studio Created`,
        'Opened full interactive toolbar editor directly inside NexOps.',
        'success',
      );
      return;
    }

    setConfirmation({
      kind: 'create_google_doc',
      toolType: docTool,
      title: createTitle.trim() || defaultTitle,
      department: currentUser.department || departments[0] || 'Operations',
      notes: createNotes.trim(),
    });
  };

  const handleRequestCreateGoogleDoc = (e: FormEvent) => {
    e.preventDefault();
    if (isViewer) return;
    if (!createTitle.trim()) {
      onNotify(
        'Document Title Required',
        `Enter a title for the new ${docMeta.singular}.`,
        'warning',
      );
      return;
    }
    if (!googleToken) {
      onNotify(
        'Verify Google Account First',
        'Click "Sign in with Google / Verify Gmail Account" above to create live Docs, Sheets, and Forms inside NexOps.',
        'warning',
      );
      return;
    }

    setConfirmation({
      kind: 'create_google_doc',
      toolType: docTool,
      title: createTitle.trim(),
      department: createDept,
      notes: createNotes.trim(),
    });
  };

  const handleSavePastedLink = (e: FormEvent) => {
    e.preventDefault();
    if (isViewer) return;
    const cleanTitle = pasteTitle.trim();
    const cleanUrl = pasteUrl.trim();
    if (!cleanTitle) {
      onNotify('Title Required', 'Provide a title for this shared document.', 'warning');
      return;
    }
    if (!cleanUrl || (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('http://'))) {
      onNotify('Valid URL Required', 'Paste a valid https:// Google URL.', 'warning');
      return;
    }

    const now = new Date().toISOString();
    const fileId = extractGoogleFileId(docTool, cleanUrl) ?? undefined;
    const newLink: WorkspaceSavedLink = {
      id: `lnk-${Date.now()}`,
      toolType: docTool,
      title: cleanTitle,
      url: cleanUrl,
      googleFileId: fileId,
      department: pasteDept,
      notes: pasteNotes.trim(),
      addedBy: currentUser.name,
      createdAt: now,
      updatedAt: now,
    };

    onSaveWorkspaceLink(newLink);
    setAdHocActiveUrl(null);
    setSelectedLinkId(newLink.id);
    setPasteTitle('');
    setPasteUrl('');
    setPasteNotes('');
    setActiveDocPanel('none');
  };

  const handleQuickPreviewAdHocUrl = (e: FormEvent) => {
    e.preventDefault();
    const url = adHocUrl.trim();
    if (!url || (!url.startsWith('https://') && !url.startsWith('http://'))) {
      onNotify('Valid Google URL Required', `Paste a valid ${docMeta.placeholderUrl}`, 'warning');
      return;
    }
    setAdHocActiveUrl(url);
  };

  const handleExecuteConfirmedAction = async () => {
    if (!confirmation) return;
    if (confirmation.kind === 'create_google_doc' && !confirmation.title.trim()) {
      onNotify('Title Required', 'Provide a title before creating the document.', 'warning');
      return;
    }

    setExecutingConfirm(true);
    try {
      if (confirmation.kind === 'send_gmail') {
        setSendingMail(true);
        const sentRes = await sendEmailViaGmailApi({
          fromEmail: confirmation.fromEmail,
          fromName: confirmation.fromName,
          to: confirmation.to,
          cc: confirmation.cc,
          subject: confirmation.subject,
          body: confirmation.body,
          attachments: confirmation.attachments,
        });

        const attachmentMeta: WorkspaceEmailAttachmentMeta[] = confirmation.attachments.map(
          (f) => ({
            name: f.name,
            size: f.size,
            mimeType: f.type || 'application/octet-stream',
          }),
        );

        const emailLog: WorkspaceEmailLog = {
          id: `eml-${Date.now()}`,
          senderEmail: confirmation.fromEmail,
          senderName: confirmation.fromName,
          toRecipients: confirmation.to,
          ccRecipients: confirmation.cc,
          subject: confirmation.subject,
          body: confirmation.body,
          attachments: attachmentMeta.length > 0 ? attachmentMeta : undefined,
          deliveryMethod: 'Gmail API',
          gmailMessageId: sentRes.id,
          status: 'Sent',
          sentAt: new Date().toISOString(),
        };
        onSaveEmailLog(emailLog);
        setMailTo('');
        setMailCc('');
        setMailSubject('');
        setMailBody('');
        setMailAttachments([]);
        setComposeOpen(false);
        if (gmailFolder === 'sent') {
          void loadMailboxFolder('sent', gmailSearchSubmitted, null);
        }
      } else if (confirmation.kind === 'create_google_doc') {
        setCreatingDoc(true);
        const created =
          confirmation.toolType === 'docs'
            ? await createGoogleDoc(confirmation.title.trim())
            : confirmation.toolType === 'sheets'
              ? await createGoogleSheet(confirmation.title.trim())
              : await createGoogleForm(confirmation.title.trim());

        const now = new Date().toISOString();
        const savedLink: WorkspaceSavedLink = {
          id: `lnk-${Date.now()}`,
          toolType: confirmation.toolType,
          title: created.title,
          url: created.url,
          googleFileId: created.fileId,
          department: confirmation.department,
          notes: confirmation.notes,
          addedBy: currentUser.name,
          createdAt: now,
          updatedAt: now,
        };
        onSaveWorkspaceLink(savedLink);
        setAdHocActiveUrl(null);
        setSelectedLinkId(savedLink.id);
        setDocViewMode('studio');
        setCreateTitle('');
        setCreateNotes('');
        setActiveDocPanel('none');
      } else if (confirmation.kind === 'delete_link') {
        onDeleteWorkspaceLink(confirmation.link.id);
        if (selectedLinkId === confirmation.link.id) {
          setSelectedLinkId(null);
        }
      }
      setConfirmation(null);
    } catch (err) {
      onNotify(
        'Google Workspace Operation Failed',
        sanitizeUserFacingErrorText(
          err instanceof Error ? err.message : undefined,
          'Unable to complete Google Workspace request.',
        ),
        'error',
      );
    } finally {
      setExecutingConfirm(false);
      setSendingMail(false);
      setCreatingDoc(false);
    }
  };

  const handleInspectLiveMetadata = async () => {
    if (!activeDocumentUrl) return;
    const fileId =
      (!adHocActiveUrl ? selectedLink?.googleFileId : undefined) ||
      extractGoogleFileId(docTool, activeDocumentUrl);
    if (!fileId) {
      setMetadataError('Could not extract a Google File ID from this URL.');
      return;
    }
    setLoadingMetadata(true);
    setMetadataError(null);
    try {
      const meta = await fetchGoogleResourceMetadata(docTool, fileId);
      setLiveMetadata(meta);
    } catch (err) {
      setMetadataError(
        sanitizeUserFacingErrorText(
          err instanceof Error ? err.message : undefined,
          'Unable to fetch file metadata from Google API.',
        ),
      );
    } finally {
      setLoadingMetadata(false);
    }
  };

  const handleCopyUrl = async (urlToCopy: string, idKey: string) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedId(idKey);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      onNotify('Copy Failed', 'Select and copy the URL manually.', 'warning');
    }
  };

  const snoozedCount = Object.keys(snoozedMap).length;

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 overflow-x-clip">
      {/* Top Google Workspace Switcher + Unified Verified Google Account Banner */}
      <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-2xs sm:px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {TOOL_TABS.map((tab) => {
              const isSelected = activeTool === tab.id;
              const count =
                tab.id === 'gmail'
                  ? inboxUnreadCount || scopedEmails.length
                  : links.filter((l) => l.toolType === tab.id).length;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTool(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-[#C2E7FF] bg-[#EDF2FA] text-[#001D35] shadow-2xs dark:border-indigo-700/70 dark:bg-indigo-950/60 dark:text-indigo-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.renderIcon('h-4 w-4 shrink-0')}
                  <span>{tab.label}</span>
                  {count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        isSelected
                          ? 'bg-white text-[#0B57D0] dark:bg-indigo-900/70 dark:text-indigo-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {googleToken ? (
              <>
                <div
                  title="Verified Google session shared across Gmail, Docs, Sheets, and Forms"
                  className="inline-flex max-w-full min-w-0 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 py-1 pr-3 pl-1.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
                >
                  <UserAvatar
                    name={googleDisplayName || googleEmail || 'Google User'}
                    avatarUrl={googlePhotoUrl}
                    sizeClass="h-6 w-6 shrink-0"
                    roundedClass="rounded-full"
                  />
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                  <span className="max-w-[160px] truncate font-semibold sm:max-w-[200px]">
                    {googleEmail || 'Google Verified'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDisconnectClick()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Disconnect</span>
                </button>
              </>
            ) : (
              <GoogleSignInButton
                loading={googleConnecting}
                onClick={() => void onGoogleSignIn()}
                label="Sign in with Google / Verify Gmail Account"
                compact
              />
            )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 1. AUTHENTIC GOOGLE GMAIL INTERFACE (100% IN-APP)                   */}
      {/* =================================================================== */}
      {activeTool === 'gmail' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F6F8FC] shadow-xs dark:border-slate-800 dark:bg-slate-950">
          {/* Authentic Gmail Top Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 bg-[#F6F8FC] px-3 py-2.5 sm:px-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex min-w-0 items-center gap-2.5">
              <GmailColorIcon className="h-7 w-7 shrink-0" />
              <span className="font-display text-lg font-medium tracking-tight text-[#444746] dark:text-slate-200">
                Gmail
              </span>
            </div>

            {/* Gmail Pill Search Bar (Shown after Google sign-in / verification) */}
            {googleToken && (
              <form
                onSubmit={handleGmailSearchSubmit}
                className="flex h-11 w-full min-w-0 max-w-2xl flex-1 items-center gap-2 rounded-full bg-[#EAF1FB] px-3.5 transition-[background-color,box-shadow] focus-within:bg-white focus-within:shadow-md sm:min-w-[240px] sm:px-4 dark:border dark:border-slate-800 dark:bg-slate-900 dark:focus-within:border-indigo-500 dark:focus-within:bg-slate-900"
              >
              <button
                type="submit"
                aria-label="Search mail"
                className="rounded-full p-1 text-[#444746] hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Search className="h-4 w-4" />
              </button>
              <input
                type="text"
                value={gmailSearchInput}
                onChange={(e) => {
                  setGmailSearchInput(e.target.value);
                  if (!e.target.value.trim()) setGmailSearchSubmitted('');
                }}
                placeholder="Search mail"
                className="w-full bg-transparent text-sm text-[#1F1F1F] caret-[#1F1F1F] placeholder:text-slate-600 focus:outline-none dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400"
              />
              {gmailSearchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setGmailSearchInput('');
                    setGmailSearchSubmitted('');
                  }}
                  aria-label="Clear mail search"
                  className="rounded-full p-1 text-[#444746] hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </form>
            )}

            {/* Right Status & In-App Refresh */}
            <div className="flex items-center gap-2">
              {googleToken && (
                <button
                  type="button"
                  onClick={() =>
                    void loadMailboxFolder(gmailFolder, gmailSearchSubmitted, selectedLabelId)
                  }
                  disabled={loadingMailbox}
                  title="Refresh Gmail messages"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-[#444746] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingMailbox ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              )}
            </div>
          </div>

          {/* Gmail Main Body: Gated Behind Google Sign-In / Verification */}
          {!googleToken ? (
            <div className="flex min-h-[420px] flex-col items-center justify-center bg-white px-5 py-12 text-center dark:bg-slate-900 sm:px-8">
              <div className="mx-auto flex w-full max-w-md flex-col items-center rounded-2xl border border-blue-100 bg-[#EDF2FA]/75 p-6 shadow-xs sm:p-8 dark:border-indigo-900/50 dark:bg-slate-950">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                  <GmailColorIcon className="h-7 w-7" />
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-[#0F172A] dark:text-slate-100">
                  Verify Your Google Account to Open Email
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Sign in and verify your Google account to unlock your Inbox, folders, labels, and participant-private corporate emails inside NexOps.
                </p>

                <div className="mt-5 flex justify-center">
                  <GoogleSignInButton
                    loading={googleConnecting}
                    onClick={() => void onGoogleSignIn()}
                    label="Sign in with Google / Verify Gmail Account"
                  />
                </div>

                {(!firebaseDiagnostics.configured || googleAuthError) && (
                  <div className="mt-4 flex w-full items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-left text-[11px] text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-100">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 break-words">
                      <p className="font-bold">
                        {!firebaseDiagnostics.configured
                          ? 'Firebase Environment Configuration Incomplete'
                          : 'Google Sign-In Diagnostic'}
                      </p>
                      <p className="mt-0.5 leading-relaxed">
                        {!firebaseDiagnostics.configured
                          ? firebaseDiagnostics.diagnosticMessage
                          : googleAuthError}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
          <div className="flex min-h-[500px] flex-col md:min-h-[610px] md:flex-row">
            {/* Left Gmail Sub-Navigation Panel (Revealed after Sign-In) */}
            <aside className="w-full shrink-0 border-b border-slate-200/80 bg-[#F6F8FC] p-3 md:w-56 md:border-r md:border-b-0 dark:border-slate-800 dark:bg-slate-950">
              {!isViewer ? (
                <button
                  type="button"
                  onClick={() => handleOpenCompose()}
                  className="mb-3 inline-flex h-10 items-center gap-2.5 rounded-2xl bg-[#C2E7FF] px-4 text-sm font-semibold text-[#001D35] shadow-xs transition-[box-shadow,background-color] hover:shadow-md md:h-12 md:gap-3 md:px-5 dark:bg-indigo-600 dark:text-white dark:hover:bg-indigo-500"
                >
                  <Pencil className="h-4 w-4" />
                  <span>Compose</span>
                </button>
              ) : (
                <div className="mb-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  Read-Only Mail Access
                </div>
              )}

              <div className="flex flex-wrap gap-1 md:block md:space-y-0.5">
                {[
                  {
                    id: 'inbox' as const,
                    label: 'Inbox',
                    icon: Inbox,
                    badge: inboxUnreadCount > 0 ? inboxUnreadCount : undefined,
                  },
                  {
                    id: 'starred' as const,
                    label: 'Starred',
                    icon: Star,
                  },
                  {
                    id: 'snoozed' as const,
                    label: 'Snoozed',
                    icon: Clock,
                    badge: snoozedCount > 0 ? snoozedCount : undefined,
                  },
                  {
                    id: 'sent' as const,
                    label: 'Sent',
                    icon: Send,
                    badge:
                      !googleToken &&
                      scopedEmails.filter((e) => !trashedMailMap[e.id] && !purgedMailIds[e.id])
                        .length > 0
                        ? scopedEmails.filter((e) => !trashedMailMap[e.id] && !purgedMailIds[e.id])
                            .length
                        : undefined,
                  },
                  {
                    id: 'drafts' as const,
                    label: 'Drafts',
                    icon: FileEdit,
                  },
                  {
                    id: 'trash' as const,
                    label: 'Deleted',
                    icon: Trash2,
                    badge:
                      Object.keys(trashedMailMap).length > 0
                        ? Object.keys(trashedMailMap).length
                        : undefined,
                  },
                ].map((folder) => {
                  const Icon = folder.icon;
                  const active = gmailFolder === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => handleSelectFolder(folder.id)}
                      className={`flex items-center justify-between gap-2 rounded-full px-3.5 py-1.5 text-xs transition-colors md:w-full md:px-4 md:py-2 ${
                        active
                          ? 'bg-[#D3E3FD] font-bold text-[#001D35] dark:bg-indigo-950/70 dark:text-indigo-200'
                          : 'font-medium text-[#444746] hover:bg-[#EAEFF8] dark:text-slate-300 dark:hover:bg-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2 md:gap-3">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{folder.label}</span>
                      </span>
                      {typeof folder.badge === 'number' && folder.badge > 0 && (
                        <span className="font-mono text-[11px] font-bold tabular-nums">
                          {folder.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Gmail Labels Section */}
              <div className="mt-4 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                <p className="px-4 pb-1.5 text-[11px] font-semibold tracking-wide text-[#444746] dark:text-slate-400">
                  Labels
                </p>
                {gmailLabels.length === 0 ? (
                  <div className="space-y-0.5">
                    {[
                      { id: 'IMPORTANT', name: 'Important' },
                      { id: 'CATEGORY_UPDATES', name: 'Updates' },
                    ].map((sysLbl) => (
                      <button
                        key={sysLbl.id}
                        type="button"
                        onClick={() => handleSelectFolder('label', sysLbl.id)}
                        className="flex w-full items-center gap-3 rounded-full px-4 py-1.5 text-xs font-medium text-[#444746] hover:bg-[#EAEFF8] dark:text-slate-300 dark:hover:bg-slate-900"
                      >
                        <Tag className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{sysLbl.name}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="max-h-44 space-y-0.5 overflow-y-auto">
                    {gmailLabels.map((lbl) => {
                      const active = gmailFolder === 'label' && selectedLabelId === lbl.id;
                      return (
                        <button
                          key={lbl.id}
                          type="button"
                          onClick={() => handleSelectFolder('label', lbl.id)}
                          className={`flex w-full items-center gap-3 rounded-full px-4 py-1.5 text-xs transition-colors ${
                            active
                              ? 'bg-[#D3E3FD] font-bold text-[#001D35] dark:bg-indigo-950/70 dark:text-indigo-200'
                              : 'font-medium text-[#444746] hover:bg-[#EAEFF8] dark:text-slate-300 dark:hover:bg-slate-900'
                          }`}
                        >
                          <Tag className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{lbl.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>

            {/* Right Main Email Pane (White Rounded Material Canvas) */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white md:m-2 md:ml-0 md:rounded-2xl md:border md:border-slate-200/70 dark:bg-slate-900 dark:md:border-slate-800">
              {openedMessage ? (
                /* ================= FULL EMAIL READER VIEW ================= */
                <div className="flex flex-1 flex-col">
                  {/* Reader Action Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOpenedMessage(null)}
                        title="Back to message list"
                        className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#444746] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Back</span>
                      </button>
                      {!isViewer && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleStar(openedMessage.id, openedMessage.isStarred)}
                            title="Toggle Star"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                openedMessage.isStarred
                                  ? 'fill-[#F4B400] text-[#F4B400]'
                                  : 'text-[#444746] dark:text-slate-400'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSnooze(openedMessage)}
                            title="Snooze for Follow-up"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#444746] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Clock
                              className={`h-4 w-4 ${
                                snoozedMap[openedMessage.id] ? 'text-[#0B57D0] dark:text-indigo-400' : ''
                              }`}
                            />
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isViewer && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenCompose({
                                to: openedMessage.senderEmail || openedMessage.to,
                                subject: openedMessage.subject.startsWith('Re:')
                                  ? openedMessage.subject
                                  : `Re: ${openedMessage.subject}`,
                                body: `\n\n--- Original Message ---\nFrom: ${openedMessage.senderDisplay}\nDate: ${openedMessage.dateRaw}\n\n${openedMessage.bodyText || openedMessage.snippet}`,
                              })
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 px-3 text-xs font-semibold text-[#444746] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Reply className="h-3.5 w-3.5" />
                            <span>Reply</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenCompose({
                                to: '',
                                subject: openedMessage.subject.startsWith('Fwd:')
                                  ? openedMessage.subject
                                  : `Fwd: ${openedMessage.subject}`,
                                body: `\n\n--- Forwarded Message ---\nFrom: ${openedMessage.senderDisplay}\nSubject: ${openedMessage.subject}\n\n${openedMessage.bodyText || openedMessage.snippet}`,
                              })
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 px-3 text-xs font-semibold text-[#444746] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Forward className="h-3.5 w-3.5" />
                            <span>Forward</span>
                          </button>
                        </>
                      )}
                      {gmailFolder === 'trash' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRestoreWorkspaceRows([openedMessage.id])}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePermanentDeleteWorkspaceRows([openedMessage.id])}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete Forever</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleMoveWorkspaceRowsToTrash([openedMessage])}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Full Email Subject + Sender Metadata + Body */}
                  <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-normal text-[#1F1F1F] dark:text-slate-100">
                        {openedMessage.subject}
                      </h2>
                      {openedMessage.labels.slice(0, 3).map((lbl, idx) => (
                        <span
                          key={`${lbl}-${idx}`}
                          className="rounded bg-[#E8EAED] px-2 py-0.5 text-[10px] font-semibold text-[#444746] dark:bg-slate-800 dark:text-slate-300"
                        >
                          {lbl}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B57D0] text-sm font-bold text-white">
                          {openedMessage.senderDisplay.charAt(0).toUpperCase() || 'M'}
                        </div>
                        <div className="text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-[#1F1F1F] dark:text-slate-100">
                              {openedMessage.senderDisplay}
                            </span>
                            {openedMessage.senderEmail && (
                              <span className="text-[#444746] dark:text-slate-400">
                                &lt;{openedMessage.senderEmail}&gt;
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#444746] dark:text-slate-400">
                            to {openedMessage.to || 'me'}
                            {openedMessage.cc ? ` · cc: ${openedMessage.cc}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-[#444746] dark:text-slate-400">
                        {openedMessage.source === 'nexops_log'
                          ? formatDateTime(openedMessage.dateRaw)
                          : openedMessage.dateRaw}
                      </span>
                    </div>

                    {loadingMessageBody ? (
                      <div className="flex items-center gap-2 py-8 text-xs text-slate-500 dark:text-slate-400">
                        <Loader2 className="h-4 w-4 animate-spin text-[#0B57D0] dark:text-indigo-400" />
                        <span>Loading full email body from Gmail...</span>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#1F1F1F] dark:text-slate-200">
                          {renderLinkedEmailBody(
                            openedMessage.bodyText || openedMessage.snippet || '(No message content)',
                          )}
                        </div>

                        {openedMessage.attachments && openedMessage.attachments.length > 0 && (
                          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Attachments ({openedMessage.attachments.length})
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {openedMessage.attachments.map((att, idx) => {
                                const fileName = 'filename' in att ? att.filename : att.name;
                                return (
                                  <span
                                    key={`${fileName}-${idx}`}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                  >
                                    <Paperclip className="h-3.5 w-3.5 text-[#0B57D0] dark:text-indigo-400" />
                                    <span>{fileName}</span>
                                    {att.size > 0 && (
                                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                        ({formatFileSize(att.size)})
                                      </span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* ================= EMAIL LIST VIEW ================= */
                <>
                  {/* List Sub-Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#1F1F1F] select-none dark:text-slate-200">
                        <input
                          ref={gmailSelectAllRef}
                          type="checkbox"
                          checked={allGmailRowsSelected}
                          disabled={displayedMailRows.length === 0}
                          onChange={toggleSelectAllWorkspaceRows}
                          aria-label="Select all visible emails"
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800"
                        />
                        <span className="capitalize">
                          {validCheckedRowIds.length > 0
                            ? `${validCheckedRowIds.length} selected`
                            : gmailFolder === 'trash'
                              ? 'Deleted'
                              : gmailFolder === 'label'
                                ? gmailLabels.find((l) => l.id === selectedLabelId)?.name ||
                                  selectedLabelId ||
                                  'Label'
                                : gmailFolder}
                        </span>
                      </label>

                      {gmailFolder === 'trash' ? (
                        validCheckedRowIds.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRestoreWorkspaceRows(validCheckedRowIds)}
                              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Restore ({validCheckedRowIds.length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePermanentDeleteWorkspaceRows(validCheckedRowIds)}
                              className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-rose-700"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Delete Forever ({validCheckedRowIds.length})</span>
                            </button>
                          </div>
                        ) : (
                          displayedMailRows.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                handlePermanentDeleteWorkspaceRows(
                                  displayedMailRows.map((r) => r.id),
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Empty Deleted</span>
                            </button>
                          )
                        )
                      ) : (
                        validCheckedRowIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const selectedSet = new Set(validCheckedRowIds);
                              handleMoveWorkspaceRowsToTrash(
                                displayedMailRows.filter((r) => selectedSet.has(r.id)),
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-rose-700"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete ({validCheckedRowIds.length})</span>
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => setUnreadOnly((prev) => !prev)}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                          unreadOnly
                            ? 'border-[#0B57D0] bg-[#D3E3FD] text-[#001D35] dark:border-indigo-500 dark:bg-indigo-950/70 dark:text-indigo-200'
                            : 'border-slate-200 bg-white text-[#444746] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                        }`}
                      >
                        Unread only
                      </button>
                    </div>
                    <span className="text-[11px] text-[#444746] tabular-nums dark:text-slate-400">
                      {displayedMailRows.length} message
                      {displayedMailRows.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {mailboxError && (
                    <div className="m-4 flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                      <span>{mailboxError}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void loadMailboxFolder(gmailFolder, gmailSearchSubmitted, selectedLabelId)
                        }
                        className="font-semibold underline"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {loadingMailbox ? (
                    <div className="flex flex-1 flex-col items-center justify-center py-20 text-xs text-slate-500 dark:text-slate-400">
                      <Loader2 className="h-6 w-6 animate-spin text-[#0B57D0] dark:text-indigo-400" />
                      <p className="mt-2 font-medium">Loading Gmail messages...</p>
                    </div>
                  ) : displayedMailRows.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
                      {gmailFolder === 'trash' ? (
                        <Trash2 className="h-10 w-10 text-slate-300 dark:text-slate-600" />
                      ) : (
                        <GmailColorIcon className="h-10 w-10 opacity-85" />
                      )}
                      <p className="mt-3 text-sm font-semibold text-[#1F1F1F] dark:text-slate-100">
                        {gmailFolder === 'trash'
                          ? 'Deleted Folder is Empty'
                          : !googleToken && gmailFolder !== 'sent'
                            ? 'Verify your Google account to view this folder'
                            : `No messages in ${gmailFolder}`}
                      </p>
                      <p className="mt-1 max-w-md text-xs text-[#444746] dark:text-slate-400">
                        {gmailFolder === 'trash'
                          ? 'Deleted emails appear here until you restore them or remove them permanently.'
                          : !googleToken && gmailFolder !== 'sent'
                            ? 'Click "Sign in with Google / Verify Gmail Account" above to connect your real Gmail inbox, starred mail, drafts, and labels.'
                            : gmailSearchSubmitted
                              ? `No messages matched "${gmailSearchSubmitted}".`
                              : isViewer
                                ? 'This folder is currently empty (Viewer read-only access).'
                                : 'Use Compose on the left to send a corporate email directly via Gmail.'}
                      </p>
                    </div>
                  ) : (
                    <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[540px] dark:divide-slate-800">
                      {displayedMailRows.map((row) => {
                        const isRowChecked = checkedRowIds.includes(row.id);
                        return (
                        <div
                          key={row.id}
                          className={`nexops-cv-row group flex items-center gap-2 px-3 py-2.5 text-xs transition-colors hover:bg-[#F2F6FC] hover:shadow-[inset_1px_0_0_#dadce0,inset_-1px_0_0_#dadce0] dark:hover:bg-slate-800/80 dark:hover:shadow-[inset_1px_0_0_#334155,inset_-1px_0_0_#334155] ${
                            isRowChecked
                              ? 'bg-[#E8F0FE]/70 font-semibold dark:bg-indigo-950/50'
                              : row.isUnread
                                ? 'bg-white font-semibold dark:bg-slate-900'
                                : 'bg-[#F8FAFD]/60 dark:bg-slate-950/60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isRowChecked}
                            onChange={() => toggleCheckWorkspaceRow(row.id)}
                            aria-label={`Select email ${row.subject || 'Untitled'}`}
                            className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800"
                          />
                          {/* Star Toggle */}
                          {!isViewer && (
                            <button
                              type="button"
                              onClick={() => handleToggleStar(row.id, row.isStarred)}
                              aria-label="Toggle star"
                              className="shrink-0 rounded-full p-1 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  row.isStarred
                                    ? 'fill-[#F4B400] text-[#F4B400]'
                                    : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                                }`}
                              />
                            </button>
                          )}

                          {/* Snooze Toggle */}
                          {!isViewer && (
                            <button
                              type="button"
                              onClick={() => handleToggleSnooze(row)}
                              title={snoozedMap[row.id] ? 'Unsnooze' : 'Snooze for follow-up'}
                              className="hidden shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-200/70 hover:text-[#0B57D0] sm:inline-flex dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-indigo-400"
                            >
                              <Clock
                                className={`h-3.5 w-3.5 ${
                                  snoozedMap[row.id] ? 'text-[#0B57D0] dark:text-indigo-400' : ''
                                }`}
                              />
                            </button>
                          )}

                          {/* Clickable Row Content */}
                          <button
                            type="button"
                            onClick={() => void handleOpenEmailRow(row)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <span
                              className={`w-36 shrink-0 truncate sm:w-44 ${
                                row.isUnread
                                  ? 'font-bold text-[#1F1F1F] dark:text-slate-100'
                                  : 'text-[#1F1F1F] dark:text-slate-300'
                              }`}
                            >
                              {row.senderDisplay}
                            </span>

                            <div className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
                              {row.deliveryMethod && (
                                <span className="shrink-0 rounded bg-[#E8F0FE] px-1.5 py-0.5 text-[10px] font-semibold text-[#1967D2] dark:bg-indigo-950/70 dark:text-indigo-300">
                                  {row.deliveryMethod}
                                </span>
                              )}
                              <span
                                className={`shrink-0 max-w-[45%] truncate ${
                                  row.isUnread
                                    ? 'font-bold text-[#1F1F1F] dark:text-slate-100'
                                    : 'font-medium text-[#1F1F1F] dark:text-slate-200'
                                }`}
                              >
                                {row.subject}
                              </span>
                              <span className="truncate font-normal text-[#5F6368] dark:text-slate-400">
                                — {row.snippet}
                              </span>
                            </div>

                            <span
                              className={`shrink-0 font-mono text-[11px] tabular-nums ${
                                row.isUnread
                                  ? 'font-bold text-[#1F1F1F] dark:text-slate-100'
                                  : 'text-[#5F6368] dark:text-slate-400'
                              }`}
                            >
                              {formatGmailShortDate(row.dateRaw)}
                            </span>
                          </button>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* FLOATING BOTTOM-RIGHT GMAIL-STYLE COMPOSE WINDOW                    */}
      {/* =================================================================== */}
      {composeOpen && (
        <div
          className={`fixed bottom-0 right-3 z-40 sm:right-8 flex flex-col overflow-hidden rounded-t-2xl border border-slate-300 bg-white shadow-2xl transition-all dark:border-slate-700 dark:bg-slate-900 ${
            composeMinimized
              ? 'w-72'
              : composeExpanded
                ? 'w-[calc(100vw-24px)] max-w-2xl'
                : 'w-[calc(100vw-24px)] max-w-lg'
          }`}
        >
          {/* Compose Header Bar */}
          <div className="flex items-center justify-between bg-[#F2F6FC] px-4 py-2.5 text-[#1F1F1F] dark:border-b dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100">
            <button
              type="button"
              onClick={() => setComposeMinimized((prev) => !prev)}
              className="flex flex-1 items-center gap-2 text-left text-xs font-semibold"
            >
              <GmailColorIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">{mailSubject.trim() || 'New Message'}</span>
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setComposeMinimized((prev) => !prev)}
                title={composeMinimized ? 'Expand compose window' : 'Minimize'}
                className="rounded p-1 text-[#444746] hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
              {!composeMinimized && (
                <button
                  type="button"
                  onClick={() => setComposeExpanded((prev) => !prev)}
                  title="Toggle wide view"
                  className="hidden rounded p-1 text-[#444746] hover:bg-slate-200/70 sm:inline-flex dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                title="Close compose"
                className="rounded p-1 text-[#444746] hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {!composeMinimized && (
            <form
              onSubmit={handleRequestGmailSend}
              onPaste={handleComposePaste}
              onDragOver={handleComposeDragOver}
              onDragLeave={handleComposeDragLeave}
              onDrop={handleComposeDrop}
              className={`relative flex flex-col ${
                isDraggingFiles ? 'ring-2 ring-inset ring-[#0B57D0] bg-blue-50/30 dark:bg-indigo-950/30' : ''
              }`}
            >
              {isDraggingFiles && (
                <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#EDF2FA]/90 text-xs font-bold text-[#0B57D0] dark:bg-slate-950/90 dark:text-indigo-300">
                  <Paperclip className="mb-1.5 h-6 w-6" />
                  <span>Drop files here to attach to email</span>
                </div>
              )}

              {/* From Strip */}
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-1.5 text-[11px] text-[#5F6368] dark:border-slate-800 dark:text-slate-400">
                <span>
                  From:{' '}
                  <strong className="text-[#1F1F1F] dark:text-slate-100">
                    {googleEmail || currentUser.email}
                  </strong>
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    googleToken
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {googleToken ? 'Gmail API Connected' : 'Mailto Fallback (Verify Google to Send)'}
                </span>
              </div>

              {/* To Row */}
              <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 dark:border-slate-800">
                <span className="text-xs text-[#5F6368] dark:text-slate-400">To</span>
                <input
                  type="text"
                  required
                  value={mailTo}
                  onChange={(e) => setMailTo(e.target.value)}
                  placeholder="colleague@company.com"
                  className="flex-1 bg-transparent text-xs text-[#1F1F1F] placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                {!showCcField && (
                  <button
                    type="button"
                    onClick={() => setShowCcField(true)}
                    className="text-[11px] font-medium text-[#5F6368] hover:text-[#1F1F1F] dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    Cc
                  </button>
                )}
              </div>

              {showCcField && (
                <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 dark:border-slate-800">
                  <span className="text-xs text-[#5F6368] dark:text-slate-400">Cc</span>
                  <input
                    type="text"
                    value={mailCc}
                    onChange={(e) => setMailCc(e.target.value)}
                    placeholder="manager@company.com"
                    className="flex-1 bg-transparent text-xs text-[#1F1F1F] placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              )}

              {/* Quick Team Directory Adder */}
              {teamMembers.length > 0 && (
                <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-1.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <select
                    aria-label="Quick add colleague email"
                    value=""
                    onChange={(e) => {
                      const picked = e.target.value;
                      if (!picked) return;
                      setMailTo((prev) =>
                        prev.trim()
                          ? prev.includes(picked)
                            ? prev
                            : `${prev.trim()}, ${picked}`
                          : picked,
                      );
                    }}
                    className="w-full bg-transparent text-[11px] text-[#444746] focus:outline-none dark:bg-slate-950 dark:text-slate-300"
                  >
                    <option value="">+ Quick add recipient from NexOps Team Directory...</option>
                    {teamMembers
                      .filter((m) => m.active && m.email)
                      .map((m) => (
                        <option key={m.id} value={m.email}>
                          {m.name} ({m.department}) — {m.email}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {/* Subject Row */}
              <div className="border-b border-slate-100 px-4 py-2 dark:border-slate-800">
                <input
                  type="text"
                  required
                  value={mailSubject}
                  onChange={(e) => setMailSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full bg-transparent text-xs font-medium text-[#1F1F1F] placeholder-[#5F6368] focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              {/* Message Body (Supports Ctrl+V File/Screenshot Paste) */}
              <textarea
                ref={bodyTextareaRef}
                rows={composeExpanded ? 11 : 7}
                required
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                onPaste={handleComposePaste}
                placeholder="Write your corporate email... (Paste files/screenshots with Ctrl+V or drag & drop files here)"
                className="w-full resize-none bg-transparent px-4 py-3 text-xs leading-relaxed text-[#1F1F1F] placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
              />

              {/* Attached Files Chips */}
              {mailAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-t border-slate-100 bg-slate-50/70 px-4 py-2 max-h-24 overflow-y-auto dark:border-slate-800 dark:bg-slate-950/60">
                  {mailAttachments.map((file, idx) => (
                    <span
                      key={`${file.name}-${file.size}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 shadow-2xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#0B57D0] shrink-0 dark:text-indigo-400" />
                      <span className="max-w-[160px] truncate">{file.name}</span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        ({formatFileSize(file.size)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setMailAttachments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="Remove attachment"
                        className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Inline Insert Link Popover */}
              {showInsertLinkPopover && (
                <div className="border-t border-slate-200 bg-[#F8FAFD] px-4 py-2.5 space-y-2 dark:border-slate-800 dark:bg-slate-950/80">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Insert Clickable Link into Email
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowInsertLinkPopover(false)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      value={composeLinkText}
                      onChange={(e) => setComposeLinkText(e.target.value)}
                      placeholder="Link label (optional)"
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B57D0] focus:outline-none sm:col-span-5 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                    <input
                      type="text"
                      value={composeLinkUrl}
                      onChange={(e) => setComposeLinkUrl(e.target.value)}
                      placeholder="https://..."
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B57D0] focus:outline-none sm:col-span-5 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={(e) => handleInsertLinkInCompose(e)}
                      className="h-8 rounded-lg bg-[#0B57D0] px-2.5 text-xs font-semibold text-white hover:bg-[#0842A0] sm:col-span-2"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              {/* Templates Strip */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-4 py-2 dark:border-slate-800">
                <span className="text-[10px] font-medium text-[#5F6368] dark:text-slate-400">Templates:</span>
                <button
                  type="button"
                  onClick={() => applyEmailTemplate('followup')}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  QA Follow-Up
                </button>
                <button
                  type="button"
                  onClick={() => applyEmailTemplate('sla')}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  SLA Notice
                </button>
                <button
                  type="button"
                  onClick={() => applyEmailTemplate('digest')}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Ops Digest
                </button>
              </div>

              {/* Hidden Multi-File Input */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    appendComposeAttachments(Array.from(e.target.files));
                    e.target.value = '';
                  }
                }}
                className="hidden"
              />

              {/* Bottom Send + Attachment + Insert Link Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    disabled={sendingMail || !googleToken}
                    title={
                      googleToken
                        ? 'Send directly via Gmail API'
                        : 'Verify your Google account first to send via Gmail API'
                    }
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-[#0B57D0] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0842A0] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sendingMail ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Send</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach PDF, Word, Excel, Image, or any file (or paste with Ctrl+V)"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 px-3 text-xs font-semibold text-[#444746] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Paperclip className="h-3.5 w-3.5 text-[#0B57D0] dark:text-indigo-400" />
                    <span>Attach</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowInsertLinkPopover((prev) => !prev)}
                    title="Insert clickable hyperlink"
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                      showInsertLinkPopover
                        ? 'border-[#0B57D0] bg-[#E8F0FE] text-[#0B57D0] dark:border-indigo-500 dark:bg-indigo-950/70 dark:text-indigo-300'
                        : 'border-slate-200 text-[#444746] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleMailtoDispatchLog}
                    className="inline-flex h-9 items-center rounded-full border border-slate-200 px-3 text-[11px] font-semibold text-[#444746] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <span>Mail App</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMailTo('');
                    setMailCc('');
                    setMailSubject('');
                    setMailBody('');
                    setMailAttachments([]);
                    setComposeOpen(false);
                  }}
                  title="Discard draft"
                  className="rounded-full p-2 text-[#444746] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. LIVE EMBEDDED GOOGLE DOCS, SHEETS & FORMS WORKSPACE (100% IN-APP)*/}
      {/* =================================================================== */}
      {activeTool !== 'gmail' && (
        <div className="space-y-4">
          {/* Authentic Google Tool Header with Official Colored Icon + In-App "+ Create New" */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                  {docMeta.renderIcon('h-7 w-7')}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      {docMeta.plural}
                    </h2>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${docMeta.badgeClass}`}
                    >
                      {filteredLinks.length} saved
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {docMeta.subtitle}
                  </p>
                </div>
              </div>

              {!isViewer ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleQuickCreateInApp}
                    disabled={creatingDoc}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold shadow-xs transition-colors disabled:opacity-60 ${docMeta.primaryBtnClass}`}
                  >
                    {creatingDoc ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    <span>+ Create New</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveDocPanel((prev) => (prev === 'add_link' ? 'none' : 'add_link'))
                    }
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                      activeDocPanel === 'add_link'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Save Team Link</span>
                  </button>
                </div>
              ) : (
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Read-Only Viewer Mode
                </span>
              )}
            </div>

            {/* Expandable In-App Create Panel (when not verified yet or customizing details) */}
            {!isViewer && activeDocPanel === 'create_api' && (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                {!googleToken && (
                  <div className="space-y-2.5 rounded-xl border border-blue-100 bg-[#EDF2FA] px-4 py-3 dark:border-indigo-900/50 dark:bg-indigo-950/40">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs font-medium text-[#001D35] dark:text-indigo-100">
                        Verify your Google account to automatically create a live{' '}
                        <strong>{docMeta.singular}</strong> and open it directly inside NexOps.
                      </p>
                      <GoogleSignInButton
                        loading={googleConnecting}
                        onClick={() => void onGoogleSignIn()}
                        label="Sign in with Google / Verify Gmail Account"
                        compact
                      />
                    </div>
                    {(!firebaseDiagnostics.configured || googleAuthError) && (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-100">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <div className="min-w-0 break-words">
                          <p className="font-bold">
                            {!firebaseDiagnostics.configured
                              ? 'Firebase Environment Configuration Incomplete'
                              : 'Google Sign-In Diagnostic'}
                          </p>
                          <p className="mt-0.5 leading-relaxed">
                            {!firebaseDiagnostics.configured
                              ? firebaseDiagnostics.diagnosticMessage
                              : googleAuthError}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <form
                  onSubmit={handleRequestCreateGoogleDoc}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-5">
                    <input
                      type="text"
                      required
                      value={createTitle}
                      onChange={(e) => setCreateTitle(e.target.value)}
                      placeholder={`New ${docMeta.singular} Title...`}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <select
                      aria-label="Department"
                      value={createDept}
                      onChange={(e) => setCreateDept(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={createNotes}
                      onChange={(e) => setCreateNotes(e.target.value)}
                      placeholder="Purpose / collaboration note..."
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2 sm:col-span-2">
                    <button
                      type="submit"
                      disabled={creatingDoc}
                      className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold ${docMeta.primaryBtnClass}`}
                    >
                      {creatingDoc ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>Create In-App</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Expandable Form: Save Existing Link to Team Directory */}
            {!isViewer && activeDocPanel === 'add_link' && (
              <form
                onSubmit={handleSavePastedLink}
                className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-12 dark:border-slate-800"
              >
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    required
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    placeholder={`Title (e.g., Q4 ${docMeta.singular})`}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="sm:col-span-4">
                  <input
                    type="url"
                    required
                    value={pasteUrl}
                    onChange={(e) => setPasteUrl(e.target.value)}
                    placeholder={docMeta.placeholderUrl}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <select
                    aria-label="Link Department"
                    value={pasteDept}
                    onChange={(e) => setPasteDept(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={pasteNotes}
                    onChange={(e) => setPasteNotes(e.target.value)}
                    placeholder="Notes (optional)"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="sm:col-span-1">
                  <button
                    type="submit"
                    className="h-9 w-full rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Saved Team Document Switcher Bar + Instant URL Loader */}
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Saved Document Chips & Search Filter */}
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <div className="relative w-44 shrink-0">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    type="search"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Filter saved files..."
                    className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pr-2.5 pl-8 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0B57D0] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
                  />
                </div>

                {filteredLinks.length === 0 ? (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    No saved team {docMeta.plural} yet — click + Create New or paste any Google URL.
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {filteredLinks.map((link) => {
                      const isActive = !adHocActiveUrl && selectedLink?.id === link.id;
                      return (
                        <button
                          key={link.id}
                          type="button"
                          onClick={() => {
                            setAdHocActiveUrl(null);
                            setSelectedLinkId(link.id);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            isActive
                              ? 'border-[#0B57D0] bg-[#E8F0FE] font-semibold text-[#174EA6] dark:border-indigo-500 dark:bg-indigo-950/70 dark:text-indigo-200'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {docMeta.renderIcon('h-3.5 w-3.5 shrink-0')}
                          <span className="max-w-[160px] truncate">{link.title}</span>
                          <span className="rounded bg-white/80 px-1 text-[10px] text-slate-500 dark:bg-slate-900/80 dark:text-slate-400">
                            {link.department}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick Instant Google URL Embed Bar */}
              <form
                onSubmit={handleQuickPreviewAdHocUrl}
                className="flex w-full items-center gap-1.5 sm:w-auto"
              >
                <input
                  type="url"
                  value={adHocUrl}
                  onChange={(e) => setAdHocUrl(e.target.value)}
                  placeholder={`Open any ${docMeta.singular} URL inline...`}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-[11px] text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0B57D0] focus:bg-white focus:outline-none sm:w-64 sm:flex-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
                />
                <button
                  type="submit"
                  className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Open
                </button>
              </form>
            </div>
          </div>

          {/* Full-Height Live Embedded Document Viewer (100% Inside NexOps) */}
          <div
            className={
              viewerFullscreen
                ? 'fixed inset-0 z-50 flex min-w-0 max-w-full flex-col bg-white dark:bg-slate-900'
                : 'flex min-w-0 max-w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900'
            }
          >
            {!activeDocumentUrl ? (
              <div className="flex min-h-[580px] flex-col items-center justify-center px-6 py-16 text-center">
                {docMeta.renderIcon('h-12 w-12')}
                <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Live Embedded {docMeta.singular} Workspace
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {isViewer
                    ? `Select a shared company ${docMeta.singular} from the switcher bar above, or paste a Google URL to preview it in read-only mode.`
                    : `Create a new ${docMeta.singular} directly inside NexOps, select a saved company document from the switcher bar above, or paste any Google ${docMeta.singular} URL to open its embedded editor here.`}
                </p>
                {!isViewer && (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleQuickCreateInApp}
                      disabled={creatingDoc}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold ${docMeta.primaryBtnClass}`}
                    >
                      <Plus className="h-4 w-4" />
                      <span>+ Create New {docMeta.singular}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveDocPanel('add_link')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Save Team {docMeta.singular} Link</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Embedded Viewer Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {docMeta.renderIcon('h-5 w-5 shrink-0')}
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        {activeDocumentTitle}
                      </h3>
                      {selectedLink && !adHocActiveUrl ? (
                        <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {selectedLink.department} · Shared by {selectedLink.addedBy} ·{' '}
                          {formatDateTime(selectedLink.updatedAt)}
                        </p>
                      ) : (
                        <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {activeDocumentUrl}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Interactive Toolbar / Full Google Editor / Preview Switcher */}
                    {isViewer ? (
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
                        <button
                          type="button"
                          onClick={() => setDocViewMode('studio')}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                            docViewMode === 'studio'
                              ? 'bg-slate-800 text-white dark:bg-slate-700'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                          }`}
                        >
                          Read-Only Studio
                        </button>
                        {isGoogleHttpUrl && (
                          <button
                            type="button"
                            onClick={() => setDocViewMode('preview')}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              docViewMode === 'preview'
                                ? 'bg-slate-800 text-white dark:bg-slate-700'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                            }`}
                          >
                            Google Preview
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
                        <button
                          type="button"
                          onClick={() => setDocViewMode('studio')}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                            docViewMode === 'studio'
                              ? 'bg-[#0B57D0] text-white dark:bg-indigo-600'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                          }`}
                        >
                          Interactive Toolbar
                        </button>
                        {isGoogleHttpUrl && (
                          <>
                            <button
                              type="button"
                              onClick={() => setDocViewMode('edit')}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                                docViewMode === 'edit'
                                  ? 'bg-[#0B57D0] text-white dark:bg-indigo-600'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                              }`}
                            >
                              Full Google Editor
                            </button>
                            <button
                              type="button"
                              onClick={() => setDocViewMode('preview')}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                                docViewMode === 'preview'
                                  ? 'bg-[#0B57D0] text-white dark:bg-indigo-600'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                              }`}
                            >
                              {docTool === 'forms' ? 'Fill Form' : 'Preview'}
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {googleToken && isGoogleHttpUrl && (
                      <button
                        type="button"
                        onClick={() => void handleInspectLiveMetadata()}
                        disabled={loadingMetadata}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {loadingMetadata ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B57D0] dark:text-indigo-400" />
                        ) : (
                          <Info className="h-3.5 w-3.5 text-[#0B57D0] dark:text-indigo-400" />
                        )}
                        <span>API Details</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyUrl(
                          activeDocumentUrl,
                          selectedLink?.id || 'adhoc',
                        )
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {copiedId === (selectedLink?.id || 'adhoc') ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                      )}
                      <span>
                        {copiedId === (selectedLink?.id || 'adhoc') ? 'Copied' : 'Copy'}
                      </span>
                    </button>

                    {selectedLink &&
                      !adHocActiveUrl &&
                      !isViewer &&
                      (currentUser.role === 'Admin' ||
                        selectedLink.addedBy === currentUser.name) && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmation({ kind: 'delete_link', link: selectedLink })
                          }
                          title="Remove from team switcher"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-rose-800 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => setViewerFullscreen((prev) => !prev)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      {viewerFullscreen ? (
                        <Minimize2 className="h-3.5 w-3.5" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" />
                      )}
                      <span>{viewerFullscreen ? 'Exit Fullscreen' : 'Expand Workspace'}</span>
                    </button>
                  </div>
                </div>

                {/* Live API Metadata Banner */}
                {(liveMetadata || metadataError) && (
                  <div className="border-b border-slate-200 bg-[#E8F0FE]/60 px-5 py-2.5 text-xs dark:border-slate-800 dark:bg-indigo-950/40">
                    {metadataError ? (
                      <p className="font-medium text-rose-700 dark:text-rose-400">{metadataError}</p>
                    ) : (
                      liveMetadata && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-[#174EA6] dark:text-indigo-300">
                              {liveMetadata.title}
                            </span>
                            {liveMetadata.details.length > 0 && (
                              <span className="ml-2 text-[11px] text-slate-600 dark:text-slate-300">
                                {liveMetadata.details.join(' · ')}
                              </span>
                            )}
                          </div>
                          <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#174EA6] dark:bg-slate-900 dark:text-indigo-300">
                            {liveMetadata.summary}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* Main Content: Interactive Studio Editor OR Full Live Google Iframe */}
                {docViewMode === 'studio' || !isGoogleHttpUrl ? (
                  <div className="min-w-0 max-w-full flex-1 overflow-hidden">
                    {docTool === 'docs' && (
                      <DocsStudioEditor
                        docId={selectedStudioDocId}
                        title={activeDocumentTitle}
                        department={!adHocActiveUrl ? selectedLink?.department : undefined}
                        accessLabel={
                          isViewer
                            ? 'Viewer (Read-Only)'
                            : currentUser.role === 'Admin' &&
                                currentUser.email.toLowerCase() === 'hassanzaka018@gmail.com'
                              ? 'Super Admin Governance'
                              : `${currentUser.role} Access`
                        }
                        googleFileId={
                          (!adHocActiveUrl ? selectedLink?.googleFileId : undefined) ||
                          extractGoogleFileId('docs', activeDocumentUrl)
                        }
                        googleToken={googleToken}
                        readOnly={isViewer}
                        actorName={currentUser.name}
                        onNotify={onNotify}
                      />
                    )}
                    {docTool === 'sheets' && (
                      <SheetsStudioEditor
                        docId={selectedStudioDocId}
                        title={activeDocumentTitle}
                        googleFileId={
                          (!adHocActiveUrl ? selectedLink?.googleFileId : undefined) ||
                          extractGoogleFileId('sheets', activeDocumentUrl)
                        }
                        googleToken={googleToken}
                        readOnly={isViewer}
                        actorName={currentUser.name}
                        onNotify={onNotify}
                      />
                    )}
                    {docTool === 'forms' && (
                      <FormsStudioEditor
                        docId={selectedStudioDocId}
                        title={activeDocumentTitle}
                        documentUrl={activeDocumentUrl}
                        googleFileId={
                          (!adHocActiveUrl ? selectedLink?.googleFileId : undefined) ||
                          extractGoogleFileId('forms', activeDocumentUrl)
                        }
                        googleToken={googleToken}
                        readOnly={isViewer}
                        actorName={currentUser.name}
                        actorEmail={currentUser.email}
                        onNotify={onNotify}
                      />
                    )}
                  </div>
                ) : (
                  <>
                    <div className="relative flex-1 bg-slate-100 dark:bg-slate-950">
                      {(() => {
                        const safeEmbedUrl = sanitizeExternalHttpUrl(
                          getGoogleEmbedUrl(
                            docTool,
                            activeDocumentUrl,
                            docViewMode === 'preview' ? 'preview' : 'edit',
                          ),
                        );
                        if (!safeEmbedUrl) {
                          return (
                            <div className="flex h-[420px] items-center justify-center p-6 text-xs text-slate-500 dark:text-slate-400">
                              Unable to load document embed: URL must be a valid https:// address.
                            </div>
                          );
                        }
                        return (
                          <iframe
                            key={`${activeDocumentUrl}-${docViewMode}`}
                            src={safeEmbedUrl}
                            title={activeDocumentTitle}
                            className={
                              viewerFullscreen
                                ? 'h-full min-h-[calc(100vh-92px)] w-full border-0 bg-white'
                                : 'h-[calc(100vh-300px)] min-h-[620px] w-full border-0 bg-white'
                            }
                            allow="clipboard-read; clipboard-write"
                          />
                        );
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                      <span>
                        Embed URL:{' '}
                        <code className="font-mono text-slate-700 dark:text-slate-200">
                          {getGoogleEmbedUrl(
                            docTool,
                            activeDocumentUrl,
                            docViewMode === 'preview' ? 'preview' : 'edit',
                          )}
                        </code>
                      </span>
                      <span>
                        Ensure Google file sharing allows link access if an embedded document
                        prompts for permissions.
                      </span>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* EXPLICIT USER CONFIRMATION MODAL (Mandatory for Workspace Mutations)*/}
      {/* =================================================================== */}
      {confirmation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workspace-confirm-title"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="workspace-confirm-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  {confirmation.kind === 'send_gmail' && 'Confirm Sending Email via Gmail'}
                  {confirmation.kind === 'create_google_doc' &&
                    `Create New ${DOC_TOOL_META[confirmation.toolType].singular} In-App`}
                  {confirmation.kind === 'delete_link' && 'Remove Shared Workspace Link?'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {confirmation.kind === 'send_gmail' &&
                    `You are about to send an email from ${confirmation.fromEmail} using your verified Gmail account.`}
                  {confirmation.kind === 'create_google_doc' &&
                    `This will create a live ${DOC_TOOL_META[confirmation.toolType].singular} in your connected Google Workspace (${googleEmail || currentUser.email}) and embed it directly inside NexOps.`}
                  {confirmation.kind === 'delete_link' &&
                    `Remove "${confirmation.link.title}" from the shared NexOps Workspace switcher? (Your underlying Google file is preserved.)`}
                </p>

                {confirmation.kind === 'send_gmail' && (
                  <div className="mt-3 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                    <p>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">To:</span>{' '}
                      {confirmation.to}
                    </p>
                    {confirmation.cc && (
                      <p>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">CC:</span>{' '}
                        {confirmation.cc}
                      </p>
                    )}
                    <p>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Subject:
                      </span>{' '}
                      {confirmation.subject}
                    </p>
                    {confirmation.attachments.length > 0 && (
                      <p>
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Attachments:
                        </span>{' '}
                        {confirmation.attachments
                          .map((f) => `${f.name} (${formatFileSize(f.size)})`)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                )}

                {confirmation.kind === 'create_google_doc' && (
                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Document Title *
                      </label>
                      <input
                        type="text"
                        value={confirmation.title}
                        onChange={(e) =>
                          setConfirmation((prev) =>
                            prev && prev.kind === 'create_google_doc'
                              ? { ...prev, title: e.target.value }
                              : prev,
                          )
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 caret-slate-900 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:caret-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Department
                      </label>
                      <select
                        value={confirmation.department}
                        onChange={(e) =>
                          setConfirmation((prev) =>
                            prev && prev.kind === 'create_google_doc'
                              ? { ...prev, department: e.target.value }
                              : prev,
                          )
                        }
                        className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#0B57D0] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {departments.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => setConfirmation(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executingConfirm}
                onClick={() => void handleExecuteConfirmedAction()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                  confirmation.kind === 'delete_link'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#0B57D0] hover:bg-[#0842A0]'
                }`}
              >
                {executingConfirm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {confirmation.kind === 'send_gmail'
                    ? 'Confirm & Send'
                    : confirmation.kind === 'create_google_doc'
                      ? 'Confirm & Create'
                      : 'Confirm Remove'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
