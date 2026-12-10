"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { normalizeApiError } from "@/lib/api/errors";
import { isAxiosError } from "axios";
import {
  closeEncounter,
  createEncounter,
  fetchEncounter,
  fetchEncounters,
  requestBilling,
  requestNurse,
  requestPayment,
  returnFromNurse,
  routeEncounter,
  type CreateEncounterInput,
  type PaymentRequestInput,
} from "./api";
import { NURSE_LABEL_LOWER } from "@/lib/labels";

export function useEncounter(id: string) {
  return useQuery({
    queryKey: ["encounters", id],
    queryFn: () => fetchEncounter(id),
    enabled: Boolean(id),
  });
}

export function useEncounters(params?: {
  status?: string;
  patientId?: string;
  assignedDoctorId?: string;
  open?: boolean;
  completedToday?: boolean;
}) {
  return useQuery({
    queryKey: [
      "encounters",
      "list",
      params?.status ?? "all",
      params?.patientId ?? "",
      params?.assignedDoctorId ?? "",
      params?.open ? "open" : "any",
      params?.completedToday ? "completedToday" : "",
    ],
    queryFn: () => fetchEncounters(params),
    refetchInterval:
      params?.open ||
      params?.status === "WAITING_REVIEW" ||
      params?.completedToday
        ? 8_000
        : 20_000,
  });
}

export function useRequestBilling(encounterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => requestBilling(encounterId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["queues"] });
      void queryClient.invalidateQueries({
        queryKey: ["encounters", encounterId],
      });
      toast.success("Patient sent to cashier");
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  });
}

export function usePaymentRequest(encounterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentRequestInput) =>
      requestPayment(encounterId, input),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["queues"] });
      void queryClient.invalidateQueries({ queryKey: ["billing"] });
      void queryClient.invalidateQueries({ queryKey: ["invoices"] });
      void queryClient.invalidateQueries({
        queryKey: ["encounters", encounterId],
      });
      const destLabels: Record<string, string> = {
        DOCTOR: "doctor",
        LAB: "lab",
        PHARMACY: "pharmacy",
        TRIAGE: "triage",
      };
      const dest = destLabels[vars.returnStation] ?? vars.returnStation;
      toast.success(`Sent to cashier - returns to ${dest} after pay`);
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  });
}

export function useRouteEncounter(encounterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      station: "TRIAGE" | "DOCTOR" | "LAB" | "PHARMACY" | "CASHIER",
    ) => routeEncounter(encounterId, station),
    onSuccess: (_data, station) => {
      void queryClient.invalidateQueries({ queryKey: ["queues"] });
      void queryClient.invalidateQueries({
        queryKey: ["encounters", encounterId],
      });
      const labels: Record<string, string> = {
        TRIAGE: "triage",
        DOCTOR: "doctor",
        LAB: "lab",
        PHARMACY: "pharmacy",
        CASHIER: "cashier",
      };
      toast.success(`Patient sent to ${labels[station] ?? station}`);
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  });
}

export function useRequestNurse(encounterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notes: string) => requestNurse(encounterId, notes),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["queues"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({
        queryKey: ["encounters", encounterId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["clinical-messages", "encounter", encounterId],
      });
      toast.success(`Patient sent to ${NURSE_LABEL_LOWER} / triage`);
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  });
}

export function useReturnFromNurse(encounterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notes?: string) => returnFromNurse(encounterId, notes),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["queues"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({
        queryKey: ["encounters", encounterId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["clinical-messages", "encounter", encounterId],
      });
      toast.success("Patient returned to doctor");
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  });
}

export function useCloseEncounter(encounterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => closeEncounter(encounterId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["queues"] });
      void queryClient.invalidateQueries({
        queryKey: ["encounters", encounterId],
      });
      void queryClient.invalidateQueries({ queryKey: ["encounters", "list"] });
      toast.success("Visit closed — front desk can start a new return");
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  });
}

export function useCreateEncounter() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEncounterInput) => createEncounter(input),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["queues"] });
      const dest =
        variables.initialStation === "TRIAGE" ? "triage" : "doctor";
      toast.success(`Visit started - patient sent to ${dest}`);
    },
    onError: (error) => {
      if (isAxiosError(error) && error.response?.status === 409) {
        const body = error.response.data?.details as {
          message?: string | string[];
        };
        const msg = Array.isArray(body?.message)
          ? body.message.join(" ")
          : body?.message;
        toast.error(
          msg ??
            "Patient already has an incomplete visit. Ask the doctor to complete it before starting a return.",
        );
        return;
      }
      toast.error(normalizeApiError(error).message);
    },
  });
}
