import { Role, type Role as RoleType } from "@/types/role";

const DESK_BILLING: RoleType[] = [
  Role.CEO,
  Role.ADMIN,
  Role.CASHIER,
  Role.RECEPTIONIST,
  Role.FRONT_DESK,
];

const DESK_PAYMENT: RoleType[] = [
  Role.CEO,
  Role.ADMIN,
  Role.CASHIER,
  Role.RECEPTIONIST,
  Role.FRONT_DESK,
];

export function canRegisterPatient(role: RoleType): boolean {
  return (
    role === Role.CEO ||
    role === Role.ADMIN ||
    role === Role.RECEPTIONIST ||
    role === Role.FRONT_DESK
  );
}

/** Same desk roles as register - PATCH /patients/:id. */
export function canEditPatient(role: RoleType): boolean {
  return canRegisterPatient(role);
}

/** Soft-delete patient - DELETE /patients/:id (Admin/CEO). */
export function canDeletePatient(role: RoleType): boolean {
  return role === Role.CEO || role === Role.ADMIN;
}

export function canCreateInvoice(role: RoleType): boolean {
  return DESK_BILLING.includes(role);
}

export function canIssueInvoice(role: RoleType): boolean {
  return DESK_PAYMENT.includes(role);
}

export function canTakePayment(role: RoleType): boolean {
  return DESK_PAYMENT.includes(role);
}

// ---- Inpatient (mirrors backend @Roles; ADMIN and CEO always pass) ----

function elevated(role: RoleType): boolean {
  return role === Role.CEO || role === Role.ADMIN;
}

/** Doctor orders admission / discharge. */
export function canOrderAdmission(role: RoleType): boolean {
  return elevated(role) || role === Role.DOCTOR;
}

export const canOrderDischarge = canOrderAdmission;

/** Assign a bed, mark a cleaned bed ready. */
export function canAssignBed(role: RoleType): boolean {
  return (
    elevated(role) ||
    role === Role.NURSE ||
    role === Role.FRONT_DESK ||
    role === Role.RECEPTIONIST
  );
}

/** Vitals rounds and cancelling a pending admission. */
export function canRecordInpatientCare(role: RoleType): boolean {
  return elevated(role) || role === Role.DOCTOR || role === Role.NURSE;
}

/** Add a service to the running inpatient bill. */
export function canAddInpatientCharge(role: RoleType): boolean {
  return (
    canRecordInpatientCare(role) ||
    DESK_BILLING.includes(role)
  );
}

/** Final step: patient leaves once the bill is settled. */
export function canCompleteDischarge(role: RoleType): boolean {
  return (
    elevated(role) ||
    role === Role.NURSE ||
    role === Role.CASHIER ||
    role === Role.FRONT_DESK ||
    role === Role.RECEPTIONIST
  );
}

/** Ward / bed setup (Administration). */
export function canManageWards(role: RoleType): boolean {
  return elevated(role) || role === Role.IT_ADMIN;
}

/** Inpatient report (finance). */
export function canViewInpatientReport(role: RoleType): boolean {
  return (
    elevated(role) ||
    role === Role.REPORTING_OFFICER ||
    role === Role.CASHIER
  );
}
