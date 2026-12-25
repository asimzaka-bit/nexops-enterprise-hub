import { ChevronDown, ChevronRight, GitFork, Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ENTERPRISE_EMPLOYEES } from '../data/enterpriseDataset';
import { formatDateTime } from '../utils/storage';

interface OrgHierarchyTreePanelProps {
  finalBossName?: string;
  companyName?: string;
  printedBy?: string;
}

interface AssistantManagerBranch {
  id: string;
  name: string;
  employees: string[];
}

interface HierarchyTreeData {
  finalBossName: string;
  deputyManagerName: string;
  assistantManagers: AssistantManagerBranch[];
  totalEmployees: number;
}

const PRINT_TARGET_ATTR = 'hierarchy-tree-report';
const PRODUCTION_DOMAIN = 'https://nexops-enterprise-hub.vercel.app';

const PREFERRED_EMPLOYEE_NAMES: string[] = [
  'Usman Nawaz',
  'Danish Hussain',
  'Hassan Nawaz',
  'Kamran Mansoor',
  'Mehwish Farooq',
  'Omar Nawaz',
  'Yasir Hussain',
  'Bilal Qureshi',
  'Noman Akram',
  'Zain Malik',
  'Waqas Akram',
  'Yasir Tariq',
  'Sadia Sheikh',
  'Ali Anwar',
  'Farah Mirza',
  'Noman Khan',
];

const ASSISTANT_MANAGER_COUNT = 4;
const TARGET_EMPLOYEE_COUNT = 16; // 4 employees per Assistant Manager (within 10–20)

function buildEnterpriseHierarchyTree(adminNameOverride?: string): HierarchyTreeData {
  const usedNames = new Set<string>();
  const finalBossName = (adminNameOverride?.trim() || 'Muhammad Hassan Asim');
  usedNames.add(finalBossName.toLowerCase());

  const managers = ENTERPRISE_EMPLOYEES.filter(
    (emp) => emp.isManager && !usedNames.has(emp.name.toLowerCase()),
  );

  // Level 2: Deputy Boss / Deputy Manager from the Our Employee directory
  const deputyRecord =
    managers.find((m) => /deputy|director|vp|vice president|head/i.test(m.designation)) ??
    managers[0];
  const deputyManagerName = deputyRecord?.name || 'Muhammad Ali';
  usedNames.add(deputyManagerName.toLowerCase());

  // Level 3: 4 Assistant Managers from the Our Employee directory
  const remainingManagers = managers.filter(
    (m) => !usedNames.has(m.name.toLowerCase()),
  );
  const selectedAssistantManagers = remainingManagers.slice(0, ASSISTANT_MANAGER_COUNT);
  for (const am of selectedAssistantManagers) {
    usedNames.add(am.name.toLowerCase());
  }

  // Level 4: 16 Employees strictly pulled from ENTERPRISE_EMPLOYEES (names only)
  const employeeByLower = new Map<string, string>();
  for (const emp of ENTERPRISE_EMPLOYEES) {
    if (!emp.isManager) {
      employeeByLower.set(emp.name.toLowerCase(), emp.name);
    }
  }

  const chosenEmployees: string[] = [];
  for (const preferred of PREFERRED_EMPLOYEE_NAMES) {
    const matched = employeeByLower.get(preferred.toLowerCase());
    if (matched && !usedNames.has(matched.toLowerCase())) {
      chosenEmployees.push(matched);
      usedNames.add(matched.toLowerCase());
    }
    if (chosenEmployees.length >= TARGET_EMPLOYEE_COUNT) break;
  }

  if (chosenEmployees.length < TARGET_EMPLOYEE_COUNT) {
    for (const emp of ENTERPRISE_EMPLOYEES) {
      if (emp.isManager) continue;
      const lower = emp.name.toLowerCase();
      if (usedNames.has(lower)) continue;
      chosenEmployees.push(emp.name);
      usedNames.add(lower);
      if (chosenEmployees.length >= TARGET_EMPLOYEE_COUNT) break;
    }
  }

  // Distribute employees evenly across the 4 Assistant Managers
  const assistantManagers: AssistantManagerBranch[] = selectedAssistantManagers.map(
    (am, idx) => ({
      id: am.id,
      name: am.name,
      employees: [],
    }),
  );

  chosenEmployees.forEach((empName, idx) => {
    const bucket = assistantManagers[idx % Math.max(1, assistantManagers.length)];
    if (bucket) {
      bucket.employees.push(empName);
    }
  });

  return {
    finalBossName,
    deputyManagerName,
    assistantManagers,
    totalEmployees: chosenEmployees.length,
  };
}

export function OrgHierarchyTreePanel({
  finalBossName,
  companyName = 'NexOps Enterprise Hub',
  printedBy,
}: OrgHierarchyTreePanelProps) {
  const tree = useMemo(
    () => buildEnterpriseHierarchyTree(finalBossName),
    [finalBossName],
  );

  const [bossExpanded, setBossExpanded] = useState(true);
  const [deputyExpanded, setDeputyExpanded] = useState(true);
  const [expandedAmIds, setExpandedAmIds] = useState<Set<string>>(
    () => new Set(tree.assistantManagers.map((am) => am.id)),
  );
  const [generatedAt, setGeneratedAt] = useState<string>(() => new Date().toISOString());

  const cleanupTimerRef = useRef<number | null>(null);
  const previousDocTitleRef = useRef<string | null>(null);

  useEffect(() => {
    setExpandedAmIds(new Set(tree.assistantManagers.map((am) => am.id)));
  }, [tree.assistantManagers]);

  const cleanupPrintContext = useCallback(() => {
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    document.documentElement.removeAttribute('data-print-target');
    if (previousDocTitleRef.current !== null) {
      document.title = previousDocTitleRef.current;
      previousDocTitleRef.current = null;
    }
  }, []);

  useEffect(() => {
    const handleAfterPrint = () => {
      cleanupPrintContext();
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      cleanupPrintContext();
    };
  }, [cleanupPrintContext]);

  const toggleAssistantManager = (id: string) => {
    setExpandedAmIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExpandAll = () => {
    setBossExpanded(true);
    setDeputyExpanded(true);
    setExpandedAmIds(new Set(tree.assistantManagers.map((am) => am.id)));
  };

  const handleCollapseAll = () => {
    setBossExpanded(true);
    setDeputyExpanded(false);
    setExpandedAmIds(new Set());
  };

  const handlePrintTree = useCallback(() => {
    setGeneratedAt(new Date().toISOString());
    document.documentElement.setAttribute('data-print-target', PRINT_TARGET_ATTR);
    if (previousDocTitleRef.current === null) {
      previousDocTitleRef.current = document.title;
    }
    document.title = `${companyName} - Organizational Hierarchy Tree`;
    window.requestAnimationFrame(() => {
      window.print();
      cleanupTimerRef.current = window.setTimeout(cleanupPrintContext, 500);
    });
  }, [companyName, cleanupPrintContext]);

  const renderTreeBody = (forPrint = false) => {
    const showDeputy = forPrint || bossExpanded;
    const showAms = forPrint || (bossExpanded && deputyExpanded);

    return (
      <div className="flex w-full min-w-0 flex-col items-center">
        {/* Level 1: Final Boss (Admin) */}
        <button
          type="button"
          disabled={forPrint}
          onClick={() => !forPrint && setBossExpanded((prev) => !prev)}
          aria-expanded={showDeputy}
          className={`flex w-full max-w-xs items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors ${
            forPrint
              ? 'border-[#0F172A] bg-white text-[#0F172A]'
              : 'border-[#0F172A] bg-[#0F172A] text-white hover:bg-slate-800 hover:text-white active:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-indigo-400 dark:bg-indigo-600 dark:text-[#FFFFFF] dark:hover:border-indigo-300 dark:hover:bg-indigo-500 dark:hover:text-[#FFFFFF] dark:active:bg-indigo-700'
          }`}
        >
          <div className="min-w-0">
            <p
              className={`text-[10px] font-bold tracking-wider uppercase ${
                forPrint ? 'text-slate-600' : 'text-sky-200 dark:text-indigo-100'
              }`}
            >
              Final Boss (Admin)
            </p>
            <p
              className={`mt-0.5 truncate text-sm font-bold ${
                forPrint ? 'text-[#0F172A]' : 'text-white dark:text-[#FFFFFF]'
              }`}
            >
              {tree.finalBossName}
            </p>
          </div>
          {!forPrint &&
            (showDeputy ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-white/90" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-white/90" aria-hidden="true" />
            ))}
        </button>

        {showDeputy && (
          <>
            {/* Connector: Level 1 -> Level 2 */}
            <div
              className={`h-6 w-px ${forPrint ? 'bg-slate-500' : 'bg-slate-300 dark:bg-slate-600'}`}
              aria-hidden="true"
            />

            {/* Level 2: Deputy Boss / Deputy Manager */}
            <button
              type="button"
              disabled={forPrint}
              onClick={() => !forPrint && setDeputyExpanded((prev) => !prev)}
              aria-expanded={showAms}
              className={`flex w-full max-w-xs items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                forPrint
                  ? 'border-slate-400 bg-white text-[#0F172A]'
                  : 'border-slate-300 bg-slate-50 text-[#0F172A] hover:border-[#0F172A]/40 hover:bg-slate-100 hover:text-[#0F172A] active:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-[#F8FAFC] dark:hover:border-indigo-400 dark:hover:bg-slate-700 dark:hover:text-[#FFFFFF] dark:active:bg-slate-700/90'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-[10px] font-bold tracking-wider uppercase ${
                    forPrint ? 'text-slate-600' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Deputy Boss / Deputy Manager
                </p>
                <p
                  className={`mt-0.5 truncate text-sm font-bold ${
                    forPrint ? 'text-[#0F172A]' : 'text-[#0F172A] dark:text-[#F8FAFC]'
                  }`}
                >
                  {tree.deputyManagerName}
                </p>
              </div>
              {!forPrint &&
                (showAms ? (
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-200"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-200"
                    aria-hidden="true"
                  />
                ))}
            </button>
          </>
        )}

        {showAms && (
          <div className="flex w-full min-w-0 flex-col items-center">
            {/* Connector: Level 2 -> Horizontal Branch Rail */}
            <div
              className={`h-6 w-px ${forPrint ? 'bg-slate-500' : 'bg-slate-300 dark:bg-slate-600'}`}
              aria-hidden="true"
            />

            {/* Level 3 & 4: Assistant Managers -> Employees (Names Only) */}
            <div
              className={`relative grid w-full min-w-0 grid-cols-1 gap-4 ${
                forPrint
                  ? 'grid-cols-4 pt-5'
                  : 'md:grid-cols-2 xl:grid-cols-4 lg:pt-5'
              }`}
            >
              {/* Horizontal connector rail on desktop & print */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-0 right-[12.5%] left-[12.5%] h-px ${
                  forPrint
                    ? 'block bg-slate-500'
                    : 'hidden xl:block bg-slate-300 dark:bg-slate-600'
                }`}
              />

              {tree.assistantManagers.map((am) => {
                const isExpanded = forPrint || expandedAmIds.has(am.id);
                return (
                  <div
                    key={am.id}
                    className="relative flex min-w-0 flex-col items-stretch"
                  >
                    {/* Vertical connector dropping from horizontal rail into each AM */}
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none mx-auto h-5 w-px ${
                        forPrint
                          ? 'block -mt-5 bg-slate-500'
                          : 'hidden xl:block xl:-mt-5 bg-slate-300 dark:bg-slate-600'
                      }`}
                    />

                    {/* Level 3: Assistant Manager Node */}
                    <button
                      type="button"
                      disabled={forPrint}
                      onClick={() => !forPrint && toggleAssistantManager(am.id)}
                      aria-expanded={isExpanded}
                      className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                        forPrint
                          ? 'border-slate-400 bg-white text-[#0F172A]'
                          : 'border-slate-300 bg-white text-[#0F172A] hover:border-[#0F172A]/50 hover:bg-slate-50 hover:text-[#0F172A] active:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-800/90 dark:text-[#F8FAFC] dark:hover:border-indigo-400 dark:hover:bg-slate-700 dark:hover:text-[#FFFFFF] dark:active:bg-slate-700/90'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`text-[10px] font-bold tracking-wider uppercase ${
                            forPrint ? 'text-slate-600' : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Assistant Manager
                        </p>
                        <p
                          className={`mt-0.5 truncate text-xs font-bold sm:text-sm ${
                            forPrint ? 'text-[#0F172A]' : 'text-[#0F172A] dark:text-[#F8FAFC]'
                          }`}
                        >
                          {am.name}
                        </p>
                      </div>
                      {!forPrint &&
                        (isExpanded ? (
                          <ChevronDown
                            className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-200"
                            aria-hidden="true"
                          />
                        ) : (
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-200"
                            aria-hidden="true"
                          />
                        ))}
                    </button>

                    {/* Level 4: Employees (Names Only — No Extra Badges or Clutter) */}
                    {isExpanded && am.employees.length > 0 && (
                      <ul
                        aria-label={`Employees reporting to ${am.name}`}
                        className={`mt-2 ml-4 space-y-1.5 border-l pl-3 ${
                          forPrint
                            ? 'border-slate-400'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {am.employees.map((empName) => (
                          <li
                            key={`${am.id}-${empName}`}
                            className={`relative rounded-md border px-3 py-1.5 text-xs font-medium ${
                              forPrint
                                ? 'border-slate-300 bg-white text-[#111827]'
                                : 'border-slate-200 bg-slate-50/90 text-[#0F172A] dark:border-slate-700 dark:bg-slate-900 dark:text-[#F8FAFC]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute top-1/2 -left-3 h-px w-3 ${
                                forPrint
                                  ? 'bg-slate-400'
                                  : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <span className="block truncate">{empName}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <section
        aria-label="Organizational Hierarchy Tree"
        className="w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
              <GitFork className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                Reporting Hierarchy Tree
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Final Boss → Deputy Manager → {tree.assistantManagers.length} Assistant Managers →{' '}
                {tree.totalEmployees} Employees (names only)
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExpandAll}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={handleCollapseAll}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Collapse All
            </button>
            <button
              type="button"
              onClick={handlePrintTree}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Tree</span>
            </button>
          </div>
        </div>

        <div className="w-full min-w-0 p-4 sm:p-6">
          {renderTreeBody(false)}
        </div>
      </section>

      {/* Print-only white-background portal sheet */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            id="hierarchy-tree-print-sheet"
            className="hierarchy-tree-print-root hidden bg-white text-[#0F172A]"
            aria-hidden="true"
          >
            <header className="mb-5 flex items-start justify-between gap-4 border-b-2 border-[#0F172A] pb-3">
              <div>
                <p className="text-[10px] font-bold tracking-wider text-slate-600 uppercase">
                  {companyName}
                </p>
                <h1 className="mt-0.5 text-lg font-bold text-[#0F172A]">
                  Organizational Hierarchy Tree
                </h1>
                <p className="text-[11px] text-slate-600">
                  Final Boss (Admin) → Deputy Boss / Deputy Manager →{' '}
                  {tree.assistantManagers.length} Assistant Managers → {tree.totalEmployees}{' '}
                  Employees · {PRODUCTION_DOMAIN}
                </p>
              </div>
              <div className="text-right text-[10px] text-slate-700">
                <p>{formatDateTime(generatedAt)}</p>
                {printedBy && <p className="mt-0.5">Prepared by: {printedBy}</p>}
              </div>
            </header>

            {renderTreeBody(true)}
          </div>,
          document.body,
        )}
    </>
  );
}
