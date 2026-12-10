"use client";

import { useState } from "react";
import Link from "next/link";
import { BedDouble } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { admissionStatusBadge } from "@/components/shared/status-badge";
import {
  useAdmissions,
  useOrderAdmission,
  useWards,
} from "@/features/inpatient/hooks";
import { formatCents } from "@/lib/format/money";
import { InpatientDialog, SELECT_CLASS } from "./inpatient-dialog";
import { NURSE_LABEL_LOWER } from "@/lib/labels";

const CAN_ADMIT_FROM = ["WAITING_DOCTOR", "IN_CONSULTATION", "WAITING_REVIEW"];

/** Doctor's "Admit patient" decision inside the consultation Finish step. */
export function AdmitPatientCard({
  encounterId,
  patientId,
  encounterStatus,
  hasConsultation,
}: {
  encounterId: string;
  patientId: string;
  encounterStatus: string;
  hasConsultation: boolean;
}) {
  const stays = useAdmissions(
    { patientId, status: "PENDING_BED,ADMITTED,DISCHARGE_PENDING" },
    { poll: true },
  );
  const wards = useWards();
  const order = useOrderAdmission();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [wardId, setWardId] = useState("");

  const stay = stays.data?.[0];
  const free = (wards.data ?? []).map((w) => ({
    ...w,
    free: w.beds.filter((b) => b.status === "AVAILABLE").length,
  }));

  if (stay) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-sky-400 bg-sky-50 p-4 text-sm dark:bg-sky-950/30">
        <BedDouble className="h-5 w-5 text-sky-700" />
        <div className="mr-auto">
          <p className="font-semibold">
            Inpatient {stay.admissionNumber} {admissionStatusBadge(stay.status)}
          </p>
          <p className="text-muted">
            {stay.ward ? `${stay.ward.name} / Bed ${stay.bed?.code ?? "-"}` : `The ${NURSE_LABEL_LOWER} team has been asked to assign a bed.`}
          </p>
        </div>
        <Link href={`/inpatient/${stay.id}`}>
          <Button size="sm">Open ward chart</Button>
        </Link>
      </div>
    );
  }

  if (!CAN_ADMIT_FROM.includes(encounterStatus)) return null;

  function submit() {
    order.mutate(
      {
        encounterId,
        admitReason: reason.trim(),
        admittingDiagnosis: diagnosis.trim() || undefined,
        requestedWardId: wardId || undefined,
      },
      { onSuccess: () => setOpen(false) },
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-4 shadow-sm">
        <BedDouble className="h-5 w-5 text-muted" />
        <div className="mr-auto">
          <h3 className="text-sm font-semibold">Admit to ward</h3>
          <p className="text-xs text-muted">
            Patient needs to stay. The {NURSE_LABEL_LOWER} team assigns the bed; bed days and services go on one running bill settled at discharge.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={!hasConsultation}
          title={hasConsultation ? undefined : "Save visit notes first"}
          onClick={() => setOpen(true)}
        >
          Admit patient
        </Button>
      </div>
      <InpatientDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Order admission"
        description={`The patient leaves your queue and appears on the bed board for the ${NURSE_LABEL_LOWER} team.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={reason.trim().length < 3 || order.isPending} onClick={submit}>
              {order.isPending ? "Ordering…" : "Order admission"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label htmlFor="adm-reason">Reason for admission *</Label>
            <Textarea
              id="adm-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Severe malaria - needs IV artesunate and fluids"
            />
          </div>
          <div>
            <Label htmlFor="adm-dx">Admitting diagnosis</Label>
            <Input id="adm-dx" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="adm-ward">Preferred ward</Label>
            <select id="adm-ward" className={SELECT_CLASS} value={wardId} onChange={(e) => setWardId(e.target.value)}>
              <option value="">Any ward</option>
              {free.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} · {w.free} free · {formatCents(w.dailyRateCents)}/day
                </option>
              ))}
            </select>
          </div>
        </div>
      </InpatientDialog>
    </>
  );
}
