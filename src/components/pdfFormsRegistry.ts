import type { PdfWorkspaceMode } from '../utils/pdfStructureParser';

export type PdfWorkspaceFormId =
  | PdfWorkspaceMode
  | 'employee_onboarding'
  | 'client_intake'
  | 'invoice_expense';

export type PdfWorkspaceMenuGroup = 'forms' | 'tools' | 'upcoming';

export type PdfWorkspaceMenuIconKey =
  | 'cv'
  | 'text'
  | 'table'
  | 'onboarding'
  | 'client'
  | 'invoice';

export interface PdfWorkspaceMenuEntry {
  id: PdfWorkspaceFormId;
  label: string;
  shortLabel: string;
  description: string;
  group: PdfWorkspaceMenuGroup;
  status: 'active' | 'coming_soon';
  icon: PdfWorkspaceMenuIconKey;
  /** Intended fields documented here so new forms can plug into the same workspace cleanly. */
  plannedFields?: readonly string[];
}

/**
 * Extensible registry for the left-side Forms Menu inside the Upload / Document Processing workspace.
 * Adding a new form only requires appending an active entry and rendering its view in PdfTextExtractorPanel.
 */
export const PDF_WORKSPACE_MENU_REGISTRY: readonly PdfWorkspaceMenuEntry[] = [
  {
    id: 'cv_form',
    label: 'CV Form',
    shortLabel: 'CV Form',
    description: 'Pre-built 9-field CV Form with Upload CV (PDF/OCR) & automatic mapping.',
    group: 'forms',
    status: 'active',
    icon: 'cv',
  },
  {
    id: 'extract_text',
    label: 'Extract Text',
    shortLabel: 'Text',
    description: 'Page-by-page text & OCR viewer with Copy All, .txt export, and Print.',
    group: 'tools',
    status: 'active',
    icon: 'text',
  },
  {
    id: 'create_table',
    label: 'Table Builder',
    shortLabel: 'Table',
    description: 'Structured table view with search, CSV/Excel (.xlsx) export, and Print.',
    group: 'tools',
    status: 'active',
    icon: 'table',
  },
  {
    id: 'employee_onboarding',
    label: 'Employee Onboarding',
    shortLabel: 'Onboarding',
    description: 'Joining dossier, CNIC/ID, banking & emergency contact capture.',
    group: 'upcoming',
    status: 'coming_soon',
    icon: 'onboarding',
    plannedFields: ['Full Name', 'CNIC / ID', 'Joining Date', 'Department', 'Bank Account', 'Emergency Contact'],
  },
  {
    id: 'client_intake',
    label: 'Client Intake',
    shortLabel: 'Client',
    description: 'Project brief, company profile, scope, budget & key contacts.',
    group: 'upcoming',
    status: 'coming_soon',
    icon: 'client',
    plannedFields: ['Organization', 'Primary Contact', 'Project Title', 'Budget (PKR)', 'Timeline', 'Scope Notes'],
  },
  {
    id: 'invoice_expense',
    label: 'Invoice / Expense',
    shortLabel: 'Invoice',
    description: 'Vendor details, invoice number, line items, tax & PKR totals.',
    group: 'upcoming',
    status: 'coming_soon',
    icon: 'invoice',
    plannedFields: ['Vendor Name', 'Invoice No.', 'Date', 'Subtotal (PKR)', 'Tax', 'Total Amount (PKR)'],
  },
];

export interface PdfWorkspaceSessionPrefs {
  activeMode: PdfWorkspaceMode;
  sidebarCollapsed: boolean;
}

const SESSION_KEY_PREFIX = 'nexops_pdf_workspace_v1:';

export function buildPdfWorkspaceSessionKey(userKey?: string): string {
  const normalized = (userKey || 'guest')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9@._-]+/g, '_');
  return `${SESSION_KEY_PREFIX}${normalized || 'guest'}`;
}

export function isActivePdfWorkspaceMode(id: PdfWorkspaceFormId): id is PdfWorkspaceMode {
  return id === 'cv_form' || id === 'extract_text' || id === 'create_table';
}

export function readPdfWorkspaceSessionPrefs(userKey?: string): PdfWorkspaceSessionPrefs {
  const fallback: PdfWorkspaceSessionPrefs = {
    activeMode: 'cv_form',
    sidebarCollapsed: false,
  };
  try {
    const raw = window.sessionStorage.getItem(buildPdfWorkspaceSessionKey(userKey));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PdfWorkspaceSessionPrefs>;
    const activeMode: PdfWorkspaceMode =
      parsed.activeMode === 'cv_form' ||
      parsed.activeMode === 'extract_text' ||
      parsed.activeMode === 'create_table'
        ? parsed.activeMode
        : 'cv_form';
    return {
      activeMode,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
    };
  } catch {
    return fallback;
  }
}

export function writePdfWorkspaceSessionPrefs(
  userKey: string | undefined,
  prefs: PdfWorkspaceSessionPrefs,
): void {
  try {
    window.sessionStorage.setItem(
      buildPdfWorkspaceSessionKey(userKey),
      JSON.stringify(prefs),
    );
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}
