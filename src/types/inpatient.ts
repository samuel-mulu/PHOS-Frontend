import type { InvoiceAdjustment, InvoiceItem } from "@/features/billing/api";
import type { InvoiceItemType } from "@/types/finance";
import type { Sex } from "@/types/patient";

export const BedStatus = {
  AVAILABLE: "AVAILABLE",
  OCCUPIED: "OCCUPIED",
  CLEANING: "CLEANING",
  MAINTENANCE: "MAINTENANCE",
} as const;
export type BedStatus = (typeof BedStatus)[keyof typeof BedStatus];

export const AdmissionStatus = {
  PENDING_BED: "PENDING_BED",
  ADMITTED: "ADMITTED",
  DISCHARGE_PENDING: "DISCHARGE_PENDING",
  DISCHARGED: "DISCHARGED",
  CANCELLED: "CANCELLED",
} as const;
export type AdmissionStatus =
  (typeof AdmissionStatus)[keyof typeof AdmissionStatus];

export const DischargeType = {
  HOME: "HOME",
  REFERRED: "REFERRED",
  AGAINST_ADVICE: "AGAINST_ADVICE",
  DIED: "DIED",
  ABSCONDED: "ABSCONDED",
} as const;
export type DischargeType = (typeof DischargeType)[keyof typeof DischargeType];

export const DISCHARGE_TYPE_LABEL: Record<DischargeType, string> = {
  HOME: "Home (improved)",
  REFERRED: "Referred to another facility",
  AGAINST_ADVICE: "Left against medical advice",
  DIED: "Died",
  ABSCONDED: "Absconded",
};

export type UserRef = { id: string; firstName: string; lastName: string };

export type InpatientPatient = {
  id: string;
  patientNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  sex: Sex;
  dateOfBirth: string | null;
  phone?: string | null;
  allergies?: string | null;
};

export type InvoiceMoneyLite = {
  id: string;
  invoiceNumber: string;
  status: string;
  totalCents: number;
  paidCents: number;
  waivedCents: number;
  deferredCents: number;
};

export type BillSnapshot = {
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  dueNowCents: number;
};

export type Admission = {
  id: string;
  admissionNumber: string;
  encounterId: string;
  patientId: string;
  status: AdmissionStatus;
  orderedAt: string;
  admitReason: string;
  admittingDiagnosis: string | null;
  admittedAt: string | null;
  dischargeOrderedAt: string | null;
  dischargeType: DischargeType | null;
  dischargeDiagnosis: string | null;
  dischargeSummary: string | null;
  conditionAtDischarge: string | null;
  dischargeInstructions: string | null;
  followUpPlan: string | null;
  dischargedAt: string | null;
  cancelReason: string | null;
  patient: InpatientPatient;
  ward: { id: string; code: string; name: string; dailyRateCents: number } | null;
  requestedWard: { id: string; code: string; name: string } | null;
  bed: { id: string; code: string; status: BedStatus } | null;
  attendingDoctor: UserRef;
  orderedBy: UserRef;
  encounter: {
    id: string;
    encounterNumber: string;
    visitNumber: number;
    status: string;
    invoice: InvoiceMoneyLite | null;
  };
  lengthOfStayDays: number;
  bill: BillSnapshot;
};

export type Observation = {
  id: string;
  admissionId: string;
  recordedAt: string;
  temperatureC: string | number | null;
  pulse: number | null;
  respiratoryRate: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  spo2: number | null;
  painScore: number | null;
  intakeMl: number | null;
  outputMl: number | null;
  note: string | null;
  recordedBy: UserRef;
};

export type AdmissionDetail = Admission & {
  admittedBy: UserRef | null;
  dischargeOrderedBy: UserRef | null;
  dischargedBy: UserRef | null;
  encounter: Admission["encounter"] & {
    startedAt: string;
    department: { id: string; name: string } | null;
    consultation: {
      id: string;
      status: string;
      chiefComplaint: string | null;
      assessment: string | null;
      plan: string | null;
      diagnoses: Array<{
        id: string;
        label: string;
        code: string | null;
        type: string;
        isPrimary: boolean;
      }>;
    } | null;
  };
  latestObservation: Observation | null;
};

export type InpatientBill = {
  admissionId: string;
  status: AdmissionStatus;
  invoice:
    | (InvoiceMoneyLite & {
        subtotalCents: number;
        discountCents: number;
        issuedAt: string | null;
        items: InvoiceItem[];
        payments: Array<{
          id: string;
          paymentNumber: string;
          amountCents: number;
          refundedCents: number;
          method: string;
          status: string;
          createdAt: string;
          recordedBy?: UserRef | null;
        }>;
        adjustments: InvoiceAdjustment[];
      })
    | null;
  summary: BillSnapshot & {
    waivedCents: number;
    deferredCents: number;
    discountCents: number;
    bedDays: number;
    bedChargesCents: number;
    byType: Array<{
      type: InvoiceItemType;
      count: number;
      quantity: number;
      totalCents: number;
    }>;
  };
  lengthOfStayDays: number;
};

export type BoardAdmission = {
  id: string;
  admissionNumber: string;
  status: AdmissionStatus;
  admittedAt: string | null;
  dischargeOrderedAt: string | null;
  patient: InpatientPatient;
  encounter: {
    invoice: {
      totalCents: number;
      paidCents: number;
      waivedCents: number;
      deferredCents: number;
    } | null;
  };
};

export type Bed = {
  id: string;
  wardId: string;
  code: string;
  status: BedStatus;
  active: boolean;
  notes: string | null;
  admissions: BoardAdmission[];
  /** Patients this bed has served (every stay that got this bed). */
  _count?: { admissions: number };
};

export type Ward = {
  id: string;
  code: string;
  name: string;
  dailyRateCents: number;
  active: boolean;
  beds: Bed[];
};

export type OccupancyCounts = {
  total: number;
  AVAILABLE: number;
  OCCUPIED: number;
  CLEANING: number;
  MAINTENANCE: number;
};

export type Occupancy = {
  totals: OccupancyCounts;
  wards: Array<OccupancyCounts & { id: string; code: string; name: string }>;
};

export type InpatientReport = {
  period: { from: string; to: string };
  totals: {
    admissions: number;
    discharges: number;
    deaths: number;
    currentlyAdmitted: number;
    averageLengthOfStayDays: number;
    beds: number;
    occupiedBedDays: number;
    occupancyPercent: number;
    billedCents: number;
    collectedCents: number;
    outstandingCents: number;
    payLaterCents: number;
    waivedCents: number;
    bySex: {
      admitted: { M: number; F: number };
      discharged: { M: number; F: number };
    };
    byDischargeType: Array<{ type: DischargeType; count: number }>;
    billedByType: Array<{ type: InvoiceItemType; totalCents: number }>;
  };
  rows: Array<{
    admissionId: string;
    admissionNumber: string;
    status: AdmissionStatus;
    patient: InpatientPatient;
    ward: { id: string; code: string; name: string } | null;
    bedCode: string | null;
    doctor: { firstName: string; lastName: string };
    admittedAt: string;
    dischargedAt: string | null;
    dischargeType: DischargeType | null;
    lengthOfStayDays: number;
    invoiceNumber: string | null;
    totalCents: number;
    paidCents: number;
    paidInPeriodCents: number;
    waivedCents: number;
    balanceCents: number;
  }>;
};

/** Patient chart: open stay, shown on every station. */
export type ActiveAdmission = {
  id: string;
  admissionNumber: string;
  status: AdmissionStatus;
  admittedAt: string | null;
  encounterId: string;
  ward: { id: string; name: string } | null;
  bed: { id: string; code: string } | null;
};
