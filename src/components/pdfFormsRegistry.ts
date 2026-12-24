import {
  FIXED_CV_FIELDS,
  mapExtractedPagesToFixedCv,
  type FixedCvFormData,
  type PdfAcroFormField,
  type PdfPageTextInput,
  type PdfWorkspaceMode,
} from '../utils/pdfStructureParser';

export type PdfWorkspaceFormId =
  | PdfWorkspaceMode
  | 'employee_onboarding'
  | 'client_intake'
  | 'invoice_expense';

export type StandardFormId = Exclude<PdfWorkspaceFormId, 'extract_text' | 'create_table'>;

export type PdfWorkspaceMenuGroup = 'forms' | 'tools';

export type PdfWorkspaceMenuIconKey =
  | 'cv'
  | 'text'
  | 'table'
  | 'onboarding'
  | 'client'
  | 'invoice';

export interface StandardFormFieldDef {
  key: string;
  label: string;
  type: 'text' | 'email' | 'tel' | 'textarea';
  placeholder: string;
  fullWidth?: boolean;
  rows?: number;
  required?: boolean;
  /** Keywords/labels used by the standard PDF auto-mapper for any form in FORM_REGISTRY. */
  matchLabels: readonly string[];
}

export interface RegisteredFormDefinition {
  id: StandardFormId;
  label: string;
  shortLabel: string;
  description: string;
  status: 'active' | 'coming_soon';
  icon: PdfWorkspaceMenuIconKey;
  uploadTitle: string;
  uploadButtonLabel: string;
  uploadReplaceLabel: string;
  uploadHint: string;
  cardTitle: string;
  cardSubtitle: string;
  printSubtitle: string;
  saveToWorkspaceLabel?: string;
  keywords: readonly string[];
  fields: readonly StandardFormFieldDef[];
}

export interface RegisteredToolDefinition {
  id: 'extract_text' | 'create_table';
  label: string;
  shortLabel: string;
  description: string;
  icon: 'text' | 'table';
  keywords: readonly string[];
}

/**
 * Single immutable source of truth for EVERY form inside the Document Vault Upload "Forms" folder.
 * To add a new form later, append a definition here with its `fields` and flip `status: 'active'`.
 * The left menu search, collapsible Forms folder, top PDF/OCR upload bar, auto-mapper,
 * Clear / Export JSON / Export CSV / Save / Print actions, and white print sheet all adapt automatically.
 */
export const FORM_REGISTRY: readonly RegisteredFormDefinition[] = [
  {
    id: 'cv_form',
    label: 'CV Form',
    shortLabel: 'CV Form',
    description: 'Pre-built 9-field CV Form with PDF/OCR upload & automatic field mapping.',
    status: 'active',
    icon: 'cv',
    uploadTitle: 'Upload PDF / CV',
    uploadButtonLabel: 'Upload CV (PDF)',
    uploadReplaceLabel: 'Upload New CV',
    uploadHint:
      'Drop a normal or scanned CV PDF here to extract text/OCR and map matching details into the fixed fields below.',
    cardTitle: 'Candidate CV Details',
    cardSubtitle:
      'Standardized CV form — matching PDF values populate automatically; review or edit any field below.',
    printSubtitle: 'NexOps Enterprise Hub · Candidate CV Record',
    saveToWorkspaceLabel: 'Save to Our Employee',
    keywords: ['cv', 'resume', 'candidate', 'hr', 'hiring', 'employee', 'bio', 'profile'],
    fields: FIXED_CV_FIELDS.map((field) => ({
      key: field.key,
      label: field.label,
      type: field.type,
      placeholder: field.placeholder,
      fullWidth: field.fullWidth,
      rows: field.rows,
      required: field.key === 'fullName',
      matchLabels: [field.label.toLowerCase(), field.key.toLowerCase()],
    })),
  },
  {
    id: 'employee_onboarding',
    label: 'Employee Onboarding',
    shortLabel: 'Onboarding',
    description: 'Joining dossier, CNIC/ID, department, banking & emergency contact capture.',
    status: 'coming_soon',
    icon: 'onboarding',
    uploadTitle: 'Upload PDF / Onboarding Pack',
    uploadButtonLabel: 'Upload PDF',
    uploadReplaceLabel: 'Upload New PDF',
    uploadHint: 'Drop a normal or scanned joining packet PDF to auto-map onboarding details.',
    cardTitle: 'Employee Onboarding Details',
    cardSubtitle: 'Standardized onboarding form powered by the NexOps Forms Hub.',
    printSubtitle: 'NexOps Enterprise Hub · Employee Onboarding Record',
    saveToWorkspaceLabel: 'Save to Our Employee',
    keywords: ['onboarding', 'joining', 'hr', 'cnic', 'employee', 'bank', 'emergency', 'new hire'],
    fields: [
      { key: 'fullName', label: 'Full Name', type: 'text', placeholder: 'e.g. Ali Hassan', required: true, matchLabels: ['full name', 'name', 'employee name'] },
      { key: 'cnicId', label: 'CNIC / National ID', type: 'text', placeholder: 'e.g. 42101-1234567-1', matchLabels: ['cnic', 'national id', 'id number'] },
      { key: 'joiningDate', label: 'Joining Date', type: 'text', placeholder: 'e.g. 2026-01-15', matchLabels: ['joining date', 'start date', 'date of joining'] },
      { key: 'department', label: 'Department', type: 'text', placeholder: 'e.g. Engineering', matchLabels: ['department', 'division', 'unit'] },
      { key: 'bankAccount', label: 'Bank Account / IBAN', type: 'text', placeholder: 'e.g. PK00XXXX0000000000000000', matchLabels: ['iban', 'bank account', 'account number'] },
      { key: 'emergencyContact', label: 'Emergency Contact', type: 'tel', placeholder: 'e.g. +92 300 0000000', fullWidth: true, matchLabels: ['emergency contact', 'next of kin', 'emergency phone'] },
    ],
  },
  {
    id: 'client_intake',
    label: 'Client Intake',
    shortLabel: 'Client Intake',
    description: 'Project brief, organization profile, scope, PKR budget & key contacts.',
    status: 'coming_soon',
    icon: 'client',
    uploadTitle: 'Upload PDF / Client Brief',
    uploadButtonLabel: 'Upload PDF',
    uploadReplaceLabel: 'Upload New PDF',
    uploadHint: 'Drop a normal or scanned client brief or RFP PDF to auto-map intake fields.',
    cardTitle: 'Client & Project Intake Details',
    cardSubtitle: 'Standardized client intake form powered by the NexOps Forms Hub.',
    printSubtitle: 'NexOps Enterprise Hub · Client Intake Record',
    saveToWorkspaceLabel: 'Save to Projects / Clients',
    keywords: ['client', 'intake', 'rfp', 'project', 'budget', 'brief', 'customer', 'proposal'],
    fields: [
      { key: 'organization', label: 'Organization / Client', type: 'text', placeholder: 'e.g. Crescent Logistics Ltd.', required: true, matchLabels: ['organization', 'client', 'company'] },
      { key: 'primaryContact', label: 'Primary Contact', type: 'text', placeholder: 'e.g. Sara Mahmood', matchLabels: ['primary contact', 'contact person', 'attention'] },
      { key: 'contactEmail', label: 'Contact Email', type: 'email', placeholder: 'e.g. contact@client.com', matchLabels: ['email', 'contact email'] },
      { key: 'budgetPkr', label: 'Estimated Budget (PKR)', type: 'text', placeholder: 'e.g. PKR 2,500,000', matchLabels: ['budget', 'estimated cost', 'amount'] },
      { key: 'projectTitle', label: 'Project Title', type: 'text', placeholder: 'e.g. ERP Rollout Phase 2', fullWidth: true, matchLabels: ['project title', 'subject', 'proposal'] },
      { key: 'scopeNotes', label: 'Scope / Notes', type: 'textarea', placeholder: 'Key deliverables and timeline expectations...', fullWidth: true, rows: 3, matchLabels: ['scope', 'notes', 'summary', 'description'] },
    ],
  },
  {
    id: 'invoice_expense',
    label: 'Invoice / Expense',
    shortLabel: 'Invoice',
    description: 'Vendor details, invoice number, billing date, tax & PKR total extraction.',
    status: 'coming_soon',
    icon: 'invoice',
    uploadTitle: 'Upload PDF / Invoice',
    uploadButtonLabel: 'Upload PDF',
    uploadReplaceLabel: 'Upload New PDF',
    uploadHint: 'Drop a normal or scanned vendor invoice or receipt PDF to auto-map billing fields.',
    cardTitle: 'Invoice & Expense Details',
    cardSubtitle: 'Standardized billing form powered by the NexOps Forms Hub.',
    printSubtitle: 'NexOps Enterprise Hub · Invoice / Expense Record',
    keywords: ['invoice', 'expense', 'vendor', 'bill', 'receipt', 'tax', 'pkr', 'finance', 'payment'],
    fields: [
      { key: 'vendorName', label: 'Vendor Name', type: 'text', placeholder: 'e.g. Metro Supplies Co.', required: true, matchLabels: ['vendor', 'supplier', 'from', 'billed by'] },
      { key: 'invoiceNumber', label: 'Invoice Number', type: 'text', placeholder: 'e.g. INV-2026-0412', matchLabels: ['invoice no', 'invoice number', 'bill no', 'ref'] },
      { key: 'invoiceDate', label: 'Invoice Date', type: 'text', placeholder: 'e.g. 2026-12-24', matchLabels: ['invoice date', 'date', 'issued'] },
      { key: 'subtotalPkr', label: 'Subtotal (PKR)', type: 'text', placeholder: 'e.g. PKR 120,000', matchLabels: ['subtotal', 'sub total'] },
      { key: 'taxAmount', label: 'Tax / GST', type: 'text', placeholder: 'e.g. PKR 21,600', matchLabels: ['tax', 'gst', 'vat', 'sales tax'] },
      { key: 'totalAmountPkr', label: 'Total Amount (PKR)', type: 'text', placeholder: 'e.g. PKR 141,600', matchLabels: ['total', 'grand total', 'amount due', 'net total'] },
    ],
  },
];

export const DOCUMENT_TOOLS_REGISTRY: readonly RegisteredToolDefinition[] = [
  {
    id: 'extract_text',
    label: 'Extract Text',
    shortLabel: 'Text',
    description: 'Page-by-page text & OCR viewer with Copy All, .txt export, and Print.',
    icon: 'text',
    keywords: ['extract', 'text', 'ocr', 'raw', 'copy', 'txt', 'scan', 'pages'],
  },
  {
    id: 'create_table',
    label: 'Table Builder',
    shortLabel: 'Table',
    description: 'Structured table view with search, CSV/Excel (.xlsx) export, and Print.',
    icon: 'table',
    keywords: ['table', 'rows', 'columns', 'excel', 'csv', 'xlsx', 'spreadsheet'],
  },
];

export function getFormDefinitionById(id: string): RegisteredFormDefinition {
  return (
    FORM_REGISTRY.find((entry) => entry.id === id) ??
    FORM_REGISTRY[0]
  );
}

export function createEmptyFormValues(form: RegisteredFormDefinition): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of form.fields) {
    out[field.key] = '';
  }
  return out;
}

export function isActiveRegisteredFormId(id: string): id is StandardFormId {
  return FORM_REGISTRY.some((entry) => entry.id === id && entry.status === 'active');
}

export function isActivePdfWorkspaceMode(id: string): id is PdfWorkspaceMode {
  return id === 'extract_text' || id === 'create_table' || isActiveRegisteredFormId(id);
}

/**
 * Maps extracted PDF text/OCR + AcroForm fields into ANY form in FORM_REGISTRY.
 * Uses the specialized CV mapper for `cv_form` and generic label/AcroForm matching for all future forms.
 */
export function mapExtractedPagesToFormSchema(
  form: RegisteredFormDefinition,
  pages: PdfPageTextInput[],
  acroFormFields: PdfAcroFormField[] = [],
): { values: Record<string, string>; matchedKeys: Set<string> } {
  if (form.id === 'cv_form') {
    const cvResult = mapExtractedPagesToFixedCv(pages, acroFormFields);
    return {
      values: { ...cvResult.data } as unknown as Record<string, string>,
      matchedKeys: new Set<string>(Array.from(cvResult.matchedKeys)),
    };
  }

  const values = createEmptyFormValues(form);
  const matchedKeys = new Set<string>();
  const lines = pages
    .map((p) => p.text)
    .join('\n')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Check AcroForm fields first
  for (const acro of acroFormFields) {
    const normName = acro.name.toLowerCase().replace(/[_-]+/g, ' ');
    const val = acro.value.trim();
    if (!val) continue;
    for (const field of form.fields) {
      if (values[field.key]) continue;
      if (field.matchLabels.some((lbl) => normName.includes(lbl))) {
        values[field.key] = val;
        matchedKeys.add(field.key);
      }
    }
  }

  // 2. Scan "Label: Value" lines for remaining fields
  for (const line of lines) {
    const match = line.match(/^([A-Za-z][A-Za-z0-9\s/&().-]{1,36})\s*[:\-]\s*(.+)$/);
    if (!match) continue;
    const rawLabel = match[1].trim().toLowerCase();
    const rawVal = match[2].trim();
    if (!rawVal) continue;
    for (const field of form.fields) {
      if (values[field.key]) continue;
      if (field.matchLabels.some((lbl) => rawLabel === lbl || rawLabel.includes(lbl))) {
        values[field.key] = rawVal;
        matchedKeys.add(field.key);
      }
    }
  }

  return { values, matchedKeys };
}

export function valuesToFixedCvFormData(values: Record<string, string>): FixedCvFormData {
  return {
    fullName: values.fullName ?? '',
    email: values.email ?? '',
    phone: values.phone ?? '',
    cityLocation: values.cityLocation ?? '',
    designation: values.designation ?? '',
    yearsOfExperience: values.yearsOfExperience ?? '',
    education: values.education ?? '',
    skills: values.skills ?? '',
    summaryNotes: values.summaryNotes ?? '',
  };
}

function downloadBlob(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFileSlug(sourceName: string, fallback: string): string {
  const base = (sourceName || fallback).replace(/\.pdf$/i, '').trim();
  const slug = base.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || fallback;
}

export function exportFormSchemaToJson(
  form: RegisteredFormDefinition,
  sourceFileName: string,
  values: Record<string, string>,
): void {
  const record: Record<string, string> = {};
  for (const field of form.fields) {
    record[field.key] = values[field.key] ?? '';
  }
  const payload = {
    formId: form.id,
    formLabel: form.label,
    sourceFile: sourceFileName || 'manual-entry',
    exportedAt: new Date().toISOString(),
    data: record,
  };
  downloadBlob(
    JSON.stringify(payload, null, 2),
    `${safeFileSlug(sourceFileName, form.id)}-${form.id}.json`,
    'application/json;charset=utf-8',
  );
}

function escapeCsvCell(value: string): string {
  const text = value ?? '';
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function exportFormSchemaToCsv(
  form: RegisteredFormDefinition,
  sourceFileName: string,
  values: Record<string, string>,
): void {
  const header = form.fields.map((f) => escapeCsvCell(f.label)).join(',');
  const row = form.fields.map((f) => escapeCsvCell(values[f.key] ?? '')).join(',');
  downloadBlob(
    `\uFEFF${header}\r\n${row}\r\n`,
    `${safeFileSlug(sourceFileName, form.id)}-${form.id}.csv`,
    'text/csv;charset=utf-8',
  );
}

export interface PdfWorkspaceSessionPrefs {
  activeMode: PdfWorkspaceMode;
  sidebarCollapsed: boolean;
  formsFolderOpen: boolean;
}

const SESSION_KEY_PREFIX = 'nexops_pdf_workspace_v1:';

export function buildPdfWorkspaceSessionKey(userKey?: string): string {
  const normalized = (userKey || 'guest')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9@._-]+/g, '_');
  return `${SESSION_KEY_PREFIX}${normalized || 'guest'}`;
}

export function readPdfWorkspaceSessionPrefs(userKey?: string): PdfWorkspaceSessionPrefs {
  const fallback: PdfWorkspaceSessionPrefs = {
    activeMode: 'cv_form',
    sidebarCollapsed: false,
    formsFolderOpen: true,
  };
  try {
    const raw = window.sessionStorage.getItem(buildPdfWorkspaceSessionKey(userKey));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PdfWorkspaceSessionPrefs>;
    const activeMode: PdfWorkspaceMode =
      parsed.activeMode && isActivePdfWorkspaceMode(parsed.activeMode)
        ? parsed.activeMode
        : 'cv_form';
    return {
      activeMode,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      formsFolderOpen: parsed.formsFolderOpen !== false,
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
