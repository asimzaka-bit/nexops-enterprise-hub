import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderLock,
  HardDrive,
  History,
  Landmark,
  Link2,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { dataService } from '../services/dataService';
import {
  Department,
  DocumentVaultAccessTag,
  DocumentVaultFolder,
  DocumentVaultItem,
  DocumentVaultSourceType,
  PendingEditorChange,
  RecycleBinItem,
  Role,
  TeamMember,
  WorkflowApprovalStatus,
} from '../types/nexops';
import {
  calculateFolderStorageStats,
  calculateVaultStorageStats,
  formatDateTime,
  formatStorageInGb,
  formatStorageInMb,
  formatStorageSize,
  getDocumentExpiryInfo,
  getRecycleBinDaysLeft,
  getTodayDateString,
  getVaultDocumentByteSize,
  isSuperAdminEmail,
  sanitizeExternalHttpUrl,
  sanitizeSafeUploadDataUrl,
  TEN_GB_BYTES,
} from '../utils/storage';
import type { FixedCvFormData } from '../utils/pdfStructureParser';
import {
  PdfExtractorInitialSource,
  PdfTextExtractorModal,
} from './PdfTextExtractorModal';
import { DeadlineStatusBadge, PendingApprovalBadge } from './StatusIndicator';

export interface VaultNewVersionPayload {
  version: string;
  changeNote: string;
  sourceType: DocumentVaultSourceType;
  expiryDate?: string;
  url?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  fileDataUrl?: string;
  storageBucket?: string;
  storagePath?: string;
  storageProvider?: 'supabase_storage' | 'cloud_metadata' | 'external_link';
}

interface DocumentVaultViewProps {
  documents: DocumentVaultItem[];
  departments: Department[];
  activeRole: Role;
  currentUser: TeamMember;
  teamMembers?: TeamMember[];
  pendingEditorChanges?: PendingEditorChange[];
  recycleBin?: RecycleBinItem[];
  onAddDocument: (item: DocumentVaultItem) => void;
  onUploadNewVersion: (docId: string, versionMeta: VaultNewVersionPayload) => void;
  onStampDocument: (docId: string) => void;
  onDeleteDocument: (itemId: string) => void;
  onRequestSignOff?: (
    docId: string,
    reviewers: { email: string; name: string }[],
    note?: string,
  ) => void;
  onAcknowledgeSignOff?: (docId: string, signOffId: string) => void;
  onDecisionSignOff?: (
    docId: string,
    signOffId: string,
    decision: 'Under Review' | 'Approved' | 'Rejected',
    reason?: string,
  ) => void;
  onTransitionVaultWorkflow?: (
    docId: string,
    nextStatus: WorkflowApprovalStatus,
    reason?: string,
  ) => void;
  jumpToDocId?: string | null;
  onClearJumpDoc?: () => void;
  onRestoreRecycleItem?: (binId: string) => void;
  onPurgeRecycleItem?: (binId: string) => void;
  onOpenPdfWorkspace?: () => void;
  onSaveCvToEmployee?: (data: FixedCvFormData) => { employeeId: string; name: string } | null;
  onNavigateToOurEmployee?: () => void;
}

const VAULT_FOLDERS: {
  id: DocumentVaultFolder;
  description: string;
  icon: typeof FolderLock;
}[] = [
  {
    id: 'HR & Policies',
    description: 'Employee handbooks, onboarding checklists & HR circulars',
    icon: ShieldCheck,
  },
  {
    id: 'Operations & SOPs',
    description: 'Runbooks, standard procedures & quality guidelines',
    icon: Briefcase,
  },
  {
    id: 'Accounts & Finance',
    description: 'Tax filings, ledgers, invoices & audit templates',
    icon: Landmark,
  },
  {
    id: 'Client Contracts',
    description: 'Signed MSAs, SLAs, NDAs & vendor agreements',
    icon: FileText,
  },
];

const ACCESS_TAGS: DocumentVaultAccessTag[] = [
  'All Staff',
  'Department Only',
  'Editors & Admins',
  'Admin Restricted',
];

const ACCEPTED_UPLOAD_TYPES =
  '.pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp,.csv,.zip,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/zip,image/png,image/jpeg,image/webp';

function getEmbedPreviewUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.includes('docs.google.com/document/d/')) {
    const match = trimmed.match(/\/document\/d\/([a-zA-Z0-9_-]+)/);
    if (match) return `https://docs.google.com/document/d/${match[1]}/preview`;
  }
  if (trimmed.includes('docs.google.com/spreadsheets/d/')) {
    const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (match) return `https://docs.google.com/spreadsheets/d/${match[1]}/preview`;
  }
  if (trimmed.includes('drive.google.com/file/d/')) {
    const match = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match) return `https://drive.google.com/file/d/${match[1]}/preview`;
  }
  return null;
}

function isImageMime(mime?: string, fileName?: string): boolean {
  const lowerMime = (mime ?? '').toLowerCase();
  if (lowerMime.startsWith('image/') && !lowerMime.includes('svg')) return true;
  if (fileName && /\.(png|jpe?g|gif|webp)$/i.test(fileName)) return true;
  return false;
}

function isPdfMime(mime?: string, fileName?: string): boolean {
  if (mime && mime.toLowerCase().includes('pdf')) return true;
  if (fileName && /\.pdf$/i.test(fileName)) return true;
  return false;
}

function suggestNextVersion(current?: string): string {
  const clean = (current || 'v1.0').trim().replace(/^v/i, '');
  const parts = clean.split('.').map((p) => parseInt(p, 10));
  if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return `v${parts[0]}.${parts[1] + 1}`;
  }
  if (parts.length === 1 && Number.isFinite(parts[0])) {
    return `v${parts[0] + 1}.0`;
  }
  return 'v1.1';
}

export function DocumentVaultView({
  documents,
  departments,
  activeRole,
  currentUser,
  teamMembers = [],
  pendingEditorChanges = [],
  recycleBin = [],
  onAddDocument,
  onUploadNewVersion,
  onStampDocument,
  onDeleteDocument,
  onRequestSignOff,
  onAcknowledgeSignOff,
  onDecisionSignOff,
  onTransitionVaultWorkflow,
  jumpToDocId,
  onClearJumpDoc,
  onRestoreRecycleItem,
  onPurgeRecycleItem,
  onOpenPdfWorkspace,
  onSaveCvToEmployee,
  onNavigateToOurEmployee,
}: DocumentVaultViewProps) {
  const [selectedFolder, setSelectedFolder] = useState<'ALL' | DocumentVaultFolder>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [expiryFilter, setExpiryFilter] = useState<
    'ALL' | 'EXPIRING_SOON' | 'EXPIRED' | 'MY_SIGNOFF'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<DocumentVaultItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [sessionBlobUrls, setSessionBlobUrls] = useState<Record<string, string>>({});
  const [historyDoc, setHistoryDoc] = useState<DocumentVaultItem | null>(null);
  const [versionTargetDoc, setVersionTargetDoc] = useState<DocumentVaultItem | null>(null);
  const [signOffDoc, setSignOffDoc] = useState<DocumentVaultItem | null>(null);
  const [selectedReviewerEmails, setSelectedReviewerEmails] = useState<string[]>([]);
  const [signOffNote, setSignOffNote] = useState('');
  const [signOffError, setSignOffError] = useState('');
  const [showVaultBin, setShowVaultBin] = useState(false);
  const [pdfExtractorOpen, setPdfExtractorOpen] = useState(false);
  const [pdfExtractorSource, setPdfExtractorSource] =
    useState<PdfExtractorInitialSource | null>(null);
  const [rejectModalTarget, setRejectModalTarget] = useState<{
    kind: 'document' | 'signoff';
    doc: DocumentVaultItem;
    signOffId?: string;
    label: string;
  } | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [rejectReasonError, setRejectReasonError] = useState('');

  // New Version Form State
  const [verTag, setVerTag] = useState('v1.1');
  const [verNote, setVerNote] = useState('');
  const [verSourceType, setVerSourceType] = useState<DocumentVaultSourceType>('uploaded_file');
  const [verExpiryDate, setVerExpiryDate] = useState('');
  const [verUrl, setVerUrl] = useState('');
  const [verFile, setVerFile] = useState<File | null>(null);
  const [verUploading, setVerUploading] = useState(false);
  const [verError, setVerError] = useState('');

  // Add Form State
  const [title, setTitle] = useState('');
  const [folder, setFolder] = useState<DocumentVaultFolder>('HR & Policies');
  const [department, setDepartment] = useState<Department>(
    currentUser.department || departments[0] || 'Operations',
  );
  const [accessTag, setAccessTag] = useState<DocumentVaultAccessTag>('All Staff');
  const [sourceType, setSourceType] = useState<DocumentVaultSourceType>('uploaded_file');
  const [expiryDate, setExpiryDate] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [formError, setFormError] = useState('');

  const canManageVault = activeRole === 'Admin' || activeRole === 'Editor';
  const isSuperAdmin = activeRole === 'Admin' && isSuperAdminEmail(currentUser.email);
  const todayStr = getTodayDateString();
  const currentEmailLower = currentUser.email.trim().toLowerCase();

  const vaultRecycleItems = useMemo(
    () => recycleBin.filter((item) => item.itemType === 'vault'),
    [recycleBin],
  );

  const pendingVaultEditIds = useMemo(() => {
    const set = new Set<string>();
    for (const chg of pendingEditorChanges) {
      if (chg.status === 'pending' && chg.module === 'vault' && chg.action !== 'create') {
        set.add(chg.targetId);
      }
    }
    return set;
  }, [pendingEditorChanges]);

  const pendingCreatedVaultDocs = useMemo(() => {
    if (!canManageVault) return [];
    const emailLower = currentUser.email.toLowerCase();
    return pendingEditorChanges.filter(
      (chg) =>
        chg.status === 'pending' &&
        chg.module === 'vault' &&
        chg.action === 'create' &&
        (activeRole === 'Admin' || chg.editorEmail.toLowerCase() === emailLower),
    );
  }, [pendingEditorChanges, activeRole, currentUser.email, canManageVault]);

  const storageStats = useMemo(() => calculateVaultStorageStats(documents), [documents]);
  const folderStorageStats = useMemo(() => calculateFolderStorageStats(documents), [documents]);

  const visibleDocuments = useMemo(() => {
    return documents.filter((doc) => {
      if (activeRole === 'Admin') return true;
      if (doc.accessTag === 'Admin Restricted') {
        return false;
      }
      if (doc.accessTag === 'Editors & Admins' && activeRole === 'Viewer') {
        return false;
      }
      if (
        doc.accessTag === 'Department Only' &&
        doc.department.toLowerCase() !== currentUser.department.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [documents, activeRole, currentUser.department]);

  useEffect(() => {
    if (!jumpToDocId) return;
    const found = visibleDocuments.find((d) => d.id === jumpToDocId);
    if (found) {
      setSelectedFolder('ALL');
      setDepartmentFilter('ALL');
      setExpiryFilter('ALL');
      setSearchQuery(found.title);
      const src = found.fileDataUrl || found.url || sessionBlobUrls[found.id];
      const canOpenPreview =
        Boolean(src) &&
        (found.sourceType !== 'uploaded_file' ||
          isImageMime(found.mimeType, found.fileName) ||
          isPdfMime(found.mimeType, found.fileName));
      if (canOpenPreview) {
        setPreviewDoc(found);
      }
      onClearJumpDoc?.();
    }
  }, [jumpToDocId, visibleDocuments, sessionBlobUrls, onClearJumpDoc]);

  const getVaultWorkflowStatus = (doc: DocumentVaultItem): WorkflowApprovalStatus =>
    doc.workflowStatus ?? (doc.approvalStamp ? 'Approved' : 'Submitted');

  const renderVaultWorkflowBadge = (status: WorkflowApprovalStatus) => {
    if (status === 'Approved') {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          Approved
        </span>
      );
    }
    if (status === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300">
          <XCircle className="h-3 w-3" />
          Rejected
        </span>
      );
    }
    if (status === 'Under Review') {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          Under Review
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300">
        <Clock className="h-3 w-3" />
        Submitted
      </span>
    );
  };

  const folderCounts = useMemo(() => {
    const counts: Record<DocumentVaultFolder, number> = {
      'HR & Policies': 0,
      'Operations & SOPs': 0,
      'Accounts & Finance': 0,
      'Client Contracts': 0,
    };
    for (const doc of visibleDocuments) {
      counts[doc.folder] = (counts[doc.folder] ?? 0) + 1;
    }
    return counts;
  }, [visibleDocuments]);

  const alertSummary = useMemo(() => {
    let expired = 0;
    let expiringSoon = 0;
    let myPendingSignOffs = 0;
    for (const doc of visibleDocuments) {
      const info = getDocumentExpiryInfo(doc.expiryDate, todayStr);
      if (info.status === 'expired') expired += 1;
      else if (info.status === 'expiring_soon') expiringSoon += 1;
      if (
        doc.signOffRequests?.some(
          (r) => r.status === 'Pending' && r.reviewerEmail.trim().toLowerCase() === currentEmailLower,
        )
      ) {
        myPendingSignOffs += 1;
      }
    }
    return { expired, expiringSoon, myPendingSignOffs };
  }, [visibleDocuments, todayStr, currentEmailLower]);

  const activeSignOffCandidates = useMemo(
    () =>
      teamMembers.filter(
        (m) =>
          m.active &&
          (isSuperAdminEmail(m.email) || (m.approvalStatus ?? 'approved') === 'approved'),
      ),
    [teamMembers],
  );

  const liveSignOffDoc = useMemo(
    () => (signOffDoc ? documents.find((d) => d.id === signOffDoc.id) ?? signOffDoc : null),
    [signOffDoc, documents],
  );

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleDocuments.filter((doc) => {
      if (selectedFolder !== 'ALL' && doc.folder !== selectedFolder) return false;
      if (departmentFilter !== 'ALL' && doc.department !== departmentFilter) return false;
      if (expiryFilter === 'EXPIRED') {
        if (getDocumentExpiryInfo(doc.expiryDate, todayStr).status !== 'expired') return false;
      } else if (expiryFilter === 'EXPIRING_SOON') {
        if (getDocumentExpiryInfo(doc.expiryDate, todayStr).status !== 'expiring_soon') return false;
      } else if (expiryFilter === 'MY_SIGNOFF') {
        const hasPending = doc.signOffRequests?.some(
          (r) => r.status === 'Pending' && r.reviewerEmail.trim().toLowerCase() === currentEmailLower,
        );
        if (!hasPending) return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.folder.toLowerCase().includes(q) ||
        doc.department.toLowerCase().includes(q) ||
        doc.description.toLowerCase().includes(q) ||
        doc.uploadedBy.toLowerCase().includes(q) ||
        (doc.fileName ?? '').toLowerCase().includes(q)
      );
    });
  }, [visibleDocuments, selectedFolder, departmentFilter, expiryFilter, todayStr, currentEmailLower, searchQuery]);

  const resetForm = (targetFolder?: DocumentVaultFolder) => {
    setTitle('');
    setFolder(targetFolder ?? (selectedFolder !== 'ALL' ? selectedFolder : 'HR & Policies'));
    setDepartment(currentUser.department || departments[0] || 'Operations');
    setAccessTag('All Staff');
    setSourceType('uploaded_file');
    setExpiryDate('');
    setUrl('');
    setDescription('');
    setSelectedFile(null);
    setIsUploading(false);
    setFormError('');
  };

  const resolveDownloadSource = (doc: DocumentVaultItem): string | undefined => {
    return (
      sanitizeSafeUploadDataUrl(doc.fileDataUrl) ||
      sanitizeExternalHttpUrl(doc.url) ||
      sanitizeSafeUploadDataUrl(sessionBlobUrls[doc.id]) ||
      undefined
    );
  };

  const handleFilePicked = (file: File | undefined) => {
    setFormError('');
    if (!file) return;
    const lowerMime = (file.type || '').toLowerCase();
    if (
      lowerMime.includes('svg') ||
      lowerMime.includes('html') ||
      lowerMime.includes('javascript') ||
      /\.(svg|html?|xhtml|js|mjs|cjs)$/i.test(file.name)
    ) {
      setSelectedFile(null);
      setFormError(
        'Unsupported file type for security reasons. Please upload PDF, Office documents, CSV, ZIP, or PNG/JPG/WebP images.',
      );
      return;
    }
    if (storageStats.usedBytes + file.size > TEN_GB_BYTES) {
      setSelectedFile(null);
      setFormError(
        `Quota Exceeded: "${file.name}" (${formatStorageSize(file.size)}) exceeds the remaining 10.0 GB enterprise cloud storage (${formatStorageSize(storageStats.remainingBytes)} available).`,
      );
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!canManageVault || isUploading) return;
    if (!title.trim()) {
      setFormError('Document title is required.');
      return;
    }
    const safeExternalUrl =
      sourceType !== 'uploaded_file' ? sanitizeExternalHttpUrl(url.trim()) : null;
    if (sourceType !== 'uploaded_file' && !safeExternalUrl) {
      setFormError('Please provide a valid http:// or https:// Google Drive or document URL.');
      return;
    }
    if (sourceType === 'uploaded_file') {
      if (!selectedFile) {
        setFormError('Please select a file to upload.');
        return;
      }
      if (storageStats.usedBytes + selectedFile.size > TEN_GB_BYTES) {
        setFormError(
          `Upload blocked: File exceeds the remaining 10.0 GB cloud storage quota (${formatStorageSize(storageStats.remainingBytes)} remaining).`,
        );
        return;
      }
    }

    setIsUploading(true);
    try {
      const now = new Date().toISOString();
      const docId = `VLT-${Date.now().toString().slice(-6)}`;

      let uploadMeta: {
        url?: string;
        fileDataUrl?: string;
        storageBucket?: string;
        storagePath?: string;
        storageProvider: 'supabase_storage' | 'cloud_metadata';
      } | null = null;

      if (sourceType === 'uploaded_file' && selectedFile) {
        uploadMeta = await dataService.documentVault.uploadFile(selectedFile, {
          id: docId,
          folder,
          department,
        });
        if (!uploadMeta.url && !uploadMeta.fileDataUrl) {
          const objectUrl = URL.createObjectURL(selectedFile);
          setSessionBlobUrls((prev) => ({ ...prev, [docId]: objectUrl }));
        }
      }

      const resolvedExternalUrl = safeExternalUrl ?? undefined;
      const resolvedUploadUrl = sanitizeExternalHttpUrl(uploadMeta?.url) ?? undefined;
      const resolvedFileDataUrl = sanitizeSafeUploadDataUrl(uploadMeta?.fileDataUrl) ?? undefined;

      const newItem: DocumentVaultItem = {
        id: docId,
        title: title.trim(),
        folder,
        department,
        description: description.trim(),
        accessTag,
        sourceType,
        url: sourceType !== 'uploaded_file' ? resolvedExternalUrl : resolvedUploadUrl,
        fileName: sourceType === 'uploaded_file' ? selectedFile?.name : undefined,
        fileSize: sourceType === 'uploaded_file' ? selectedFile?.size : undefined,
        mimeType:
          sourceType === 'uploaded_file'
            ? selectedFile?.type || 'application/octet-stream'
            : undefined,
        fileDataUrl: sourceType === 'uploaded_file' ? resolvedFileDataUrl : undefined,
        storageBucket: uploadMeta?.storageBucket,
        storagePath: uploadMeta?.storagePath,
        storageProvider:
          sourceType === 'uploaded_file'
            ? uploadMeta?.storageProvider ?? 'cloud_metadata'
            : 'external_link',
        uploadedBy: currentUser.name,
        uploadedByEmail: currentUser.email,
        expiryDate: expiryDate.trim() || undefined,
        currentVersion: 'v1.0',
        versions: [
          {
            version: 'v1.0',
            updatedAt: now,
            updatedBy: currentUser.name,
            updatedByEmail: currentUser.email,
            changeNote: 'Initial release uploaded to Document Vault',
            url: sourceType !== 'uploaded_file' ? resolvedExternalUrl : resolvedUploadUrl,
            fileName: sourceType === 'uploaded_file' ? selectedFile?.name : undefined,
            fileSize: sourceType === 'uploaded_file' ? selectedFile?.size : undefined,
            mimeType:
              sourceType === 'uploaded_file'
                ? selectedFile?.type || 'application/octet-stream'
                : undefined,
            fileDataUrl: sourceType === 'uploaded_file' ? resolvedFileDataUrl : undefined,
            storageBucket: uploadMeta?.storageBucket,
            storagePath: uploadMeta?.storagePath,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      onAddDocument(newItem);
      resetForm();
      setShowAddModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload document.';
      setFormError(msg);
      setIsUploading(false);
    }
  };

  const openVersionModal = (doc: DocumentVaultItem) => {
    setVersionTargetDoc(doc);
    setVerTag(suggestNextVersion(doc.currentVersion));
    setVerNote('');
    setVerSourceType(doc.sourceType);
    setVerExpiryDate(doc.expiryDate || '');
    setVerUrl(doc.sourceType !== 'uploaded_file' ? doc.url || '' : '');
    setVerFile(null);
    setVerError('');
    setVerUploading(false);
  };

  const openSignOffModal = (doc: DocumentVaultItem) => {
    setSignOffDoc(doc);
    setSelectedReviewerEmails([]);
    setSignOffNote('');
    setSignOffError('');
  };

  const handleSubmitSignOffRequest = (e: FormEvent) => {
    e.preventDefault();
    if (!liveSignOffDoc || !onRequestSignOff) return;
    if (selectedReviewerEmails.length === 0) {
      setSignOffError('Select at least one team member to request sign-off.');
      return;
    }
    const reviewers = selectedReviewerEmails
      .map((email) => {
        const member = activeSignOffCandidates.find(
          (m) => m.email.toLowerCase() === email.toLowerCase(),
        );
        return member ? { email: member.email, name: member.name } : null;
      })
      .filter((r): r is { email: string; name: string } => Boolean(r));

    if (reviewers.length === 0) {
      setSignOffError('Selected reviewers could not be resolved.');
      return;
    }
    onRequestSignOff(liveSignOffDoc.id, reviewers, signOffNote.trim() || undefined);
    setSelectedReviewerEmails([]);
    setSignOffNote('');
    setSignOffError('');
  };

  const handleVersionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!versionTargetDoc || !canManageVault || verUploading) return;
    const cleanVer = verTag.trim();
    if (!cleanVer) {
      setVerError('Version tag is required (e.g. v1.1 or v2.0).');
      return;
    }
    if (!verNote.trim()) {
      setVerError('Change summary note is required for version audit tracking.');
      return;
    }
    const safeVerUrl =
      verSourceType !== 'uploaded_file' ? sanitizeExternalHttpUrl(verUrl.trim()) : null;
    if (verSourceType !== 'uploaded_file' && !safeVerUrl) {
      setVerError('Please provide a valid http:// or https:// URL for this revision.');
      return;
    }
    if (verSourceType === 'uploaded_file' && !verFile) {
      setVerError('Please select an updated file to upload.');
      return;
    }
    if (verSourceType === 'uploaded_file' && verFile) {
      const lowerVerMime = (verFile.type || '').toLowerCase();
      if (
        lowerVerMime.includes('svg') ||
        lowerVerMime.includes('html') ||
        lowerVerMime.includes('javascript') ||
        /\.(svg|html?|xhtml|js|mjs|cjs)$/i.test(verFile.name)
      ) {
        setVerError('Unsupported file type for security reasons.');
        return;
      }
      if (storageStats.usedBytes + verFile.size > TEN_GB_BYTES) {
        setVerError(
          `Quota Exceeded: File exceeds remaining 10.0 GB quota (${formatStorageSize(storageStats.remainingBytes)} free).`,
        );
        return;
      }
    }

    setVerUploading(true);
    try {
      let uploadMeta: {
        url?: string;
        fileDataUrl?: string;
        storageBucket?: string;
        storagePath?: string;
        storageProvider: 'supabase_storage' | 'cloud_metadata';
      } | null = null;

      if (verSourceType === 'uploaded_file' && verFile) {
        uploadMeta = await dataService.documentVault.uploadFile(verFile, {
          id: `${versionTargetDoc.id}-${cleanVer}`,
          folder: versionTargetDoc.folder,
          department: versionTargetDoc.department,
        });
        if (!uploadMeta.url && !uploadMeta.fileDataUrl) {
          const objectUrl = URL.createObjectURL(verFile);
          setSessionBlobUrls((prev) => ({ ...prev, [versionTargetDoc.id]: objectUrl }));
        }
      }

      onUploadNewVersion(versionTargetDoc.id, {
        version: cleanVer.startsWith('v') ? cleanVer : `v${cleanVer}`,
        changeNote: verNote.trim(),
        sourceType: verSourceType,
        expiryDate: verExpiryDate.trim() || undefined,
        url:
          verSourceType !== 'uploaded_file'
            ? safeVerUrl ?? undefined
            : sanitizeExternalHttpUrl(uploadMeta?.url) ?? undefined,
        fileName: verSourceType === 'uploaded_file' ? verFile?.name : undefined,
        fileSize: verSourceType === 'uploaded_file' ? verFile?.size : undefined,
        mimeType:
          verSourceType === 'uploaded_file'
            ? verFile?.type || 'application/octet-stream'
            : undefined,
        fileDataUrl:
          verSourceType === 'uploaded_file'
            ? sanitizeSafeUploadDataUrl(uploadMeta?.fileDataUrl) ?? undefined
            : undefined,
        storageBucket: uploadMeta?.storageBucket,
        storagePath: uploadMeta?.storagePath,
        storageProvider:
          verSourceType === 'uploaded_file'
            ? uploadMeta?.storageProvider ?? 'cloud_metadata'
            : 'external_link',
      });
      setVersionTargetDoc(null);
    } catch (err) {
      setVerError(err instanceof Error ? err.message : 'Failed to upload new version.');
    } finally {
      setVerUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Read-Only Notice */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Department Document Vault
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Structured company repository across HR, Operations, Finance &amp; Client Contracts with version history, digital approval stamps, and 10.0 GB cloud storage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (onOpenPdfWorkspace) {
                onOpenPdfWorkspace();
                return;
              }
              setPdfExtractorSource(null);
              setPdfExtractorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Upload PDF / Forms Hub</span>
          </button>
          {isSuperAdmin && vaultRecycleItems.length > 0 && (
            <button
              type="button"
              onClick={() => setShowVaultBin((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Recycle Bin ({vaultRecycleItems.length})</span>
            </button>
          )}
          {!canManageVault ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Lock className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              Read-Only Access ({activeRole})
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add / Upload Document
            </button>
          )}
        </div>
      </div>

      {/* Super Admin Quick Vault Recycle Bin Drawer */}
      {isSuperAdmin && showVaultBin && vaultRecycleItems.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/70 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-amber-950 dark:text-amber-200">
                Vault 30-Day Recycle Bin ({vaultRecycleItems.length})
              </h3>
              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                Soft-deleted vault files remain recoverable by Super Admin for 30 days before auto-purge.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowVaultBin(false)}
              className="rounded-md p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {vaultRecycleItems.map((bin) => (
              <div
                key={bin.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white px-3.5 py-2.5 text-xs dark:border-amber-900/60 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{bin.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Deleted by {bin.deletedBy} · {formatDateTime(bin.deletedAt)} ·{' '}
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      {getRecycleBinDaysLeft(bin.expiresAt)} days left
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {onRestoreRecycleItem && (
                    <button
                      type="button"
                      onClick={() => onRestoreRecycleItem(bin.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </button>
                  )}
                  {onPurgeRecycleItem && (
                    <button
                      type="button"
                      onClick={() => onPurgeRecycleItem(bin.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                    >
                      Purge
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Enterprise Vault Storage Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
              <HardDrive className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Live Vault &amp; Folder Storage Usage
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Updates immediately whenever files or data are added, revised, or removed across folders
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-right dark:border-slate-700 dark:bg-slate-950">
              <p className="font-mono text-xs font-bold text-[#0F172A] tabular-nums dark:text-white">
                {formatStorageInGb(storageStats.usedBytes)} stored
                <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">
                  ({formatStorageInMb(storageStats.usedBytes)})
                </span>
              </p>
              <p className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                {formatStorageInGb(storageStats.remainingBytes)} remaining of 10.00 GB · {documents.length} total items
              </p>
            </div>
            <span
              className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                storageStats.usedPercent >= 90
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                  : storageStats.usedPercent >= 70
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-[#0F172A] text-white dark:bg-indigo-600'
              }`}
            >
              {storageStats.usedPercent.toFixed(2)}% Used
            </span>
          </div>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              storageStats.usedPercent >= 90
                ? 'bg-rose-600'
                : storageStats.usedPercent >= 70
                  ? 'bg-amber-500'
                  : 'bg-[#0F172A] dark:bg-indigo-500'
            }`}
            style={{
              width: `${
                storageStats.usedBytes > 0
                  ? Math.max(1.5, Math.min(100, storageStats.usedPercent))
                  : 0
              }%`,
            }}
          />
        </div>
      </div>

      {/* 4 Structured Vault Folders */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {VAULT_FOLDERS.map((f) => {
          const Icon = f.icon;
          const isActive = selectedFolder === f.id;
          const count = folderCounts[f.id] ?? 0;
          const fStats = folderStorageStats[f.id];
          const barWidth =
            fStats.bytes > 0 ? Math.max(2, Math.min(100, fStats.quotaSharePercent)) : 0;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFolder(isActive ? 'ALL' : f.id)}
              aria-pressed={isActive}
              className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                isActive
                  ? 'border-[#0F172A] bg-slate-100/80 ring-1 ring-[#0F172A] dark:border-indigo-400 dark:bg-indigo-950/40 dark:ring-indigo-400'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                      isActive
                        ? 'border-[#0F172A] bg-[#0F172A] text-white dark:border-indigo-500 dark:bg-indigo-600'
                        : 'border-slate-200 bg-slate-50 text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {count}
                    </span>
                    <span className="ml-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {count === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                </div>
                <p className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">{f.id}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{f.description}</p>
              </div>

              {/* Live Folder Storage Usage Readout (GB & MB) */}
              <div className="mt-3 rounded-lg border border-slate-200/90 bg-slate-50/90 px-2.5 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                    {fStats.gbLabel} stored
                  </span>
                  <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {fStats.mbLabel}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isActive
                        ? 'bg-[#0F172A] dark:bg-indigo-400'
                        : 'bg-[#1E3A8A] dark:bg-indigo-500'
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                  <span>
                    {fStats.fileCount} {fStats.fileCount === 1 ? 'file' : 'files'}
                    {fStats.linkCount > 0 ? ` · ${fStats.linkCount} links` : ''}
                  </span>
                  <span className="font-mono">{fStats.quotaSharePercent.toFixed(2)}% of 10 GB</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Folder Live Storage Banner */}
      {selectedFolder !== 'ALL' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0F172A]/20 bg-slate-100/80 px-4 py-3 dark:border-indigo-500/30 dark:bg-indigo-950/30">
          <div className="flex min-w-0 items-center gap-2.5">
            <HardDrive className="h-4 w-4 shrink-0 text-[#0F172A] dark:text-indigo-300" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                Folder: {selectedFolder}
              </p>
              <p className="font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                {folderStorageStats[selectedFolder].gbLabel} stored ({folderStorageStats[selectedFolder].mbLabel}) ·{' '}
                {folderStorageStats[selectedFolder].itemCount}{' '}
                {folderStorageStats[selectedFolder].itemCount === 1 ? 'item' : 'items'} in folder
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canManageVault && (
              <button
                type="button"
                onClick={() => {
                  resetForm(selectedFolder);
                  setShowAddModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add to {selectedFolder}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedFolder('ALL')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Show All Folders
            </button>
          </div>
        </div>
      )}

      {/* Expiry & Sign-Off Alerts Strip */}
      {(alertSummary.expired > 0 ||
        alertSummary.expiringSoon > 0 ||
        alertSummary.myPendingSignOffs > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="font-bold text-amber-950 dark:text-amber-200">
              Vault Governance Alerts:
            </span>
            {alertSummary.expired > 0 && (
              <button
                type="button"
                onClick={() => setExpiryFilter(expiryFilter === 'EXPIRED' ? 'ALL' : 'EXPIRED')}
                className="rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 font-semibold text-rose-800 hover:bg-rose-200 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-200"
              >
                {alertSummary.expired} Expired
              </button>
            )}
            {alertSummary.expiringSoon > 0 && (
              <button
                type="button"
                onClick={() =>
                  setExpiryFilter(expiryFilter === 'EXPIRING_SOON' ? 'ALL' : 'EXPIRING_SOON')
                }
                className="rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 hover:bg-amber-200 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200"
              >
                {alertSummary.expiringSoon} Expiring ≤ 30d
              </button>
            )}
            {alertSummary.myPendingSignOffs > 0 && (
              <button
                type="button"
                onClick={() => setExpiryFilter(expiryFilter === 'MY_SIGNOFF' ? 'ALL' : 'MY_SIGNOFF')}
                className="rounded-md border border-indigo-300 bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-800 hover:bg-indigo-200 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200"
              >
                {alertSummary.myPendingSignOffs} Awaiting Your Sign-Off
              </button>
            )}
          </div>
          {expiryFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setExpiryFilter('ALL')}
              className="text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
            >
              Show All Documents
            </button>
          )}
        </div>
      )}

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full min-w-0 flex-1 sm:min-w-[220px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents, descriptions, uploader or filenames..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
            />
          </div>

          <select
            value={selectedFolder}
            onChange={(e) => setSelectedFolder(e.target.value as 'ALL' | DocumentVaultFolder)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">All Folders</option>
            {VAULT_FOLDERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.id}
              </option>
            ))}
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by expiry or sign-off status"
            value={expiryFilter}
            onChange={(e) =>
              setExpiryFilter(
                e.target.value as 'ALL' | 'EXPIRING_SOON' | 'EXPIRED' | 'MY_SIGNOFF',
              )
            }
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="ALL">All Expiry &amp; Sign-Offs</option>
            <option value="EXPIRING_SOON">Expiring Soon (≤ 30d)</option>
            <option value="EXPIRED">Expired Only</option>
            <option value="MY_SIGNOFF">Pending My Sign-Off</option>
          </select>
        </div>

        <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
          {filteredDocuments.length} of {visibleDocuments.length} accessible files
        </p>
      </div>

      {/* Pending Maker-Checker Vault Proposals */}
      {pendingCreatedVaultDocs.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/70 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center gap-2">
            <PendingApprovalBadge label={`${pendingCreatedVaultDocs.length} Pending Super Admin Approval`} />
            <span className="text-xs font-semibold text-amber-950 dark:text-amber-200">
              Uploaded / Linked Vault Documents Awaiting Maker-Checker Review
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {pendingCreatedVaultDocs.map((chg) => (
              <div
                key={chg.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-amber-200/90 bg-white px-3.5 py-2.5 dark:border-amber-900/60 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                      {chg.itemLabel}
                    </span>
                    <PendingApprovalBadge compact />
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{chg.summary}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    By {chg.editorName} ({chg.editorDepartment}) · {formatDateTime(chg.submittedAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Document Registry Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {filteredDocuments.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <FolderLock className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              No vault documents in this view
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {canManageVault
                ? 'Upload files (PDF, DOCX, XLSX, PNG, JPG, CSV, ZIP) or link Google Drive files using the button above.'
                : 'No accessible documents have been published to this folder yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Document &amp; File Size</th>
                  <th className="px-4 py-3">Folder</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Access Tag</th>
                  <th className="px-4 py-3">Uploaded By &amp; Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {filteredDocuments.map((doc) => {
                  const isFile = doc.sourceType === 'uploaded_file';
                  const isConfirming = confirmDeleteId === doc.id;
                  const downloadSrc = resolveDownloadSource(doc);
                  const expiryInfo = getDocumentExpiryInfo(doc.expiryDate, todayStr);
                  const signOffList = doc.signOffRequests ?? [];
                  const ackCount = signOffList.filter(
                    (r) => r.status === 'Acknowledged' || r.status === 'Approved',
                  ).length;
                  const myPendingSignOff = signOffList.find(
                    (r) =>
                      (r.status === 'Pending' ||
                        r.status === 'Submitted' ||
                        r.status === 'Under Review') &&
                      r.reviewerEmail.trim().toLowerCase() === currentEmailLower,
                  );
                  const canPreview =
                    Boolean(downloadSrc) &&
                    (!isFile ||
                      isImageMime(doc.mimeType, doc.fileName) ||
                      isPdfMime(doc.mimeType, doc.fileName));

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-400">
                            {isFile ? (
                              <FileSpreadsheet className="h-4 w-4" />
                            ) : (
                              <Link2 className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {doc.title}
                              </p>
                              <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700 tabular-nums dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300">
                                {doc.currentVersion || 'v1.0'}
                              </span>
                              {doc.expiryDate && (
                                <DeadlineStatusBadge
                                  dueDate={doc.expiryDate}
                                  slaBreached={expiryInfo.status === 'expired'}
                                  compact
                                />
                              )}
                              {signOffList.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openSignOffModal(doc)}
                                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                    ackCount === signOffList.length
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                                      : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
                                  }`}
                                >
                                  <UserCheck className="h-3 w-3" />
                                  <span>
                                    Sign-Offs {ackCount}/{signOffList.length}
                                  </span>
                                </button>
                              )}
                              {doc.approvalStamp && (
                                <span
                                  title={`${doc.approvalStamp.badgeLabel} (${formatDateTime(doc.approvalStamp.stampedAt)})`}
                                  className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                                >
                                  <BadgeCheck className="h-3 w-3" />
                                  VERIFIED &amp; APPROVED
                                </span>
                              )}
                              {renderVaultWorkflowBadge(getVaultWorkflowStatus(doc))}
                              {pendingVaultEditIds.has(doc.id) && <PendingApprovalBadge compact />}
                              {(() => {
                                const docBytes = getVaultDocumentByteSize(doc);
                                return (
                                  <span
                                    title={`${formatStorageInGb(docBytes)} (${formatStorageInMb(docBytes)})`}
                                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                  >
                                    {formatStorageSize(docBytes)}
                                  </span>
                                );
                              })()}
                            </div>
                            {doc.description && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {doc.description}
                              </p>
                            )}
                            {getVaultWorkflowStatus(doc) === 'Rejected' && doc.rejectionReason && (
                              <p className="mt-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                                <span className="font-bold">Rejected{doc.reviewedBy ? ` (${doc.reviewedBy})` : ''}: </span>
                                {doc.rejectionReason}
                              </p>
                            )}
                            <p className="mt-0.5 font-mono text-[10px] text-slate-400 dark:text-slate-500">
                              {isFile
                                ? `${doc.fileName || 'File'} · ${
                                    doc.storageProvider === 'supabase_storage'
                                      ? 'Supabase Storage'
                                      : 'Cloud Synced'
                                  }`
                                : doc.url}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {doc.folder}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {doc.department}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            doc.accessTag === 'Admin Restricted'
                              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300'
                              : doc.accessTag === 'Editors & Admins'
                                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
                                : doc.accessTag === 'Department Only'
                                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                          }`}
                        >
                          {doc.accessTag}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {doc.uploadedBy}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                          {formatDateTime(doc.updatedAt || doc.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {myPendingSignOff && onAcknowledgeSignOff && (
                            <button
                              type="button"
                              onClick={() => onAcknowledgeSignOff(doc.id, myPendingSignOff.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Sign Off</span>
                            </button>
                          )}

                          {canPreview && (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-slate-700"
                            >
                              {isFile ? (
                                <Eye className="h-3 w-3" />
                              ) : (
                                <ExternalLink className="h-3 w-3" />
                              )}
                              {isFile ? 'Preview' : 'View'}
                            </button>
                          )}

                          {isFile && downloadSrc && (
                            <a
                              href={downloadSrc}
                              download={doc.fileName || `${doc.title}.bin`}
                              target={doc.url && !doc.fileDataUrl ? '_blank' : undefined}
                              rel={doc.url && !doc.fileDataUrl ? 'noreferrer' : undefined}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              <Download className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                              Download
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => setHistoryDoc(doc)}
                            title="View version history"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                          >
                            <History className="h-3 w-3" />
                            <span>History ({doc.versions?.length || 1})</span>
                          </button>

                          {canManageVault && onRequestSignOff && (
                            <button
                              type="button"
                              onClick={() => openSignOffModal(doc)}
                              title="Request reviewer sign-off"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              <UserCheck className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                              <span>Request Sign-Off</span>
                            </button>
                          )}

                          {canManageVault && (
                            <button
                              type="button"
                              onClick={() => openVersionModal(doc)}
                              title="Upload new version"
                              className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300"
                            >
                              <Upload className="h-3 w-3" />
                              <span>New Version</span>
                            </button>
                          )}

                          {isSuperAdmin && onTransitionVaultWorkflow && (
                            <>
                              {getVaultWorkflowStatus(doc) === 'Submitted' && (
                                <button
                                  type="button"
                                  onClick={() => onTransitionVaultWorkflow(doc.id, 'Under Review')}
                                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                                >
                                  <Clock className="h-3 w-3" />
                                  <span>Under Review</span>
                                </button>
                              )}
                              {getVaultWorkflowStatus(doc) !== 'Approved' && (
                                <button
                                  type="button"
                                  onClick={() => onTransitionVaultWorkflow(doc.id, 'Approved')}
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>Approve</span>
                                </button>
                              )}
                              {getVaultWorkflowStatus(doc) !== 'Rejected' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectModalTarget({
                                      kind: 'document',
                                      doc,
                                      label: doc.title,
                                    });
                                    setRejectReasonInput('');
                                    setRejectReasonError('');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                                >
                                  <XCircle className="h-3 w-3" />
                                  <span>Reject</span>
                                </button>
                              )}
                            </>
                          )}

                          {isSuperAdmin && !doc.approvalStamp && (
                            <button
                              type="button"
                              onClick={() => onStampDocument(doc.id)}
                              title="Attach Super Admin Digital Approval Stamp"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                            >
                              <BadgeCheck className="h-3 w-3" />
                              <span>Stamp &amp; Approve</span>
                            </button>
                          )}

                          {canManageVault &&
                            (isConfirming ? (
                              <div className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 dark:border-rose-800 dark:bg-rose-950/60">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteDocument(doc.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-1.5 py-0.5 text-[11px] font-bold text-rose-700 hover:underline dark:text-rose-300"
                                >
                                  Move to Bin
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(doc.id)}
                                title="Move document to 30-day Recycle Bin"
                                className="inline-flex items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-rose-800 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Document Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Add Document to Vault
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload files to 10.0 GB Cloud Storage or link a Google Drive resource
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Document Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., 2026 Employee Leave Policy Circular"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Folder
                  </label>
                  <select
                    value={folder}
                    onChange={(e) => setFolder(e.target.value as DocumentVaultFolder)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {VAULT_FOLDERS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.id}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Department
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Access Tag
                  </label>
                  <select
                    value={accessTag}
                    onChange={(e) => setAccessTag(e.target.value as DocumentVaultAccessTag)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {ACCESS_TAGS.filter((t) => activeRole === 'Admin' || t !== 'Admin Restricted').map(
                      (tag) => (
                        <option key={tag} value={tag}>
                          {tag}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              </div>

              {/* Live Folder Capacity & Projected Storage Impact */}
              {(() => {
                const currentFolderStats = folderStorageStats[folder];
                const addedBytes =
                  sourceType === 'uploaded_file' && selectedFile ? selectedFile.size : 0;
                const projectedBytes = currentFolderStats.bytes + addedBytes;
                return (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-950">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Folder Storage ({folder}):
                      </span>
                      <span className="font-mono font-bold text-[#0F172A] tabular-nums dark:text-slate-100">
                        {currentFolderStats.gbLabel} stored ({currentFolderStats.mbLabel})
                      </span>
                    </div>
                    {addedBytes > 0 && (
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-1 text-emerald-700 dark:border-slate-800 dark:text-emerald-300">
                        <span className="font-medium">After adding file:</span>
                        <span className="font-mono font-bold tabular-nums">
                          {formatStorageInGb(projectedBytes)} stored ({formatStorageInMb(projectedBytes)})
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Source Method
                </label>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[
                    { id: 'uploaded_file' as const, label: 'Upload File' },
                    { id: 'google_drive' as const, label: 'Google Drive Link' },
                    { id: 'external_link' as const, label: 'External URL' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSourceType(opt.id)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        sourceType === opt.id
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {sourceType !== 'uploaded_file' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {sourceType === 'google_drive'
                      ? 'Google Drive / Docs / Sheets URL'
                      : 'Document Reference URL'}
                  </label>
                  <input
                    type="url"
                    required
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://docs.google.com/document/d/..."
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Upload File (PDF, DOCX, XLSX, PNG, JPG, CSV, ZIP)
                    </label>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                      {formatStorageSize(storageStats.remainingBytes)} free
                    </span>
                  </div>
                  <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-medium text-slate-600 hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/30">
                    <Upload className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="truncate">
                      {selectedFile
                        ? `${selectedFile.name} (${formatStorageSize(selectedFile.size)})`
                        : 'Click to select PDF, DOCX, XLSX, PNG/JPG, CSV, or ZIP'}
                    </span>
                    <input
                      type="file"
                      accept={ACCEPTED_UPLOAD_TYPES}
                      className="sr-only"
                      onChange={(e) => handleFilePicked(e.target.files?.[0])}
                    />
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Expiry / Renewal Date (Optional)
                </label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Description / Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Summary, effective dates, or compliance notes..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  disabled={isUploading}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isUploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isUploading ? 'Uploading...' : 'Save to Vault'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Preview Modal for Uploaded Files & Linked Documents */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/80"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5 dark:border-slate-800">
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {previewDoc.title}
                </h3>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {previewDoc.folder} · {previewDoc.department} · {previewDoc.accessTag}
                  {previewDoc.fileSize ? ` · ${formatStorageSize(previewDoc.fileSize)}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {isPdfMime(previewDoc.mimeType, previewDoc.fileName) &&
                  resolveDownloadSource(previewDoc) && (
                    <button
                      type="button"
                      onClick={() => {
                        const url = resolveDownloadSource(previewDoc);
                        if (!url) return;
                        setPdfExtractorSource({
                          fileName: previewDoc.fileName || `${previewDoc.title}.pdf`,
                          url,
                        });
                        setPdfExtractorOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Extract Text
                    </button>
                  )}
                {resolveDownloadSource(previewDoc) && (
                  <a
                    href={resolveDownloadSource(previewDoc)}
                    download={previewDoc.fileName || undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-300 dark:hover:bg-slate-800"
                  >
                    {previewDoc.sourceType === 'uploaded_file' ? (
                      <>
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </>
                    ) : (
                      <>
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Source Link
                      </>
                    )}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-50 p-4 dark:bg-slate-950">
              {previewDoc.sourceType === 'uploaded_file' &&
              resolveDownloadSource(previewDoc) &&
              isImageMime(previewDoc.mimeType, previewDoc.fileName) ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <img
                    src={resolveDownloadSource(previewDoc)}
                    alt={previewDoc.title}
                    className="max-h-full max-w-full rounded-lg object-contain"
                  />
                </div>
              ) : previewDoc.sourceType === 'uploaded_file' &&
                resolveDownloadSource(previewDoc) &&
                isPdfMime(previewDoc.mimeType, previewDoc.fileName) ? (
                <iframe
                  title={previewDoc.title}
                  src={resolveDownloadSource(previewDoc)}
                  className="h-full w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800"
                />
              ) : previewDoc.url && getEmbedPreviewUrl(previewDoc.url) ? (
                <iframe
                  title={previewDoc.title}
                  src={getEmbedPreviewUrl(previewDoc.url)!}
                  className="h-full w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                  <Link2 className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
                  <p className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {previewDoc.title}
                  </p>
                  {previewDoc.description && (
                    <p className="mt-1 max-w-md text-xs text-slate-600 dark:text-slate-300">
                      {previewDoc.description}
                    </p>
                  )}
                  <p className="mt-3 break-all font-mono text-xs text-slate-500 dark:text-slate-400">
                    {previewDoc.fileName || previewDoc.url}
                  </p>
                  {resolveDownloadSource(previewDoc) && (
                    <a
                      href={resolveDownloadSource(previewDoc)}
                      download={previewDoc.fileName || undefined}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {previewDoc.sourceType === 'uploaded_file'
                        ? 'Download File'
                        : 'Open Document URL'}
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Upload New Document Version Modal */}
      {versionTargetDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Upload New Version — {versionTargetDoc.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Current active version: {versionTargetDoc.currentVersion || 'v1.0'} · Previous revisions remain archived in Version History
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVersionTargetDoc(null)}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleVersionSubmit} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {verError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                  {verError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    New Version Tag
                  </label>
                  <input
                    type="text"
                    required
                    value={verTag}
                    onChange={(e) => setVerTag(e.target.value)}
                    placeholder="v1.1"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Source Type
                  </label>
                  <select
                    value={verSourceType}
                    onChange={(e) => setVerSourceType(e.target.value as DocumentVaultSourceType)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="uploaded_file">Upload File</option>
                    <option value="google_drive">Google Drive Link</option>
                    <option value="external_link">External URL</option>
                  </select>
                </div>
              </div>

              {verSourceType !== 'uploaded_file' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Updated Document URL
                  </label>
                  <input
                    type="url"
                    required
                    value={verUrl}
                    onChange={(e) => setVerUrl(e.target.value)}
                    placeholder="https://docs.google.com/..."
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Select Replacement File
                  </label>
                  <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-medium text-slate-600 hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                    <Upload className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="truncate">
                      {verFile
                        ? `${verFile.name} (${formatStorageSize(verFile.size)})`
                        : 'Choose updated file...'}
                    </span>
                    <input
                      type="file"
                      accept={ACCEPTED_UPLOAD_TYPES}
                      className="sr-only"
                      onChange={(e) => setVerFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Updated Expiry / Renewal Date (Optional)
                </label>
                <input
                  type="date"
                  value={verExpiryDate}
                  onChange={(e) => setVerExpiryDate(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Change Summary Note <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={verNote}
                  onChange={(e) => setVerNote(e.target.value)}
                  placeholder="Describe what changed in this revision..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setVersionTargetDoc(null)}
                  disabled={verUploading}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verUploading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {verUploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Publish {verTag}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Version History Modal */}
      {historyDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Version History — {historyDoc.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Active Version: {historyDoc.currentVersion || 'v1.0'} · {historyDoc.folder}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryDoc(null)}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {historyDoc.approvalStamp && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs dark:border-emerald-800/70 dark:bg-emerald-950/40">
                  <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                    <BadgeCheck className="h-4 w-4 shrink-0" />
                    <span>{historyDoc.approvalStamp.badgeLabel}</span>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                    {formatDateTime(historyDoc.approvalStamp.stampedAt)}
                  </span>
                </div>
              )}

              {(historyDoc.versions && historyDoc.versions.length > 0
                ? [...historyDoc.versions].reverse()
                : [
                    {
                      version: historyDoc.currentVersion || 'v1.0',
                      updatedAt: historyDoc.updatedAt || historyDoc.createdAt,
                      updatedBy: historyDoc.uploadedBy,
                      updatedByEmail: historyDoc.uploadedByEmail,
                      changeNote: 'Initial document upload',
                      url: historyDoc.url,
                      fileName: historyDoc.fileName,
                      fileSize: historyDoc.fileSize,
                      fileDataUrl: historyDoc.fileDataUrl,
                    },
                  ]
              ).map((entry, idx) => {
                const entryHref =
                  sanitizeSafeUploadDataUrl(entry.fileDataUrl) ||
                  sanitizeExternalHttpUrl(entry.url) ||
                  undefined;
                return (
                  <div
                    key={`${entry.version}-${entry.updatedAt}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {entry.version}
                        </span>
                        {idx === 0 && (
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                            Active Release
                          </span>
                        )}
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {entry.updatedBy}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDateTime(entry.updatedAt)}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">
                      {entry.changeNote}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {entry.fileName
                          ? `${entry.fileName}${entry.fileSize ? ` (${formatStorageSize(entry.fileSize)})` : ''}`
                          : entry.url || 'Vault revision'}
                      </span>
                      {entryHref && (
                        <a
                          href={entryHref}
                          download={entry.fileName || undefined}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300"
                        >
                          <Download className="h-3 w-3" />
                          Open Revision
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sign-Off Requests Modal */}
      {liveSignOffDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Document Sign-Offs — {liveSignOffDoc.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track reviewer acknowledgments and request official document sign-off
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSignOffDoc(null)}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Sign-Off History */}
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Sign-Off Status ({liveSignOffDoc.signOffRequests?.length ?? 0})
                </p>
                {!liveSignOffDoc.signOffRequests || liveSignOffDoc.signOffRequests.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    No sign-off requests sent for this document yet.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {liveSignOffDoc.signOffRequests.map((req) => {
                      const isPendingSignOff =
                        req.status === 'Pending' ||
                        req.status === 'Submitted' ||
                        req.status === 'Under Review';
                      const canActOnSignOff =
                        isPendingSignOff &&
                        (req.reviewerEmail.trim().toLowerCase() === currentEmailLower ||
                          isSuperAdmin);
                      return (
                        <div
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {req.reviewerName}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                  req.status === 'Acknowledged' || req.status === 'Approved'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : req.status === 'Rejected'
                                      ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300'
                                      : req.status === 'Under Review'
                                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300'
                                        : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
                                }`}
                              >
                                {req.status === 'Acknowledged' || req.status === 'Approved' ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : req.status === 'Rejected' ? (
                                  <XCircle className="h-3 w-3" />
                                ) : (
                                  <Clock className="h-3 w-3" />
                                )}
                                <span>
                                  {req.status === 'Acknowledged' || req.status === 'Approved'
                                    ? 'Approved / Signed Off'
                                    : req.status}
                                </span>
                              </span>
                            </div>
                            <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              Requested by {req.requestedBy} · {formatDateTime(req.requestedAt)}
                              {req.signedOffAt
                                ? ` · Signed ${formatDateTime(req.signedOffAt)}`
                                : ''}
                            </p>
                            {req.note && (
                              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                                Note: {req.note}
                              </p>
                            )}
                            {req.status === 'Rejected' && req.rejectionReason && (
                              <p className="mt-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                                <span className="font-bold">
                                  Rejected{req.reviewedBy ? ` by ${req.reviewedBy}` : ''}:{' '}
                                </span>
                                {req.rejectionReason}
                              </p>
                            )}
                          </div>
                          {canActOnSignOff && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {req.status !== 'Under Review' && onDecisionSignOff && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDecisionSignOff(liveSignOffDoc.id, req.id, 'Under Review')
                                  }
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
                                >
                                  <Clock className="h-3.5 w-3.5" />
                                  <span>Under Review</span>
                                </button>
                              )}
                              {onAcknowledgeSignOff && (
                                <button
                                  type="button"
                                  onClick={() => onAcknowledgeSignOff(liveSignOffDoc.id, req.id)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Approve / Sign Off</span>
                                </button>
                              )}
                              {onDecisionSignOff && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectModalTarget({
                                      kind: 'signoff',
                                      doc: liveSignOffDoc,
                                      signOffId: req.id,
                                      label: `${liveSignOffDoc.title} (${req.reviewerName})`,
                                    });
                                    setRejectReasonInput('');
                                    setRejectReasonError('');
                                  }}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Reject</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Request New Sign-Off Form */}
              {canManageVault && onRequestSignOff && (
                <form
                  onSubmit={handleSubmitSignOffRequest}
                  className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800"
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Request Reviewer Sign-Off
                  </p>
                  {signOffError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                      {signOffError}
                    </div>
                  )}
                  <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/50">
                    {activeSignOffCandidates.map((member) => {
                      const checked = selectedReviewerEmails.includes(member.email);
                      return (
                        <label
                          key={member.id}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                            checked
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-indigo-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSignOffError('');
                              setSelectedReviewerEmails((prev) =>
                                e.target.checked
                                  ? [...prev, member.email]
                                  : prev.filter((em) => em !== member.email),
                              );
                            }}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                          />
                          <span className="min-w-0 flex-1 truncate font-semibold">
                            {member.name}
                          </span>
                          <span className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
                            {member.department}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={signOffNote}
                    onChange={(e) => setSignOffNote(e.target.value)}
                    placeholder="Optional review note (e.g., Please acknowledge updated SLA policy)..."
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSignOffDoc(null)}
                      className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Send Sign-Off Request</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Mandatory Rejection Reason Modal (Document Workflow or Sign-Off) */}
      {rejectModalTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-label="Mandatory Rejection Reason"
        >
          <div className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Reject {rejectModalTarget.kind === 'signoff' ? 'Sign-Off Request' : 'Vault Document'}
                </h3>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {rejectModalTarget.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalTarget(null)}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = rejectReasonInput.trim();
                if (trimmed.length < 3) {
                  setRejectReasonError('Please provide a clear rejection reason (at least 3 characters).');
                  return;
                }
                if (rejectModalTarget.kind === 'signoff' && rejectModalTarget.signOffId) {
                  onDecisionSignOff?.(
                    rejectModalTarget.doc.id,
                    rejectModalTarget.signOffId,
                    'Rejected',
                    trimmed,
                  );
                } else {
                  onTransitionVaultWorkflow?.(rejectModalTarget.doc.id, 'Rejected', trimmed);
                }
                setRejectModalTarget(null);
                setRejectReasonInput('');
                setRejectReasonError('');
              }}
              className="space-y-4 p-5"
            >
              {rejectReasonError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                  {rejectReasonError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mandatory Rejection Reason <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectReasonInput}
                  onChange={(e) => {
                    setRejectReasonInput(e.target.value);
                    if (rejectReasonError) setRejectReasonError('');
                  }}
                  placeholder="Explain the missing compliance detail or reason for rejection..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRejectModalTarget(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Confirm Reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PdfTextExtractorModal
        open={pdfExtractorOpen}
        initialSource={pdfExtractorSource}
        userKey={currentUser.email || currentUser.id}
        onSaveCvToEmployee={onSaveCvToEmployee}
        onNavigateToOurEmployee={onNavigateToOurEmployee}
        onClose={() => {
          setPdfExtractorOpen(false);
          setPdfExtractorSource(null);
        }}
      />
    </div>
  );
}
