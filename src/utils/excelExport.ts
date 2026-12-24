import * as XLSX from 'xlsx';
import { EnterpriseEmployeeRecord } from '../data/enterpriseDataset';
import { CompanyProject } from '../types/nexops';
import { convertCurrency } from './storage';

const PKR_NUM_FMT = '"PKR "#,##0';

function setFormulaCell(
  worksheet: XLSX.WorkSheet,
  r: number,
  c: number,
  formula: string,
  cachedValue: number,
  numFmt = PKR_NUM_FMT,
): void {
  const ref = XLSX.utils.encode_cell({ r, c });
  worksheet[ref] = {
    t: 'n',
    f: formula,
    v: cachedValue,
    z: numFmt,
  };
}

function csvSafeCell(value: string | number): string {
  if (typeof value === 'number') {
    return String(value);
  }
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function downloadCsv(csvContent: string, fileName: string): boolean {
  try {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export function exportEmployeesToExcel(
  employees: EnterpriseEmployeeRecord[],
  fileName = 'NexOps_Enterprise_Employees_1150.xlsx',
  _scopeLabel?: string,
  _totalUnfilteredCount = 1150,
): boolean {
  try {
    let totalSalary = 0;
    let totalBonuses = 0;

    const rows: Record<string, string | number>[] = employees.map((emp) => {
      totalSalary += emp.salary;
      totalBonuses += emp.bonuses;
      return {
        Name: emp.name,
        Designation: emp.designation,
        Department: emp.department,
        Region: emp.region,
        'Salary (PKR)': emp.salary,
        'Bonuses (PKR)': emp.bonuses,
        'Combined Total (PKR)': emp.salary + emp.bonuses,
      };
    });

    const grandTotal = totalSalary + totalBonuses;
    const dataCount = rows.length;

    // Single clean totals row with zero duplicate banner text
    rows.push({
      Name: 'Total',
      Designation: '',
      Department: '',
      Region: '',
      'Salary (PKR)': totalSalary,
      'Bonuses (PKR)': totalBonuses,
      'Combined Total (PKR)': grandTotal,
    });

    const worksheet = XLSX.utils.json_to_sheet(rows, {
      header: [
        'Name',
        'Designation',
        'Department',
        'Region',
        'Salary (PKR)',
        'Bonuses (PKR)',
        'Combined Total (PKR)',
      ],
    });

    // Apply live row-level Combined Total formulas and currency formatting
    for (let r = 1; r <= dataCount; r++) {
      const excelRow = r + 1;
      for (const colIdx of [4, 5]) {
        const ref = XLSX.utils.encode_cell({ r, c: colIdx });
        if (worksheet[ref]) worksheet[ref].z = PKR_NUM_FMT;
      }
      const emp = employees[r - 1];
      setFormulaCell(
        worksheet,
        r,
        6,
        `E${excelRow}+F${excelRow}`,
        emp.salary + emp.bonuses,
      );
    }

    // Apply live SUM formulas on the single end-of-sheet totals row
    const totalRowIdx = dataCount + 1;
    if (dataCount > 0) {
      const lastDataExcelRow = dataCount + 1;
      setFormulaCell(worksheet, totalRowIdx, 4, `SUM(E2:E${lastDataExcelRow})`, totalSalary);
      setFormulaCell(worksheet, totalRowIdx, 5, `SUM(F2:F${lastDataExcelRow})`, totalBonuses);
      setFormulaCell(worksheet, totalRowIdx, 6, `SUM(G2:G${lastDataExcelRow})`, grandTotal);
    } else {
      for (const colIdx of [4, 5, 6]) {
        const ref = XLSX.utils.encode_cell({ r: totalRowIdx, c: colIdx });
        if (worksheet[ref]) worksheet[ref].z = PKR_NUM_FMT;
      }
    }

    worksheet['!cols'] = [
      { wch: 28 },
      { wch: 34 },
      { wch: 26 },
      { wch: 22 },
      { wch: 20 },
      { wch: 20 },
      { wch: 24 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Employees (${employees.length})`);
    XLSX.writeFile(workbook, fileName);
    return true;
  } catch {
    return false;
  }
}

export interface ExecutiveExcelExportRow {
  employeeCode: string;
  name: string;
  email: string;
  source: string;
  designation: string;
  signOffTitle: string;
  department: string;
  region: string;
  officeLocation: string;
  role: string;
  staffCategory: string;
  isManager: boolean;
  isSuperAdmin: boolean;
  active: boolean;
  approvalStatus: string;
  approvalOutcome: string;
  salary: number;
  bonuses: number;
  totalCompensation: number;
  sinceDate: string;
  extension: string;
  mobile: string;
  lastActive: string;
  reportsToName: string;
  approvedBy: string;
  approvedAt: string;
  outOfOffice: boolean;
  delegateApproverName: string;
}

export function exportUnifiedEmployeesToExcel(
  employees: ExecutiveExcelExportRow[],
  fileName = 'NexOps_Executive_All_Employees.xlsx',
  _scopeLabel?: string,
  _totalUnfilteredCount?: number,
): boolean {
  try {
    let totalSalary = 0;
    let totalBonuses = 0;
    let grandTotal = 0;

    const rows: Record<string, string | number>[] = employees.map((emp) => {
      totalSalary += emp.salary;
      totalBonuses += emp.bonuses;
      grandTotal += emp.totalCompensation;
      return {
        'Employee ID': emp.employeeCode,
        Name: emp.name,
        Email: emp.email,
        Source: emp.source,
        Designation: emp.designation,
        'Sign-Off Title': emp.signOffTitle,
        Department: emp.department,
        Region: emp.region,
        'Office Location': emp.officeLocation,
        Role: emp.role,
        Category: emp.staffCategory,
        Manager: emp.isManager ? 'Yes' : 'No',
        'Super Admin': emp.isSuperAdmin ? 'Yes' : 'No',
        Active: emp.active ? 'Active' : 'Inactive',
        'Approval Status': emp.approvalStatus,
        Outcome: emp.approvalOutcome,
        'Salary (PKR)': emp.salary,
        'Bonuses (PKR)': emp.bonuses,
        'Total Compensation (PKR)': emp.totalCompensation,
        'Since Date': emp.sinceDate,
        Extension: emp.extension,
        Mobile: emp.mobile,
        'Last Active': emp.lastActive,
        'Reports To': emp.reportsToName,
        'Approved By': emp.approvedBy,
        'Approved At': emp.approvedAt,
        'Out of Office': emp.outOfOffice ? 'Yes' : 'No',
        'Delegate Approver': emp.delegateApproverName || 'None',
      };
    });

    const dataCount = rows.length;

    // Single clean totals row with zero duplicate banner text
    rows.push({
      'Employee ID': 'Total',
      Name: '',
      Email: '',
      Source: '',
      Designation: '',
      'Sign-Off Title': '',
      Department: '',
      Region: '',
      'Office Location': '',
      Role: '',
      Category: '',
      Manager: '',
      'Super Admin': '',
      Active: '',
      'Approval Status': '',
      Outcome: '',
      'Salary (PKR)': totalSalary,
      'Bonuses (PKR)': totalBonuses,
      'Total Compensation (PKR)': grandTotal,
      'Since Date': '',
      Extension: '',
      Mobile: '',
      'Last Active': '',
      'Reports To': '',
      'Approved By': '',
      'Approved At': '',
      'Out of Office': '',
      'Delegate Approver': '',
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    for (let r = 1; r <= dataCount; r++) {
      const excelRow = r + 1;
      for (const colIdx of [16, 17]) {
        const ref = XLSX.utils.encode_cell({ r, c: colIdx });
        if (worksheet[ref]) worksheet[ref].z = PKR_NUM_FMT;
      }
      const emp = employees[r - 1];
      setFormulaCell(worksheet, r, 18, `Q${excelRow}+R${excelRow}`, emp.totalCompensation);
    }

    const totalRowIdx = dataCount + 1;
    if (dataCount > 0) {
      const lastDataExcelRow = dataCount + 1;
      setFormulaCell(worksheet, totalRowIdx, 16, `SUM(Q2:Q${lastDataExcelRow})`, totalSalary);
      setFormulaCell(worksheet, totalRowIdx, 17, `SUM(R2:R${lastDataExcelRow})`, totalBonuses);
      setFormulaCell(worksheet, totalRowIdx, 18, `SUM(S2:S${lastDataExcelRow})`, grandTotal);
    } else {
      for (const colIdx of [16, 17, 18]) {
        const ref = XLSX.utils.encode_cell({ r: totalRowIdx, c: colIdx });
        if (worksheet[ref]) worksheet[ref].z = PKR_NUM_FMT;
      }
    }

    worksheet['!cols'] = [
      { wch: 14 },
      { wch: 24 },
      { wch: 32 },
      { wch: 18 },
      { wch: 28 },
      { wch: 26 },
      { wch: 24 },
      { wch: 20 },
      { wch: 30 },
      { wch: 10 },
      { wch: 22 },
      { wch: 10 },
      { wch: 12 },
      { wch: 10 },
      { wch: 16 },
      { wch: 14 },
      { wch: 20 },
      { wch: 20 },
      { wch: 24 },
      { wch: 14 },
      { wch: 12 },
      { wch: 18 },
      { wch: 18 },
      { wch: 26 },
      { wch: 22 },
      { wch: 16 },
      { wch: 14 },
      { wch: 22 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Executive (${employees.length})`);
    XLSX.writeFile(workbook, fileName);
    return true;
  } catch {
    return false;
  }
}

export interface PrintableEmployeeExcelRow {
  employeeCode: string;
  name: string;
  designation: string;
  department: string;
  region: string;
  category: string;
  status: string;
  salary: number;
  bonuses: number;
}

export function exportSelectedEmployeesRangeToExcel(
  selectedRows: PrintableEmployeeExcelRow[],
  options: {
    fileName: string;
    startRow: number;
    endRow: number;
    totalUnfilteredCount: number;
    rangeLabel: string;
    subsetNote?: string;
  },
): boolean {
  try {
    let totalSalaries = 0;
    let totalBonuses = 0;

    const rows: Record<string, string | number>[] = selectedRows.map((emp, idx) => {
      totalSalaries += emp.salary;
      totalBonuses += emp.bonuses;
      return {
        '#': options.startRow + idx,
        Code: emp.employeeCode,
        'Employee Name': emp.name,
        Designation: emp.designation,
        Department: emp.department,
        Region: emp.region,
        Category: emp.category,
        Status: emp.status,
        'Salary (PKR)': emp.salary,
        'Bonuses (PKR)': emp.bonuses,
        'Combined Total (PKR)': emp.salary + emp.bonuses,
      };
    });

    const grandTotal = totalSalaries + totalBonuses;
    const dataCount = rows.length;

    // Single clean totals row with zero duplicate banner text
    rows.push({
      '#': 'Total',
      Code: '',
      'Employee Name': '',
      Designation: '',
      Department: '',
      Region: '',
      Category: '',
      Status: '',
      'Salary (PKR)': totalSalaries,
      'Bonuses (PKR)': totalBonuses,
      'Combined Total (PKR)': grandTotal,
    });

    const worksheet = XLSX.utils.json_to_sheet(rows, {
      header: [
        '#',
        'Code',
        'Employee Name',
        'Designation',
        'Department',
        'Region',
        'Category',
        'Status',
        'Salary (PKR)',
        'Bonuses (PKR)',
        'Combined Total (PKR)',
      ],
    });

    // Apply live row-level Combined Total formulas and currency formatting
    for (let r = 1; r <= dataCount; r++) {
      const excelRow = r + 1;
      for (const colIdx of [8, 9]) {
        const ref = XLSX.utils.encode_cell({ r, c: colIdx });
        if (worksheet[ref]) worksheet[ref].z = PKR_NUM_FMT;
      }
      const emp = selectedRows[r - 1];
      setFormulaCell(worksheet, r, 10, `I${excelRow}+J${excelRow}`, emp.salary + emp.bonuses);
    }

    // Apply live SUM formulas on the single totals row scoped strictly to selectedRows
    const totalRowIdx = dataCount + 1;
    if (dataCount > 0) {
      const lastDataExcelRow = dataCount + 1;
      setFormulaCell(worksheet, totalRowIdx, 8, `SUM(I2:I${lastDataExcelRow})`, totalSalaries);
      setFormulaCell(worksheet, totalRowIdx, 9, `SUM(J2:J${lastDataExcelRow})`, totalBonuses);
      setFormulaCell(worksheet, totalRowIdx, 10, `SUM(K2:K${lastDataExcelRow})`, grandTotal);
    } else {
      for (const colIdx of [8, 9, 10]) {
        const ref = XLSX.utils.encode_cell({ r: totalRowIdx, c: colIdx });
        if (worksheet[ref]) worksheet[ref].z = PKR_NUM_FMT;
      }
    }

    worksheet['!cols'] = [
      { wch: 8 },
      { wch: 14 },
      { wch: 30 },
      { wch: 30 },
      { wch: 24 },
      { wch: 18 },
      { wch: 22 },
      { wch: 12 },
      { wch: 20 },
      { wch: 20 },
      { wch: 24 },
    ];

    const sheetTitle = `Rows ${options.startRow}-${options.endRow}`.slice(0, 31);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetTitle);
    XLSX.writeFile(workbook, options.fileName);
    return true;
  } catch {
    return false;
  }
}

function getProjectOutcomeLabel(proj: CompanyProject): string {
  if (proj.outcomeStatus) return proj.outcomeStatus;
  if (proj.status === 'Completed') return 'Passed';
  if (proj.status === 'On Hold') return 'Dropped';
  return 'Active';
}

function getProjectFinancialsPkr(proj: CompanyProject): {
  budgetPkr: number;
  receivedPkr: number;
  investedPkr: number;
  netPkr: number;
} {
  const cur = proj.currency || 'PKR';
  const budget = proj.estimatedBudget ?? proj.amountReceived ?? 0;
  const received = proj.amountReceived ?? proj.estimatedBudget ?? 0;
  const invested = proj.amountInvested ?? proj.actualSpend ?? 0;
  const budgetPkr = Math.round(convertCurrency(budget, cur, 'PKR'));
  const receivedPkr = Math.round(convertCurrency(received, cur, 'PKR'));
  const investedPkr = Math.round(convertCurrency(invested, cur, 'PKR'));
  return {
    budgetPkr,
    receivedPkr,
    investedPkr,
    netPkr: receivedPkr - investedPkr,
  };
}

export function exportProjectsToExcel(
  projects: CompanyProject[],
  fileName = 'NexOps_Projects_Clients.xlsx',
): boolean {
  try {
    let totalBudgetPkr = 0;
    let totalReceivedPkr = 0;
    let totalInvestedPkr = 0;

    const perRowFinancials: { budgetPkr: number; receivedPkr: number; investedPkr: number; netPkr: number }[] = [];

    const rows: Record<string, string | number>[] = projects.map((proj) => {
      const fin = getProjectFinancialsPkr(proj);
      perRowFinancials.push(fin);
      totalBudgetPkr += fin.budgetPkr;
      totalReceivedPkr += fin.receivedPkr;
      totalInvestedPkr += fin.investedPkr;
      return {
        Code: proj.code,
        'Project / Client Name': proj.name,
        Type: proj.type,
        Department: proj.department,
        'Lead Manager': proj.leadManager,
        Outcome: getProjectOutcomeLabel(proj),
        'Budget (PKR)': fin.budgetPkr,
        'Received (PKR)': fin.receivedPkr,
        'Invested (PKR)': fin.investedPkr,
        'Variance / Net (PKR)': fin.netPkr,
      };
    });

    const totalNetPkr = totalReceivedPkr - totalInvestedPkr;
    const dataCount = rows.length;

    // Single clean totals row with zero duplicate banner text
    rows.push({
      Code: 'Total',
      'Project / Client Name': '',
      Type: '',
      Department: '',
      'Lead Manager': '',
      Outcome: '',
      'Budget (PKR)': totalBudgetPkr,
      'Received (PKR)': totalReceivedPkr,
      'Invested (PKR)': totalInvestedPkr,
      'Variance / Net (PKR)': totalNetPkr,
    });

    const worksheet = XLSX.utils.json_to_sheet(rows, {
      header: [
        'Code',
        'Project / Client Name',
        'Type',
        'Department',
        'Lead Manager',
        'Outcome',
        'Budget (PKR)',
        'Received (PKR)',
        'Invested (PKR)',
        'Variance / Net (PKR)',
      ],
    });

    // Apply currency format and live Variance / Net (Received - Invested) formula on every data row
    for (let r = 1; r <= dataCount; r++) {
      const excelRow = r + 1;
      for (const colIdx of [6, 7, 8]) {
        const ref = XLSX.utils.encode_cell({ r, c: colIdx });
        if (worksheet[ref]) worksheet[ref].z = PKR_NUM_FMT;
      }
      setFormulaCell(worksheet, r, 9, `H${excelRow}-I${excelRow}`, perRowFinancials[r - 1].netPkr);
    }

    // Apply live SUM formulas on the totals row
    const totalRowIdx = dataCount + 1;
    if (dataCount > 0) {
      const lastDataExcelRow = dataCount + 1;
      const totalExcelRow = totalRowIdx + 1;
      setFormulaCell(worksheet, totalRowIdx, 6, `SUM(G2:G${lastDataExcelRow})`, totalBudgetPkr);
      setFormulaCell(worksheet, totalRowIdx, 7, `SUM(H2:H${lastDataExcelRow})`, totalReceivedPkr);
      setFormulaCell(worksheet, totalRowIdx, 8, `SUM(I2:I${lastDataExcelRow})`, totalInvestedPkr);
      setFormulaCell(
        worksheet,
        totalRowIdx,
        9,
        `H${totalExcelRow}-I${totalExcelRow}`,
        totalNetPkr,
      );
    } else {
      for (const colIdx of [6, 7, 8, 9]) {
        const ref = XLSX.utils.encode_cell({ r: totalRowIdx, c: colIdx });
        if (worksheet[ref]) worksheet[ref].z = PKR_NUM_FMT;
      }
    }

    worksheet['!cols'] = [
      { wch: 14 },
      { wch: 36 },
      { wch: 20 },
      { wch: 22 },
      { wch: 24 },
      { wch: 12 },
      { wch: 20 },
      { wch: 20 },
      { wch: 20 },
      { wch: 22 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Projects (${projects.length})`);
    XLSX.writeFile(workbook, fileName);
    return true;
  } catch {
    return false;
  }
}

export function exportProjectsToCsv(
  projects: CompanyProject[],
  fileName = 'NexOps_Projects_Clients.csv',
): boolean {
  const headers = [
    'Code',
    'Project / Client Name',
    'Type',
    'Department',
    'Lead Manager',
    'Outcome',
    'Budget (PKR)',
    'Received (PKR)',
    'Invested (PKR)',
    'Variance / Net (PKR)',
  ];

  let totalBudgetPkr = 0;
  let totalReceivedPkr = 0;
  let totalInvestedPkr = 0;

  const lines: string[] = [headers.map(csvSafeCell).join(',')];

  for (const proj of projects) {
    const fin = getProjectFinancialsPkr(proj);
    totalBudgetPkr += fin.budgetPkr;
    totalReceivedPkr += fin.receivedPkr;
    totalInvestedPkr += fin.investedPkr;
    lines.push(
      [
        proj.code,
        proj.name,
        proj.type,
        proj.department,
        proj.leadManager,
        getProjectOutcomeLabel(proj),
        fin.budgetPkr,
        fin.receivedPkr,
        fin.investedPkr,
        fin.netPkr,
      ]
        .map(csvSafeCell)
        .join(','),
    );
  }

  lines.push(
    [
      'Total',
      '',
      '',
      '',
      '',
      '',
      totalBudgetPkr,
      totalReceivedPkr,
      totalInvestedPkr,
      totalReceivedPkr - totalInvestedPkr,
    ]
      .map(csvSafeCell)
      .join(','),
  );

  return downloadCsv(lines.join('\r\n'), fileName);
}
