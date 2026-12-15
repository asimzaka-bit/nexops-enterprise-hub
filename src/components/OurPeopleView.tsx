import {
  ArrowUpRight,
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  LocateFixed,
  Mail,
  MapPin,
  Network,
  Phone,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
  NEXOPS_SAMPLE_PEOPLE,
  PeopleDirectoryMember,
  StaffCategory,
} from '../data/ourPeopleSample';
import { TeamMember } from '../types/nexops';
import { copyTextToClipboard } from '../utils/storage';
import { UserAvatar } from './UserAvatar';

interface OurPeopleViewProps {
  companyName: string;
  currentUser: TeamMember;
  onNavigateToMail?: () => void;
  onNotify?: (
    title: string,
    description?: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
    bypassFocusSuppression?: boolean,
  ) => void;
}

function formatTenureLabel(sinceIso: string): string {
  const start = new Date(`${sinceIso}T00:00:00`);
  if (Number.isNaN(start.getTime())) return sinceIso;

  const formattedDate = start.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });

  const now = new Date();
  let totalMonths =
    (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (totalMonths < 0) totalMonths = 0;
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  const durationParts: string[] = [];
  if (years > 0) durationParts.push(`${years} yr${years > 1 ? 's' : ''}`);
  if (months > 0 || years === 0) durationParts.push(`${months} mo${months === 1 ? '' : 's'}`);

  return `Since ${formattedDate} (${durationParts.join(' ')})`;
}

export function OurPeopleView({
  companyName,
  currentUser,
  onNavigateToMail,
  onNotify,
}: OurPeopleViewProps) {
  // Combine realistic sample directory with the active logged-in user so "Find me" always locates them cleanly
  const directoryPeople: PeopleDirectoryMember[] = useMemo(() => {
    const cleanEmail = currentUser.email.trim().toLowerCase();
    const existingIdx = NEXOPS_SAMPLE_PEOPLE.findIndex(
      (p) =>
        p.email.trim().toLowerCase() === cleanEmail ||
        p.employeeCode.toLowerCase() === currentUser.employeeId.trim().toLowerCase(),
    );

    if (existingIdx >= 0) {
      return NEXOPS_SAMPLE_PEOPLE.map((p, idx) =>
        idx === existingIdx
          ? {
              ...p,
              name: currentUser.name || p.name,
              avatarUrl: currentUser.avatarUrl ?? p.avatarUrl,
              isCurrentUser: true,
            }
          : p,
      );
    }

    const mappedCategory: StaffCategory =
      currentUser.role === 'Admin'
        ? 'Executive Leadership'
        : currentUser.role === 'Editor'
          ? 'Department Lead'
          : 'Full-Time Staff';

    const selfEntry: PeopleDirectoryMember = {
      id: `self-${currentUser.id}`,
      employeeCode: currentUser.employeeId || 'NEX-200',
      name: currentUser.name,
      title: currentUser.signOffTitle || currentUser.title || currentUser.role,
      department: currentUser.department || 'Operations & QA',
      officeLocation: 'North Tower HQ · Suite 500',
      sinceDate: (currentUser.approvedAt || '2024-01-15').slice(0, 10),
      email: currentUser.email,
      extension: 'Ext. 1005',
      mobile: '+1 (555) 010-2000',
      staffCategory: mappedCategory,
      managerId: NEXOPS_SAMPLE_PEOPLE[0]?.id ?? null,
      avatarUrl: currentUser.avatarUrl,
      isCurrentUser: true,
    };

    return [NEXOPS_SAMPLE_PEOPLE[0], selfEntry, ...NEXOPS_SAMPLE_PEOPLE.slice(1)];
  }, [currentUser]);

  const currentUserEntry = useMemo(
    () => directoryPeople.find((p) => p.isCurrentUser) ?? directoryPeople[0],
    [directoryPeople],
  );

  const peopleById = useMemo(() => {
    const map = new Map<string, PeopleDirectoryMember>();
    for (const p of directoryPeople) {
      map.set(p.id, p);
    }
    return map;
  }, [directoryPeople]);

  const childrenByManager = useMemo(() => {
    const map = new Map<string, PeopleDirectoryMember[]>();
    for (const p of directoryPeople) {
      if (!p.managerId || !peopleById.has(p.managerId)) continue;
      const list = map.get(p.managerId) ?? [];
      list.push(p);
      map.set(p.managerId, list);
    }
    return map;
  }, [directoryPeople, peopleById]);

  const roots = useMemo(
    () => directoryPeople.filter((p) => !p.managerId || !peopleById.has(p.managerId)),
    [directoryPeople, peopleById],
  );

  const [selectedPersonId, setSelectedPersonId] = useState<string>(
    () => currentUserEntry?.id ?? directoryPeople[0]?.id ?? '',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const r of roots) {
      initial[r.id] = true;
    }
    if (currentUserEntry?.managerId) {
      initial[currentUserEntry.managerId] = true;
    }
    return initial;
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!peopleById.has(selectedPersonId) && directoryPeople[0]) {
      setSelectedPersonId(directoryPeople[0].id);
    }
  }, [peopleById, selectedPersonId, directoryPeople]);

  const selectedPerson = peopleById.get(selectedPersonId) ?? directoryPeople[0] ?? null;

  const summaryStats = useMemo(() => {
    const departments = new Set(directoryPeople.map((p) => p.department));
    const offices = new Set(directoryPeople.map((p) => p.officeLocation.split('·')[0].trim()));
    const leads = directoryPeople.filter((p) => (childrenByManager.get(p.id)?.length ?? 0) > 0);
    return {
      totalPeople: directoryPeople.length,
      departmentCount: departments.size,
      officeCount: offices.size,
      leadersCount: leads.length,
    };
  }, [directoryPeople, childrenByManager]);

  const matchedIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const set = new Set<string>();
    for (const p of directoryPeople) {
      if (
        p.name.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.officeLocation.toLowerCase().includes(q) ||
        p.employeeCode.toLowerCase().includes(q) ||
        p.staffCategory.toLowerCase().includes(q)
      ) {
        set.add(p.id);
      }
    }
    return set;
  }, [directoryPeople, searchQuery]);

  const visibleBranchIds = useMemo(() => {
    if (!matchedIds) return null;
    const visible = new Set<string>();
    for (const id of matchedIds) {
      let cursor: PeopleDirectoryMember | undefined = peopleById.get(id);
      const guard = new Set<string>();
      while (cursor && !guard.has(cursor.id)) {
        guard.add(cursor.id);
        visible.add(cursor.id);
        cursor = cursor.managerId ? peopleById.get(cursor.managerId) : undefined;
      }
    }
    return visible;
  }, [matchedIds, peopleById]);

  const expandAncestorsAndSelect = (personId: string) => {
    const nextExpanded: Record<string, boolean> = { ...expandedIds };
    let cursor = peopleById.get(personId);
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor.id)) {
      guard.add(cursor.id);
      if (cursor.managerId) {
        nextExpanded[cursor.managerId] = true;
      }
      cursor = cursor.managerId ? peopleById.get(cursor.managerId) : undefined;
    }
    setExpandedIds(nextExpanded);
    setSelectedPersonId(personId);
  };

  const handleFindMe = () => {
    if (!currentUserEntry) return;
    setSearchQuery('');
    expandAncestorsAndSelect(currentUserEntry.id);
  };

  const handleExpandAll = () => {
    const next: Record<string, boolean> = {};
    for (const p of directoryPeople) {
      if ((childrenByManager.get(p.id)?.length ?? 0) > 0) {
        next[p.id] = true;
      }
    }
    setExpandedIds(next);
  };

  const handleCollapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const r of roots) {
      next[r.id] = false;
    }
    setExpandedIds(next);
  };

  const toggleNodeExpand = (personId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [personId]: !prev[personId],
    }));
  };

  const [copiedFieldKey, setCopiedFieldKey] = useState<string | null>(null);

  const handleCopyField = async (
    personId: string,
    field: 'name' | 'email',
    value: string,
  ) => {
    const copied = await copyTextToClipboard(value);
    if (copied) {
      const key = `${personId}:${field}`;
      setCopiedFieldKey(key);
      window.setTimeout(() => {
        setCopiedFieldKey((prev) => (prev === key ? null : prev));
      }, 2000);
      onNotify?.(
        'Success!',
        field === 'name' ? 'Name copied to clipboard' : 'Email copied to clipboard',
        'success',
        true,
      );
    }
  };

  const handleCopyInfo = async (person: PeopleDirectoryMember) => {
    const summary = `${person.name} (${person.employeeCode}) — ${person.title}, ${person.department} | ${person.officeLocation} | ${person.email} | ${person.extension}`;
    const copied = await copyTextToClipboard(summary);
    if (copied) {
      setCopiedId(person.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === person.id ? null : prev));
      }, 2000);
      onNotify?.(
        'Success!',
        `${person.name}'s profile info copied to clipboard`,
        'success',
        true,
      );
    }
  };

  const selectedManager = selectedPerson?.managerId
    ? peopleById.get(selectedPerson.managerId) ?? null
    : null;
  const selectedDirectReports = selectedPerson
    ? childrenByManager.get(selectedPerson.id) ?? []
    : [];

  const renderTreeNode = (person: PeopleDirectoryMember, depth = 0): ReactNode => {
    if (visibleBranchIds && !visibleBranchIds.has(person.id)) {
      return null;
    }
    const allChildren = childrenByManager.get(person.id) ?? [];
    const visibleChildren = visibleBranchIds
      ? allChildren.filter((c) => visibleBranchIds.has(c.id))
      : allChildren;
    const hasChildren = allChildren.length > 0;
    const isExpanded = Boolean(visibleBranchIds ? visibleChildren.length > 0 : expandedIds[person.id]);
    const isSelected = selectedPerson?.id === person.id;
    const isMatch = matchedIds ? matchedIds.has(person.id) : false;

    return (
      <div key={person.id} className="select-none">
        <div
          style={{ paddingLeft: `${depth * 14 + 6}px` }}
          className={`group flex items-center gap-1.5 rounded-lg py-1.5 pr-2 transition-colors ${
            isSelected
              ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
              : isMatch
                ? 'bg-indigo-50/80 text-slate-900 hover:bg-indigo-100/70 dark:bg-indigo-950/40 dark:text-slate-100 dark:hover:bg-indigo-950/60'
                : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-200 dark:hover:bg-slate-800/70'
          }`}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleNodeExpand(person.id);
              }}
              aria-label={isExpanded ? `Collapse ${person.name}'s team` : `Expand ${person.name}'s team`}
              aria-expanded={isExpanded}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors ${
                isSelected
                  ? 'text-slate-200 hover:bg-white/15 hover:text-white'
                  : 'text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white'
              }`}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="inline-block h-6 w-6 shrink-0" aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={() => setSelectedPersonId(person.id)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <UserAvatar
              name={person.name}
              avatarUrl={person.avatarUrl}
              sizeClass="h-7 w-7"
              roundedClass="rounded-full"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`truncate text-xs font-semibold ${
                    isSelected ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {person.name}
                </span>
                {person.isCurrentUser && (
                  <span
                    className={`shrink-0 text-[10px] font-bold ${
                      isSelected ? 'text-indigo-200' : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    (You)
                  </span>
                )}
              </div>
              <p
                className={`truncate text-[11px] ${
                  isSelected ? 'text-slate-300 dark:text-indigo-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {person.title}
              </p>
            </div>
            {hasChildren && (
              <span
                className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${
                  isSelected ? 'text-slate-200' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {allChildren.length}
              </span>
            )}
          </button>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {visibleChildren.map((child) => renderTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 overflow-x-clip sm:space-y-6">
      {/* Top Header Card */}
      <section
        aria-label="Our People Header"
        className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:px-6 sm:py-5 lg:flex-row lg:items-center"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white dark:bg-indigo-600">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl">
              Our People
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{companyName}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span>{summaryStats.totalPeople} Employees</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span>{summaryStats.departmentCount} Departments</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span>{summaryStats.officeCount} Offices</span>
            </p>
          </div>
        </div>

        {/* Search & Find Me Controls */}
        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, role, or department..."
              aria-label="Search Our People directory"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-8 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear people search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleFindMe}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Find me</span>
          </button>
        </div>
      </section>

      {/* Main Split Directory: Left Hierarchy + Right Profile & Direct Reports */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left: Organization Hierarchy Panel */}
        <section
          aria-label="Organization Hierarchy"
          className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5 xl:col-span-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Network className="h-4 w-4 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Organization Hierarchy
              </h3>
              <span className="font-mono text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                ({matchedIds ? matchedIds.size : directoryPeople.length})
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={handleExpandAll}
                className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Expand all
              </button>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <button
                type="button"
                onClick={handleCollapseAll}
                className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Collapse
              </button>
            </div>
          </div>

          <div className="max-h-[620px] space-y-0.5 overflow-y-auto p-3">
            {matchedIds && matchedIds.size === 0 ? (
              <div className="py-10 text-center">
                <Users className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  No employees matched &ldquo;{searchQuery}&rdquo;
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Try searching another name, department, or role title.
                </p>
              </div>
            ) : (
              roots.map((root) => renderTreeNode(root, 0))
            )}
          </div>
        </section>

        {/* Right: Selected Employee Profile Card & Direct Reports */}
        <div className="min-w-0 space-y-5 lg:col-span-7 xl:col-span-8">
          {selectedPerson && (
            <>
              {/* Profile Detail Card */}
              <section
                aria-label="Employee Profile Details"
                className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Top Identity Row */}
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start dark:border-slate-800">
                  <div className="flex min-w-0 items-center gap-4">
                    <UserAvatar
                      name={selectedPerson.name}
                      avatarUrl={selectedPerson.avatarUrl}
                      sizeClass="h-16 w-16"
                      roundedClass="rounded-full"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
                          {selectedPerson.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyField(selectedPerson.id, 'name', selectedPerson.name)
                          }
                          title="Copy Name"
                          aria-label="Copy Name"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-[#0F172A]/40 hover:bg-slate-100 hover:text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white"
                        >
                          {copiedFieldKey === `${selectedPerson.id}:name` ? (
                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {copiedFieldKey === `${selectedPerson.id}:name` ? 'Copied' : 'Copy Name'}
                          </span>
                        </button>
                        {selectedPerson.isCurrentUser && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>You</span>
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {selectedPerson.title}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{selectedPerson.department}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                          {selectedPerson.employeeCode}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span>{selectedPerson.staffCategory}</span>
                      </p>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {selectedManager && (
                      <button
                        type="button"
                        onClick={() => expandAncestorsAndSelect(selectedManager.id)}
                        title={`View manager: ${selectedManager.name}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        <span>Up to Manager</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopyInfo(selectedPerson)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                    >
                      {copiedId === selectedPerson.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Info</span>
                        </>
                      )}
                    </button>

                    {onNavigateToMail && (
                      <button
                        type="button"
                        onClick={onNavigateToMail}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>Message</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Structured Profile Metadata Grid */}
                <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Department</span>
                    </dt>
                    <dd className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                      {selectedPerson.department}
                    </dd>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Office / Location</span>
                    </dt>
                    <dd className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                      {selectedPerson.officeLocation}
                    </dd>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tenure</span>
                    </dt>
                    <dd className="mt-1 text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatTenureLabel(selectedPerson.sinceDate)}
                    </dd>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Corporate Email</span>
                    </dt>
                    <dd className="mt-1 flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {selectedPerson.email}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyField(selectedPerson.id, 'email', selectedPerson.email)
                        }
                        title="Copy Email"
                        aria-label="Copy Email"
                        className="inline-flex shrink-0 items-center justify-center rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-[#0F172A] dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        {copiedFieldKey === `${selectedPerson.id}:email` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </dd>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Contact / Extension</span>
                    </dt>
                    <dd className="mt-1 font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {selectedPerson.mobile} · {selectedPerson.extension}
                    </dd>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reporting Manager</span>
                    </dt>
                    <dd className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                      {selectedManager ? (
                        <button
                          type="button"
                          onClick={() => expandAncestorsAndSelect(selectedManager.id)}
                          className="inline-flex items-center gap-1 text-left text-indigo-700 hover:underline dark:text-indigo-400"
                        >
                          <span>{selectedManager.name}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0" />
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                          <BadgeCheck className="h-3.5 w-3.5 text-[#0F172A] dark:text-indigo-400" />
                          Executive Leadership Root
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Direct Reports / Reporting Team Cards */}
              <section
                aria-label="Direct Reports"
                className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Direct Reports &amp; Team
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {selectedDirectReports.length > 0
                        ? `Select a team member reporting to ${selectedPerson.name} to inspect their profile and sub-team`
                        : `Reporting structure details for ${selectedPerson.name}`}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                    {selectedDirectReports.length} Direct{' '}
                    {selectedDirectReports.length === 1 ? 'Report' : 'Reports'}
                  </span>
                </div>

                {selectedDirectReports.length === 0 ? (
                  <div className="py-8 text-center">
                    <Users className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600" />
                    <p className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      No direct reports assigned
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {selectedPerson.name} operates as an individual specialist within{' '}
                      {selectedPerson.department}.
                    </p>
                    {selectedManager && (
                      <button
                        type="button"
                        onClick={() => expandAncestorsAndSelect(selectedManager.id)}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        <span>View {selectedManager.name}&apos;s Team</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {selectedDirectReports.map((report) => {
                      const subTeamCount = childrenByManager.get(report.id)?.length ?? 0;
                      return (
                        <button
                          key={report.id}
                          type="button"
                          onClick={() => expandAncestorsAndSelect(report.id)}
                          className="group flex min-w-0 items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-left transition-colors hover:border-[#0F172A]/40 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-indigo-500/60 dark:hover:bg-slate-800/60"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <UserAvatar
                              name={report.name}
                              avatarUrl={report.avatarUrl}
                              sizeClass="h-10 w-10"
                              roundedClass="rounded-full"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900 group-hover:text-[#0F172A] dark:text-slate-100 dark:group-hover:text-indigo-300">
                                {report.name}
                              </p>
                              <p className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                {report.title}
                              </p>
                              <p className="mt-1 truncate text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                {report.department} · {report.employeeCode}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-indigo-300" />
                            {subTeamCount > 0 && (
                              <span className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                                {subTeamCount} team
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
