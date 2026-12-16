import * as XLSX from 'xlsx';
import { EnterpriseEmployeeRecord } from '../data/enterpriseDataset';

export function exportEmployeesToExcel(
  employees: EnterpriseEmployeeRecord[],
  fileName = 'NexOps_Enterprise_Employees_1150.xlsx',
): boolean {
  try {
    const rows = employees.map((emp) => ({
      Name: emp.name,
      Designation: emp.designation,
      Department: emp.department,
      Region: emp.region,
      'Salary (PKR)': emp.salary,
      'Bonuses (PKR)': emp.bonuses,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows, {
      header: [
        'Name',
        'Designation',
        'Department',
        'Region',
        'Salary (PKR)',
        'Bonuses (PKR)',
      ],
    });

    // Apply native Excel PKR currency formatting to every salary and bonus cell
    for (let r = 1; r <= rows.length; r++) {
      const salaryRef = XLSX.utils.encode_cell({ r, c: 4 });
      const bonusRef = XLSX.utils.encode_cell({ r, c: 5 });
      if (worksheet[salaryRef]) {
        worksheet[salaryRef].z = '"PKR "#,##0';
      }
      if (worksheet[bonusRef]) {
        worksheet[bonusRef].z = '"PKR "#,##0';
      }
    }

    worksheet['!cols'] = [
      { wch: 26 },
      { wch: 32 },
      { wch: 26 },
      { wch: 22 },
      { wch: 18 },
      { wch: 18 },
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
): boolean {
  try {
    const rows = employees.map((emp) => ({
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
    }));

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
      { wch: 18 },
      { wch: 18 },
      { wch: 22 },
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
