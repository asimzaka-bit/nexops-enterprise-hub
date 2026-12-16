import { ENTERPRISE_EMPLOYEES, EnterpriseEmployeeRecord } from '../data/enterpriseDataset';
import { ApprovalStatus, Role, TeamMember } from '../types/nexops';
import {
  formatPresenceStatus,
  isSuperAdminEmail,
  resolveLivePresenceOverride,
} from './storage';

export type ExecutiveEmployeeSource = 'Test & Workspace' | 'Enterprise Dataset';

export interface UnifiedExecutiveEmployee {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  source: ExecutiveEmployeeSource;
  designation: string;
  signOffTitle: string;
  department: string;
  region: string;
  officeLocation: string;
  role: Role;
  staffCategory: string;
  isManager: boolean;
  isSuperAdmin: boolean;
  active: boolean;
  approvalStatus: ApprovalStatus;
  approvalOutcome: 'Passed' | 'Active' | 'Dropped' | 'Pending' | 'Deactivated';
  salary: number;
  bonuses: number;
  totalCompensation: number;
  currency: 'PKR';
  sinceDate: string;
  extension: string;
  mobile: string;
  lastActive: string;
  approvedBy: string;
  approvedAt: string;
  reportsToId: string;
  reportsToName: string;
  outOfOffice: boolean;
  oooStartDate: string;
  oooEndDate: string;
  oooNote: string;
  delegateApproverId: string;
  delegateApproverName: string;
  avatarUrl?: string;
  presenceLabel: string;
  isOnline: boolean;
}

const REGION_PROFILES: {
  region: string;
  office: string;
  phonePrefix: string;
}[] = [
  {
    region: 'South Asia',
    office: 'Islamabad & Lahore Center · Executive Wing',
    phonePrefix: '+92 51 840',
  },
  {
    region: 'Middle East & GCC',
    office: 'Riyadh & Dubai Hub · Tower A',
    phonePrefix: '+971 4 510',
  },
  {
    region: 'Europe & UK',
    office: 'London Docklands Office · Suite 12',
    phonePrefix: '+44 20 7946',
  },
  {
    region: 'North America',
    office: 'North Tower HQ · Suite 500',
    phonePrefix: '+1 (555) 240',
  },
];

function deterministicHash(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function resolveCompensationForWorkspaceMember(
  member: TeamMember,
  isSuper: boolean,
  matchedDataset?: EnterpriseEmployeeRecord,
): { salary: number; bonuses: number } {
  if (matchedDataset) {
    return {
      salary: matchedDataset.salary,
      bonuses: matchedDataset.bonuses,
    };
  }
  const h = deterministicHash(`${member.email}|${member.employeeId}`);
  const varianceSteps = (h % 9) * 2500;
  const bonusSteps = (h % 7) * 1500;

  if (isSuper) {
    return { salary: 525000, bonuses: 110000 };
  }
  if (member.role === 'Admin') {
    return { salary: 435000 + varianceSteps, bonuses: 82000 + bonusSteps };
  }
  if (member.role === 'Editor') {
    return { salary: 275000 + varianceSteps, bonuses: 46000 + bonusSteps };
  }
  return { salary: 135000 + varianceSteps, bonuses: 21000 + bonusSteps };
}

function mapApprovalStatusToOutcome(
  status: ApprovalStatus,
  active: boolean,
): UnifiedExecutiveEmployee['approvalOutcome'] {
  if (!active || status === 'deactivated') return 'Deactivated';
  if (status === 'rejected') return 'Dropped';
  if (status === 'pending') return 'Pending';
  return 'Passed';
}

function mapDatasetOutcomeToApprovalStatus(
  outcome: EnterpriseEmployeeRecord['approvalOutcome'],
): ApprovalStatus {
  if (outcome === 'Dropped') return 'rejected';
  return 'approved';
}

function formatDateReadable(raw?: string | null): string {
  if (!raw || !raw.trim()) return 'Not Recorded';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

export function buildUnifiedExecutiveEmployees(params: {
  teamMembers: TeamMember[];
  currentUser?: TeamMember;
  onlinePresenceKeys?: Set<string>;
  recentlyOfflineKeys?: Set<string>;
  nowMs?: number;
}): UnifiedExecutiveEmployee[] {
  const {
    teamMembers,
    currentUser,
    onlinePresenceKeys,
    recentlyOfflineKeys,
    nowMs = Date.now(),
  } = params;

  const datasetByEmail = new Map<string, EnterpriseEmployeeRecord>();
  const datasetByCode = new Map<string, EnterpriseEmployeeRecord>();
  for (const emp of ENTERPRISE_EMPLOYEES) {
    datasetByEmail.set(emp.email.trim().toLowerCase(), emp);
    datasetByCode.set(emp.employeeCode.trim().toUpperCase(), emp);
  }

  // Merge currentUser safely into workspace members list without duplicates
  const workspaceMap = new Map<string, TeamMember>();
  const workspaceCodeSet = new Set<string>();
  const workspaceEmailSet = new Set<string>();

  const combinedWorkspace = currentUser
    ? [currentUser, ...teamMembers]
    : [...teamMembers];

  for (const member of combinedWorkspace) {
    const emailKey = (member.email || '').trim().toLowerCase();
    const idKey = (member.id || '').trim();
    const dedupeKey = emailKey || idKey;
    if (!dedupeKey) continue;
    if (!workspaceMap.has(dedupeKey)) {
      workspaceMap.set(dedupeKey, member);
    }
  }

  const workspaceEntries: UnifiedExecutiveEmployee[] = [];

  for (const member of workspaceMap.values()) {
    const emailClean = (member.email || '').trim().toLowerCase();
    const codeClean = (member.employeeId || member.id || 'N/A').trim();
    const codeUpper = codeClean.toUpperCase();

    if (emailClean) workspaceEmailSet.add(emailClean);
    if (codeUpper) workspaceCodeSet.add(codeUpper);

    const matchedDataset =
      (emailClean ? datasetByEmail.get(emailClean) : undefined) ??
      datasetByCode.get(codeUpper);

    const isSuper = Boolean(member.isSuperAdmin || isSuperAdminEmail(member.email));
    const approvalStatus: ApprovalStatus = isSuper
      ? 'approved'
      : member.approvalStatus ?? (member.active ? 'approved' : 'deactivated');

    const { salary, bonuses } = resolveCompensationForWorkspaceMember(
      member,
      isSuper,
      matchedDataset,
    );

    const h = deterministicHash(`${emailClean}|${codeClean}`);
    const regionMeta = REGION_PROFILES[h % REGION_PROFILES.length];

    const ts = member.lastActiveAt || member.lastActive;
    const liveOverride = resolveLivePresenceOverride(
      member,
      onlinePresenceKeys,
      recentlyOfflineKeys,
    );
    const presence = formatPresenceStatus(ts, nowMs, liveOverride);

    const staffCategory = isSuper
      ? 'Executive Leadership'
      : member.role === 'Admin'
        ? 'Executive Leadership'
        : member.role === 'Editor'
          ? 'Department Lead'
          : matchedDataset?.staffCategory ?? 'Full-Time Staff';

    const defaultSince = member.approvedAt
      ? member.approvedAt.slice(0, 10)
      : matchedDataset?.sinceDate ?? '2025-01-15';

    workspaceEntries.push({
      id: member.id,
      employeeCode: codeClean,
      name: member.name,
      email: member.email || 'Not Provided',
      source: 'Test & Workspace',
      designation: member.title || matchedDataset?.designation || member.role,
      signOffTitle: member.signOffTitle || member.title || member.role,
      department: member.department || matchedDataset?.department || 'Operations & QA',
      region: matchedDataset?.region ?? regionMeta.region,
      officeLocation: matchedDataset?.officeLocation ?? regionMeta.office,
      role: member.role,
      staffCategory,
      isManager:
        isSuper ||
        member.role === 'Admin' ||
        member.role === 'Editor' ||
        Boolean(matchedDataset?.isManager),
      isSuperAdmin: isSuper,
      active: member.active,
      approvalStatus,
      approvalOutcome: mapApprovalStatusToOutcome(approvalStatus, member.active),
      salary,
      bonuses,
      totalCompensation: salary + bonuses,
      currency: 'PKR',
      sinceDate: defaultSince,
      extension: matchedDataset?.extension ?? `Ext. ${1100 + (h % 800)}`,
      mobile:
        matchedDataset?.mobile ??
        `${regionMeta.phonePrefix}-${String(1000 + (h % 8999))}`,
      lastActive: presence.label || formatDateReadable(member.lastActiveAt || member.lastActive),
      approvedBy:
        member.approvedBy || (isSuper ? 'System Root Governance' : 'Admin Provisioned'),
      approvedAt: member.approvedAt ? formatDateReadable(member.approvedAt) : 'Active Profile',
      reportsToId: member.reportsToId || '',
      reportsToName:
        member.reportsToName || (isSuper ? 'Board of Directors (Root)' : 'Unassigned'),
      outOfOffice: Boolean(member.outOfOffice),
      oooStartDate: member.oooStartDate || '',
      oooEndDate: member.oooEndDate || '',
      oooNote: member.oooNote || '',
      delegateApproverId: member.delegateApproverId || '',
      delegateApproverName: member.delegateApproverName || '',
      avatarUrl: member.avatarUrl,
      presenceLabel: presence.label,
      isOnline: presence.isOnline,
    });
  }

  // Sort workspace/test accounts cleanly: Super Admin first, then pending/recent test accounts, then alphabetical
  workspaceEntries.sort((a, b) => {
    if (a.isSuperAdmin !== b.isSuperAdmin) return a.isSuperAdmin ? -1 : 1;
    if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  const datasetEntries: UnifiedExecutiveEmployee[] = [];
  for (const emp of ENTERPRISE_EMPLOYEES) {
    const emailLower = emp.email.trim().toLowerCase();
    const codeUpper = emp.employeeCode.trim().toUpperCase();
    if (workspaceEmailSet.has(emailLower) || workspaceCodeSet.has(codeUpper)) {
      continue;
    }

    const mappedRole: Role =
      emp.staffCategory === 'Executive Leadership' && emp.isManager
        ? 'Admin'
        : emp.isManager
          ? 'Editor'
          : 'Viewer';

    const approvalStatus = mapDatasetOutcomeToApprovalStatus(emp.approvalOutcome);
    const active = emp.approvalOutcome !== 'Dropped';

    datasetEntries.push({
      id: emp.id,
      employeeCode: emp.employeeCode,
      name: emp.name,
      email: emp.email,
      source: 'Enterprise Dataset',
      designation: emp.designation,
      signOffTitle: emp.designation,
      department: emp.department,
      region: emp.region,
      officeLocation: emp.officeLocation,
      role: mappedRole,
      staffCategory: emp.staffCategory,
      isManager: emp.isManager,
      isSuperAdmin: false,
      active,
      approvalStatus,
      approvalOutcome: emp.approvalOutcome,
      salary: emp.salary,
      bonuses: emp.bonuses,
      totalCompensation: emp.salary + emp.bonuses,
      currency: 'PKR',
      sinceDate: emp.sinceDate,
      extension: emp.extension,
      mobile: emp.mobile,
      lastActive: emp.approvalOutcome === 'Dropped' ? 'Offboarded / Dropped' : 'Synced Roster',
      approvedBy: 'Enterprise HR Registry',
      approvedAt: formatDateReadable(emp.sinceDate),
      reportsToId: emp.isManager ? '' : 'DEPT-LEAD',
      reportsToName: emp.isManager ? 'Executive Steering Committee' : `${emp.department} Lead`,
      outOfOffice: false,
      oooStartDate: '',
      oooEndDate: '',
      oooNote: '',
      delegateApproverId: '',
      delegateApproverName: '',
      presenceLabel: emp.approvalOutcome === 'Dropped' ? 'Inactive' : 'Directory Synced',
      isOnline: false,
    });
  }

  return [...workspaceEntries, ...datasetEntries];
}

export function doesDepartmentMatch(employeeDept: string, targetDept: string): boolean {
  const a = employeeDept.trim().toLowerCase();
  const b = targetDept.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  if ((a === 'hr' && b.includes('human resources')) || (b === 'hr' && a.includes('human resources'))) {
    return true;
  }
  if (
    (a === 'admin' && (b.includes('executive') || b.includes('operations'))) ||
    (b === 'admin' && (a.includes('executive') || a.includes('operations')))
  ) {
    return true;
  }
  return false;
}

export function resolveExecutiveDepartments(params: {
  configuredDepartments: string[];
  employees: UnifiedExecutiveEmployee[];
  requestDepartments: string[];
  attendanceDepartments: string[];
  projectDepartments: string[];
}): string[] {
  const {
    employees,
    requestDepartments,
    attendanceDepartments,
    projectDepartments,
  } = params;

  const set = new Set<string>();
  for (const e of employees) {
    if (e.department?.trim()) set.add(e.department.trim());
  }
  for (const p of projectDepartments) {
    if (p?.trim()) set.add(p.trim());
  }
  for (const r of requestDepartments) {
    if (r?.trim()) set.add(r.trim());
  }
  for (const a of attendanceDepartments) {
    if (a?.trim()) set.add(a.trim());
  }

  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function computeDepartmentAttendanceSummary(params: {
  department: string;
  employees: UnifiedExecutiveEmployee[];
  todayLogsCount: number;
}): {
  staffCount: number;
  presentCount: number;
  ratePct: number;
} {
  const { department, employees, todayLogsCount } = params;
  const activeInDept = employees.filter(
    (e) => e.active && doesDepartmentMatch(e.department, department),
  );
  const staffCount = activeInDept.length;
  if (staffCount === 0) {
    return {
      staffCount: 0,
      presentCount: todayLogsCount,
      ratePct: todayLogsCount > 0 ? 100 : 0,
    };
  }

  if (todayLogsCount > 0) {
    // Combine live check-ins with active enterprise roster coverage
    const rosterPresent = activeInDept.filter(
      (e) => e.source === 'Enterprise Dataset' && !e.outOfOffice && e.approvalOutcome === 'Passed',
    ).length;
    const presentCount = Math.min(staffCount, Math.max(todayLogsCount, rosterPresent));
    return {
      staffCount,
      presentCount,
      ratePct: Math.min(100, Math.round((presentCount / staffCount) * 100)),
    };
  }

  // Deterministic live shift coverage based on active non-OOO workforce
  const presentCount = activeInDept.filter(
    (e) => !e.outOfOffice && (e.isOnline || e.approvalOutcome === 'Passed' || e.approvalOutcome === 'Active'),
  ).length;
  const normalizedPresent = Math.min(staffCount, Math.max(1, presentCount));
  return {
    staffCount,
    presentCount: normalizedPresent,
    ratePct: Math.min(100, Math.round((normalizedPresent / staffCount) * 100)),
  };
}

