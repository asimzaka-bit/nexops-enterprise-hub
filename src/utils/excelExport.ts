import * as XLSX from 'xlsx';
import { EnterpriseEmployeeRecord } from '../data/enterpriseDataset';

export function exportEmployeesToExcel(
  employees: EnterpriseEmployeeRecord[],
  fileName = 'NexOps_Enterprise_Employees_1150.xlsx',
  scopeLabel?: string,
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
    const resolvedScope =
      scopeLabel ??
      (employees.length === 1150
        ? 'Full 1,150-Employee Dataset'
        : `${employees.length.toLocaleString()} Filtered Employees`);

    rows.push({
      Name: `TOTAL (${employees.length.toLocaleString()} Employees)`,
      Designation: resolvedScope,
      Department: '',
      Region: 'Salary + Bonus',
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

    // Apply native Excel PKR currency formatting to every salary, bonus, and combined total cell (including summary row)
    for (let r = 1; r <= rows.length; r++) {
      for (const colIdx of [4, 5, 6]) {
        const ref = XLSX.utils.encode_cell({ r, c: colIdx });
        if (worksheet[ref]) {
          worksheet[ref].z = '"PKR "#,##0';
        }
      }
    }

    worksheet['!cols'] = [
      { wch: 28 },
      { wch: 32 },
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

    const worksheet = XLSX.utils.json_to_sheet(rows);
    for (let r = 1; r <= rows.length; r++) {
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
