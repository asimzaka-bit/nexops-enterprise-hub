import * as XLSX from 'xlsx';

export type PdfOutputMode = 'extract_text' | 'create_table' | 'auto_fill_form';

export interface PdfAcroFormField {
  name: string;
  value: string;
  fieldType?: string;
  pageNumber?: number;
}

export interface PdfPageTextInput {
  pageNumber: number;
  text: string;
}

export interface ParsedPdfTable {
  headers: string[];
  rows: string[][];
  detectedStrategy: string;
  sourcePageCount: number;
}

export type FormFieldCategory =
  | 'Personal & Identity'
  | 'Contact & Location'
  | 'Education & Qualifications'
  | 'Experience & Employment'
  | 'Skills & Competencies'
  | 'Financial & Dates'
  | 'Document Key-Values'
  | 'Additional Fields';

export type FormFieldInputType = 'text' | 'email' | 'tel' | 'date' | 'textarea' | 'number';

export interface ParsedFormField {
  id: string;
  key: string;
  label: string;
  value: string;
  category: FormFieldCategory;
  inputType: FormFieldInputType;
  source: 'acroform' | 'pattern' | 'key_value' | 'section' | 'manual';
  pageNumber?: number;
  confidence: 'high' | 'medium' | 'custom';
}

export const FORM_CATEGORY_ORDER: readonly FormFieldCategory[] = [
  'Personal & Identity',
  'Contact & Location',
  'Education & Qualifications',
  'Experience & Employment',
  'Skills & Competencies',
  'Financial & Dates',
  'Document Key-Values',
  'Additional Fields',
];

function sanitizeBaseName(fileName: string): string {
  const stripped = fileName.replace(/\.pdf$/i, '').trim() || 'document';
  return stripped.replace(/[^\w\-(). ]+/g, '_').replace(/\s+/g, '_');
}

function normalizeKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function toTitleLabel(raw: string): string {
  const cleaned = raw
    .replace(/[_.\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Field';
  return cleaned
    .split(' ')
    .map((word) => {
      const upper = word.toUpperCase();
      if (['ID', 'CNIC', 'NIC', 'NTN', 'DOB', 'PO', 'VAT', 'GST', 'PKR', 'USD', 'EUR', 'GBP', 'CV', 'HR', 'IT', 'URL', 'GPA', 'CGPA'].includes(upper)) {
        return upper;
      }
      if (word.length <= 2) return word.charAt(0).toUpperCase() + word.slice(1);
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ============================================================================
// TABLE PARSER ("Create Table")
// ============================================================================

function isDecorativeLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^[\-_=*+|~•·.:—–]{3,}$/.test(trimmed)) return true;
  return false;
}

function splitDelimitedLine(line: string, mode: 'pipe' | 'tab' | 'spaces' | 'semicolon'): string[] {
  let parts: string[];
  if (mode === 'pipe') {
    parts = line.replace(/^\s*\|\s*/, '').replace(/\s*\|\s*$/, '').split('|');
  } else if (mode === 'tab') {
    parts = line.split('\t');
  } else if (mode === 'semicolon') {
    parts = line.split(';');
  } else {
    parts = line.trim().split(/\s{2,}/);
  }
  return parts.map((p) => p.trim());
}

function looksLikeHeaderRow(cells: string[], sampleDataRows: string[][]): boolean {
  if (cells.length < 2) return false;
  const nonEmpty = cells.filter((c) => c.length > 0);
  if (nonEmpty.length < 2) return false;

  let alphaHeaderScore = 0;
  for (const cell of nonEmpty) {
    if (cell.length > 42) return false;
    if (/^[a-zA-Z][a-zA-Z0-9\s/()&.#%_-]*$/.test(cell)) {
      alphaHeaderScore += 1;
    }
  }
  if (alphaHeaderScore / nonEmpty.length < 0.7) return false;

  if (sampleDataRows.length === 0) return true;

  // Check if at least one column transitions from non-numeric header to numeric/date/longer data
  const headerNumericCount = nonEmpty.filter((c) => /^\$?\d[\d,.\-%]*$/.test(c)).length;
  let dataNumericCount = 0;
  let dataTotalCount = 0;
  for (const row of sampleDataRows.slice(0, 8)) {
    for (const cell of row) {
      if (!cell) continue;
      dataTotalCount += 1;
      if (/\d/.test(cell)) dataNumericCount += 1;
    }
  }

  return headerNumericCount === 0 && (dataTotalCount === 0 || dataNumericCount > 0 || alphaHeaderScore === nonEmpty.length);
}

function classifyNarrativeLine(line: string): string {
  const trimmed = line.trim();
  if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(trimmed) || /(?:\+?\d[\d\s\-()]{7,}\d)/.test(trimmed)) {
    return 'Contact';
  }
  if (/\b(?:PKR|Rs\.?|USD|EUR|GBP|\$|€|£)\s?[\d,]+/i.test(trimmed)) {
    return 'Amount';
  }
  if (/\b(?:\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}|\d{4}[/\-]\d{1,2}[/\-]\d{1,2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/i.test(trimmed)) {
    return 'Date';
  }
  if (trimmed.length <= 45 && /^[A-Z][A-Z0-9\s&/\-]{2,}$/.test(trimmed)) {
    return 'Heading';
  }
  if (/^[•\-*▪▸●]\s+/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed)) {
    return 'List Item';
  }
  if (/^[A-Za-z][A-Za-z0-9\s/&().\-]{1,36}:\s+.+/.test(trimmed)) {
    return 'Key-Value';
  }
  return 'Text';
}

function tryParseKeyValueLine(line: string): { key: string; value: string } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 4) return null;
  // Exclude URLs and pure timestamps
  if (/^https?:\/\//i.test(trimmed) || /^\d{1,2}:\d{2}/.test(trimmed)) return null;

  // Prefer colon separator "Label: Value"
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 1 && colonIdx <= 44) {
    const rawKey = trimmed.slice(0, colonIdx).replace(/^[•\-*▪▸●\s]+/, '').trim();
    const rawVal = trimmed.slice(colonIdx + 1).trim();
    if (
      rawKey.length >= 2 &&
      rawVal.length >= 1 &&
      !/^https?$/i.test(rawKey) &&
      !/^\d+$/.test(rawKey) &&
      rawKey.split(/\s+/).length <= 6 &&
      !/[.;!?]$/.test(rawKey)
    ) {
      return { key: rawKey, value: rawVal };
    }
  }

  return null;
}

export function parseExtractedPagesToTable(pages: PdfPageTextInput[]): ParsedPdfTable {
  const nonEmptyPages = pages.filter((p) => p.text.trim().length > 0);
  if (nonEmptyPages.length === 0) {
    return {
      headers: ['Page', 'Column 1', 'Column 2'],
      rows: [],
      detectedStrategy: 'No readable text available to parse',
      sourcePageCount: 0,
    };
  }

  // Strategy 1: Test pipe, tab, multi-space, and semicolon tabular delimiters
  const candidateModes: Array<{ mode: 'pipe' | 'tab' | 'spaces' | 'semicolon'; label: string }> = [
    { mode: 'pipe', label: 'Pipe-delimited table' },
    { mode: 'tab', label: 'Tab-delimited table' },
    { mode: 'spaces', label: 'Column-aligned table' },
    { mode: 'semicolon', label: 'Semicolon-delimited table' },
  ];

  let bestDelimited: {
    label: string;
    colCount: number;
    entries: Array<{ pageNumber: number; cells: string[] }>;
    score: number;
  } | null = null;

  for (const { mode, label } of candidateModes) {
    const rawEntries: Array<{ pageNumber: number; cells: string[] }> = [];
    const colHistogram = new Map<number, number>();

    for (const page of nonEmptyPages) {
      const lines = page.text.split(/\r?\n/);
      for (const line of lines) {
        if (isDecorativeLine(line)) continue;
        if (mode === 'pipe' && !line.includes('|')) continue;
        if (mode === 'tab' && !line.includes('\t')) continue;
        if (mode === 'semicolon' && !line.includes(';')) continue;
        if (mode === 'spaces' && !/\S\s{2,}\S/.test(line.trim())) continue;

        const cells = splitDelimitedLine(line, mode);
        const nonEmptyCount = cells.filter((c) => c.length > 0).length;
        if (nonEmptyCount < 2 || cells.length > 18) continue;

        // Avoid splitting normal sentences that happen to contain one semicolon
        if (mode === 'semicolon' && cells.some((c) => c.length > 65)) continue;

        rawEntries.push({ pageNumber: page.pageNumber, cells });
        colHistogram.set(cells.length, (colHistogram.get(cells.length) ?? 0) + 1);
      }
    }

    if (rawEntries.length < 2) continue;

    // Pick the dominant column count (allowing ±1 variation in final table normalization)
    let dominantCols = 2;
    let maxFreq = 0;
    for (const [cols, freq] of colHistogram.entries()) {
      if (freq > maxFreq || (freq === maxFreq && cols > dominantCols)) {
        dominantCols = cols;
        maxFreq = freq;
      }
    }

    const matchingEntries = rawEntries.filter(
      (e) => e.cells.length >= dominantCols - 1 && e.cells.length <= dominantCols + 1,
    );
    const consistency = matchingEntries.length / rawEntries.length;
    const score = matchingEntries.length * dominantCols * (0.5 + consistency * 0.5) * (mode === 'pipe' || mode === 'tab' ? 1.25 : 1);

    if (matchingEntries.length >= 2 && dominantCols >= 2) {
      if (!bestDelimited || score > bestDelimited.score) {
        bestDelimited = {
          label,
          colCount: Math.max(...matchingEntries.map((e) => e.cells.length), dominantCols),
          entries: matchingEntries,
          score,
        };
      }
    }
  }

  // Count total non-empty lines to decide if delimited table represents a meaningful portion of the PDF
  let totalLines = 0;
  for (const page of nonEmptyPages) {
    totalLines += page.text.split(/\r?\n/).filter((l) => !isDecorativeLine(l)).length;
  }

  if (
    bestDelimited &&
    bestDelimited.entries.length >= 3 &&
    (bestDelimited.entries.length >= 4 || bestDelimited.entries.length / Math.max(1, totalLines) >= 0.2)
  ) {
    const firstCells = bestDelimited.entries[0].cells;
    const remaining = bestDelimited.entries.slice(1).map((e) => e.cells);
    const hasHeader = looksLikeHeaderRow(firstCells, remaining);

    const padRow = (cells: string[], targetLen: number): string[] => {
      const padded = cells.slice(0, targetLen);
      while (padded.length < targetLen) padded.push('');
      return padded;
    };

    const headers = hasHeader
      ? padRow(firstCells, bestDelimited.colCount).map((h, i) => h || `Column ${i + 1}`)
      : Array.from({ length: bestDelimited.colCount }, (_, i) => `Column ${i + 1}`);

    const dataEntries = hasHeader ? bestDelimited.entries.slice(1) : bestDelimited.entries;
    const rows = dataEntries.map((e) => padRow(e.cells, bestDelimited.colCount));

    return {
      headers: ['Page', ...headers],
      rows: rows.map((row, idx) => [String(dataEntries[idx].pageNumber), ...row]),
      detectedStrategy: `${bestDelimited.label} (${bestDelimited.colCount} columns detected)`,
      sourcePageCount: nonEmptyPages.length,
    };
  }

  // Strategy 2: Structured Key-Value table ("Field: Value")
  const kvRows: string[][] = [];
  for (const page of nonEmptyPages) {
    const lines = page.text.split(/\r?\n/);
    for (const line of lines) {
      if (isDecorativeLine(line)) continue;
      const kv = tryParseKeyValueLine(line);
      if (kv) {
        kvRows.push([String(page.pageNumber), kv.key, kv.value]);
      }
    }
  }

  if (kvRows.length >= 3 && kvRows.length / Math.max(1, totalLines) >= 0.22) {
    return {
      headers: ['Page', 'Field / Key', 'Value'],
      rows: kvRows,
      detectedStrategy: `Key-value structure (${kvRows.length} rows detected)`,
      sourcePageCount: nonEmptyPages.length,
    };
  }

  // Strategy 3: Fallback line-by-line structured table so every PDF yields editable rows
  const fallbackRows: string[][] = [];
  let rowNum = 1;
  for (const page of nonEmptyPages) {
    const lines = page.text.split(/\r?\n/);
    for (const line of lines) {
      const cleaned = line.trim();
      if (isDecorativeLine(cleaned)) continue;
      fallbackRows.push([
        String(rowNum),
        String(page.pageNumber),
        classifyNarrativeLine(cleaned),
        cleaned,
      ]);
      rowNum += 1;
    }
  }

  return {
    headers: ['#', 'Page', 'Category', 'Extracted Content'],
    rows: fallbackRows,
    detectedStrategy: `Structured line table (${fallbackRows.length} lines across ${nonEmptyPages.length} page${nonEmptyPages.length === 1 ? '' : 's'})`,
    sourcePageCount: nonEmptyPages.length,
  };
}

export function exportTableToCsv(
  fileName: string,
  headers: string[],
  rows: string[][],
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => headers.map((_, colIdx) => escapeCsvCell(row[colIdx] ?? '')).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8',
  });
  triggerBlobDownload(blob, `${sanitizeBaseName(fileName)}-table.csv`);
}

export function exportTableToExcel(
  fileName: string,
  headers: string[],
  rows: string[][],
): void {
  const sheetData: string[][] = [
    headers,
    ...rows.map((row) => headers.map((_, colIdx) => row[colIdx] ?? '')),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  const colWidths = headers.map((header, colIdx) => {
    let maxLen = header.length;
    for (let r = 0; r < Math.min(rows.length, 200); r += 1) {
      const len = (rows[r]?.[colIdx] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(60, Math.max(10, maxLen + 2)) };
  });
  worksheet['!cols'] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Extracted Table');
  XLSX.writeFile(workbook, `${sanitizeBaseName(fileName)}-table.xlsx`);
}

// ============================================================================
// AUTO-FILL FORM PARSER ("Auto-Fill Form")
// ============================================================================

const SECTION_HEADINGS: ReadonlyArray<{
  key: string;
  label: string;
  category: FormFieldCategory;
  regex: RegExp;
}> = [
  {
    key: 'education',
    label: 'Education / Qualifications',
    category: 'Education & Qualifications',
    regex: /^(?:education|academic(?:\s+background|\s+qualifications|\s+history)?|qualifications?|degrees?|educational\s+background)\s*:?\s*$/i,
  },
  {
    key: 'experience',
    label: 'Work Experience',
    category: 'Experience & Employment',
    regex: /^(?:(?:work|professional|employment|relevant)\s+experience|experience|career\s+(?:history|summary)|employment\s+history)\s*:?\s*$/i,
  },
  {
    key: 'skills',
    label: 'Skills & Competencies',
    category: 'Skills & Competencies',
    regex: /^(?:(?:technical|core|key|professional)\s+skills|skills(?:\s+&\s+competencies|\s+and\s+abilities)?|competencies|tools\s+&\s+technologies|technologies)\s*:?\s*$/i,
  },
  {
    key: 'certifications',
    label: 'Certifications & Licenses',
    category: 'Education & Qualifications',
    regex: /^(?:certifications?|licenses?(?:\s+&\s+certifications?)?|courses?|trainings?)\s*:?\s*$/i,
  },
  {
    key: 'projects',
    label: 'Projects / Portfolio',
    category: 'Experience & Employment',
    regex: /^(?:projects?|key\s+projects?|selected\s+projects?|portfolio)\s*:?\s*$/i,
  },
  {
    key: 'languages',
    label: 'Languages',
    category: 'Skills & Competencies',
    regex: /^(?:languages?|spoken\s+languages?)\s*:?\s*$/i,
  },
  {
    key: 'summary',
    label: 'Profile / Summary',
    category: 'Personal & Identity',
    regex: /^(?:summary|objective|career\s+objective|professional\s+summary|profile|about(?:\s+me)?)\s*:?\s*$/i,
  },
];

const STOP_HEADING_REGEX = /^(?:references?|declaration|signature|hobbies|interests?|awards?|honors?|publications?|volunteer|activities|personal\s+(?:details?|info(?:rmation)?)|contact(?:\s+details?|\s+info(?:rmation)?)?)\s*:?\s*$/i;

function classifyFieldByKey(rawKey: string): {
  category: FormFieldCategory;
  inputType: FormFieldInputType;
} {
  const k = rawKey.toLowerCase();

  if (/\b(?:email|e-mail|mail)\b/.test(k)) {
    return { category: 'Contact & Location', inputType: 'email' };
  }
  if (/\b(?:phone|mobile|cell|tel|telephone|contact\s*(?:no|number|#)|whatsapp|fax)\b/.test(k)) {
    return { category: 'Contact & Location', inputType: 'tel' };
  }
  if (/\b(?:address|street|city|state|province|country|postal|zip|location|residence|domicile|district|tehsil)\b/.test(k)) {
    return {
      category: 'Contact & Location',
      inputType: k.includes('address') ? 'textarea' : 'text',
    };
  }
  if (/\b(?:cnic|nic|national\s*id|passport|ssn|employee\s*id|emp\s*id|id\s*(?:no|number|#)?|ntn|license\s*(?:no|number)|reg(?:istration)?\s*(?:no|number)|invoice\s*(?:no|number|#)|ref(?:erence)?\s*(?:no|number|#)|roll\s*(?:no|number)|account\s*(?:no|number)|iban)\b/.test(k)) {
    return { category: 'Personal & Identity', inputType: 'text' };
  }
  if (/\b(?:full\s*name|first\s*name|last\s*name|middle\s*name|candidate\s*name|applicant\s*name|employee\s*name|client\s*name|customer\s*name|father(?:'s)?\s*name|mother(?:'s)?\s*name|husband(?:'s)?\s*name|guardian\s*name|name|gender|sex|nationality|marital\s*status|religion|blood\s*group|title|salutation)\b/.test(k)) {
    return { category: 'Personal & Identity', inputType: 'text' };
  }
  if (/\b(?:dob|date\s+of\s+birth|birth\s*date)\b/.test(k)) {
    return { category: 'Personal & Identity', inputType: 'text' };
  }
  if (/\b(?:education|degree|university|college|school|institute|qualification|major|gpa|cgpa|grade|certification|certificate|diploma)\b/.test(k)) {
    return {
      category: 'Education & Qualifications',
      inputType: k.includes('education') || k.includes('qualification') ? 'textarea' : 'text',
    };
  }
  if (/\b(?:experience|company|employer|organization|org|designation|position|role|job\s*title|department|dept|manager|supervisor|employment|occupation|profession|project)\b/.test(k)) {
    return {
      category: 'Experience & Employment',
      inputType: k.includes('experience') ? 'textarea' : 'text',
    };
  }
  if (/\b(?:skills?|competenc|technologies|tech\s*stack|tools|languages?|expertise|proficiency)\b/.test(k)) {
    return { category: 'Skills & Competencies', inputType: 'textarea' };
  }
  if (/\b(?:amount|total|subtotal|grand\s*total|salary|bonus|pay|wage|budget|cost|price|fee|tax|vat|gst|discount|balance|due|paid|received|invested|net|gross|pkr|usd|eur|gbp|currency)\b/.test(k)) {
    return { category: 'Financial & Dates', inputType: 'text' };
  }
  if (/\b(?:date|issued|issue\s*date|expiry|expires|due\s*date|start\s*date|end\s*date|joining|hired|effective|deadline|year)\b/.test(k)) {
    return { category: 'Financial & Dates', inputType: 'text' };
  }

  return { category: 'Document Key-Values', inputType: 'text' };
}

function guessNameFromTopLines(firstPageText: string): string | null {
  const lines = firstPageText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !isDecorativeLine(l))
    .slice(0, 6);

  const blacklist = /\b(?:curriculum|vitae|resume|invoice|receipt|report|certificate|application|form|contract|agreement|statement|summary|profile|contact|education|experience|skills|page|date|nexops|company|corporation|limited|ltd|inc|llc|private|pvt)\b/i;

  for (const line of lines) {
    if (line.length < 4 || line.length > 42) continue;
    if (blacklist.test(line)) continue;
    if (/[:@|/,]/.test(line) || /\d/.test(line)) continue;
    const words = line.split(/\s+/);
    if (words.length < 2 || words.length > 4) continue;
    const looksCapitalized = words.every(
      (w) => /^[A-Z][a-zA-Z.'-]*$/.test(w) || /^[A-Z]{2,}$/.test(w),
    );
    if (looksCapitalized) {
      // Convert ALL CAPS name to Title Case cleanly
      return words
        .map((w) => (w === w.toUpperCase() && w.length > 2 ? w[0] + w.slice(1).toLowerCase() : w))
        .join(' ');
    }
  }
  return null;
}

export function parseExtractedPagesToForm(
  pages: PdfPageTextInput[],
  acroFormFields: PdfAcroFormField[] = [],
): ParsedFormField[] {
  const fields: ParsedFormField[] = [];
  const usedKeys = new Set<string>();
  const usedEmailValues = new Set<string>();
  const usedPhoneDigits = new Set<string>();
  let nextId = 1;

  const pushField = (candidate: Omit<ParsedFormField, 'id'>): boolean => {
    const val = candidate.value.trim();
    if (!val) return false;
    const normKey = normalizeKey(candidate.key);
    if (!normKey) return false;

    if (usedKeys.has(normKey)) return false;
    usedKeys.add(normKey);

    fields.push({
      ...candidate,
      id: `field-${nextId++}-${normKey.slice(0, 24)}`,
      key: normKey,
      value: val,
      inputType: val.includes('\n') || val.length > 90 ? 'textarea' : candidate.inputType,
    });
    return true;
  };

  // 1. Native PDF AcroForm fields (highest fidelity)
  for (const af of acroFormFields) {
    const cleanName = af.name.trim();
    const cleanVal = af.value.trim();
    if (!cleanName || !cleanVal) continue;
    const { category, inputType } = classifyFieldByKey(cleanName);
    pushField({
      key: cleanName,
      label: toTitleLabel(cleanName),
      value: cleanVal,
      category,
      inputType: af.fieldType === 'Tx' && cleanVal.length > 80 ? 'textarea' : inputType,
      source: 'acroform',
      pageNumber: af.pageNumber,
      confidence: 'high',
    });
  }

  const nonEmptyPages = pages.filter((p) => p.text.trim().length > 0);
  if (nonEmptyPages.length === 0) {
    return fields;
  }

  // 2. General Key-Value detection (before regex sweep so explicit labels win cleanly)
  const kvRegexCandidates: Array<{
    key: string;
    label: string;
    value: string;
    pageNumber: number;
    category: FormFieldCategory;
    inputType: FormFieldInputType;
  }> = [];

  for (const page of nonEmptyPages) {
    const lines = page.text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (isDecorativeLine(line)) continue;
      const kv = tryParseKeyValueLine(line);
      if (!kv) continue;

      const normK = normalizeKey(kv.key);
      if (!normK || normK.length < 2) continue;

      // Capture simple multi-line address continuation (up to 2 short lines)
      let value = kv.value;
      if (/\baddress\b/i.test(kv.key) && value.length < 65) {
        let j = i + 1;
        while (j < lines.length && j <= i + 2) {
          const cont = lines[j].trim();
          if (
            !cont ||
            isDecorativeLine(cont) ||
            tryParseKeyValueLine(cont) ||
            SECTION_HEADINGS.some((s) => s.regex.test(cont)) ||
            cont.length > 70
          ) {
            break;
          }
          value += `, ${cont}`;
          j += 1;
        }
      }

      const { category, inputType } = classifyFieldByKey(kv.key);
      kvRegexCandidates.push({
        key: normK,
        label: toTitleLabel(kv.key),
        value,
        pageNumber: page.pageNumber,
        category,
        inputType,
      });
    }
  }

  // Prioritized key-value fields added first
  const priorityOrder: FormFieldCategory[] = [
    'Personal & Identity',
    'Contact & Location',
    'Financial & Dates',
    'Education & Qualifications',
    'Experience & Employment',
    'Skills & Competencies',
  ];

  for (const cat of priorityOrder) {
    for (const c of kvRegexCandidates) {
      if (c.category !== cat) continue;
      const pushed = pushField({
        key: c.key,
        label: c.label,
        value: c.value,
        category: c.category,
        inputType: c.inputType,
        source: 'key_value',
        pageNumber: c.pageNumber,
        confidence: 'high',
      });
      if (pushed) {
        if (c.inputType === 'email') usedEmailValues.add(c.value.toLowerCase());
        if (c.inputType === 'tel') usedPhoneDigits.add(c.value.replace(/\D/g, ''));
      }
    }
  }

  // 3. Pattern extraction for standard entities missed by explicit labels
  const firstPage = nonEmptyPages[0];
  const hasNameField = fields.some((f) => /\bname\b/.test(f.key) && !/father|mother|husband|company|org|bank|client/.test(f.key));
  if (!hasNameField && firstPage) {
    const guessedName = guessNameFromTopLines(firstPage.text);
    if (guessedName) {
      pushField({
        key: 'full_name',
        label: 'Full Name',
        value: guessedName,
        category: 'Personal & Identity',
        inputType: 'text',
        source: 'pattern',
        pageNumber: firstPage.pageNumber,
        confidence: 'medium',
      });
    }
  }

  // Emails
  let emailIdx = 1;
  for (const page of nonEmptyPages) {
    const emailMatches = page.text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
    for (const match of emailMatches) {
      const lower = match.toLowerCase();
      if (usedEmailValues.has(lower)) continue;
      usedEmailValues.add(lower);
      const alreadyHasEmail = fields.some((f) => f.inputType === 'email');
      pushField({
        key: alreadyHasEmail ? `email_${emailIdx + 1}` : 'email',
        label: alreadyHasEmail ? `Email (${emailIdx + 1})` : 'Email Address',
        value: match,
        category: 'Contact & Location',
        inputType: 'email',
        source: 'pattern',
        pageNumber: page.pageNumber,
        confidence: 'high',
      });
      emailIdx += 1;
      if (emailIdx > 4) break;
    }
  }

  // Phone numbers (Pakistan + International)
  let phoneIdx = 1;
  const phonePattern = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])\d{3,4}[\s.-]?\d{3,4}\b/g;
  for (const page of nonEmptyPages) {
    const matches = page.text.match(phonePattern) ?? [];
    for (const match of matches) {
      const cleaned = match.trim();
      const digits = cleaned.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 14) continue;
      // Avoid matching dates like 2024-01-12 or CNICs (13 digits with 5-7-1 pattern)
      if (/^\d{5}-\d{7}-\d$/.test(cleaned)) continue;
      if (usedPhoneDigits.has(digits)) continue;
      usedPhoneDigits.add(digits);
      const alreadyHasPhone = fields.some((f) => f.inputType === 'tel');
      pushField({
        key: alreadyHasPhone ? `phone_${phoneIdx + 1}` : 'phone',
        label: alreadyHasPhone ? `Phone Number (${phoneIdx + 1})` : 'Phone Number',
        value: cleaned,
        category: 'Contact & Location',
        inputType: 'tel',
        source: 'pattern',
        pageNumber: page.pageNumber,
        confidence: 'high',
      });
      phoneIdx += 1;
      if (phoneIdx > 4) break;
    }
  }

  // Pakistan CNIC (#####-#######-#)
  for (const page of nonEmptyPages) {
    const cnicMatch = page.text.match(/\b\d{5}-\d{7}-\d\b/);
    if (cnicMatch) {
      const alreadyHasCnic = fields.some((f) => f.value.includes(cnicMatch[0]));
      if (!alreadyHasCnic) {
        pushField({
          key: 'cnic_id_number',
          label: 'ID / CNIC Number',
          value: cnicMatch[0],
          category: 'Personal & Identity',
          inputType: 'text',
          source: 'pattern',
          pageNumber: page.pageNumber,
          confidence: 'high',
        });
      }
      break;
    }
  }

  // Standalone Dates (if none already captured)
  const hasDateField = fields.some((f) => /date|dob/.test(f.key));
  if (!hasDateField) {
    const dateRegex = /\b(?:\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}|\d{4}[/\-]\d{1,2}[/\-]\d{1,2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/i;
    for (const page of nonEmptyPages) {
      const m = page.text.match(dateRegex);
      if (m) {
        pushField({
          key: 'detected_date',
          label: 'Detected Date',
          value: m[0],
          category: 'Financial & Dates',
          inputType: 'text',
          source: 'pattern',
          pageNumber: page.pageNumber,
          confidence: 'medium',
        });
        break;
      }
    }
  }

  // Standalone Currency / Amounts (if none already captured)
  const hasAmountField = fields.some((f) => /amount|total|salary|budget|bonus|fee|price|cost|pkr|usd/.test(f.key));
  if (!hasAmountField) {
    const amountRegex = /\b(?:PKR|Rs\.?|USD|EUR|GBP|\$|€|£)\s?[\d,]+(?:\.\d{1,2})?\b/i;
    const foundAmounts: Array<{ value: string; pageNumber: number }> = [];
    for (const page of nonEmptyPages) {
      const matches = page.text.match(new RegExp(amountRegex.source, 'gi')) ?? [];
      for (const m of matches) {
        if (!foundAmounts.some((a) => a.value === m.trim())) {
          foundAmounts.push({ value: m.trim(), pageNumber: page.pageNumber });
        }
        if (foundAmounts.length >= 3) break;
      }
      if (foundAmounts.length >= 3) break;
    }
    foundAmounts.forEach((amt, idx) => {
      pushField({
        key: idx === 0 ? 'detected_amount' : `detected_amount_${idx + 1}`,
        label: idx === 0 ? 'Detected Amount' : `Detected Amount (${idx + 1})`,
        value: amt.value,
        category: 'Financial & Dates',
        inputType: 'text',
        source: 'pattern',
        pageNumber: amt.pageNumber,
        confidence: 'medium',
      });
    });
  }

  // 4. Section Block Extraction (Education, Experience, Skills, Certifications, Projects, Languages, Summary)
  for (const page of nonEmptyPages) {
    const lines = page.text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;

      const matchedSection = SECTION_HEADINGS.find((sec) => sec.regex.test(trimmed));
      if (!matchedSection) continue;
      if (usedKeys.has(matchedSection.key)) continue;

      const collected: string[] = [];
      let j = i + 1;
      while (j < lines.length && collected.length < 18) {
        const nextLine = lines[j].trim();
        if (
          SECTION_HEADINGS.some((sec) => sec.regex.test(nextLine)) ||
          STOP_HEADING_REGEX.test(nextLine)
        ) {
          break;
        }
        if (!isDecorativeLine(nextLine)) {
          collected.push(nextLine);
        }
        j += 1;
      }

      if (collected.length > 0) {
        pushField({
          key: matchedSection.key,
          label: matchedSection.label,
          value: collected.join('\n').slice(0, 1800),
          category: matchedSection.category,
          inputType: 'textarea',
          source: 'section',
          pageNumber: page.pageNumber,
          confidence: 'medium',
        });
      }
    }
  }

  // 5. Fallback Degree extraction if Education wasn't captured as a section
  if (!usedKeys.has('education')) {
    const degreeRegex = /^.*?\b(?:Ph\.?D|Doctorate|M\.?Phil|MBA|BBA|BS|BSc|MSc|MS|B\.?E|B\.?Tech|M\.?Tech|Bachelor(?:'s)?|Master(?:'s)?|Intermediate|FSc|FA|Matric(?:ulation)?|O[\s-]?Levels?|A[\s-]?Levels?|Diploma)\b.*$/gim;
    const degreeLines: string[] = [];
    for (const page of nonEmptyPages) {
      const matches = page.text.match(degreeRegex) ?? [];
      for (const line of matches) {
        const clean = line.trim();
        if (clean.length >= 4 && clean.length <= 140 && !degreeLines.includes(clean)) {
          degreeLines.push(clean);
        }
        if (degreeLines.length >= 5) break;
      }
      if (degreeLines.length >= 5) break;
    }
    if (degreeLines.length > 0) {
      pushField({
        key: 'education',
        label: 'Education / Qualifications',
        value: degreeLines.join('\n'),
        category: 'Education & Qualifications',
        inputType: 'textarea',
        source: 'pattern',
        pageNumber: nonEmptyPages[0].pageNumber,
        confidence: 'medium',
      });
    }
  }

  // 6. Remaining generic Key-Value fields (capped to keep form snappy on 500-page PDFs)
  let extraKvCount = 0;
  for (const c of kvRegexCandidates) {
    if (c.category !== 'Document Key-Values') continue;
    if (extraKvCount >= 40) break;
    if (
      pushField({
        key: c.key,
        label: c.label,
        value: c.value,
        category: c.category,
        inputType: c.inputType,
        source: 'key_value',
        pageNumber: c.pageNumber,
        confidence: 'high',
      })
    ) {
      extraKvCount += 1;
    }
  }

  // 7. Guarantee non-empty useful form even on purely freeform narrative PDFs
  if (fields.length === 0) {
    const sampleText = nonEmptyPages
      .slice(0, 3)
      .map((p) => p.text)
      .join('\n\n')
      .slice(0, 2000);
    pushField({
      key: 'document_content_summary',
      label: 'Document Content Summary',
      value: sampleText,
      category: 'Additional Fields',
      inputType: 'textarea',
      source: 'pattern',
      pageNumber: nonEmptyPages[0].pageNumber,
      confidence: 'medium',
    });
  }

  return fields;
}

export function exportFormToJson(fileName: string, fields: ParsedFormField[]): void {
  const fieldMap: Record<string, string> = {};
  for (const f of fields) {
    fieldMap[f.label] = f.value;
  }
  const payload = {
    sourceDocument: fileName || 'document.pdf',
    exportedAt: new Date().toISOString(),
    generator: 'NexOps Enterprise Hub — PDF Auto-Fill Form',
    totalFields: fields.length,
    values: fieldMap,
    fields: fields.map((f) => ({
      label: f.label,
      key: f.key,
      category: f.category,
      value: f.value,
      source: f.source,
      pageNumber: f.pageNumber ?? null,
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerBlobDownload(blob, `${sanitizeBaseName(fileName)}-autofill-form.json`);
}

export function exportFormToCsv(fileName: string, fields: ParsedFormField[]): void {
  const headers = ['Category', 'Field Label', 'Value', 'Source', 'Page'];
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...fields.map((f) =>
      [f.category, f.label, f.value, f.source, f.pageNumber ? String(f.pageNumber) : '']
        .map(escapeCsvCell)
        .join(','),
    ),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8',
  });
  triggerBlobDownload(blob, `${sanitizeBaseName(fileName)}-autofill-form.csv`);
}
