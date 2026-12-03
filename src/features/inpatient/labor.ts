"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import { normalizeApiError } from "@/lib/api/errors";
import type { LaborAdmission, LaborMonitoringEntry } from "@/features/maternal/types";

/**
 * Labor follow-up chart (paper "Labor follow up chart") on the ward.
 * Same endpoints and query keys as the doctor's maternal panel, so both views
 * always show the same labor record.
 */

export type LaborHeaderBody = {
  gaWeeks?: number;
  hemoglobinGdl?: number;
  diagnosis?: string;
  admittedAt?: string;
};

export type ObstetricHeaderBody = {
  gravidity?: number;
  term?: number;
  abortion?: number;
  bloodGroupRh?: string;
  lmp?: string | null;
  lmpStatus?: "KNOWN" | "UNKNOWN";
};

export type LaborRowBody = {
  recordedAt: string;
  systolic?: number;
  diastolic?: number;
  respiratoryRate?: number;
  temperatureC?: number;
  pulseRate?: number;
  cervicalDilatationCm?: number;
  cervicalEffacementPct?: number;
  station?: string;
  contractionsPer10Min?: number;
  contractionDurationSec?: number;
  fetalHeartRate?: number;
  membraneLiquorNote?: string;
  remark?: string;
};

function invalidate(qc: ReturnType<typeof useQueryClient>, encounterId: string, patientId: string) {
  void qc.invalidateQueries({ queryKey: ["labor", encounterId] });
  void qc.invalidateQueries({ queryKey: ["maternal", patientId] });
  void qc.invalidateQueries({ queryKey: ["patients", patientId, "chart"] });
}

/** Save the chart header: labor fields + obstetric history (G/P/A, LNMP, BG). */
export function useSaveLaborHeader(encounterId: string, patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { labor: LaborHeaderBody; obstetric: ObstetricHeaderBody | null }) => {
      const { data } = await api.put<LaborAdmission>(`/encounters/${encounterId}/labor`, body.labor);
      if (body.obstetric && Object.keys(body.obstetric).length > 0)
        await api.put(`/patients/${patientId}/obstetric-history`, body.obstetric);
      return data;
    },
    onSuccess: () => {
      invalidate(qc, encounterId, patientId);
      toast.success("Labor chart saved");
    },
    onError: (e) => toast.error(normalizeApiError(e).message),
  });
}

export function useAddLaborRow(encounterId: string, patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: LaborRowBody) => {
      const { data } = await api.post<LaborMonitoringEntry>(
        `/encounters/${encounterId}/labor/monitoring`,
        body,
      );
      return data;
    },
    onSuccess: () => {
      invalidate(qc, encounterId, patientId);
      toast.success("Row added to the labor chart");
    },
    onError: (e) => toast.error(normalizeApiError(e).message),
  });
}

/** "2/10/30" style: contractions per 10 min / duration seconds. */
export function formatContractions(e: Pick<LaborMonitoringEntry, "contractionsPer10Min" | "contractionDurationSec">) {
  if (e.contractionsPer10Min == null && e.contractionDurationSec == null) return "";
  return `${e.contractionsPer10Min ?? "-"}/10${e.contractionDurationSec != null ? `/${e.contractionDurationSec}"` : ""}`;
}
