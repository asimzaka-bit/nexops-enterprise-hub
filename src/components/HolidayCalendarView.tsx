import {
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  Info,
  Search,
  Sparkles,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { NavSection } from '../types/nexops';

export interface CorporateHolidayItem {
  id: string;
  name: string;
  dateLabel: string;
  startDateIso: string;
  endDateIso: string;
  weekdayLabel: string;
  daysCount: number;
  category: 'National' | 'Islamic / Religious' | 'Public';
  subjectToMoonSighting?: boolean;
  observanceNotes: string;
  operationalGuidance: string;
}

const NEXOPS_2026_HOLIDAYS: CorporateHolidayItem[] = [
  {
    id: 'hol-2026-eid-ul-fitar',
    name: 'Eid-ul-Fitar',
    dateLabel: 'Mar 20 – Mar 22, 2026',
    startDateIso: '2026-03-20',
    endDateIso: '2026-03-22',
    weekdayLabel: 'Fri – Sun',
    daysCount: 3,
    category: 'Islamic / Religious',
    subjectToMoonSighting: true,
    observanceNotes:
      'Three-day corporate closure marking the conclusion of Ramadan (exact dates subject to Central Ruet-e-Hilal Committee moon-sighting announcement).',
    operationalGuidance:
      'Essential infrastructure & incident responders operate on pre-approved standby rotation; standard SLA clocks pause across non-critical queues.',
  },
  {
    id: 'hol-2026-pakistan-day',
    name: 'Pakistan Day',
    dateLabel: 'Mar 23, 2026',
    startDateIso: '2026-03-23',
    endDateIso: '2026-03-23',
    weekdayLabel: 'Monday',
    daysCount: 1,
    category: 'National',
    observanceNotes:
      'National gazetted holiday commemorating the Lahore Resolution of 1940. All NexOps Enterprise Hub offices remain closed.',
    operationalGuidance:
      'Combined continuity transition following the Eid-ul-Fitar holiday window; regular department operations resume Tuesday, March 24.',
  },
  {
    id: 'hol-2026-eid-ul-azha',
    name: 'Eid-ul-Azha',
    dateLabel: 'May 27 – May 29, 2026',
    startDateIso: '2026-05-27',
    endDateIso: '2026-05-29',
    weekdayLabel: 'Wed – Fri',
    daysCount: 3,
    category: 'Islamic / Religious',
    subjectToMoonSighting: true,
    observanceNotes:
      'Three-day religious holiday commemorating Eid-ul-Azha (subject to official lunar calendar confirmation).',
    operationalGuidance:
      'Department leads must verify Out-of-Office (OOO) backup approval delegates 48 hours before departure so urgent client requests remain routed.',
  },
  {
    id: 'hol-2026-ashura',
    name: 'Ashura (9th & 10th Muharram)',
    dateLabel: 'Jun 25 – Jun 26, 2026',
    startDateIso: '2026-06-25',
    endDateIso: '2026-06-26',
    weekdayLabel: 'Thu – Fri',
    daysCount: 2,
    category: 'Islamic / Religious',
    subjectToMoonSighting: true,
    observanceNotes:
      'Two-day solemn observance for the 9th and 10th of Muharram (exact dates subject to official moon sighting).',
    operationalGuidance:
      'No scheduled maintenance windows, client briefings, or non-emergency deployments are permitted during this two-day window.',
  },
  {
    id: 'hol-2026-independence-day',
    name: 'Independence Day',
    dateLabel: 'Aug 14, 2026',
    startDateIso: '2026-08-14',
    endDateIso: '2026-08-14',
    weekdayLabel: 'Friday',
    daysCount: 1,
    category: 'National',
    observanceNotes:
      'Annual national gazetted holiday celebrating Independence Day across all regional offices and teams.',
    operationalGuidance:
      'Offices closed all day; leave calculations for multi-day PTO requests automatically exclude this public holiday.',
  },
  {
    id: 'hol-2026-eid-milad-un-nabi',
    name: 'Eid Milad-un-Nabi (12th Rabi-ul-Awwal)',
    dateLabel: 'Aug 26, 2026',
    startDateIso: '2026-08-26',
    endDateIso: '2026-08-26',
    weekdayLabel: 'Wednesday',
    daysCount: 1,
    category: 'Islamic / Religious',
    subjectToMoonSighting: true,
    observanceNotes:
      'Official public holiday observing the 12th of Rabi-ul-Awwal (subject to lunar month confirmation).',
    operationalGuidance:
      'Mid-week corporate closure; approvals and QA checkpoints scheduled for Aug 26 automatically shift forward by one business day.',
  },
  {
    id: 'hol-2026-allama-iqbal-day',
    name: 'Allama Iqbal Day',
    dateLabel: 'Nov 09, 2026',
    startDateIso: '2026-11-09',
    endDateIso: '2026-11-09',
    weekdayLabel: 'Monday',
    daysCount: 1,
    category: 'National',
    observanceNotes:
      'National holiday honoring the birth anniversary of Allama Muhammad Iqbal.',
    operationalGuidance:
      'Long-weekend alignment; Q4 operational milestone reviews shift to Tuesday, November 10.',
  },
  {
    id: 'hol-2026-quaid-christmas',
    name: 'Quaid-e-Azam Day / Christmas Day',
    dateLabel: 'Dec 25, 2026',
    startDateIso: '2026-12-25',
    endDateIso: '2026-12-25',
    weekdayLabel: 'Friday',
    daysCount: 1,
    category: 'Public',
    observanceNotes:
      'Joint national & public holiday celebrating the birthday of Quaid-e-Azam Muhammad Ali Jinnah and Christmas Day.',
    operationalGuidance:
      'Year-end financial & procurement sign-offs must be finalized by December 24 at 4:00 PM prior to holiday closure.',
  },
];

interface HolidayCalendarViewProps {
  companyName: string;
  onSelectSection?: (section: NavSection) => void;
}

export function HolidayCalendarView({
  companyName,
  onSelectSection,
}: HolidayCalendarViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | CorporateHolidayItem['category']>(
    'All',
  );
  const [expandedDetailIds, setExpandedDetailIds] = useState<Record<string, boolean>>({});
  const [showAllDetails, setShowAllDetails] = useState(false);

  const todayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const filteredHolidays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return NEXOPS_2026_HOLIDAYS.filter((hol) => {
      if (categoryFilter !== 'All' && hol.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        hol.name.toLowerCase().includes(q) ||
        hol.dateLabel.toLowerCase().includes(q) ||
        hol.weekdayLabel.toLowerCase().includes(q) ||
        hol.category.toLowerCase().includes(q) ||
        hol.observanceNotes.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, categoryFilter]);

  const totalHolidayDays = useMemo(
    () => NEXOPS_2026_HOLIDAYS.reduce((sum, item) => sum + item.daysCount, 0),
    [],
  );

  const nextUpcomingHoliday = useMemo(() => {
    return NEXOPS_2026_HOLIDAYS.find((hol) => hol.endDateIso >= todayIso) ?? null;
  }, [todayIso]);

  const toggleDetailRow = (id: string) => {
    setExpandedDetailIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleToggleExpandAll = () => {
    const nextState = !showAllDetails;
    setShowAllDetails(nextState);
    const updated: Record<string, boolean> = {};
    for (const hol of NEXOPS_2026_HOLIDAYS) {
      updated[hol.id] = nextState;
    }
    setExpandedDetailIds(updated);
  };

  const handleExportCsv = () => {
    const headers = [
      'Holiday Name',
      'Date',
      'Day(s)',
      'Day Count',
      'Category',
      'Moon Sighting Subject',
      'Observance Notes',
      'Operational Guidance',
    ];
    const escapeCell = (val: string | number | boolean) =>
      `"${String(val).replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escapeCell).join(','),
      ...NEXOPS_2026_HOLIDAYS.map((hol) =>
        [
          hol.name,
          hol.dateLabel,
          hol.weekdayLabel,
          hol.daysCount,
          hol.category,
          hol.subjectToMoonSighting ? 'Yes' : 'No',
          hol.observanceNotes,
          hol.operationalGuidance,
        ]
          .map(escapeCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nexops-holiday-calendar-2026.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 overflow-x-clip sm:space-y-6">
      {/* Header Card */}
      <section
        aria-label="Holiday Calendar Header"
        className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900 sm:px-6 sm:py-5 lg:flex-row lg:items-center"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white dark:bg-indigo-600">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl">
                Holiday Calendar
              </h2>
              <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                · 2026 Schedule
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {companyName} — Official corporate public holidays, day counts, and operational
              observance notes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <button
            type="button"
            onClick={handleToggleExpandAll}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            {showAllDetails ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>{showAllDetails ? 'Compact Table' : 'Expand All Details'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export 2026 CSV</span>
          </button>

          {onSelectSection && (
            <button
              type="button"
              onClick={() => onSelectSection('calendar')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Open Enterprise Calendar</span>
              <ExternalLink className="h-3 w-3 opacity-80" />
            </button>
          )}
        </div>
      </section>

      {/* Summary Metrics Row */}
      <section
        aria-label="2026 Holiday Summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Observed 2026 Holidays
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {NEXOPS_2026_HOLIDAYS.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Gazetted national &amp; religious observances
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Scheduled Holiday Days
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {totalHolidayDays} Days
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Excluded from SLA &amp; PTO leave counts
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Next Upcoming Holiday
          </p>
          <p className="mt-2 truncate font-display text-lg font-bold text-[#0F172A] dark:text-indigo-300">
            {nextUpcomingHoliday ? nextUpcomingHoliday.name : 'All 2026 Holidays Completed'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {nextUpcomingHoliday
              ? `${nextUpcomingHoliday.dateLabel} · ${nextUpcomingHoliday.weekdayLabel}`
              : 'Next year schedule published in Q4'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Lunar Calendar Note
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {NEXOPS_2026_HOLIDAYS.filter((h) => h.subjectToMoonSighting).length} Events
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Islamic holidays subject to moon sighting
          </p>
        </div>
      </section>

      {/* Main 2026 Holiday Calendar Table Card */}
      <section
        aria-label="NexOps 2026 Holiday Calendar Schedule"
        className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Filter & Search Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 dark:border-slate-800">
          <div
            role="tablist"
            aria-label="Filter holidays by category"
            className="inline-flex max-w-full items-center overflow-x-auto rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            {(['All', 'National', 'Islamic / Religious', 'Public'] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search holiday, date, or note..."
              aria-label="Search 2026 holidays"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Table */}
        {filteredHolidays.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Calendar className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="mt-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
              No holidays match your filter
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Clear the search query or select &ldquo;All&rdquo; to view the full 2026 schedule.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('All');
              }}
              className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="py-3 pr-3 pl-6 w-12">#</th>
                  <th className="px-3 py-3">Holiday Name</th>
                  <th className="px-3 py-3">Date(s)</th>
                  <th className="px-3 py-3">Day(s)</th>
                  <th className="px-3 py-3 text-right">Duration</th>
                  <th className="px-3 py-3">Observance Notes</th>
                  <th className="py-3 pr-6 pl-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHolidays.map((hol, index) => {
                  const isUpcoming = hol.endDateIso >= todayIso;
                  const isNext = nextUpcomingHoliday?.id === hol.id;
                  const isExpanded = Boolean(expandedDetailIds[hol.id]);

                  return (
                    <Fragment key={hol.id}>
                      <tr
                        className={`transition-colors ${
                          isNext
                            ? 'bg-indigo-50/40 hover:bg-indigo-50/70 dark:bg-indigo-950/20 dark:hover:bg-indigo-950/35'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3.5 pr-3 pl-6 font-mono text-xs font-semibold text-slate-400 tabular-nums dark:text-slate-500">
                          {String(index + 1).padStart(2, '0')}
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {hol.name}
                              </span>
                              {isNext && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                                  Upcoming
                                </span>
                              )}
                            </div>
                            <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {hol.category}
                              {hol.subjectToMoonSighting ? ' · Subject to moon sighting' : ''}
                              {!isUpcoming ? ' · Observed' : ''}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap dark:text-slate-200">
                          {hol.dateLabel}
                        </td>
                        <td className="px-3 py-3.5 text-xs font-medium text-slate-600 whitespace-nowrap dark:text-slate-300">
                          {hol.weekdayLabel}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap dark:text-slate-200">
                          {hol.daysCount} {hol.daysCount === 1 ? 'Day' : 'Days'}
                        </td>
                        <td className="px-3 py-3.5 max-w-md">
                          <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {hol.observanceNotes}
                          </p>
                        </td>
                        <td className="py-3.5 pr-6 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleDetailRow(hol.id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <span>{isExpanded ? 'Hide' : 'Open Detail'}</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr
                          key={`${hol.id}-detail`}
                          className="bg-slate-50/70 dark:bg-slate-950/60"
                        >
                          <td colSpan={7} className="px-6 py-4">
                            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
                              <div>
                                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                                  <Info className="h-3.5 w-3.5 text-[#0F172A] dark:text-indigo-400" />
                                  <span>Observance Overview</span>
                                </p>
                                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                  {hol.observanceNotes}
                                </p>
                              </div>
                              <div>
                                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                                  <Clock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>Operational &amp; SLA Guidance</span>
                                </p>
                                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                                  {hol.operationalGuidance}
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Note */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-[11px] text-slate-500 sm:px-6 dark:border-slate-800 dark:text-slate-400">
          <span>
            Showing {filteredHolidays.length} of {NEXOPS_2026_HOLIDAYS.length} scheduled 2026
            holidays
          </span>
          <span>
            Islamic holiday dates are subject to official lunar sighting confirmation.
          </span>
        </div>
      </section>
    </div>
  );
}
