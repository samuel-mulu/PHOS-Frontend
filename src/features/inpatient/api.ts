import { api } from "@/lib/api/client";
import type {
  Admission,
  AdmissionDetail,
  BedStatus,
  DischargeType,
  InpatientBill,
  InpatientReport,
  Observation,
  Occupancy,
  Ward,
} from "@/types/inpatient";

// ---- wards & beds

export async function fetchWards(includeInactive = false) {
  const { data } = await api.get<Ward[]>("/wards", {
    params: includeInactive ? { includeInactive: "true" } : undefined,
  });
  return data;
}

export async function fetchOccupancy() {
  const { data } = await api.get<Occupancy>("/wards/occupancy");
  return data;
}

export async function createWard(body: {
  code: string;
  name: string;
  dailyRateCents: number;
}) {
  const { data } = await api.post<Ward>("/wards", body);
  return data;
}

export async function updateWard(
  id: string,
  body: Partial<{ code: string; name: string; dailyRateCents: number; active: boolean }>,
) {
  const { data } = await api.patch<Ward>(`/wards/${id}`, body);
  return data;
}

export async function createBed(wardId: string, body: { code: string; notes?: string }) {
  const { data } = await api.post(`/wards/${wardId}/beds`, body);
  return data;
}

export async function updateBed(
  id: string,
  body: Partial<{ code: string; notes: string; active: boolean }>,
) {
  const { data } = await api.patch(`/beds/${id}`, body);
  return data;
}

export async function setBedStatus(
  id: string,
  status: Exclude<BedStatus, "OCCUPIED">,
) {
  const { data } = await api.patch(`/beds/${id}/status`, { status });
  return data;
}

// ---- admissions

export type OrderAdmissionBody = {
  admitReason: string;
  admittingDiagnosis?: string;
  requestedWardId?: string;
};

export async function orderAdmission(encounterId: string, body: OrderAdmissionBody) {
  const { data } = await api.post<AdmissionDetail>(
    `/encounters/${encounterId}/admission`,
    body,
  );
  return data;
}

export async function fetchAdmissions(params?: {
  status?: string;
  wardId?: string;
  bedId?: string;
  patientId?: string;
}) {
  const { data } = await api.get<Admission[]>("/admissions", { params });
  return data;
}

export async function fetchAdmission(id: string) {
  const { data } = await api.get<AdmissionDetail>(`/admissions/${id}`);
  return data;
}

export async function assignBed(id: string, bedId: string) {
  const { data } = await api.post<AdmissionDetail>(
    `/admissions/${id}/assign-bed`,
    { bedId },
  );
  return data;
}

export async function cancelAdmission(id: string, reason: string) {
  const { data } = await api.post<AdmissionDetail>(`/admissions/${id}/cancel`, {
    reason,
  });
  return data;
}

export type ObservationBody = Partial<{
  temperatureC: number;
  pulse: number;
  respiratoryRate: number;
  bpSystolic: number;
  bpDiastolic: number;
  spo2: number;
  painScore: number;
  intakeMl: number;
  outputMl: number;
  note: string;
}>;

export async function fetchObservations(id: string) {
  const { data } = await api.get<Observation[]>(`/admissions/${id}/observations`);
  return data;
}

export async function addObservation(id: string, body: ObservationBody) {
  const { data } = await api.post<Observation>(
    `/admissions/${id}/observations`,
    body,
  );
  return data;
}

export async function fetchInpatientBill(id: string) {
  const { data } = await api.get<InpatientBill>(`/admissions/${id}/bill`);
  return data;
}

export type InpatientChargeBody =
  | { serviceId: string; quantity?: number }
  | { description: string; unitPriceCents: number; quantity?: number };

export async function addInpatientCharge(id: string, body: InpatientChargeBody) {
  const { data } = await api.post<InpatientBill>(`/admissions/${id}/charges`, body);
  return data;
}

export type DischargeOrderBody = {
  dischargeType: DischargeType;
  dischargeDiagnosis: string;
  dischargeSummary: string;
  conditionAtDischarge?: string;
  dischargeInstructions?: string;
  followUpPlan?: string;
};

export async function orderDischarge(id: string, body: DischargeOrderBody) {
  const { data } = await api.post<AdmissionDetail>(
    `/admissions/${id}/discharge-order`,
    body,
  );
  return data;
}

export async function revokeDischarge(id: string) {
  const { data } = await api.post<AdmissionDetail>(
    `/admissions/${id}/discharge-order/revoke`,
  );
  return data;
}

export async function completeDischarge(id: string) {
  const { data } = await api.post<AdmissionDetail>(`/admissions/${id}/discharge`);
  return data;
}

export async function fetchInpatientReport(from: string, to: string) {
  const { data } = await api.get<InpatientReport>("/reports/inpatient", {
    params: { from, to },
  });
  return data;
}
