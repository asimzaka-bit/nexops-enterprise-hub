import { CompanyProject, ProjectWorkHistoryEntry } from '../types/nexops';

export type EmployeeApprovalOutcome = 'Passed' | 'Active' | 'Dropped';

export interface EnterpriseEmployeeRecord {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
  department: string;
  region: string;
  salary: number;
  bonuses: number;
  currency: 'PKR';
  isManager: boolean;
  approvalOutcome: EmployeeApprovalOutcome;
  email: string;
  officeLocation: string;
  sinceDate: string;
  extension: string;
  mobile: string;
  staffCategory:
    | 'Executive Leadership'
    | 'Department Lead'
    | 'Full-Time Staff'
    | 'Technical Specialist';
}

export type ProjectVisualKey =
  | 'datacenter'
  | 'solar'
  | 'port'
  | 'campus'
  | 'medical'
  | 'telecom'
  | 'cybersec'
  | 'erp'
  | 'coldchain'
  | 'desalination'
  | 'robotics'
  | 'aviation'
  | 'fulfillment'
  | 'hydro'
  | 'rail'
  | 'ocr'
  | 'battery'
  | 'cleanroom'
  | 'pipeline'
  | 'streetlight';

const MUSLIM_FIRST_NAMES: string[] = [
  'Abdullah', 'Abdulrahman', 'Abdurrahim', 'Adnan', 'Affan',
  'Ahmad', 'Ahsan', 'Aisha', 'Aiza', 'Akram',
  'Alia', 'Aliya', 'Amira', 'Ammar', 'Anas',
  'Areeba', 'Arham', 'Arsalan', 'Asad', 'Asim',
  'Asma', 'Ayaan', 'Ayesha', 'Ayub', 'Azhar',
  'Basit', 'Bilal', 'Bushra', 'Danish', 'Dawood',
  'Dina', 'Ebrahim', 'Ehsan', 'Eman', 'Faizan',
  'Fajar', 'Farah', 'Farhan', 'Fariha', 'Farooq',
  'Fatima', 'Fawad', 'Faysal', 'Furqan', 'Ghazi',
  'Hadi', 'Hafsa', 'Haider', 'Haleema', 'Hamza',
  'Hania', 'Haris', 'Haroon', 'Hasan', 'Hassan',
  'Hiba', 'Hina', 'Hud', 'Humayun', 'Hussain',
  'Ibrahim', 'Idris', 'Ihsan', 'Ikram', 'Ilyas',
  'Imad', 'Imran', 'Inaya', 'Iqbal', 'Iqra',
  'Irfan', 'Isa', 'Ishaaq', 'Ismail', 'Jafar',
  'Jameel', 'Jawad', 'Junaid', 'Kamran', 'Karim',
  'Khadija', 'Khalid', 'Kiran', 'Kinza', 'Laiba',
  'Laila', 'Lubna', 'Luqman', 'Mahad', 'Mahira',
  'Mahmood', 'Mahnoor', 'Maimoona', 'Maliha', 'Mansoor',
  'Mariam', 'Maryam', 'Mawra', 'Mehmood', 'Mehwish',
  'Mikael', 'Moaz', 'Moiz', 'Muawiyah', 'Mubashir',
  'Muhammad', 'Muneeb', 'Murtaza', 'Musa', 'Mustafa',
  'Nabeel', 'Nadia', 'Nadir', 'Naeem', 'Nafisa',
  'Nasir', 'Nawal', 'Nida', 'Noman', 'Noor',
  'Nusrat', 'Omar', 'Osama', 'Othman', 'Qasim',
  'Rabia', 'Rafay', 'Rafi', 'Rahim', 'Rania',
  'Rashid', 'Rayan', 'Raza', 'Rehan', 'Rida',
  'Rizwan', 'Roohi', 'Rukhsar', 'Saad', 'Saba',
  'Sadia', 'Saeed', 'Safia', 'Sahar', 'Saif',
  'Sajid', 'Sakeena', 'Salahuddin', 'Salim', 'Salma',
  'Salman', 'Samar', 'Sana', 'Saqib', 'Sara',
  'Sarmad', 'Shabana', 'Shafiq', 'Shahid', 'Shahzaib',
  'Shakir', 'Shazia', 'Sheraz', 'Shoaib', 'Sohaib',
  'Suhail', 'Suleman', 'Sumaira', 'Sumayyah', 'Taha',
  'Tahir', 'Talha', 'Tamim', 'Tariq', 'Tayyab',
  'Tuba', 'Umair', 'Umar', 'Umer', 'Ummar',
  'Usama', 'Usman', 'Uzair', 'Uzma', 'Waqar',
  'Waqas', 'Waseem', 'Yahya', 'Yaqub', 'Yasir',
  'Yasmin', 'Yousuf', 'Zafar', 'Zahid', 'Zain',
  'Zainab', 'Zaka', 'Zakariya', 'Zaki', 'Zara',
  'Zayd', 'Zeeshan', 'Zohaib', 'Zohra', 'Zubair',
];

const MUSLIM_LAST_NAMES: string[] = [
  'Abbasi', 'Afridi', 'Ahmad', 'Al-Ansari', 'Al-Dosari',
  'Al-Ghamdi', 'Al-Harbi', 'Al-Mansoor', 'Al-Qahtani', 'Al-Rashid',
  'Al-Saeed', 'Al-Zahrani', 'Ansari', 'Awan', 'Azhar',
  'Badawi', 'Baig', 'Barakat', 'Bhatti', 'Bukhari',
  'Butt', 'Chaudhry', 'Darwish', 'Demir', 'Fadel',
  'Farooqi', 'Firdous', 'Ghafoor', 'Ghani', 'Gilani',
  'Haddad', 'Hakim', 'Hamid', 'Haque', 'Hashmi',
  'Hussain', 'Ibrahim', 'Iqbal', 'Islam', 'Jaffery',
  'Javed', 'Kamal', 'Karimi', 'Kaya', 'Kazmi',
  'Khan', 'Khattak', 'Khoury', 'Latif', 'Mahmud',
  'Malik', 'Memon', 'Mirza', 'Mughal', 'Nadwi',
  'Najeeb', 'Naqvi', 'Nasser', 'Niazi', 'Ozturk',
  'Pirzada', 'Qamar', 'Qureshi', 'Rahman', 'Raza',
  'Rizvi', 'Sabir', 'Saeed', 'Saleem', 'Samad',
  'Shakir', 'Sharif', 'Sheikh', 'Shirazi', 'Siddiqui',
  'Suleman', 'Tahir', 'Tariq', 'Tirmizi', 'Usmani',
  'Waheed', 'Yilmaz', 'Zafar', 'Zaka', 'Zaman',
];

const ENTERPRISE_DEPARTMENTS: string[] = [
  'Engineering & Platform',
  'Operations & QA',
  'Finance & Procurement',
  'Client Delivery',
  'Human Resources',
  'Logistics & Supply Chain',
  'Security & Compliance',
  'Energy & Infrastructure',
];

const ENTERPRISE_REGIONS: { region: string; office: string; phonePrefix: string }[] = [
  { region: 'Middle East & GCC', office: 'Riyadh & Dubai Hub · Tower A', phonePrefix: '+971 4 510' },
  { region: 'South Asia', office: 'Islamabad & Lahore Center · Floor 4', phonePrefix: '+92 51 840' },
  { region: 'Southeast Asia', office: 'Kuala Lumpur Hub · Menara North', phonePrefix: '+60 3 2780' },
  { region: 'Europe & UK', office: 'London Docklands Office · Suite 12', phonePrefix: '+44 20 7946' },
  { region: 'North America', office: 'North Tower HQ · Suite 500', phonePrefix: '+1 (555) 240' },
  { region: 'North Africa', office: 'Cairo Smart Village · Block B', phonePrefix: '+20 2 3539' },
];

const MANAGER_DESIGNATIONS: { designation: string; baseSalary: number; baseBonus: number; category: EnterpriseEmployeeRecord['staffCategory'] }[] = [
  { designation: 'VP of Enterprise Operations', baseSalary: 465000, baseBonus: 92000, category: 'Executive Leadership' },
  { designation: 'Director of Engineering', baseSalary: 425000, baseBonus: 84000, category: 'Executive Leadership' },
  { designation: 'Regional Operations Manager', baseSalary: 325000, baseBonus: 58000, category: 'Department Lead' },
  { designation: 'Senior Project Manager', baseSalary: 295000, baseBonus: 52000, category: 'Department Lead' },
  { designation: 'Finance & Audit Manager', baseSalary: 310000, baseBonus: 55000, category: 'Department Lead' },
  { designation: 'Supply Chain Manager', baseSalary: 275000, baseBonus: 46000, category: 'Department Lead' },
  { designation: 'HR Business Partner Lead', baseSalary: 255000, baseBonus: 42000, category: 'Department Lead' },
  { designation: 'Security & Compliance Manager', baseSalary: 340000, baseBonus: 62000, category: 'Department Lead' },
  { designation: 'Infrastructure Delivery Manager', baseSalary: 315000, baseBonus: 56000, category: 'Department Lead' },
  { designation: 'QA Governance Lead', baseSalary: 265000, baseBonus: 44000, category: 'Department Lead' },
];

const STAFF_DESIGNATIONS: { designation: string; baseSalary: number; baseBonus: number; category: EnterpriseEmployeeRecord['staffCategory'] }[] = [
  { designation: 'Principal Systems Architect', baseSalary: 235000, baseBonus: 38000, category: 'Technical Specialist' },
  { designation: 'Senior Full-Stack Engineer', baseSalary: 195000, baseBonus: 31000, category: 'Technical Specialist' },
  { designation: 'Cloud Infrastructure Engineer', baseSalary: 185000, baseBonus: 29000, category: 'Technical Specialist' },
  { designation: 'Data & Telemetry Analyst', baseSalary: 145000, baseBonus: 22000, category: 'Full-Time Staff' },
  { designation: 'Senior QA Automation Engineer', baseSalary: 162000, baseBonus: 25000, category: 'Technical Specialist' },
  { designation: 'Procurement Specialist', baseSalary: 122000, baseBonus: 18500, category: 'Full-Time Staff' },
  { designation: 'Financial Controller Analyst', baseSalary: 158000, baseBonus: 24500, category: 'Full-Time Staff' },
  { designation: 'Operations Coordinator', baseSalary: 95000, baseBonus: 14500, category: 'Full-Time Staff' },
  { designation: 'Logistics & Fleet Planner', baseSalary: 108000, baseBonus: 16500, category: 'Full-Time Staff' },
  { designation: 'Cybersecurity Operations Analyst', baseSalary: 178000, baseBonus: 27500, category: 'Technical Specialist' },
  { designation: 'People & Talent Specialist', baseSalary: 104000, baseBonus: 15500, category: 'Full-Time Staff' },
  { designation: 'Compliance & SLA Auditor', baseSalary: 138000, baseBonus: 21000, category: 'Full-Time Staff' },
  { designation: 'Site Reliability Engineer', baseSalary: 205000, baseBonus: 33000, category: 'Technical Specialist' },
  { designation: 'Client Engagement Specialist', baseSalary: 118000, baseBonus: 17500, category: 'Full-Time Staff' },
  { designation: 'Field Infrastructure Engineer', baseSalary: 152000, baseBonus: 23000, category: 'Technical Specialist' },
  { designation: 'ERP Implementation Consultant', baseSalary: 172000, baseBonus: 26500, category: 'Technical Specialist' },
];

export const TOTAL_ENTERPRISE_EMPLOYEES = 1150;

function generateEnterpriseEmployees(): EnterpriseEmployeeRecord[] {
  const usedFullNames = new Set<string>();
  const records: EnterpriseEmployeeRecord[] = [];
  const totalFirst = MUSLIM_FIRST_NAMES.length;
  const totalLast = MUSLIM_LAST_NAMES.length;

  for (let i = 0; i < TOTAL_ENTERPRISE_EMPLOYEES; i++) {
    let firstIdx = (i * 13 + Math.floor(i / totalLast) * 7) % totalFirst;
    let lastIdx = (i * 29 + Math.floor(i / totalFirst) * 11) % totalLast;
    let candidateName = `${MUSLIM_FIRST_NAMES[firstIdx]} ${MUSLIM_LAST_NAMES[lastIdx]}`;

    let probe = 1;
    while (usedFullNames.has(candidateName.toLowerCase()) && probe < 250) {
      firstIdx = (firstIdx + 3) % totalFirst;
      lastIdx = (lastIdx + 5) % totalLast;
      candidateName = `${MUSLIM_FIRST_NAMES[firstIdx]} ${MUSLIM_LAST_NAMES[lastIdx]}`;
      probe++;
    }
    if (usedFullNames.has(candidateName.toLowerCase())) {
      const middleInitial = MUSLIM_FIRST_NAMES[(i * 17) % totalFirst][0];
      candidateName = `${MUSLIM_FIRST_NAMES[firstIdx]} ${middleInitial}. ${MUSLIM_LAST_NAMES[lastIdx]}`;
    }
    usedFullNames.add(candidateName.toLowerCase());

    const isManager = i < 145; // Exact 145 Managers, 1,005 Individual Employees = 1,150 total
    const dept = ENTERPRISE_DEPARTMENTS[i % ENTERPRISE_DEPARTMENTS.length];
    const regionMeta = ENTERPRISE_REGIONS[(i + Math.floor(i / 8)) % ENTERPRISE_REGIONS.length];

    const roleMeta = isManager
      ? MANAGER_DESIGNATIONS[i % MANAGER_DESIGNATIONS.length]
      : STAFF_DESIGNATIONS[i % STAFF_DESIGNATIONS.length];

    // Subtle deterministic variation per employee (PKR)
    const salaryVariance = ((i * 37) % 15) * 2500;
    const bonusVariance = ((i * 19) % 12) * 1000;
    const salary = roleMeta.baseSalary + salaryVariance;
    const bonuses = roleMeta.baseBonus + bonusVariance;

    // Outcome distribution across employees: Passed (812), Active (254), Dropped (84)
    const approvalOutcome: EmployeeApprovalOutcome =
      i % 14 === 13 ? 'Dropped' : i % 5 === 4 ? 'Active' : 'Passed';

    const slug = candidateName
      .toLowerCase()
      .replace(/[^a-z]+/g, '.')
      .replace(/^\.+|\.+$/g, '');
    const empCodeNum = 1001 + i;

    const joinYear = 2018 + (i % 7);
    const joinMonth = String((i % 12) + 1).padStart(2, '0');
    const joinDay = String(((i * 3) % 28) + 1).padStart(2, '0');

    records.push({
      id: `emp-${String(i + 1).padStart(4, '0')}`,
      employeeCode: `NEX-${empCodeNum}`,
      name: candidateName,
      designation: roleMeta.designation,
      department: dept,
      region: regionMeta.region,
      salary,
      bonuses,
      currency: 'PKR',
      isManager,
      approvalOutcome,
      email: `${slug}.${empCodeNum}@nexops-enterprise.com`,
      officeLocation: regionMeta.office,
      sinceDate: `${joinYear}-${joinMonth}-${joinDay}`,
      extension: `Ext. ${2000 + (i % 899)}`,
      mobile: `${regionMeta.phonePrefix}-${String(1000 + (i % 8999))}`,
      staffCategory: roleMeta.category,
    });
  }

  return records;
}

export const ENTERPRISE_EMPLOYEES: EnterpriseEmployeeRecord[] = generateEnterpriseEmployees();

const FEMALE_FIRST_NAMES = new Set<string>([
  'aisha', 'aiza', 'alia', 'aliya', 'amira', 'areeba', 'asma', 'ayesha',
  'bushra', 'dina', 'eman', 'fajar', 'farah', 'fariha', 'fatima', 'hafsa',
  'haleema', 'hania', 'hiba', 'hina', 'inaya', 'iqra', 'khadija', 'kiran',
  'kinza', 'laiba', 'laila', 'lubna', 'mahira', 'mahnoor', 'maimoona',
  'maliha', 'mariam', 'maryam', 'mawra', 'mehwish', 'nadia', 'nafisa',
  'nawal', 'nida', 'noor', 'nusrat', 'rabia', 'rania', 'rida', 'roohi',
  'rukhsar', 'saba', 'sadia', 'safia', 'sahar', 'sakeena', 'salma', 'samar',
  'sana', 'sara', 'shabana', 'shazia', 'sumaira', 'sumayyah', 'tuba', 'uzma',
  'yasmin', 'zainab', 'zara', 'zohra',
]);

type PortraitKey = ProjectWorkHistoryEntry['portraitKey'];

function resolvePortraitKeyForEmployee(
  name: string,
  slotIndex: number,
): PortraitKey {
  const firstToken = (name.trim().split(/\s+/)[0] ?? '').toLowerCase();
  const isFemale = FEMALE_FIRST_NAMES.has(firstToken);
  if (isFemale) {
    const femaleKeys: PortraitKey[] = ['exec_female', 'eng_female', 'ops_female'];
    return femaleKeys[slotIndex % femaleKeys.length];
  }
  const maleKeys: PortraitKey[] = ['exec_male', 'eng_male', 'ops_male'];
  return maleKeys[slotIndex % maleKeys.length];
}

export function buildProjectWorkHistory(
  project: CompanyProject,
  seedIndex = 0,
): ProjectWorkHistoryEntry[] {
  const leadEmp =
    ENTERPRISE_EMPLOYEES.find(
      (e) => e.name.toLowerCase() === project.leadManager.toLowerCase(),
    ) ?? ENTERPRISE_EMPLOYEES[seedIndex % 25];

  const specialistA =
    ENTERPRISE_EMPLOYEES[150 + ((seedIndex * 19 + 3) % 280)];
  const specialistB =
    ENTERPRISE_EMPLOYEES[450 + ((seedIndex * 23 + 7) % 300)];
  const auditorC =
    ENTERPRISE_EMPLOYEES[780 + ((seedIndex * 31 + 11) % 320)];

  const outcome =
    project.outcomeStatus ??
    (project.status === 'Completed'
      ? 'Passed'
      : project.status === 'On Hold'
        ? 'Dropped'
        : 'Active');

  const baseDates =
    outcome === 'Passed'
      ? ['Nov 18, 2026', 'Nov 04, 2026', 'Oct 16, 2026', 'Sep 25, 2026']
      : outcome === 'Dropped'
        ? ['Oct 06, 2026', 'Sep 21, 2026', 'Sep 05, 2026', 'Aug 19, 2026']
        : ['Dec 11, 2026', 'Nov 28, 2026', 'Nov 09, 2026', 'Oct 22, 2026'];

  const leadSummary =
    outcome === 'Passed'
      ? `Directed final commissioning sign-off and executive handover for ${project.name}, confirming budget adherence within allocated capital.`
      : outcome === 'Dropped'
        ? `Issued executive halt & capital recovery directive after regulatory/scope feasibility review, preserving remaining project funds.`
        : `Leading active multi-phase execution across ${project.department}, coordinating weekly vendor deliverables and milestone tracking.`;

  const techSummary =
    outcome === 'Passed'
      ? `Completed technical integration, telemetry validation, and load-testing benchmarks with zero open operational defects.`
      : outcome === 'Dropped'
        ? `Executed Phase 1 site engineering survey and documented technical risk findings prior to project suspension.`
        : `Deploying core technical systems, automated sensor calibration, and regional integration interfaces for live operations.`;

  const qaSummary =
    outcome === 'Passed'
      ? `Verified statutory compliance checklists, SLA thresholds, and audit-trail documentation prior to Passed clearance.`
      : outcome === 'Dropped'
        ? `Completed suspension compliance audit and cataloged reusable hardware assets for inventory transfer.`
        : `Conducting ongoing QA verification, field safety inspections, and milestone readiness reviews across regional sites.`;

  const financeSummary =
    outcome === 'Passed'
      ? `Reconciled final vendor invoices, milestone disbursements, and cost-center ledger closure against funding received.`
      : outcome === 'Dropped'
        ? `Reconciled sunk costs, processed vendor deposit recoveries, and ring-fenced unspent capital reserves.`
        : `Tracking tranche disbursements, contractor billing schedules, and variance projections against project funding.`;

  return [
    {
      id: `${project.id}-wh-1`,
      contributorName: leadEmp.name,
      contributorRole: leadEmp.designation,
      contributorDepartment: project.department,
      portraitKey: resolvePortraitKeyForEmployee(leadEmp.name, seedIndex),
      milestoneTag:
        outcome === 'Passed'
          ? 'Final Handover & Sign-Off'
          : outcome === 'Dropped'
            ? 'Closure & Reserve Directive'
            : 'Executive Program Lead',
      workSummary: leadSummary,
      dateLabel: baseDates[0],
    },
    {
      id: `${project.id}-wh-2`,
      contributorName: specialistA.name,
      contributorRole: specialistA.designation,
      contributorDepartment: specialistA.department,
      portraitKey: resolvePortraitKeyForEmployee(specialistA.name, seedIndex + 1),
      milestoneTag:
        outcome === 'Dropped' ? 'Phase 1 Feasibility Survey' : 'Engineering & Architecture',
      workSummary: techSummary,
      dateLabel: baseDates[1],
    },
    {
      id: `${project.id}-wh-3`,
      contributorName: specialistB.name,
      contributorRole: specialistB.designation,
      contributorDepartment: specialistB.department,
      portraitKey: resolvePortraitKeyForEmployee(specialistB.name, seedIndex + 2),
      milestoneTag:
        outcome === 'Passed'
          ? 'QA & Compliance Clearance'
          : outcome === 'Dropped'
            ? 'Asset & Compliance Audit'
            : 'Field QA Inspection',
      workSummary: qaSummary,
      dateLabel: baseDates[2],
    },
    {
      id: `${project.id}-wh-4`,
      contributorName: auditorC.name,
      contributorRole: auditorC.designation,
      contributorDepartment: 'Finance & Procurement',
      portraitKey: resolvePortraitKeyForEmployee(auditorC.name, seedIndex + 3),
      milestoneTag:
        outcome === 'Dropped' ? 'Capital Recovery Closeout' : 'Budget & Ledger Reconciliation',
      workSummary: financeSummary,
      dateLabel: baseDates[3],
    },
  ];
}

export function buildDefaultWorkersView(project: CompanyProject): string {
  const outcome =
    project.outcomeStatus ??
    (project.status === 'Completed'
      ? 'Passed'
      : project.status === 'On Hold'
        ? 'Dropped'
        : 'Active');
  if (outcome === 'Passed') {
    return `Field & delivery staff report smooth handover in ${project.department}, clear SOP documentation, and reliable tooling after completion.`;
  }
  if (outcome === 'Dropped') {
    return `Site engineers noted early regulatory/scope blockers; workers appreciated timely suspension decisions that prevented wasted overtime and preserved team morale.`;
  }
  return `Active crews report steady weekly milestone alignment across ${project.department} while flagging minor vendor scheduling dependencies for lead follow-up.`;
}

const RAW_CORPORATE_20_PROJECTS: CompanyProject[] = [
  {
    id: 'prj-corp-201',
    code: 'PRJ-201',
    name: 'Tier-4 Sovereign Cloud Data Center Expansion',
    type: 'Internal Project',
    leadManager: ENTERPRISE_EMPLOYEES[0].name,
    department: 'Engineering & Platform',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 4200,
    currency: 'PKR',
    estimatedBudget: 68500000,
    actualSpend: 64200000,
    amountReceived: 68500000,
    amountInvested: 64200000,
    visualKey: 'datacenter',
    summary:
      'Commissioned 48 high-density server racks with redundant cooling, dual 400GbE optical backbones, and ISO-27001 physical security clearance. All workload migration and disaster-recovery failover tests passed ahead of schedule.',
    workersView:
      'Data center technicians praised clean cable-tray pre-labeling and staggered shift handovers, requesting automated rack thermal alerts earlier during burn-in.',
    updatedAt: '2026-11-18T10:30:00.000Z',
  },
  {
    id: 'prj-corp-202',
    code: 'PRJ-202',
    name: 'Al-Noor 60MW Solar Photovoltaic Grid Integration',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[1].name,
    department: 'Energy & Infrastructure',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 5600,
    currency: 'PKR',
    estimatedBudget: 94000000,
    actualSpend: 90200000,
    amountReceived: 94000000,
    amountInvested: 90200000,
    visualKey: 'solar',
    summary:
      'Completed civil foundation, bifacial solar array installation, inverter commissioning, and 132kV substation synchronization. Passed national utility grid compliance audit and entered commercial dispatch.',
    workersView:
      'Field solar crews highlighted strong shade-break hydration protocols and on-time spare inverter deliveries; team recommends keeping local rigging spares stocked on-site.',
    updatedAt: '2026-11-24T14:15:00.000Z',
  },
  {
    id: 'prj-corp-203',
    code: 'PRJ-203',
    name: 'Crescent Maritime Port Terminal Automation',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[2].name,
    department: 'Logistics & Supply Chain',
    status: 'Active',
    outcomeStatus: 'Active',
    budgetHours: 4800,
    currency: 'PKR',
    estimatedBudget: 82000000,
    actualSpend: 57500000,
    amountReceived: 82000000,
    amountInvested: 57500000,
    visualKey: 'port',
    summary:
      'Deployed optical container OCR gates and RTG crane telemetry across Berths 1–4, cutting vessel turnaround times by 28%. Berth 5–6 automated yard routing sensors are currently in live commissioning.',
    workersView:
      'Crane operators confirm OCR gate accuracy cut manual gate-check delays noticeably, though night-shift dock crews asked for brighter Berth 5 sensor calibration windows.',
    updatedAt: '2026-12-08T09:20:00.000Z',
  },
  {
    id: 'prj-corp-204',
    code: 'PRJ-204',
    name: 'NexOps Global Regional HQ Smart Campus',
    type: 'Internal Project',
    leadManager: ENTERPRISE_EMPLOYEES[3].name,
    department: 'Operations & QA',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 3100,
    currency: 'PKR',
    estimatedBudget: 54000000,
    actualSpend: 51800000,
    amountReceived: 54000000,
    amountInvested: 51800000,
    visualKey: 'campus',
    summary:
      'Delivered LEED-Gold smart building HVAC automation, RFID biometric floor access, and 6-floor unified conference AV infrastructure. Final occupancy handover and safety QA inspection passed with zero defects.',
    workersView:
      'Facilities & QA teams welcomed quiet HVAC zones and fast RFID turnstiles, noting that unified AV presets reduced meeting setup tickets by over half.',
    updatedAt: '2026-10-30T11:00:00.000Z',
  },
  {
    id: 'prj-corp-205',
    code: 'PRJ-205',
    name: 'MedCore Regional Diagnostic Laboratory Network',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[4].name,
    department: 'Client Delivery',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 2950,
    currency: 'PKR',
    estimatedBudget: 48500000,
    actualSpend: 46800000,
    amountReceived: 48500000,
    amountInvested: 46800000,
    visualKey: 'medical',
    summary:
      'Equipped 6 regional clinical pathology labs with automated specimen analyzers, LIMS cloud integration, and cold-storage telemetry alerts. Passed Ministry of Health accreditation across every site.',
    workersView:
      'Lab technicians reported zero cold-chain false alarms after final threshold tuning and praised concise hands-on training checklists during live site cutover.',
    updatedAt: '2026-11-12T16:45:00.000Z',
  },
  {
    id: 'prj-corp-206',
    code: 'PRJ-206',
    name: 'Trans-Regional 5G & Fiber Optic Backbone Rollout',
    type: 'Vendor Program',
    leadManager: ENTERPRISE_EMPLOYEES[5].name,
    department: 'Engineering & Platform',
    status: 'Active',
    outcomeStatus: 'Active',
    budgetHours: 5100,
    currency: 'PKR',
    estimatedBudget: 76500000,
    actualSpend: 54200000,
    amountReceived: 76500000,
    amountInvested: 54200000,
    visualKey: 'telecom',
    summary:
      'Laid 420 km of redundant dark-fiber trenching and commissioned 18 microwave backhaul towers linking regional logistics parks. Phase 3 metro ring splicing is 72% complete.',
    workersView:
      'Splicing teams report smooth OTDR testing along completed rings but want municipal right-of-way permits cleared 72 hours ahead to prevent crew idle time.',
    updatedAt: '2026-12-10T08:40:00.000Z',
  },
  {
    id: 'prj-corp-207',
    code: 'PRJ-207',
    name: 'Zero-Trust Cybersecurity & 24/7 SOC Modernization',
    type: 'Internal Project',
    leadManager: ENTERPRISE_EMPLOYEES[6].name,
    department: 'Security & Compliance',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 2400,
    currency: 'PKR',
    estimatedBudget: 34500000,
    actualSpend: 32900000,
    amountReceived: 34500000,
    amountInvested: 32900000,
    visualKey: 'cybersec',
    summary:
      'Implemented hardware MFA, automated SIEM threat correlation, and continuous endpoint compliance across 1,150 corporate workstations. Passed external red-team penetration testing with zero critical findings.',
    workersView:
      'SOC analysts said automated correlation playbooks cut triage noise dramatically, while staff across departments found hardware key enrollment quick and painless.',
    updatedAt: '2026-11-29T13:15:00.000Z',
  },
  {
    id: 'prj-corp-208',
    code: 'PRJ-208',
    name: 'Unified Enterprise Payroll & ERP Ledger Consolidation',
    type: 'Internal Project',
    leadManager: ENTERPRISE_EMPLOYEES[7].name,
    department: 'Finance & Procurement',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 2700,
    currency: 'PKR',
    estimatedBudget: 28500000,
    actualSpend: 27300000,
    amountReceived: 28500000,
    amountInvested: 27300000,
    visualKey: 'erp',
    summary:
      'Unified multi-region payroll schedules, bonus approvals, and vendor cost-center ledgers into one auditable general ledger platform. Reconciled 36 months of historical records and passed statutory audit.',
    workersView:
      'Payroll specialists noted month-end reconciliation time dropped from 4 days to 6 hours; finance clerks requested one-click PKR variance exports, now live.',
    updatedAt: '2026-10-19T15:00:00.000Z',
  },
  {
    id: 'prj-corp-209',
    code: 'PRJ-209',
    name: 'GCC Cold-Chain Pharmaceutical Fleet Telemetry',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[8].name,
    department: 'Logistics & Supply Chain',
    status: 'Active',
    outcomeStatus: 'Active',
    budgetHours: 2250,
    currency: 'PKR',
    estimatedBudget: 38400000,
    actualSpend: 25600000,
    amountReceived: 38400000,
    amountInvested: 25600000,
    visualKey: 'coldchain',
    summary:
      'Installed real-time sub-zero IoT probes and GPS geofencing across 160 refrigerated transport vehicles. Fleet alerting dashboard is live; final customs corridor compliance sign-off is underway.',
    workersView:
      'Fleet drivers and dispatchers say cabin temperature alerts are clear and reliable, asking for offline cellular buffering along remote desert highway stretches.',
    updatedAt: '2026-12-11T12:10:00.000Z',
  },
  {
    id: 'prj-corp-210',
    code: 'PRJ-210',
    name: 'Coastal Reverse-Osmosis Water Desalination Telemetry',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[9].name,
    department: 'Energy & Infrastructure',
    status: 'On Hold',
    outcomeStatus: 'Dropped',
    budgetHours: 3400,
    currency: 'PKR',
    estimatedBudget: 62000000,
    actualSpend: 15200000,
    amountReceived: 62000000,
    amountInvested: 15200000,
    visualKey: 'desalination',
    summary:
      'Dropped / Suspended after initial coastal intake feasibility survey revealed prohibitive seabed brine-dispersion permitting delays. Unspent capital reserves of PKR 46.8M were ring-fenced for reallocation.',
    workersView:
      'Marine survey engineers agreed halting early was the right operational call given environmental permit bottlenecks; crews transitioned smoothly onto PRJ-214 hydro work.',
    updatedAt: '2026-09-22T10:05:00.000Z',
  },
  {
    id: 'prj-corp-211',
    code: 'PRJ-211',
    name: 'Precision Assembly Line Robotics & Vision QA',
    type: 'Vendor Program',
    leadManager: ENTERPRISE_EMPLOYEES[10].name,
    department: 'Operations & QA',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 2800,
    currency: 'PKR',
    estimatedBudget: 45800000,
    actualSpend: 44100000,
    amountReceived: 45800000,
    amountInvested: 44100000,
    visualKey: 'robotics',
    summary:
      'Commissioned 12 articulated pick-and-place cells with high-speed optical defect cameras, raising assembly throughput by 41%. Passed 99.94% Six-Sigma production validation.',
    workersView:
      'Line technicians valued the ergonomic light-curtain safety zones and clear fault codes; operators asked for quarterly vision-lens calibration refreshers.',
    updatedAt: '2026-11-05T17:30:00.000Z',
  },
  {
    id: 'prj-corp-212',
    code: 'PRJ-212',
    name: 'Regional Aviation MRO Hangar Maintenance Hub',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[11].name,
    department: 'Client Delivery',
    status: 'On Hold',
    outcomeStatus: 'Dropped',
    budgetHours: 3900,
    currency: 'PKR',
    estimatedBudget: 74000000,
    actualSpend: 18900000,
    amountReceived: 74000000,
    amountInvested: 18900000,
    visualKey: 'aviation',
    summary:
      'Dropped at Phase 1 foundation milestone due to airport authority master-plan zoning revision and hangar lease withdrawal. Structural steel pre-fabrication deposits were recovered at 84%.',
    workersView:
      'Structural teams felt Phase 1 ground prep went smoothly before the zoning freeze and appreciated transparent leadership communication and zero layoffs on closeout.',
    updatedAt: '2026-10-08T09:50:00.000Z',
  },
  {
    id: 'prj-corp-213',
    code: 'PRJ-213',
    name: 'Automated Omnichannel Warehouse & Fulfillment Center',
    type: 'Internal Project',
    leadManager: ENTERPRISE_EMPLOYEES[12].name,
    department: 'Logistics & Supply Chain',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 3300,
    currency: 'PKR',
    estimatedBudget: 51500000,
    actualSpend: 49200000,
    amountReceived: 51500000,
    amountInvested: 49200000,
    visualKey: 'fulfillment',
    summary:
      'Integrated barcode conveyor sorting, AS/RS pallet shuttles, and real-time WMS dispatch synchronization for 45,000 SKUs. Passed peak-volume stress testing at 18,000 parcels/hour.',
    workersView:
      'Warehouse pickers reported far less heavy lifting thanks to pallet shuttles and praised intuitive handheld scanner prompts during peak dispatch runs.',
    updatedAt: '2026-11-21T14:00:00.000Z',
  },
  {
    id: 'prj-corp-214',
    code: 'PRJ-214',
    name: 'Smart Canal & Hydro-Irrigation Gate Control Network',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[13].name,
    department: 'Energy & Infrastructure',
    status: 'Active',
    outcomeStatus: 'Active',
    budgetHours: 2600,
    currency: 'PKR',
    estimatedBudget: 42500000,
    actualSpend: 29400000,
    amountReceived: 42500000,
    amountInvested: 29400000,
    visualKey: 'hydro',
    summary:
      'Installed solar-powered ultrasonic flow meters and motorized sluice actuators across 34 agricultural feeder canals. SCADA telemetry calibration is active across Districts 1–3.',
    workersView:
      'Field hydrologists noted solar telemetry panels hold charge well in dust conditions and recommended tougher waterproof junction seals for District 4 floodgates.',
    updatedAt: '2026-12-09T11:25:00.000Z',
  },
  {
    id: 'prj-corp-215',
    code: 'PRJ-215',
    name: 'Metropolitan Transit Rail Signaling & Safety Upgrade',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[14].name,
    department: 'Engineering & Platform',
    status: 'Active',
    outcomeStatus: 'Active',
    budgetHours: 4500,
    currency: 'PKR',
    estimatedBudget: 89000000,
    actualSpend: 66200000,
    amountReceived: 89000000,
    amountInvested: 66200000,
    visualKey: 'rail',
    summary:
      'Upgraded 22 interlocking stations to CBTC digital signaling with redundant axle counters and automatic train protection. Night-window trackside integration testing is 75% finished.',
    workersView:
      'Signal engineers praised strict night-possession safety lockouts and pre-tested relay racks, noting tighter coordination with traction-power crews saved 2 hours nightly.',
    updatedAt: '2026-12-12T07:50:00.000Z',
  },
  {
    id: 'prj-corp-216',
    code: 'PRJ-216',
    name: 'Enterprise Document Digitization & Compliance Vault',
    type: 'Internal Project',
    leadManager: ENTERPRISE_EMPLOYEES[15].name,
    department: 'Human Resources',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 1650,
    currency: 'PKR',
    estimatedBudget: 21800000,
    actualSpend: 20400000,
    amountReceived: 21800000,
    amountInvested: 20400000,
    visualKey: 'ocr',
    summary:
      'Digitized and indexed 1.4 million employee contracts, vendor SLAs, and compliance certificates with encrypted SHA-256 audit trails. Passed internal governance and retention policy sign-off.',
    workersView:
      'HR & records coordinators said instant OCR search cut employee file retrieval from hours to seconds, making compliance audits much less stressful.',
    updatedAt: '2026-11-02T16:10:00.000Z',
  },
  {
    id: 'prj-corp-217',
    code: 'PRJ-217',
    name: 'Utility-Scale BESS Lithium Battery Microgrid Reserve',
    type: 'Vendor Program',
    leadManager: ENTERPRISE_EMPLOYEES[16].name,
    department: 'Energy & Infrastructure',
    status: 'Completed',
    outcomeStatus: 'Passed',
    budgetHours: 3600,
    currency: 'PKR',
    estimatedBudget: 78500000,
    actualSpend: 75800000,
    amountReceived: 78500000,
    amountInvested: 75800000,
    visualKey: 'battery',
    summary:
      'Delivered 40MWh containerized battery storage enclosures with liquid thermal regulation and sub-20ms frequency response. Passed UL-9540A thermal safety and peak-shaving acceptance trials.',
    workersView:
      'Commissioning electricians highlighted top-notch arc-flash PPE drills and clean BMS diagnostics, confirming containers stayed well within thermal margins.',
    updatedAt: '2026-11-27T13:40:00.000Z',
  },
  {
    id: 'prj-corp-218',
    code: 'PRJ-218',
    name: 'Legacy ERP Vendor Connector Deprecation Pilot',
    type: 'Vendor Program',
    leadManager: ENTERPRISE_EMPLOYEES[17].name,
    department: 'Finance & Procurement',
    status: 'On Hold',
    outcomeStatus: 'Dropped',
    budgetHours: 1400,
    currency: 'PKR',
    estimatedBudget: 24600000,
    actualSpend: 6150000,
    amountReceived: 24600000,
    amountInvested: 6150000,
    visualKey: 'cleanroom',
    summary:
      'Dropped after cleanroom vendor compliance audit revealed deprecated firmware dependencies and incompatible GMP validation logs. Team transitioned cleanly to the unified API gateway standard.',
    workersView:
      'Integration engineers strongly supported sunsetting the brittle legacy connector rather than patching workarounds, freeing sprint capacity for clean API tooling.',
    updatedAt: '2026-09-14T10:15:00.000Z',
  },
  {
    id: 'prj-corp-219',
    code: 'PRJ-219',
    name: 'Cross-Border Energy Pipeline Acoustic Integrity System',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[18].name,
    department: 'Security & Compliance',
    status: 'Active',
    outcomeStatus: 'Active',
    budgetHours: 3800,
    currency: 'PKR',
    estimatedBudget: 64500000,
    actualSpend: 46200000,
    amountReceived: 64500000,
    amountInvested: 46200000,
    visualKey: 'pipeline',
    summary:
      'Deployed distributed fiber-optic acoustic leak sensors across 310 km of high-pressure transmission corridor. Real-time pressure anomaly detection is active across Northern and Central stations.',
    workersView:
      'Corridor patrol crews report fewer false tamper alerts after baseline wind-noise filtering and requested portable tablet telemetry views for remote pump stations.',
    updatedAt: '2026-12-13T10:55:00.000Z',
  },
  {
    id: 'prj-corp-220',
    code: 'PRJ-220',
    name: 'Municipal Smart LED & Environmental Grid Modernization',
    type: 'Client Engagement',
    leadManager: ENTERPRISE_EMPLOYEES[19].name,
    department: 'Operations & QA',
    status: 'On Hold',
    outcomeStatus: 'Dropped',
    budgetHours: 2100,
    currency: 'PKR',
    estimatedBudget: 39800000,
    actualSpend: 10900000,
    amountReceived: 39800000,
    amountInvested: 10900000,
    visualKey: 'streetlight',
    summary:
      'Dropped following municipal budget reprioritization after completing District 1 photometric baseline survey and 180 pilot pole retrofits. Hardware stock was transferred to regional inventory.',
    workersView:
      'Field electricians noted the 180 pilot LED poles measurably brightened District 1 intersections and suggested retaining the photometric data for future city tenders.',
    updatedAt: '2026-10-03T15:35:00.000Z',
  },
];

export const CORPORATE_20_PROJECTS: CompanyProject[] = RAW_CORPORATE_20_PROJECTS.map(
  (proj, idx) => ({
    ...proj,
    workersView: proj.workersView || buildDefaultWorkersView(proj),
    workHistory: buildProjectWorkHistory(proj, idx),
  }),
);

export function mergeCorporateBaselineProjects(existing: CompanyProject[]): CompanyProject[] {
  const byCode = new Map<string, CompanyProject>();
  for (const p of existing) {
    byCode.set(p.code.trim().toUpperCase(), p);
  }

  const merged: CompanyProject[] = [];
  for (let i = 0; i < CORPORATE_20_PROJECTS.length; i++) {
    const baseline = CORPORATE_20_PROJECTS[i];
    const match = byCode.get(baseline.code.toUpperCase());
    if (match) {
      merged.push({
        ...baseline,
        ...match,
        amountReceived: match.amountReceived ?? match.estimatedBudget ?? baseline.amountReceived,
        amountInvested: match.amountInvested ?? match.actualSpend ?? baseline.amountInvested,
        summary: match.summary || baseline.summary,
        workersView: match.workersView || baseline.workersView,
        visualKey: match.visualKey || baseline.visualKey,
        workHistory:
          match.workHistory && match.workHistory.length > 0
            ? match.workHistory
            : baseline.workHistory,
        outcomeStatus:
          match.outcomeStatus ||
          (match.status === 'Completed'
            ? 'Passed'
            : match.status === 'On Hold'
              ? 'Dropped'
              : 'Active'),
      });
      byCode.delete(baseline.code.toUpperCase());
    } else {
      merged.push(baseline);
    }
  }

  let extraIdx = 20;
  for (const remaining of byCode.values()) {
    const resolvedOutcome =
      remaining.outcomeStatus ??
      (remaining.status === 'Completed'
        ? 'Passed'
        : remaining.status === 'On Hold'
          ? 'Dropped'
          : 'Active');
    const enrichedRemaining: CompanyProject = {
      ...remaining,
      amountReceived: remaining.amountReceived ?? remaining.estimatedBudget,
      amountInvested: remaining.amountInvested ?? remaining.actualSpend,
      outcomeStatus: resolvedOutcome,
    };
    merged.push({
      ...enrichedRemaining,
      workersView: enrichedRemaining.workersView || buildDefaultWorkersView(enrichedRemaining),
      workHistory:
        remaining.workHistory && remaining.workHistory.length > 0
          ? remaining.workHistory
          : buildProjectWorkHistory(enrichedRemaining, extraIdx),
    });
    extraIdx++;
  }

  return merged;
}
