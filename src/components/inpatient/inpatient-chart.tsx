"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { ClinicalNotesThread } from "@/components/shared/clinical-notes-thread";
import { PatientIdentityBar } from "@/components/shared/patient-identity-bar";
import { ErrorState, WorkspacePageSkeleton } from "@/components/shared/state-blocks";
import { admissionStatusBadge } from "@/components/shared/status-badge";
import { useCurrentUser } from "@/features/auth/hooks";
import { useAdmission } from "@/features/inpatient/hooks";
import { formatCents } from "@/lib/format/money";
import {
  canAddInpatientCharge,
  canCompleteDischarge,
  canOrderDischarge,
  canRecordInpatientCare,
  canTakePayment,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { AdmissionDetail } from "@/types/inpatient";
import { Role } from "@/types/role";
import { InpatientBillPanel } from "./inpatient-bill-panel";
import { InpatientDischargePanel } from "./inpatient-discharge-panel";
import { InpatientLaborChartPanel } from "./inpatient-labor-chart-panel";
import { InpatientVitalsPanel } from "./inpatient-vitals-panel";
import { formatDate, useCalendarSystem } from "@/lib/format/date";
import { NURSE_LABEL_LOWER } from "@/lib/labels";

type Tab = "overview" | "vitals" | "labor" | "notes" | "bill" | "discharge";

/** Ward chart for one stay: the whole inpatient workflow in one place. */
export function InpatientChart({ admissionId }: { admissionId: string }) {
  useCalendarSystem();
  const admission = useAdmission(admissionId);
  const { data: user } = useCurrentUser();
  const role = user?.role;
  const isCashierSide = role === Role.CASHIER;
  const [tab, setTab] = useState<Tab | null>(null);

  if (admission.isLoading) return <WorkspacePageSkeleton />;
  if (admission.isError || !admission.data)
    return (
      <ErrorState
        message="Admission not found."
        onRetry={() => void admission.refetch()}
      />
    );

  const a = admission.data;
  const active = tab ?? (isCashierSide ? "bill" : a.status === "DISCHARGE_PENDING" ? "discharge" : "overview");
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "vitals", label: "Vitals" },
    // Paper "Labor follow up chart" - mothers only.
    ...(a.patient.sex === "FEMALE" ? [{ id: "labor" as const, label: "Labor chart" }] : []),
    { id: "notes", label: "Notes" },
    { id: "bill", label: `Bill (${formatCents(a.bill.balanceCents)})` },
    { id: "discharge", label: "Discharge" },
  ];
  const mayCare = role != null && canRecordInpatientCare(role);

  return (
    <div className="space-y-4">
      <PatientIdentityBar
        patient={{ ...a.patient, phone: a.patient.phone ?? null, allergies: a.patient.allergies ?? null }}
        encounterNumber={a.encounter.encounterNumber}
        visitNumber={a.encounter.visitNumber}
        encounterStatus={a.encounter.status}
        assignedDoctor={a.attendingDoctor}
      />
      <div className="grid gap-4 lg:grid-cols-12">
        <aside className="space-y-3 lg:col-span-3">
          <Card className="space-y-2 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{a.admissionNumber}</span>
              {admissionStatusBadge(a.status)}
            </div>
            <Info label="Ward / bed" value={a.ward ? `${a.ward.name} / Bed ${a.bed?.code ?? "-"}` : "Waiting for bed"} />
            <Info label="Admitted" value={a.admittedAt ? formatDate(new Date(a.admittedAt), "dd MMM yyyy HH:mm") : "-"} />
            <Info label="Length of stay" value={a.admittedAt ? `${a.lengthOfStayDays} day(s)` : "-"} />
            <Info label="Attending" value={`Dr. ${a.attendingDoctor.firstName} ${a.attendingDoctor.lastName}`} />
            <Info label="Daily bed rate" value={a.ward ? formatCents(a.ward.dailyRateCents) : "-"} />
          </Card>
          <Card className="space-y-1 p-4 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Running bill</p>
            <Info label="Total" value={formatCents(a.bill.totalCents)} />
            <Info label="Paid" value={formatCents(a.bill.paidCents)} />
            <Info label="Balance" value={formatCents(a.bill.balanceCents)} strong />
          </Card>
        </aside>
        <main className="space-y-4 lg:col-span-9">
          <nav className="flex flex-wrap gap-1 border-b border-border">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "-mb-px border-b-2 px-4 py-2 text-sm font-medium",
                  active === t.id
                    ? "border-teal-700 text-foreground"
                    : "border-transparent text-muted hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </nav>
          {active === "overview" ? <Overview admission={a} /> : null}
          {active === "vitals" ? (
            <InpatientVitalsPanel
              admissionId={a.id}
              canRecord={mayCare && (a.status === "ADMITTED" || a.status === "DISCHARGE_PENDING")}
            />
          ) : null}
          {active === "labor" ? (
            <InpatientLaborChartPanel admission={a} canRecord={mayCare} />
          ) : null}
          {active === "notes" ? (
            <ClinicalNotesThread
              encounterId={a.encounterId}
              title={`Ward notes (${NURSE_LABEL_LOWER} ↔ doctor)`}
              readOnly={!mayCare || a.status === "DISCHARGED"}
            />
          ) : null}
          {active === "bill" ? (
            <InpatientBillPanel
              admission={a}
              canAddCharge={role != null && canAddInpatientCharge(role)}
              canTakePayment={role != null && canTakePayment(role)}
            />
          ) : null}
          {active === "discharge" ? (
            <InpatientDischargePanel
              admission={a}
              canOrder={role != null && canOrderDischarge(role)}
              canComplete={role != null && canCompleteDischarge(role)}
              canTakePayment={role != null && canTakePayment(role)}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}

function Info({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted">{label}</span>
      <span className={cn("text-right", strong && "font-semibold")}>{value}</span>
    </div>
  );
}

function Overview({ admission: a }: { admission: AdmissionDetail }) {
  const o = a.latestObservation;
  const dx = a.encounter.consultation?.diagnoses ?? [];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="space-y-2 p-4 text-sm">
        <h3 className="font-semibold">Admission</h3>
        <Info label="Reason" value={a.admitReason} />
        {a.admittingDiagnosis ? <Info label="Admitting diagnosis" value={a.admittingDiagnosis} /> : null}
        {dx.length ? (
          <Info label="Consultation diagnoses" value={dx.map((d) => d.label).join("; ")} />
        ) : null}
        <Info
          label="Ordered"
          value={`${formatDate(new Date(a.orderedAt), "dd MMM HH:mm")} · Dr. ${a.orderedBy.firstName} ${a.orderedBy.lastName}`}
        />
        {a.admittedBy ? (
          <Info label="Bed assigned by" value={`${a.admittedBy.firstName} ${a.admittedBy.lastName}`} />
        ) : null}
        {a.encounter.consultation?.plan ? (
          <div>
            <p className="text-muted">Plan</p>
            <p className="whitespace-pre-wrap">{a.encounter.consultation.plan}</p>
          </div>
        ) : null}
      </Card>
      <Card className="space-y-2 p-4 text-sm">
        <h3 className="font-semibold">Latest vitals</h3>
        {o ? (
          <>
            <p className="text-xs text-muted">
              {formatDate(new Date(o.recordedAt), "dd MMM HH:mm")} · {o.recordedBy.firstName} {o.recordedBy.lastName}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Vital label="Temp" value={o.temperatureC != null ? `${o.temperatureC}°C` : "-"} alert={Number(o.temperatureC) >= 38} />
              <Vital label="Pulse" value={o.pulse ?? "-"} />
              <Vital label="RR" value={o.respiratoryRate ?? "-"} />
              <Vital label="BP" value={o.bpSystolic != null ? `${o.bpSystolic}/${o.bpDiastolic ?? "?"}` : "-"} />
              <Vital label="SpO₂" value={o.spo2 != null ? `${o.spo2}%` : "-"} alert={o.spo2 != null && o.spo2 < 92} />
              <Vital label="Pain" value={o.painScore ?? "-"} />
            </div>
            {o.note ? <p className="text-muted">{o.note}</p> : null}
          </>
        ) : (
          <p className="text-muted">No vitals recorded yet.</p>
        )}
      </Card>
    </div>
  );
}

function Vital({ label, value, alert }: { label: string; value: string | number; alert?: boolean }) {
  return (
    <div className="rounded-md bg-muted-bg/70 p-2 text-center">
      <p className="text-2xs uppercase text-muted">{label}</p>
      <p className={cn("text-base font-semibold", alert && "text-red-600")}>{value}</p>
    </div>
  );
}
