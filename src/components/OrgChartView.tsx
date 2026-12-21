import {
  Building2,
  CalendarOff,
  GitFork,
  LayoutGrid,
  Network,
  Search,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';
import { ReactNode, useMemo, useState } from 'react';
import { Department, Role, TeamMember } from '../types/nexops';
import {
  formatOooWindow,
  isMemberOutOfOfficeActive,
  isSuperAdminEmail,
  resolveLivePresenceOverride,
} from '../utils/storage';
import { OrgHierarchyTreePanel } from './OrgHierarchyTreePanel';
import { PresenceBadge, RoleBadge } from './StatusIndicator';
import { UserAvatar } from './UserAvatar';

interface OrgChartViewProps {
  teamMembers: TeamMember[];
  departments: Department[];
  currentUser: TeamMember;
  activeRole: Role;
  onlinePresenceKeys?: Set<string>;
  recentlyOfflineKeys?: Set<string>;
  onUpdateReportingLine?: (memberId: string, reportsToId?: string) => void;
}

interface OrgNode {
  member: TeamMember;
  children: OrgNode[];
  resolvedManagerId?: string;
}

export function OrgChartView({
  teamMembers,
  departments,
  currentUser,
  activeRole,
  onlinePresenceKeys,
  recentlyOfflineKeys,
  onUpdateReportingLine,
}: OrgChartViewProps) {
  const isSuperAdmin =
    activeRole === 'Admin' && isSuperAdminEmail(currentUser.email);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'tree' | 'grid'>('tree');
  const [editingLeadForId, setEditingLeadForId] = useState<string | null>(null);

  const activeStaff = useMemo(
    () =>
      teamMembers
        .filter(
          (m) =>
            m.active !== false &&
            ((m.approvalStatus ?? 'approved') === 'approved' || isSuperAdminEmail(m.email)),
        )
        .sort((a, b) => {
          const aSuper = isSuperAdminEmail(a.email) ? 0 : a.role === 'Admin' ? 1 : a.role === 'Editor' ? 2 : 3;
          const bSuper = isSuperAdminEmail(b.email) ? 0 : b.role === 'Admin' ? 1 : b.role === 'Editor' ? 2 : 3;
          if (aSuper !== bSuper) return aSuper - bSuper;
          return a.name.localeCompare(b.name);
        }),
    [teamMembers],
  );

  const superAdminMember = useMemo(
    () => activeStaff.find((m) => isSuperAdminEmail(m.email)) ?? activeStaff[0],
    [activeStaff],
  );

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeStaff.filter((m) => {
      if (departmentFilter !== 'All' && m.department !== departmentFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.signOffTitle.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.employeeId.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      );
    });
  }, [activeStaff, searchQuery, departmentFilter]);

  const { roots, memberManagerMap } = useMemo(() => {
    const byId = new Map<string, TeamMember>();
    activeStaff.forEach((m) => byId.set(m.id, m));

    const deptLeadMap = new Map<string, TeamMember>();
    for (const m of activeStaff) {
      if (isSuperAdminEmail(m.email)) continue;
      if (m.role === 'Editor' && !deptLeadMap.has(m.department)) {
        deptLeadMap.set(m.department, m);
      }
    }

    const managerMap = new Map<string, string | undefined>();
    for (const m of activeStaff) {
      if (superAdminMember && m.id === superAdminMember.id) {
        managerMap.set(m.id, undefined);
        continue;
      }
      if (m.reportsToId && m.reportsToId !== m.id && byId.has(m.reportsToId)) {
        managerMap.set(m.id, m.reportsToId);
        continue;
      }
      const deptLead = deptLeadMap.get(m.department);
      if (deptLead && deptLead.id !== m.id) {
        managerMap.set(m.id, deptLead.id);
      } else if (superAdminMember && superAdminMember.id !== m.id) {
        managerMap.set(m.id, superAdminMember.id);
      } else {
        managerMap.set(m.id, undefined);
      }
    }

    const childrenByParent = new Map<string, TeamMember[]>();
    const rootMembers: TeamMember[] = [];
    for (const m of activeStaff) {
      const mgrId = managerMap.get(m.id);
      if (!mgrId) {
        rootMembers.push(m);
      } else {
        const list = childrenByParent.get(mgrId) ?? [];
        list.push(m);
        childrenByParent.set(mgrId, list);
      }
    }

    const visibleIds = new Set(filteredStaff.map((m) => m.id));
    const matchesSubtree = (nodeId: string, visited = new Set<string>()): boolean => {
      if (visited.has(nodeId)) return false;
      visited.add(nodeId);
      if (visibleIds.has(nodeId)) return true;
      const kids = childrenByParent.get(nodeId) ?? [];
      return kids.some((k) => matchesSubtree(k.id, visited));
    };

    const buildNode = (member: TeamMember, visited = new Set<string>()): OrgNode => {
      visited.add(member.id);
      const rawKids = childrenByParent.get(member.id) ?? [];
      const kids = rawKids
        .filter((k) => !visited.has(k.id) && matchesSubtree(k.id))
        .map((k) => buildNode(k, new Set(visited)));
      return {
        member,
        children: kids,
        resolvedManagerId: managerMap.get(member.id),
      };
    };

    const builtRoots = rootMembers
      .filter((r) => matchesSubtree(r.id))
      .map((r) => buildNode(r));

    return { roots: builtRoots, memberManagerMap: managerMap };
  }, [activeStaff, filteredStaff, superAdminMember]);

  const oooCount = useMemo(
    () => activeStaff.filter((m) => isMemberOutOfOfficeActive(m)).length,
    [activeStaff],
  );

  const nowMs = Date.now();

  const renderMemberCard = (member: TeamMember, compactTree = false) => {
    const isSuper = isSuperAdminEmail(member.email);
    const isOoo = isMemberOutOfOfficeActive(member);
    const managerId = memberManagerMap.get(member.id);
    const manager = managerId ? activeStaff.find((m) => m.id === managerId) : undefined;
    const isSelf = member.id === currentUser.id;
    const isEditingLead = editingLeadForId === member.id;

    return (
      <div
        className={`relative rounded-xl border bg-white p-3.5 text-left transition-colors dark:bg-slate-900 ${
          compactTree ? 'w-64 shrink-0' : 'w-full min-w-0'
        } ${
          isSuper
            ? 'border-slate-900 ring-1 ring-slate-900/15 dark:border-indigo-500/70 dark:ring-indigo-500/20'
            : isOoo
              ? 'border-amber-300 bg-amber-50/30 dark:border-amber-800/70 dark:bg-amber-950/20'
              : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        {isSuper && (
          <div className="mb-2 inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-indigo-600">
            <Shield className="h-3 w-3" />
            <span>Executive Root · Super Admin</span>
          </div>
        )}

        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <UserAvatar
              name={member.name}
              avatarUrl={member.avatarUrl}
              sizeClass="h-9 w-9 shrink-0"
              textClass="text-xs"
              roundedClass="rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                  {member.name}
                </p>
                {isSelf && (
                  <span className="shrink-0 rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    You
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {member.signOffTitle || member.title}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {member.employeeId}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <RoleBadge role={member.role} isSuperAdmin={isSuper} />
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
            <span className="truncate">{member.department}</span>
          </span>
          <PresenceBadge
            lastActiveAt={member.lastActiveAt || member.lastActive}
            nowMs={nowMs}
            compact
            isOnlineOverride={resolveLivePresenceOverride(
              member,
              onlinePresenceKeys,
              recentlyOfflineKeys,
            )}
          />
        </div>

        {isOoo && (
          <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-2 text-[11px] text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
            <div className="flex items-center justify-between gap-1.5 font-semibold">
              <span className="inline-flex items-center gap-1">
                <CalendarOff className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>Out of Office</span>
              </span>
              <span className="font-mono text-[10px]">{formatOooWindow(member)}</span>
            </div>
            {member.delegateApproverName && (
              <p className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                <UserCheck className="h-3 w-3 shrink-0" />
                <span className="truncate">Covering: {member.delegateApproverName}</span>
              </p>
            )}
            {member.oooNote && (
              <p className="mt-0.5 line-clamp-2 text-[10px] text-amber-800/90 dark:text-amber-200/80">
                {member.oooNote}
              </p>
            )}
          </div>
        )}

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="min-w-0 truncate">
            {manager ? `Reports to: ${manager.name}` : 'Top-Level Governance'}
          </span>
          {isSuperAdmin && !isSuper && onUpdateReportingLine && (
            <button
              type="button"
              onClick={() => setEditingLeadForId(isEditingLead ? null : member.id)}
              className="shrink-0 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {isEditingLead ? 'Done' : 'Assign Lead'}
            </button>
          )}
        </div>

        {isSuperAdmin && !isSuper && isEditingLead && onUpdateReportingLine && (
          <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
            <label
              htmlFor={`lead-select-${member.id}`}
              className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300"
            >
              Reporting Manager / Lead
            </label>
            <select
              id={`lead-select-${member.id}`}
              value={member.reportsToId ?? ''}
              onChange={(e) => {
                onUpdateReportingLine(member.id, e.target.value || undefined);
                setEditingLeadForId(null);
              }}
              className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Auto (Dept Lead / Super Admin)</option>
              {activeStaff
                .filter((candidate) => candidate.id !== member.id)
                .map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name} ({candidate.department} · {candidate.role})
                  </option>
                ))}
            </select>
          </div>
        )}
      </div>
    );
  };

  const renderTreeBranch = (node: OrgNode): ReactNode => {
    const hasKids = node.children.length > 0;
    return (
      <div key={node.member.id} className="flex flex-col items-center">
        {renderMemberCard(node.member, true)}
        {hasKids && (
          <>
            <div className="h-5 w-px bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
            <div className="relative flex items-start justify-center gap-5 pt-4">
              {node.children.length > 1 && (
                <div
                  className="pointer-events-none absolute top-0 right-16 left-16 h-px bg-slate-300 dark:bg-slate-700"
                  aria-hidden="true"
                />
              )}
              {node.children.map((child) => (
                <div key={child.member.id} className="relative flex flex-col items-center">
                  <div
                    className="absolute -top-4 h-4 w-px bg-slate-300 dark:bg-slate-700"
                    aria-hidden="true"
                  />
                  {renderTreeBranch(child)}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 overflow-x-clip">
      {/* Header Banner */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 bg-slate-900 px-5 py-4 text-white lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
              <Network className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold">
                Visual Org Chart &amp; Reporting Line Map
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                Active reporting hierarchy, department leads, live presence &amp; Out-of-Office coverage across {activeStaff.length} staff members
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold">
              <Users className="h-3.5 w-3.5 text-indigo-300" />
              <span>{activeStaff.length} Active Staff</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold">
              <CalendarOff className="h-3.5 w-3.5 text-amber-300" />
              <span>{oooCount} OOO</span>
            </span>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full min-w-0 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search person, role, or ID..."
                aria-label="Search org chart"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400"
              />
            </div>

            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              aria-label="Filter org chart by department"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="All">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div
            role="tablist"
            aria-label="Org chart view mode"
            className="inline-flex self-start rounded-lg border border-slate-200 bg-white p-0.5 sm:self-auto dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'tree'}
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'tree'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <GitFork className="h-3.5 w-3.5" />
              <span>Hierarchy Tree</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'grid'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Department Grid</span>
            </button>
          </div>
        </div>

        {/* Body */}
        {filteredStaff.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            No team members matched your search or department filter.
          </div>
        ) : viewMode === 'tree' ? (
          <div className="w-full min-w-0 space-y-5 bg-slate-50/40 p-4 sm:p-6 dark:bg-slate-950/40">
            <OrgHierarchyTreePanel
              finalBossName={superAdminMember?.name || currentUser.name}
              printedBy={currentUser.name}
            />
            <div className="w-full min-w-0 overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mx-auto flex w-max min-w-full flex-col items-center gap-6">
                {roots.map((root) => renderTreeBranch(root))}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredStaff.map((member) => (
              <div key={member.id} className="min-w-0">
                {renderMemberCard(member, false)}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
