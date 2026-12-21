import * as XLSX from 'xlsx';
import { EnterpriseEmployeeRecord } from '../data/enterpriseDataset';

export function exportEmployeesToExcel(
  employees: EnterpriseEmployeeRecord[],
  fileName = 'NexOps_Enterprise_Employees_1150.xlsx',
  scopeLabel?: string,
  totalUnfilteredCount = 1150,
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
    const isSubset = employees.length < totalUnfilteredCount;
    const resolvedScope =
      scopeLabel ??
      (isSubset
        ? `${employees.length.toLocaleString()} of ${totalUnfilteredCount.toLocaleString()} Employees (Subset)`
        : `Full ${employees.length.toLocaleString()}-Employee Dataset`);

    rows.push({
      Name: `TOTAL (${employees.length.toLocaleString()} ${employees.length === 1 ? 'record' : 'records'})`,
      Designation: resolvedScope,
      Department: '',
      Region: 'Salary + Bonus',
      'Salary (PKR)': totalSalary,
      'Bonuses (PKR)': totalBonuses,
      'Combined Total (PKR)': grandTotal,
    });

    const totalsRowIndex = rows.length;

    if (isSubset) {
      rows.push({
        Name: 'NOTE — SUBSET EXPORT',
        Designation: `Totals above reflect ONLY these ${employees.length.toLocaleString()} of ${totalUnfilteredCount.toLocaleString()} total records.`,
        Department: '',
        Region: '',
        'Salary (PKR)': '',
        'Bonuses (PKR)': '',
        'Combined Total (PKR)': '',
      });
    }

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

    // Apply native Excel PKR currency formatting to every salary, bonus, and combined total cell (including summary row)
    for (let r = 1; r <= totalsRowIndex; r++) {
      for (const colIdx of [4, 5, 6]) {
        const ref = XLSX.utils.encode_cell({ r, c: colIdx });
        if (worksheet[ref]) {
          worksheet[ref].z = '"PKR "#,##0';
        }
      }
    }

    worksheet['!cols'] = [
      { wch: 30 },
      { wch: 44 },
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
  scopeLabel?: string,
  totalUnfilteredCount?: number,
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

    const isSubset =
      typeof totalUnfilteredCount === 'number' && employees.length < totalUnfilteredCount;
    const resolvedScope =
      scopeLabel ?? `Exported Rows (${employees.length.toLocaleString()} Employees)`;

    rows.push({
      'Employee ID': 'TOTAL',
      Name: `${employees.length.toLocaleString()} Employees`,
      Email: resolvedScope,
      Source: '',
      Designation: 'Grand Total (Salary + Bonus)',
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

    const totalsRowIndex = rows.length;

    if (isSubset && typeof totalUnfilteredCount === 'number') {
      rows.push({
        'Employee ID': 'NOTE',
        Name: 'Subset Export',
        Email: `Totals reflect ONLY these ${employees.length.toLocaleString()} of ${totalUnfilteredCount.toLocaleString()} total records.`,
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
        'Salary (PKR)': '',
        'Bonuses (PKR)': '',
        'Total Compensation (PKR)': '',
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
    }

    const worksheet = XLSX.utils.json_to_sheet(rows);
    for (let r = 1; r <= totalsRowIndex; r++) {
      for (const colIdx of [16, 17, 18]) {
        const ref = XLSX.utils.encode_cell({ r, c: colIdx });
        if (worksheet[ref]) {
          worksheet[ref].z = '"PKR "#,##0';
        }
      }
    }

    worksheet['!cols'] = [
      { wch: 14 },
      { wch: 24 },
      { wch: 36 },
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
    const isSubset = selectedRows.length < options.totalUnfilteredCount;

    rows.push({
      '#': 'TOTAL',
      Code: `${selectedRows.length.toLocaleString()} rows`,
      'Employee Name': options.rangeLabel,
      Designation: isSubset ? 'Selected Subset Totals' : 'Full Dataset Totals',
      Department: '',
      Region: '',
      Category: '',
      Status: '',
      'Salary (PKR)': totalSalaries,
      'Bonuses (PKR)': totalBonuses,
      'Combined Total (PKR)': grandTotal,
    });

    const totalsRowIndex = rows.length;

    if (isSubset && options.subsetNote) {
      rows.push({
        '#': 'NOTE',
        Code: 'SUBSET',
        'Employee Name': options.subsetNote,
        Designation: '',
        Department: '',
        Region: '',
        Category: '',
        Status: '',
        'Salary (PKR)': '',
        'Bonuses (PKR)': '',
        'Combined Total (PKR)': '',
      });
    }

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

    for (let r = 1; r <= totalsRowIndex; r++) {
      for (const colIdx of [8, 9, 10]) {
        const ref = XLSX.utils.encode_cell({ r, c: colIdx });
        if (worksheet[ref]) {
          worksheet[ref].z = '"PKR "#,##0';
        }
      }
    }

    worksheet['!cols'] = [
      { wch: 8 },
      { wch: 14 },
      { wch: 42 },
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
