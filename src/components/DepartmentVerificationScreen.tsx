import { AlertCircle, ArrowLeft, BadgeCheck, Building2, ChevronDown, Lock } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CompanyBrandingConfig, Department, TeamMember } from '../types/nexops';
import { isSuperAdminEmail, isSuperAdminEmployeeId } from '../utils/storage';
import { NexOpsLogo } from './NexOpsLogo';

interface DepartmentVerificationScreenProps {
  branding: CompanyBrandingConfig;
  userEmail?: string;
  initialDepartment?: Department;
  assignedEmployeeId?: string;
  teamMembers?: TeamMember[];
  onContinue: (payload: { department: Department; employeeId: string }) => Promise<void>;
  onBackToLogin: () => Promise<void> | void;
}

export function DepartmentVerificationScreen({
  branding,
  userEmail,
  initialDepartment,
  assignedEmployeeId,
  teamMembers = [],
  onContinue,
  onBackToLogin,
}: DepartmentVerificationScreenProps) {
  const isSuperAdmin = isSuperAdminEmail(userEmail);

  const departmentOptions = useMemo(() => {
    const base =
      branding.departments.length > 0
        ? [...branding.departments]
        : ['Engineering', 'Operations', 'QA', 'Admin', 'Finance'];
    const cleanInit = initialDepartment?.trim();
    if (cleanInit && !base.includes(cleanInit)) {
      base.unshift(cleanInit);
    }
    return base;
  }, [branding.departments, initialDepartment]);

  const assignedDepartment = useMemo(() => {
    const cleanInit = initialDepartment?.trim();
    if (cleanInit) return cleanInit;
    return departmentOptions[0] ?? 'Operations';
  }, [initialDepartment, departmentOptions]);

  const [department, setDepartment] = useState<Department>(assignedDepartment);
  const [employeeId, setEmployeeId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) {
      setDepartment(assignedDepartment);
    } else if (initialDepartment?.trim()) {
      setDepartment(initialDepartment.trim());
    }
  }, [isSuperAdmin, assignedDepartment, initialDepartment]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanDept = isSuperAdmin ? department.trim() : assignedDepartment;
    const rawEmpId = employeeId.trim();
    const cleanEmpId = isSuperAdminEmployeeId(rawEmpId)
      ? 'Employee 1'
      : rawEmpId.toUpperCase();
    if (!cleanDept) {
      setError('Please select your Department.');
      return;
    }
    if (!rawEmpId) {
      setError('Please enter your Employee ID (e.g., EMP-001).');
      return;
    }

    if (isSuperAdminEmployeeId(cleanEmpId) && !isSuperAdmin) {
      setError('Employee 1 is reserved exclusively for the Super Admin.');
      return;
    }

    const cleanUserEmail = (userEmail ?? '').trim().toLowerCase();
    const ownedByOther = teamMembers.some(
      (m) =>
        m.email.trim().toLowerCase() !== cleanUserEmail &&
        m.employeeId.trim().toUpperCase() === cleanEmpId.toUpperCase(),
    );
    const expectedEmpId = isSuperAdmin
      ? 'EMPLOYEE 1'
      : (assignedEmployeeId ?? '').trim().toUpperCase();
    if (ownedByOther || (expectedEmpId && cleanEmpId.toUpperCase() !== expectedEmpId)) {
      setError(
        isSuperAdmin
          ? 'Super Admin verification requires your assigned Employee ID (Employee 1).'
          : 'This Employee ID does not match your account or is assigned to another employee. Please enter your own valid Employee ID.',
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onContinue({
        department: cleanDept,
        employeeId: cleanEmpId,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify Department and Employee ID.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBack = async () => {
    setSigningOut(true);
    try {
      await onBackToLogin();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col justify-center bg-white px-6 py-12 text-[#0F172A]">
      <div className="mx-auto w-full max-w-[380px]">
        <NexOpsLogo
          size={52}
          showWordmark
          layout="stacked"
          surface="light"
          title={branding.companyName}
          tagline={branding.tagline}
          wordmarkClassName="mt-5 font-sans text-[28px] font-bold tracking-tight text-[#0F172A]"
          taglineClassName="mt-1 font-sans text-sm font-normal text-slate-500"
        />

        {/* Step 2: Flat Department & Employee ID Workspace Setup */}
        <div className="mt-8">
          {userEmail && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
              <span className="text-slate-600">Verified session</span>
              <span className="truncate font-semibold text-[#0F172A]">
                {userEmail}
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="step2-department"
                  className="block text-xs font-bold text-[#0F172A]"
                >
                  Department
                </label>
                {!isSuperAdmin && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    <span>Assigned by Super Admin</span>
                  </span>
                )}
              </div>
              <div className="relative mt-1.5">
                <Building2
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                {isSuperAdmin ? (
                  <>
                    <select
                      id="step2-department"
                      required
                      value={department}
                      onChange={(e) => {
                        setDepartment(e.target.value);
                        if (error) setError(null);
                      }}
                      className="h-11 w-full appearance-none rounded-lg border border-slate-200 bg-white pr-9 pl-9 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                    >
                      {departmentOptions.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <input
                    id="step2-department"
                    type="text"
                    readOnly
                    aria-readonly="true"
                    value={assignedDepartment}
                    className="h-11 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-9 text-sm font-medium text-slate-700 focus:outline-none"
                  />
                )}
                {!isSuperAdmin && (
                  <Lock
                    className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="step2-employee-id"
                className="block text-xs font-bold text-[#0F172A]"
              >
                Employee ID
              </label>
              <div className="relative mt-1.5">
                <BadgeCheck
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="step2-employee-id"
                  type="text"
                  required
                  autoComplete="off"
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter your assigned Employee ID"
                  className="h-11 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || signingOut}
              className="flex h-11 w-full items-center justify-center rounded-lg bg-[#0F172A] px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? 'Verifying...' : 'Continue to Workspace'}
            </button>
          </form>

          <div className="mt-5 text-center">
            <button
              type="button"
              disabled={submitting || signingOut}
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-[#0F172A] disabled:opacity-60"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{signingOut ? 'Signing Out...' : 'Back to Login'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
