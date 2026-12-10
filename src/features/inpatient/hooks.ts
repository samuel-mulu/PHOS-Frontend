"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { normalizeApiError } from "@/lib/api/errors";
import type { BedStatus } from "@/types/inpatient";
import {
  addInpatientCharge,
  addObservation,
  assignBed,
  cancelAdmission,
  completeDischarge,
  createBed,
  createWard,
  fetchAdmission,
  fetchAdmissions,
  fetchInpatientBill,
  fetchInpatientReport,
  fetchObservations,
  fetchOccupancy,
  fetchWards,
  orderAdmission,
  orderDischarge,
  revokeDischarge,
  setBedStatus,
  updateBed,
  updateWard,
  type DischargeOrderBody,
  type InpatientChargeBody,
  type ObservationBody,
  type OrderAdmissionBody,
} from "./api";
import { NURSE_LABEL_LOWER } from "@/lib/labels";

const BOARD_POLL_MS = 15_000;

function onError(e: unknown) {
  toast.error(normalizeApiError(e).message);
}

/** Anything that moves a bed, a stay or the bill. */
function invalidateInpatient(qc: QueryClient) {
  for (const key of [
    "wards",
    "occupancy",
    "admissions",
    "inpatient-bill",
    "encounters",
    "queues",
    "invoices",
    "patients",
    "reports",
  ])
    void qc.invalidateQueries({ queryKey: [key] });
}

// ---- queries

export function useWards(options?: { includeInactive?: boolean; poll?: boolean }) {
  return useQuery({
    queryKey: ["wards", { includeInactive: options?.includeInactive ?? false }],
    queryFn: () => fetchWards(options?.includeInactive),
    refetchInterval: options?.poll ? BOARD_POLL_MS : false,
  });
}

export function useOccupancy(poll = true) {
  return useQuery({
    queryKey: ["occupancy"],
    queryFn: fetchOccupancy,
    refetchInterval: poll ? BOARD_POLL_MS : false,
  });
}

export function useAdmissions(
  params?: { status?: string; wardId?: string; bedId?: string; patientId?: string },
  options?: { poll?: boolean; enabled?: boolean },
) {
  return useQuery({
    queryKey: ["admissions", "list", params ?? {}],
    queryFn: () => fetchAdmissions(params),
    refetchInterval: options?.poll ? BOARD_POLL_MS : false,
    enabled: options?.enabled ?? true,
  });
}

export function useAdmission(id: string | null) {
  return useQuery({
    queryKey: ["admissions", "detail", id],
    queryFn: () => fetchAdmission(id!),
    enabled: Boolean(id),
    refetchInterval: 30_000,
  });
}

export function useObservations(id: string | null) {
  return useQuery({
    queryKey: ["admissions", "observations", id],
    queryFn: () => fetchObservations(id!),
    enabled: Boolean(id),
  });
}

export function useInpatientBill(id: string | null) {
  return useQuery({
    queryKey: ["inpatient-bill", id],
    queryFn: () => fetchInpatientBill(id!),
    enabled: Boolean(id),
    refetchInterval: 30_000,
  });
}

export function useInpatientReport(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ["reports", "inpatient", from, to],
    queryFn: () => fetchInpatientReport(from, to),
    enabled,
  });
}

// ---- ward setup

export function useCreateWard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createWard,
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Ward added");
    },
    onError,
  });
}

export function useUpdateWard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Parameters<typeof updateWard>[1]) =>
      updateWard(id, body),
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Ward saved");
    },
    onError,
  });
}

export function useCreateBed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ wardId, code, notes }: { wardId: string; code: string; notes?: string }) =>
      createBed(wardId, { code, notes }),
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Bed added");
    },
    onError,
  });
}

export function useUpdateBed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Parameters<typeof updateBed>[1]) =>
      updateBed(id, body),
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Bed saved");
    },
    onError,
  });
}

export function useSetBedStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Exclude<BedStatus, "OCCUPIED"> }) =>
      setBedStatus(id, status),
    onSuccess: (_d, v) => {
      invalidateInpatient(qc);
      toast.success(v.status === "AVAILABLE" ? "Bed is ready" : "Bed updated");
    },
    onError,
  });
}

// ---- admission flow

export function useOrderAdmission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ encounterId, ...body }: { encounterId: string } & OrderAdmissionBody) =>
      orderAdmission(encounterId, body),
    onSuccess: () => {
      invalidateInpatient(qc);
      void qc.invalidateQueries({ queryKey: ["consultations"] });
      toast.success(`Admission ordered - ${NURSE_LABEL_LOWER} team notified to assign a bed`);
    },
    onError,
  });
}

export function useAssignBed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ admissionId, bedId }: { admissionId: string; bedId: string }) =>
      assignBed(admissionId, bedId),
    onSuccess: (a) => {
      invalidateInpatient(qc);
      toast.success(
        `Admitted to ${a.ward?.name ?? "ward"}, Bed ${a.bed?.code ?? ""}`,
      );
    },
    onError,
  });
}

export function useCancelAdmission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ admissionId, reason }: { admissionId: string; reason: string }) =>
      cancelAdmission(admissionId, reason),
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Admission cancelled - patient returned to the doctor");
    },
    onError,
  });
}

export function useAddObservation(admissionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ObservationBody) => addObservation(admissionId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admissions"] });
      toast.success("Vitals recorded");
    },
    onError,
  });
}

export function useAddInpatientCharge(admissionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: InpatientChargeBody) => addInpatientCharge(admissionId, body),
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Added to the bill");
    },
    onError,
  });
}

export function useOrderDischarge(admissionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: DischargeOrderBody) => orderDischarge(admissionId, body),
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Discharge ordered - cashier was notified to settle the bill");
    },
    onError,
  });
}

export function useRevokeDischarge(admissionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => revokeDischarge(admissionId),
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Discharge order revoked - patient stays admitted");
    },
    onError,
  });
}

export function useCompleteDischarge(admissionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => completeDischarge(admissionId),
    onSuccess: () => {
      invalidateInpatient(qc);
      toast.success("Patient discharged - bed sent for cleaning");
    },
    onError,
  });
}
