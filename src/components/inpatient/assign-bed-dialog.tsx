"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatCents } from "@/lib/format/money";
import { formatWaitingSince } from "@/lib/format/wait-time";
import { useAssignBed, useWards } from "@/features/inpatient/hooks";
import type { Admission } from "@/types/inpatient";
import { InpatientDialog, SELECT_CLASS } from "./inpatient-dialog";

export function patientFullName(p: {
  firstName: string;
  middleName?: string | null;
  lastName: string;
}) {
  return [p.firstName, p.middleName, p.lastName].filter(Boolean).join(" ");
}

/**
 * Nurse/desk picks a free bed for a pending admission. When `bedId` is given
 * (clicked an empty bed), the nurse picks which waiting patient goes there.
 */
export function AssignBedDialog({
  open,
  onClose,
  admission,
  pending = [],
  bedId,
}: {
  open: boolean;
  onClose: () => void;
  admission?: Admission | null;
  pending?: Admission[];
  bedId?: string | null;
}) {
  const wards = useWards();
  const assign = useAssignBed();
  const [chosenBed, setChosenBed] = useState("");
  const [chosenAdmission, setChosenAdmission] = useState("");

  const freeBeds = useMemo(
    () =>
      (wards.data ?? []).flatMap((w) =>
        w.beds
          .filter((b) => b.status === "AVAILABLE")
          .map((b) => ({ ...b, ward: w })),
      ),
    [wards.data],
  );

  const target = admission ?? pending.find((a) => a.id === chosenAdmission) ?? null;
  const bed = bedId ?? (chosenBed || null);
  const bedInfo = freeBeds.find((b) => b.id === bed) ?? null;
  // Suggest the ward the doctor asked for first.
  const sortedBeds = useMemo(() => {
    const wanted = target?.requestedWard?.id;
    return [...freeBeds].sort(
      (a, b) =>
        Number(b.ward.id === wanted) - Number(a.ward.id === wanted) ||
        a.ward.name.localeCompare(b.ward.name) ||
        a.code.localeCompare(b.code, undefined, { numeric: true }),
    );
  }, [freeBeds, target?.requestedWard?.id]);

  function close() {
    setChosenBed("");
    setChosenAdmission("");
    onClose();
  }

  function submit() {
    if (!target || !bed) return;
    assign.mutate(
      { admissionId: target.id, bedId: bed },
      { onSuccess: close },
    );
  }

  return (
    <InpatientDialog
      open={open}
      onClose={close}
      title="Assign a bed"
      description="The bed is charged per started 24 hours from now."
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!target || !bed || assign.isPending}>
            {assign.isPending ? "Admitting…" : "Admit to bed"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {admission ? (
          <div className="rounded-md border border-border bg-muted-bg/60 p-3">
            <p className="font-semibold">{patientFullName(admission.patient)}</p>
            <p className="text-xs text-muted">
              {admission.admissionNumber} · ordered by Dr.{" "}
              {admission.orderedBy.firstName} {admission.orderedBy.lastName}{" "}
              {formatWaitingSince(admission.orderedAt)}
            </p>
            <p className="mt-1">{admission.admitReason}</p>
            {admission.requestedWard ? (
              <p className="mt-1 text-xs text-muted">
                Requested ward: {admission.requestedWard.name}
              </p>
            ) : null}
          </div>
        ) : (
          <div>
            <Label htmlFor="assign-patient">Patient waiting for a bed</Label>
            <select
              id="assign-patient"
              className={SELECT_CLASS}
              value={chosenAdmission}
              onChange={(e) => setChosenAdmission(e.target.value)}
            >
              <option value="">Select patient…</option>
              {pending.map((a) => (
                <option key={a.id} value={a.id}>
                  {patientFullName(a.patient)} · {a.admissionNumber} · {a.admitReason}
                </option>
              ))}
            </select>
          </div>
        )}

        {bedId ? (
          <p>
            Bed:{" "}
            <strong>
              {bedInfo ? `${bedInfo.ward.name} / Bed ${bedInfo.code}` : "selected bed"}
            </strong>
          </p>
        ) : (
          <div>
            <Label htmlFor="assign-bed">Free bed</Label>
            <select
              id="assign-bed"
              className={SELECT_CLASS}
              value={chosenBed}
              onChange={(e) => setChosenBed(e.target.value)}
            >
              <option value="">
                {freeBeds.length ? "Select bed…" : "No free beds - mark a cleaned bed ready first"}
              </option>
              {sortedBeds.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.ward.name} / Bed {b.code} · {formatCents(b.ward.dailyRateCents)} per day
                </option>
              ))}
            </select>
          </div>
        )}
        {bedInfo ? (
          <p className="text-xs text-muted">
            Daily bed charge: {formatCents(bedInfo.ward.dailyRateCents)} (added to the running bill automatically).
          </p>
        ) : null}
      </div>
    </InpatientDialog>
  );
}
