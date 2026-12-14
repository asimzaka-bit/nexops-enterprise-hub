import {
  Building2,
  CalendarClock,
  Car,
  Check,
  CheckCircle2,
  Clock,
  FolderKanban,
  Info,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Search,
  Send,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { NEXOPS_SAMPLE_PEOPLE } from '../data/ourPeopleSample';
import {
  CompanyProject,
  TeamMember,
  TripRequest,
  TripStatus,
  TripType,
} from '../types/nexops';
import { UserAvatar } from './UserAvatar';

export interface CreateTripRequestPayload {
  office: string;
  fromLocation: string;
  toLocation: string;
  tripType: TripType;
  requiredFrom: string;
  returnDateTime?: string;
  purpose: string;
  projectId?: string;
  projectName: string;
  department: string;
  mobileNumber: string;
  lineManagerId: string;
  lineManagerName: string;
  lineManagerEmail: string;
  lineManagerTitle?: string;
}

interface TripRequestsViewProps {
  companyName: string;
  currentUser: TeamMember;
  teamMembers: TeamMember[];
  projects: CompanyProject[];
  departments: string[];
  tripRequests: TripRequest[];
  isAdmin: boolean;
  onCreateTrip: (payload: CreateTripRequestPayload) => TripRequest;
  onUpdateTripStatus: (tripId: string, nextStatus: TripStatus, note?: string) => void;
}

interface ManagerOption {
  id: string;
  name: string;
  email: string;
  title: string;
  department: string;
  avatarUrl?: string;
}

const NEXOPS_OFFICES: readonly string[] = [
  'North Tower HQ · Main Campus',
  'Central Tech Campus · Level 3',
  'East Harbor Center · Floor 6',
  'Regional Operations Hub · Floor 2',
  'Field / Remote Client Site',
];

const TRIP_TYPES: readonly TripType[] = [
  'One way',
  'Round trip',
  'Multi-stop / Field route',
];

const GENERAL_PROJECT_OPTIONS: readonly { id: string; label: string }[] = [
  { id: 'general-ops', label: 'No specific project (General Operations)' },
  { id: 'internal-support', label: 'Internal Operations & Support' },
  { id: 'client-delivery', label: 'Client Delivery & Field Services' },
];

type TripSubTab = 'new' | 'list';
type TripStatusFilter = 'All' | TripStatus;

function getDefaultRequiredFromLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getSuggestedReturnLocal(departureIso: string): string {
  const base = departureIso ? new Date(departureIso) : new Date(Date.now() + 5 * 60 * 60 * 1000);
  if (Number.isNaN(base.getTime())) return getDefaultRequiredFromLocal();
  const ret = new Date(base.getTime() + 4 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${ret.getFullYear()}-${pad(ret.getMonth() + 1)}-${pad(ret.getDate())}T${pad(ret.getHours())}:${pad(ret.getMinutes())}`;
}

function formatDateTimeDisplay(value: string): string {
  if (!value) return 'Not scheduled';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusBadgeClasses(status: TripStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'In Progress':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800';
    case 'Completed':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
    case 'Rejected':
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    case 'Pending Approval':
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
  }
}

export function TripRequestsView({
  companyName,
  currentUser,
  teamMembers,
  projects,
  departments,
  tripRequests,
  isAdmin,
  onCreateTrip,
  onUpdateTripStatus,
}: TripRequestsViewProps) {
  const [activeTab, setActiveTab] = useState<TripSubTab>('new');

  // Form state
  const [office, setOffice] = useState<string>(NEXOPS_OFFICES[0]);
  const [fromLocation, setFromLocation] = useState<string>('');
  const [toLocation, setToLocation] = useState<string>('');
  const [tripType, setTripType] = useState<TripType>('One way');
  const [requiredFrom, setRequiredFrom] = useState<string>(getDefaultRequiredFromLocal);
  const [returnDateTime, setReturnDateTime] = useState<string>('');
  const [purpose, setPurpose] = useState<string>('');
  const [projectChoice, setProjectChoice] = useState<string>(
    projects[0]?.id ?? GENERAL_PROJECT_OPTIONS[0].id,
  );
  const [department, setDepartment] = useState<string>(
    currentUser.department || departments[0] || 'Operations',
  );
  const [mobileNumber, setMobileNumber] = useState<string>('');
  const [managerQuery, setManagerQuery] = useState<string>('');
  const [selectedManagerId, setSelectedManagerId] = useState<string>('');
  const [managerListOpen, setManagerListOpen] = useState<boolean>(false);

  // Validation & confirmation state
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [lastSubmittedTrip, setLastSubmittedTrip] = useState<TripRequest | null>(null);

  // Trips list filter state
  const [listSearch, setListSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<TripStatusFilter>('All');

  const departmentOptions = useMemo(() => {
    const unique = new Set<string>(departments);
    if (currentUser.department) unique.add(currentUser.department);
    return Array.from(unique);
  }, [departments, currentUser.department]);

  const projectOptions = useMemo(() => {
    const items = projects.map((p) => ({
      id: p.id,
      label: p.code ? `${p.code} — ${p.name}` : p.name,
      rawName: p.name,
    }));
    const general = GENERAL_PROJECT_OPTIONS.map((g) => ({
      id: g.id,
      label: g.label,
      rawName: g.label,
    }));
    return [...items, ...general];
  }, [projects]);

  const selectedProjectObj = useMemo(
    () =>
      projectOptions.find((p) => p.id === projectChoice) ?? {
        id: GENERAL_PROJECT_OPTIONS[0].id,
        label: GENERAL_PROJECT_OPTIONS[0].label,
        rawName: GENERAL_PROJECT_OPTIONS[0].label,
      },
    [projectOptions, projectChoice],
  );

  const managerOptions: ManagerOption[] = useMemo(() => {
    const seenEmails = new Set<string>();
    const selfEmail = (currentUser.email || '').trim().toLowerCase();
    const list: ManagerOption[] = [];

    for (const member of teamMembers) {
      if (!member.active || member.approvalStatus === 'rejected') continue;
      const cleanEmail = (member.email || '').trim().toLowerCase();
      if (!cleanEmail || cleanEmail === selfEmail || seenEmails.has(cleanEmail)) continue;
      seenEmails.add(cleanEmail);
      list.push({
        id: member.id,
        name: member.name,
        email: member.email,
        title: member.signOffTitle || member.title || member.role,
        department: member.department,
        avatarUrl: member.avatarUrl,
      });
    }

    for (const sample of NEXOPS_SAMPLE_PEOPLE) {
      const cleanEmail = sample.email.trim().toLowerCase();
      if (cleanEmail === selfEmail || seenEmails.has(cleanEmail)) continue;
      if (
        sample.staffCategory === 'Executive Leadership' ||
        sample.staffCategory === 'Department Lead'
      ) {
        seenEmails.add(cleanEmail);
        list.push({
          id: sample.id,
          name: sample.name,
          email: sample.email,
          title: sample.title,
          department: sample.department,
          avatarUrl: sample.avatarUrl ?? undefined,
        });
      }
    }

    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [teamMembers, currentUser.email]);

  const selectedManager = useMemo(
    () => managerOptions.find((m) => m.id === selectedManagerId) ?? null,
    [managerOptions, selectedManagerId],
  );

  const filteredManagers = useMemo(() => {
    const q = managerQuery.trim().toLowerCase();
    if (!q) return managerOptions;
    return managerOptions.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q),
    );
  }, [managerOptions, managerQuery]);

  const visibleTrips = useMemo(() => {
    const myEmail = (currentUser.email || '').trim().toLowerCase();
    return tripRequests.filter((trip) => {
      if (isAdmin) return true;
      const reqEmail = (trip.requesterEmail || '').trim().toLowerCase();
      const mgrEmail = (trip.lineManagerEmail || '').trim().toLowerCase();
      return (
        trip.requesterId === currentUser.id ||
        (myEmail && reqEmail === myEmail) ||
        (myEmail && mgrEmail === myEmail)
      );
    });
  }, [tripRequests, currentUser.email, currentUser.id, isAdmin]);

  const filteredTrips = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return visibleTrips.filter((trip) => {
      if (statusFilter !== 'All' && trip.status !== statusFilter) return false;
      if (!q) return true;
      return (
        trip.code.toLowerCase().includes(q) ||
        trip.fromLocation.toLowerCase().includes(q) ||
        trip.toLocation.toLowerCase().includes(q) ||
        trip.office.toLowerCase().includes(q) ||
        trip.tripType.toLowerCase().includes(q) ||
        trip.requesterName.toLowerCase().includes(q) ||
        trip.lineManagerName.toLowerCase().includes(q) ||
        trip.projectName.toLowerCase().includes(q) ||
        trip.department.toLowerCase().includes(q) ||
        trip.purpose.toLowerCase().includes(q)
      );
    });
  }, [visibleTrips, listSearch, statusFilter]);

  const tripStats = useMemo(() => {
    const pending = visibleTrips.filter((t) => t.status === 'Pending Approval').length;
    const active = visibleTrips.filter(
      (t) => t.status === 'Approved' || t.status === 'In Progress',
    ).length;
    const completed = visibleTrips.filter((t) => t.status === 'Completed').length;
    return {
      total: visibleTrips.length,
      pending,
      active,
      completed,
    };
  }, [visibleTrips]);

  const clearFieldError = (field: string) => {
    if (!fieldErrors[field]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleTripTypeChange = (nextType: TripType) => {
    setTripType(nextType);
    if (nextType === 'Round trip' && !returnDateTime) {
      setReturnDateTime(getSuggestedReturnLocal(requiredFrom));
    }
    if (nextType !== 'Round trip') {
      clearFieldError('returnDateTime');
    }
  };

  const handleUseOfficeAsPickup = () => {
    setFromLocation(office);
    clearFieldError('fromLocation');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (!office.trim()) errors.office = 'Select your current office.';
    if (!fromLocation.trim()) errors.fromLocation = 'Enter pickup location.';
    if (!toLocation.trim()) errors.toLocation = 'Enter destination.';
    if (!requiredFrom.trim()) errors.requiredFrom = 'Select required departure date & time.';
    if (tripType === 'Round trip') {
      if (!returnDateTime.trim()) {
        errors.returnDateTime = 'Select a return date & time for round trip.';
      } else if (
        requiredFrom &&
        new Date(returnDateTime).getTime() < new Date(requiredFrom).getTime()
      ) {
        errors.returnDateTime = 'Return date & time must be after departure.';
      }
    }
    if (!purpose.trim() || purpose.trim().length < 5) {
      errors.purpose = 'Provide a brief trip purpose (at least 5 characters).';
    }
    if (!mobileNumber.trim() || mobileNumber.replace(/\D/g, '').length < 7) {
      errors.mobileNumber = 'Enter a valid mobile number for coordination.';
    }
    if (!selectedManager) {
      errors.lineManager = 'Search and select a line manager for approval.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    if (!selectedManager) return;

    const created = onCreateTrip({
      office: office.trim(),
      fromLocation: fromLocation.trim(),
      toLocation: toLocation.trim(),
      tripType,
      requiredFrom: requiredFrom.trim(),
      returnDateTime: tripType === 'Round trip' ? returnDateTime.trim() : undefined,
      purpose: purpose.trim(),
      projectId: projects.some((p) => p.id === selectedProjectObj.id)
        ? selectedProjectObj.id
        : undefined,
      projectName: selectedProjectObj.rawName,
      department: department.trim() || currentUser.department || 'Operations',
      mobileNumber: mobileNumber.trim(),
      lineManagerId: selectedManager.id,
      lineManagerName: selectedManager.name,
      lineManagerEmail: selectedManager.email,
      lineManagerTitle: selectedManager.title,
    });

    setLastSubmittedTrip(created);
    setFieldErrors({});
    setFromLocation('');
    setToLocation('');
    setPurpose('');
    setTripType('One way');
    setRequiredFrom(getDefaultRequiredFromLocal());
    setReturnDateTime('');
    setManagerQuery('');
    setSelectedManagerId('');
    setManagerListOpen(false);
    setStatusFilter('All');
    setActiveTab('list');
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 overflow-x-clip font-['Calibri',sans-serif]">
      {/* Top Header Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white dark:bg-indigo-600">
              <Car className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Trip request
              </h1>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                Submit official transport requests, route schedules, and line manager approvals for{' '}
                {companyName}.
              </p>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 lg:justify-end">
            {/* Active Logged-In User Automatically Attached */}
            <div className="flex min-w-0 max-w-full items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800/70">
              <UserAvatar
                name={currentUser.name}
                avatarUrl={currentUser.avatarUrl}
                sizeClass="h-7 w-7 shrink-0"
                roundedClass="rounded-full"
              />
              <div className="min-w-0 text-left">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {currentUser.name}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {currentUser.email}
                </p>
              </div>
            </div>

            {/* Instantaneous Navigation Switcher */}
            <div
              role="tablist"
              aria-label="Trip module views"
              className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'new'}
                onClick={() => setActiveTab('new')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'new'
                    ? 'bg-[#0F172A] text-white shadow-xs dark:bg-indigo-600'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Trip Request
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'list'}
                onClick={() => setActiveTab('list')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                  activeTab === 'list'
                    ? 'bg-[#0F172A] text-white shadow-xs dark:bg-indigo-600'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                Trips ({visibleTrips.length})
              </button>
            </div>
          </div>
        </div>
      </section>

      {activeTab === 'new' ? (
        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 8 Columns — Structured Form Cards */}
          <div className="min-w-0 space-y-5 lg:col-span-8">
            {/* Section 1: Route details */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A] dark:bg-slate-800 dark:text-indigo-400">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    1. Route details
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Current office, pickup location, and destination address
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="trip-office"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Office (current) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="trip-office"
                    value={office}
                    onChange={(e) => {
                      setOffice(e.target.value);
                      clearFieldError('office');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-indigo-500"
                  >
                    {NEXOPS_OFFICES.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.office && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.office}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="trip-from"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      From <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleUseOfficeAsPickup}
                      className="text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
                    >
                      Use current office
                    </button>
                  </div>
                  <input
                    id="trip-from"
                    type="text"
                    value={fromLocation}
                    onChange={(e) => {
                      setFromLocation(e.target.value);
                      clearFieldError('fromLocation');
                    }}
                    placeholder="Pickup location (e.g., North Tower Main Gate)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
                  />
                  {fieldErrors.fromLocation && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.fromLocation}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="trip-to"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    To <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="trip-to"
                    type="text"
                    value={toLocation}
                    onChange={(e) => {
                      setToLocation(e.target.value);
                      clearFieldError('toLocation');
                    }}
                    placeholder="Destination (e.g., Harbor District Client Office)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
                  />
                  {fieldErrors.toLocation && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.toLocation}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Section 2: Schedule */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A] dark:bg-slate-800 dark:text-indigo-400">
                  <CalendarClock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    2. Schedule
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Trip type, departure window, optional return time, and trip purpose
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="trip-type"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Trip type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="trip-type"
                    value={tripType}
                    onChange={(e) => handleTripTypeChange(e.target.value as TripType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-indigo-500"
                  >
                    {TRIP_TYPES.map((typeOption) => (
                      <option key={typeOption} value={typeOption}>
                        {typeOption}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="trip-required-from"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Required from <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="trip-required-from"
                    type="datetime-local"
                    value={requiredFrom}
                    onChange={(e) => {
                      setRequiredFrom(e.target.value);
                      clearFieldError('requiredFrom');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-indigo-500"
                  />
                  {fieldErrors.requiredFrom && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.requiredFrom}
                    </p>
                  )}
                </div>

                {tripType === 'Round trip' && (
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="trip-return-datetime"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Return date & time <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="trip-return-datetime"
                      type="datetime-local"
                      value={returnDateTime}
                      min={requiredFrom || undefined}
                      onChange={(e) => {
                        setReturnDateTime(e.target.value);
                        clearFieldError('returnDateTime');
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 sm:max-w-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-indigo-500"
                    />
                    {fieldErrors.returnDateTime && (
                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                        {fieldErrors.returnDateTime}
                      </p>
                    )}
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label
                    htmlFor="trip-purpose"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Purpose <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="trip-purpose"
                    rows={3}
                    value={purpose}
                    onChange={(e) => {
                      setPurpose(e.target.value);
                      clearFieldError('purpose');
                    }}
                    placeholder="Briefly describe the client visit, site audit, or operational objective..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
                  />
                  {fieldErrors.purpose && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.purpose}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Section 3: Organization */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A] dark:bg-slate-800 dark:text-indigo-400">
                  <FolderKanban className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    3. Organization
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Optional project allocation and department context
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="trip-project"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Project
                  </label>
                  <select
                    id="trip-project"
                    value={projectChoice}
                    onChange={(e) => setProjectChoice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-indigo-500"
                  >
                    {projectOptions.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="trip-department"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Department
                  </label>
                  <select
                    id="trip-department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-indigo-500"
                  >
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Section 4: Contact & approval */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A] dark:bg-slate-800 dark:text-indigo-400">
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    4. Contact & approval
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Active mobile contact and approving line manager
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="trip-mobile"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Mobile number <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="trip-mobile"
                      type="tel"
                      value={mobileNumber}
                      onChange={(e) => {
                        setMobileNumber(e.target.value);
                        clearFieldError('mobileNumber');
                      }}
                      placeholder="+1 (555) 010-2045"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
                    />
                  </div>
                  {fieldErrors.mobileNumber && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.mobileNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="trip-manager-search"
                    className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Line manager <span className="text-rose-500">*</span>
                  </label>

                  {selectedManager ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar
                          name={selectedManager.name}
                          avatarUrl={selectedManager.avatarUrl}
                          sizeClass="h-7 w-7"
                          roundedClass="rounded-full"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {selectedManager.name}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {selectedManager.title} · {selectedManager.department}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedManagerId('');
                          setManagerQuery('');
                          setManagerListOpen(true);
                        }}
                        className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="trip-manager-search"
                        type="text"
                        value={managerQuery}
                        onFocus={() => setManagerListOpen(true)}
                        onChange={(e) => {
                          setManagerQuery(e.target.value);
                          setManagerListOpen(true);
                          clearFieldError('lineManager');
                        }}
                        placeholder="Search manager by name, role, or dept..."
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
                      />
                      {managerQuery && (
                        <button
                          type="button"
                          onClick={() => setManagerQuery('')}
                          aria-label="Clear manager search"
                          className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {managerListOpen && (
                        <div className="mt-1.5 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-md dark:border-slate-700 dark:bg-slate-800">
                          {filteredManagers.length === 0 ? (
                            <p className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                              No matching managers found.
                            </p>
                          ) : (
                            filteredManagers.map((mgr) => (
                              <button
                                key={mgr.id}
                                type="button"
                                onClick={() => {
                                  setSelectedManagerId(mgr.id);
                                  setManagerListOpen(false);
                                  clearFieldError('lineManager');
                                }}
                                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-700/70"
                              >
                                <UserAvatar
                                  name={mgr.name}
                                  avatarUrl={mgr.avatarUrl}
                                  sizeClass="h-7 w-7"
                                  roundedClass="rounded-full"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                    {mgr.name}
                                  </p>
                                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    {mgr.title} · {mgr.department}
                                  </p>
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {fieldErrors.lineManager && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.lineManager}
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Right 4 Columns — Live Request Summary, Checklist & Primary Submit */}
          <aside className="space-y-5 lg:col-span-4">
            {/* Live Request Summary */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3.5 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Request summary
                </h2>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Live preview
                </span>
              </div>

              <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                <div className="py-2.5">
                  <dt className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    ROUTE
                  </dt>
                  <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {fromLocation.trim() || toLocation.trim() ? (
                      <span>
                        {fromLocation.trim() || 'Pickup pending'}{' '}
                        <span className="text-slate-400">→</span>{' '}
                        {toLocation.trim() || 'Destination pending'}
                      </span>
                    ) : (
                      <span className="font-normal text-slate-400 dark:text-slate-500">
                        Enter pickup and destination
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    TYPE
                  </dt>
                  <dd className="text-right font-semibold text-slate-900 dark:text-white">
                    {tripType}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3 py-2.5">
                  <dt className="shrink-0 text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    OFFICE
                  </dt>
                  <dd className="text-right font-semibold text-slate-900 dark:text-white">
                    {office}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3 py-2.5">
                  <dt className="shrink-0 text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    APPROVER
                  </dt>
                  <dd className="text-right font-semibold text-slate-900 dark:text-white">
                    {selectedManager ? (
                      <span>
                        {selectedManager.name}
                        <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {selectedManager.title}
                        </span>
                      </span>
                    ) : (
                      <span className="font-normal text-slate-400 dark:text-slate-500">
                        Not selected
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    REQUIRED FROM
                  </dt>
                  <dd className="text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                    {formatDateTimeDisplay(requiredFrom)}
                  </dd>
                </div>

                {tripType === 'Round trip' && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                      RETURN
                    </dt>
                    <dd className="text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                      {returnDateTime ? (
                        formatDateTimeDisplay(returnDateTime)
                      ) : (
                        <span className="font-normal text-slate-400 dark:text-slate-500">
                          Select return time
                        </span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* Before you submit Checklist */}
            <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-3 flex items-center gap-2">
                <Info className="h-4 w-4 text-[#0F172A] dark:text-indigo-400" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Before you submit
                </h2>
              </div>
              <ul className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>
                    Confirm pickup and destination details and submit at least 2 hours before
                    departure.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>
                    For round trips, verify your return date & time so vehicle standby is scheduled.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>
                    Provide an active mobile number for coordinator and driver handoff.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>
                    Select your line manager to route approval and monitor updates in the Trips tab.
                  </span>
                </li>
              </ul>
            </section>

            {/* Primary Submit Action */}
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Submit request
            </button>
          </aside>
        </form>
      ) : (
        /* Trips List View */
        <div className="space-y-4">
          {lastSubmittedTrip && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 sm:flex-row sm:items-center dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="text-xs">
                  <p className="font-bold">
                    Trip request {lastSubmittedTrip.code} submitted successfully
                  </p>
                  <p className="mt-0.5 text-emerald-800 dark:text-emerald-300">
                    Route: {lastSubmittedTrip.fromLocation} → {lastSubmittedTrip.toLocation} ·
                    Routed to {lastSubmittedTrip.lineManagerName} for approval.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('new')}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  New request
                </button>
                <button
                  type="button"
                  onClick={() => setLastSubmittedTrip(null)}
                  aria-label="Dismiss confirmation"
                  className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-200/60 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Summary Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Trips</p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {tripStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending Approval
              </p>
              <p className="mt-1 text-xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
                {tripStats.pending}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Approved & Active
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                {tripStats.active}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed</p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {tripStats.completed}
              </p>
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Search by code, route, manager, or project..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ['All', 'Pending Approval', 'Approved', 'In Progress', 'Completed', 'Rejected'] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    statusFilter === st
                      ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Trips Records */}
          {filteredTrips.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <Car className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                {visibleTrips.length === 0 ? 'No trip requests recorded yet' : 'No matching trips'}
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                {visibleTrips.length === 0
                  ? 'Submit your first official trip request to log routes, schedule dispatch, and route approvals to your line manager.'
                  : 'Try clearing your search query or selecting a different status filter.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (visibleTrips.length === 0) {
                    setActiveTab('new');
                  } else {
                    setListSearch('');
                    setStatusFilter('All');
                  }
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {visibleTrips.length === 0 ? 'Create Trip Request' : 'Reset Filters'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTrips.map((trip) => {
                const myEmail = (currentUser.email || '').trim().toLowerCase();
                const isRequester =
                  trip.requesterId === currentUser.id ||
                  (myEmail && trip.requesterEmail.trim().toLowerCase() === myEmail);
                const isAssignedManager =
                  myEmail && trip.lineManagerEmail.trim().toLowerCase() === myEmail;
                const canReview = isAdmin || isAssignedManager;

                return (
                  <article
                    key={trip.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#0F172A] tabular-nums dark:text-indigo-400">
                            {trip.code}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {trip.tripType}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span className="text-slate-500 tabular-nums dark:text-slate-400">
                            Depart: {formatDateTimeDisplay(trip.requiredFrom)}
                          </span>
                          {trip.returnDateTime && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-slate-300 dark:text-slate-600"
                              >
                                ·
                              </span>
                              <span className="text-slate-500 tabular-nums dark:text-slate-400">
                                Return: {formatDateTimeDisplay(trip.returnDateTime)}
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                          <span>{trip.fromLocation}</span>
                          <span className="text-slate-400">→</span>
                          <span>{trip.toLocation}</span>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {trip.purpose}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {trip.office}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                            {trip.projectName} · {trip.department}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Approver: {trip.lineManagerName}
                          </span>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            {trip.requesterName} ({trip.mobileNumber})
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-start gap-2.5 lg:items-end">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClasses(
                            trip.status,
                          )}`}
                        >
                          {trip.status === 'Pending Approval' && (
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {(trip.status === 'Approved' || trip.status === 'Completed') && (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {trip.status === 'In Progress' && (
                            <Car className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {(trip.status === 'Rejected' || trip.status === 'Cancelled') && (
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {trip.status}
                        </span>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {canReview && trip.status === 'Pending Approval' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdateTripStatus(trip.id, 'Approved')}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateTripStatus(trip.id, 'Rejected')}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-800 dark:text-rose-300 dark:hover:bg-rose-950/50"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                Reject
                              </button>
                            </>
                          )}

                          {canReview && trip.status === 'Approved' && (
                            <button
                              type="button"
                              onClick={() => onUpdateTripStatus(trip.id, 'In Progress')}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                            >
                              <Car className="h-3.5 w-3.5" aria-hidden="true" />
                              Start Trip
                            </button>
                          )}

                          {canReview && trip.status === 'In Progress' && (
                            <button
                              type="button"
                              onClick={() => onUpdateTripStatus(trip.id, 'Completed')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Complete
                            </button>
                          )}

                          {isRequester && trip.status === 'Pending Approval' && (
                            <button
                              type="button"
                              onClick={() => onUpdateTripStatus(trip.id, 'Cancelled')}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
