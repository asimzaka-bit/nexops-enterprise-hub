import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckSquare,
  Download,
  FileDown,
  Loader2,
  Printer,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AttendanceLog,
  CompanyBrandingConfig,
  OperationalRequest,
  TeamMember,
} from '../types/nexops';
import { NexOpsLogo } from './NexOpsLogo';
import {
  exportFilteredExecutiveReportCsv,
  formatCurrency,
  formatDateTime,
  formatShortDate,
  getOverdueDays,
  getTodayDateString,
  isRequestOverdue,
  isSuperAdminEmail,
  isSuperAdminEmployeeId,
  resolveCleanShareOrigin,
  sanitizeExternalHttpUrl,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_EMPLOYEE_ID,
} from '../utils/storage';
import {
  AssetLinkBadge,
  OverdueBadge,
  PriorityBadge,
  ProjectLinkBadge,
  StatusBadge,
} from './StatusIndicator';

type SortDirection = 'asc' | 'desc';
type DeptSortKey =
  | 'department'
  | 'total'
  | 'completed'
  | 'pending'
  | 'overdue'
  | 'attendanceToday';
type ChecklistSortKey = 'state' | 'label' | 'mandatory' | 'verifiedBy';
type AuditSortKey = 'timestamp' | 'actorName' | 'actionType' | 'details';

interface SortableColumnHeaderProps {
  label: string;
  active: boolean;
  direction: SortDirection;
  align?: 'left' | 'right';
  onClick: () => void;
}

function SortableColumnHeader({
  label,
  active,
  direction,
  align = 'left',
  onClick,
}: SortableColumnHeaderProps) {
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`border-b border-slate-200 px-3 py-2 ${
        align === 'right' ? 'text-right' : 'text-left'
      }`}
    >
      <button
        type="button"
        onClick={onClick}
        title={`Sort by ${label} (${active ? (direction === 'asc' ? 'ascending' : 'descending') : 'click to sort'})`}
        className={`group inline-flex w-full items-center gap-1 font-semibold transition-colors hover:text-[#0F172A] focus:outline-none focus-visible:underline ${
          align === 'right' ? 'justify-end' : 'justify-start'
        } ${active ? 'text-[#0F172A]' : 'text-slate-600'}`}
      >
        <span>{label}</span>
        {active ? (
          direction === 'asc' ? (
            <ArrowUp className="h-3 w-3 shrink-0 text-[#0F172A]" aria-hidden="true" />
          ) : (
            <ArrowDown className="h-3 w-3 shrink-0 text-[#0F172A]" aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown
            className="no-print h-3 w-3 shrink-0 text-slate-400 opacity-75 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        )}
      </button>
    </th>
  );
}

interface OfficialReportModalProps {
  branding: CompanyBrandingConfig;
  requests: OperationalRequest[];
  attendanceLogs?: AttendanceLog[];
  teamMembers?: TeamMember[];
  initialRequestId?: string | null;
  currentUser: TeamMember;
  onClose: () => void;
  onPrintTriggered: (reportTitle: string) => void;
}

export function OfficialReportModal({
  branding,
  requests,
  attendanceLogs = [],
  teamMembers = [],
  initialRequestId = null,
  currentUser,
  onClose,
  onPrintTriggered,
}: OfficialReportModalProps) {
  const [selectedScope, setSelectedScope] = useState<string>(initialRequestId || 'EXECUTIVE');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [deptSort, setDeptSort] = useState<{ key: DeptSortKey; dir: SortDirection }>({
    key: 'department',
    dir: 'asc',
  });
  const [generatedAt, setGeneratedAt] = useState<string>(() => new Date().toISOString());
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const reportSheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setGeneratedAt(new Date().toISOString());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const allDepartments = useMemo(
    () =>
      Array.from(
        new Set([...branding.departments, ...requests.map((r) => r.department).filter(Boolean)]),
      ),
    [branding.departments, requests],
  );

  const filteredRequests = useMemo(
    () =>
      requests.filter((r) => {
        if (departmentFilter !== 'ALL' && r.department !== departmentFilter) return false;
        const createdDay = (r.createdAt || '').slice(0, 10);
        if (fromDate && createdDay && createdDay < fromDate) return false;
        if (toDate && createdDay && createdDay > toDate) return false;
        return true;
      }),
    [requests, departmentFilter, fromDate, toDate],
  );

  const filteredAttendance = useMemo(() => {
    const canViewAllAttendance =
      currentUser.role === 'Admin' || isSuperAdminEmail(currentUser.email);
    const selfEmailLower = currentUser.email.trim().toLowerCase();
    return attendanceLogs.filter((a) => {
      if (
        !canViewAllAttendance &&
        a.userId !== currentUser.id &&
        a.userEmail.trim().toLowerCase() !== selfEmailLower
      ) {
        return false;
      }
      if (departmentFilter !== 'ALL' && a.department !== departmentFilter) return false;
      if (fromDate && a.attendanceDate < fromDate) return false;
      if (toDate && a.attendanceDate > toDate) return false;
      return true;
    });
  }, [attendanceLogs, currentUser.email, currentUser.id, currentUser.role, departmentFilter, fromDate, toDate]);

  const reportDepartments = useMemo(
    () =>
      departmentFilter === 'ALL' ? allDepartments : allDepartments.filter((d) => d === departmentFilter),
    [allDepartments, departmentFilter],
  );

  const previousDocTitleRef = useRef<string | null>(null);
  const cleanupTimerRef = useRef<number | null>(null);

  const targetRequest =
    selectedScope !== 'EXECUTIVE'
      ? requests.find((r) => r.id === selectedScope) ?? null
      : null;

  const superAdminMember = useMemo(
    () =>
      teamMembers.find(
        (m) => isSuperAdminEmail(m.email) || isSuperAdminEmployeeId(m.employeeId),
      ) ?? (isSuperAdminEmail(currentUser.email) ? currentUser : null),
    [teamMembers, currentUser],
  );

  const isCurrentUserSuperAdmin =
    isSuperAdminEmail(currentUser.email) || isSuperAdminEmployeeId(currentUser.employeeId);

  const sourceRecordUrl = useMemo(() => {
    try {
      const url = new URL(resolveCleanShareOrigin());
      url.search = '';
      url.hash = '';
      url.searchParams.set('section', 'requests');
      if (targetRequest) {
        url.searchParams.set('requestId', targetRequest.id);
      } else {
        if (departmentFilter !== 'ALL') {
          url.searchParams.set('department', departmentFilter);
        }
        if (fromDate) url.searchParams.set('from', fromDate);
        if (toDate) url.searchParams.set('to', toDate);
        url.searchParams.set('report', 'official');
      }
      return sanitizeExternalHttpUrl(url.toString()) ?? url.toString();
    } catch {
      return targetRequest
        ? `?section=requests&requestId=${encodeURIComponent(targetRequest.id)}`
        : '?section=requests&report=official';
    }
  }, [targetRequest, departmentFilter, fromDate, toDate]);

  const safeSourceRecordUrl = useMemo(
    () => sanitizeExternalHttpUrl(sourceRecordUrl),
    [sourceRecordUrl],
  );

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(sourceRecordUrl, {
      width: 256,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceRecordUrl]);

  const qrSvgData = useMemo(() => {
    try {
      const qr = QRCode.create(sourceRecordUrl, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const quietZone = 2;
      const total = size + quietZone * 2;
      const parts: string[] = [];
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (qr.modules.get(r, c)) {
            parts.push(`M${c + quietZone} ${r + quietZone}h1v1h-1z`);
          }
        }
      }
      return { total, pathData: parts.join('') };
    } catch {
      return null;
    }
  }, [sourceRecordUrl]);

  const activeReportTitle = targetRequest
    ? `Official Dossier ${targetRequest.id}`
    : `Executive Operations Governance Report (${departmentFilter === 'ALL' ? 'All Departments' : departmentFilter})`;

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
    const handleBeforePrint = () => {
      setGeneratedAt(new Date().toISOString());
      document.documentElement.setAttribute('data-print-target', 'official-report');
      if (previousDocTitleRef.current === null) {
        previousDocTitleRef.current = document.title;
        document.title = `${branding.companyName} - ${activeReportTitle}`;
      }
    };
    const handleAfterPrint = () => {
      cleanupPrintContext();
    };
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      cleanupPrintContext();
    };
  }, [activeReportTitle, branding.companyName, cleanupPrintContext]);

  const handlePrint = () => {
    setGeneratedAt(new Date().toISOString());
    document.documentElement.setAttribute('data-print-target', 'official-report');
    if (previousDocTitleRef.current === null) {
      previousDocTitleRef.current = document.title;
    }
    document.title = `${branding.companyName} - ${activeReportTitle}`;
    onPrintTriggered(activeReportTitle);
    window.print();
    cleanupTimerRef.current = window.setTimeout(cleanupPrintContext, 500);
  };

  const handleExportCsv = () => {
    const scopeReqs = targetRequest ? [targetRequest] : filteredRequests;
    exportFilteredExecutiveReportCsv({
      companyName: branding.companyName,
      departmentFilter: departmentFilter === 'ALL' ? 'All Departments' : departmentFilter,
      fromDate,
      toDate,
      preparedBy: `${currentUser.name} (${currentUser.employeeId})`,
      requests: scopeReqs,
      attendanceLogs: filteredAttendance,
    });
    onPrintTriggered(
      `CSV Executive Report (${departmentFilter === 'ALL' ? 'All Departments' : departmentFilter})`,
    );
  };

  const handleExportPdf = async () => {
    if (isExportingPdf || !reportSheetRef.current) return;
    setIsExportingPdf(true);
    const exportIso = new Date().toISOString();
    setGeneratedAt(exportIso);

    try {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });

      const targetEl = reportSheetRef.current;
      if (!targetEl) return;

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas-pro'),
        import('jspdf'),
      ]);

      const cloneWidthPx = 720;
      const avoidRangesCssPx: Array<{ top: number; bottom: number }> = [];
      let qrRectCssPx: { left: number; top: number; width: number; height: number } | null = null;

      const canvas = await html2canvas(targetEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1024,
        onclone: (clonedDoc) => {
          clonedDoc.documentElement.classList.remove('dark');
          clonedDoc.documentElement.style.setProperty('--nexops-text-scale', '1');
          const clonedSheet = clonedDoc.getElementById('official-print-report');
          if (!clonedSheet) return;

          clonedSheet.style.width = `${cloneWidthPx}px`;
          clonedSheet.style.maxWidth = `${cloneWidthPx}px`;
          clonedSheet.style.margin = '0';
          clonedSheet.style.padding = '0';
          clonedSheet.style.border = 'none';
          clonedSheet.style.borderRadius = '0';
          clonedSheet.style.boxShadow = 'none';
          clonedSheet.style.background = '#ffffff';
          clonedSheet.style.color = '#0f172a';

          clonedSheet.querySelectorAll<HTMLElement>('.no-print').forEach((el) => {
            el.style.display = 'none';
          });
          clonedSheet.querySelectorAll<HTMLElement>('.overflow-x-auto').forEach((el) => {
            el.style.overflow = 'visible';
            el.style.width = '100%';
            el.style.maxWidth = '100%';
          });
          clonedSheet.querySelectorAll<HTMLElement>('table').forEach((tbl) => {
            tbl.style.width = '100%';
            tbl.style.maxWidth = '100%';
            tbl.style.minWidth = '0';
            tbl.style.fontSize = '11px';
          });
          clonedSheet.querySelectorAll<HTMLElement>('th, td, th *, td *').forEach((cell) => {
            cell.style.whiteSpace = 'normal';
            cell.style.overflowWrap = 'anywhere';
            cell.style.wordBreak = 'break-word';
          });

          const headerRow = clonedSheet.querySelector<HTMLElement>('.print-header-row');
          if (headerRow) {
            headerRow.style.display = 'flex';
            headerRow.style.flexWrap = 'nowrap';
            headerRow.style.justifyContent = 'space-between';
            headerRow.style.alignItems = 'flex-start';
          }
          const kpiGrid = clonedSheet.querySelector<HTMLElement>('.print-kpi-grid');
          if (kpiGrid) {
            kpiGrid.style.display = 'grid';
            kpiGrid.style.gridTemplateColumns = 'repeat(4, minmax(0, 1fr))';
            kpiGrid.style.gap = '8px';
          }
          const meta5 = clonedSheet.querySelector<HTMLElement>('.print-meta-grid-5');
          if (meta5) {
            meta5.style.display = 'grid';
            meta5.style.gridTemplateColumns = 'repeat(5, minmax(0, 1fr))';
            meta5.style.gap = '8px';
          }
          const meta3 = clonedSheet.querySelector<HTMLElement>('.print-meta-grid-3');
          if (meta3) {
            meta3.style.display = 'grid';
            meta3.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))';
            meta3.style.gap = '8px';
          }
          const signoffGrid = clonedSheet.querySelector<HTMLElement>('.print-signoff-grid');
          if (signoffGrid) {
            signoffGrid.style.display = 'grid';
            signoffGrid.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
            signoffGrid.style.gap = '12px';
          }

          const rootRect = clonedSheet.getBoundingClientRect();
          const qrNode = clonedSheet.querySelector<HTMLElement>('[data-audit-qr="true"]');
          if (qrNode) {
            const qrRect = qrNode.getBoundingClientRect();
            if (qrRect.width > 0 && qrRect.height > 0) {
              qrRectCssPx = {
                left: qrRect.left - rootRect.left,
                top: qrRect.top - rootRect.top,
                width: qrRect.width,
                height: qrRect.height,
              };
            }
          }
          clonedSheet.querySelectorAll<HTMLElement>('.print-avoid-break, tr').forEach((node) => {
            const rect = node.getBoundingClientRect();
            const top = rect.top - rootRect.top;
            const bottom = rect.bottom - rootRect.top;
            if (bottom > top) {
              avoidRangesCssPx.push({ top, bottom });
            }
          });
        },
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      pdf.setProperties({
        title: `${branding.companyName} - ${activeReportTitle}`,
        subject: 'NexOps Official Governance & Audit Report (A4 Portrait)',
        creator: branding.companyName,
      });

      const pageWidthMm = 210;
      const pageHeightMm = 297;
      const marginXMm = 14;
      const marginTopMm = 12;
      const marginBottomMm = 15;
      const contentWidthMm = pageWidthMm - marginXMm * 2; // 182mm
      const contentHeightMm = pageHeightMm - marginTopMm - marginBottomMm; // 270mm

      const pxPerMm = canvas.width / contentWidthMm;
      const maxSliceHeightPx = Math.floor(contentHeightMm * pxPerMm);
      const cssToCanvasScale = canvas.width / cloneWidthPx;

      const avoidRangesCanvasPx = avoidRangesCssPx.map((r) => ({
        top: r.top * cssToCanvasScale,
        bottom: r.bottom * cssToCanvasScale,
      }));

      const slices: Array<{ startY: number; height: number }> = [];
      let currentY = 0;
      while (currentY < canvas.height) {
        let nextY = Math.min(currentY + maxSliceHeightPx, canvas.height);
        if (nextY < canvas.height) {
          for (const range of avoidRangesCanvasPx) {
            if (
              range.top < nextY &&
              range.bottom > nextY &&
              range.top > currentY + maxSliceHeightPx * 0.25
            ) {
              nextY = Math.floor(range.top);
            }
          }
          if (nextY <= currentY) {
            nextY = Math.min(currentY + maxSliceHeightPx, canvas.height);
          }
        }
        slices.push({ startY: currentY, height: nextY - currentY });
        currentY = nextY;
      }

      const sliceCanvas = document.createElement('canvas');
      const sliceCtx = sliceCanvas.getContext('2d');
      const totalPages = slices.length;

      slices.forEach((slice, idx) => {
        if (idx > 0) pdf.addPage();
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = slice.height;
        if (sliceCtx) {
          sliceCtx.fillStyle = '#ffffff';
          sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
          sliceCtx.drawImage(
            canvas,
            0,
            slice.startY,
            canvas.width,
            slice.height,
            0,
            0,
            canvas.width,
            slice.height,
          );
        }

        const sliceHeightMm = slice.height / pxPerMm;
        const imgData = sliceCanvas.toDataURL('image/png');
        pdf.addImage(
          imgData,
          'PNG',
          marginXMm,
          marginTopMm,
          contentWidthMm,
          sliceHeightMm,
          undefined,
          'FAST',
        );

        if (idx === 0 && qrRectCssPx && safeSourceRecordUrl) {
          const qrX = marginXMm + (qrRectCssPx.left / cloneWidthPx) * contentWidthMm;
          const qrY = marginTopMm + (qrRectCssPx.top / cloneWidthPx) * contentWidthMm;
          const qrW = (qrRectCssPx.width / cloneWidthPx) * contentWidthMm;
          const qrH = (qrRectCssPx.height / cloneWidthPx) * contentWidthMm;
          pdf.link(qrX, qrY, qrW, qrH, { url: safeSourceRecordUrl });
        }

        // Branded A4 Portrait Footer
        pdf.setDrawColor(226, 232, 240);
        pdf.setLineWidth(0.25);
        pdf.line(marginXMm, pageHeightMm - 10.5, pageWidthMm - marginXMm, pageHeightMm - 10.5);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(100, 116, 139);
        pdf.text(
          `${branding.companyName} · ${activeReportTitle}`.slice(0, 88),
          marginXMm,
          pageHeightMm - 6.5,
        );
        pdf.text(
          `A4 Portrait · Page ${idx + 1} of ${totalPages}`,
          pageWidthMm - marginXMm,
          pageHeightMm - 6.5,
          { align: 'right' },
        );
      });

      const rawBaseName = targetRequest
        ? `NexOps-Official-Dossier-${targetRequest.id}`
        : `NexOps-Executive-Report-${departmentFilter === 'ALL' ? 'All-Departments' : departmentFilter}`;
      const safeFileName = `${rawBaseName.replace(/[^a-zA-Z0-9._-]+/g, '-')}-${exportIso.slice(0, 10)}.pdf`;
      pdf.save(safeFileName);
      onPrintTriggered(`PDF file (${safeFileName})`);
    } catch {
      onPrintTriggered('A4 Portrait PDF export (please use Print if blocked by browser)');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Executive aggregate stats
  const todayStr = getTodayDateString();
  const totalRequests = filteredRequests.length;
  const approvedCount = filteredRequests.filter((r) => r.status === 'Approved').length;
  const pendingCount = filteredRequests.filter(
    (r) => r.status === 'Draft' || r.status === 'Submitted',
  ).length;
  const inProgressCount = filteredRequests.filter(
    (r) => r.status === 'Under QA Review' || r.status === 'Revision Required',
  ).length;
  const revisionCount = filteredRequests.filter((r) => r.status === 'Revision Required').length;
  const overdueRequests = filteredRequests.filter((r) => isRequestOverdue(r));

  const toggleDeptSort = (key: DeptSortKey) => {
    setDeptSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'department' ? 'asc' : 'desc' },
    );
  };

  const sortedDepartmentRows = useMemo(() => {
    const rows = reportDepartments.map((dept) => {
      const items = filteredRequests.filter((r) => r.department === dept);
      const completed = items.filter((r) => r.status === 'Approved').length;
      const pending = items.filter(
        (r) =>
          r.status === 'Draft' ||
          r.status === 'Submitted' ||
          r.status === 'Under QA Review' ||
          r.status === 'Revision Required',
      ).length;
      const overdue = items.filter((r) => isRequestOverdue(r)).length;
      const attendanceToday = filteredAttendance.filter(
        (a) =>
          a.department === dept && (fromDate || toDate ? true : a.attendanceDate === todayStr),
      ).length;
      return {
        dept,
        total: items.length,
        completed,
        pending,
        overdue,
        attendanceToday,
      };
    });

    const factor = deptSort.dir === 'asc' ? 1 : -1;
    return rows.sort((a, b) => {
      switch (deptSort.key) {
        case 'department':
          return a.dept.localeCompare(b.dept) * factor;
        case 'total':
          return (a.total - b.total) * factor || a.dept.localeCompare(b.dept);
        case 'completed':
          return (a.completed - b.completed) * factor || a.dept.localeCompare(b.dept);
        case 'pending':
          return (a.pending - b.pending) * factor || a.dept.localeCompare(b.dept);
        case 'overdue':
          return (a.overdue - b.overdue) * factor || a.dept.localeCompare(b.dept);
        case 'attendanceToday':
          return (a.attendanceToday - b.attendanceToday) * factor || a.dept.localeCompare(b.dept);
      }
    });
  }, [reportDepartments, filteredRequests, filteredAttendance, fromDate, toDate, todayStr, deptSort]);

  return (
    <div
      className="print-report-overlay official-report-print-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2.5 backdrop-blur-xs sm:p-4 dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="official-report-heading"
    >
      <div className="print-report-dialog flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Non-Printable Modal Action Bar */}
        <div className="no-print space-y-2.5 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 sm:py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <h2
                id="official-report-heading"
                className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Official Governance Report Preview
              </h2>
              <select
                aria-label="Select report scope"
                value={selectedScope}
                onChange={(e) => setSelectedScope(e.target.value)}
                className="h-8 max-w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="EXECUTIVE">Executive Portfolio Summary</option>
                {requests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} — {r.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExportPdf()}
                disabled={isExportingPdf}
                title="Download high-fidelity A4 Portrait PDF directly from the print-ready report"
                aria-label="Export Official Report as A4 Portrait PDF"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#0F172A] bg-white px-3 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#0F172A] hover:text-white disabled:cursor-wait disabled:opacity-65 whitespace-nowrap dark:border-indigo-500 dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-indigo-600 dark:hover:text-white"
              >
                {isExportingPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                <span>{isExportingPdf ? 'Generating PDF…' : 'Export PDF'}</span>
              </button>
              <div className="group relative inline-flex">
                <button
                  type="button"
                  onClick={handlePrint}
                  title="Generates a print-friendly A4 portrait version of this report"
                  aria-label="Print Official Report (A4 Portrait)"
                  aria-describedby="official-report-print-tooltip"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-white transition-colors hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                >
                  <Printer className="h-4 w-4" />
                </button>
                <div
                  id="official-report-print-tooltip"
                  role="tooltip"
                  className="pointer-events-none invisible absolute top-full left-0 z-30 mt-2 w-64 max-w-[calc(100vw-3rem)] translate-y-1 rounded-lg border border-slate-700/80 bg-[#0F172A] px-3 py-2 text-[11px] leading-snug font-normal text-slate-100 opacity-0 shadow-lg transition-all duration-150 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 sm:left-auto sm:right-0 dark:border-slate-700 dark:bg-slate-800"
                >
                  Generates a print-friendly <strong className="font-semibold text-white">A4 portrait</strong> version of this report without surrounding app controls.
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close report preview"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!targetRequest && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5 text-xs dark:border-slate-800">
              <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="font-semibold">Department:</span>
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="h-7 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">All Departments</option>
                  {allDepartments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="font-semibold">From:</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="h-7 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="font-semibold">To:</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="h-7 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>

              {(departmentFilter !== 'ALL' || fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setDepartmentFilter('ALL');
                    setFromDate('');
                    setToDate('');
                  }}
                  className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Reset Filters
                </button>
              )}
            </div>
          )}
        </div>

        {/* Printable Document Body (kept crisp white paper for WYSIWYG A4 portrait print/PDF fidelity) */}
        <div className="print-report-scroll flex-1 overflow-y-auto bg-slate-100/80 p-4 sm:p-8 md:p-10 dark:bg-slate-950/90">
          <div
            ref={reportSheetRef}
            id="official-print-report"
            className="official-report-a4-sheet mx-auto max-w-[210mm] space-y-7 rounded-xl bg-white p-5 text-slate-900 shadow-sm sm:p-8"
          >
            {/* Corporate Letterhead */}
            <header className="print-header-row flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
              <NexOpsLogo
                size={38}
                showWordmark
                layout="horizontal"
                surface="light"
                title={branding.companyName}
                tagline={branding.tagline}
                wordmarkClassName="block font-sans text-lg font-semibold tracking-tight text-slate-900"
                taglineClassName="mt-0.5 block font-sans text-xs font-normal text-slate-500"
              />

              <div className="flex flex-wrap items-start justify-end gap-3.5 sm:flex-nowrap">
                <div className="text-right text-xs">
                  <p className="font-semibold text-slate-900">
                    {targetRequest ? 'Official Request Approval Dossier' : 'Executive Portfolio Audit'}
                  </p>
                  {targetRequest ? (
                    <p className="mt-0.5 font-mono text-[11px] font-semibold text-indigo-700 tabular-nums">
                      Source Record: {targetRequest.id}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[11px] font-medium text-indigo-700">
                      Scope: {departmentFilter === 'ALL' ? 'All Departments' : departmentFilter} ·{' '}
                      {fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Present'}` : 'All Dates'}
                    </p>
                  )}
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                    Generated: {formatDateTime(generatedAt)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Prepared by: <span className="font-semibold text-slate-900">{currentUser.name}</span> ·{' '}
                    {currentUser.signOffTitle || currentUser.title} ({currentUser.employeeId})
                  </p>
                </div>

                {(qrDataUrl || qrSvgData) && (
                  <a
                    href={safeSourceRecordUrl ?? undefined}
                    target="_self"
                    data-audit-qr="true"
                    className="group flex shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-white p-1.5 text-center transition-colors hover:border-[#0F172A]/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/40"
                    title={`Verify source record in NexOps: ${sourceRecordUrl}`}
                    aria-label={
                      targetRequest
                        ? `Scan or open NexOps audit verification link for record ${targetRequest.id}`
                        : 'Scan or open NexOps audit verification link for portfolio report'
                    }
                  >
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        width={64}
                        height={64}
                        alt={
                          targetRequest
                            ? `Audit verification QR code linking to NexOps record ${targetRequest.id}`
                            : 'Audit verification QR code linking to NexOps portfolio report'
                        }
                        className="h-[64px] w-[64px] bg-white object-contain"
                      />
                    ) : (
                      qrSvgData && (
                        <svg
                          width={64}
                          height={64}
                          viewBox={`0 0 ${qrSvgData.total} ${qrSvgData.total}`}
                          shapeRendering="crispEdges"
                          role="img"
                          aria-label={
                            targetRequest
                              ? `Audit verification QR code linking to NexOps record ${targetRequest.id}`
                              : 'Audit verification QR code linking to NexOps portfolio report'
                          }
                          className="h-[64px] w-[64px] bg-white"
                        >
                          <rect width={qrSvgData.total} height={qrSvgData.total} fill="#FFFFFF" />
                          <path d={qrSvgData.pathData} fill="#0F172A" />
                        </svg>
                      )
                    )}
                    <span className="mt-1 font-mono text-[8px] leading-none font-bold tracking-wider text-[#0F172A] uppercase">
                      {targetRequest ? targetRequest.id : 'PORTFOLIO AUDIT'}
                    </span>
                    <span className="mt-0.5 text-[7.5px] leading-none font-medium text-slate-500 group-hover:text-[#0F172A]">
                      Scan to Verify
                    </span>
                  </a>
                )}
              </div>
            </header>

            {targetRequest ? (
              <SingleRequestReportBody key={targetRequest.id} request={targetRequest} />
            ) : (
              <div className="space-y-7">
                {/* Executive KPI Grid */}
                <section className="print-avoid-break">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    01. Executive Governance Summary
                  </h3>
                  <div className="print-kpi-grid mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 p-3.5">
                      <p className="text-[11px] font-medium text-slate-500">Total Requests</p>
                      <p className="mt-1 font-display text-xl font-bold tabular-nums">
                        {totalRequests}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3.5">
                      <p className="text-[11px] font-medium text-slate-500">Approved</p>
                      <p className="mt-1 font-display text-xl font-bold text-emerald-700 tabular-nums">
                        {approvedCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3.5">
                      <p className="text-[11px] font-medium text-slate-500">Pending / In Progress</p>
                      <p className="mt-1 font-display text-xl font-bold text-amber-700 tabular-nums">
                        {pendingCount} / {inProgressCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3.5">
                      <p className="text-[11px] font-medium text-slate-500">
                        Overdue / Revision
                      </p>
                      <p className="mt-1 font-display text-xl font-bold text-rose-700 tabular-nums">
                        {overdueRequests.length} / {revisionCount}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Departmental Breakdown */}
                <section>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    02. Department Workload &amp; Today&apos;s Attendance Summary
                  </h3>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[540px] border-collapse border border-slate-200 text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 font-semibold text-slate-600">
                        <SortableColumnHeader
                          label="Department"
                          active={deptSort.key === 'department'}
                          direction={deptSort.dir}
                          onClick={() => toggleDeptSort('department')}
                        />
                        <SortableColumnHeader
                          label="Total"
                          align="right"
                          active={deptSort.key === 'total'}
                          direction={deptSort.dir}
                          onClick={() => toggleDeptSort('total')}
                        />
                        <SortableColumnHeader
                          label="Completed"
                          align="right"
                          active={deptSort.key === 'completed'}
                          direction={deptSort.dir}
                          onClick={() => toggleDeptSort('completed')}
                        />
                        <SortableColumnHeader
                          label="Pending / In Progress"
                          align="right"
                          active={deptSort.key === 'pending'}
                          direction={deptSort.dir}
                          onClick={() => toggleDeptSort('pending')}
                        />
                        <SortableColumnHeader
                          label="Overdue SLA"
                          align="right"
                          active={deptSort.key === 'overdue'}
                          direction={deptSort.dir}
                          onClick={() => toggleDeptSort('overdue')}
                        />
                        <SortableColumnHeader
                          label="Attendance Today"
                          align="right"
                          active={deptSort.key === 'attendanceToday'}
                          direction={deptSort.dir}
                          onClick={() => toggleDeptSort('attendanceToday')}
                        />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {sortedDepartmentRows.map((row) => (
                        <tr key={row.dept}>
                          <td className="px-3 py-2 font-semibold text-slate-900">{row.dept}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.total}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-emerald-700 tabular-nums">
                            {row.completed}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.pending}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-rose-700 tabular-nums">
                            {row.overdue}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-indigo-700 tabular-nums">
                            {row.attendanceToday}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </section>

                {/* Individual Request Register with QA & Audit Summary */}
                <section className="space-y-4">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    03. Operational Request Register &amp; QA Verification Status ({filteredRequests.length})
                  </h3>
                  {filteredRequests.length === 0 ? (
                    <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                      No operational requests match the selected department and date range filters.
                    </p>
                  ) : (
                    filteredRequests.map((req) => {
                    const overdue = isRequestOverdue(req);
                    const verified = req.checklist.filter((c) => c.checked).length;
                    const latestEvent = [...req.auditTrail].sort(
                      (a, b) =>
                        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
                    )[0];

                    return (
                      <div
                        key={req.id}
                        className="print-avoid-break rounded-lg border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-indigo-700 tabular-nums">
                              {req.id}
                            </span>
                            <span className="text-xs font-bold text-slate-900">{req.title}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {overdue && <OverdueBadge days={getOverdueDays(req.dueDate)} />}
                            <PriorityBadge priority={req.priority} />
                            <StatusBadge status={req.status} />
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-600">
                          <span>Dept: {req.department}</span>
                          <span>Owner: {req.submittedBy}</span>
                          <span>Reviewer: {req.assignedReviewer}</span>
                          <span className="font-mono tabular-nums">
                            Due: {formatShortDate(req.dueDate)}
                          </span>
                          <span className="font-mono tabular-nums">
                            QA Gates: {verified}/{req.checklist.length} Verified
                          </span>
                          {req.projectCode && (
                            <ProjectLinkBadge code={req.projectCode} name={req.projectName} />
                          )}
                          {req.assetTag && (
                            <AssetLinkBadge tag={req.assetTag} name={req.assetName} />
                          )}
                        </div>

                        {latestEvent && (
                          <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                            <span className="font-semibold text-slate-800">Latest Audit:</span>{' '}
                            [{formatDateTime(latestEvent.timestamp)}] {latestEvent.actorName} —{' '}
                            {latestEvent.details}
                          </p>
                        )}
                      </div>
                    );
                  })
                  )}
                </section>
              </div>
            )}

            {/* Dedicated Digital Sign-Off Section (Super Admin Verification Stamp, Name & Current Timestamp) */}
            <section
              aria-labelledby="official-report-digital-signoff-heading"
              className="print-avoid-break rounded-xl border border-slate-300 bg-slate-50/70 p-4 sm:p-5"
            >
              <div className="print-signoff-row mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div>
                  <h3
                    id="official-report-digital-signoff-heading"
                    className="font-display text-sm font-bold tracking-tight text-[#0F172A]"
                  >
                    Digital Sign-Off
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Compliance Audit Trail &amp; Authorized Super Admin Verification
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#0F172A]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0F172A]" />
                  <span>{SUPER_ADMIN_EMPLOYEE_ID} Governance</span>
                </span>
              </div>

              <div className="print-signoff-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Super Admin Name, Signature & Current Timestamp Placeholder */}
                <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5">
                  <div>
                    <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                      Super Admin Name
                    </p>
                    <div className="mt-1.5 border-b border-dashed border-slate-300 pb-1.5">
                      <p className="font-display text-sm font-bold text-[#0F172A]">
                        {superAdminMember?.name || '______________________________ (Super Admin)'}
                      </p>
                      <p className="text-[11px] font-medium text-indigo-700">
                        {superAdminMember?.signOffTitle || 'Sole Super Administrator'} ·{' '}
                        {SUPER_ADMIN_EMPLOYEE_ID}
                      </p>
                    </div>
                    <p className="mt-1.5 font-mono text-[10px] text-slate-500">
                      Authority: {SUPER_ADMIN_EMAIL}
                    </p>
                  </div>

                  <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                    <p>
                      Prepared by:{' '}
                      <span className="font-semibold text-slate-900">{currentUser.name}</span> (
                      {currentUser.employeeId})
                    </p>
                    <p className="font-mono text-[10px] font-semibold text-[#0F172A] tabular-nums">
                      Current Timestamp: {formatDateTime(generatedAt)}
                    </p>
                    <p className="pt-1 font-mono text-[10px] text-slate-500">
                      Authorized Signature: ________________________
                    </p>
                  </div>
                </div>

                {/* Super Admin Verification Stamp & Timestamp Placeholder */}
                <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#0F172A]/35 bg-white px-4 py-4 text-center">
                  <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-dashed border-[#0F172A]/45 bg-slate-50/70">
                    <ShieldCheck className="h-5 w-5 text-[#0F172A]/75" />
                    <span className="mt-0.5 font-mono text-[7px] leading-none font-bold tracking-widest text-[#0F172A]/80 uppercase">
                      {isCurrentUserSuperAdmin ? 'VERIFIED' : 'STAMP'}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[11px] font-bold tracking-wide text-[#0F172A] uppercase">
                    Super Admin Verification Stamp
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                    {SUPER_ADMIN_EMPLOYEE_ID} • {SUPER_ADMIN_EMAIL}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-slate-600 tabular-nums">
                    Timestamp: {formatDateTime(generatedAt)}
                  </p>
                  <p className="mt-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {isCurrentUserSuperAdmin
                      ? `Digitally Endorsed (${formatShortDate(generatedAt)})`
                      : 'Official Verification Stamp Placeholder'}
                  </p>
                </div>
              </div>
            </section>

            {/* Official Sign-Off Footer */}
            <footer className="print-avoid-break border-t border-slate-200 pt-4 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{branding.companyName} · Internal Operations &amp; Compliance Dossier</span>
                <span className="font-mono tabular-nums">Document Ref: NX-{generatedAt.slice(0, 10)}</span>
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}

function SingleRequestReportBody({ request }: { request: OperationalRequest }) {
  const [checklistSort, setChecklistSort] = useState<{
    key: ChecklistSortKey;
    dir: SortDirection;
  } | null>(null);
  const [auditSort, setAuditSort] = useState<{
    key: AuditSortKey;
    dir: SortDirection;
  }>({ key: 'timestamp', dir: 'asc' });

  const overdue = isRequestOverdue(request);
  const overdueDays = overdue ? getOverdueDays(request.dueDate) : 0;
  const totalChecks = request.checklist.length;
  const doneChecks = request.checklist.filter((c) => c.checked).length;
  const completionPct = totalChecks > 0 ? Math.round((doneChecks / totalChecks) * 100) : 100;

  const toggleChecklistSort = (key: ChecklistSortKey) => {
    setChecklistSort((prev) =>
      prev && prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'state' || key === 'mandatory' ? 'desc' : 'asc' },
    );
  };

  const toggleAuditSort = (key: AuditSortKey) => {
    setAuditSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'timestamp' ? 'desc' : 'asc' },
    );
  };

  const sortedChecklist = useMemo(() => {
    if (!checklistSort) return request.checklist;
    const factor = checklistSort.dir === 'asc' ? 1 : -1;
    return [...request.checklist].sort((a, b) => {
      switch (checklistSort.key) {
        case 'state':
          return (Number(a.checked) - Number(b.checked)) * factor || a.label.localeCompare(b.label);
        case 'label':
          return a.label.localeCompare(b.label) * factor;
        case 'mandatory':
          return (
            (Number(a.mandatory) - Number(b.mandatory)) * factor || a.label.localeCompare(b.label)
          );
        case 'verifiedBy':
          return (a.verifiedBy || '').localeCompare(b.verifiedBy || '') * factor;
      }
    });
  }, [request.checklist, checklistSort]);

  const sortedAuditTrail = useMemo(() => {
    const factor = auditSort.dir === 'asc' ? 1 : -1;
    return [...request.auditTrail].sort((a, b) => {
      switch (auditSort.key) {
        case 'timestamp':
          return (
            (new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()) * factor
          );
        case 'actorName':
          return a.actorName.localeCompare(b.actorName) * factor;
        case 'actionType':
          return a.actionType.localeCompare(b.actionType) * factor;
        case 'details':
          return a.details.localeCompare(b.details) * factor;
      }
    });
  }, [request.auditTrail, auditSort]);

  return (
    <div className="space-y-6">
      {/* Request Identification & Status */}
      <section className="print-avoid-break rounded-xl border border-slate-200 bg-slate-50/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-indigo-700 tabular-nums">
              {request.id}
            </span>
            <PriorityBadge priority={request.priority} />
            <StatusBadge status={request.status} />
            {overdue && <OverdueBadge days={overdueDays} />}
            {request.projectCode && (
              <ProjectLinkBadge code={request.projectCode} name={request.projectName} />
            )}
            {request.assetTag && (
              <AssetLinkBadge tag={request.assetTag} name={request.assetName} />
            )}
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Target Due: {formatShortDate(request.dueDate)}
            {overdue ? ` (${overdueDays}d overdue)` : ''}
          </span>
        </div>

        <h3 className="mt-3 font-display text-lg font-bold text-slate-900">{request.title}</h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-700">{request.description}</p>

        <div className="print-meta-grid-5 mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 text-xs sm:grid-cols-5">
          <div>
            <p className="text-[11px] text-slate-500">Department</p>
            <p className="font-semibold text-slate-900">{request.department}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Category</p>
            <p className="font-semibold text-slate-900">{request.category}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Project / Client</p>
            <p className="font-semibold text-slate-900">
              {request.projectCode
                ? `${request.projectCode}${request.projectName ? ` · ${request.projectName}` : ''}`
                : 'General Operations'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Submitted By</p>
            <p className="font-semibold text-slate-900">{request.submittedBy}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Assigned Reviewer</p>
            <p className="font-semibold text-slate-900">{request.assignedReviewer}</p>
          </div>
        </div>

        {(typeof request.estimatedCost === 'number' ||
          request.stage1Approval ||
          request.stage2Approval) && (
          <div className="print-meta-grid-3 mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-xs sm:grid-cols-3">
            {typeof request.estimatedCost === 'number' && (
              <div>
                <p className="text-[11px] text-slate-500">Cost-Center Budget / Spend</p>
                <p className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(request.actualSpend ?? 0, request.currency || 'USD')} /{' '}
                  {formatCurrency(request.estimatedCost, request.currency || 'USD')}
                </p>
              </div>
            )}
            {request.stage1Approval && (
              <div>
                <p className="text-[11px] text-slate-500">Stage 1 QA Sign-Off</p>
                <p className="font-semibold text-emerald-700">
                  {request.stage1Approval.actorName} ({request.stage1Approval.signOffTitle || request.stage1Approval.actorRole})
                </p>
              </div>
            )}
            {request.stage2Approval && (
              <div>
                <p className="text-[11px] text-slate-500">Stage 2 Executive Sign-Off</p>
                <p className="font-semibold text-emerald-700">
                  {request.stage2Approval.actorName} ({request.stage2Approval.signOffTitle || request.stage2Approval.actorRole})
                </p>
              </div>
            )}
          </div>
        )}

        {request.deliverableUrl && (
          <p className="mt-3 font-mono text-[11px] text-slate-600">
            Deliverable Reference: {request.deliverableUrl}
          </p>
        )}
      </section>

      {/* QA Verification Checklist Results */}
      <section>
        <div className="flex items-center justify-between">
          <h4 className="font-display text-sm font-bold text-slate-900">
            QA Verification Checklist Results
          </h4>
          <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
            {doneChecks}/{totalChecks} Verified ({completionPct}%)
          </span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse border border-slate-200 text-left text-xs">
          <thead>
            <tr className="bg-slate-50 font-semibold text-slate-600">
              <SortableColumnHeader
                label="State"
                active={checklistSort?.key === 'state'}
                direction={checklistSort?.dir ?? 'asc'}
                onClick={() => toggleChecklistSort('state')}
              />
              <SortableColumnHeader
                label="Verification Gate"
                active={checklistSort?.key === 'label'}
                direction={checklistSort?.dir ?? 'asc'}
                onClick={() => toggleChecklistSort('label')}
              />
              <SortableColumnHeader
                label="Requirement"
                active={checklistSort?.key === 'mandatory'}
                direction={checklistSort?.dir ?? 'asc'}
                onClick={() => toggleChecklistSort('mandatory')}
              />
              <SortableColumnHeader
                label="Verified By"
                active={checklistSort?.key === 'verifiedBy'}
                direction={checklistSort?.dir ?? 'asc'}
                onClick={() => toggleChecklistSort('verifiedBy')}
              />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {sortedChecklist.map((item) => (
              <tr key={item.id}>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {item.checked ? (
                      <>
                        <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Passed</span>
                      </>
                    ) : (
                      <>
                        <Square className="h-3.5 w-3.5 text-slate-400" />
                        <span className="text-slate-500">Pending</span>
                      </>
                    )}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-slate-800">{item.label}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span
                    className={`font-semibold ${
                      item.mandatory ? 'text-amber-700' : 'text-slate-500'
                    }`}
                  >
                    {item.mandatory ? 'Mandatory' : 'Optional'}
                  </span>
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
                  {item.checked && item.verifiedBy
                    ? `${item.verifiedBy} (${item.verifiedAt ? formatDateTime(item.verifiedAt) : ''})`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </section>

      {/* Full Chronological Audit Trail */}
      <section>
        <h4 className="font-display text-sm font-bold text-slate-900">
          Full Chronological Audit Trail ({request.auditTrail.length} Events)
        </h4>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse border border-slate-200 text-left text-xs">
          <thead>
            <tr className="bg-slate-50 font-semibold text-slate-600">
              <SortableColumnHeader
                label="Timestamp"
                active={auditSort.key === 'timestamp'}
                direction={auditSort.dir}
                onClick={() => toggleAuditSort('timestamp')}
              />
              <SortableColumnHeader
                label="Actor & Role"
                active={auditSort.key === 'actorName'}
                direction={auditSort.dir}
                onClick={() => toggleAuditSort('actorName')}
              />
              <SortableColumnHeader
                label="Action"
                active={auditSort.key === 'actionType'}
                direction={auditSort.dir}
                onClick={() => toggleAuditSort('actionType')}
              />
              <SortableColumnHeader
                label="Details"
                active={auditSort.key === 'details'}
                direction={auditSort.dir}
                onClick={() => toggleAuditSort('details')}
              />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {sortedAuditTrail.map((event) => (
                <tr key={event.id} className="print-avoid-break">
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                    {formatDateTime(event.timestamp)}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <p className="font-semibold text-slate-900">{event.actorName}</p>
                    <p className="text-[11px] text-slate-500">
                      {event.actorSignOffTitle
                        ? `${event.actorSignOffTitle} · ${event.actorRole}`
                        : event.actorRole}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                    {event.actionType}
                  </td>
                  <td className="px-3 py-2.5 leading-relaxed text-slate-700">{event.details}</td>
                </tr>
              ))}
          </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
