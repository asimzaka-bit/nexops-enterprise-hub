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
      Salary: emp.salary,
      Bonuses: emp.bonuses,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows, {
      header: ['Name', 'Designation', 'Department', 'Region', 'Salary', 'Bonuses'],
    });

    worksheet['!cols'] = [
      { wch: 26 },
      { wch: 32 },
      { wch: 26 },
      { wch: 22 },
      { wch: 14 },
      { wch: 14 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Employees (${employees.length})`);
    XLSX.writeFile(workbook, fileName);
    return true;
  } catch {
    return false;
  }
}
