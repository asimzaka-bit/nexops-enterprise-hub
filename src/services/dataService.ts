/**
 * ============================================================================
 * NexOps Enterprise Hub — Modular Data Persistence & Cloud Sync Service
 * ============================================================================
 *
 * Connects directly to live Supabase Auth & all 8 PostgreSQL tables:
 *   1. `nexops_requests`
 *   2. `nexops_audit_logs`
 *   3. `nexops_projects`
 *   4. `nexops_assets`
 *   5. `nexops_sops`
 *   6. `nexops_leaves`
 *   7. `nexops_moms`
 *   8. `nexops_system_state`
 * using `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, with automatic
 * `localStorage` offline fallback when environment variables are not configured.
 *
 * ----------------------------------------------------------------------------
 * SUPABASE POSTGRESQL SCHEMA (Run in Supabase SQL Editor)
 * ----------------------------------------------------------------------------
 *
 * -- 1. Operational Requests Table
 * CREATE TABLE IF NOT EXISTS public.nexops_requests (
 *   id TEXT PRIMARY KEY,
 *   title TEXT NOT NULL,
 *   category TEXT NOT NULL,
 *   department TEXT NOT NULL,
 *   priority TEXT NOT NULL CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
 *   status TEXT NOT NULL CHECK (status IN ('Draft', 'Submitted', 'Under QA Review', 'Revision Required', 'Approved', 'Rejected')),
 *   due_date TEXT NOT NULL,
 *   description TEXT NOT NULL,
 *   reference_link TEXT NOT NULL DEFAULT '',
 *   submitted_by TEXT NOT NULL,
 *   checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
 *   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 2. Immutable Audit Logs Table
 * CREATE TABLE IF NOT EXISTS public.nexops_audit_logs (
 *   id TEXT PRIMARY KEY,
 *   request_id TEXT NOT NULL,
 *   actor_name TEXT NOT NULL,
 *   actor_role TEXT NOT NULL CHECK (actor_role IN ('Admin', 'Editor', 'Viewer', 'Manager / QA Reviewer', 'Staff / Contributor')),
 *   action_type TEXT NOT NULL CHECK (action_type IN ('Created', 'Status Changed', 'Checklist Updated', 'Comment Added', 'Team Updated')),
 *   details TEXT NOT NULL,
 *   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 3. Projects & Clients Directory Table
 * CREATE TABLE IF NOT EXISTS public.nexops_projects (
 *   id TEXT PRIMARY KEY,
 *   code TEXT NOT NULL,
 *   name TEXT NOT NULL,
 *   type TEXT NOT NULL,
 *   lead_manager TEXT NOT NULL,
 *   department TEXT NOT NULL,
 *   status TEXT NOT NULL,
 *   budget_hours NUMERIC NOT NULL DEFAULT 0,
 *   currency TEXT NOT NULL DEFAULT 'USD',
 *   estimated_budget NUMERIC NOT NULL DEFAULT 0,
 *   actual_spend NUMERIC NOT NULL DEFAULT 0,
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 4. Assets & Inventory Registry Table
 * CREATE TABLE IF NOT EXISTS public.nexops_assets (
 *   id TEXT PRIMARY KEY,
 *   tag TEXT NOT NULL,
 *   name TEXT NOT NULL,
 *   category TEXT NOT NULL,
 *   assigned_to TEXT NOT NULL,
 *   department TEXT NOT NULL,
 *   condition TEXT NOT NULL,
 *   status TEXT NOT NULL,
 *   serial_number TEXT,
 *   location TEXT,
 *   stock_quantity INTEGER DEFAULT 1,
 *   min_stock_threshold INTEGER DEFAULT 0,
 *   history JSONB NOT NULL DEFAULT '[]'::jsonb,
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 5. Corporate SOP & Knowledge Vault Table
 * CREATE TABLE IF NOT EXISTS public.nexops_sops (
 *   id TEXT PRIMARY KEY,
 *   code TEXT NOT NULL,
 *   title TEXT NOT NULL,
 *   category TEXT NOT NULL,
 *   version TEXT NOT NULL,
 *   department TEXT NOT NULL,
 *   effective_date TEXT NOT NULL,
 *   mandatory_read BOOLEAN NOT NULL DEFAULT true,
 *   author_name TEXT NOT NULL,
 *   purpose TEXT NOT NULL,
 *   scope TEXT NOT NULL,
 *   procedure_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
 *   compliance_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
 *   acknowledgments JSONB NOT NULL DEFAULT '[]'::jsonb,
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 6. Leave & Time-Off Approvals Table
 * CREATE TABLE IF NOT EXISTS public.nexops_leaves (
 *   id TEXT PRIMARY KEY,
 *   code TEXT NOT NULL,
 *   employee_id TEXT NOT NULL,
 *   employee_name TEXT NOT NULL,
 *   department TEXT NOT NULL,
 *   leave_type TEXT NOT NULL,
 *   start_date TEXT NOT NULL,
 *   end_date TEXT NOT NULL,
 *   total_days INTEGER NOT NULL DEFAULT 1,
 *   reason TEXT NOT NULL,
 *   status TEXT NOT NULL,
 *   backup_delegate_name TEXT,
 *   reviewer_name TEXT,
 *   reviewer_notes TEXT,
 *   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 7. Meeting Minutes & Action Items (MoM) Table
 * CREATE TABLE IF NOT EXISTS public.nexops_moms (
 *   id TEXT PRIMARY KEY,
 *   code TEXT NOT NULL,
 *   title TEXT NOT NULL,
 *   meeting_date TEXT NOT NULL,
 *   department TEXT NOT NULL,
 *   facilitator TEXT NOT NULL,
 *   attendees JSONB NOT NULL DEFAULT '[]'::jsonb,
 *   summary TEXT NOT NULL,
 *   decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
 *   action_items JSONB NOT NULL DEFAULT '[]'::jsonb,
 *   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 8. User Profiles, RBAC Roles & Admin Approval Status Table + Storage Bucket
 * CREATE TABLE IF NOT EXISTS public.profiles (
 *   id TEXT PRIMARY KEY,
 *   email TEXT UNIQUE,
 *   full_name TEXT,
 *   employee_id TEXT,
 *   role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer', 'editor', 'admin')),
 *   approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
 *   is_super_admin BOOLEAN NOT NULL DEFAULT false,
 *   active BOOLEAN NOT NULL DEFAULT true,
 *   approved_by TEXT,
 *   approved_at TIMESTAMPTZ,
 *   department TEXT,
 *   title TEXT,
 *   sign_off_title TEXT,
 *   avatar_url TEXT,
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'pending';
 * ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN NOT NULL DEFAULT false;
 * ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;
 * ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS approved_by TEXT;
 * ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
 *
 * -- Ensure sole permanent Super Admin profile & standard Viewer downgrade
 * UPDATE public.profiles
 * SET role = 'admin', approval_status = 'approved', is_super_admin = true, active = true
 * WHERE LOWER(email) = 'hassanzaka018@gmail.com';
 *
 * UPDATE public.profiles
 * SET role = 'viewer', is_super_admin = false
 * WHERE LOWER(email) IN ('ghangster777@gmail.com', 'asim.zaka@mmpakistan.com');
 *
 * INSERT INTO storage.buckets (id, name, public)
 * VALUES ('avatars', 'avatars', true)
 * ON CONFLICT (id) DO NOTHING;
 *
 * CREATE POLICY "Public Avatar Read" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
 * CREATE POLICY "Allow Avatar Upload" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'avatars');
 * CREATE POLICY "Allow Avatar Update" ON storage.objects FOR UPDATE USING (bucket_id = 'avatars');
 * CREATE POLICY "Allow Avatar Delete" ON storage.objects FOR DELETE USING (bucket_id = 'avatars');
 *
 * -- 9. Workspace Tools — Gmail Sent History Table
 * CREATE TABLE IF NOT EXISTS public.nexops_workspace_emails (
 *   id TEXT PRIMARY KEY,
 *   sender_email TEXT NOT NULL,
 *   sender_name TEXT NOT NULL,
 *   to_recipients TEXT NOT NULL,
 *   cc_recipients TEXT NOT NULL DEFAULT '',
 *   subject TEXT NOT NULL,
 *   body TEXT NOT NULL,
 *   delivery_method TEXT NOT NULL,
 *   gmail_message_id TEXT,
 *   status TEXT NOT NULL,
 *   sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 10. Workspace Tools — Shared Google Docs, Sheets & Forms Links Table
 * CREATE TABLE IF NOT EXISTS public.nexops_workspace_links (
 *   id TEXT PRIMARY KEY,
 *   tool_type TEXT NOT NULL CHECK (tool_type IN ('docs', 'sheets', 'forms')),
 *   title TEXT NOT NULL,
 *   url TEXT NOT NULL,
 *   google_file_id TEXT,
 *   department TEXT NOT NULL,
 *   notes TEXT NOT NULL DEFAULT '',
 *   added_by TEXT NOT NULL,
 *   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * -- 11. Key-Value System State Table (Branding, Custom Lists, Permission Matrix, Circulars, Shared Metadata)
 * CREATE TABLE IF NOT EXISTS public.nexops_system_state (
 *   state_key TEXT PRIMARY KEY,
 *   payload JSONB NOT NULL DEFAULT '{}'::jsonb,
 *   updated_by TEXT,
 *   updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
 * );
 *
 * CREATE INDEX IF NOT EXISTS idx_nexops_audit_request_id ON public.nexops_audit_logs(request_id);
 * CREATE INDEX IF NOT EXISTS idx_nexops_audit_created_at ON public.nexops_audit_logs(created_at DESC);
 *
 * -- Enable Row-Level Security (RLS) & Policies for Client Access across all 11 tables
 * ALTER TABLE public.nexops_requests ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_audit_logs ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_projects ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_assets ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_sops ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_leaves ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_moms ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_workspace_emails ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_workspace_links ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE public.nexops_system_state ENABLE ROW LEVEL SECURITY;
 *
 * CREATE POLICY "Allow all nexops_requests" ON public.nexops_requests FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all nexops_audit_logs" ON public.nexops_audit_logs FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all nexops_projects" ON public.nexops_projects FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all nexops_assets" ON public.nexops_assets FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all nexops_sops" ON public.nexops_sops FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all nexops_leaves" ON public.nexops_leaves FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all nexops_moms" ON public.nexops_moms FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all profiles" ON public.profiles FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all nexops_workspace_emails" ON public.nexops_workspace_emails FOR ALL USING (true) WITH CHECK (true);
 * CREATE POLICY "Allow all nexops_workspace_links" ON public.nexops_workspace_links FOR ALL USING (true) WITH CHECK (true);
 * -- NOTE: Do NOT add an open policy on nexops_system_state or team_chat_messages.
 * -- Apply supabase/migrations/20261229_private_dm_rls.sql for strict participant-only RLS.
 *
 * -- Enable Supabase Realtime replication across all tables for live cross-device sync
 * ALTER PUBLICATION supabase_realtime ADD TABLE
 *   public.nexops_requests,
 *   public.nexops_audit_logs,
 *   public.nexops_projects,
 *   public.nexops_assets,
 *   public.nexops_sops,
 *   public.nexops_leaves,
 *   public.nexops_moms,
 *   public.profiles,
 *   public.nexops_workspace_emails,
 *   public.nexops_workspace_links,
 *   public.nexops_system_state;
 * ============================================================================
 */

import { createClient, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { createSeedState, DEFAULT_PERMISSION_MATRIX, DEFAULT_TEAM_POLLS } from '../data/seedData';
import {
  AnnouncementPriorityTag,
  AnnouncementSeverity,
  AppNotification,
  ApprovalStageSignOff,
  ApprovalStatus,
  AssetCategory,
  AssetCondition,
  AssetHistoryEntry,
  AssetStatus,
  AttendanceLog,
  AttendanceStatus,
  AuditActionType,
  AuditEvent,
  AuthSession,
  CalendarEvent,
  ChecklistItem,
  CompanyAnnouncement,
  CompanyAsset,
  CompanyBrandingConfig,
  CompanyProject,
  CorporateMailMessage,
  CurrencyCode,
  DEFAULT_CATEGORIES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_SLA_POLICY,
  Department,
  DocumentVaultAccessTag,
  DocumentVaultFolder,
  DocumentVaultItem,
  DocumentVaultSourceType,
  DocumentVersionEntry,
  DigitalApprovalStamp,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  MasterKeyConfig,
  MeetingActionItem,
  MeetingMinute,
  NavSection,
  NexOpsState,
  OperationalRequest,
  PendingEditorChange,
  PermissionMatrix,
  ProjectStatus,
  ProjectType,
  RecycleBinItem,
  RequestStatus,
  Role,
  SlaPolicyConfig,
  SopAcknowledgment,
  SopCategory,
  SopDocument,
  SupabaseTableKey,
  TableSyncStatus,
  TaskComment,
  TaskSubtask,
  TeamChatMessage,
  TeamMember,
  TeamPoll,
  TripRequest,
  WorkflowApprovalStatus,
  WorkspaceDocToolType,
  WorkspaceEmailLog,
  WorkspaceSavedLink,
} from '../types/nexops';
import {
  extractDmPeerEmail,
  fromDbRole,
  isLegacyDowngradedViewerEmail,
  isPrivateCommsAuditEvent,
  isStrictChatParticipant,
  isStrictDmThreadMessage,
  isStrictMailParticipant,
  isStrictWorkspaceEmailParticipant,
  isSuperAdminEmail,
  isSuperAdminEmployeeId,
  normalizeApprovalStatus,
  normalizePermissionMatrix,
  normalizePrivateChatMessage,
  normalizeRole,
  normalizeShiftRosters,
  normalizeTeamPolls,
  normalizeTripRequests,
  pruneExpiredRecycleBin,
  sanitizePostgrestEmailFilter,
  sanitizeUserFacingErrorText,
  sortTeamMembersStable,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_EMPLOYEE_ID,
  toDbRole,
  upsertTeamMemberStable,
  validateStrongPassword,
} from '../utils/storage';
import { prepareAvatarUploadAsset } from '../utils/avatarImage';

const STORAGE_KEY = 'nexops_enterprise_hub_state_v3';
const AUTH_SESSION_KEY = 'nexops_enterprise_auth_session_v1';
const BRANDING_STORAGE_KEY = 'nexops_enterprise_branding_v1';
const MASTER_KEY_STORAGE_KEY = 'nexops_enterprise_master_key_v1';
const REQUEST_PROJECTS_MAP_KEY = 'nexops_enterprise_request_projects_v1';
const REQUEST_ASSETS_MAP_KEY = 'nexops_enterprise_request_assets_v1';
const REQUEST_META_MAP_KEY = 'nexops_enterprise_request_meta_v1';
const LOCAL_CREDENTIALS_KEY = 'nexops_enterprise_credentials_v1';
const USER_AVATARS_LOCAL_KEY = 'nexops_enterprise_user_avatars_v1';
const PENDING_AVATAR_SYNC_KEY = 'nexops_enterprise_pending_avatar_sync_v1';
const OWNERSHIP_TRANSFER_LOCAL_KEY = 'nexops_ownership_transfer_hassanzaka018_v1';
const OWNERSHIP_TRANSFER_SESSION_LOCAL_KEY = 'nexops_ownership_transfer_session_hassanzaka018_v1';
const SUPER_ADMIN_BOOTSTRAP_DIGEST =
  '7a1f74dc5c00cdac822b7e04f37d71fc118bbb6b0f03b0013846d03baa825e8b';

export const DEFAULT_COMPANY_BRANDING: CompanyBrandingConfig = {
  companyName: 'NexOps Enterprise Hub',
  tagline: 'Unified Operations, QA & Approval',
  departments: [...DEFAULT_DEPARTMENTS],
  categories: [...DEFAULT_CATEGORIES],
  approvalBudgetThresholdUsd: 5000,
  slaPolicy: { ...DEFAULT_SLA_POLICY },
  teamChatEnabled: true,
  maintenanceMode: false,
};

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

const hasValidSupabaseConfig =
  Boolean(SUPABASE_URL.trim()) &&
  Boolean(SUPABASE_ANON_KEY.trim()) &&
  !SUPABASE_URL.includes('YOUR_SUPABASE') &&
  !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE');

export const supabase: SupabaseClient | null = hasValidSupabaseConfig
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

export type PersistenceMode = 'supabase' | 'local';

export function getPersistenceMode(): PersistenceMode {
  return supabase ? 'supabase' : 'local';
}

// ---------------------------------------------------------------------------
// LocalStorage Fallback Cache & Credential Helpers
// ---------------------------------------------------------------------------

function getWebCryptoSubtle(): SubtleCrypto {
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (!cryptoObj?.subtle) {
    throw new Error('Secure cryptographic hashing is unavailable in this browser.');
  }
  return cryptoObj.subtle;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256HexLegacy(input: string): Promise<string> {
  const subtle = getWebCryptoSubtle();
  const encoded = new TextEncoder().encode(input);
  const digest = await subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

async function derivePbkdf2Sha256Hex(
  secret: string,
  saltBytes: Uint8Array,
  iterations = 100_000,
): Promise<string> {
  const subtle = getWebCryptoSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const saltBuffer = new Uint8Array(saltBytes).buffer;
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

async function hashCredentialSecret(email: string, password: string): Promise<string> {
  const input = `${email.trim().toLowerCase()}::${password}`;
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (!cryptoObj?.subtle || !cryptoObj.getRandomValues) {
    throw new Error('Secure cryptographic hashing is unavailable in this browser.');
  }
  const salt = new Uint8Array(16);
  cryptoObj.getRandomValues(salt);
  const derivedHex = await derivePbkdf2Sha256Hex(input, salt, 100_000);
  return `v2$${bytesToHex(salt)}$${derivedHex}`;
}

async function verifyCredentialSecret(
  email: string,
  password: string,
  storedDigest?: string | null,
): Promise<{ matched: boolean; needsUpgrade: boolean }> {
  if (!storedDigest) return { matched: false, needsUpgrade: false };
  const input = `${email.trim().toLowerCase()}::${password}`;
  if (storedDigest.startsWith('v2$')) {
    const parts = storedDigest.split('$');
    if (parts.length !== 3) return { matched: false, needsUpgrade: false };
    const saltBytes = hexToBytes(parts[1]);
    if (!saltBytes) return { matched: false, needsUpgrade: false };
    const candidateHex = await derivePbkdf2Sha256Hex(input, saltBytes, 100_000);
    return {
      matched: constantTimeHexEqual(candidateHex, parts[2]),
      needsUpgrade: false,
    };
  }
  if (/^[0-9a-f]{64}$/i.test(storedDigest)) {
    const legacyHex = await sha256HexLegacy(input);
    const matched = constantTimeHexEqual(legacyHex, storedDigest.toLowerCase());
    return { matched, needsUpgrade: matched };
  }
  return { matched: false, needsUpgrade: false };
}

function readLocalCredentials(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LOCAL_CREDENTIALS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

async function saveLocalCredential(email: string, password: string): Promise<void> {
  try {
    const creds = readLocalCredentials();
    creds[email.trim().toLowerCase()] = await hashCredentialSecret(email, password);
    localStorage.setItem(LOCAL_CREDENTIALS_KEY, JSON.stringify(creds));
  } catch {
    // Ignore storage quota restrictions
  }
}

function isLegacyDemoMember(member: TeamMember): boolean {
  const email = (member.email ?? '').toLowerCase();
  return (
    email.endsWith('@nexops-corp.example') ||
    ['usr-admin-01', 'usr-qa-01', 'usr-staff-01', 'usr-ops-02', 'usr-fin-03', 'usr-eng-04', 'usr-qa-05'].includes(
      member.id,
    )
  );
}

function enforceMemberInvariants(member: TeamMember, idx = 0): TeamMember {
  const isSuper = isSuperAdminEmail(member.email);
  const parsedRole = normalizeRole(member.role);
  const role: Role = isSuper ? 'Admin' : parsedRole === 'Editor' ? 'Editor' : 'Viewer';
  let approvalStatus: ApprovalStatus = isSuper
    ? 'approved'
    : normalizeApprovalStatus(
        member.approvalStatus ?? (member.active === false ? 'deactivated' : 'approved'),
        member.email,
      );
  let active = isSuper ? true : member.active !== false;
  if (!isSuper) {
    if (approvalStatus === 'rejected' || approvalStatus === 'deactivated') {
      active = false;
    } else if (approvalStatus === 'approved' && member.active === false) {
      approvalStatus = 'deactivated';
      active = false;
    } else if (approvalStatus === 'pending') {
      active = false;
    } else if (approvalStatus === 'approved') {
      active = true;
    }
  }
  const normalizedTitle =
    !isSuper && member.title === 'Primary Super Administrator'
      ? defaultTitleForRole(role)
      : member.title || (isSuper ? 'Primary Super Administrator' : defaultTitleForRole(role));
  const normalizedSignOff =
    !isSuper && member.signOffTitle === 'Primary Super Administrator'
      ? defaultTitleForRole(role)
      : member.signOffTitle || normalizedTitle || role;

  const resolvedEmpId = isSuper
    ? SUPER_ADMIN_EMPLOYEE_ID
    : isSuperAdminEmployeeId(member.employeeId)
      ? deriveEmployeeCode(member.email || member.id || String(idx))
      : member.employeeId || deriveEmployeeCode(member.email || member.id || String(idx));

  return {
    ...member,
    role,
    approvalStatus,
    isSuperAdmin: isSuper,
    active,
    employeeId: resolvedEmpId,
    title: normalizedTitle,
    signOffTitle: normalizedSignOff,
  };
}

function dedupeTeamMembers(members: TeamMember[]): TeamMember[] {
  const seenIds = new Set<string>();
  const seenEmails = new Set<string>();
  const result: TeamMember[] = [];
  for (const m of members) {
    const cleanId = (m.id ?? '').trim();
    const cleanEmail = (m.email ?? '').trim().toLowerCase();
    if (cleanId && seenIds.has(cleanId)) continue;
    if (cleanEmail && seenEmails.has(cleanEmail)) continue;
    if (cleanId) seenIds.add(cleanId);
    if (cleanEmail) seenEmails.add(cleanEmail);
    result.push(m);
  }
  return result;
}

function hasLocalOwnershipTransferApplied(): boolean {
  try {
    return Boolean(localStorage.getItem(OWNERSHIP_TRANSFER_LOCAL_KEY));
  } catch {
    return false;
  }
}

function markLocalOwnershipTransferApplied(): void {
  try {
    localStorage.setItem(OWNERSHIP_TRANSFER_LOCAL_KEY, new Date().toISOString());
  } catch {
    // Ignore storage quota errors
  }
}

function applyOwnershipTransferToDirectory(members: TeamMember[]): {
  members: TeamMember[];
  changed: boolean;
} {
  let changed = false;
  const next = members.map((m, idx) => {
    if (isSuperAdminEmail(m.email)) {
      if (
        m.role !== 'Admin' ||
        !m.isSuperAdmin ||
        m.approvalStatus !== 'approved' ||
        !m.active ||
        m.employeeId !== SUPER_ADMIN_EMPLOYEE_ID
      ) {
        changed = true;
      }
      return enforceMemberInvariants(
        {
          ...m,
          employeeId: SUPER_ADMIN_EMPLOYEE_ID,
          role: 'Admin',
          approvalStatus: 'approved',
          isSuperAdmin: true,
          active: true,
          title: 'Primary Super Administrator',
          signOffTitle:
            m.signOffTitle && m.signOffTitle !== 'Workspace Viewer'
              ? m.signOffTitle
              : 'Primary Super Administrator',
        },
        idx,
      );
    }
    if (isLegacyDowngradedViewerEmail(m.email) || normalizeRole(m.role) === 'Admin') {
      if (m.role !== 'Viewer' || m.isSuperAdmin) {
        changed = true;
      }
      return enforceMemberInvariants(
        {
          ...m,
          role: 'Viewer',
          isSuperAdmin: false,
          title: 'Workspace Viewer',
          signOffTitle: 'Workspace Viewer',
        },
        idx,
      );
    }
    if (m.isSuperAdmin) {
      changed = true;
    }
    return enforceMemberInvariants(m, idx);
  });
  return { members: next, changed };
}

function getActiveSessionEmailSync(): string | null {
  try {
    const persistentRaw = localStorage.getItem(AUTH_SESSION_KEY);
    const tabRaw = sessionStorage.getItem(AUTH_SESSION_KEY);
    const raw = persistentRaw || tabRaw;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession> | null;
    if (!parsed || !parsed.isAuthenticated) return null;
    return sanitizePostgrestEmailFilter(parsed.userEmail);
  } catch {
    return null;
  }
}

function getUserMailStateKey(email: string): string {
  return `nexops_user_mails:${email}`;
}

function getUserChatStateKey(email: string): string {
  return `nexops_user_chats:${email}`;
}

const CHANNEL_CHAT_STATE_KEY = 'nexops_channel_chats';

function resolveActorRoleForScope(
  members: TeamMember[],
  safeEmail: string | null,
  fallbackRole: Role = 'Viewer',
): Role {
  if (!safeEmail) return 'Viewer';
  if (isSuperAdminEmail(safeEmail)) return 'Admin';
  const matched = members.find(
    (m) => m.email && m.email.trim().toLowerCase() === safeEmail,
  );
  if (!matched) {
    const normFallback = normalizeRole(fallbackRole);
    return normFallback === 'Editor' ? 'Editor' : 'Viewer';
  }
  const norm = normalizeRole(matched.role);
  return norm === 'Editor' ? 'Editor' : 'Viewer';
}

function filterScopedNotifications(
  notifications: AppNotification[],
  safeEmail: string | null,
  role: Role,
): AppNotification[] {
  if (!safeEmail) return [];
  return notifications.filter((n) => {
    if (n.recipientEmail) {
      return n.recipientEmail.trim().toLowerCase() === safeEmail;
    }
    if (n.recipientRole && n.recipientRole !== 'all') {
      return role === 'Admin' || n.recipientRole === role;
    }
    return true;
  });
}

function filterScopedVaultDocuments(
  docs: DocumentVaultItem[],
  safeEmail: string | null,
  role: Role,
): DocumentVaultItem[] {
  if (!safeEmail) return [];
  if (isSuperAdminEmail(safeEmail)) return docs;
  return docs.filter((doc) => {
    if (doc.accessTag === 'Admin Restricted') return false;
    if (doc.accessTag === 'Editors & Admins') return role === 'Editor';
    return true;
  });
}

function readWorkspaceState(activeEmailOverride?: string | null): NexOpsState {
  try {
    const safeEmail =
      sanitizePostgrestEmailFilter(activeEmailOverride) ?? getActiveSessionEmailSync();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      writeWorkspaceState(seed, safeEmail);
      return seed;
    }
    const parsed = JSON.parse(raw) as NexOpsState;
    if (!parsed || !Array.isArray(parsed.requests) || !Array.isArray(parsed.teamMembers)) {
      const seed = createSeedState();
      writeWorkspaceState(seed, safeEmail);
      return seed;
    }
    const baseMembers = dedupeTeamMembers(
      parsed.teamMembers
        .filter((m) => !isLegacyDemoMember(m))
        .map((m, idx) => enforceMemberInvariants(m, idx)),
    );

    const transferNeededLocally = !hasLocalOwnershipTransferApplied();
    const { members: normalizedMembers, changed: membersChanged } = transferNeededLocally
      ? applyOwnershipTransferToDirectory(baseMembers)
      : { members: baseMembers, changed: false };

    const normalizedProjects: CompanyProject[] = Array.isArray(parsed.projects)
      ? parsed.projects.map((p) => ({
          ...p,
          currency: p.currency ?? 'USD',
          estimatedBudget: typeof p.estimatedBudget === 'number' ? p.estimatedBudget : 0,
          actualSpend: typeof p.actualSpend === 'number' ? p.actualSpend : 0,
        }))
      : [];
    const normalizedAssets: CompanyAsset[] = Array.isArray(parsed.assets) ? parsed.assets : [];
    const normalizedSops: SopDocument[] = Array.isArray(parsed.sops)
      ? parsed.sops.map((s) => ({
          ...s,
          acknowledgments: Array.isArray(s.acknowledgments)
            ? s.acknowledgments.map((ack) => ({ ...ack, role: normalizeRole(ack.role) }))
            : [],
        }))
      : [];
    const normalizedLeaves: LeaveRequest[] = Array.isArray(parsed.leaves) ? parsed.leaves : [];
    const normalizedAttendance: AttendanceLog[] = Array.isArray(parsed.attendanceLogs)
      ? parsed.attendanceLogs
      : [];
    const normalizedAnnouncements: CompanyAnnouncement[] = Array.isArray(parsed.announcements)
      ? parsed.announcements.map((a) => ({
          ...a,
          priorityTag:
            a.priorityTag ??
            (a.severity === 'urgent' ? 'Urgent' : a.severity === 'warning' ? 'HR' : 'General'),
          pinned: Boolean(a.pinned),
          publishedByRole: normalizeRole(a.publishedByRole),
        }))
      : [];
    const normalizedMeetings: MeetingMinute[] = Array.isArray(parsed.meetings)
      ? parsed.meetings
      : [];

    const scopedWorkspaceEmails =
      safeEmail && Array.isArray(parsed.workspaceEmails)
        ? parsed.workspaceEmails.filter((e) => isStrictWorkspaceEmailParticipant(e, safeEmail))
        : [];
    const scopedCorporateMails =
      safeEmail && Array.isArray(parsed.corporateMails)
        ? parsed.corporateMails.filter((m) => isStrictMailParticipant(m, safeEmail))
        : [];
    const scopedChatMessages =
      safeEmail && Array.isArray(parsed.chatMessages)
        ? parsed.chatMessages
            .map(normalizePrivateChatMessage)
            .filter((m) => isStrictChatParticipant(m, safeEmail))
        : [];

    const scopedRole = resolveActorRoleForScope(normalizedMembers, safeEmail, parsed.activeRole);
    const resultState: NexOpsState = {
      ...parsed,
      activeRole: transferNeededLocally ? 'Viewer' : scopedRole,
      requests: parsed.requests.map((r) => ({
        ...r,
        auditTrail: Array.isArray(r.auditTrail)
          ? r.auditTrail.map((a) => ({ ...a, actorRole: normalizeRole(a.actorRole) }))
          : [],
      })),
      projects: normalizedProjects,
      assets: normalizedAssets,
      sops: normalizedSops,
      leaves: normalizedLeaves,
      attendanceLogs: normalizedAttendance,
      announcements: normalizedAnnouncements,
      teamPolls: normalizeTeamPolls(parsed.teamPolls),
      tripRequests: normalizeTripRequests(parsed.tripRequests),
      meetings: normalizedMeetings,
      workspaceEmails: scopedWorkspaceEmails,
      workspaceLinks: Array.isArray(parsed.workspaceLinks) ? parsed.workspaceLinks : [],
      teamMembers: normalizedMembers,
      globalAuditLogs: Array.isArray(parsed.globalAuditLogs)
        ? parsed.globalAuditLogs
            .filter((a) => !isPrivateCommsAuditEvent(a))
            .map((a) => ({ ...a, actorRole: normalizeRole(a.actorRole) }))
        : [],
      notifications: filterScopedNotifications(
        Array.isArray(parsed.notifications) ? parsed.notifications : [],
        safeEmail,
        scopedRole,
      ),
      subtasks: Array.isArray(parsed.subtasks) ? parsed.subtasks : [],
      taskComments: Array.isArray(parsed.taskComments) ? parsed.taskComments : [],
      vaultDocuments: filterScopedVaultDocuments(
        Array.isArray(parsed.vaultDocuments) ? parsed.vaultDocuments : [],
        safeEmail,
        scopedRole,
      ),
      pendingEditorChanges: Array.isArray(parsed.pendingEditorChanges)
        ? parsed.pendingEditorChanges
        : [],
      corporateMails: scopedCorporateMails,
      chatMessages: scopedChatMessages,
      calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
      recycleBin: pruneExpiredRecycleBin(
        Array.isArray(parsed.recycleBin) ? parsed.recycleBin : [],
      ),
      permissionMatrix: normalizePermissionMatrix(parsed.permissionMatrix),
    };

    if (transferNeededLocally) {
      if (membersChanged) {
        writeWorkspaceState(resultState);
      }
      markLocalOwnershipTransferApplied();
    }

    return resultState;
  } catch {
    return createSeedState();
  }
}

type RequestProjectLink = {
  projectId: string;
  projectCode: string;
  projectName: string;
};

type RequestAssetLink = {
  assetId: string;
  assetTag: string;
  assetName: string;
};

function readRequestProjectsMap(): Record<string, RequestProjectLink> {
  try {
    const raw = localStorage.getItem(REQUEST_PROJECTS_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, RequestProjectLink>) : {};
  } catch {
    return {};
  }
}

function saveRequestProjectLink(requestId: string, link?: RequestProjectLink): void {
  if (!link) return;
  try {
    const map = readRequestProjectsMap();
    map[requestId] = link;
    localStorage.setItem(REQUEST_PROJECTS_MAP_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function readRequestAssetsMap(): Record<string, RequestAssetLink> {
  try {
    const raw = localStorage.getItem(REQUEST_ASSETS_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, RequestAssetLink>) : {};
  } catch {
    return {};
  }
}

function saveRequestAssetLink(requestId: string, link?: RequestAssetLink): void {
  if (!link) return;
  try {
    const map = readRequestAssetsMap();
    map[requestId] = link;
    localStorage.setItem(REQUEST_ASSETS_MAP_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export type RequestExtendedMeta = {
  dueDate?: string;
  deliverableUrl?: string;
  checklist?: ChecklistItem[];
  updatedAt?: string;
  currency?: CurrencyCode;
  estimatedCost?: number;
  actualSpend?: number;
  momCode?: string;
  assignedReviewer?: string;
  delegatedFromReviewer?: string;
  stage1Approval?: ApprovalStageSignOff | null;
  stage2Approval?: ApprovalStageSignOff | null;
  revisionReason?: string | null;
  rejectionReason?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
};

function readRequestMetaMap(): Record<string, RequestExtendedMeta> {
  try {
    const raw = localStorage.getItem(REQUEST_META_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, RequestExtendedMeta>) : {};
  } catch {
    return {};
  }
}

function saveRequestMeta(requestId: string, meta: RequestExtendedMeta): void {
  try {
    const map = readRequestMetaMap();
    map[requestId] = {
      ...(map[requestId] ?? {}),
      ...meta,
    };
    localStorage.setItem(REQUEST_META_MAP_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function writeWorkspaceState(state: NexOpsState, activeEmailOverride?: string | null): void {
  const safeEmail =
    sanitizePostgrestEmailFilter(activeEmailOverride) ?? getActiveSessionEmailSync();
  const scopedRole = resolveActorRoleForScope(
    Array.isArray(state.teamMembers) ? state.teamMembers : [],
    safeEmail,
    state.activeRole,
  );
  const sanitizedState: NexOpsState = {
    ...state,
    globalAuditLogs: Array.isArray(state.globalAuditLogs)
      ? state.globalAuditLogs.filter((a) => !isPrivateCommsAuditEvent(a))
      : [],
    notifications: filterScopedNotifications(
      Array.isArray(state.notifications) ? state.notifications : [],
      safeEmail,
      scopedRole,
    ),
    vaultDocuments: filterScopedVaultDocuments(
      Array.isArray(state.vaultDocuments) ? state.vaultDocuments : [],
      safeEmail,
      scopedRole,
    ),
    workspaceEmails:
      safeEmail && Array.isArray(state.workspaceEmails)
        ? state.workspaceEmails.filter((e) => isStrictWorkspaceEmailParticipant(e, safeEmail))
        : [],
    corporateMails:
      safeEmail && Array.isArray(state.corporateMails)
        ? state.corporateMails.filter((m) => isStrictMailParticipant(m, safeEmail))
        : [],
    chatMessages:
      safeEmail && Array.isArray(state.chatMessages)
        ? state.chatMessages
            .map(normalizePrivateChatMessage)
            .filter((m) => isStrictChatParticipant(m, safeEmail))
        : [],
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizedState));
  } catch {
    try {
      const compactState: NexOpsState = {
        ...sanitizedState,
        vaultDocuments: sanitizedState.vaultDocuments.map((doc) => ({
          ...doc,
          fileDataUrl:
            doc.fileDataUrl && doc.fileDataUrl.length <= 131072 ? doc.fileDataUrl : undefined,
        })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compactState));
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
  }
}

function normalizeStringList(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const cleaned = Array.from(
    new Set(
      raw
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter((item) => item.length > 0),
    ),
  );
  return cleaned.length > 0 ? cleaned : [...fallback];
}

function normalizeSlaPolicy(
  raw: unknown,
  fallback: SlaPolicyConfig = DEFAULT_SLA_POLICY,
): SlaPolicyConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const parsed = raw as Partial<SlaPolicyConfig>;
  const clampHours = (val: unknown, def: number): number => {
    const num = Number(val);
    return Number.isFinite(num) && num >= 1 && num <= 720 ? Math.round(num) : def;
  };
  return {
    urgentHours: clampHours(parsed.urgentHours, fallback.urgentHours),
    highHours: clampHours(parsed.highHours, fallback.highHours),
    mediumHours: clampHours(parsed.mediumHours, fallback.mediumHours),
    lowHours: clampHours(parsed.lowHours, fallback.lowHours),
  };
}

function readBrandingConfig(): CompanyBrandingConfig {
  try {
    const raw = localStorage.getItem(BRANDING_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_COMPANY_BRANDING,
        slaPolicy: { ...DEFAULT_SLA_POLICY },
        shiftRosters: normalizeShiftRosters(undefined, DEFAULT_DEPARTMENTS),
        teamChatEnabled: true,
        maintenanceMode: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<CompanyBrandingConfig>;
    const departments = normalizeStringList(parsed.departments, DEFAULT_DEPARTMENTS);
    return {
      companyName:
        typeof parsed.companyName === 'string' && parsed.companyName.trim()
          ? parsed.companyName.trim()
          : DEFAULT_COMPANY_BRANDING.companyName,
      tagline:
        typeof parsed.tagline === 'string' && parsed.tagline.trim()
          ? parsed.tagline.trim()
          : DEFAULT_COMPANY_BRANDING.tagline,
      departments,
      categories: normalizeStringList(parsed.categories, DEFAULT_CATEGORIES),
      approvalBudgetThresholdUsd:
        typeof parsed.approvalBudgetThresholdUsd === 'number' &&
        Number.isFinite(parsed.approvalBudgetThresholdUsd) &&
        parsed.approvalBudgetThresholdUsd >= 0
          ? parsed.approvalBudgetThresholdUsd
          : DEFAULT_COMPANY_BRANDING.approvalBudgetThresholdUsd,
      slaPolicy: normalizeSlaPolicy(parsed.slaPolicy, DEFAULT_SLA_POLICY),
      shiftRosters: normalizeShiftRosters(parsed.shiftRosters, departments),
      teamChatEnabled:
        typeof parsed.teamChatEnabled === 'boolean' ? parsed.teamChatEnabled : true,
      maintenanceMode:
        typeof parsed.maintenanceMode === 'boolean' ? parsed.maintenanceMode : false,
    };
  } catch {
    return {
      ...DEFAULT_COMPANY_BRANDING,
      slaPolicy: { ...DEFAULT_SLA_POLICY },
      shiftRosters: normalizeShiftRosters(undefined, DEFAULT_DEPARTMENTS),
      teamChatEnabled: true,
      maintenanceMode: false,
    };
  }
}

function writeBrandingConfig(config: CompanyBrandingConfig): CompanyBrandingConfig {
  const departments = normalizeStringList(config.departments, DEFAULT_DEPARTMENTS);
  const normalized: CompanyBrandingConfig = {
    companyName: config.companyName.trim() || DEFAULT_COMPANY_BRANDING.companyName,
    tagline: config.tagline.trim() || DEFAULT_COMPANY_BRANDING.tagline,
    departments,
    categories: normalizeStringList(config.categories, DEFAULT_CATEGORIES),
    approvalBudgetThresholdUsd:
      typeof config.approvalBudgetThresholdUsd === 'number' &&
      Number.isFinite(config.approvalBudgetThresholdUsd) &&
      config.approvalBudgetThresholdUsd >= 0
        ? config.approvalBudgetThresholdUsd
        : DEFAULT_COMPANY_BRANDING.approvalBudgetThresholdUsd,
    slaPolicy: normalizeSlaPolicy(config.slaPolicy, DEFAULT_SLA_POLICY),
    shiftRosters: normalizeShiftRosters(config.shiftRosters, departments),
    teamChatEnabled:
      typeof config.teamChatEnabled === 'boolean' ? config.teamChatEnabled : true,
    maintenanceMode:
      typeof config.maintenanceMode === 'boolean' ? config.maintenanceMode : false,
  };
  try {
    localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
  return normalized;
}

function defaultTitleForRole(role: Role): string {
  switch (role) {
    case 'Admin':
      return 'Operations Administrator';
    case 'Editor':
      return 'Operations Editor';
    default:
      return 'Workspace Viewer';
  }
}

function resolveRole(raw: unknown): Role {
  return normalizeRole(raw);
}

function deriveEmployeeCode(seedStr: string): string {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 9000;
  }
  return `NX-EMP-${1000 + Math.abs(hash)}`;
}

export function buildMemberFromSupabaseUser(
  user: User,
  existingMembers: TeamMember[] = [],
): TeamMember {
  const email = (user.email ?? '').trim() || `user-${user.id.slice(0, 6)}@nexops.local`;
  const isSuper = isSuperAdminEmail(email);
  const existing = existingMembers.find(
    (m) => m.id === user.id || m.email.toLowerCase() === email.toLowerCase(),
  );
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    existing?.name ||
    email
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  const resolvedExistingRole = existing?.role ? resolveRole(existing.role) : null;
  const resolvedMetaRole = meta.role ? resolveRole(meta.role) : null;
  const candidateRole = resolvedExistingRole ?? resolvedMetaRole ?? 'Viewer';
  const role: Role = isSuper
    ? 'Admin'
    : candidateRole === 'Editor'
      ? 'Editor'
      : 'Viewer';
  const approvalStatus: ApprovalStatus = isSuper
    ? 'approved'
    : existing?.approvalStatus ?? normalizeApprovalStatus(meta.approval_status, email);
  const department =
    (typeof meta.department === 'string' && meta.department.trim()) ||
    existing?.department ||
    DEFAULT_DEPARTMENTS[0];
  const title =
    (typeof meta.title === 'string' && meta.title.trim()) ||
    existing?.title ||
    (isSuper ? 'Primary Super Administrator' : defaultTitleForRole(role));
  const signOffTitle =
    (typeof meta.sign_off_title === 'string' && meta.sign_off_title.trim()) ||
    existing?.signOffTitle ||
    title;
  const rawMetaEmpId =
    (typeof meta.employee_id === 'string' && meta.employee_id.trim()) ||
    existing?.employeeId ||
    deriveEmployeeCode(user.id || email);
  const employeeId = isSuper
    ? SUPER_ADMIN_EMPLOYEE_ID
    : isSuperAdminEmployeeId(rawMetaEmpId)
      ? deriveEmployeeCode(user.id || email)
      : rawMetaEmpId;
  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
    existing?.avatarUrl ||
    undefined;

  return {
    id: user.id,
    employeeId,
    name: rawName,
    email,
    role,
    approvalStatus,
    isSuperAdmin: isSuper,
    approvedBy: existing?.approvedBy,
    approvedAt: existing?.approvedAt,
    department,
    title,
    signOffTitle,
    avatarUrl,
    active: isSuper ? true : existing?.active ?? true,
    lastActive: existing?.lastActiveAt || '',
    lastActiveAt: existing?.lastActiveAt || undefined,
    outOfOffice: existing?.outOfOffice,
    oooStartDate: existing?.oooStartDate,
    oooEndDate: existing?.oooEndDate,
    oooNote: existing?.oooNote,
    delegateApproverId: existing?.delegateApproverId,
    delegateApproverName: existing?.delegateApproverName,
    reportsToId: existing?.reportsToId,
    reportsToName: existing?.reportsToName,
  };
}

// ---------------------------------------------------------------------------
// Supabase Table Row Shapes & Mappers (All 8 Cloud Tables)
// ---------------------------------------------------------------------------

interface NexOpsRequestDbRow {
  id: string;
  title: string;
  description: string;
  category: string;
  department: Department;
  status: RequestStatus;
  priority: OperationalRequest['priority'];
  created_by: string;
  created_at: string;
}

interface NexOpsAuditDbRow {
  id: string;
  request_id: string;
  actor_name: string;
  actor_email?: string | null;
  actor_role: Role;
  action_type: AuditEvent['actionType'];
  details: string;
  created_at: string;
}

interface NexOpsProjectDbRow {
  id: string;
  code: string;
  name: string;
  type: ProjectType;
  lead_manager: string;
  department: Department;
  status: ProjectStatus;
  budget_hours: number;
  currency: CurrencyCode;
  estimated_budget: number;
  actual_spend: number;
  updated_at: string;
}

interface NexOpsAssetDbRow {
  id: string;
  tag: string;
  name: string;
  category: AssetCategory;
  assigned_to: string;
  department: Department;
  condition: AssetCondition;
  status: AssetStatus;
  serial_number?: string | null;
  location?: string | null;
  stock_quantity?: number | null;
  min_stock_threshold?: number | null;
  history: AssetHistoryEntry[] | string | null;
  updated_at: string;
}

interface NexOpsSopDbRow {
  id: string;
  code: string;
  title: string;
  category: SopCategory;
  version: string;
  department: Department;
  effective_date: string;
  mandatory_read: boolean;
  author_name: string;
  purpose: string;
  scope: string;
  procedure_steps: string[] | string | null;
  compliance_rules: string[] | string | null;
  acknowledgments: SopAcknowledgment[] | string | null;
  updated_at: string;
}

interface NexOpsLeaveDbRow {
  id: string;
  code: string;
  employee_id: string;
  employee_email?: string | null;
  employee_name: string;
  department: Department;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: LeaveStatus;
  backup_delegate_name?: string | null;
  reviewer_name?: string | null;
  reviewer_notes?: string | null;
  created_at: string;
  updated_at: string;
}

interface NexOpsMomDbRow {
  id: string;
  code: string;
  title: string;
  meeting_date: string;
  department: Department;
  facilitator: string;
  attendees: string[] | string | null;
  summary: string;
  decisions: string[] | string | null;
  action_items: MeetingActionItem[] | string | null;
  created_at: string;
  updated_at: string;
}

interface NexOpsProfileDbRow {
  id: string;
  email?: string | null;
  full_name?: string | null;
  employee_id?: string | null;
  department?: string | null;
  status?: string | null;
  role?: string | null;
  avatar_url?: string | null;
  created_at?: string | null;
  last_active_at?: string | null;
}

interface NexOpsWorkspaceEmailDbRow {
  id: string;
  sender_email: string;
  sender_name: string;
  to_recipients: string;
  cc_recipients: string;
  subject: string;
  body: string;
  delivery_method: WorkspaceEmailLog['deliveryMethod'];
  gmail_message_id?: string | null;
  status: WorkspaceEmailLog['status'];
  sent_at: string;
}

interface NexOpsWorkspaceLinkDbRow {
  id: string;
  tool_type: WorkspaceDocToolType;
  title: string;
  url: string;
  google_file_id?: string | null;
  department: Department;
  notes: string;
  added_by: string;
  created_at: string;
  updated_at: string;
}

interface NexOpsSystemStateDbRow {
  state_key: string;
  payload: unknown;
  updated_by?: string | null;
  updated_at: string;
}

interface NexOpsNotificationDbRow {
  id: string;
  title: string;
  message: string;
  category?: AppNotification['category'] | null;
  severity: AppNotification['severity'];
  request_id?: string | null;
  target_section?: NavSection | null;
  recipient_email?: string | null;
  recipient_role?: string | null;
  actor_email?: string | null;
  read: boolean;
  created_at: string;
}

interface NexOpsAttendanceDbRow {
  id: string;
  user_id: string;
  employee_id: string;
  user_name: string;
  user_email: string;
  department: Department;
  attendance_date: string;
  check_in_time: string;
  check_out_time?: string | null;
  total_hours?: number | null;
  status: AttendanceStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

interface NexOpsAnnouncementDbRow {
  id: string;
  title: string;
  message: string;
  severity: AnnouncementSeverity;
  priority_tag: AnnouncementPriorityTag;
  pinned: boolean;
  published_by: string;
  published_by_email?: string | null;
  published_by_role: Role;
  published_at: string;
  updated_at?: string | null;
  archived: boolean;
}

interface NexOpsSubtaskDbRow {
  id: string;
  request_id: string;
  title: string;
  completed: boolean;
  completed_by?: string | null;
  completed_at?: string | null;
  created_by: string;
  created_at: string;
}

interface NexOpsTaskCommentDbRow {
  id: string;
  request_id: string;
  author_id: string;
  author_name: string;
  author_email: string;
  author_role: Role;
  body: string;
  mentions: string[] | string | null;
  created_at: string;
}

interface NexOpsVaultDocumentDbRow {
  id: string;
  title: string;
  folder: DocumentVaultFolder;
  department: Department;
  description: string;
  access_tag: DocumentVaultAccessTag;
  source_type: DocumentVaultSourceType;
  url?: string | null;
  file_name?: string | null;
  file_size?: number | null;
  mime_type?: string | null;
  file_data_url?: string | null;
  uploaded_by: string;
  uploaded_by_email: string;
  created_at: string;
  updated_at: string;
}

function parseJsonArrayColumn<T>(raw: T[] | string | null | undefined): T[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseChecklistColumn(raw: ChecklistItem[] | string | null | undefined): ChecklistItem[] {
  return parseJsonArrayColumn<ChecklistItem>(raw);
}

function mapDbAudit(row: NexOpsAuditDbRow, teamMembers: TeamMember[]): AuditEvent {
  const actorMatch = teamMembers.find(
    (m) =>
      (row.actor_email && m.email.toLowerCase() === row.actor_email.toLowerCase()) ||
      m.name.toLowerCase() === row.actor_name.toLowerCase(),
  );
  return {
    id: row.id,
    requestId: row.request_id,
    timestamp: row.created_at,
    actorName: row.actor_name,
    actorEmail: row.actor_email ?? actorMatch?.email,
    actorRole: normalizeRole(row.actor_role),
    actorSignOffTitle: actorMatch?.signOffTitle,
    actionType: row.action_type,
    details: row.details,
  };
}

function mapDbProject(row: NexOpsProjectDbRow): CompanyProject {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    type: row.type,
    leadManager: row.lead_manager,
    department: row.department,
    status: row.status,
    budgetHours: Number(row.budget_hours ?? 0),
    currency: row.currency ?? 'USD',
    estimatedBudget: Number(row.estimated_budget ?? 0),
    actualSpend: Number(row.actual_spend ?? 0),
    updatedAt: row.updated_at,
  };
}

function toProjectDbRow(project: CompanyProject): NexOpsProjectDbRow {
  return {
    id: project.id,
    code: project.code,
    name: project.name,
    type: project.type,
    lead_manager: project.leadManager,
    department: project.department,
    status: project.status,
    budget_hours: project.budgetHours,
    currency: project.currency ?? 'USD',
    estimated_budget: project.estimatedBudget ?? 0,
    actual_spend: project.actualSpend ?? 0,
    updated_at: project.updatedAt,
  };
}

function mapDbAsset(row: NexOpsAssetDbRow): CompanyAsset {
  return {
    id: row.id,
    tag: row.tag,
    name: row.name,
    category: row.category,
    assignedTo: row.assigned_to,
    department: row.department,
    condition: row.condition,
    status: row.status,
    serialNumber: row.serial_number ?? undefined,
    location: row.location ?? undefined,
    stockQuantity:
      typeof row.stock_quantity === 'number' ? row.stock_quantity : undefined,
    minStockThreshold:
      typeof row.min_stock_threshold === 'number' ? row.min_stock_threshold : undefined,
    history: parseJsonArrayColumn<AssetHistoryEntry>(row.history),
    updatedAt: row.updated_at,
  };
}

function toAssetDbRow(asset: CompanyAsset): NexOpsAssetDbRow {
  return {
    id: asset.id,
    tag: asset.tag,
    name: asset.name,
    category: asset.category,
    assigned_to: asset.assignedTo,
    department: asset.department,
    condition: asset.condition,
    status: asset.status,
    serial_number: asset.serialNumber ?? null,
    location: asset.location ?? null,
    stock_quantity: typeof asset.stockQuantity === 'number' ? asset.stockQuantity : 1,
    min_stock_threshold:
      typeof asset.minStockThreshold === 'number' ? asset.minStockThreshold : 0,
    history: asset.history,
    updated_at: asset.updatedAt,
  };
}

function mapDbSop(row: NexOpsSopDbRow): SopDocument {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    category: row.category,
    version: row.version,
    department: row.department,
    effectiveDate: row.effective_date,
    mandatoryRead: Boolean(row.mandatory_read),
    authorName: row.author_name,
    purpose: row.purpose,
    scope: row.scope,
    procedureSteps: parseJsonArrayColumn<string>(row.procedure_steps),
    complianceRules: parseJsonArrayColumn<string>(row.compliance_rules),
    acknowledgments: parseJsonArrayColumn<SopAcknowledgment>(row.acknowledgments),
    updatedAt: row.updated_at,
  };
}

function toSopDbRow(sop: SopDocument): NexOpsSopDbRow {
  return {
    id: sop.id,
    code: sop.code,
    title: sop.title,
    category: sop.category,
    version: sop.version,
    department: sop.department,
    effective_date: sop.effectiveDate,
    mandatory_read: sop.mandatoryRead,
    author_name: sop.authorName,
    purpose: sop.purpose,
    scope: sop.scope,
    procedure_steps: sop.procedureSteps,
    compliance_rules: sop.complianceRules,
    acknowledgments: sop.acknowledgments,
    updated_at: sop.updatedAt,
  };
}

function mapDbLeave(row: NexOpsLeaveDbRow): LeaveRequest {
  return {
    id: row.id,
    code: row.code,
    employeeId: row.employee_id,
    employeeEmail: row.employee_email ?? undefined,
    employeeName: row.employee_name,
    department: row.department,
    leaveType: row.leave_type,
    startDate: row.start_date,
    endDate: row.end_date,
    totalDays: Number(row.total_days ?? 1),
    reason: row.reason,
    status: row.status,
    backupDelegateName: row.backup_delegate_name ?? undefined,
    reviewerName: row.reviewer_name ?? undefined,
    reviewerNotes: row.reviewer_notes ?? undefined,
    rejectionReason: row.status === 'Rejected' ? (row.reviewer_notes ?? undefined) : undefined,
    reviewedAt:
      row.status === 'Approved' || row.status === 'Rejected' || row.status === 'Under Review'
        ? row.updated_at
        : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toLeaveDbRow(leave: LeaveRequest): NexOpsLeaveDbRow {
  return {
    id: leave.id,
    code: leave.code,
    employee_id: leave.employeeId,
    employee_name: leave.employeeName,
    department: leave.department,
    leave_type: leave.leaveType,
    start_date: leave.startDate,
    end_date: leave.endDate,
    total_days: leave.totalDays,
    reason: leave.reason,
    status: leave.status,
    backup_delegate_name: leave.backupDelegateName ?? null,
    reviewer_name: leave.reviewerName ?? null,
    reviewer_notes: leave.reviewerNotes ?? null,
    created_at: leave.createdAt,
    updated_at: leave.updatedAt,
  };
}

function toLeaveRequestsDbRow(leave: LeaveRequest): NexOpsLeaveDbRow {
  return {
    ...toLeaveDbRow(leave),
    employee_email: leave.employeeEmail ?? null,
  };
}

function mapDbMom(row: NexOpsMomDbRow): MeetingMinute {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    meetingDate: row.meeting_date,
    department: row.department,
    facilitator: row.facilitator,
    attendees: parseJsonArrayColumn<string>(row.attendees),
    summary: row.summary,
    decisions: parseJsonArrayColumn<string>(row.decisions),
    actionItems: parseJsonArrayColumn<MeetingActionItem>(row.action_items),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toMomDbRow(meeting: MeetingMinute): NexOpsMomDbRow {
  return {
    id: meeting.id,
    code: meeting.code,
    title: meeting.title,
    meeting_date: meeting.meetingDate,
    department: meeting.department,
    facilitator: meeting.facilitator,
    attendees: meeting.attendees,
    summary: meeting.summary,
    decisions: meeting.decisions,
    action_items: meeting.actionItems,
    created_at: meeting.createdAt,
    updated_at: meeting.updatedAt,
  };
}

function mapDbWorkspaceEmail(row: NexOpsWorkspaceEmailDbRow): WorkspaceEmailLog {
  return {
    id: row.id,
    senderEmail: row.sender_email,
    senderName: row.sender_name,
    toRecipients: row.to_recipients,
    ccRecipients: row.cc_recipients ?? '',
    subject: row.subject,
    body: row.body,
    deliveryMethod: row.delivery_method,
    gmailMessageId: row.gmail_message_id ?? undefined,
    status: row.status,
    sentAt: row.sent_at,
  };
}

function toWorkspaceEmailDbRow(email: WorkspaceEmailLog): NexOpsWorkspaceEmailDbRow {
  return {
    id: email.id,
    sender_email: email.senderEmail,
    sender_name: email.senderName,
    to_recipients: email.toRecipients,
    cc_recipients: email.ccRecipients ?? '',
    subject: email.subject,
    body: email.body,
    delivery_method: email.deliveryMethod,
    gmail_message_id: email.gmailMessageId ?? null,
    status: email.status,
    sent_at: email.sentAt,
  };
}

function mapDbWorkspaceLink(row: NexOpsWorkspaceLinkDbRow): WorkspaceSavedLink {
  return {
    id: row.id,
    toolType: row.tool_type,
    title: row.title,
    url: row.url,
    googleFileId: row.google_file_id ?? undefined,
    department: row.department,
    notes: row.notes ?? '',
    addedBy: row.added_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toWorkspaceLinkDbRow(link: WorkspaceSavedLink): NexOpsWorkspaceLinkDbRow {
  return {
    id: link.id,
    tool_type: link.toolType,
    title: link.title,
    url: link.url,
    google_file_id: link.googleFileId ?? null,
    department: link.department,
    notes: link.notes ?? '',
    added_by: link.addedBy,
    created_at: link.createdAt,
    updated_at: link.updatedAt,
  };
}

function mapDbNotification(row: NexOpsNotificationDbRow): AppNotification {
  const rawRole = row.recipient_role;
  const recipientRole: AppNotification['recipientRole'] =
    rawRole === 'all' ? 'all' : rawRole ? normalizeRole(rawRole) : undefined;
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    timestamp: row.created_at,
    read: Boolean(row.read),
    requestId: row.request_id ?? undefined,
    targetSection: row.target_section ?? undefined,
    recipientEmail: row.recipient_email ?? undefined,
    recipientRole,
    actorEmail: row.actor_email ?? undefined,
    category: row.category ?? 'system',
    severity: row.severity ?? 'info',
  };
}

function toNotificationDbRow(notif: AppNotification): NexOpsNotificationDbRow {
  return {
    id: notif.id,
    title: notif.title,
    message: notif.message,
    category: notif.category ?? 'system',
    severity: notif.severity,
    request_id: notif.requestId ?? null,
    target_section: notif.targetSection ?? null,
    recipient_email: notif.recipientEmail ?? null,
    recipient_role: notif.recipientRole ?? null,
    actor_email: notif.actorEmail ?? null,
    read: notif.read,
    created_at: notif.timestamp,
  };
}

function mapDbAttendance(row: NexOpsAttendanceDbRow): AttendanceLog {
  return {
    id: row.id,
    userId: row.user_id,
    employeeId: row.employee_id,
    userName: row.user_name,
    userEmail: row.user_email,
    department: row.department,
    attendanceDate: row.attendance_date,
    checkInTime: row.check_in_time,
    checkOutTime: row.check_out_time ?? undefined,
    totalHours: typeof row.total_hours === 'number' ? Number(row.total_hours) : undefined,
    status: row.status,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toAttendanceDbRow(log: AttendanceLog): NexOpsAttendanceDbRow {
  return {
    id: log.id,
    user_id: log.userId,
    employee_id: log.employeeId,
    user_name: log.userName,
    user_email: log.userEmail,
    department: log.department,
    attendance_date: log.attendanceDate,
    check_in_time: log.checkInTime,
    check_out_time: log.checkOutTime ?? null,
    total_hours: typeof log.totalHours === 'number' ? log.totalHours : null,
    status: log.status,
    notes: log.notes ?? null,
    created_at: log.createdAt,
    updated_at: log.updatedAt,
  };
}

function mapDbAnnouncement(row: NexOpsAnnouncementDbRow): CompanyAnnouncement {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    severity: row.severity ?? 'info',
    priorityTag:
      row.priority_tag ??
      (row.severity === 'urgent' ? 'Urgent' : row.severity === 'warning' ? 'HR' : 'General'),
    pinned: Boolean(row.pinned),
    publishedBy: row.published_by,
    publishedByEmail: row.published_by_email ?? undefined,
    publishedByRole: normalizeRole(row.published_by_role),
    publishedAt: row.published_at,
    updatedAt: row.updated_at ?? undefined,
    archived: Boolean(row.archived),
  };
}

function toAnnouncementDbRow(ann: CompanyAnnouncement): NexOpsAnnouncementDbRow {
  return {
    id: ann.id,
    title: ann.title,
    message: ann.message,
    severity: ann.severity,
    priority_tag: ann.priorityTag,
    pinned: Boolean(ann.pinned),
    published_by: ann.publishedBy,
    published_by_email: ann.publishedByEmail ?? null,
    published_by_role: ann.publishedByRole,
    published_at: ann.publishedAt,
    updated_at: ann.updatedAt ?? ann.publishedAt,
    archived: Boolean(ann.archived),
  };
}

function mapDbSubtask(row: NexOpsSubtaskDbRow): TaskSubtask {
  return {
    id: row.id,
    requestId: row.request_id,
    title: row.title,
    completed: Boolean(row.completed),
    completedBy: row.completed_by ?? undefined,
    completedAt: row.completed_at ?? undefined,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

function toSubtaskDbRow(subtask: TaskSubtask): NexOpsSubtaskDbRow {
  return {
    id: subtask.id,
    request_id: subtask.requestId,
    title: subtask.title,
    completed: subtask.completed,
    completed_by: subtask.completedBy ?? null,
    completed_at: subtask.completedAt ?? null,
    created_by: subtask.createdBy,
    created_at: subtask.createdAt,
  };
}

function mapDbTaskComment(row: NexOpsTaskCommentDbRow): TaskComment {
  return {
    id: row.id,
    requestId: row.request_id,
    authorId: row.author_id,
    authorName: row.author_name,
    authorEmail: row.author_email,
    authorRole: normalizeRole(row.author_role),
    body: row.body,
    mentions: parseJsonArrayColumn<string>(row.mentions),
    createdAt: row.created_at,
  };
}

function toTaskCommentDbRow(comment: TaskComment): NexOpsTaskCommentDbRow {
  return {
    id: comment.id,
    request_id: comment.requestId,
    author_id: comment.authorId,
    author_name: comment.authorName,
    author_email: comment.authorEmail,
    author_role: comment.authorRole,
    body: comment.body,
    mentions: comment.mentions,
    created_at: comment.createdAt,
  };
}

function mapDbVaultDocument(row: NexOpsVaultDocumentDbRow): DocumentVaultItem {
  return {
    id: row.id,
    title: row.title,
    folder: row.folder,
    department: row.department,
    description: row.description ?? '',
    accessTag: row.access_tag,
    sourceType: row.source_type,
    url: row.url ?? undefined,
    fileName: row.file_name ?? undefined,
    fileSize: typeof row.file_size === 'number' ? Number(row.file_size) : undefined,
    mimeType: row.mime_type ?? undefined,
    fileDataUrl: row.file_data_url ?? undefined,
    uploadedBy: row.uploaded_by,
    uploadedByEmail: row.uploaded_by_email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toVaultDocumentDbRow(item: DocumentVaultItem): NexOpsVaultDocumentDbRow {
  return {
    id: item.id,
    title: item.title,
    folder: item.folder,
    department: item.department,
    description: item.description ?? '',
    access_tag: item.accessTag,
    source_type: item.sourceType,
    url: item.url ?? null,
    file_name: item.fileName ?? null,
    file_size: typeof item.fileSize === 'number' ? item.fileSize : null,
    mime_type: item.mimeType ?? null,
    file_data_url: item.fileDataUrl ?? null,
    uploaded_by: item.uploadedBy,
    uploaded_by_email: item.uploadedByEmail,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

function mapDbRequest(
  row: NexOpsRequestDbRow,
  audits: AuditEvent[],
  teamMembers: TeamMember[],
  projects: CompanyProject[],
  projectLinksMap: Record<string, RequestProjectLink>,
  assets: CompanyAsset[],
  assetLinksMap: Record<string, RequestAssetLink>,
  metaMap: Record<string, RequestExtendedMeta>,
): OperationalRequest {
  const requestAudits = audits
    .filter((a) => a.requestId === row.id)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  let revisionReason: string | undefined;
  if (row.status === 'Revision Required') {
    const latestRevisionEvent = [...requestAudits]
      .reverse()
      .find(
        (a) =>
          a.actionType === 'Status Changed' &&
          a.details.includes('Revision Required') &&
          a.details.includes('Remarks:'),
      );
    if (latestRevisionEvent) {
      const idx = latestRevisionEvent.details.indexOf('Remarks:');
      if (idx !== -1) {
        revisionReason = latestRevisionEvent.details.slice(idx + 'Remarks:'.length).trim();
      }
    }
  }

  let rejectionReasonFromAudit: string | undefined;
  let reviewedByFromAudit: string | undefined;
  let reviewedAtFromAudit: string | undefined;
  if (row.status === 'Rejected') {
    const latestRejectEvent = [...requestAudits]
      .reverse()
      .find((a) => a.actionType === 'Status Changed' && a.details.includes('Rejected'));
    if (latestRejectEvent) {
      reviewedByFromAudit = latestRejectEvent.actorName;
      reviewedAtFromAudit = latestRejectEvent.timestamp;
      const idx = latestRejectEvent.details.indexOf('Remarks:');
      if (idx !== -1) {
        rejectionReasonFromAudit = latestRejectEvent.details.slice(idx + 'Remarks:'.length).trim();
      }
    }
  }

  const submitterMatch = teamMembers.find(
    (m) => m.name.toLowerCase() === (row.created_by ?? '').toLowerCase(),
  );

  let projectLink: RequestProjectLink | undefined = projectLinksMap[row.id];
  if (!projectLink) {
    for (const ev of requestAudits) {
      const match = ev.details.match(/\[Project:\s*([A-Z0-9-]+)\]/i);
      if (match) {
        const foundProj = projects.find(
          (p) => p.code.toLowerCase() === match[1].toLowerCase(),
        );
        if (foundProj) {
          projectLink = {
            projectId: foundProj.id,
            projectCode: foundProj.code,
            projectName: foundProj.name,
          };
          break;
        }
      }
    }
  }

  let assetLink: RequestAssetLink | undefined = assetLinksMap[row.id];
  if (!assetLink) {
    for (const ev of requestAudits) {
      const match = ev.details.match(/\[Asset:\s*([A-Z0-9-]+)\]/i);
      if (match) {
        const foundAsset = assets.find(
          (a) => a.tag.toLowerCase() === match[1].toLowerCase(),
        );
        if (foundAsset) {
          assetLink = {
            assetId: foundAsset.id,
            assetTag: foundAsset.tag,
            assetName: foundAsset.name,
          };
          break;
        }
      }
    }
  }

  const storedMeta = metaMap[row.id];

  // Hydrate Stage 1 / Stage 2 approval metadata from synced map or audit trail tags
  let stage1Approval: ApprovalStageSignOff | undefined =
    storedMeta?.stage1Approval === null ? undefined : storedMeta?.stage1Approval;
  let stage2Approval: ApprovalStageSignOff | undefined =
    storedMeta?.stage2Approval === null ? undefined : storedMeta?.stage2Approval;

  if (!stage1Approval && row.status !== 'Draft' && row.status !== 'Revision Required') {
    const s1Ev = [...requestAudits]
      .reverse()
      .find((a) => a.details.includes('Stage 1 Approved'));
    if (s1Ev) {
      stage1Approval = {
        actorName: s1Ev.actorName,
        actorRole: s1Ev.actorRole,
        signOffTitle: s1Ev.actorSignOffTitle,
        timestamp: s1Ev.timestamp,
      };
    }
  }
  if (!stage2Approval && row.status === 'Approved') {
    const s2Ev = [...requestAudits]
      .reverse()
      .find((a) => a.details.includes('Stage 2 Executive Final Sign-Off'));
    if (s2Ev) {
      stage2Approval = {
        actorName: s2Ev.actorName,
        actorRole: s2Ev.actorRole,
        signOffTitle: s2Ev.actorSignOffTitle,
        timestamp: s2Ev.timestamp,
      };
    }
  }

  let currency: CurrencyCode | undefined = storedMeta?.currency;
  let estimatedCost: number | undefined =
    typeof storedMeta?.estimatedCost === 'number' ? storedMeta.estimatedCost : undefined;
  let actualSpend: number | undefined =
    typeof storedMeta?.actualSpend === 'number' ? storedMeta.actualSpend : undefined;
  let momCode: string | undefined = storedMeta?.momCode;

  for (const ev of requestAudits) {
    if (!currency || typeof estimatedCost !== 'number') {
      const budgetMatch = ev.details.match(/\[Budget:\s*(PKR|USD|AED)\s*([\d,]+)\]/i);
      if (budgetMatch) {
        currency = budgetMatch[1].toUpperCase() as CurrencyCode;
        estimatedCost = Number(budgetMatch[2].replace(/,/g, ''));
      }
    }
    if (!momCode) {
      const momMatch = ev.details.match(/\[MoM:\s*([A-Z0-9-]+)\]/i);
      if (momMatch) {
        momCode = momMatch[1];
      }
    }
  }

  return {
    id: row.id,
    title: row.title,
    category: row.category,
    department: row.department,
    submittedBy: row.created_by ?? '',
    submitterId: submitterMatch?.id ?? '',
    assignedReviewer: storedMeta?.assignedReviewer ?? '',
    delegatedFromReviewer: storedMeta?.delegatedFromReviewer,
    priority: row.priority,
    status: row.status,
    dueDate: storedMeta?.dueDate ?? (row.created_at ? row.created_at.slice(0, 10) : ''),
    createdAt: row.created_at,
    updatedAt: storedMeta?.updatedAt ?? row.created_at,
    description: row.description,
    deliverableUrl: storedMeta?.deliverableUrl ?? '',
    projectId: projectLink?.projectId,
    projectCode: projectLink?.projectCode,
    projectName: projectLink?.projectName,
    assetId: assetLink?.assetId,
    assetTag: assetLink?.assetTag,
    assetName: assetLink?.assetName,
    currency,
    estimatedCost,
    actualSpend,
    momCode,
    stage1Approval,
    stage2Approval,
    checklist: Array.isArray(storedMeta?.checklist) ? storedMeta.checklist : [],
    revisionReason:
      storedMeta?.revisionReason === null
        ? undefined
        : storedMeta?.revisionReason ?? revisionReason,
    rejectionReason:
      storedMeta?.rejectionReason === null
        ? undefined
        : storedMeta?.rejectionReason ?? rejectionReasonFromAudit,
    reviewedBy:
      storedMeta?.reviewedBy === null
        ? undefined
        : storedMeta?.reviewedBy ?? reviewedByFromAudit,
    reviewedAt:
      storedMeta?.reviewedAt === null
        ? undefined
        : storedMeta?.reviewedAt ?? reviewedAtFromAudit,
    auditTrail: requestAudits,
  };
}

function toRequestDbRow(req: OperationalRequest): NexOpsRequestDbRow {
  return {
    id: req.id,
    title: req.title,
    description: req.description,
    category: req.category,
    department: req.department,
    status: req.status,
    priority: req.priority,
    created_by: req.submittedBy,
    created_at: req.createdAt,
  };
}

function toAuditDbRow(event: AuditEvent): NexOpsAuditDbRow {
  return {
    id: event.id,
    request_id: event.requestId,
    actor_name: event.actorName,
    actor_role: event.actorRole,
    action_type: event.actionType,
    details: event.details,
    created_at: event.timestamp,
  };
}

function toAuditLogsNewDbRow(event: AuditEvent): NexOpsAuditDbRow {
  return {
    ...toAuditDbRow(event),
    actor_email: event.actorEmail ?? null,
  };
}

// ---------------------------------------------------------------------------
// Table Metadata, Diagnostics & System-State Key Helpers
// ---------------------------------------------------------------------------

export const SUPABASE_TABLE_REGISTRY: {
  tableKey: SupabaseTableKey;
  tableName: string;
  moduleName: string;
}[] = [
  { tableKey: 'requests', tableName: 'operations_data', moduleName: 'Operations Data & Workflow Queue' },
  { tableKey: 'audit_logs', tableName: 'audit_logs', moduleName: 'Activity Audit Trail' },
  { tableKey: 'projects', tableName: 'nexops_projects', moduleName: 'Projects & Clients' },
  { tableKey: 'assets', tableName: 'nexops_assets', moduleName: 'Assets & Inventory' },
  { tableKey: 'sops', tableName: 'nexops_sops', moduleName: 'SOP & Policy Vault' },
  { tableKey: 'leaves', tableName: 'nexops_leaves', moduleName: 'Legacy Leaves Backup' },
  { tableKey: 'moms', tableName: 'nexops_moms', moduleName: 'Meetings & MoM Tracker' },
  { tableKey: 'profiles', tableName: 'user_access', moduleName: 'User Access & Approvals' },
  {
    tableKey: 'workspace_emails',
    tableName: 'nexops_workspace_emails',
    moduleName: 'Workspace Gmail Sent Log',
  },
  {
    tableKey: 'workspace_links',
    tableName: 'nexops_workspace_links',
    moduleName: 'Workspace Docs, Sheets & Forms',
  },
  {
    tableKey: 'system_state',
    tableName: 'nexops_system_state',
    moduleName: 'Branding, Permissions & Circulars',
  },
  {
    tableKey: 'notifications',
    tableName: 'notifications',
    moduleName: 'Real-Time Notification Center',
  },
  {
    tableKey: 'attendance_logs',
    tableName: 'attendance_logs',
    moduleName: 'Staff Attendance (Clock-In / Out)',
  },
  {
    tableKey: 'leave_requests',
    tableName: 'leave_requests',
    moduleName: 'Leave Management Requests',
  },
  {
    tableKey: 'announcements',
    tableName: 'announcements',
    moduleName: 'Company Notice Board',
  },
  {
    tableKey: 'task_comments',
    tableName: 'task_comments',
    moduleName: 'Task Threaded Comments',
  },
  {
    tableKey: 'subtasks',
    tableName: 'subtasks',
    moduleName: 'Task Sub-Tasks Checklists',
  },
  {
    tableKey: 'document_vault',
    tableName: 'document_vault',
    moduleName: 'Department Document Vault',
  },
];

export const SYSTEM_STATE_KEYS = {
  BRANDING: 'branding',
  TEAM_CHAT_ENABLED: 'nexops_team_chat_enabled',
  MAINTENANCE_MODE: 'nexops_maintenance_mode',
  PERMISSION_MATRIX: 'permission_matrix',
  ANNOUNCEMENTS: 'announcements',
  TEAM_DIRECTORY: 'team_directory',
  USER_PRESENCE: 'user_presence',
  REQUEST_META: 'request_meta',
  WORKSPACE_GMAIL_PREFS: 'workspace_gmail_prefs',
  MASTER_KEY: 'master_key_config',
  DOCUMENT_VAULT: 'document_vault_items',
  PENDING_EDITOR_CHANGES: 'pending_editor_changes',
  CORPORATE_MAILS: 'nexops_mails',
  CHAT_MESSAGES: 'nexops_chats',
  MEET_CALL_CARDS: 'nexops_meet_cards',
  CALENDAR_EVENTS: 'nexops_calendar_events',
  RECYCLE_BIN: 'nexops_recycle_bin_v1',
  SOP_METADATA: 'nexops_sop_metadata_v1',
  OWNERSHIP_TRANSFER_V1: 'ownership_transfer_hassanzaka018_v1',
  USER_AVATARS: 'nexops_user_avatars_v1',
  TEAM_POLLS: 'nexops_team_polls_v1',
  TRIP_REQUESTS: 'nexops_trip_requests_v1',
} as const;

const SHARED_SYSTEM_STATE_KEYS = [
  SYSTEM_STATE_KEYS.BRANDING,
  SYSTEM_STATE_KEYS.TEAM_CHAT_ENABLED,
  SYSTEM_STATE_KEYS.MAINTENANCE_MODE,
  SYSTEM_STATE_KEYS.PERMISSION_MATRIX,
  SYSTEM_STATE_KEYS.ANNOUNCEMENTS,
  SYSTEM_STATE_KEYS.TEAM_DIRECTORY,
  SYSTEM_STATE_KEYS.USER_PRESENCE,
  SYSTEM_STATE_KEYS.USER_AVATARS,
  SYSTEM_STATE_KEYS.REQUEST_META,
  SYSTEM_STATE_KEYS.WORKSPACE_GMAIL_PREFS,
  SYSTEM_STATE_KEYS.MASTER_KEY,
  SYSTEM_STATE_KEYS.DOCUMENT_VAULT,
  SYSTEM_STATE_KEYS.PENDING_EDITOR_CHANGES,
  SYSTEM_STATE_KEYS.MEET_CALL_CARDS,
  SYSTEM_STATE_KEYS.CALENDAR_EVENTS,
  SYSTEM_STATE_KEYS.RECYCLE_BIN,
  SYSTEM_STATE_KEYS.SOP_METADATA,
  SYSTEM_STATE_KEYS.OWNERSHIP_TRANSFER_V1,
  SYSTEM_STATE_KEYS.TEAM_POLLS,
  SYSTEM_STATE_KEYS.TRIP_REQUESTS,
] as const;

export function extractSupabaseErrorMessage(err: unknown): string {
  const defaultFallback = 'Saved locally; unable to sync with the cloud right now.';
  if (err instanceof Error && err.message) {
    return sanitizeUserFacingErrorText(err.message, defaultFallback);
  }
  if (err && typeof err === 'object') {
    const e = err as {
      code?: unknown;
      message?: unknown;
      error_description?: unknown;
    };
    const code = typeof e.code === 'string' ? e.code.trim().toUpperCase() : '';
    if (code === '42501' || code === 'PGRST301') {
      return 'You do not have permission for this cloud action, or your session needs to be refreshed.';
    }
    if (code === '23505') {
      return 'A record with these details already exists.';
    }
    const rawMsg =
      typeof e.message === 'string' && e.message.trim()
        ? e.message.trim()
        : typeof e.error_description === 'string' && e.error_description.trim()
          ? e.error_description.trim()
          : '';
    if (rawMsg) {
      return sanitizeUserFacingErrorText(rawMsg, defaultFallback);
    }
    return defaultFallback;
  }
  if (typeof err === 'string' && err.trim()) {
    return sanitizeUserFacingErrorText(err, defaultFallback);
  }
  return defaultFallback;
}

async function retrySupabaseWrite<T>(
  operationLabel: string,
  fn: () => Promise<T>,
  maxRetries = 2,
  backoffMs = 1500,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = extractSupabaseErrorMessage(err);
      if (attempt < maxRetries) {
        console.warn(
          `[NexOps Cloud Sync] ${operationLabel} attempt ${attempt + 1} failed (${msg}). Retrying in ${backoffMs}ms...`,
        );
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      } else {
        console.warn(
          `[NexOps Cloud Sync] ${operationLabel} deferred after ${maxRetries + 1} attempts (${msg}). Changes preserved locally.`,
        );
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(extractSupabaseErrorMessage(lastError));
}

function unionEmailsCaseInsensitive(a: string[] = [], b: string[] = []): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...a, ...b]) {
    const clean = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function mergeCorporateMails(
  existing: CorporateMailMessage[],
  incoming: CorporateMailMessage[],
  deletedIds?: Iterable<string>,
): CorporateMailMessage[] {
  const deletedSet = new Set<string>(deletedIds ?? []);
  const byId = new Map<string, CorporateMailMessage>();

  for (const item of [...existing, ...incoming]) {
    if (!item || !item.id || deletedSet.has(item.id)) continue;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, {
        ...item,
        readBy: unionEmailsCaseInsensitive(item.readBy),
        trashedBy: unionEmailsCaseInsensitive(item.trashedBy),
        deletedBy: unionEmailsCaseInsensitive(item.deletedBy),
      });
      continue;
    }
    const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime();
    const nextTs = new Date(item.updatedAt || item.createdAt || 0).getTime();
    const winner = nextTs >= prevTs ? item : prev;
    byId.set(item.id, {
      ...winner,
      readBy: unionEmailsCaseInsensitive(prev.readBy, item.readBy),
      trashedBy: unionEmailsCaseInsensitive(winner.trashedBy),
      deletedBy: unionEmailsCaseInsensitive(winner.deletedBy),
    });
  }

  return Array.from(byId.values())
    .sort((a, b) => {
      const tsB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      const tsA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      return tsB - tsA;
    })
    .slice(0, 300);
}

export function mergeChatMessages(
  existing: TeamChatMessage[],
  incoming: TeamChatMessage[],
): TeamChatMessage[] {
  const byId = new Map<string, TeamChatMessage>();
  for (const rawMsg of [...existing, ...incoming]) {
    if (!rawMsg || !rawMsg.id) continue;
    const msg = normalizePrivateChatMessage(rawMsg);
    const prev = byId.get(msg.id);
    if (!prev) {
      byId.set(msg.id, {
        ...msg,
        readBy: unionEmailsCaseInsensitive(msg.readBy),
      });
      continue;
    }
    byId.set(msg.id, {
      ...prev,
      ...msg,
      readBy: unionEmailsCaseInsensitive(prev.readBy, msg.readBy),
    });
  }

  return Array.from(byId.values())
    .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime())
    .slice(-400);
}

function isMissingRelationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const rec = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof rec.code === 'string' ? rec.code : '';
  const msg = `${typeof rec.message === 'string' ? rec.message : ''} ${typeof rec.details === 'string' ? rec.details : ''}`.toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function mapRelationalChatRow(raw: Record<string, unknown>): TeamChatMessage | null {
  const id = typeof raw.id === 'string' ? raw.id : '';
  const roomId =
    typeof raw.room_id === 'string'
      ? raw.room_id
      : typeof raw.roomId === 'string'
        ? raw.roomId
        : '';
  if (!id || !roomId) return null;
  const roomTypeRaw =
    typeof raw.room_type === 'string'
      ? raw.room_type
      : typeof raw.roomType === 'string'
        ? raw.roomType
        : roomId.startsWith('dm:')
          ? 'dm'
          : 'channel';
  const roomType: 'channel' | 'dm' =
    roomTypeRaw === 'dm' || roomId.startsWith('dm:') ? 'dm' : 'channel';
  const senderEmail = (
    typeof raw.sender_email === 'string'
      ? raw.sender_email
      : typeof raw.senderEmail === 'string'
        ? raw.senderEmail
        : ''
  )
    .trim()
    .toLowerCase();
  const receiverRaw =
    typeof raw.receiver_email === 'string'
      ? raw.receiver_email
      : typeof raw.receiverEmail === 'string'
        ? raw.receiverEmail
        : '';
  const receiverEmail = receiverRaw.trim().toLowerCase() || undefined;
  const readByRaw = Array.isArray(raw.read_by)
    ? raw.read_by
    : Array.isArray(raw.readBy)
      ? raw.readBy
      : [];
  return normalizePrivateChatMessage({
    id,
    roomId,
    roomType,
    roomLabel:
      typeof raw.room_label === 'string'
        ? raw.room_label
        : typeof raw.roomLabel === 'string'
          ? raw.roomLabel
          : roomId,
    senderId:
      typeof raw.sender_id === 'string'
        ? raw.sender_id
        : typeof raw.senderId === 'string'
          ? raw.senderId
          : senderEmail,
    senderName:
      typeof raw.sender_name === 'string'
        ? raw.sender_name
        : typeof raw.senderName === 'string'
          ? raw.senderName
          : senderEmail,
    senderEmail,
    receiverEmail,
    senderRole: (
      typeof raw.sender_role === 'string'
        ? raw.sender_role
        : typeof raw.senderRole === 'string'
          ? raw.senderRole
          : 'Viewer'
    ) as Role,
    senderDepartment:
      typeof raw.sender_department === 'string'
        ? raw.sender_department
        : typeof raw.senderDepartment === 'string'
          ? raw.senderDepartment
          : 'Operations',
    body: typeof raw.body === 'string' ? raw.body : '',
    meetInvite:
      raw.meet_invite && typeof raw.meet_invite === 'object'
        ? (raw.meet_invite as TeamChatMessage['meetInvite'])
        : raw.meetInvite && typeof raw.meetInvite === 'object'
          ? (raw.meetInvite as TeamChatMessage['meetInvite'])
          : undefined,
    readBy: readByRaw.filter((item): item is string => typeof item === 'string'),
    createdAt:
      typeof raw.created_at === 'string'
        ? raw.created_at
        : typeof raw.createdAt === 'string'
          ? raw.createdAt
          : new Date().toISOString(),
  });
}

function toRelationalChatRow(msg: TeamChatMessage): Record<string, unknown> {
  const normalized = normalizePrivateChatMessage(msg);
  const isDm = normalized.roomType === 'dm' || normalized.roomId.startsWith('dm:');
  return {
    id: normalized.id,
    room_id: normalized.roomId,
    room_type: isDm ? 'dm' : 'channel',
    room_label: normalized.roomLabel,
    sender_id: normalized.senderId,
    sender_name: normalized.senderName,
    sender_email: normalized.senderEmail.trim().toLowerCase(),
    receiver_email: isDm
      ? (normalized.receiverEmail || extractDmPeerEmail(normalized.roomId, normalized.senderEmail) || '')
          .trim()
          .toLowerCase() || null
      : null,
    sender_role: normalized.senderRole,
    sender_department: normalized.senderDepartment,
    body: normalized.body,
    meet_invite: normalized.meetInvite ?? null,
    read_by: Array.isArray(normalized.readBy) ? normalized.readBy : [],
    created_at: normalized.createdAt,
  };
}

export function mergeCalendarEvents(
  existing: CalendarEvent[],
  incoming: CalendarEvent[],
  deletedIds?: Iterable<string>,
): CalendarEvent[] {
  const deletedSet = new Set<string>(deletedIds ?? []);
  const byId = new Map<string, CalendarEvent>();

  for (const item of [...existing, ...incoming]) {
    if (!item || !item.id || deletedSet.has(item.id)) continue;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
      continue;
    }
    const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime();
    const nextTs = new Date(item.updatedAt || item.createdAt || 0).getTime();
    byId.set(item.id, nextTs >= prevTs ? item : prev);
  }

  return Array.from(byId.values())
    .sort((a, b) => `${a.date}T${a.time || '00:00'}`.localeCompare(`${b.date}T${b.time || '00:00'}`))
    .slice(0, 500);
}

export function mergeMeetings(
  existing: MeetingMinute[],
  incoming: MeetingMinute[],
  deletedIds?: Iterable<string>,
): MeetingMinute[] {
  const deletedSet = new Set<string>(deletedIds ?? []);
  const byId = new Map<string, MeetingMinute>();
  for (const meeting of [...existing, ...incoming]) {
    if (!meeting || !meeting.id || deletedSet.has(meeting.id)) continue;
    const prev = byId.get(meeting.id);
    if (!prev) {
      byId.set(meeting.id, meeting);
      continue;
    }
    const prevTs = new Date(prev.updatedAt || prev.createdAt || 0).getTime();
    const nextTs = new Date(meeting.updatedAt || meeting.createdAt || 0).getTime();
    const winner = nextTs >= prevTs ? meeting : prev;
    byId.set(meeting.id, {
      ...winner,
      approvalStamp: winner.approvalStamp ?? prev.approvalStamp ?? meeting.approvalStamp,
    });
  }
  return Array.from(byId.values()).sort((a, b) => {
    const tsB = new Date(b.createdAt || b.meetingDate || 0).getTime();
    const tsA = new Date(a.createdAt || a.meetingDate || 0).getTime();
    return tsB - tsA;
  });
}

interface SyncedRequestMetaBundle {
  projectLinks?: Record<string, RequestProjectLink>;
  assetLinks?: Record<string, RequestAssetLink>;
  extendedMeta?: Record<string, RequestExtendedMeta>;
}

function buildOfflineDiagnostics(state: NexOpsState): TableSyncStatus[] {
  const checkedAt = new Date().toISOString();
  const counts: Record<SupabaseTableKey, number> = {
    requests: state.requests.length,
    audit_logs: state.globalAuditLogs.length,
    projects: state.projects.length,
    assets: state.assets.length,
    sops: state.sops.length,
    leaves: state.leaves.length,
    moms: state.meetings.length,
    profiles: state.teamMembers.length,
    workspace_emails: state.workspaceEmails.length,
    workspace_links: state.workspaceLinks.length,
    system_state: 5,
    notifications: state.notifications.length,
    attendance_logs: state.attendanceLogs.length,
    leave_requests: state.leaves.length,
    announcements: state.announcements.length,
    task_comments: state.taskComments.length,
    subtasks: state.subtasks.length,
    document_vault: state.vaultDocuments.length,
  };
  return SUPABASE_TABLE_REGISTRY.map((entry) => ({
    ...entry,
    status: 'offline',
    rowCount: counts[entry.tableKey],
    lastCheckedAt: checkedAt,
  }));
}

function normalizeBrandingCandidate(raw: unknown, fallback: CompanyBrandingConfig): CompanyBrandingConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const parsed = raw as Partial<CompanyBrandingConfig>;
  const departments = normalizeStringList(parsed.departments, fallback.departments);
  return {
    companyName:
      typeof parsed.companyName === 'string' && parsed.companyName.trim()
        ? parsed.companyName.trim()
        : fallback.companyName,
    tagline:
      typeof parsed.tagline === 'string' && parsed.tagline.trim()
        ? parsed.tagline.trim()
        : fallback.tagline,
    departments,
    categories: normalizeStringList(parsed.categories, fallback.categories),
    approvalBudgetThresholdUsd:
      typeof parsed.approvalBudgetThresholdUsd === 'number' &&
      Number.isFinite(parsed.approvalBudgetThresholdUsd) &&
      parsed.approvalBudgetThresholdUsd >= 0
        ? parsed.approvalBudgetThresholdUsd
        : fallback.approvalBudgetThresholdUsd,
    slaPolicy: normalizeSlaPolicy(parsed.slaPolicy, fallback.slaPolicy ?? DEFAULT_SLA_POLICY),
    shiftRosters: normalizeShiftRosters(
      parsed.shiftRosters ?? fallback.shiftRosters,
      departments,
    ),
    teamChatEnabled:
      typeof parsed.teamChatEnabled === 'boolean'
        ? parsed.teamChatEnabled
        : (fallback.teamChatEnabled ?? true),
    maintenanceMode:
      typeof parsed.maintenanceMode === 'boolean'
        ? parsed.maintenanceMode
        : (fallback.maintenanceMode ?? false),
  };
}

function extractTeamChatEnabledFlag(payload: unknown): boolean | undefined {
  if (typeof payload === 'boolean') return payload;
  if (payload && typeof payload === 'object') {
    const rec = payload as Record<string, unknown>;
    if (typeof rec.enabled === 'boolean') return rec.enabled;
    if (typeof rec.teamChatEnabled === 'boolean') return rec.teamChatEnabled;
  }
  return undefined;
}

function extractMaintenanceModeFlag(payload: unknown): boolean | undefined {
  if (typeof payload === 'boolean') return payload;
  if (payload && typeof payload === 'object') {
    const rec = payload as Record<string, unknown>;
    if (typeof rec.maintenance_mode === 'boolean') return rec.maintenance_mode;
    if (typeof rec.maintenanceMode === 'boolean') return rec.maintenanceMode;
    if (typeof rec.enabled === 'boolean') return !rec.enabled;
  }
  return undefined;
}

function writeSyncedRequestMetaCaches(bundle: SyncedRequestMetaBundle): void {
  try {
    if (bundle.projectLinks && typeof bundle.projectLinks === 'object') {
      const merged = { ...readRequestProjectsMap(), ...bundle.projectLinks };
      localStorage.setItem(REQUEST_PROJECTS_MAP_KEY, JSON.stringify(merged));
    }
    if (bundle.assetLinks && typeof bundle.assetLinks === 'object') {
      const merged = { ...readRequestAssetsMap(), ...bundle.assetLinks };
      localStorage.setItem(REQUEST_ASSETS_MAP_KEY, JSON.stringify(merged));
    }
    if (bundle.extendedMeta && typeof bundle.extendedMeta === 'object') {
      const merged = { ...readRequestMetaMap(), ...bundle.extendedMeta };
      localStorage.setItem(REQUEST_META_MAP_KEY, JSON.stringify(merged));
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function syncRequestMetaBundleToCloud(updatedBy?: string): Promise<void> {
  if (!supabase) return;
  const bundle: SyncedRequestMetaBundle = {
    projectLinks: readRequestProjectsMap(),
    assetLinks: readRequestAssetsMap(),
    extendedMeta: readRequestMetaMap(),
  };
  await dataService.systemState.upsertKey(SYSTEM_STATE_KEYS.REQUEST_META, bundle, updatedBy);
}

// ---------------------------------------------------------------------------
// Modular Data Service API
// ---------------------------------------------------------------------------

export interface AuthSessionResult {
  mode: PersistenceMode;
  user: User | null;
  session: Session | null;
  activeRole: Role;
}

export interface ProvisionEmployeePayload {
  fullName: string;
  email: string;
  employeeId: string;
  password: string;
  department: Department;
  role: Role;
  title?: string;
}

async function hashMasterKeySecret(rawKey: string): Promise<string> {
  const input = `nexops-master-key::${rawKey.trim()}`;
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (!cryptoObj?.subtle || !cryptoObj.getRandomValues) {
    throw new Error('Secure cryptographic hashing is unavailable in this browser.');
  }
  const salt = new Uint8Array(16);
  cryptoObj.getRandomValues(salt);
  const derivedHex = await derivePbkdf2Sha256Hex(input, salt, 100_000);
  return `v2$${bytesToHex(salt)}$${derivedHex}`;
}

async function verifyMasterKeySecret(rawKey: string, storedDigest?: string | null): Promise<boolean> {
  if (!storedDigest) return false;
  const input = `nexops-master-key::${rawKey.trim()}`;
  if (storedDigest.startsWith('v2$')) {
    const parts = storedDigest.split('$');
    if (parts.length !== 3) return false;
    const saltBytes = hexToBytes(parts[1]);
    if (!saltBytes) return false;
    const candidateHex = await derivePbkdf2Sha256Hex(input, saltBytes, 100_000);
    return constantTimeHexEqual(candidateHex, parts[2]);
  }
  if (/^[0-9a-f]{64}$/i.test(storedDigest)) {
    const legacyHex = await sha256HexLegacy(input);
    return constantTimeHexEqual(legacyHex, storedDigest.toLowerCase());
  }
  return false;
}

function readMasterKeyConfigSync(): MasterKeyConfig | null {
  try {
    const raw = localStorage.getItem(MASTER_KEY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MasterKeyConfig>;
    if (!parsed || typeof parsed.keyHash !== 'string' || !parsed.keyHash) return null;
    return {
      keyHash: parsed.keyHash,
      keyHint: typeof parsed.keyHint === 'string' ? parsed.keyHint : '****',
      requireForSensitiveActions: Boolean(parsed.requireForSensitiveActions),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : 'System Admin',
    };
  } catch {
    return null;
  }
}

function writeMasterKeyConfigSync(config: MasterKeyConfig | null): void {
  try {
    if (!config) {
      localStorage.removeItem(MASTER_KEY_STORAGE_KEY);
    } else {
      localStorage.setItem(MASTER_KEY_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage quota restrictions
  }
}

function getSupabaseErrorParts(err: unknown): { code: string; text: string } {
  if (!err || typeof err !== 'object') {
    return {
      code: '',
      text: typeof err === 'string' ? err.toLowerCase() : '',
    };
  }
  const candidate = err as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown };
  const code = typeof candidate.code === 'string' ? candidate.code.trim().toUpperCase() : '';
  const text = [candidate.message, candidate.details, candidate.hint]
    .filter((v): v is string => typeof v === 'string')
    .join(' ')
    .toLowerCase();
  return { code, text };
}

function isMissingColumnError(err: unknown, columnName: string): boolean {
  const { code, text } = getSupabaseErrorParts(err);
  if (!text.includes(columnName.toLowerCase())) return false;
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    text.includes('does not exist') ||
    text.includes('could not find')
  );
}

function extractMissingColumnName(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const candidate = err as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown };
  const code = typeof candidate.code === 'string' ? candidate.code.trim().toUpperCase() : '';
  const rawText = [candidate.message, candidate.details, candidate.hint]
    .filter((v): v is string => typeof v === 'string')
    .join(' ');
  if (!rawText) return null;

  const pgrstMatch = rawText.match(/could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];

  const pgQuotedMatch = rawText.match(/column ["']?([a-zA-Z0-9_]+)["']?(?: of relation ["']?[a-zA-Z0-9_.]+["']?)? does not exist/i);
  if (pgQuotedMatch?.[1]) return pgQuotedMatch[1];

  if (code === '42703' || code === 'PGRST204') {
    const genericCol = rawText.match(/column\s+["']?([a-zA-Z0-9_]+)["']?/i);
    if (genericCol?.[1]) return genericCol[1];
  }
  return null;
}

function isMissingTableError(err: unknown): boolean {
  const { code, text } = getSupabaseErrorParts(err);
  if (code === '42P01' || code === 'PGRST205') return true;
  return (
    text.includes('could not find the table') ||
    (text.includes('relation ') && text.includes('does not exist'))
  );
}

function isConstraintViolationError(err: unknown): boolean {
  const { code, text } = getSupabaseErrorParts(err);
  if (code === '23514' || code === '23502' || code === '22P02') return true;
  return (
    text.includes('violates check constraint') ||
    text.includes('violates not-null constraint')
  );
}

const LEGACY_AUDIT_ACTIONS = new Set<string>([
  'Created',
  'Status Changed',
  'Checklist Updated',
  'Comment Added',
  'Team Updated',
]);

function toSafeAuditRow(
  event: AuditEvent,
  includeEmail: boolean,
  useStrictLegacyEnums: boolean,
): Record<string, unknown> {
  const safeAction =
    useStrictLegacyEnums && !LEGACY_AUDIT_ACTIONS.has(event.actionType)
      ? 'Team Updated'
      : event.actionType;
  const safeRole = useStrictLegacyEnums
    ? event.actorRole === 'Admin'
      ? 'Admin'
      : event.actorRole === 'Editor'
        ? 'Manager / QA Reviewer'
        : 'Staff / Contributor'
    : event.actorRole;
  const detailsPrefix =
    useStrictLegacyEnums && safeAction !== event.actionType && !event.details.startsWith(`[${event.actionType}]`)
      ? `[${event.actionType}] `
      : '';
  const row: Record<string, unknown> = {
    id: event.id,
    request_id: event.requestId,
    actor_name: event.actorName,
    actor_role: safeRole,
    action_type: safeAction,
    details: `${detailsPrefix}${event.details}`,
    created_at: event.timestamp,
  };
  if (includeEmail) {
    row.actor_email = event.actorEmail ?? null;
  }
  return row;
}

function toLegacyNexOpsRequestDbRow(req: OperationalRequest): Record<string, unknown> {
  return {
    id: req.id,
    title: req.title,
    category: req.category,
    department: req.department,
    priority: req.priority,
    status: req.status,
    due_date: req.dueDate || req.createdAt.slice(0, 10),
    description: req.description,
    reference_link: req.deliverableUrl ?? '',
    submitted_by: req.submittedBy,
    checklist: req.checklist ?? [],
    created_at: req.createdAt,
    updated_at: req.updatedAt || req.createdAt,
  };
}

function mapLegacyNexOpsRequestRow(
  row: Record<string, unknown>,
  audits: AuditEvent[],
  teamMembers: TeamMember[],
  projects: CompanyProject[],
  projectLinksMap: Record<string, RequestProjectLink>,
  assets: CompanyAsset[],
  assetLinksMap: Record<string, RequestAssetLink>,
  metaMap: Record<string, RequestExtendedMeta>,
): OperationalRequest {
  const normalizedRow: NexOpsRequestDbRow = {
    id: String(row.id ?? ''),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    category: String(row.category ?? ''),
    department: String(row.department ?? DEFAULT_DEPARTMENTS[0]) as Department,
    status: String(row.status ?? 'Submitted') as RequestStatus,
    priority: String(row.priority ?? 'Medium') as OperationalRequest['priority'],
    created_by: String(row.submitted_by ?? row.created_by ?? ''),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
  const mapped = mapDbRequest(
    normalizedRow,
    audits,
    teamMembers,
    projects,
    projectLinksMap,
    assets,
    assetLinksMap,
    metaMap,
  );
  return {
    ...mapped,
    dueDate: typeof row.due_date === 'string' && row.due_date ? row.due_date : mapped.dueDate,
    deliverableUrl:
      typeof row.reference_link === 'string' && row.reference_link
        ? row.reference_link
        : mapped.deliverableUrl,
    updatedAt:
      typeof row.updated_at === 'string' && row.updated_at ? row.updated_at : mapped.updatedAt,
    checklist:
      Array.isArray(row.checklist) || typeof row.checklist === 'string'
        ? parseChecklistColumn(row.checklist as ChecklistItem[] | string)
        : mapped.checklist,
  };
}

async function mutateWithColumnStripping(
  operation: 'upsert' | 'insert',
  tableName: string,
  rowOrRows: Record<string, unknown> | Record<string, unknown>[],
  options?: { onConflict?: string },
): Promise<{ error: unknown | null }> {
  if (!supabase) return { error: null };
  const rows = (Array.isArray(rowOrRows) ? rowOrRows : [rowOrRows]).map((r) => ({ ...r }));
  if (rows.length === 0) return { error: null };

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const payload = Array.isArray(rowOrRows) ? rows : rows[0];
    const query =
      operation === 'upsert'
        ? supabase.from(tableName).upsert(payload, options)
        : supabase.from(tableName).insert(payload);
    const { error } = await query;
    if (!error) return { error: null };

    const missingCol = extractMissingColumnName(error);
    if (missingCol && rows.some((r) => missingCol in r)) {
      for (const r of rows) {
        delete r[missingCol];
      }
      continue;
    }
    return { error };
  }
  return { error: null };
}

function pickLatestIso(a?: string | null, b?: string | null): string {
  const cleanA = typeof a === 'string' ? a.trim() : '';
  const cleanB = typeof b === 'string' ? b.trim() : '';
  const msA = cleanA ? new Date(cleanA).getTime() : NaN;
  const msB = cleanB ? new Date(cleanB).getTime() : NaN;
  const validA = !Number.isNaN(msA);
  const validB = !Number.isNaN(msB);
  if (validA && validB) {
    return msA >= msB ? cleanA : cleanB;
  }
  if (validA) return cleanA;
  if (validB) return cleanB;
  return '';
}

function normalizePresenceMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof val === 'string' && !Number.isNaN(new Date(val).getTime())) {
      result[key.trim().toLowerCase()] = val;
    }
  }
  return result;
}

export interface UserAvatarStateEntry {
  avatarUrl: string | null;
  updatedAt: string;
}

export interface PendingAvatarSyncRecord {
  action: 'upload' | 'remove';
  userId: string;
  email: string;
  userName: string;
  avatarUrl?: string | null;
  updatedAt: string;
}

export interface AvatarSyncResult {
  avatarUrl: string | undefined;
  cloudSynced: boolean;
  storageTier: 'supabase_storage' | 'cloud_state' | 'local_only';
  syncError?: string;
}

function normalizeUserAvatarsMap(raw: unknown): Record<string, UserAvatarStateEntry> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, UserAvatarStateEntry> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim().toLowerCase();
    if (!cleanKey) continue;
    if (typeof val === 'string') {
      const cleanUrl = val.trim();
      result[cleanKey] = {
        avatarUrl: cleanUrl || null,
        updatedAt: new Date(0).toISOString(),
      };
      continue;
    }
    if (val && typeof val === 'object') {
      const entry = val as { avatarUrl?: unknown; updatedAt?: unknown };
      const rawUrl = typeof entry.avatarUrl === 'string' ? entry.avatarUrl.trim() : null;
      const updatedAt =
        typeof entry.updatedAt === 'string' && !Number.isNaN(new Date(entry.updatedAt).getTime())
          ? entry.updatedAt
          : new Date().toISOString();
      result[cleanKey] = {
        avatarUrl: rawUrl || null,
        updatedAt,
      };
    }
  }
  return result;
}

function readLocalUserAvatarsMap(): Record<string, UserAvatarStateEntry> {
  try {
    const raw = localStorage.getItem(USER_AVATARS_LOCAL_KEY);
    if (!raw) return {};
    return normalizeUserAvatarsMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

function writeLocalUserAvatarsMap(map: Record<string, UserAvatarStateEntry>): void {
  try {
    localStorage.setItem(USER_AVATARS_LOCAL_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function writeLocalUserAvatarEntry(
  emailOrId: string,
  avatarUrl: string | null,
  updatedAt = new Date().toISOString(),
): void {
  const cleanKey = emailOrId.trim().toLowerCase();
  if (!cleanKey) return;
  const current = readLocalUserAvatarsMap();
  current[cleanKey] = { avatarUrl, updatedAt };
  writeLocalUserAvatarsMap(current);
}

function readPendingAvatarSync(): PendingAvatarSyncRecord | null {
  try {
    const raw = localStorage.getItem(PENDING_AVATAR_SYNC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingAvatarSyncRecord>;
    if (!parsed || (parsed.action !== 'upload' && parsed.action !== 'remove') || !parsed.email) {
      return null;
    }
    return {
      action: parsed.action,
      userId: typeof parsed.userId === 'string' ? parsed.userId : '',
      email: parsed.email.trim().toLowerCase(),
      userName: typeof parsed.userName === 'string' ? parsed.userName : parsed.email,
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
      updatedAt:
        typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writePendingAvatarSync(record: PendingAvatarSyncRecord | null): void {
  try {
    if (!record) {
      localStorage.removeItem(PENDING_AVATAR_SYNC_KEY);
    } else {
      localStorage.setItem(PENDING_AVATAR_SYNC_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function resolveLatestAvatarEntry(
  a?: UserAvatarStateEntry | null,
  b?: UserAvatarStateEntry | null,
): UserAvatarStateEntry | null {
  if (!a) return b ?? null;
  if (!b) return a;
  const aMs = new Date(a.updatedAt).getTime();
  const bMs = new Date(b.updatedAt).getTime();
  if (!Number.isNaN(aMs) && !Number.isNaN(bMs)) {
    return bMs >= aMs ? b : a;
  }
  return b;
}

function mergeAvatarMapsWithPendingOverlay(
  cloudRaw: unknown,
): Record<string, UserAvatarStateEntry> {
  const cloudMap = normalizeUserAvatarsMap(cloudRaw);
  const localMap = readLocalUserAvatarsMap();
  const merged: Record<string, UserAvatarStateEntry> = { ...cloudMap };

  for (const [key, localEntry] of Object.entries(localMap)) {
    merged[key] = resolveLatestAvatarEntry(merged[key], localEntry) ?? localEntry;
  }

  const pending = readPendingAvatarSync();
  if (pending && pending.email) {
    const pendingEntry: UserAvatarStateEntry = {
      avatarUrl: pending.action === 'remove' ? null : pending.avatarUrl ?? null,
      updatedAt: pending.updatedAt,
    };
    merged[pending.email] = pendingEntry;
    if (pending.userId?.trim()) {
      merged[pending.userId.trim().toLowerCase()] = pendingEntry;
    }
  }
  return merged;
}

function mapProfileRowToMember(
  row: NexOpsProfileDbRow,
  existing?: TeamMember,
  presenceOverride?: string | null,
  avatarOverride?: UserAvatarStateEntry | null,
): TeamMember {
  const email = (row.email ?? existing?.email ?? '').trim();
  const isSuper = isSuperAdminEmail(email);
  const parsedRowRole = row.role ? fromDbRole(row.role) : existing?.role ?? 'Viewer';
  const role: Role = isSuper
    ? 'Admin'
    : parsedRowRole === 'Editor'
      ? 'Editor'
      : 'Viewer';
  const approvalStatus: ApprovalStatus = isSuper
    ? 'approved'
    : normalizeApprovalStatus(row.status ?? existing?.approvalStatus ?? 'pending', email);
  const name = (row.full_name ?? existing?.name ?? email.split('@')[0] ?? 'Team Member').trim();
  const title = (existing?.title ?? (isSuper ? 'Primary Super Administrator' : defaultTitleForRole(role))).trim();
  const resolvedLastActive = pickLatestIso(
    row.last_active_at,
    pickLatestIso(presenceOverride, existing?.lastActiveAt),
  );
  const rowAvatar =
    typeof row.avatar_url === 'string' && row.avatar_url.trim() ? row.avatar_url.trim() : undefined;
  const resolvedAvatarUrl = avatarOverride
    ? avatarOverride.avatarUrl || undefined
    : rowAvatar || existing?.avatarUrl || undefined;
  return {
    id: row.id,
    employeeId: (row.employee_id ?? existing?.employeeId ?? deriveEmployeeCode(row.id || email)).trim(),
    name,
    email,
    role,
    approvalStatus,
    isSuperAdmin: isSuper,
    approvedBy: existing?.approvedBy,
    approvedAt: existing?.approvedAt,
    department: (row.department ?? existing?.department ?? DEFAULT_DEPARTMENTS[0]).trim(),
    title,
    signOffTitle: (existing?.signOffTitle ?? title).trim(),
    avatarUrl: resolvedAvatarUrl,
    active: isSuper ? true : approvalStatus === 'approved',
    lastActive: resolvedLastActive,
    lastActiveAt: resolvedLastActive || undefined,
    outOfOffice: existing?.outOfOffice,
    oooStartDate: existing?.oooStartDate,
    oooEndDate: existing?.oooEndDate,
    oooNote: existing?.oooNote,
    delegateApproverId: existing?.delegateApproverId,
    delegateApproverName: existing?.delegateApproverName,
    reportsToId: existing?.reportsToId,
    reportsToName: existing?.reportsToName,
  };
}

async function upsertProfileRecord(member: TeamMember): Promise<void> {
  if (!supabase) return;
  const cleanEmail = member.email.trim().toLowerCase();
  const isSuper = isSuperAdminEmail(cleanEmail);
  const parsedRole = normalizeRole(member.role);
  const role: Role = isSuper ? 'Admin' : parsedRole === 'Editor' ? 'Editor' : 'Viewer';
  const rawStatus = normalizeApprovalStatus(member.approvalStatus ?? 'pending', cleanEmail);
  const approvalStatus: ApprovalStatus = isSuper
    ? 'approved'
    : rawStatus === 'rejected'
      ? 'rejected'
      : rawStatus === 'deactivated' || (rawStatus === 'approved' && !member.active)
        ? 'deactivated'
        : rawStatus;

  let targetId = member.id;
  const isPlaceholderId = targetId.startsWith('pre-') || targetId.startsWith('usr-');
  let activeTable: 'user_access' | 'profiles' = 'user_access';

  if (cleanEmail) {
    const { data: existingByEmail, error: lookupErr } = await supabase
      .from('user_access')
      .select('id')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (lookupErr && isMissingTableError(lookupErr)) {
      activeTable = 'profiles';
      const { data: profileByEmail } = await supabase
        .from('profiles')
        .select('id')
        .ilike('email', cleanEmail)
        .maybeSingle();
      if (profileByEmail && profileByEmail.id && profileByEmail.id !== targetId) {
        const existingIsPlaceholder =
          profileByEmail.id.startsWith('pre-') || profileByEmail.id.startsWith('usr-');
        if (isPlaceholderId || !existingIsPlaceholder) {
          targetId = profileByEmail.id;
        } else {
          await supabase.from('profiles').delete().eq('id', profileByEmail.id);
        }
      }
    } else if (existingByEmail && existingByEmail.id && existingByEmail.id !== targetId) {
      const existingIsPlaceholder =
        existingByEmail.id.startsWith('pre-') || existingByEmail.id.startsWith('usr-');
      if (isPlaceholderId || !existingIsPlaceholder) {
        targetId = existingByEmail.id;
      } else {
        await supabase.from('user_access').delete().eq('id', existingByEmail.id);
      }
    }
  }

  const nowIso = new Date().toISOString();
  const activeIso = member.lastActiveAt || member.lastActive || '';
  const buildUserAccessPayload = (): Record<string, unknown> => ({
    id: targetId,
    email: cleanEmail,
    full_name: member.name,
    employee_id: member.employeeId,
    department: member.department,
    status: approvalStatus,
    role: toDbRole(role),
    created_at: nowIso,
    ...(activeIso ? { last_active_at: activeIso } : {}),
    avatar_url: member.avatarUrl?.trim() ? member.avatarUrl.trim() : null,
  });

  const buildProfilesPayload = (): Record<string, unknown> => ({
    id: targetId,
    email: cleanEmail,
    full_name: member.name,
    employee_id: member.employeeId,
    role: toDbRole(role),
    approval_status: approvalStatus === 'deactivated' ? 'rejected' : approvalStatus,
    is_super_admin: isSuper,
    active: member.active,
    approved_by: member.approvedBy ?? null,
    approved_at: member.approvedAt ?? null,
    department: member.department,
    title: member.title,
    sign_off_title: member.signOffTitle,
    avatar_url: member.avatarUrl?.trim() ? member.avatarUrl.trim() : null,
    updated_at: nowIso,
  });

  const payload = activeTable === 'user_access' ? buildUserAccessPayload() : buildProfilesPayload();
  const { error } = await mutateWithColumnStripping('upsert', activeTable, payload, {
    onConflict: 'id',
  });
  if (!error) return;

  if (activeTable === 'user_access' && isMissingTableError(error)) {
    const { error: profilesErr } = await mutateWithColumnStripping(
      'upsert',
      'profiles',
      buildProfilesPayload(),
      { onConflict: 'id' },
    );
    if (!profilesErr) return;
    if (isMissingTableError(profilesErr)) return;
    throw profilesErr;
  }

  if (isMissingTableError(error)) return;
  throw error;
}

export interface FullWorkspaceFetchResult {
  state: NexOpsState;
  branding: CompanyBrandingConfig;
  masterKeyConfig: MasterKeyConfig | null;
  diagnostics: TableSyncStatus[];
  cloudHealthy: boolean;
}

export const dataService = {
  getMode: getPersistenceMode,

  isSupabaseConfigured(): boolean {
    return Boolean(supabase);
  },

  masterKey: {
    loadSync(): MasterKeyConfig | null {
      return readMasterKeyConfigSync();
    },

    async saveConfig(config: MasterKeyConfig, updatedBy?: string): Promise<MasterKeyConfig> {
      writeMasterKeyConfigSync(config);
      if (supabase) {
        await dataService.systemState.upsertKey(SYSTEM_STATE_KEYS.MASTER_KEY, config, updatedBy);
      }
      return config;
    },

    async verifyKey(plainKey: string, configOverride?: MasterKeyConfig | null): Promise<boolean> {
      const trimmedCandidate = plainKey.trim();
      if (!trimmedCandidate) return false;
      const config = configOverride ?? readMasterKeyConfigSync();
      if (config?.keyHash && (await verifyMasterKeySecret(trimmedCandidate, config.keyHash))) {
        return true;
      }
      return false;
    },
  },

  branding: {
    loadSync(): CompanyBrandingConfig {
      return readBrandingConfig();
    },

    saveSync(config: CompanyBrandingConfig): CompanyBrandingConfig {
      return writeBrandingConfig(config);
    },

    resetSync(): CompanyBrandingConfig {
      return writeBrandingConfig({ ...DEFAULT_COMPANY_BRANDING });
    },

    async saveCloud(config: CompanyBrandingConfig, updatedBy?: string): Promise<void> {
      const normalized = writeBrandingConfig(config);
      await retrySupabaseWrite('Branding Config Sync', () =>
        dataService.systemState.upsertKey(SYSTEM_STATE_KEYS.BRANDING, normalized, updatedBy),
      );
    },

    async saveTeamChatEnabledCloud(enabled: boolean, updatedBy?: string): Promise<void> {
      const current = readBrandingConfig();
      const updatedBranding = writeBrandingConfig({ ...current, teamChatEnabled: enabled });
      await retrySupabaseWrite('Team Chat Availability Sync', async () => {
        await Promise.all([
          dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.TEAM_CHAT_ENABLED,
            {
              enabled,
              updatedBy: updatedBy ?? null,
              updatedAt: new Date().toISOString(),
            },
            updatedBy,
          ),
          dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.BRANDING,
            updatedBranding,
            updatedBy,
          ),
        ]);
      });
    },

    async saveMaintenanceModeCloud(
      maintenanceMode: boolean,
      updatedBy?: string,
      explicitUpdatedAt?: string,
    ): Promise<void> {
      const updated_at =
        explicitUpdatedAt && Number.isFinite(Date.parse(explicitUpdatedAt))
          ? new Date(Date.parse(explicitUpdatedAt)).toISOString()
          : new Date().toISOString();
      const current = readBrandingConfig();
      const updatedBranding = writeBrandingConfig({ ...current, maintenanceMode });
      await retrySupabaseWrite('Maintenance Mode Sync', async () => {
        await Promise.all([
          dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.MAINTENANCE_MODE,
            {
              maintenance_mode: maintenanceMode,
              updated_by: updatedBy ?? null,
              updated_at,
            },
            updatedBy,
          ),
          dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.BRANDING,
            updatedBranding,
            updatedBy,
          ),
        ]);
      });
    },

    async fetchMaintenanceState(): Promise<{
      maintenance_mode: boolean;
      updated_at: string | null;
      updated_by: string | null;
      store?: string;
      persisted: boolean;
    } | null> {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return null;
      }

      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        const controller =
          typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId =
          controller !== null
            ? setTimeout(() => controller.abort(), 8_000)
            : null;
        try {
          const res = await fetch(`/api/maintenance?_ts=${Date.now()}`, {
            method: 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
            signal: controller?.signal,
          });
          const contentType = res.headers.get('content-type') || '';
          if (!res.ok || !contentType.includes('application/json')) {
            const snippet = (await res.text().catch(() => '')).slice(0, 200);
            console.error('[Maintenance Mode] GET /api/maintenance failed:', {
              status: res.status,
              statusText: res.statusText,
              contentType,
              body: snippet,
            });
            return null;
          }
          const data = (await res.json()) as {
            maintenance_mode?: unknown;
            updated_at?: unknown;
            updated_by?: unknown;
            store?: unknown;
            persisted?: unknown;
          };
          if (typeof data.maintenance_mode !== 'boolean') {
            console.error('[Maintenance Mode] GET /api/maintenance returned invalid payload:', data);
            return null;
          }
          return {
            maintenance_mode: data.maintenance_mode,
            updated_at: typeof data.updated_at === 'string' ? data.updated_at : null,
            updated_by: typeof data.updated_by === 'string' ? data.updated_by : null,
            store: typeof data.store === 'string' ? data.store : undefined,
            persisted: data.persisted !== false,
          };
        } catch (err) {
          if (attempt < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, 400));
            continue;
          }
          console.warn(
            '[Maintenance Mode] Unable to reach GET /api/maintenance (using last known state):',
            err instanceof Error ? err.message : err,
          );
          return null;
        } finally {
          if (timeoutId !== null) {
            clearTimeout(timeoutId);
          }
        }
      }
      return null;
    },

    async resolveAuthoritativeMaintenanceState(): Promise<{
      maintenance_mode: boolean;
      updated_at: string | null;
      updated_by: string | null;
      source: 'server' | 'local';
      reachable: boolean;
    }> {
      const serverState = await dataService.branding.fetchMaintenanceState();
      if (serverState) {
        return {
          maintenance_mode: serverState.maintenance_mode,
          updated_at: serverState.updated_at,
          updated_by: serverState.updated_by,
          source: 'server',
          reachable: true,
        };
      }
      const localBranding = readBrandingConfig();
      return {
        maintenance_mode: Boolean(localBranding.maintenanceMode),
        updated_at: null,
        updated_by: null,
        source: 'local',
        reachable: false,
      };
    },

    async fetchServerMaintenanceAccess(
      email?: string,
      role?: Role,
      accessToken?: string | null,
    ): Promise<boolean | null> {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return null;
      }
      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId =
        controller !== null
          ? setTimeout(() => controller.abort(), 8_000)
          : null;
      try {
        const params = new URLSearchParams();
        if (email) params.set('email', email);
        if (role) params.set('role', role);
        params.set('_ts', String(Date.now()));
        const headers: Record<string, string> = {};
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }
        const res = await fetch(`/api/maintenance/access?${params.toString()}`, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          headers,
          signal: controller?.signal,
        });
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) return null;
        const data = (await res.json()) as { allowed?: unknown };
        return typeof data.allowed === 'boolean' ? data.allowed : null;
      } catch {
        return null;
      } finally {
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
        }
      }
    },

    async updateMaintenanceMode(
      maintenance_mode: boolean,
      accessToken?: string | null,
    ): Promise<
      | {
          ok: true;
          state: {
            maintenance_mode: boolean;
            updated_at: string | null;
            updated_by: string | null;
            store?: string;
            persisted: boolean;
          };
        }
      | {
          ok: false;
          status: number;
          unauthorized?: boolean;
          forbidden?: boolean;
          error: string;
        }
    > {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        };
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }
        const res = await fetch('/api/maintenance', {
          method: 'POST',
          cache: 'no-store',
          headers,
          body: JSON.stringify({ maintenance_mode }),
        });
        const contentType = res.headers.get('content-type') || '';
        const isJson = contentType.includes('application/json');
        const rawBody = isJson ? null : await res.text().catch(() => '');
        const data = isJson
          ? ((await res.json().catch(() => ({}))) as {
              maintenance_mode?: unknown;
              updated_at?: unknown;
              updated_by?: unknown;
              store?: unknown;
              persisted?: unknown;
              error?: unknown;
            })
          : {};

        if (!res.ok || !isJson) {
          const errorMessage =
            typeof data.error === 'string' && data.error.trim()
              ? data.error.trim()
              : rawBody
                ? `Server returned HTTP ${res.status} (${contentType || 'non-JSON'}): ${rawBody.slice(0, 140)}`
                : `Server returned HTTP ${res.status} ${res.statusText}`;
          console.error('[Maintenance Mode] POST /api/maintenance failed:', {
            status: res.status,
            statusText: res.statusText,
            contentType,
            error: errorMessage,
            body: rawBody ? rawBody.slice(0, 240) : data,
          });
          return {
            ok: false,
            status: res.status,
            unauthorized: res.status === 401,
            forbidden: res.status === 403,
            error: errorMessage,
          };
        }

        // Re-read the persisted server state so UI always reflects real saved truth
        const verified = await dataService.branding.fetchMaintenanceState();
        if (!verified) {
          console.error('[Maintenance Mode] Update succeeded but re-read GET /api/maintenance failed.');
          return {
            ok: false,
            status: 503,
            error: 'Maintenance Mode update could not be verified from the server.',
          };
        }
        return {
          ok: true,
          state: verified,
        };
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Unable to reach Maintenance Mode server endpoint.';
        console.error('[Maintenance Mode] Network failure during POST /api/maintenance:', err);
        return {
          ok: false,
          status: 0,
          error: errorMessage,
        };
      }
    },

    async checkServerMaintenanceLogin(
      email: string,
      role?: Role,
      accessToken?: string | null,
    ): Promise<{ allowed: boolean; maintenance_mode: boolean; status: number }> {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        };
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }
        const res = await fetch('/api/maintenance/check-login', {
          method: 'POST',
          cache: 'no-store',
          headers,
          body: JSON.stringify({ email, role }),
        });
        if (res.status === 403) {
          return { allowed: false, maintenance_mode: true, status: 403 };
        }
        if (res.status === 401) {
          return { allowed: false, maintenance_mode: true, status: 401 };
        }
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          console.error('[Maintenance Mode] POST /api/maintenance/check-login unexpected response:', {
            status: res.status,
            contentType,
          });
          return { allowed: true, maintenance_mode: false, status: res.status };
        }
        const data = (await res.json()) as {
          allowed?: unknown;
          maintenance_mode?: unknown;
        };
        return {
          allowed: data.allowed !== false,
          maintenance_mode: data.maintenance_mode === true,
          status: res.status,
        };
      } catch (err) {
        console.error('[Maintenance Mode] Network error during check-login:', err);
        return { allowed: true, maintenance_mode: false, status: 0 };
      }
    },
  },

  loadStateSync(): NexOpsState {
    return readWorkspaceState();
  },

  saveStateSync(state: NexOpsState): void {
    writeWorkspaceState(state);
  },

  getOfflineDiagnostics(state?: NexOpsState): TableSyncStatus[] {
    return buildOfflineDiagnostics(state ?? readWorkspaceState());
  },

  /**
   * Fetches all 8 Supabase tables in parallel, merges system_state JSON keys,
   * and returns per-table connection health & live row counts.
   * Gracefully retains localStorage fallback for any table not yet migrated.
   */
  async fetchFullWorkspaceState(activeUserEmail?: string | null): Promise<FullWorkspaceFetchResult> {
    const safeEmail =
      sanitizePostgrestEmailFilter(activeUserEmail) ?? getActiveSessionEmailSync();
    const localSnapshot = readWorkspaceState(safeEmail);
    const localBranding = readBrandingConfig();

    if (!supabase) {
      return {
        state: localSnapshot,
        branding: localBranding,
        masterKeyConfig: readMasterKeyConfigSync(),
        diagnostics: buildOfflineDiagnostics(localSnapshot),
        cloudHealthy: false,
      };
    }

    const checkedAt = new Date().toISOString();
    const scopedEmailsPromise = safeEmail
      ? supabase
          .from('nexops_workspace_emails')
          .select('*')
          .or(
            `sender_email.ilike.${safeEmail},to_recipients.ilike.%${safeEmail}%,cc_recipients.ilike.%${safeEmail}%`,
          )
          .order('sent_at', { ascending: false })
      : Promise.resolve({ data: [] as NexOpsWorkspaceEmailDbRow[], error: null });

    const scopedUserCommsPromise = safeEmail
      ? supabase
          .from('nexops_system_state')
          .select('*')
          .in('state_key', [
            getUserMailStateKey(safeEmail),
            getUserChatStateKey(safeEmail),
            CHANNEL_CHAT_STATE_KEY,
          ])
      : Promise.resolve({ data: [] as NexOpsSystemStateDbRow[], error: null });

    const scopedRelationalChatsPromise = safeEmail
      ? supabase
          .from('team_chat_messages')
          .select('*')
          .or(`sender_email.eq.${safeEmail},receiver_email.eq.${safeEmail}`)
          .order('created_at', { ascending: true })
          .then((res) => res, () => ({ data: null, error: null }))
      : Promise.resolve({ data: null, error: null });

    const scopedRelationalMailsPromise = safeEmail
      ? supabase
          .from('corporate_mails')
          .select('*')
          .or(`sender_email.eq.${safeEmail},receiver_email.eq.${safeEmail}`)
          .order('created_at', { ascending: false })
          .then((res) => res, () => ({ data: null, error: null }))
      : Promise.resolve({ data: null, error: null });

    const [
      reqRes,
      auditRes,
      auditNewRes,
      projRes,
      assetRes,
      sopRes,
      leaveRes,
      leaveNewRes,
      momRes,
      profileRes,
      emailRes,
      linkRes,
      sysRes,
      userCommsRes,
      relChatRes,
      relMailRes,
      notifRes,
      attendanceRes,
      announcementRes,
      commentRes,
      subtaskRes,
      vaultRes,
    ] = await Promise.all([
      supabase.from('operations_data').select('*').order('created_at', { ascending: false }),
      supabase.from('nexops_audit_logs').select('*').order('created_at', { ascending: false }),
      supabase.from('audit_logs').select('*').order('created_at', { ascending: false }),
      supabase.from('nexops_projects').select('*').order('updated_at', { ascending: false }),
      supabase.from('nexops_assets').select('*').order('updated_at', { ascending: false }),
      supabase.from('nexops_sops').select('*').order('updated_at', { ascending: false }),
      supabase.from('nexops_leaves').select('*').order('created_at', { ascending: false }),
      supabase.from('leave_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('nexops_moms').select('*').order('meeting_date', { ascending: false }),
      supabase.from('user_access').select('*').order('created_at', { ascending: false }),
      scopedEmailsPromise,
      supabase.from('nexops_workspace_links').select('*').order('updated_at', { ascending: false }),
      supabase
        .from('nexops_system_state')
        .select('*')
        .in('state_key', [...SHARED_SYSTEM_STATE_KEYS]),
      scopedUserCommsPromise,
      scopedRelationalChatsPromise,
      scopedRelationalMailsPromise,
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('attendance_logs').select('*').order('attendance_date', { ascending: false }),
      supabase.from('announcements').select('*').order('published_at', { ascending: false }),
      supabase.from('task_comments').select('*').order('created_at', { ascending: true }),
      supabase.from('subtasks').select('*').order('created_at', { ascending: true }),
      supabase.from('document_vault').select('*').order('updated_at', { ascending: false }),
    ]);

    // Extract system_state rows if available
    const sysRows = !sysRes.error ? ((sysRes.data ?? []) as NexOpsSystemStateDbRow[]) : [];
    const sysMap = new Map<string, NexOpsSystemStateDbRow>();
    for (const row of sysRows) {
      sysMap.set(row.state_key, row);
    }

    const brandingRow = sysMap.get(SYSTEM_STATE_KEYS.BRANDING);
    const teamChatRow = sysMap.get(SYSTEM_STATE_KEYS.TEAM_CHAT_ENABLED);
    const maintenanceRow = sysMap.get(SYSTEM_STATE_KEYS.MAINTENANCE_MODE);
    const baseBranding = brandingRow
      ? normalizeBrandingCandidate(brandingRow.payload, localBranding)
      : localBranding;
    const remoteTeamChatFlag = teamChatRow
      ? extractTeamChatEnabledFlag(teamChatRow.payload)
      : undefined;
    const remoteMaintenanceFlag = maintenanceRow
      ? extractMaintenanceModeFlag(maintenanceRow.payload)
      : undefined;
    const branding = writeBrandingConfig({
      ...baseBranding,
      teamChatEnabled:
        typeof remoteTeamChatFlag === 'boolean'
          ? remoteTeamChatFlag
          : baseBranding.teamChatEnabled ?? true,
      maintenanceMode:
        typeof remoteMaintenanceFlag === 'boolean'
          ? remoteMaintenanceFlag
          : baseBranding.maintenanceMode ?? false,
    });

    const masterKeyRow = sysMap.get(SYSTEM_STATE_KEYS.MASTER_KEY);
    const masterKeyConfig =
      masterKeyRow && masterKeyRow.payload && typeof masterKeyRow.payload === 'object'
        ? (masterKeyRow.payload as MasterKeyConfig)
        : readMasterKeyConfigSync();
    if (masterKeyConfig) {
      writeMasterKeyConfigSync(masterKeyConfig);
    }

    const permRow = sysMap.get(SYSTEM_STATE_KEYS.PERMISSION_MATRIX);
    const permissionMatrix = permRow
      ? normalizePermissionMatrix(permRow.payload)
      : normalizePermissionMatrix(localSnapshot.permissionMatrix);

    const annRow = sysMap.get(SYSTEM_STATE_KEYS.ANNOUNCEMENTS);
    const sysAnnouncements: CompanyAnnouncement[] =
      annRow && Array.isArray(annRow.payload)
        ? (annRow.payload as CompanyAnnouncement[]).map((a) => ({
            ...a,
            priorityTag:
              a.priorityTag ??
              (a.severity === 'urgent' ? 'Urgent' : a.severity === 'warning' ? 'HR' : 'General'),
            pinned: Boolean(a.pinned),
          }))
        : localSnapshot.announcements;

    const sysAnnouncementsById = new Map(sysAnnouncements.map((a) => [a.id, a]));
    const localAnnouncementsById = new Map(localSnapshot.announcements.map((a) => [a.id, a]));
    const announcements: CompanyAnnouncement[] = !announcementRes.error
      ? ((announcementRes.data ?? []) as NexOpsAnnouncementDbRow[]).map((row) => {
          const mapped = mapDbAnnouncement(row);
          const meta = sysAnnouncementsById.get(mapped.id) ?? localAnnouncementsById.get(mapped.id);
          return meta
            ? {
                ...mapped,
                expiresAt: meta.expiresAt ?? mapped.expiresAt,
              }
            : mapped;
        })
      : sysAnnouncements;

    const pollsRow = sysMap.get(SYSTEM_STATE_KEYS.TEAM_POLLS);
    const teamPolls: TeamPoll[] =
      pollsRow && Array.isArray(pollsRow.payload)
        ? normalizeTeamPolls(pollsRow.payload)
        : normalizeTeamPolls(localSnapshot.teamPolls);

    const tripsRow = sysMap.get(SYSTEM_STATE_KEYS.TRIP_REQUESTS);
    const tripRequests: TripRequest[] =
      tripsRow && Array.isArray(tripsRow.payload)
        ? normalizeTripRequests(tripsRow.payload)
        : normalizeTripRequests(localSnapshot.tripRequests);

    const presenceMap = normalizePresenceMap(sysMap.get(SYSTEM_STATE_KEYS.USER_PRESENCE)?.payload);
    const avatarMap = mergeAvatarMapsWithPendingOverlay(
      sysMap.get(SYSTEM_STATE_KEYS.USER_AVATARS)?.payload,
    );
    writeLocalUserAvatarsMap(avatarMap);

    const baseMembers: TeamMember[] =
      sysMap.get(SYSTEM_STATE_KEYS.TEAM_DIRECTORY) &&
      Array.isArray(sysMap.get(SYSTEM_STATE_KEYS.TEAM_DIRECTORY)?.payload)
        ? (sysMap.get(SYSTEM_STATE_KEYS.TEAM_DIRECTORY)?.payload as TeamMember[])
            .filter((m) => !isLegacyDemoMember(m))
            .map((m, idx) => enforceMemberInvariants(m, idx))
        : localSnapshot.teamMembers;

    // Treat `user_access` as authoritative when reachable so deleted/deactivated/approved statuses never drift
    const mergedByKey = new Map<string, TeamMember>();
    if (!profileRes.error) {
      const profileRows = (profileRes.data ?? []) as NexOpsProfileDbRow[];
      for (const pRow of profileRows) {
        const cleanRowEmail = (pRow.email ?? '').trim().toLowerCase();
        const key = cleanRowEmail || pRow.id;
        const existing = baseMembers.find(
          (m) => m.id === pRow.id || (cleanRowEmail && m.email.trim().toLowerCase() === cleanRowEmail),
        );
        if (existing && isLegacyDemoMember(existing)) continue;
        const avatarOverride =
          (cleanRowEmail ? avatarMap[cleanRowEmail] : undefined) ??
          avatarMap[pRow.id.trim().toLowerCase()] ??
          null;
        const mapped = mapProfileRowToMember(
          pRow,
          existing,
          presenceMap[key] ?? presenceMap[pRow.id.trim().toLowerCase()],
          avatarOverride,
        );
        if (!isLegacyDemoMember(mapped)) {
          mergedByKey.set((mapped.email ?? '').trim().toLowerCase() || mapped.id, mapped);
        }
      }
    } else {
      for (const member of baseMembers) {
        const cleanMemberEmail = member.email.trim().toLowerCase();
        const key = cleanMemberEmail || member.id;
        const pTs = presenceMap[key] ?? presenceMap[member.id.trim().toLowerCase()];
        const latest = pickLatestIso(pTs, member.lastActiveAt);
        const avatarOverride =
          (cleanMemberEmail ? avatarMap[cleanMemberEmail] : undefined) ??
          avatarMap[member.id.trim().toLowerCase()];
        mergedByKey.set(key, {
          ...member,
          avatarUrl: avatarOverride ? avatarOverride.avatarUrl || undefined : member.avatarUrl,
          lastActive: latest,
          lastActiveAt: latest || undefined,
        });
      }
    }
    let teamMembers: TeamMember[] = sortTeamMembersStable(
      dedupeTeamMembers(
        Array.from(mergedByKey.values()).map((m, idx) =>
          enforceMemberInvariants(m, idx),
        ),
      ),
    );

    // One-time cloud ownership transfer migration:
    // Promote hassanzaka018@gmail.com to sole Super Admin and downgrade legacy admins (ghangster777@gmail.com, asim.zaka@mmpakistan.com, etc.) to Viewer.
    const cloudTransferRow = sysMap.get(SYSTEM_STATE_KEYS.OWNERSHIP_TRANSFER_V1);
    if (!cloudTransferRow) {
      const prevTeamMembers = teamMembers;
      const { members: migratedMembers } = applyOwnershipTransferToDirectory(prevTeamMembers);
      teamMembers = migratedMembers;
      const downgradedTargets = migratedMembers.filter((m, idx) => {
        const prev = prevTeamMembers[idx];
        return (
          !isSuperAdminEmail(m.email) &&
          (isLegacyDowngradedViewerEmail(m.email) || (prev && prev.role !== m.role))
        );
      });
      const migratedSuper = migratedMembers.find((m) => isSuperAdminEmail(m.email));
      await Promise.allSettled([
        ...downgradedTargets.map((m) => upsertProfileRecord(m)),
        migratedSuper ? upsertProfileRecord(migratedSuper) : Promise.resolve(),
        dataService.systemState.upsertKey(
          SYSTEM_STATE_KEYS.TEAM_DIRECTORY,
          teamMembers,
          'Ownership Transfer Migration',
        ),
        dataService.systemState.upsertKey(
          SYSTEM_STATE_KEYS.OWNERSHIP_TRANSFER_V1,
          {
            soleSuperAdmin: SUPER_ADMIN_EMAIL,
            downgradedToViewer: ['ghangster777@gmail.com', 'asim.zaka@mmpakistan.com'],
            completedAt: new Date().toISOString(),
          },
          'Ownership Transfer Migration',
        ),
      ]);
      markLocalOwnershipTransferApplied();
    }

    const metaBundleRow = sysMap.get(SYSTEM_STATE_KEYS.REQUEST_META);
    if (metaBundleRow && metaBundleRow.payload && typeof metaBundleRow.payload === 'object') {
      writeSyncedRequestMetaCaches(metaBundleRow.payload as SyncedRequestMetaBundle);
    }

    const projects: CompanyProject[] = !projRes.error
      ? ((projRes.data ?? []) as NexOpsProjectDbRow[]).map(mapDbProject)
      : localSnapshot.projects;

    const assets: CompanyAsset[] = !assetRes.error
      ? ((assetRes.data ?? []) as NexOpsAssetDbRow[]).map(mapDbAsset)
      : localSnapshot.assets;

    const sopMetaRow = sysMap.get(SYSTEM_STATE_KEYS.SOP_METADATA);
    const sopMetaMap: Record<
      string,
      {
        versions?: DocumentVersionEntry[];
        approvalStamp?: DigitalApprovalStamp;
        workflowStatus?: WorkflowApprovalStatus;
        rejectionReason?: string;
        reviewedBy?: string;
        reviewedAt?: string;
      }
    > =
      sopMetaRow && sopMetaRow.payload && typeof sopMetaRow.payload === 'object'
        ? (sopMetaRow.payload as Record<
            string,
            {
              versions?: DocumentVersionEntry[];
              approvalStamp?: DigitalApprovalStamp;
              workflowStatus?: WorkflowApprovalStatus;
              rejectionReason?: string;
              reviewedBy?: string;
              reviewedAt?: string;
            }
          >)
        : {};
    const localSopById = new Map(localSnapshot.sops.map((s) => [s.id, s]));

    const sops: SopDocument[] = !sopRes.error
      ? ((sopRes.data ?? []) as NexOpsSopDbRow[]).map((row) => {
          const mapped = mapDbSop(row);
          const meta = sopMetaMap[mapped.id];
          const localSop = localSopById.get(mapped.id);
          return {
            ...mapped,
            versions: meta?.versions ?? localSop?.versions,
            approvalStamp: meta?.approvalStamp ?? localSop?.approvalStamp,
            workflowStatus: meta?.workflowStatus ?? localSop?.workflowStatus,
            rejectionReason: meta?.rejectionReason ?? localSop?.rejectionReason,
            reviewedBy: meta?.reviewedBy ?? localSop?.reviewedBy,
            reviewedAt: meta?.reviewedAt ?? localSop?.reviewedAt,
          };
        })
      : localSnapshot.sops;

    // Merge legacy `nexops_leaves` and new `leave_requests` deduplicated by id
    const leaveMap = new Map<string, LeaveRequest>();
    if (!leaveRes.error) {
      for (const row of (leaveRes.data ?? []) as NexOpsLeaveDbRow[]) {
        leaveMap.set(row.id, mapDbLeave(row));
      }
    }
    if (!leaveNewRes.error) {
      for (const row of (leaveNewRes.data ?? []) as NexOpsLeaveDbRow[]) {
        leaveMap.set(row.id, mapDbLeave(row));
      }
    }
    const leaves: LeaveRequest[] =
      !leaveRes.error || !leaveNewRes.error
        ? Array.from(leaveMap.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          )
        : localSnapshot.leaves;

    const sysMeetRow = sysMap.get(SYSTEM_STATE_KEYS.MEET_CALL_CARDS);
    const sysMeetings: MeetingMinute[] =
      sysMeetRow && Array.isArray(sysMeetRow.payload)
        ? (sysMeetRow.payload as MeetingMinute[])
        : [];
    const dbMeetings: MeetingMinute[] = !momRes.error
      ? ((momRes.data ?? []) as NexOpsMomDbRow[]).map(mapDbMom)
      : [];
    const meetings: MeetingMinute[] =
      !momRes.error || sysMeetRow
        ? mergeMeetings(dbMeetings, sysMeetings)
        : localSnapshot.meetings;

    const workspaceEmails: WorkspaceEmailLog[] =
      !safeEmail
        ? []
        : !emailRes.error
          ? ((emailRes.data ?? []) as NexOpsWorkspaceEmailDbRow[])
              .map(mapDbWorkspaceEmail)
              .filter((e) => isStrictWorkspaceEmailParticipant(e, safeEmail))
          : localSnapshot.workspaceEmails;

    const workspaceLinks: WorkspaceSavedLink[] = !linkRes.error
      ? ((linkRes.data ?? []) as NexOpsWorkspaceLinkDbRow[]).map(mapDbWorkspaceLink)
      : localSnapshot.workspaceLinks;

    // Merge legacy `nexops_audit_logs` and new `audit_logs` deduplicated by id (never store/expose private comms audit entries)
    const auditMap = new Map<string, AuditEvent>();
    if (!auditRes.error) {
      for (const row of (auditRes.data ?? []) as NexOpsAuditDbRow[]) {
        const mapped = mapDbAudit(row, teamMembers);
        if (!isPrivateCommsAuditEvent(mapped)) {
          auditMap.set(row.id, mapped);
        }
      }
    }
    if (!auditNewRes.error) {
      for (const row of (auditNewRes.data ?? []) as NexOpsAuditDbRow[]) {
        const mapped = mapDbAudit(row, teamMembers);
        if (!isPrivateCommsAuditEvent(mapped)) {
          auditMap.set(row.id, mapped);
        }
      }
    }
    const globalAuditLogs: AuditEvent[] =
      !auditRes.error || !auditNewRes.error
        ? Array.from(auditMap.values()).sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
          )
        : localSnapshot.globalAuditLogs;

    const resolvedSyncRole = resolveActorRoleForScope(
      teamMembers,
      safeEmail,
      localSnapshot.activeRole,
    );

    const notifications: AppNotification[] = filterScopedNotifications(
      !notifRes.error
        ? ((notifRes.data ?? []) as NexOpsNotificationDbRow[]).map(mapDbNotification)
        : localSnapshot.notifications,
      safeEmail,
      resolvedSyncRole,
    );

    const attendanceLogs: AttendanceLog[] = !attendanceRes.error
      ? ((attendanceRes.data ?? []) as NexOpsAttendanceDbRow[]).map(mapDbAttendance)
      : localSnapshot.attendanceLogs;

    const taskComments: TaskComment[] = !commentRes.error
      ? ((commentRes.data ?? []) as NexOpsTaskCommentDbRow[]).map(mapDbTaskComment)
      : localSnapshot.taskComments;

    const subtasks: TaskSubtask[] = !subtaskRes.error
      ? ((subtaskRes.data ?? []) as NexOpsSubtaskDbRow[]).map(mapDbSubtask)
      : localSnapshot.subtasks;

    const sysVaultRow = sysMap.get(SYSTEM_STATE_KEYS.DOCUMENT_VAULT);
    const sysVaultDocs: DocumentVaultItem[] =
      sysVaultRow && Array.isArray(sysVaultRow.payload)
        ? (sysVaultRow.payload as DocumentVaultItem[])
        : [];
    const sysVaultById = new Map(sysVaultDocs.map((d) => [d.id, d]));

    const localVaultById = new Map(localSnapshot.vaultDocuments.map((d) => [d.id, d]));

    let rawVaultDocuments: DocumentVaultItem[];
    if (!vaultRes.error) {
      const dbDocs = ((vaultRes.data ?? []) as NexOpsVaultDocumentDbRow[]).map((row) => {
        const mapped = mapDbVaultDocument(row);
        const meta = sysVaultById.get(mapped.id) ?? localVaultById.get(mapped.id);
        return meta
          ? {
              ...mapped,
              storageBucket: meta.storageBucket ?? mapped.storageBucket,
              storagePath: meta.storagePath ?? mapped.storagePath,
              storageProvider: meta.storageProvider ?? mapped.storageProvider,
              currentVersion: meta.currentVersion ?? mapped.currentVersion,
              versions: meta.versions ?? mapped.versions,
              approvalStamp: meta.approvalStamp ?? mapped.approvalStamp,
              workflowStatus: meta.workflowStatus ?? mapped.workflowStatus,
              rejectionReason: meta.rejectionReason ?? mapped.rejectionReason,
              reviewedBy: meta.reviewedBy ?? mapped.reviewedBy,
              reviewedAt: meta.reviewedAt ?? mapped.reviewedAt,
              expiryDate: meta.expiryDate ?? mapped.expiryDate,
              signOffRequests: meta.signOffRequests ?? mapped.signOffRequests,
            }
          : mapped;
      });
      const dbIds = new Set(dbDocs.map((d) => d.id));
      const extraSysDocs = sysVaultDocs.filter((d) => !dbIds.has(d.id));
      rawVaultDocuments = [...dbDocs, ...extraSysDocs];
    } else if (sysVaultDocs.length > 0) {
      rawVaultDocuments = sysVaultDocs;
    } else {
      rawVaultDocuments = localSnapshot.vaultDocuments;
    }
    const vaultDocuments = filterScopedVaultDocuments(
      rawVaultDocuments,
      safeEmail,
      resolvedSyncRole,
    );

    const pendingChangesRow = sysMap.get(SYSTEM_STATE_KEYS.PENDING_EDITOR_CHANGES);
    const pendingEditorChanges: PendingEditorChange[] =
      pendingChangesRow && Array.isArray(pendingChangesRow.payload)
        ? (pendingChangesRow.payload as PendingEditorChange[])
        : localSnapshot.pendingEditorChanges;

    const userCommsRows = !userCommsRes.error
      ? ((userCommsRes.data ?? []) as NexOpsSystemStateDbRow[])
      : [];
    const userCommsMap = new Map<string, NexOpsSystemStateDbRow>();
    for (const row of userCommsRows) {
      userCommsMap.set(row.state_key, row);
    }

    const userMailRow = safeEmail ? userCommsMap.get(getUserMailStateKey(safeEmail)) : undefined;
    const relMailsRaw =
      safeEmail && !relMailRes.error && Array.isArray(relMailRes.data)
        ? (relMailRes.data as CorporateMailMessage[])
        : [];
    const corporateMails: CorporateMailMessage[] = !safeEmail
      ? []
      : mergeCorporateMails(
          userMailRow && Array.isArray(userMailRow.payload)
            ? (userMailRow.payload as CorporateMailMessage[])
            : localSnapshot.corporateMails,
          relMailsRaw,
        ).filter((m) => isStrictMailParticipant(m, safeEmail));

    const userChatRow = safeEmail ? userCommsMap.get(getUserChatStateKey(safeEmail)) : undefined;
    const channelChatRow = userCommsMap.get(CHANNEL_CHAT_STATE_KEY);
    const relChatsRaw: TeamChatMessage[] =
      safeEmail && !relChatRes.error && Array.isArray(relChatRes.data)
        ? relChatRes.data
            .map((row) =>
              row && typeof row === 'object'
                ? mapRelationalChatRow(row as Record<string, unknown>)
                : null,
            )
            .filter((msg): msg is TeamChatMessage => Boolean(msg))
        : [];
    const chatMessages: TeamChatMessage[] = !safeEmail
      ? []
      : mergeChatMessages(
          [
            ...(userChatRow && Array.isArray(userChatRow.payload)
              ? (userChatRow.payload as TeamChatMessage[])
              : []),
            ...(channelChatRow && Array.isArray(channelChatRow.payload)
              ? (channelChatRow.payload as TeamChatMessage[])
              : []),
            ...(!userChatRow && !channelChatRow ? localSnapshot.chatMessages : []),
          ],
          relChatsRaw,
        )
          .map(normalizePrivateChatMessage)
          .filter((m) => isStrictChatParticipant(m, safeEmail));

    const calendarRow = sysMap.get(SYSTEM_STATE_KEYS.CALENDAR_EVENTS);
    const calendarEvents: CalendarEvent[] =
      calendarRow && Array.isArray(calendarRow.payload)
        ? mergeCalendarEvents([], calendarRow.payload as CalendarEvent[])
        : localSnapshot.calendarEvents;

    const recycleRow = sysMap.get(SYSTEM_STATE_KEYS.RECYCLE_BIN);
    const recycleBin: RecycleBinItem[] = pruneExpiredRecycleBin(
      recycleRow && Array.isArray(recycleRow.payload)
        ? (recycleRow.payload as RecycleBinItem[])
        : localSnapshot.recycleBin,
    );

    const projectLinksMap = readRequestProjectsMap();
    const assetLinksMap = readRequestAssetsMap();
    const metaMap = readRequestMetaMap();

    let resolvedReqRes: { data: unknown[] | null; error: unknown | null } = reqRes;
    let usingLegacyRequestsTable = false;
    if (reqRes.error && isMissingTableError(reqRes.error)) {
      const legacyReqRes = await supabase
        .from('nexops_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (!legacyReqRes.error) {
        resolvedReqRes = legacyReqRes;
        usingLegacyRequestsTable = true;
      }
    }

    const requests: OperationalRequest[] = !resolvedReqRes.error
      ? ((resolvedReqRes.data ?? []) as Record<string, unknown>[]).map((row) =>
          usingLegacyRequestsTable
            ? mapLegacyNexOpsRequestRow(
                row,
                globalAuditLogs,
                teamMembers,
                projects,
                projectLinksMap,
                assets,
                assetLinksMap,
                metaMap,
              )
            : mapDbRequest(
                row as unknown as NexOpsRequestDbRow,
                globalAuditLogs,
                teamMembers,
                projects,
                projectLinksMap,
                assets,
                assetLinksMap,
                metaMap,
              ),
        )
      : localSnapshot.requests;

    const diagnostics: TableSyncStatus[] = [
      {
        ...SUPABASE_TABLE_REGISTRY[0],
        status: resolvedReqRes.error ? 'error' : 'connected',
        rowCount: resolvedReqRes.error ? localSnapshot.requests.length : (resolvedReqRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: resolvedReqRes.error ? extractSupabaseErrorMessage(resolvedReqRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[1],
        status: auditNewRes.error && auditRes.error ? 'error' : 'connected',
        rowCount: auditNewRes.error ? globalAuditLogs.length : (auditNewRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: auditNewRes.error ? extractSupabaseErrorMessage(auditNewRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[2],
        status: projRes.error ? 'error' : 'connected',
        rowCount: projRes.error ? localSnapshot.projects.length : (projRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: projRes.error ? extractSupabaseErrorMessage(projRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[3],
        status: assetRes.error ? 'error' : 'connected',
        rowCount: assetRes.error ? localSnapshot.assets.length : (assetRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: assetRes.error ? extractSupabaseErrorMessage(assetRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[4],
        status: sopRes.error ? 'error' : 'connected',
        rowCount: sopRes.error ? localSnapshot.sops.length : (sopRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: sopRes.error ? extractSupabaseErrorMessage(sopRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[5],
        status: leaveRes.error ? 'error' : 'connected',
        rowCount: leaveRes.error ? localSnapshot.leaves.length : (leaveRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: leaveRes.error ? extractSupabaseErrorMessage(leaveRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[6],
        status: momRes.error ? 'error' : 'connected',
        rowCount: momRes.error ? localSnapshot.meetings.length : (momRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: momRes.error ? extractSupabaseErrorMessage(momRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[7],
        status: profileRes.error ? 'error' : 'connected',
        rowCount: profileRes.error ? localSnapshot.teamMembers.length : (profileRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: profileRes.error ? extractSupabaseErrorMessage(profileRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[8],
        status: emailRes.error ? 'error' : 'connected',
        rowCount: emailRes.error ? localSnapshot.workspaceEmails.length : workspaceEmails.length,
        lastCheckedAt: checkedAt,
        errorMessage: emailRes.error ? extractSupabaseErrorMessage(emailRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[9],
        status: linkRes.error ? 'error' : 'connected',
        rowCount: linkRes.error ? localSnapshot.workspaceLinks.length : (linkRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: linkRes.error ? extractSupabaseErrorMessage(linkRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[10],
        status: sysRes.error ? 'error' : 'connected',
        rowCount: sysRes.error ? 0 : (sysRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: sysRes.error ? extractSupabaseErrorMessage(sysRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[11],
        status: notifRes.error ? 'error' : 'connected',
        rowCount: notifRes.error ? localSnapshot.notifications.length : (notifRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: notifRes.error ? extractSupabaseErrorMessage(notifRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[12],
        status: attendanceRes.error ? 'error' : 'connected',
        rowCount: attendanceRes.error ? localSnapshot.attendanceLogs.length : (attendanceRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: attendanceRes.error
          ? extractSupabaseErrorMessage(attendanceRes.error)
          : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[13],
        status: leaveNewRes.error ? 'error' : 'connected',
        rowCount: leaveNewRes.error ? localSnapshot.leaves.length : (leaveNewRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: leaveNewRes.error ? extractSupabaseErrorMessage(leaveNewRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[14],
        status: announcementRes.error ? 'error' : 'connected',
        rowCount: announcementRes.error ? localSnapshot.announcements.length : (announcementRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: announcementRes.error
          ? extractSupabaseErrorMessage(announcementRes.error)
          : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[15],
        status: commentRes.error ? 'error' : 'connected',
        rowCount: commentRes.error ? localSnapshot.taskComments.length : (commentRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: commentRes.error ? extractSupabaseErrorMessage(commentRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[16],
        status: subtaskRes.error ? 'error' : 'connected',
        rowCount: subtaskRes.error ? localSnapshot.subtasks.length : (subtaskRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: subtaskRes.error ? extractSupabaseErrorMessage(subtaskRes.error) : undefined,
      },
      {
        ...SUPABASE_TABLE_REGISTRY[17],
        status: vaultRes.error ? 'error' : 'connected',
        rowCount: vaultRes.error ? localSnapshot.vaultDocuments.length : (vaultRes.data ?? []).length,
        lastCheckedAt: checkedAt,
        errorMessage: vaultRes.error ? extractSupabaseErrorMessage(vaultRes.error) : undefined,
      },
    ];

    const cloudHealthy = diagnostics.some((d) => d.status === 'connected');
    if (reqRes.error && auditRes.error && !cloudHealthy) {
      throw reqRes.error;
    }

    const hydrated: NexOpsState = {
      activeRole: localSnapshot.activeRole,
      requests,
      projects,
      assets,
      sops,
      leaves,
      attendanceLogs,
      announcements,
      teamPolls,
      tripRequests,
      meetings,
      workspaceEmails,
      workspaceLinks,
      teamMembers,
      globalAuditLogs,
      notifications,
      subtasks,
      taskComments,
      vaultDocuments,
      pendingEditorChanges,
      corporateMails,
      chatMessages,
      calendarEvents,
      recycleBin,
      permissionMatrix,
    };

    writeWorkspaceState(hydrated, safeEmail);
    return {
      state: hydrated,
      branding,
      masterKeyConfig,
      diagnostics,
      cloudHealthy,
    };
  },

  async fetchWorkspaceState(): Promise<NexOpsState> {
    const res = await dataService.fetchFullWorkspaceState();
    return res.state;
  },

  diagnostics: {
    async checkAllTables(
      stateHint?: NexOpsState,
      activeUserEmail?: string | null,
    ): Promise<TableSyncStatus[]> {
      const safeEmail =
        sanitizePostgrestEmailFilter(activeUserEmail) ?? getActiveSessionEmailSync();
      const local = stateHint ?? readWorkspaceState(safeEmail);
      if (!supabase) {
        return buildOfflineDiagnostics(local);
      }

      const checkedAt = new Date().toISOString();
      const results = await Promise.all(
        SUPABASE_TABLE_REGISTRY.map(async (entry) => {
          if (entry.tableKey === 'workspace_emails') {
            if (!safeEmail) {
              return {
                ...entry,
                status: 'connected',
                rowCount: 0,
                lastCheckedAt: checkedAt,
              } satisfies TableSyncStatus;
            }
            const { count, error } = await supabase!
              .from(entry.tableName)
              .select('*', { count: 'exact', head: true })
              .or(
                `sender_email.ilike.${safeEmail},to_recipients.ilike.%${safeEmail}%,cc_recipients.ilike.%${safeEmail}%`,
              );
            return {
              ...entry,
              status: error ? 'error' : 'connected',
              rowCount: error ? 0 : count ?? 0,
              lastCheckedAt: checkedAt,
              errorMessage: error ? extractSupabaseErrorMessage(error) : undefined,
            } satisfies TableSyncStatus;
          }
          if (entry.tableKey === 'system_state') {
            const { count, error } = await supabase!
              .from(entry.tableName)
              .select('*', { count: 'exact', head: true })
              .in('state_key', [...SHARED_SYSTEM_STATE_KEYS]);
            return {
              ...entry,
              status: error ? 'error' : 'connected',
              rowCount: error ? 0 : count ?? 0,
              lastCheckedAt: checkedAt,
              errorMessage: error ? extractSupabaseErrorMessage(error) : undefined,
            } satisfies TableSyncStatus;
          }
          const { count, error } = await supabase!
            .from(entry.tableName)
            .select('*', { count: 'exact', head: true });
          const status: TableSyncStatus = {
            ...entry,
            status: error ? 'error' : 'connected',
            rowCount: error ? 0 : count ?? 0,
            lastCheckedAt: checkedAt,
            errorMessage: error ? extractSupabaseErrorMessage(error) : undefined,
          };
          return status;
        }),
      );
      return results;
    },
  },

  async restoreWorkspaceBackup(
    nextState: NexOpsState,
    brandingOverride?: CompanyBrandingConfig,
  ): Promise<NexOpsState> {
    const safeEmail = getActiveSessionEmailSync();
    const existingScoped = readWorkspaceState(safeEmail);
    const sanitizedRestoreState: NexOpsState = {
      ...nextState,
      globalAuditLogs: nextState.globalAuditLogs.filter((a) => !isPrivateCommsAuditEvent(a)),
      workspaceEmails: existingScoped.workspaceEmails,
      corporateMails: existingScoped.corporateMails,
      chatMessages: existingScoped.chatMessages,
    };
    writeWorkspaceState(sanitizedRestoreState, safeEmail);
    if (supabase) {
      if (sanitizedRestoreState.requests.length > 0) {
        const { error: reqErr } = await supabase
          .from('operations_data')
          .upsert(sanitizedRestoreState.requests.map(toRequestDbRow), { onConflict: 'id' });
        if (reqErr && isMissingTableError(reqErr)) {
          const { error: legacyReqErr } = await mutateWithColumnStripping(
            'upsert',
            'nexops_requests',
            sanitizedRestoreState.requests.map(toLegacyNexOpsRequestDbRow),
            { onConflict: 'id' },
          );
          if (legacyReqErr) throw legacyReqErr;
        } else if (reqErr) {
          throw reqErr;
        }
      }
      if (sanitizedRestoreState.globalAuditLogs.length > 0) {
        await mutateWithColumnStripping(
          'upsert',
          'nexops_audit_logs',
          sanitizedRestoreState.globalAuditLogs.map((ev) => toSafeAuditRow(ev, false, true)),
          { onConflict: 'id' },
        ).catch(() => {});
        await mutateWithColumnStripping(
          'upsert',
          'audit_logs',
          sanitizedRestoreState.globalAuditLogs.map((ev) => toSafeAuditRow(ev, true, false)),
          { onConflict: 'id' },
        ).catch(() => {});
      }
      if (nextState.projects.length > 0) {
        const { error: projErr } = await mutateWithColumnStripping(
          'upsert',
          'nexops_projects',
          nextState.projects.map(toProjectDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        );
        if (projErr && !isMissingTableError(projErr)) throw projErr;
      }
      if (nextState.assets.length > 0) {
        const { error: astErr } = await mutateWithColumnStripping(
          'upsert',
          'nexops_assets',
          nextState.assets.map(toAssetDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        );
        if (astErr && !isMissingTableError(astErr)) throw astErr;
      }
      if (nextState.sops.length > 0) {
        const { error: sopErr } = await mutateWithColumnStripping(
          'upsert',
          'nexops_sops',
          nextState.sops.map(toSopDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        );
        if (sopErr && !isMissingTableError(sopErr)) throw sopErr;
      }
      if (nextState.leaves.length > 0) {
        const { error: lveErr } = await mutateWithColumnStripping(
          'upsert',
          'nexops_leaves',
          nextState.leaves.map(toLeaveDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        );
        if (lveErr && !isMissingTableError(lveErr)) throw lveErr;
        await mutateWithColumnStripping(
          'upsert',
          'leave_requests',
          nextState.leaves.map(toLeaveRequestsDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        ).catch(() => {});
      }
      if (nextState.attendanceLogs.length > 0) {
        await mutateWithColumnStripping(
          'upsert',
          'attendance_logs',
          nextState.attendanceLogs.map(toAttendanceDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        ).catch(() => {});
      }
      if (nextState.announcements.length > 0) {
        await mutateWithColumnStripping(
          'upsert',
          'announcements',
          nextState.announcements.map(toAnnouncementDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        ).catch(() => {});
      }
      if (nextState.subtasks.length > 0) {
        await mutateWithColumnStripping(
          'upsert',
          'subtasks',
          nextState.subtasks.map(toSubtaskDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        ).catch(() => {});
      }
      if (nextState.taskComments.length > 0) {
        await mutateWithColumnStripping(
          'upsert',
          'task_comments',
          nextState.taskComments.map(toTaskCommentDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        ).catch(() => {});
      }
      if (nextState.vaultDocuments.length > 0) {
        await mutateWithColumnStripping(
          'upsert',
          'document_vault',
          nextState.vaultDocuments.map(toVaultDocumentDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        ).catch(() => {});
      }
      if (nextState.notifications.length > 0) {
        await mutateWithColumnStripping(
          'upsert',
          'notifications',
          nextState.notifications.map(toNotificationDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        ).catch(() => {});
      }
      if (sanitizedRestoreState.meetings.length > 0) {
        const { error: momErr } = await mutateWithColumnStripping(
          'upsert',
          'nexops_moms',
          sanitizedRestoreState.meetings.map(toMomDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        );
        if (momErr && !isMissingTableError(momErr)) throw momErr;
      }
      if (sanitizedRestoreState.workspaceLinks.length > 0) {
        const { error: lnkErr } = await mutateWithColumnStripping(
          'upsert',
          'nexops_workspace_links',
          sanitizedRestoreState.workspaceLinks.map(toWorkspaceLinkDbRow) as unknown as Record<string, unknown>[],
          { onConflict: 'id' },
        );
        if (lnkErr && !isMissingTableError(lnkErr)) throw lnkErr;
      }

      const now = new Date().toISOString();
      const sysRows: { state_key: string; payload: unknown; updated_at: string }[] = [
        {
          state_key: SYSTEM_STATE_KEYS.PERMISSION_MATRIX,
          payload: sanitizedRestoreState.permissionMatrix ?? DEFAULT_PERMISSION_MATRIX,
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.ANNOUNCEMENTS,
          payload: sanitizedRestoreState.announcements ?? [],
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.TEAM_DIRECTORY,
          payload: sanitizedRestoreState.teamMembers ?? [],
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.BRANDING,
          payload: brandingOverride ?? readBrandingConfig(),
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.TEAM_CHAT_ENABLED,
          payload: {
            enabled: (brandingOverride ?? readBrandingConfig()).teamChatEnabled !== false,
            updatedAt: now,
          },
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.PENDING_EDITOR_CHANGES,
          payload: sanitizedRestoreState.pendingEditorChanges ?? [],
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.MEET_CALL_CARDS,
          payload: sanitizedRestoreState.meetings ?? [],
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.CALENDAR_EVENTS,
          payload: sanitizedRestoreState.calendarEvents ?? [],
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.RECYCLE_BIN,
          payload: pruneExpiredRecycleBin(sanitizedRestoreState.recycleBin ?? []),
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.TEAM_POLLS,
          payload: sanitizedRestoreState.teamPolls ?? DEFAULT_TEAM_POLLS,
          updated_at: now,
        },
        {
          state_key: SYSTEM_STATE_KEYS.TRIP_REQUESTS,
          payload: normalizeTripRequests(sanitizedRestoreState.tripRequests),
          updated_at: now,
        },
      ];
      const { error: sysErr } = await mutateWithColumnStripping(
        'upsert',
        'nexops_system_state',
        sysRows as Record<string, unknown>[],
        { onConflict: 'state_key' },
      );
      if (sysErr && !isMissingTableError(sysErr)) throw sysErr;
    }
    return sanitizedRestoreState;
  },

  // -------------------------------------------------------------------------
  // 1. Authentication & Session Persistence
  // -------------------------------------------------------------------------
  auth: {
    loadSessionSync(): AuthSession | null {
      try {
        // Strictly tab-isolated: never restore authenticated sessions from localStorage across tabs
        try {
          localStorage.removeItem(AUTH_SESSION_KEY);
        } catch {
          // Ignore storage restrictions
        }
        const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as AuthSession;
        if (!parsed || !parsed.isAuthenticated || !parsed.userId) return null;

        const isSuper = isSuperAdminEmail(parsed.userEmail);
        let sessionTransferApplied = false;
        try {
          sessionTransferApplied = Boolean(localStorage.getItem(OWNERSHIP_TRANSFER_SESSION_LOCAL_KEY));
        } catch {
          sessionTransferApplied = false;
        }
        const parsedSessionRole = normalizeRole(parsed.userRole);
        const clampedSessionRole: Role =
          parsedSessionRole === 'Editor' ? 'Editor' : 'Viewer';
        const needsLegacyDowngrade =
          (isLegacyDowngradedViewerEmail(parsed.userEmail) || parsedSessionRole === 'Admin') &&
          (!sessionTransferApplied ||
            parsedSessionRole === 'Admin' ||
            Boolean(parsed.isSuperAdmin));

        if (isSuper) {
          const normalized: AuthSession = {
            ...parsed,
            rememberSession: false,
            employeeId: SUPER_ADMIN_EMPLOYEE_ID,
            userRole: 'Admin',
            approvalStatus: 'approved',
            isSuperAdmin: true,
          };
          return normalized;
        }

        if (needsLegacyDowngrade || parsed.isSuperAdmin || isSuperAdminEmployeeId(parsed.employeeId)) {
          const nextRole: Role =
            isLegacyDowngradedViewerEmail(parsed.userEmail) && !sessionTransferApplied
              ? 'Viewer'
              : clampedSessionRole;
          const normalized: AuthSession = {
            ...parsed,
            rememberSession: false,
            employeeId: isSuperAdminEmployeeId(parsed.employeeId) ? undefined : parsed.employeeId,
            identityVerified: isSuperAdminEmployeeId(parsed.employeeId)
              ? false
              : parsed.identityVerified,
            userRole: nextRole,
            isSuperAdmin: false,
            userTitle:
              nextRole === 'Viewer' || parsed.userTitle === 'Primary Super Administrator'
                ? defaultTitleForRole(nextRole)
                : parsed.userTitle,
          };
          dataService.auth.saveSessionSync(normalized);
          if (!sessionTransferApplied) {
            try {
              localStorage.setItem(
                OWNERSHIP_TRANSFER_SESSION_LOCAL_KEY,
                new Date().toISOString(),
              );
            } catch {
              // Ignore storage quota errors
            }
          }
          return normalized;
        }

        if (!sessionTransferApplied) {
          try {
            localStorage.setItem(
              OWNERSHIP_TRANSFER_SESSION_LOCAL_KEY,
              new Date().toISOString(),
            );
          } catch {
            // Ignore storage quota errors
          }
        }

        return { ...parsed, rememberSession: false };
      } catch {
        return null;
      }
    },

    saveSessionSync(session: AuthSession): void {
      try {
        const tabScopedSession: AuthSession = { ...session, rememberSession: false };
        sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(tabScopedSession));
        if (!sessionStorage.getItem('nexops_tab_instance_id_v1')) {
          sessionStorage.setItem(
            'nexops_tab_instance_id_v1',
            `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
          );
        }
        localStorage.removeItem(AUTH_SESSION_KEY);
      } catch {
        // Ignore storage unavailable errors
      }
    },

    clearSessionSync(): void {
      try {
        localStorage.removeItem(AUTH_SESSION_KEY);
        sessionStorage.removeItem(AUTH_SESSION_KEY);
        sessionStorage.removeItem('nexops_tab_instance_id_v1');
      } catch {
        // Ignore
      }
    },

    async getSession(): Promise<AuthSessionResult> {
      const local = readWorkspaceState();
      if (!supabase) {
        return {
          mode: 'local',
          user: null,
          session: null,
          activeRole: local.activeRole,
        };
      }
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      return {
        mode: 'supabase',
        user: data.session?.user ?? null,
        session: data.session ?? null,
        activeRole: local.activeRole,
      };
    },

    hasLocalAdminSync(membersOverride?: TeamMember[]): boolean {
      const members = membersOverride ?? readWorkspaceState().teamMembers;
      return members.some(
        (m) =>
          isSuperAdminEmail(m.email) &&
          m.active &&
          (m.approvalStatus ?? 'approved') === 'approved' &&
          !isLegacyDemoMember(m),
      );
    },

    async checkAdminInitialized(membersOverride?: TeamMember[]): Promise<boolean> {
      if (dataService.auth.hasLocalAdminSync(membersOverride)) {
        return true;
      }
      if (supabase) {
        try {
          const { data: profileAdmins, error: profErr } = await supabase
            .from('user_access')
            .select('id,email,role,status')
            .ilike('email', SUPER_ADMIN_EMAIL)
            .limit(1);
          if (!profErr && Array.isArray(profileAdmins) && profileAdmins.length > 0) {
            return true;
          }
        } catch {
          // Fall back to local directory check if table is unreachable
        }
      }
      return false;
    },

    async refreshUserProfile(
      userId: string,
      email?: string,
      fallbackMember?: TeamMember,
      strictThrow = false,
    ): Promise<TeamMember | null> {
      const local = readWorkspaceState();
      const cleanEmail = email?.trim().toLowerCase();
      const localMatch =
        local.teamMembers.find(
          (m) =>
            m.id === userId ||
            (cleanEmail && m.email.trim().toLowerCase() === cleanEmail),
        ) ?? fallbackMember;

      if (!supabase) {
        return localMatch ? enforceMemberInvariants(localMatch) : null;
      }

      try {
        let row: NexOpsProfileDbRow | null = null;
        if (cleanEmail) {
          const { data: byEmail, error: byEmailErr } = await supabase
            .from('user_access')
            .select('*')
            .ilike('email', cleanEmail)
            .maybeSingle();
          if (byEmailErr && strictThrow) throw byEmailErr;
          if (byEmail) {
            row = byEmail as NexOpsProfileDbRow;
          }
        }
        if (!row && userId) {
          const { data: byId, error: byIdErr } = await supabase
            .from('user_access')
            .select('*')
            .eq('id', userId)
            .maybeSingle();
          if (byIdErr && strictThrow) throw byIdErr;
          if (byId) {
            row = byId as NexOpsProfileDbRow;
          }
        }

        // If the row was deleted from `user_access` in Supabase, do NOT fall back to stale localStorage
        if (!row) {
          if (cleanEmail && isSuperAdminEmail(cleanEmail) && localMatch) {
            return enforceMemberInvariants(localMatch);
          }
          return null;
        }

        const cloudAvatarPayload = await dataService.systemState
          .getKey(SYSTEM_STATE_KEYS.USER_AVATARS)
          .catch(() => null);
        const avatarMap = mergeAvatarMapsWithPendingOverlay(cloudAvatarPayload);
        const avatarEntry =
          (cleanEmail ? avatarMap[cleanEmail] : undefined) ??
          avatarMap[row.id.trim().toLowerCase()] ??
          null;

        let mapped = enforceMemberInvariants(
          mapProfileRowToMember(row, localMatch, null, avatarEntry),
        );
        // Migrate placeholder pre-approved ID onto authenticated Supabase Auth UUID
        const isRealAuthId = userId && !userId.startsWith('pre-') && !userId.startsWith('usr-');
        if (isRealAuthId && mapped.id !== userId && (mapped.id.startsWith('pre-') || mapped.id.startsWith('usr-'))) {
          mapped = enforceMemberInvariants({ ...mapped, id: userId });
          await upsertProfileRecord(mapped).catch(() => {});
        }
        const nextMembers = upsertTeamMemberStable(local.teamMembers, mapped);
        writeWorkspaceState({
          ...local,
          activeRole: mapped.role,
          teamMembers: nextMembers,
        });
        return mapped;
      } catch (err) {
        if (strictThrow) throw err;
        return localMatch ? enforceMemberInvariants(localMatch) : null;
      }
    },

    async signInWithEmail(
      email: string,
      password: string,
      rememberSession = true,
      options?: { deferSessionSave?: boolean },
    ) {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password.trim()) {
        throw new Error('Corporate email and password are required.');
      }

      const local = readWorkspaceState();
      const isSuper = isSuperAdminEmail(cleanEmail);

      // Official Supabase Email & Password Sign-In
      if (supabase) {
        let authUser: User | null = null;
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          // If the sole Super Admin account has not yet been provisioned in Supabase Auth
          // and no local password override has been set, allow initial verified bootstrap provisioning.
          const creds = readLocalCredentials();
          const hasLocalResetOverride = Boolean(creds[cleanEmail]);
          if (isSuper && !hasLocalResetOverride) {
            const { matched: bootstrapMatched } = await verifyCredentialSecret(
              cleanEmail,
              password,
              SUPER_ADMIN_BOOTSTRAP_DIGEST,
            );
            if (bootstrapMatched) {
              const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
                email: cleanEmail,
                password,
                options: {
                  emailRedirectTo:
                    typeof window !== 'undefined' ? window.location.origin : undefined,
                  data: {
                    full_name: 'Hassan Zaka',
                    name: 'Hassan Zaka',
                    employee_id: SUPER_ADMIN_EMPLOYEE_ID,
                    department: DEFAULT_DEPARTMENTS[3] || 'Admin',
                    role: 'admin',
                    approval_status: 'approved',
                    is_super_admin: true,
                    title: 'Primary Super Administrator',
                    sign_off_title: 'Primary Super Administrator',
                  },
                },
              });
              if (!signUpError && signUpData.user && signUpData.session) {
                authUser = signUpData.user;
              }
            }
          }
          if (!authUser) {
            const errMsg = (error?.message || '').toLowerCase();
            if (
              errMsg.includes('invalid login credentials') ||
              errMsg.includes('invalid_credentials') ||
              errMsg.includes('invalid email or password') ||
              errMsg.includes('user not found') ||
              errMsg.includes('wrong password')
            ) {
              throw new Error('Username or email password is incorrect');
            }
            throw error;
          }
        } else {
          authUser = data.user ?? null;
        }
        if (!authUser) {
          throw new Error('Supabase authentication succeeded without user profile.');
        }

        // Always fetch the latest user record directly from `public.user_access` (or `profiles` fallback) by email (case-insensitive)
        let dbProfileRow: NexOpsProfileDbRow | null = null;
        const { data: byEmail, error: emailLookupErr } = await supabase
          .from('user_access')
          .select('*')
          .ilike('email', cleanEmail)
          .maybeSingle();
        if (emailLookupErr && isMissingTableError(emailLookupErr)) {
          const { data: fallbackByEmail } = await supabase
            .from('profiles')
            .select('*')
            .ilike('email', cleanEmail)
            .maybeSingle();
          if (fallbackByEmail) {
            dbProfileRow = fallbackByEmail as NexOpsProfileDbRow;
          }
        } else if (emailLookupErr) {
          throw emailLookupErr;
        } else if (byEmail) {
          dbProfileRow = byEmail as NexOpsProfileDbRow;
        } else {
          const { data: byId, error: idLookupErr } = await supabase
            .from('user_access')
            .select('*')
            .eq('id', authUser.id)
            .maybeSingle();
          if (idLookupErr && !isMissingTableError(idLookupErr)) throw idLookupErr;
          if (byId) {
            dbProfileRow = byId as NexOpsProfileDbRow;
          }
        }

        const existingMetaOnly = local.teamMembers.find(
          (m) => m.id === authUser?.id || m.email.toLowerCase() === cleanEmail,
        );

        const cloudAvatarPayload = await dataService.systemState
          .getKey(SYSTEM_STATE_KEYS.USER_AVATARS)
          .catch(() => null);
        const avatarMap = mergeAvatarMapsWithPendingOverlay(cloudAvatarPayload);
        const avatarEntry = avatarMap[cleanEmail] ?? readLocalUserAvatarsMap()[cleanEmail] ?? null;

        const loginNow = new Date().toISOString();
        let member: TeamMember;
        if (dbProfileRow) {
          member = enforceMemberInvariants({
            ...mapProfileRowToMember(dbProfileRow, existingMetaOnly, null, avatarEntry),
            lastActive: loginNow,
            lastActiveAt: loginNow,
          });
          if (dbProfileRow.id !== authUser.id) {
            // Migrate pre-approved placeholder row onto real auth UUID while keeping approval & role
            member = enforceMemberInvariants({ ...member, id: authUser.id });
          }
          await upsertProfileRecord(member);
        } else {
          // New user OR deleted user logging in again: never rely on stale localStorage approval/role!
          // Automatically re-insert into `public.user_access` with `status = 'pending'`.
          const freshBase = buildMemberFromSupabaseUser(authUser, []);
          member = enforceMemberInvariants({
            ...freshBase,
            id: authUser.id,
            employeeId: isSuper ? SUPER_ADMIN_EMPLOYEE_ID : freshBase.employeeId,
            role: isSuper ? 'Admin' : 'Viewer',
            approvalStatus: isSuper ? 'approved' : 'pending',
            isSuperAdmin: isSuper,
            active: isSuper,
            lastActive: loginNow,
            lastActiveAt: loginNow,
          });
          await upsertProfileRecord(member);
        }

        const updatedMembers = upsertTeamMemberStable(local.teamMembers, {
          ...member,
          lastActive: loginNow,
          lastActiveAt: loginNow,
        });

        writeWorkspaceState({
          ...local,
          activeRole: member.role,
          teamMembers: updatedMembers,
        });

        await dataService.systemState
          .upsertKey(SYSTEM_STATE_KEYS.TEAM_DIRECTORY, updatedMembers, member.name)
          .catch(() => {});

        const session: AuthSession = {
          isAuthenticated: true,
          userId: member.id,
          rememberSession,
          signedInAt: loginNow,
          lastLoginAt: loginNow,
          authProvider: 'supabase',
          employeeId: member.employeeId,
          userName: member.name,
          userEmail: member.email,
          userRole: member.role,
          approvalStatus: member.approvalStatus,
          isSuperAdmin: member.isSuperAdmin,
          userDepartment: member.department,
          userTitle: member.title,
          avatarUrl: member.avatarUrl,
          identityVerified: false,
        };
        if (!options?.deferSessionSave) {
          dataService.auth.saveSessionSync(session);
        }
        return { user: member, session, wasInsertedPending: !dbProfileRow && !isSuper };
      }

      // Offline corporate credential verification when Supabase env vars are absent
      let match = local.teamMembers.find((m) => m.email.toLowerCase() === cleanEmail);
      const creds = readLocalCredentials();
      const storedHash = creds[cleanEmail];
      const bootstrapCheck =
        !match && isSuper && !storedHash
          ? await verifyCredentialSecret(cleanEmail, password, SUPER_ADMIN_BOOTSTRAP_DIGEST)
          : { matched: false, needsUpgrade: false };

      if (!match && isSuper && !storedHash && bootstrapCheck.matched) {
        const bootstrapNow = new Date().toISOString();
        const superAdminMember: TeamMember = enforceMemberInvariants({
          id: 'usr-super-admin-01',
          employeeId: SUPER_ADMIN_EMPLOYEE_ID,
          name: 'Hassan Zaka',
          email: SUPER_ADMIN_EMAIL,
          role: 'Admin',
          approvalStatus: 'approved',
          isSuperAdmin: true,
          approvedBy: 'System Bootstrap',
          approvedAt: bootstrapNow,
          department: DEFAULT_DEPARTMENTS[3] || 'Admin',
          title: 'Primary Super Administrator',
          signOffTitle: 'Primary Super Administrator',
          active: true,
          lastActive: bootstrapNow,
          lastActiveAt: bootstrapNow,
        });
        await saveLocalCredential(cleanEmail, password);
        match = superAdminMember;
        local.teamMembers = upsertTeamMemberStable(local.teamMembers, superAdminMember);
      }

      if (!match) {
        throw new Error('Username or email password is incorrect');
      }
      const normalizedMatch = enforceMemberInvariants(match);
      if (!isSuper && normalizedMatch.approvalStatus === 'approved' && !normalizedMatch.active) {
        throw new Error(
          `Account for ${normalizedMatch.name} is currently deactivated. Contact your System Administrator.`,
        );
      }

      const expectedHash =
        readLocalCredentials()[cleanEmail] ||
        (isSuper ? SUPER_ADMIN_BOOTSTRAP_DIGEST : undefined);
      const verified = await verifyCredentialSecret(cleanEmail, password, expectedHash);
      if (!verified.matched) {
        throw new Error('Username or email password is incorrect');
      }
      if (verified.needsUpgrade || !readLocalCredentials()[cleanEmail]) {
        await saveLocalCredential(cleanEmail, password);
      }

      const now = new Date().toISOString();
      const updatedMembers = local.teamMembers.map((m) =>
        m.id === normalizedMatch.id ? { ...normalizedMatch, lastActive: now, lastActiveAt: now } : m,
      );
      writeWorkspaceState({
        ...local,
        activeRole: normalizedMatch.role,
        teamMembers: updatedMembers,
      });

      const session: AuthSession = {
        isAuthenticated: true,
        userId: normalizedMatch.id,
        rememberSession,
        signedInAt: now,
        lastLoginAt: now,
        authProvider: 'local',
        employeeId: normalizedMatch.employeeId,
        userName: normalizedMatch.name,
        userEmail: normalizedMatch.email,
        userRole: normalizedMatch.role,
        approvalStatus: normalizedMatch.approvalStatus,
        isSuperAdmin: normalizedMatch.isSuperAdmin,
        userDepartment: normalizedMatch.department,
        userTitle: normalizedMatch.title,
        avatarUrl: normalizedMatch.avatarUrl,
        identityVerified: false,
      };
      if (!options?.deferSessionSave) {
        dataService.auth.saveSessionSync(session);
      }
      return { user: { ...normalizedMatch, lastActive: now }, session, wasInsertedPending: false };
    },

    async signInWithGoogleUser(
      payload: {
        email: string;
        displayName?: string | null;
        photoURL?: string | null;
        uid?: string | null;
      },
      rememberSession = true,
      options?: { deferSessionSave?: boolean },
    ) {
      const cleanEmail = payload.email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Google account did not return a verified email address.');
      }

      const local = readWorkspaceState();
      const isSuper = isSuperAdminEmail(cleanEmail);
      const loginNow = new Date().toISOString();
      const displayName =
        (payload.displayName ?? '').trim() ||
        (isSuper ? 'Hassan Zaka' : cleanEmail.split('@')[0] || 'Enterprise User');
      const avatarUrl = (payload.photoURL ?? '').trim() || undefined;

      let dbProfileRow: NexOpsProfileDbRow | null = null;
      let existingInCloud = false;
      let cloudAvatarEntry: UserAvatarStateEntry | null = null;

      if (supabase) {
        try {
          const [{ data: byEmail, error: emailLookupErr }, avatarPayload] = await Promise.all([
            supabase.from('user_access').select('*').ilike('email', cleanEmail).maybeSingle(),
            dataService.systemState.getKey(SYSTEM_STATE_KEYS.USER_AVATARS).catch(() => null),
          ]);
          if (!emailLookupErr && byEmail) {
            dbProfileRow = byEmail as NexOpsProfileDbRow;
            existingInCloud = true;
          }
          const avatarMap = mergeAvatarMapsWithPendingOverlay(avatarPayload);
          cloudAvatarEntry = avatarMap[cleanEmail] ?? null;
        } catch {
          // Fall back to local team directory when RLS/lookup is unavailable without Supabase JWT
        }
      }
      if (!cloudAvatarEntry) {
        const localAvatars = readLocalUserAvatarsMap();
        cloudAvatarEntry = localAvatars[cleanEmail] ?? null;
      }

      const localMatch = local.teamMembers.find(
        (m) => m.email.trim().toLowerCase() === cleanEmail,
      );

      let member: TeamMember;
      let wasInsertedPending = false;

      if (dbProfileRow) {
        const mappedMember = mapProfileRowToMember(
          dbProfileRow,
          localMatch,
          null,
          cloudAvatarEntry,
        );
        const resolvedAvatar = cloudAvatarEntry
          ? cloudAvatarEntry.avatarUrl || undefined
          : mappedMember.avatarUrl || avatarUrl || undefined;
        member = enforceMemberInvariants({
          ...mappedMember,
          avatarUrl: resolvedAvatar,
          lastActive: loginNow,
          lastActiveAt: loginNow,
        });
      } else if (localMatch) {
        const normalized = enforceMemberInvariants(localMatch);
        if (!isSuper && normalized.approvalStatus === 'approved' && !normalized.active) {
          throw new Error(
            `Account for ${normalized.name} is currently deactivated. Contact your System Administrator.`,
          );
        }
        const resolvedAvatar = cloudAvatarEntry
          ? cloudAvatarEntry.avatarUrl || undefined
          : normalized.avatarUrl || avatarUrl || undefined;
        member = enforceMemberInvariants({
          ...normalized,
          avatarUrl: resolvedAvatar,
          lastActive: loginNow,
          lastActiveAt: loginNow,
        });
      } else {
        const assignedRole: Role = isSuper ? 'Admin' : 'Viewer';
        const resolvedAvatar = cloudAvatarEntry
          ? cloudAvatarEntry.avatarUrl || undefined
          : avatarUrl;
        member = enforceMemberInvariants({
          id: isSuper ? 'usr-super-admin-01' : payload.uid?.trim() || `usr-google-${Date.now().toString(36)}`,
          employeeId: isSuper ? SUPER_ADMIN_EMPLOYEE_ID : deriveEmployeeCode(cleanEmail),
          name: displayName,
          email: cleanEmail,
          role: assignedRole,
          approvalStatus: isSuper ? 'approved' : 'pending',
          isSuperAdmin: isSuper,
          approvedBy: isSuper ? 'System Bootstrap' : undefined,
          approvedAt: isSuper ? loginNow : undefined,
          department: isSuper ? DEFAULT_DEPARTMENTS[3] || 'Admin' : DEFAULT_DEPARTMENTS[1] || 'Operations',
          title: isSuper ? 'Primary Super Administrator' : defaultTitleForRole(assignedRole),
          signOffTitle: isSuper ? 'Primary Super Administrator' : defaultTitleForRole(assignedRole),
          avatarUrl: resolvedAvatar,
          active: isSuper,
          lastActive: loginNow,
          lastActiveAt: loginNow,
        });
        wasInsertedPending = !existingInCloud && !isSuper;
      }

      if (!isSuper && member.approvalStatus === 'approved' && !member.active) {
        throw new Error(
          `Account for ${member.name} is currently deactivated. Contact your System Administrator.`,
        );
      }

      if (supabase) {
        await upsertProfileRecord(member).catch(() => {});
      }

      const updatedMembers = upsertTeamMemberStable(local.teamMembers, {
        ...member,
        lastActive: loginNow,
        lastActiveAt: loginNow,
      });

      writeWorkspaceState({
        ...local,
        activeRole: member.role,
        teamMembers: updatedMembers,
      });

      await dataService.systemState
        .upsertKey(SYSTEM_STATE_KEYS.TEAM_DIRECTORY, updatedMembers, member.name)
        .catch(() => {});

      const session: AuthSession = {
        isAuthenticated: true,
        userId: member.id,
        rememberSession,
        signedInAt: loginNow,
        lastLoginAt: loginNow,
        authProvider: 'firebase',
        employeeId: member.employeeId,
        userName: member.name,
        userEmail: member.email,
        userRole: member.role,
        approvalStatus: member.approvalStatus,
        isSuperAdmin: member.isSuperAdmin,
        userDepartment: member.department,
        userTitle: member.title,
        avatarUrl: member.avatarUrl,
        identityVerified: false,
      };
      if (!options?.deferSessionSave) {
        dataService.auth.saveSessionSync(session);
      }
      return { user: member, session, wasInsertedPending };
    },

    async registerUser(
      payload: {
        fullName: string;
        email: string;
        employeeId?: string;
        password: string;
        department: Department;
      },
      rememberSession = true,
    ): Promise<
      | { status: 'signed_in'; user: TeamMember; session: AuthSession }
      | { status: 'confirmation_required'; email: string; user: TeamMember }
    > {
      const cleanName = payload.fullName.trim();
      const cleanEmail = payload.email.trim().toLowerCase();
      const isSuper = isSuperAdminEmail(cleanEmail);
      const rawEmpId = payload.employeeId?.trim() || '';
      if (!isSuper && isSuperAdminEmployeeId(rawEmpId)) {
        throw new Error('Employee 1 is reserved exclusively for the Super Admin.');
      }
      const cleanEmployeeId = isSuper
        ? SUPER_ADMIN_EMPLOYEE_ID
        : rawEmpId.toUpperCase() || deriveEmployeeCode(cleanEmail);

      if (!cleanName) throw new Error('Full Name is required.');
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('A valid corporate email address is required.');
      }
      if (payload.password.trim().length < 8) {
        throw new Error('Password must be at least 8 characters.');
      }

      const assignedRole: Role = isSuper ? 'Admin' : 'Viewer';
      const approvalStatus: ApprovalStatus = isSuper ? 'approved' : 'pending';
      const assignedTitle = isSuper ? 'Primary Super Administrator' : defaultTitleForRole(assignedRole);
      const now = new Date().toISOString();
      const local = readWorkspaceState();

      if (supabase) {
        // Check if Admin already pre-approved this corporate email in Supabase `user_access`
        let preApprovedRow: NexOpsProfileDbRow | null = null;
        try {
          const { data: existingByEmail } = await supabase
            .from('user_access')
            .select('*')
            .ilike('email', cleanEmail)
            .maybeSingle();
          if (existingByEmail) {
            preApprovedRow = existingByEmail as NexOpsProfileDbRow;
          }
        } catch {
          // Proceed with standard pending registration if pre-lookup isn't readable before sign-in
        }

        const preApprovedParsedRole = preApprovedRow?.role
          ? fromDbRole(preApprovedRow.role)
          : assignedRole;
        const effectiveRole: Role = isSuper
          ? 'Admin'
          : preApprovedRow?.status === 'approved' && preApprovedParsedRole === 'Editor'
            ? 'Editor'
            : assignedRole;
        const effectiveStatus: ApprovalStatus = isSuper
          ? 'approved'
          : preApprovedRow?.status === 'approved'
            ? 'approved'
            : approvalStatus;
        const effectiveTitle = isSuper
          ? 'Primary Super Administrator'
          : defaultTitleForRole(effectiveRole);

        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: payload.password,
          options: {
            emailRedirectTo:
              typeof window !== 'undefined' ? window.location.origin : undefined,
            data: {
              full_name: cleanName,
              name: cleanName,
              employee_id: cleanEmployeeId,
              department: preApprovedRow?.department ?? payload.department,
              role: toDbRole(effectiveRole),
              approval_status: effectiveStatus,
              is_super_admin: isSuper,
              title: effectiveTitle,
              sign_off_title: effectiveTitle,
            },
          },
        });
        if (error) throw error;
        if (!data.user) {
          throw new Error('Registration did not return a user profile.');
        }

        const newMember: TeamMember = enforceMemberInvariants({
          id: data.user.id,
          employeeId: cleanEmployeeId,
          name: cleanName,
          email: cleanEmail,
          role: effectiveRole,
          approvalStatus: effectiveStatus,
          isSuperAdmin: isSuper,
          approvedBy: isSuper ? 'System Bootstrap' : undefined,
          approvedAt: isSuper ? now : undefined,
          department: (preApprovedRow?.department ?? payload.department).trim(),
          title: effectiveTitle,
          signOffTitle: effectiveTitle,
          active: true,
          lastActive: now,
        });

        try {
          await upsertProfileRecord(newMember);
        } catch (profileErr) {
          // If email confirmation is required and no session exists yet, RLS/DB trigger will handle it on confirmation or first sign-in
          if (data.session) {
            throw profileErr;
          }
        }

        const updatedMembers = upsertTeamMemberStable(local.teamMembers, newMember);

        writeWorkspaceState({
          ...local,
          activeRole: newMember.role,
          teamMembers: updatedMembers,
        });

        if (isSuper) {
          const initAudit: AuditEvent = {
            id: `aud-reg-super-${Date.now()}`,
            requestId: 'AUTH-PRIMARY-ADMIN',
            timestamp: now,
            actorName: newMember.name,
            actorRole: 'Admin',
            actorSignOffTitle: newMember.signOffTitle,
            actionType: 'Team Updated',
            details: `Super Admin ${newMember.email} registered and verified automatically.`,
          };
          void dataService.auditLogs.append(initAudit).catch(() => {});
        }

        if (!data.session) {
          return {
            status: 'confirmation_required',
            email: cleanEmail,
            user: newMember,
          };
        }

        const session: AuthSession = {
          isAuthenticated: true,
          userId: newMember.id,
          rememberSession,
          signedInAt: now,
          authProvider: 'supabase',
          employeeId: newMember.employeeId,
          userName: newMember.name,
          userEmail: newMember.email,
          userRole: newMember.role,
          approvalStatus: newMember.approvalStatus,
          isSuperAdmin: newMember.isSuperAdmin,
          userDepartment: newMember.department,
          userTitle: newMember.title,
        };
        dataService.auth.saveSessionSync(session);
        return { status: 'signed_in', user: newMember, session };
      }

      // Offline local registration
      if (local.teamMembers.some((m) => m.email.toLowerCase() === cleanEmail)) {
        throw new Error(`An account already exists for ${cleanEmail}. Please sign in.`);
      }
      await saveLocalCredential(cleanEmail, payload.password);
      const newMember: TeamMember = enforceMemberInvariants({
        id: `usr-${Date.now()}`,
        employeeId: cleanEmployeeId,
        name: cleanName,
        email: cleanEmail,
        role: assignedRole,
        approvalStatus,
        isSuperAdmin: isSuper,
        approvedBy: isSuper ? 'System Bootstrap' : undefined,
        approvedAt: isSuper ? now : undefined,
        department: payload.department,
        title: assignedTitle,
        signOffTitle: assignedTitle,
        active: true,
        lastActive: now,
      });

      writeWorkspaceState({
        ...local,
        activeRole: newMember.role,
        teamMembers: upsertTeamMemberStable(local.teamMembers, newMember),
      });

      const session: AuthSession = {
        isAuthenticated: true,
        userId: newMember.id,
        rememberSession,
        signedInAt: now,
        authProvider: 'local',
        employeeId: newMember.employeeId,
        userName: newMember.name,
        userEmail: newMember.email,
        userRole: newMember.role,
        approvalStatus: newMember.approvalStatus,
        isSuperAdmin: newMember.isSuperAdmin,
        userDepartment: newMember.department,
        userTitle: newMember.title,
      };
      dataService.auth.saveSessionSync(session);
      return { status: 'signed_in', user: newMember, session };
    },

    async resetPasswordForEmail(email: string): Promise<{ emailSent: boolean; message: string }> {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Enter a valid corporate email address.');
      }
      if (!supabase) {
        return {
          emailSent: false,
          message: `Account verified for ${cleanEmail}. Create your new password below.`,
        };
      }
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        });
        if (error) {
          return {
            emailSent: false,
            message: `${error.message} You can still set a new local password below.`,
          };
        }
        return {
          emailSent: true,
          message: `Recovery email dispatched to ${cleanEmail}. You can also set your new password directly below.`,
        };
      } catch (err) {
        return {
          emailSent: false,
          message:
            err instanceof Error
              ? err.message
              : `Proceeding to password creation for ${cleanEmail}.`,
        };
      }
    },

    async completePasswordReset(
      email: string,
      newPassword: string,
    ): Promise<{ cloudUpdated: boolean }> {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('A valid corporate email address is required.');
      }
      const pwCheck = validateStrongPassword(newPassword);
      if (!pwCheck.valid) {
        throw new Error(pwCheck.error || 'Password must be at least 8 characters with letters and numbers.');
      }
      await saveLocalCredential(cleanEmail, newPassword);

      let cloudUpdated = false;
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          const { error } = await supabase.auth.updateUser({ password: newPassword });
          if (error) throw error;
          cloudUpdated = true;
        }
      }
      return { cloudUpdated };
    },

    /**
     * First-Time Setup Guard: Allowed ONLY once when zero Admin users exist.
     */
    async registerInitialAdmin(
      payload: {
        fullName: string;
        email: string;
        employeeId: string;
        password: string;
        department: Department;
      },
      rememberSession = true,
    ): Promise<
      | { status: 'signed_in'; user: TeamMember; session: AuthSession }
      | { status: 'confirmation_required'; email: string; user: TeamMember }
    > {
      const alreadyInitialized = await dataService.auth.checkAdminInitialized();
      if (alreadyInitialized) {
        throw new Error(
          'A Primary System Administrator already exists. Registration is locked to Admin-only provisioning.',
        );
      }

      const cleanName = payload.fullName.trim();
      const cleanEmail = payload.email.trim().toLowerCase();
      const isSuper = isSuperAdminEmail(cleanEmail);
      const rawEmpId = payload.employeeId.trim();
      if (!isSuper && isSuperAdminEmployeeId(rawEmpId)) {
        throw new Error('Employee 1 is reserved exclusively for the Super Admin.');
      }
      const cleanEmployeeId = isSuper ? SUPER_ADMIN_EMPLOYEE_ID : rawEmpId.toUpperCase();

      if (!cleanName) throw new Error('Administrator Full Name is required.');
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('A valid corporate email address is required.');
      }
      if (!cleanEmployeeId) throw new Error('Employee ID (e.g., EMP-001) is required.');
      if (payload.password.trim().length < 8) {
        throw new Error('Administrator password must be at least 8 characters.');
      }

      const local = readWorkspaceState();
      const now = new Date().toISOString();
      const adminTitle = isSuper ? 'Primary Super Administrator' : 'Primary System Administrator';

      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: payload.password,
          options: {
            emailRedirectTo:
              typeof window !== 'undefined' ? window.location.origin : undefined,
            data: {
              full_name: cleanName,
              name: cleanName,
              employee_id: cleanEmployeeId,
              department: payload.department,
              role: 'admin',
              approval_status: 'approved',
              is_super_admin: isSuper,
              title: adminTitle,
              sign_off_title: adminTitle,
            },
          },
        });
        if (error) throw error;
        if (!data.user) {
          throw new Error('Failed to create Primary System Administrator account.');
        }

        const adminMember: TeamMember = {
          ...buildMemberFromSupabaseUser(data.user, local.teamMembers),
          employeeId: cleanEmployeeId,
          role: 'Admin',
          approvalStatus: 'approved',
          isSuperAdmin: isSuper,
          approvedBy: 'System Bootstrap',
          approvedAt: now,
          department: payload.department,
          title: adminTitle,
          signOffTitle: adminTitle,
          active: true,
          lastActive: now,
        };

        await upsertProfileRecord(adminMember).catch(() => {});

        const updatedMembers = upsertTeamMemberStable(local.teamMembers, adminMember);

        writeWorkspaceState({
          ...local,
          activeRole: 'Admin',
          teamMembers: updatedMembers,
        });

        const initAudit: AuditEvent = {
          id: `aud-init-admin-${Date.now()}`,
          requestId: 'AUTH-PRIMARY-ADMIN',
          timestamp: now,
          actorName: adminMember.name,
          actorRole: 'Admin',
          actorSignOffTitle: adminMember.signOffTitle,
          actionType: 'Team Updated',
          details: `Initialized Primary System Administrator ${adminMember.name} (${adminMember.employeeId}, ${adminMember.email}).`,
        };
        void dataService.auditLogs.append(initAudit).catch(() => {});

        if (!data.session) {
          return {
            status: 'confirmation_required',
            email: cleanEmail,
            user: adminMember,
          };
        }

        const session: AuthSession = {
          isAuthenticated: true,
          userId: adminMember.id,
          rememberSession,
          signedInAt: now,
          authProvider: 'supabase',
          employeeId: adminMember.employeeId,
          userName: adminMember.name,
          userEmail: adminMember.email,
          userRole: 'Admin',
          approvalStatus: 'approved',
          isSuperAdmin: isSuper,
          userDepartment: adminMember.department,
          userTitle: adminMember.title,
        };
        dataService.auth.saveSessionSync(session);
        return { status: 'signed_in', user: adminMember, session };
      }

      // Local persistence initialization
      await saveLocalCredential(cleanEmail, payload.password);
      const adminMember: TeamMember = {
        id: `usr-admin-${Date.now()}`,
        employeeId: cleanEmployeeId,
        name: cleanName,
        email: cleanEmail,
        role: 'Admin',
        approvalStatus: 'approved',
        isSuperAdmin: isSuper,
        approvedBy: 'System Bootstrap',
        approvedAt: now,
        department: payload.department,
        title: adminTitle,
        signOffTitle: adminTitle,
        active: true,
        lastActive: now,
      };

      writeWorkspaceState({
        ...local,
        activeRole: 'Admin',
        teamMembers: upsertTeamMemberStable(local.teamMembers, adminMember),
      });

      const session: AuthSession = {
        isAuthenticated: true,
        userId: adminMember.id,
        rememberSession,
        signedInAt: now,
        authProvider: 'local',
        employeeId: adminMember.employeeId,
        userName: adminMember.name,
        userEmail: adminMember.email,
        userRole: 'Admin',
        approvalStatus: 'approved',
        isSuperAdmin: isSuper,
        userDepartment: adminMember.department,
        userTitle: adminMember.title,
      };
      dataService.auth.saveSessionSync(session);
      return { status: 'signed_in', user: adminMember, session };
    },

    /**
     * Admin-Only Employee Account Provisioning / Invitation.
     * Uses a non-persisting ephemeral Supabase client so the active Admin session is never replaced.
     */
    async provisionEmployeeAccount(
      payload: ProvisionEmployeePayload,
      existingMembers?: TeamMember[],
    ): Promise<{ member: TeamMember; emailConfirmationPending: boolean }> {
      const cleanName = payload.fullName.trim();
      const cleanEmail = payload.email.trim().toLowerCase();
      const isSuper = isSuperAdminEmail(cleanEmail);
      const rawEmpId = payload.employeeId.trim();
      if (!isSuper && isSuperAdminEmployeeId(rawEmpId)) {
        throw new Error('Employee 1 is reserved exclusively for the Super Admin.');
      }
      const cleanEmpId = isSuper ? SUPER_ADMIN_EMPLOYEE_ID : rawEmpId.toUpperCase();
      const requestedRole = normalizeRole(payload.role);
      const effectiveRole: Role = isSuper
        ? 'Admin'
        : requestedRole === 'Editor'
          ? 'Editor'
          : 'Viewer';
      const cleanTitle = payload.title?.trim() || defaultTitleForRole(effectiveRole);

      if (!cleanName) throw new Error('Employee Full Name is required.');
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('A valid corporate email address is required.');
      }
      if (!cleanEmpId) throw new Error('Employee ID (e.g., EMP-105) is required.');
      if (payload.password.trim().length < 8) {
        throw new Error('Temporary password must be at least 8 characters.');
      }

      const local = readWorkspaceState();
      const directory = existingMembers ?? local.teamMembers;
      if (directory.some((m) => m.email.toLowerCase() === cleanEmail)) {
        throw new Error(`An employee account already exists for ${cleanEmail}.`);
      }
      if (directory.some((m) => m.employeeId.toLowerCase() === cleanEmpId.toLowerCase())) {
        throw new Error(`Employee ID ${cleanEmpId} is already assigned.`);
      }

      const now = new Date().toISOString();
      let newUserId = `usr-${Date.now()}`;
      let emailConfirmationPending = false;

      if (supabase && hasValidSupabaseConfig) {
        const provisioningClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        });

        const { data, error } = await provisioningClient.auth.signUp({
          email: cleanEmail,
          password: payload.password,
          options: {
            emailRedirectTo:
              typeof window !== 'undefined' ? window.location.origin : undefined,
            data: {
              full_name: cleanName,
              name: cleanName,
              employee_id: cleanEmpId,
              department: payload.department,
              role: toDbRole(effectiveRole),
              approval_status: 'approved',
              is_super_admin: isSuper,
              title: cleanTitle,
              sign_off_title: cleanTitle,
            },
          },
        });
        if (error) throw error;
        if (data.user?.id) {
          newUserId = data.user.id;
        }
        emailConfirmationPending = !data.session;
      } else {
        await saveLocalCredential(cleanEmail, payload.password);
      }

      const member: TeamMember = {
        id: newUserId,
        employeeId: cleanEmpId,
        name: cleanName,
        email: cleanEmail,
        role: effectiveRole,
        approvalStatus: 'approved',
        isSuperAdmin: isSuper,
        approvedBy: 'Admin Provisioned',
        approvedAt: now,
        department: payload.department,
        title: cleanTitle,
        signOffTitle: cleanTitle,
        active: true,
        lastActive: '',
        lastActiveAt: undefined,
      };

      await upsertProfileRecord(member).catch(() => {});

      return { member, emailConfirmationPending };
    },

    async updatePassword(
      newPassword: string,
      userEmail?: string,
      currentPassword?: string,
    ): Promise<void> {
      const pwCheck = validateStrongPassword(newPassword);
      if (!pwCheck.valid) {
        throw new Error(pwCheck.error || 'Password must be at least 8 characters with letters and numbers.');
      }
      const cleanEmail = userEmail?.trim().toLowerCase();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          const sessionEmail = data.session.user?.email?.trim().toLowerCase() || cleanEmail;
          if (currentPassword !== undefined) {
            if (!currentPassword.trim()) {
              throw new Error('Current password is required to update credentials.');
            }
            if (!sessionEmail) {
              throw new Error('Unable to verify active account identity.');
            }
            const { error: verifyErr } = await supabase.auth.signInWithPassword({
              email: sessionEmail,
              password: currentPassword,
            });
            if (verifyErr) {
              throw new Error('Current password is incorrect.');
            }
          }
          const { error } = await supabase.auth.updateUser({ password: newPassword });
          if (error) throw error;
          if (cleanEmail) {
            await saveLocalCredential(cleanEmail, newPassword);
          }
          return;
        }
      }
      if (cleanEmail && currentPassword !== undefined) {
        const creds = readLocalCredentials();
        const storedHash = creds[cleanEmail];
        const expectedHash =
          storedHash || (isSuperAdminEmail(cleanEmail) ? SUPER_ADMIN_BOOTSTRAP_DIGEST : undefined);
        if (expectedHash) {
          const check = await verifyCredentialSecret(cleanEmail, currentPassword, expectedHash);
          if (!check.matched) {
            throw new Error('Current password is incorrect.');
          }
        }
      }
      if (cleanEmail) {
        await saveLocalCredential(cleanEmail, newPassword);
      }
    },

    async loadUserThemeMetadata(expectedUserId: string): Promise<{
      themeMode?: 'light' | 'dark' | 'system';
      corporateTheme?: string;
    } | null> {
      if (!supabase || !expectedUserId) return null;
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error || !data?.user || data.user.id !== expectedUserId) return null;
        const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
        const rawMode = meta.nexops_theme_mode;
        const themeMode =
          rawMode === 'light' || rawMode === 'dark' || rawMode === 'system'
            ? rawMode
            : undefined;
        const corporateTheme =
          typeof meta.nexops_corporate_theme === 'string'
            ? meta.nexops_corporate_theme
            : undefined;
        return { themeMode, corporateTheme };
      } catch {
        return null;
      }
    },

    async saveUserThemeMetadata(
      expectedUserId: string,
      patch: { themeMode?: 'light' | 'dark' | 'system'; corporateTheme?: string },
    ): Promise<void> {
      if (!supabase || !expectedUserId) return;
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error || !data?.user || data.user.id !== expectedUserId) return;
        const nextMeta: Record<string, string> = {};
        if (patch.themeMode) nextMeta.nexops_theme_mode = patch.themeMode;
        if (patch.corporateTheme) nextMeta.nexops_corporate_theme = patch.corporateTheme;
        if (Object.keys(nextMeta).length === 0) return;
        await supabase.auth.updateUser({ data: nextMeta });
      } catch {
        // Ignore remote profile sync failures; per-user localStorage remains isolated
      }
    },

    async updateUserIdentity(
      currentMember: TeamMember,
      department: Department,
      employeeId: string,
      directoryOverride?: TeamMember[],
    ): Promise<{ member: TeamMember; wasInsertedPending: boolean }> {
      const cleanDept = department.trim();
      const rawEmpId = employeeId.trim();
      const cleanEmpId = isSuperAdminEmployeeId(rawEmpId)
        ? SUPER_ADMIN_EMPLOYEE_ID
        : rawEmpId.toUpperCase();
      if (!cleanDept) {
        throw new Error('Please select your Department.');
      }
      if (!cleanEmpId) {
        throw new Error('Please enter your Employee ID (e.g., EMP-001).');
      }

      const now = new Date().toISOString();
      let cleanEmail = currentMember.email.trim().toLowerCase();
      if (supabase) {
        const { data: userRes } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
        const authEmail = userRes?.user?.email?.trim().toLowerCase();
        if (authEmail && cleanEmail && authEmail !== cleanEmail) {
          throw new Error('Session verification mismatch. Please sign in again.');
        }
        if (authEmail) {
          cleanEmail = authEmail;
        }
      }
      const isSuper = isSuperAdminEmail(cleanEmail);

      if (isSuperAdminEmployeeId(cleanEmpId) && !isSuper) {
        throw new Error('Employee 1 is reserved exclusively for the Super Admin.');
      }

      let latestCloudMember: TeamMember | null = null;
      let missingFromCloud = false;
      let ownedByOtherInCloud = false;

      if (supabase && cleanEmail) {
        // Always fetch the latest user record directly from `public.user_access` (or `profiles` fallback) by email (case-insensitive)
        const [{ data: row, error }, { data: matchingEmpRows, error: empCheckErr }] =
          await Promise.all([
            supabase
              .from('user_access')
              .select('*')
              .ilike('email', cleanEmail)
              .maybeSingle(),
            supabase
              .from('user_access')
              .select('id,email,employee_id')
              .ilike('employee_id', cleanEmpId),
          ]);
        if (error && !isMissingTableError(error)) {
          console.warn(
            '[NexOps Cloud Sync] Identity lookup fell back to local directory:',
            extractSupabaseErrorMessage(error),
          );
        } else if (empCheckErr && !isMissingTableError(empCheckErr)) {
          console.warn(
            '[NexOps Cloud Sync] Employee ID cloud check skipped:',
            extractSupabaseErrorMessage(empCheckErr),
          );
        }
        if (!error && row) {
          latestCloudMember = mapProfileRowToMember(row as NexOpsProfileDbRow, currentMember);
        } else if (error && isMissingTableError(error)) {
          const { data: pRow } = await supabase
            .from('profiles')
            .select('*')
            .ilike('email', cleanEmail)
            .maybeSingle();
          if (pRow) {
            latestCloudMember = mapProfileRowToMember(pRow as NexOpsProfileDbRow, currentMember);
          } else {
            missingFromCloud = true;
          }
        } else if (!error && !row) {
          missingFromCloud = true;
        }
        if (!empCheckErr && Array.isArray(matchingEmpRows)) {
          ownedByOtherInCloud = matchingEmpRows.some(
            (r) =>
              (typeof r.email === 'string' ? r.email.trim().toLowerCase() : '') !== cleanEmail &&
              (typeof r.employee_id === 'string' ? r.employee_id.trim().toUpperCase() : '') ===
                cleanEmpId.toUpperCase(),
          );
        }
      }

      const local = readWorkspaceState();
      const baseDirectory = directoryOverride ?? local.teamMembers;
      const ownedByOtherLocally = baseDirectory.some(
        (m) =>
          m.email.trim().toLowerCase() !== cleanEmail &&
          m.employeeId.trim().toUpperCase() === cleanEmpId.toUpperCase(),
      );

      const baseMember: TeamMember = latestCloudMember
        ? {
            ...latestCloudMember,
            id:
              currentMember.id &&
              !currentMember.id.startsWith('pre-') &&
              !currentMember.id.startsWith('usr-')
                ? currentMember.id
                : latestCloudMember.id,
          }
        : missingFromCloud
          ? {
              ...currentMember,
              role: isSuper ? 'Admin' : 'Viewer',
              approvalStatus: isSuper ? 'approved' : 'pending',
              isSuperAdmin: isSuper,
              active: isSuper,
            }
          : currentMember;

      const assignedEmpId = isSuper
        ? SUPER_ADMIN_EMPLOYEE_ID
        : (latestCloudMember?.employeeId || currentMember.employeeId || '').trim().toUpperCase();

      if (
        ownedByOtherInCloud ||
        ownedByOtherLocally ||
        (assignedEmpId && cleanEmpId.toUpperCase() !== assignedEmpId.toUpperCase())
      ) {
        throw new Error(
          isSuper
            ? 'Super Admin verification requires your assigned Employee ID (Employee 1).'
            : 'This Employee ID does not match your account or is assigned to another employee. Please enter your own valid Employee ID.',
        );
      }

      // Lock Department to the user's assigned department unless the user is Super Admin
      const effectiveDepartment = isSuper
        ? cleanDept
        : (baseMember.department || '').trim() || cleanDept;

      const updatedMember: TeamMember = enforceMemberInvariants({
        ...baseMember,
        department: effectiveDepartment,
        employeeId: assignedEmpId || cleanEmpId,
        lastActive: now,
        lastActiveAt: now,
      });

      const exists = baseDirectory.some(
        (m) => m.id === updatedMember.id || (cleanEmail && m.email.trim().toLowerCase() === cleanEmail),
      );
      const nextDirectory = exists
        ? baseDirectory.map((m) =>
            m.id === updatedMember.id || (cleanEmail && m.email.trim().toLowerCase() === cleanEmail)
              ? updatedMember
              : m,
          )
        : [updatedMember, ...baseDirectory];

      if (supabase) {
        await upsertProfileRecord(updatedMember);
        await dataService.systemState
          .upsertKey(SYSTEM_STATE_KEYS.TEAM_DIRECTORY, nextDirectory, updatedMember.name)
          .catch(() => {});
      }

      writeWorkspaceState({
        ...local,
        teamMembers: nextDirectory,
      });

      return {
        member: updatedMember,
        wasInsertedPending: missingFromCloud && !isSuper,
      };
    },

    async signOut() {
      dataService.comms.purgeLocalCache();
      dataService.auth.clearSessionSync();
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        await supabase.auth.signOut();
      }
    },

    async signOutAllDevices() {
      dataService.comms.purgeLocalCache();
      dataService.auth.clearSessionSync();
      if (!supabase) return;
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        const { error } = await supabase.auth.signOut({ scope: 'global' });
        if (error) throw error;
      }
    },
  },

  // -------------------------------------------------------------------------
  // 2. Operational Requests (`operations_data`)
  // -------------------------------------------------------------------------
  requests: {
    async list(): Promise<OperationalRequest[]> {
      if (!supabase) {
        return readWorkspaceState().requests;
      }
      const state = await dataService.fetchWorkspaceState();
      return state.requests;
    },

    async create(
      newRequest: OperationalRequest,
      auditEntry: AuditEvent,
      _notification: AppNotification | null,
    ): Promise<void> {
      if (newRequest.projectId && newRequest.projectCode && newRequest.projectName) {
        saveRequestProjectLink(newRequest.id, {
          projectId: newRequest.projectId,
          projectCode: newRequest.projectCode,
          projectName: newRequest.projectName,
        });
      }
      if (newRequest.assetId && newRequest.assetTag && newRequest.assetName) {
        saveRequestAssetLink(newRequest.id, {
          assetId: newRequest.assetId,
          assetTag: newRequest.assetTag,
          assetName: newRequest.assetName,
        });
      }
      saveRequestMeta(newRequest.id, {
        dueDate: newRequest.dueDate,
        deliverableUrl: newRequest.deliverableUrl,
        checklist: newRequest.checklist,
        updatedAt: newRequest.updatedAt,
        currency: newRequest.currency,
        estimatedCost: newRequest.estimatedCost,
        actualSpend: newRequest.actualSpend,
        momCode: newRequest.momCode,
        assignedReviewer: newRequest.assignedReviewer,
        delegatedFromReviewer: newRequest.delegatedFromReviewer,
        stage1Approval: newRequest.stage1Approval ?? null,
        stage2Approval: newRequest.stage2Approval ?? null,
      });

      if (!supabase) {
        return;
      }

      const { error: reqError } = await mutateWithColumnStripping(
        'insert',
        'operations_data',
        toRequestDbRow(newRequest) as unknown as Record<string, unknown>,
      );
      if (reqError && isMissingTableError(reqError)) {
        const { error: legacyErr } = await mutateWithColumnStripping(
          'insert',
          'nexops_requests',
          toLegacyNexOpsRequestDbRow(newRequest),
        );
        if (legacyErr) throw legacyErr;
      } else if (reqError) {
        throw reqError;
      }

      await Promise.all([
        dataService.auditLogs.append(auditEntry),
        syncRequestMetaBundleToCloud(newRequest.submittedBy),
      ]);
    },

    updateMetaSync(requestId: string, meta: RequestExtendedMeta): void {
      saveRequestMeta(requestId, meta);
    },

    async syncMetaCloud(requestId: string, meta: RequestExtendedMeta, updatedBy?: string): Promise<void> {
      saveRequestMeta(requestId, meta);
      await syncRequestMetaBundleToCloud(updatedBy);
    },

    async syncRequestMetaBundle(updatedBy?: string): Promise<void> {
      await syncRequestMetaBundleToCloud(updatedBy);
    },

    async escalateToAdmin(
      requestId: string,
      updatedAt: string,
      auditEntry: AuditEvent,
    ): Promise<void> {
      saveRequestMeta(requestId, { updatedAt });
      if (!supabase) {
        return;
      }

      const { error } = await supabase
        .from('operations_data')
        .update({
          priority: 'Urgent',
        })
        .eq('id', requestId);
      if (error && isMissingTableError(error)) {
        const { error: legacyErr } = await supabase
          .from('nexops_requests')
          .update({ priority: 'Urgent', updated_at: updatedAt })
          .eq('id', requestId);
        if (legacyErr) throw legacyErr;
      } else if (error) {
        throw error;
      }

      await Promise.all([
        dataService.auditLogs.append(auditEntry),
        syncRequestMetaBundleToCloud(auditEntry.actorName),
      ]);
    },

    async updateStatus(
      requestId: string,
      nextStatus: RequestStatus,
      reasonOrComment: string | undefined,
      updatedAt: string,
      auditEntry: AuditEvent,
      _notification: AppNotification,
    ): Promise<void> {
      const metaPatch: RequestExtendedMeta = {
        updatedAt,
        ...(nextStatus === 'Revision Required'
          ? { revisionReason: reasonOrComment ?? null, rejectionReason: null }
          : nextStatus === 'Rejected'
            ? {
                rejectionReason: reasonOrComment ?? null,
                reviewedBy: auditEntry.actorName,
                reviewedAt: updatedAt,
              }
            : nextStatus === 'Approved'
              ? {
                  revisionReason: null,
                  rejectionReason: null,
                  reviewedBy: auditEntry.actorName,
                  reviewedAt: updatedAt,
                }
              : nextStatus === 'Submitted'
                ? { revisionReason: null, rejectionReason: null }
                : {}),
      };
      saveRequestMeta(requestId, metaPatch);
      if (!supabase) {
        return;
      }

      const { error } = await supabase
        .from('operations_data')
        .update({
          status: nextStatus,
        })
        .eq('id', requestId);
      if (error && isMissingTableError(error)) {
        const { error: legacyErr } = await supabase
          .from('nexops_requests')
          .update({ status: nextStatus, updated_at: updatedAt })
          .eq('id', requestId);
        if (legacyErr) throw legacyErr;
      } else if (error) {
        throw error;
      }

      await Promise.all([
        dataService.auditLogs.append(auditEntry),
        syncRequestMetaBundleToCloud(auditEntry.actorName),
      ]);
    },

    async bulkCreate(
      newRequests: OperationalRequest[],
      auditEntries: AuditEvent[],
      _notification: AppNotification | null,
    ): Promise<void> {
      for (const req of newRequests) {
        saveRequestMeta(req.id, {
          dueDate: req.dueDate,
          deliverableUrl: req.deliverableUrl,
          checklist: req.checklist,
          updatedAt: req.updatedAt,
          currency: req.currency,
          estimatedCost: req.estimatedCost,
          actualSpend: req.actualSpend,
          momCode: req.momCode,
          assignedReviewer: req.assignedReviewer,
        });
      }
      if (!supabase || newRequests.length === 0) {
        return;
      }

      const { error: reqError } = await mutateWithColumnStripping(
        'insert',
        'operations_data',
        newRequests.map(toRequestDbRow) as unknown as Record<string, unknown>[],
      );
      if (reqError && isMissingTableError(reqError)) {
        const { error: legacyErr } = await mutateWithColumnStripping(
          'insert',
          'nexops_requests',
          newRequests.map(toLegacyNexOpsRequestDbRow),
        );
        if (legacyErr) throw legacyErr;
      } else if (reqError) {
        throw reqError;
      }

      if (auditEntries.length > 0) {
        await Promise.all(auditEntries.map((entry) => dataService.auditLogs.append(entry)));
      }
      await syncRequestMetaBundleToCloud(newRequests[0]?.submittedBy);
    },

    async bulkUpdatePriority(
      requestIds: string[],
      nextPriority: OperationalRequest['priority'],
      updatedAt: string,
      auditEntries: AuditEvent[],
    ): Promise<void> {
      for (const id of requestIds) {
        saveRequestMeta(id, { updatedAt });
      }
      if (!supabase || requestIds.length === 0) {
        return;
      }

      const { error } = await supabase
        .from('operations_data')
        .update({ priority: nextPriority })
        .in('id', requestIds);
      if (error && isMissingTableError(error)) {
        const { error: legacyErr } = await supabase
          .from('nexops_requests')
          .update({ priority: nextPriority, updated_at: updatedAt })
          .in('id', requestIds);
        if (legacyErr) throw legacyErr;
      } else if (error) {
        throw error;
      }

      if (auditEntries.length > 0) {
        await Promise.all(auditEntries.map((entry) => dataService.auditLogs.append(entry)));
      }
    },

    async updateContent(
      updatedRequest: OperationalRequest,
      auditEntry: AuditEvent,
    ): Promise<void> {
      if (updatedRequest.projectId && updatedRequest.projectCode && updatedRequest.projectName) {
        saveRequestProjectLink(updatedRequest.id, {
          projectId: updatedRequest.projectId,
          projectCode: updatedRequest.projectCode,
          projectName: updatedRequest.projectName,
        });
      }
      if (updatedRequest.assetId && updatedRequest.assetTag && updatedRequest.assetName) {
        saveRequestAssetLink(updatedRequest.id, {
          assetId: updatedRequest.assetId,
          assetTag: updatedRequest.assetTag,
          assetName: updatedRequest.assetName,
        });
      }
      saveRequestMeta(updatedRequest.id, {
        dueDate: updatedRequest.dueDate,
        deliverableUrl: updatedRequest.deliverableUrl,
        checklist: updatedRequest.checklist,
        updatedAt: updatedRequest.updatedAt,
        currency: updatedRequest.currency,
        estimatedCost: updatedRequest.estimatedCost,
        actualSpend: updatedRequest.actualSpend,
        momCode: updatedRequest.momCode,
        assignedReviewer: updatedRequest.assignedReviewer,
        delegatedFromReviewer: updatedRequest.delegatedFromReviewer,
        stage1Approval: updatedRequest.stage1Approval ?? null,
        stage2Approval: updatedRequest.stage2Approval ?? null,
      });

      if (!supabase) {
        return;
      }

      const { error } = await supabase
        .from('operations_data')
        .update({
          title: updatedRequest.title,
          description: updatedRequest.description,
          category: updatedRequest.category,
          department: updatedRequest.department,
          priority: updatedRequest.priority,
        })
        .eq('id', updatedRequest.id);
      if (error && isMissingTableError(error)) {
        const { error: legacyErr } = await supabase
          .from('nexops_requests')
          .update({
            title: updatedRequest.title,
            description: updatedRequest.description,
            category: updatedRequest.category,
            department: updatedRequest.department,
            priority: updatedRequest.priority,
            due_date: updatedRequest.dueDate,
            reference_link: updatedRequest.deliverableUrl ?? '',
            checklist: updatedRequest.checklist ?? [],
            updated_at: updatedRequest.updatedAt,
          })
          .eq('id', updatedRequest.id);
        if (legacyErr) throw legacyErr;
      } else if (error) {
        throw error;
      }

      await Promise.all([
        dataService.auditLogs.append(auditEntry),
        syncRequestMetaBundleToCloud(auditEntry.actorName),
      ]);
    },

    async remove(requestId: string, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      await Promise.allSettled([
        supabase.from('subtasks').delete().eq('request_id', requestId),
        supabase.from('task_comments').delete().eq('request_id', requestId),
      ]);
      const { error } = await supabase
        .from('operations_data')
        .delete()
        .eq('id', requestId);
      if (error && isMissingTableError(error)) {
        const { error: legacyErr } = await supabase
          .from('nexops_requests')
          .delete()
          .eq('id', requestId);
        if (legacyErr) throw legacyErr;
      } else if (error) {
        throw error;
      }
      if (auditEntry) {
        await dataService.auditLogs.append(auditEntry);
      }
    },
  },

  // -------------------------------------------------------------------------
  // 3. QA Verification Checklists (Synced via `nexops_system_state` request_meta)
  // -------------------------------------------------------------------------
  checklists: {
    async updateRequestChecklist(
      requestId: string,
      updatedChecklist: ChecklistItem[],
      updatedAt: string,
      auditEntry: AuditEvent,
    ): Promise<void> {
      saveRequestMeta(requestId, { checklist: updatedChecklist, updatedAt });
      if (!supabase) {
        return;
      }

      await Promise.all([
        syncRequestMetaBundleToCloud(auditEntry.actorName),
        dataService.auditLogs.append(auditEntry),
      ]);
    },
  },

  // -------------------------------------------------------------------------
  // 4. Immutable Audit Logs (`audit_logs` + `nexops_audit_logs`)
  // -------------------------------------------------------------------------
  auditLogs: {
    async list(): Promise<AuditEvent[]> {
      if (!supabase) {
        return readWorkspaceState().globalAuditLogs;
      }
      const [legacyRes, nextRes] = await Promise.all([
        supabase.from('nexops_audit_logs').select('*').order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }),
      ]);
      if (legacyRes.error && nextRes.error) throw legacyRes.error;
      const members = readWorkspaceState().teamMembers;
      const merged = new Map<string, AuditEvent>();
      if (!legacyRes.error) {
        for (const row of (legacyRes.data ?? []) as NexOpsAuditDbRow[]) {
          merged.set(row.id, mapDbAudit(row, members));
        }
      }
      if (!nextRes.error) {
        for (const row of (nextRes.data ?? []) as NexOpsAuditDbRow[]) {
          merged.set(row.id, mapDbAudit(row, members));
        }
      }
      return Array.from(merged.values()).sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );
    },

    async append(event: AuditEvent): Promise<void> {
      if (!supabase) {
        return;
      }

      const tryInsertAudit = async (
        tableName: 'nexops_audit_logs' | 'audit_logs',
        includeEmail: boolean,
      ): Promise<unknown | null> => {
        const primaryRow = toSafeAuditRow(event, includeEmail, false);
        const first = await mutateWithColumnStripping('insert', tableName, primaryRow);
        if (!first.error) return null;
        if (isMissingTableError(first.error)) return first.error;
        if (isConstraintViolationError(first.error)) {
          const legacyRow = toSafeAuditRow(event, includeEmail, true);
          const second = await mutateWithColumnStripping('insert', tableName, legacyRow);
          return second.error;
        }
        return first.error;
      };

      const [legacyErr, nextErr] = await Promise.all([
        tryInsertAudit('nexops_audit_logs', false),
        tryInsertAudit('audit_logs', true),
      ]);

      if (legacyErr && nextErr) {
        console.warn(
          '[NexOps Audit] Non-blocking cloud audit log deferred:',
          extractSupabaseErrorMessage(nextErr || legacyErr),
        );
      }
    },
  },

  // -------------------------------------------------------------------------
  // 5. Projects & Clients (`nexops_projects`)
  // -------------------------------------------------------------------------
  projects: {
    async upsert(project: CompanyProject, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await mutateWithColumnStripping(
        'upsert',
        'nexops_projects',
        toProjectDbRow(project) as unknown as Record<string, unknown>,
        { onConflict: 'id' },
      );
      if (error) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },

    async remove(projectId: string, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await supabase
        .from('nexops_projects')
        .delete()
        .eq('id', projectId);
      if (error) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  // -------------------------------------------------------------------------
  // 6. Assets & Inventory (`nexops_assets`)
  // -------------------------------------------------------------------------
  assets: {
    async upsert(asset: CompanyAsset, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await mutateWithColumnStripping(
        'upsert',
        'nexops_assets',
        toAssetDbRow(asset) as unknown as Record<string, unknown>,
        { onConflict: 'id' },
      );
      if (error) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  // -------------------------------------------------------------------------
  // 7. Corporate SOP & Knowledge Vault (`nexops_sops` + `nexops_system_state` metadata)
  // -------------------------------------------------------------------------
  sops: {
    async upsert(
      sop: SopDocument,
      auditEntry?: AuditEvent,
      allSops?: SopDocument[],
    ): Promise<void> {
      if (!supabase) return;
      const { error } = await mutateWithColumnStripping(
        'upsert',
        'nexops_sops',
        toSopDbRow(sop) as unknown as Record<string, unknown>,
        { onConflict: 'id' },
      );
      if (error) throw error;
      if (
        allSops ||
        sop.versions ||
        sop.approvalStamp ||
        sop.workflowStatus ||
        sop.rejectionReason ||
        sop.reviewedBy
      ) {
        const metaBundle: Record<
          string,
          {
            versions?: DocumentVersionEntry[];
            approvalStamp?: DigitalApprovalStamp;
            workflowStatus?: WorkflowApprovalStatus;
            rejectionReason?: string;
            reviewedBy?: string;
            reviewedAt?: string;
          }
        > = {};
        for (const item of allSops ?? [sop]) {
          if (
            item.versions?.length ||
            item.approvalStamp ||
            item.workflowStatus ||
            item.rejectionReason ||
            item.reviewedBy
          ) {
            metaBundle[item.id] = {
              versions: item.versions,
              approvalStamp: item.approvalStamp,
              workflowStatus: item.workflowStatus,
              rejectionReason: item.rejectionReason,
              reviewedBy: item.reviewedBy,
              reviewedAt: item.reviewedAt,
            };
          }
        }
        await dataService.systemState
          .upsertKey(SYSTEM_STATE_KEYS.SOP_METADATA, metaBundle, sop.authorName)
          .catch(() => {});
      }
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  // -------------------------------------------------------------------------
  // 8. Leave & Time-Off Approvals (`leave_requests` + `nexops_leaves`)
  // -------------------------------------------------------------------------
  leaves: {
    async upsert(leave: LeaveRequest, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const [legacyRes, nextRes] = await Promise.all([
        mutateWithColumnStripping(
          'upsert',
          'nexops_leaves',
          toLeaveDbRow(leave) as unknown as Record<string, unknown>,
          { onConflict: 'id' },
        ),
        mutateWithColumnStripping(
          'upsert',
          'leave_requests',
          toLeaveRequestsDbRow(leave) as unknown as Record<string, unknown>,
          { onConflict: 'id' },
        ),
      ]);
      if (legacyRes.error && nextRes.error) throw legacyRes.error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  // -------------------------------------------------------------------------
  // 8b. Staff Attendance (`attendance_logs`)
  // -------------------------------------------------------------------------
  attendance: {
    async upsert(log: AttendanceLog, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await mutateWithColumnStripping(
        'upsert',
        'attendance_logs',
        toAttendanceDbRow(log) as unknown as Record<string, unknown>,
        { onConflict: 'id' },
      );
      if (error && !isMissingTableError(error)) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  // -------------------------------------------------------------------------
  // 8c. Company Notice Board (`announcements` + `nexops_system_state`)
  // -------------------------------------------------------------------------
  announcements: {
    async upsert(
      announcement: CompanyAnnouncement,
      allAnnouncements: CompanyAnnouncement[],
      auditEntry?: AuditEvent,
    ): Promise<void> {
      if (!supabase) return;
      await Promise.all([
        mutateWithColumnStripping(
          'upsert',
          'announcements',
          toAnnouncementDbRow(announcement) as unknown as Record<string, unknown>,
          { onConflict: 'id' },
        ).catch(() => ({ error: null })),
        dataService.systemState
          .upsertKey(SYSTEM_STATE_KEYS.ANNOUNCEMENTS, allAnnouncements, announcement.publishedBy)
          .catch(() => {}),
      ]);
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },

    async remove(
      announcementId: string,
      remainingAnnouncements: CompanyAnnouncement[],
      actorName: string,
      auditEntry?: AuditEvent,
    ): Promise<void> {
      if (!supabase) return;
      await Promise.all([
        supabase.from('announcements').delete().eq('id', announcementId),
        dataService.systemState
          .upsertKey(SYSTEM_STATE_KEYS.ANNOUNCEMENTS, remainingAnnouncements, actorName)
          .catch(() => {}),
      ]);
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  // -------------------------------------------------------------------------
  // 8c-2. Team Feedback & Polls (`nexops_system_state` TEAM_POLLS)
  // -------------------------------------------------------------------------
  polls: {
    async saveAll(
      polls: TeamPoll[],
      actorName?: string,
      auditEntry?: AuditEvent,
    ): Promise<void> {
      if (!supabase) return;
      await dataService.systemState.upsertKey(
        SYSTEM_STATE_KEYS.TEAM_POLLS,
        normalizeTeamPolls(polls),
        actorName,
      );
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },

    async castVote(
      pollId: string,
      voterKey: string,
      optionId: string,
      localPolls: TeamPoll[],
      actorName?: string,
    ): Promise<TeamPoll[]> {
      const cleanVoter = voterKey.trim().toLowerCase();
      const applyLocal = (list: TeamPoll[]) =>
        list.map((p) => {
          if (p.id !== pollId) return p;
          if (!p.options.some((o) => o.id === optionId)) return p;
          return {
            ...p,
            votesByUser: {
              ...p.votesByUser,
              [cleanVoter]: optionId,
            },
          };
        });

      if (!supabase || !cleanVoter) {
        return applyLocal(localPolls);
      }

      let basePolls = localPolls;
      try {
        const remote = await dataService.systemState.getKey<TeamPoll[]>(SYSTEM_STATE_KEYS.TEAM_POLLS);
        if (Array.isArray(remote) && remote.length > 0) {
          basePolls = normalizeTeamPolls(remote);
        }
      } catch {
        // Use local snapshot when cloud read fails
      }

      const mergedPolls = applyLocal(basePolls);
      await dataService.systemState.upsertKey(
        SYSTEM_STATE_KEYS.TEAM_POLLS,
        mergedPolls,
        actorName,
      );
      return mergedPolls;
    },
  },

  // -------------------------------------------------------------------------
  // 8d. Task Sub-Tasks (`subtasks`) & Threaded Comments (`task_comments`)
  // -------------------------------------------------------------------------
  subtasks: {
    async upsert(subtask: TaskSubtask, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await mutateWithColumnStripping(
        'upsert',
        'subtasks',
        toSubtaskDbRow(subtask) as unknown as Record<string, unknown>,
        { onConflict: 'id' },
      );
      if (error && !isMissingTableError(error)) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },

    async remove(subtaskId: string, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await supabase.from('subtasks').delete().eq('id', subtaskId);
      if (error && !isMissingTableError(error)) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  taskComments: {
    async create(comment: TaskComment, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await mutateWithColumnStripping(
        'insert',
        'task_comments',
        toTaskCommentDbRow(comment) as unknown as Record<string, unknown>,
      );
      if (error && !isMissingTableError(error)) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  // -------------------------------------------------------------------------
  // 8e. Department Document Vault (`document_vault` + Supabase Storage)
  // -------------------------------------------------------------------------
  documentVault: {
    async uploadFile(
      file: File,
      meta: { id: string; folder: DocumentVaultFolder; department: Department },
    ): Promise<{
      url?: string;
      fileDataUrl?: string;
      storageBucket?: string;
      storagePath?: string;
      storageProvider: 'supabase_storage' | 'cloud_metadata';
    }> {
      const lowerName = file.name.trim().toLowerCase();
      const lowerMime = (file.type || '').trim().toLowerCase();
      if (
        lowerMime.includes('svg') ||
        lowerMime.includes('html') ||
        lowerMime.includes('javascript') ||
        /\.(svg|html?|xhtml|js|mjs|cjs)$/i.test(lowerName)
      ) {
        throw new Error(
          'Unsupported file type for security reasons. Please upload PDF, Office documents, CSV, ZIP, or standard PNG/JPG/WebP images.',
        );
      }

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const folderSlug = meta.folder.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const deptSlug = meta.department.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const storagePath = `${deptSlug}/${folderSlug}/${meta.id}-${safeName}`;

      if (supabase) {
        const candidateBuckets = ['document-vault', 'nexops-vault'];
        for (const bucket of candidateBuckets) {
          try {
            const { error: uploadErr } = await supabase.storage
              .from(bucket)
              .upload(storagePath, file, {
                cacheControl: '3600',
                upsert: true,
                contentType: file.type || 'application/octet-stream',
              });
            if (!uploadErr) {
              const { data: pubData } = supabase.storage.from(bucket).getPublicUrl(storagePath);
              const publicUrl = pubData?.publicUrl;
              if (publicUrl) {
                return {
                  url: publicUrl,
                  storageBucket: bucket,
                  storagePath,
                  storageProvider: 'supabase_storage',
                };
              }
            }
          } catch {
            // Try next bucket or metadata fallback
          }
        }
      }

      // Fallback when Supabase Storage bucket is not pre-configured or offline
      let fileDataUrl: string | undefined;
      if (file.size <= 3 * 1024 * 1024) {
        fileDataUrl = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(typeof reader.result === 'string' ? reader.result : undefined);
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(file);
        });
      }

      return {
        fileDataUrl,
        storageProvider: 'cloud_metadata',
      };
    },

    async upsert(
      item: DocumentVaultItem,
      auditEntry?: AuditEvent,
      allDocs?: DocumentVaultItem[],
    ): Promise<void> {
      if (!supabase) return;
      let dbErr: unknown = null;
      try {
        const { error } = await supabase
          .from('document_vault')
          .upsert(toVaultDocumentDbRow(item), { onConflict: 'id' });
        if (error) dbErr = error;
      } catch (err) {
        dbErr = err;
      }

      if (allDocs) {
        const lightweightDocs = allDocs.map((d) => ({
          ...d,
          fileDataUrl:
            d.fileDataUrl && d.fileDataUrl.length <= 262144 ? d.fileDataUrl : undefined,
        }));
        await dataService.systemState
          .upsertKey(SYSTEM_STATE_KEYS.DOCUMENT_VAULT, lightweightDocs, item.uploadedBy)
          .catch(() => {
            if (dbErr) throw dbErr;
          });
      } else if (dbErr) {
        throw dbErr;
      }

      if (auditEntry) await dataService.auditLogs.append(auditEntry).catch(() => {});
    },

    async remove(
      itemId: string,
      auditEntry?: AuditEvent,
      targetItem?: DocumentVaultItem,
      remainingDocs?: DocumentVaultItem[],
    ): Promise<void> {
      if (!supabase) return;

      if (targetItem?.storageBucket && targetItem?.storagePath) {
        await supabase.storage
          .from(targetItem.storageBucket)
          .remove([targetItem.storagePath])
          .catch(() => {});
      }

      let dbErr: unknown = null;
      try {
        const { error } = await supabase.from('document_vault').delete().eq('id', itemId);
        if (error) dbErr = error;
      } catch (err) {
        dbErr = err;
      }

      if (remainingDocs) {
        const lightweightDocs = remainingDocs.map((d) => ({
          ...d,
          fileDataUrl:
            d.fileDataUrl && d.fileDataUrl.length <= 262144 ? d.fileDataUrl : undefined,
        }));
        await dataService.systemState
          .upsertKey(SYSTEM_STATE_KEYS.DOCUMENT_VAULT, lightweightDocs, auditEntry?.actorName)
          .catch(() => {
            if (dbErr) throw dbErr;
          });
      } else if (dbErr) {
        throw dbErr;
      }

      if (auditEntry) await dataService.auditLogs.append(auditEntry).catch(() => {});
    },
  },

  // -------------------------------------------------------------------------
  // 9. Meeting Minutes & Action Items (`nexops_system_state` + `nexops_moms`)
  // -------------------------------------------------------------------------
  meetings: {
    async upsert(meeting: MeetingMinute, auditEntry?: AuditEvent): Promise<void> {
      await dataService.comms.saveMeetSession(meeting, meeting.facilitator, auditEntry);
    },

    async remove(
      meetingId: string,
      remainingMeetings: MeetingMinute[],
      actorName: string,
      auditEntry?: AuditEvent,
    ): Promise<void> {
      const local = readWorkspaceState();
      writeWorkspaceState({
        ...local,
        meetings: remainingMeetings,
      });
      if (!supabase) return;
      await Promise.all([
        supabase.from('nexops_moms').delete().eq('id', meetingId),
        dataService.systemState
          .upsertKey(SYSTEM_STATE_KEYS.MEET_CALL_CARDS, remainingMeetings, actorName)
          .catch(() => {}),
      ]);
      if (auditEntry) await dataService.auditLogs.append(auditEntry).catch(() => {});
    },
  },

  // -------------------------------------------------------------------------
  // 10. System State Key-Value Store (`nexops_system_state`)
  // -------------------------------------------------------------------------
  systemState: {
    async getKey<T = unknown>(stateKey: string): Promise<T | null> {
      if (!supabase) return null;
      const { data, error } = await supabase
        .from('nexops_system_state')
        .select('payload')
        .eq('state_key', stateKey)
        .maybeSingle();
      if (error) {
        console.warn(
          `[NexOps Cloud Sync] Failed reading nexops_system_state[${stateKey}]:`,
          extractSupabaseErrorMessage(error),
        );
        return null;
      }
      return (data?.payload as T) ?? null;
    },

    async upsertKey(stateKey: string, payload: unknown, updatedBy?: string): Promise<void> {
      if (!supabase) return;
      const now = new Date().toISOString();
      const { error } = await mutateWithColumnStripping(
        'upsert',
        'nexops_system_state',
        {
          state_key: stateKey,
          payload,
          updated_by: updatedBy ?? null,
          updated_at: now,
        },
        { onConflict: 'state_key' },
      );
      if (error) {
        if (isMissingTableError(error)) {
          console.warn(
            `[NexOps Cloud Sync] Shared cloud state table unavailable for ${stateKey}; keeping local copy.`,
          );
          return;
        }
        throw new Error(extractSupabaseErrorMessage(error));
      }
    },
  },

  // -------------------------------------------------------------------------
  // 10b. Workspace Interactive Studio Persistence (Docs / Sheets / Forms)
  // -------------------------------------------------------------------------
  workspaceStudio: {
    loadLocal<T>(toolType: string, docId: string): T | null {
      try {
        const raw = localStorage.getItem(`nexops_studio_${toolType}_${docId}`);
        if (!raw) return null;
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },

    async fetchCloud<T>(toolType: string, docId: string): Promise<T | null> {
      const key = `nexops_studio_${toolType}_${docId}`;
      const cloud = await dataService.systemState.getKey<T>(key);
      if (cloud) {
        try {
          localStorage.setItem(key, JSON.stringify(cloud));
        } catch {
          // Ignore quota error
        }
      }
      return cloud;
    },

    async save<T>(toolType: string, docId: string, content: T, updatedBy?: string): Promise<void> {
      const key = `nexops_studio_${toolType}_${docId}`;
      try {
        localStorage.setItem(key, JSON.stringify(content));
      } catch {
        // Ignore quota error
      }
      if (supabase) {
        await dataService.systemState.upsertKey(key, content, updatedBy).catch(() => {});
      }
    },
  },

  // -------------------------------------------------------------------------
  // 11. User Profiles & Supabase Storage Avatars (`profiles` + `avatars` bucket)
  // -------------------------------------------------------------------------
  profile: {
    getPendingAvatarSync(): PendingAvatarSyncRecord | null {
      return readPendingAvatarSync();
    },

    markLocalAvatarRemoved(user: TeamMember, nextDirectory?: TeamMember[]): void {
      const cleanEmail = user.email.trim().toLowerCase();
      const cleanId = user.id.trim().toLowerCase();
      const now = new Date().toISOString();

      if (cleanEmail) {
        writeLocalUserAvatarEntry(cleanEmail, null, now);
      }
      if (cleanId && cleanId !== cleanEmail) {
        writeLocalUserAvatarEntry(cleanId, null, now);
      }

      if (supabase) {
        writePendingAvatarSync({
          action: 'remove',
          userId: user.id,
          email: cleanEmail || cleanId,
          userName: user.name,
          avatarUrl: null,
          updatedAt: now,
        });
      }

      const local = readWorkspaceState();
      const updatedMembers = sortTeamMembersStable(
        (nextDirectory ?? local.teamMembers).map((m) =>
          m.id === user.id || (cleanEmail && m.email.trim().toLowerCase() === cleanEmail)
            ? { ...m, avatarUrl: undefined }
            : m,
        ),
      );
      writeWorkspaceState({
        ...local,
        teamMembers: updatedMembers,
      });

      const sess = dataService.auth.loadSessionSync();
      if (
        sess &&
        (sess.userId === user.id ||
          (cleanEmail && sess.userEmail?.trim().toLowerCase() === cleanEmail))
      ) {
        dataService.auth.saveSessionSync({ ...sess, avatarUrl: undefined });
      }
    },

    async syncAvatarPayloadToCloud(
      user: TeamMember,
      resolvedUrl: string | undefined,
      nextDirectory?: TeamMember[],
    ): Promise<{ cloudSynced: boolean; syncError?: string }> {
      const cleanEmail = user.email.trim().toLowerCase();
      const cleanId = user.id.trim().toLowerCase();
      const avatarKey = cleanEmail || cleanId;
      const now = new Date().toISOString();

      if (cleanEmail) {
        writeLocalUserAvatarEntry(cleanEmail, resolvedUrl ?? null, now);
      }
      if (cleanId && cleanId !== cleanEmail) {
        writeLocalUserAvatarEntry(cleanId, resolvedUrl ?? null, now);
      }

      if (!supabase) {
        writePendingAvatarSync(null);
        return { cloudSynced: true };
      }

      writePendingAvatarSync({
        action: resolvedUrl ? 'upload' : 'remove',
        userId: user.id,
        email: cleanEmail || avatarKey,
        userName: user.name,
        avatarUrl: resolvedUrl ?? null,
        updatedAt: now,
      });

      let avatarMapSynced = false;
      let profileRowSynced = false;
      let directorySynced = false;
      let lastFailure: unknown = null;

      try {
        await retrySupabaseWrite(
          `nexops_system_state[${SYSTEM_STATE_KEYS.USER_AVATARS}]`,
          async () => {
            const existingRaw = await dataService.systemState.getKey(
              SYSTEM_STATE_KEYS.USER_AVATARS,
            );
            const merged = normalizeUserAvatarsMap(existingRaw);
            if (cleanEmail) {
              merged[cleanEmail] = {
                avatarUrl: resolvedUrl ?? null,
                updatedAt: now,
              };
            }
            if (cleanId && cleanId !== cleanEmail) {
              merged[cleanId] = {
                avatarUrl: resolvedUrl ?? null,
                updatedAt: now,
              };
            }
            await dataService.systemState.upsertKey(
              SYSTEM_STATE_KEYS.USER_AVATARS,
              merged,
              user.name,
            );
          },
          1,
          800,
        );
        avatarMapSynced = true;
      } catch (err) {
        lastFailure = err;
      }

      try {
        await upsertProfileRecord({ ...user, avatarUrl: resolvedUrl });
        profileRowSynced = true;
      } catch (err) {
        lastFailure = lastFailure ?? err;
      }

      if (nextDirectory) {
        try {
          await dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.TEAM_DIRECTORY,
            nextDirectory,
            user.name,
          );
          directorySynced = true;
        } catch (err) {
          lastFailure = lastFailure ?? err;
        }
      }

      // Only mirror short HTTP(S) URLs or explicit null into Supabase Auth JWT metadata
      if (!resolvedUrl || resolvedUrl.startsWith('http://') || resolvedUrl.startsWith('https://')) {
        try {
          const { data: sessionRes } = await supabase.auth.getSession();
          if (sessionRes.session) {
            await supabase.auth.updateUser({ data: { avatar_url: resolvedUrl ?? null } });
          }
        } catch {
          // Non-blocking auth metadata sync
        }
      }

      const cloudSynced = avatarMapSynced && (profileRowSynced || directorySynced || !nextDirectory);
      if (cloudSynced) {
        writePendingAvatarSync(null);
        return { cloudSynced: true };
      }

      const syncError = extractSupabaseErrorMessage(lastFailure);
      writePendingAvatarSync({
        action: resolvedUrl ? 'upload' : 'remove',
        userId: user.id,
        email: cleanEmail || avatarKey,
        userName: user.name,
        avatarUrl: resolvedUrl ?? null,
        updatedAt: now,
      });
      return { cloudSynced: false, syncError };
    },

    async uploadAvatar(
      user: TeamMember,
      file: File,
      nextDirectoryBuilder?: (avatarUrl: string) => TeamMember[],
    ): Promise<AvatarSyncResult> {
      const prepared = await prepareAvatarUploadAsset(file);
      const cleanEmail = user.email.trim().toLowerCase();
      const avatarKey = cleanEmail || user.id.trim().toLowerCase();
      const now = new Date().toISOString();

      let resolvedUrl = prepared.dataUrl;
      let storageTier: AvatarSyncResult['storageTier'] = supabase
        ? 'cloud_state'
        : 'local_only';

      if (supabase) {
        const safeUserId = (user.id || cleanEmail || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
        const filePath = `${safeUserId}/avatar-${Date.now()}.${prepared.extension}`;
        try {
          await retrySupabaseWrite(
            'storage.avatars.upload',
            async () => {
              const { error: uploadErr } = await supabase!.storage
                .from('avatars')
                .upload(filePath, prepared.blob, {
                  cacheControl: '3600',
                  upsert: true,
                  contentType: prepared.contentType,
                });
              if (uploadErr) throw uploadErr;
            },
            1,
            700,
          );
          const { data: pubData } = supabase.storage.from('avatars').getPublicUrl(filePath);
          if (pubData?.publicUrl) {
            resolvedUrl = pubData.publicUrl;
            storageTier = 'supabase_storage';
          }
        } catch (storageErr) {
          // Seamlessly fall back to persisting the compressed avatar in cloud workspace state & profile table
          console.warn(
            '[NexOps Avatar Sync] Storage bucket unavailable or restricted; using compressed cloud profile fallback:',
            extractSupabaseErrorMessage(storageErr),
          );
        }
      }

      const nextDirectory = nextDirectoryBuilder ? nextDirectoryBuilder(resolvedUrl) : undefined;
      if (avatarKey) {
        writeLocalUserAvatarEntry(avatarKey, resolvedUrl, now);
      }

      const syncOutcome = await dataService.profile.syncAvatarPayloadToCloud(
        user,
        resolvedUrl,
        nextDirectory,
      );

      if (!syncOutcome.cloudSynced) {
        return {
          avatarUrl: resolvedUrl,
          cloudSynced: false,
          storageTier: 'local_only',
          syncError: syncOutcome.syncError,
        };
      }

      return {
        avatarUrl: resolvedUrl,
        cloudSynced: true,
        storageTier,
      };
    },

    async removeAvatar(
      user: TeamMember,
      nextDirectory?: TeamMember[],
    ): Promise<AvatarSyncResult> {
      const currentUrl = user.avatarUrl || '';
      if (supabase && currentUrl) {
        const marker = '/storage/v1/object/public/avatars/';
        const idx = currentUrl.indexOf(marker);
        if (idx !== -1) {
          const objectPath = decodeURIComponent(currentUrl.slice(idx + marker.length).split('?')[0]);
          if (objectPath) {
            await supabase.storage.from('avatars').remove([objectPath]).catch(() => {});
          }
        }
      }

      const syncOutcome = await dataService.profile.syncAvatarPayloadToCloud(
        user,
        undefined,
        nextDirectory,
      );

      if (!syncOutcome.cloudSynced) {
        return {
          avatarUrl: undefined,
          cloudSynced: false,
          storageTier: 'local_only',
          syncError: syncOutcome.syncError,
        };
      }

      return {
        avatarUrl: undefined,
        cloudSynced: true,
        storageTier: supabase ? 'cloud_state' : 'local_only',
      };
    },

    async retryPendingAvatarSync(
      user: TeamMember,
      nextDirectory?: TeamMember[],
    ): Promise<AvatarSyncResult> {
      const pending = readPendingAvatarSync();
      const targetEmail = (pending?.email || user.email).trim().toLowerCase();
      const targetMember =
        nextDirectory?.find(
          (m) => m.email.trim().toLowerCase() === targetEmail || m.id === user.id,
        ) ?? user;

      const resolvedUrl = pending
        ? pending.action === 'remove'
          ? undefined
          : pending.avatarUrl || targetMember.avatarUrl || undefined
        : targetMember.avatarUrl || undefined;

      const syncOutcome = await dataService.profile.syncAvatarPayloadToCloud(
        targetMember,
        resolvedUrl,
        nextDirectory,
      );

      return {
        avatarUrl: resolvedUrl,
        cloudSynced: syncOutcome.cloudSynced,
        storageTier: !syncOutcome.cloudSynced
          ? 'local_only'
          : resolvedUrl?.startsWith('http')
            ? 'supabase_storage'
            : supabase
              ? 'cloud_state'
              : 'local_only',
        syncError: syncOutcome.syncError,
      };
    },
  },

  // -------------------------------------------------------------------------
  // 12. Workspace Tools — Gmail Sent Logs (`nexops_workspace_emails`)
  // -------------------------------------------------------------------------
  workspaceEmails: {
    async append(emailLog: WorkspaceEmailLog): Promise<void> {
      if (!supabase) return;
      const { error } = await mutateWithColumnStripping(
        'upsert',
        'nexops_workspace_emails',
        toWorkspaceEmailDbRow(emailLog) as unknown as Record<string, unknown>,
        { onConflict: 'id' },
      );
      if (error && !isMissingTableError(error)) throw error;
    },
  },

  // -------------------------------------------------------------------------
  // 13. Workspace Tools — Shared Google Docs, Sheets & Forms (`nexops_workspace_links`)
  // -------------------------------------------------------------------------
  workspaceLinks: {
    async upsert(link: WorkspaceSavedLink, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await mutateWithColumnStripping(
        'upsert',
        'nexops_workspace_links',
        toWorkspaceLinkDbRow(link) as unknown as Record<string, unknown>,
        { onConflict: 'id' },
      );
      if (error && !isMissingTableError(error)) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },

    async remove(linkId: string, auditEntry?: AuditEvent): Promise<void> {
      if (!supabase) return;
      const { error } = await supabase
        .from('nexops_workspace_links')
        .delete()
        .eq('id', linkId);
      if (error && !isMissingTableError(error)) throw error;
      if (auditEntry) await dataService.auditLogs.append(auditEntry);
    },
  },

  // -------------------------------------------------------------------------
  // 14. Team Directory, RBAC Roles & Admin Approvals (`user_access` + `nexops_system_state`)
  // -------------------------------------------------------------------------
  team: {
    async fetchProfilesFromCloud(existingMembers?: TeamMember[]): Promise<TeamMember[]> {
      const local = readWorkspaceState();
      const base = (existingMembers ?? local.teamMembers).filter((m) => !isLegacyDemoMember(m));
      if (!supabase) {
        return base.map((m, idx) => enforceMemberInvariants(m, idx));
      }

      const [profilesRes, presencePayload, avatarPayload] = await Promise.all([
        supabase.from('user_access').select('*').order('created_at', { ascending: false }),
        dataService.systemState.getKey<Record<string, string>>(SYSTEM_STATE_KEYS.USER_PRESENCE),
        dataService.systemState.getKey(SYSTEM_STATE_KEYS.USER_AVATARS),
      ]);
      let resolvedRows = profilesRes.data as NexOpsProfileDbRow[] | null;
      if (profilesRes.error) {
        if (isMissingTableError(profilesRes.error)) {
          const fallbackRes = await supabase
            .from('profiles')
            .select('*')
            .order('updated_at', { ascending: false });
          if (fallbackRes.error) throw fallbackRes.error;
          resolvedRows = fallbackRes.data as NexOpsProfileDbRow[] | null;
        } else {
          throw profilesRes.error;
        }
      }

      const presenceMap = normalizePresenceMap(presencePayload);
      const avatarMap = mergeAvatarMapsWithPendingOverlay(avatarPayload);
      writeLocalUserAvatarsMap(avatarMap);
      const rows = resolvedRows ?? [];
      const mergedByKey = new Map<string, TeamMember>();
      // `user_access` is the authoritative user directory so deleted users do not resurrect from cache
      for (const row of rows) {
        const cleanRowEmail = (row.email ?? '').trim().toLowerCase();
        const key = cleanRowEmail || row.id;
        const existing = base.find(
          (m) => m.id === row.id || (cleanRowEmail && m.email.trim().toLowerCase() === cleanRowEmail),
        );
        const avatarOverride =
          (cleanRowEmail ? avatarMap[cleanRowEmail] : undefined) ??
          avatarMap[row.id.trim().toLowerCase()] ??
          null;
        const mapped = enforceMemberInvariants(
          mapProfileRowToMember(
            row,
            existing,
            presenceMap[key] ?? presenceMap[row.id.trim().toLowerCase()],
            avatarOverride,
          ),
        );
        if (!isLegacyDemoMember(mapped)) {
          mergedByKey.set((mapped.email ?? '').trim().toLowerCase() || mapped.id, mapped);
        }
      }

      const result = sortTeamMembersStable(
        dedupeTeamMembers(
          Array.from(mergedByKey.values()).map((m, idx) =>
            enforceMemberInvariants(m, idx),
          ),
        ),
      );
      writeWorkspaceState({
        ...local,
        teamMembers: result,
      });
      return result;
    },

    async sendPresenceHeartbeat(member: {
      id: string;
      email?: string | null;
      name?: string;
    }): Promise<string> {
      const nowIso = new Date().toISOString();
      const cleanEmail = (member.email ?? '').trim().toLowerCase();
      const local = readWorkspaceState();

      const updatedLocalMembers = local.teamMembers.map((m) =>
        m.id === member.id || (cleanEmail && m.email.trim().toLowerCase() === cleanEmail)
          ? { ...m, lastActive: nowIso, lastActiveAt: nowIso }
          : m,
      );
      writeWorkspaceState({
        ...local,
        teamMembers: updatedLocalMembers,
      });

      if (!supabase) return nowIso;

      let columnMissing = false;
      try {
        const query = cleanEmail
          ? supabase.from('user_access').update({ last_active_at: nowIso }).ilike('email', cleanEmail)
          : supabase.from('user_access').update({ last_active_at: nowIso }).eq('id', member.id);
        const { error } = await query;
        if (error) {
          if (isMissingColumnError(error, 'last_active_at') || isMissingTableError(error)) {
            columnMissing = true;
          }
        }
      } catch (err) {
        if (isMissingColumnError(err, 'last_active_at') || isMissingTableError(err)) {
          columnMissing = true;
        }
      }

      // If `last_active_at` is not yet added in Supabase `user_access`, mirror presence cleanly in `nexops_system_state`
      if (columnMissing && cleanEmail) {
        try {
          const existingMap = normalizePresenceMap(
            await dataService.systemState.getKey(SYSTEM_STATE_KEYS.USER_PRESENCE),
          );
          await dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.USER_PRESENCE,
            { ...existingMap, [cleanEmail]: nowIso },
            member.name || cleanEmail,
          );
        } catch {
          // Graceful non-blocking presence fallback
        }
      }

      return nowIso;
    },

    sendPresenceBeacon(member: {
      id: string;
      email?: string | null;
      name?: string;
    }): string {
      const nowIso = new Date().toISOString();
      const cleanEmail = (member.email ?? '').trim().toLowerCase();
      try {
        const local = readWorkspaceState();
        const updatedLocalMembers = local.teamMembers.map((m) =>
          m.id === member.id || (cleanEmail && m.email.trim().toLowerCase() === cleanEmail)
            ? { ...m, lastActive: nowIso, lastActiveAt: nowIso }
            : m,
        );
        writeWorkspaceState({
          ...local,
          teamMembers: updatedLocalMembers,
        });
      } catch {
        // Ignore storage write errors on unload
      }

      if (hasValidSupabaseConfig && typeof fetch === 'function') {
        try {
          const filter = cleanEmail
            ? `email=ilike.${encodeURIComponent(cleanEmail)}`
            : `id=eq.${encodeURIComponent(member.id)}`;
          const endpoint = `${SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/user_access?${filter}`;
          void fetch(endpoint, {
            method: 'PATCH',
            keepalive: true,
            headers: {
              apikey: SUPABASE_ANON_KEY,
              Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
              'Content-Type': 'application/json',
              Prefer: 'return=minimal',
            },
            body: JSON.stringify({ last_active_at: nowIso }),
          }).catch(() => {});
        } catch {
          // Ignore network beacon errors during page unload
        }
      }

      return nowIso;
    },

    async preApproveUserByEmail(
      payload: {
        email: string;
        fullName?: string;
        department: Department;
        role: Role;
      },
      actorName: string,
      actorRole: Role,
      actorSignOffTitle: string,
      existingMembers?: TeamMember[],
    ): Promise<{ member: TeamMember; alreadyExisted: boolean; auditEntry: AuditEvent }> {
      const cleanEmail = payload.email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('A valid corporate email address is required.');
      }

      const isSuper = isSuperAdminEmail(cleanEmail);
      const requestedRole = normalizeRole(payload.role);
      const effectiveRole: Role = isSuper
        ? 'Admin'
        : requestedRole === 'Editor'
          ? 'Editor'
          : 'Viewer';
      const now = new Date().toISOString();
      const local = readWorkspaceState();
      const directory = existingMembers ?? local.teamMembers;

      let existingRow: NexOpsProfileDbRow | null = null;
      if (supabase) {
        const { data: found, error: lookupErr } = await supabase
          .from('user_access')
          .select('*')
          .ilike('email', cleanEmail)
          .maybeSingle();
        if (lookupErr && isMissingTableError(lookupErr)) {
          const { data: fallbackFound } = await supabase
            .from('profiles')
            .select('*')
            .ilike('email', cleanEmail)
            .maybeSingle();
          if (fallbackFound) existingRow = fallbackFound as NexOpsProfileDbRow;
        } else if (lookupErr) {
          throw lookupErr;
        } else if (found) {
          existingRow = found as NexOpsProfileDbRow;
        }
      }

      const localExisting = directory.find(
        (m) => m.email.trim().toLowerCase() === cleanEmail,
      );
      const alreadyExisted = Boolean(existingRow || localExisting);

      const fallbackName =
        payload.fullName?.trim() ||
        existingRow?.full_name ||
        localExisting?.name ||
        cleanEmail.split('@')[0];

      const effectiveTitle = isSuper
        ? 'Primary Super Administrator'
        : defaultTitleForRole(effectiveRole);

      const member: TeamMember = enforceMemberInvariants({
        id: existingRow?.id || localExisting?.id || `pre-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        employeeId:
          existingRow?.employee_id ||
          localExisting?.employeeId ||
          deriveEmployeeCode(cleanEmail),
        name: fallbackName,
        email: cleanEmail,
        role: effectiveRole,
        approvalStatus: 'approved',
        isSuperAdmin: isSuper,
        approvedBy: actorName,
        approvedAt: now,
        department: payload.department || existingRow?.department || localExisting?.department || DEFAULT_DEPARTMENTS[0],
        title: effectiveTitle,
        signOffTitle: localExisting?.signOffTitle || effectiveTitle,
        avatarUrl: localExisting?.avatarUrl,
        active: true,
        lastActive: existingRow?.last_active_at || localExisting?.lastActiveAt || '',
        lastActiveAt: existingRow?.last_active_at || localExisting?.lastActiveAt || undefined,
      });

      const auditEntry: AuditEvent = {
        id: `aud-preapprove-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        requestId: 'TEAM-PREAPPROVE',
        timestamp: now,
        actorName,
        actorRole,
        actorSignOffTitle,
        actionType: 'Role Changed',
        details: alreadyExisted
          ? `Admin ${actorName} approved & assigned ${effectiveRole} access for ${member.name} (${cleanEmail}).`
          : `Admin ${actorName} pre-approved ${cleanEmail} (${effectiveRole} · ${member.department}).`,
      };

      if (supabase) {
        await upsertProfileRecord(member).catch((err) => {
          console.warn(
            '[NexOps Team Sync] Profile row update skipped:',
            extractSupabaseErrorMessage(err),
          );
        });
        const nextDirectory = [
          member,
          ...directory.filter(
            (m) => m.id !== member.id && m.email.trim().toLowerCase() !== cleanEmail,
          ),
        ];
        await Promise.all([
          dataService.auditLogs.append(auditEntry),
          dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.TEAM_DIRECTORY,
            nextDirectory,
            actorName,
          ),
        ]);
      }

      return { member, alreadyExisted, auditEntry };
    },

    async updateMember(
      memberId: string,
      patch: Partial<
        Pick<
          TeamMember,
          | 'employeeId'
          | 'role'
          | 'approvalStatus'
          | 'approvedBy'
          | 'approvedAt'
          | 'department'
          | 'active'
          | 'signOffTitle'
          | 'avatarUrl'
          | 'outOfOffice'
          | 'oooStartDate'
          | 'oooEndDate'
          | 'oooNote'
          | 'delegateApproverId'
          | 'delegateApproverName'
          | 'reportsToId'
          | 'reportsToName'
        >
      >,
      auditEntry: AuditEvent,
      nextDirectory?: TeamMember[],
    ): Promise<void> {
      if (!supabase) return;
      const tasks: Promise<void>[] = [dataService.auditLogs.append(auditEntry)];
      const targetMember = nextDirectory?.find((m) => m.id === memberId);
      if (targetMember) {
        tasks.push(
          upsertProfileRecord(targetMember).catch((err) => {
            if (!nextDirectory) throw err;
            console.warn(
              '[NexOps Team Sync] Profile table sync deferred; directory state synced:',
              extractSupabaseErrorMessage(err),
            );
          }),
        );
      } else {
        const dbPatch: Record<string, unknown> = {};
        if (patch.employeeId !== undefined) dbPatch.employee_id = patch.employeeId;
        if (patch.role !== undefined) dbPatch.role = toDbRole(patch.role);
        if (patch.approvalStatus !== undefined) dbPatch.status = patch.approvalStatus;
        if (patch.department !== undefined) dbPatch.department = patch.department;
        if (Object.keys(dbPatch).length > 0) {
          tasks.push(
            (async () => {
              const workingPatch = { ...dbPatch };
              for (let attempt = 0; attempt < 5; attempt += 1) {
                if (Object.keys(workingPatch).length === 0) return;
                const { error } = await supabase!
                  .from('user_access')
                  .update(workingPatch)
                  .eq('id', memberId);
                if (!error) return;
                if (isMissingTableError(error)) {
                  await supabase!.from('profiles').update(workingPatch).eq('id', memberId);
                  return;
                }
                const missingCol = extractMissingColumnName(error);
                if (missingCol && missingCol in workingPatch) {
                  delete workingPatch[missingCol];
                  continue;
                }
                throw error;
              }
            })(),
          );
        }
      }
      if (nextDirectory) {
        tasks.push(
          dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.TEAM_DIRECTORY,
            nextDirectory,
            auditEntry.actorName,
          ),
        );
      }
      await Promise.all(tasks);
    },

    async createMember(
      member: TeamMember,
      auditEntry: AuditEvent,
      nextDirectory?: TeamMember[],
    ): Promise<void> {
      if (!supabase) return;
      const tasks: Promise<void>[] = [
        dataService.auditLogs.append(auditEntry),
        upsertProfileRecord(member).catch((err) => {
          if (!nextDirectory) throw err;
          console.warn(
            '[NexOps Team Sync] Profile table sync deferred; directory state synced:',
            extractSupabaseErrorMessage(err),
          );
        }),
      ];
      if (nextDirectory) {
        tasks.push(
          dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.TEAM_DIRECTORY,
            nextDirectory,
            auditEntry.actorName,
          ),
        );
      }
      await Promise.all(tasks);
    },

    async deleteMember(
      memberId: string,
      email: string,
      auditEntry: AuditEvent,
      nextDirectory: TeamMember[],
    ): Promise<void> {
      const cleanEmail = email.trim().toLowerCase();
      if (isSuperAdminEmail(cleanEmail)) {
        throw new Error('The Primary Super Admin account cannot be deleted.');
      }

      const local = readWorkspaceState();
      writeWorkspaceState({
        ...local,
        teamMembers: nextDirectory,
      });

      if (!supabase) return;

      const { error: deleteByIdErr } = await supabase
        .from('user_access')
        .delete()
        .eq('id', memberId);
      if (deleteByIdErr && isMissingTableError(deleteByIdErr)) {
        await supabase.from('profiles').delete().eq('id', memberId);
      } else if (deleteByIdErr) {
        throw deleteByIdErr;
      }

      if (cleanEmail) {
        const { error: deleteByEmailErr } = await supabase
          .from('user_access')
          .delete()
          .ilike('email', cleanEmail);
        if (deleteByEmailErr && isMissingTableError(deleteByEmailErr)) {
          await supabase.from('profiles').delete().ilike('email', cleanEmail);
        } else if (deleteByEmailErr) {
          throw deleteByEmailErr;
        }
      }

      await Promise.all([
        dataService.auditLogs.append(auditEntry),
        dataService.systemState.upsertKey(
          SYSTEM_STATE_KEYS.TEAM_DIRECTORY,
          nextDirectory,
          auditEntry.actorName,
        ),
      ]);
    },
  },

  notifications: {
    async create(notification: AppNotification): Promise<void> {
      if (!supabase) return;
      await supabase
        .from('notifications')
        .upsert(toNotificationDbRow(notification), { onConflict: 'id' })
        .then(() => {}, () => {});
    },

    async createMany(notifications: AppNotification[]): Promise<void> {
      if (!supabase || notifications.length === 0) return;
      await supabase
        .from('notifications')
        .upsert(notifications.map(toNotificationDbRow), { onConflict: 'id' })
        .then(() => {}, () => {});
    },

    async markRead(notificationId: string): Promise<void> {
      if (!supabase) return;
      await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', notificationId)
        .then(() => {}, () => {});
    },

    async markAllRead(ids: string[]): Promise<void> {
      if (!supabase || ids.length === 0) return;
      await supabase
        .from('notifications')
        .update({ read: true })
        .in('id', ids)
        .then(() => {}, () => {});
    },

    async clearAll(ids: string[]): Promise<void> {
      if (!supabase || ids.length === 0) return;
      await supabase
        .from('notifications')
        .delete()
        .in('id', ids)
        .then(() => {}, () => {});
    },
  },

  editorChanges: {
    async saveAll(
      changes: PendingEditorChange[],
      updatedBy: string,
      auditEntry?: AuditEvent,
    ): Promise<void> {
      const local = readWorkspaceState();
      writeWorkspaceState({
        ...local,
        pendingEditorChanges: changes,
      });
      if (!supabase) return;
      const tasks: Promise<void>[] = [
        dataService.systemState.upsertKey(
          SYSTEM_STATE_KEYS.PENDING_EDITOR_CHANGES,
          changes,
          updatedBy,
        ),
      ];
      if (auditEntry) {
        tasks.push(dataService.auditLogs.append(auditEntry));
      }
      await Promise.all(tasks);
    },
  },

  comms: {
    purgeLocalCache(): void {
      try {
        for (const storage of [localStorage, sessionStorage]) {
          for (let i = storage.length - 1; i >= 0; i -= 1) {
            const key = storage.key(i);
            if (
              key &&
              (key.startsWith('nexops_user_mails:') || key.startsWith('nexops_user_chats:'))
            ) {
              storage.removeItem(key);
            }
          }
        }
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as NexOpsState;
        if (!parsed || typeof parsed !== 'object') return;
        const purged: NexOpsState = {
          ...parsed,
          corporateMails: [],
          chatMessages: [],
          workspaceEmails: [],
          notifications: [],
          vaultDocuments: [],
          pendingEditorChanges: [],
          recycleBin: [],
          globalAuditLogs: Array.isArray(parsed.globalAuditLogs)
            ? parsed.globalAuditLogs.filter((a) => !isPrivateCommsAuditEvent(a))
            : [],
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(purged));
      } catch {
        // Ignore storage errors on sign-out purge
      }
    },

    async saveCorporateMails(
      mails: CorporateMailMessage[],
      updatedBy?: string,
      _auditEntry?: AuditEvent,
      deletedIds?: string[],
      activeUserEmail?: string | null,
      syncPeers = false,
    ): Promise<CorporateMailMessage[]> {
      const safeEmail =
        sanitizePostgrestEmailFilter(activeUserEmail) ?? getActiveSessionEmailSync();
      if (!safeEmail) return [];

      const scopedIncoming = mails.filter((m) => isStrictMailParticipant(m, safeEmail));
      const local = readWorkspaceState(safeEmail);
      const localMerged = mergeCorporateMails(local.corporateMails, scopedIncoming, deletedIds).filter(
        (m) => isStrictMailParticipant(m, safeEmail),
      );
      writeWorkspaceState(
        {
          ...local,
          corporateMails: localMerged,
        },
        safeEmail,
      );

      if (!supabase) return localMerged;

      const userMailKey = getUserMailStateKey(safeEmail);
      const synced = await retrySupabaseWrite(
        `nexops_system_state[${userMailKey}]`,
        async () => {
          const cloudSelf = await dataService.systemState.getKey<CorporateMailMessage[]>(userMailKey);
          const mergedSelf = mergeCorporateMails(
            Array.isArray(cloudSelf)
              ? cloudSelf.filter((m) => isStrictMailParticipant(m, safeEmail))
              : [],
            scopedIncoming,
            deletedIds,
          ).filter((m) => isStrictMailParticipant(m, safeEmail));

          await dataService.systemState.upsertKey(userMailKey, mergedSelf, updatedBy);

          if (syncPeers) {
            const peerBuckets = new Map<string, CorporateMailMessage[]>();
            for (const mail of scopedIncoming) {
              if (mail.status !== 'sent') continue;
              const candidates = [...(mail.toEmails ?? []), ...(mail.ccEmails ?? [])];
              for (const rawPeer of candidates) {
                const peerEmail = sanitizePostgrestEmailFilter(rawPeer);
                if (!peerEmail || peerEmail === safeEmail) continue;
                if (!isStrictMailParticipant(mail, peerEmail)) continue;
                const list = peerBuckets.get(peerEmail) ?? [];
                list.push(mail);
                peerBuckets.set(peerEmail, list);
              }
            }

            await Promise.all(
              Array.from(peerBuckets.entries()).map(async ([peerEmail, peerMails]) => {
                const peerKey = getUserMailStateKey(peerEmail);
                const existingPeer = await dataService.systemState.getKey<CorporateMailMessage[]>(
                  peerKey,
                );
                const nextPeer = mergeCorporateMails(
                  Array.isArray(existingPeer)
                    ? existingPeer.filter((m) => isStrictMailParticipant(m, peerEmail))
                    : [],
                  peerMails,
                ).filter((m) => isStrictMailParticipant(m, peerEmail));
                await dataService.systemState.upsertKey(peerKey, nextPeer, updatedBy);
              }),
            );
          }

          return mergedSelf;
        },
        2,
        1500,
      );

      const refreshedLocal = readWorkspaceState(safeEmail);
      writeWorkspaceState(
        {
          ...refreshedLocal,
          corporateMails: synced,
        },
        safeEmail,
      );

      return synced;
    },

    async fetchDirectThreadMessages(
      selfEmailInput: string,
      peerEmailInput: string,
    ): Promise<TeamChatMessage[]> {
      const safeSelf = sanitizePostgrestEmailFilter(selfEmailInput);
      const safePeer = sanitizePostgrestEmailFilter(peerEmailInput);
      if (!safeSelf || !safePeer || safeSelf === safePeer) {
        return [];
      }

      const local = readWorkspaceState(safeSelf);
      const localThread = local.chatMessages
        .map(normalizePrivateChatMessage)
        .filter((msg) => isStrictDmThreadMessage(msg, safeSelf, safePeer));

      if (!supabase) {
        return localThread;
      }

      // Query strictly scoped to BOTH participants (sender and receiver)
      const relRes = await supabase
        .from('team_chat_messages')
        .select('*')
        .eq('room_type', 'dm')
        .or(
          `and(sender_email.eq.${safeSelf},receiver_email.eq.${safePeer}),and(sender_email.eq.${safePeer},receiver_email.eq.${safeSelf})`,
        )
        .order('created_at', { ascending: true });

      let relMessages: TeamChatMessage[] = [];
      let relationalTableAvailable = false;
      if (!relRes.error && Array.isArray(relRes.data)) {
        relationalTableAvailable = true;
        relMessages = relRes.data
          .map((row) =>
            row && typeof row === 'object'
              ? mapRelationalChatRow(row as Record<string, unknown>)
              : null,
          )
          .filter((msg): msg is TeamChatMessage =>
            Boolean(msg && isStrictDmThreadMessage(msg, safeSelf, safePeer)),
          );
      } else if (relRes.error && !isMissingRelationError(relRes.error)) {
        throw new Error(
          relRes.error.message || 'Unable to load private conversation from the database.',
        );
      }

      // Merge user-scoped state key as fallback when relational table is not yet provisioned
      let stateMessages: TeamChatMessage[] = [];
      if (!relationalTableAvailable) {
        const userChatKey = getUserChatStateKey(safeSelf);
        const cloudSelfDms = await dataService.systemState.getKey<TeamChatMessage[]>(userChatKey);
        if (Array.isArray(cloudSelfDms)) {
          stateMessages = cloudSelfDms
            .map(normalizePrivateChatMessage)
            .filter((msg) => isStrictDmThreadMessage(msg, safeSelf, safePeer));
        }
      }

      return mergeChatMessages(mergeChatMessages(localThread, stateMessages), relMessages).filter(
        (msg) => isStrictDmThreadMessage(msg, safeSelf, safePeer),
      );
    },

    async saveChatMessages(
      messages: TeamChatMessage[],
      updatedBy?: string,
      activeUserEmail?: string | null,
      syncPeers = true,
    ): Promise<TeamChatMessage[]> {
      const safeEmail =
        sanitizePostgrestEmailFilter(activeUserEmail) ?? getActiveSessionEmailSync();
      const normalizedAll = messages.map(normalizePrivateChatMessage);
      const channelIncoming = normalizedAll.filter(
        (m) => m.roomType === 'channel' && !m.roomId.startsWith('dm:'),
      );
      const dmIncoming = safeEmail
        ? normalizedAll.filter(
            (m) =>
              (m.roomType === 'dm' || m.roomId.startsWith('dm:')) &&
              isStrictChatParticipant(m, safeEmail),
          )
        : [];
      const scopedIncoming = [...channelIncoming, ...dmIncoming];

      if (!supabase) {
        const local = readWorkspaceState(safeEmail);
        const localMerged = mergeChatMessages(local.chatMessages, scopedIncoming).filter((m) =>
          isStrictChatParticipant(m, safeEmail),
        );
        writeWorkspaceState(
          {
            ...local,
            chatMessages: localMerged,
          },
          safeEmail,
        );
        return localMerged;
      }

      // Persist strictly to Supabase FIRST so failures throw cleanly and never fake local sends
      const synced = await retrySupabaseWrite(
        'nexops_chats[strict_scoped]',
        async () => {
          let persistedInRelational = false;
          if (scopedIncoming.length > 0) {
            const relRows = scopedIncoming.map(toRelationalChatRow);
            const relRes = await supabase
              .from('team_chat_messages')
              .upsert(relRows, { onConflict: 'id' });
            if (!relRes.error) {
              persistedInRelational = true;
            } else if (!isMissingRelationError(relRes.error)) {
              throw new Error(
                relRes.error.message || 'Unable to save message due to database permissions.',
              );
            }
          }

          let mergedChannels: TeamChatMessage[] = [];
          if (channelIncoming.length > 0) {
            try {
              const cloudChannels = await dataService.systemState.getKey<TeamChatMessage[]>(
                CHANNEL_CHAT_STATE_KEY,
              );
              mergedChannels = mergeChatMessages(
                Array.isArray(cloudChannels)
                  ? cloudChannels.filter(
                      (m) => m.roomType === 'channel' && !m.roomId.startsWith('dm:'),
                    )
                  : [],
                channelIncoming,
              ).filter((m) => m.roomType === 'channel' && !m.roomId.startsWith('dm:'));
              await dataService.systemState.upsertKey(
                CHANNEL_CHAT_STATE_KEY,
                mergedChannels,
                updatedBy,
              );
            } catch (err) {
              if (!persistedInRelational) throw err;
            }
          }

          let mergedSelfDms: TeamChatMessage[] = [];
          if (safeEmail && dmIncoming.length > 0) {
            try {
              const userChatKey = getUserChatStateKey(safeEmail);
              const cloudSelfDms = await dataService.systemState.getKey<TeamChatMessage[]>(
                userChatKey,
              );
              mergedSelfDms = mergeChatMessages(
                Array.isArray(cloudSelfDms)
                  ? cloudSelfDms.filter((m) => isStrictChatParticipant(m, safeEmail))
                  : [],
                dmIncoming,
              ).filter((m) => isStrictChatParticipant(m, safeEmail));
              await dataService.systemState.upsertKey(userChatKey, mergedSelfDms, updatedBy);
            } catch (err) {
              if (!persistedInRelational) throw err;
            }

            if (syncPeers && !persistedInRelational) {
              const peerBuckets = new Map<string, TeamChatMessage[]>();
              for (const msg of dmIncoming) {
                if (msg.senderEmail.trim().toLowerCase() !== safeEmail) continue;
                const rawPeer = msg.receiverEmail || extractDmPeerEmail(msg.roomId, safeEmail);
                const peerEmail = sanitizePostgrestEmailFilter(rawPeer);
                if (!peerEmail || peerEmail === safeEmail) continue;
                if (!isStrictDmThreadMessage(msg, safeEmail, peerEmail)) continue;
                const list = peerBuckets.get(peerEmail) ?? [];
                list.push(msg);
                peerBuckets.set(peerEmail, list);
              }

              await Promise.all(
                Array.from(peerBuckets.entries()).map(async ([peerEmail, peerMsgs]) => {
                  const peerKey = getUserChatStateKey(peerEmail);
                  const existingPeer = await dataService.systemState.getKey<TeamChatMessage[]>(
                    peerKey,
                  );
                  const nextPeer = mergeChatMessages(
                    Array.isArray(existingPeer)
                      ? existingPeer.filter((m) => isStrictChatParticipant(m, peerEmail))
                      : [],
                    peerMsgs,
                  ).filter((m) => isStrictChatParticipant(m, peerEmail));
                  await dataService.systemState.upsertKey(peerKey, nextPeer, updatedBy);
                }),
              );
            }
          }

          const local = readWorkspaceState(safeEmail);
          const localMerged = mergeChatMessages(local.chatMessages, scopedIncoming).filter((m) =>
            isStrictChatParticipant(m, safeEmail),
          );
          const existingLocalChannels =
            mergedChannels.length > 0
              ? mergedChannels
              : localMerged.filter((m) => m.roomType === 'channel' && !m.roomId.startsWith('dm:'));
          const existingLocalDms =
            mergedSelfDms.length > 0
              ? mergedSelfDms
              : localMerged.filter((m) => m.roomType === 'dm' || m.roomId.startsWith('dm:'));

          return mergeChatMessages(existingLocalChannels, existingLocalDms).filter((m) =>
            isStrictChatParticipant(m, safeEmail),
          );
        },
        2,
        1500,
      );

      const refreshedLocal = readWorkspaceState(safeEmail);
      writeWorkspaceState(
        {
          ...refreshedLocal,
          chatMessages: synced,
        },
        safeEmail,
      );

      return synced;
    },

    async saveMeetSession(
      meeting: MeetingMinute,
      updatedBy?: string,
      auditEntry?: AuditEvent,
    ): Promise<MeetingMinute[]> {
      const local = readWorkspaceState();
      const localMerged = mergeMeetings(local.meetings, [meeting]);
      writeWorkspaceState({
        ...local,
        meetings: localMerged,
      });

      if (!supabase) return localMerged;

      const synced = await retrySupabaseWrite(
        'nexops_system_state[nexops_meet_cards]',
        async () => {
          const cloudMeetings = await dataService.systemState.getKey<MeetingMinute[]>(
            SYSTEM_STATE_KEYS.MEET_CALL_CARDS,
          );
          const merged = mergeMeetings(
            Array.isArray(cloudMeetings) ? cloudMeetings : [],
            [meeting],
          );
          await dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.MEET_CALL_CARDS,
            merged,
            updatedBy,
          );
          return merged;
        },
        2,
        1500,
      );

      const refreshedLocal = readWorkspaceState();
      writeWorkspaceState({
        ...refreshedLocal,
        meetings: mergeMeetings(refreshedLocal.meetings, synced),
      });

      // Mirror non-blockingly to legacy `nexops_moms` and `audit_logs` if present
      void supabase
        .from('nexops_moms')
        .upsert(toMomDbRow(meeting), { onConflict: 'id' })
        .then(({ error }) => {
          if (error) {
            console.warn(
              '[NexOps Meetings] Non-blocking nexops_moms mirror skipped:',
              extractSupabaseErrorMessage(error),
            );
          }
        });

      if (auditEntry) {
        void dataService.auditLogs.append(auditEntry).catch((auditErr) => {
          console.warn(
            '[NexOps Audit] Non-blocking Meet audit log skipped:',
            extractSupabaseErrorMessage(auditErr),
          );
        });
      }

      return synced;
    },
  },

  calendar: {
    async saveEvents(
      events: CalendarEvent[],
      updatedBy?: string,
      auditEntry?: AuditEvent,
      deletedIds?: string[],
    ): Promise<CalendarEvent[]> {
      const local = readWorkspaceState();
      const localMerged = mergeCalendarEvents(local.calendarEvents, events, deletedIds);
      writeWorkspaceState({
        ...local,
        calendarEvents: localMerged,
      });

      if (!supabase) return localMerged;

      const synced = await retrySupabaseWrite(
        'nexops_system_state[nexops_calendar_events]',
        async () => {
          const cloudEvents = await dataService.systemState.getKey<CalendarEvent[]>(
            SYSTEM_STATE_KEYS.CALENDAR_EVENTS,
          );
          const merged = mergeCalendarEvents(
            Array.isArray(cloudEvents) ? cloudEvents : [],
            events,
            deletedIds,
          );
          await dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.CALENDAR_EVENTS,
            merged,
            updatedBy,
          );
          return merged;
        },
        2,
        1500,
      );

      const refreshedLocal = readWorkspaceState();
      writeWorkspaceState({
        ...refreshedLocal,
        calendarEvents: synced,
      });

      if (auditEntry) {
        void dataService.auditLogs.append(auditEntry).catch((auditErr) => {
          console.warn(
            '[NexOps Audit] Non-blocking Calendar audit log skipped:',
            extractSupabaseErrorMessage(auditErr),
          );
        });
      }

      return synced;
    },
  },

  recycleBin: {
    async saveAll(
      items: RecycleBinItem[],
      updatedBy?: string,
      auditEntry?: AuditEvent,
    ): Promise<RecycleBinItem[]> {
      const pruned = pruneExpiredRecycleBin(items);
      const local = readWorkspaceState();
      writeWorkspaceState({
        ...local,
        recycleBin: pruned,
      });

      if (!supabase) return pruned;

      await retrySupabaseWrite(
        'nexops_system_state[nexops_recycle_bin_v1]',
        async () => {
          await dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.RECYCLE_BIN,
            pruned,
            updatedBy,
          );
          return pruned;
        },
        2,
        1500,
      );

      if (auditEntry) {
        void dataService.auditLogs.append(auditEntry).catch(() => {});
      }

      return pruned;
    },
  },

  trips: {
    async saveAll(
      trips: TripRequest[],
      updatedBy?: string,
      auditEntry?: AuditEvent,
    ): Promise<TripRequest[]> {
      const normalized = normalizeTripRequests(trips);
      const local = readWorkspaceState();
      writeWorkspaceState({
        ...local,
        tripRequests: normalized,
      });

      if (!supabase) return normalized;

      await retrySupabaseWrite(
        'nexops_system_state[nexops_trip_requests_v1]',
        async () => {
          await dataService.systemState.upsertKey(
            SYSTEM_STATE_KEYS.TRIP_REQUESTS,
            normalized,
            updatedBy,
          );
          return normalized;
        },
        2,
        1500,
      );

      if (auditEntry) {
        void dataService.auditLogs.append(auditEntry).catch((auditErr) => {
          console.warn(
            '[NexOps Audit] Non-blocking Trip Request audit log skipped:',
            extractSupabaseErrorMessage(auditErr),
          );
        });
      }

      return normalized;
    },
  },
};
