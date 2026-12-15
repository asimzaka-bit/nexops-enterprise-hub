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
