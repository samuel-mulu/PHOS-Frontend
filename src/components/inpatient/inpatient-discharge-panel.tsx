"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useCompleteDischarge,
  useInpatientBill,
  useOrderDischarge,
  useRevokeDischarge,
} from "@/features/inpatient/hooks";
import { formatCents } from "@/lib/format/money";
import {
  DISCHARGE_TYPE_LABEL,
  DischargeType,
  type AdmissionDetail,
} from "@/types/inpatient";
import { SELECT_CLASS } from "./inpatient-dialog";
import { printDischargeSummary } from "./inpatient-print";
import { formatDate, useCalendarSystem } from "@/lib/format/date";

/**
 * Discharge in three steps: doctor writes the order + summary, the cashier
 * settles the bill (pay / pay later / waive), then the patient leaves.
 */
export function InpatientDischargePanel({
  admission,
  canOrder,
  canComplete,
  canTakePayment,
}: {
  admission: AdmissionDetail;
  canOrder: boolean;
  canComplete: boolean;
  canTakePayment: boolean;
}) {
  useCalendarSystem();
  const bill = useInpatientBill(admission.id);
  const revoke = useRevokeDischarge(admission.id);
  const complete = useCompleteDischarge(admission.id);
  const due = bill.data?.summary.dueNowCents ?? admission.bill.dueNowCents;
  const balance = bill.data?.summary.balanceCents ?? admission.bill.balanceCents;
  const status = admission.status;

  if (status === "PENDING_BED" || status === "CANCELLED")
    return (
      <Card className="p-4 text-sm text-muted">
        Discharge is available once the patient is in a bed.
      </Card>
    );

  const ordered = status === "DISCHARGE_PENDING" || status === "DISCHARGED";
  const settled = due <= 0;
  const done = status === "DISCHARGED";

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <ol className="grid gap-3 sm:grid-cols-3">
          <Step
            done={ordered}
            title="1. Doctor orders discharge"
            text={
              admission.dischargeOrderedAt
                ? `${formatDate(new Date(admission.dischargeOrderedAt), "dd MMM HH:mm")} · Dr. ${admission.dischargeOrderedBy?.firstName ?? ""} ${admission.dischargeOrderedBy?.lastName ?? ""}`
                : "Summary, diagnosis and home instructions"
            }
          />
          <Step
            done={ordered && settled}
            title="2. Cashier settles the bill"
            text={
              settled
                ? balance > 0
                  ? `Settled - ${formatCents(balance)} approved as pay later`
                  : "Nothing due"
                : `${formatCents(due)} still due`
            }
          />
          <Step
            done={done}
            title="3. Patient leaves"
            text={
              admission.dischargedAt
                ? `${formatDate(new Date(admission.dischargedAt), "dd MMM HH:mm")} · bed sent for cleaning`
                : "Bed is freed for cleaning"
            }
          />
        </ol>
      </Card>

      {status === "ADMITTED" ? (
        canOrder ? (
          <DischargeOrderForm admission={admission} />
        ) : (
          <Card className="p-4 text-sm text-muted">
            Waiting for the doctor to order discharge.
          </Card>
        )
      ) : (
        <Card className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              Discharge summary ·{" "}
              {admission.dischargeType ? DISCHARGE_TYPE_LABEL[admission.dischargeType] : ""}
            </h3>
            <Button size="sm" variant="outline" onClick={() => void printDischargeSummary(admission)}>
              <Printer className="mr-1 h-4 w-4" /> Print discharge summary
            </Button>
          </div>
          <SummaryRow label="Discharge diagnosis" value={admission.dischargeDiagnosis} />
          <SummaryRow label="Course & treatment" value={admission.dischargeSummary} />
          <SummaryRow label="Condition at discharge" value={admission.conditionAtDischarge} />
          <SummaryRow label="Home instructions" value={admission.dischargeInstructions} />
          <SummaryRow label="Follow-up" value={admission.followUpPlan} />
          {status === "DISCHARGE_PENDING" ? (
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              {canOrder ? (
                <Button
                  variant="outline"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate()}
                >
                  Revoke order (keep admitted)
                </Button>
              ) : null}
              {!settled && canTakePayment ? (
                <Link href={`/cashier?tab=inpatients&admission=${admission.id}`}>
                  <Button variant="outline">Settle at cashier ({formatCents(due)})</Button>
                </Link>
              ) : null}
              {canComplete ? (
                <Button
                  className="ml-auto"
                  disabled={!settled || complete.isPending}
                  onClick={() => complete.mutate()}
                  title={settled ? undefined : "Collect, approve pay later or waive the amount due first"}
                >
                  {complete.isPending ? "Discharging…" : "Complete discharge"}
                </Button>
              ) : null}
            </div>
          ) : null}
        </Card>
      )}
    </div>
  );
}

function Step({ done, title, text }: { done: boolean; title: string; text: string }) {
  return (
    <li className="flex gap-2">
      {done ? (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
      ) : (
        <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
      )}
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted">{text}</p>
      </div>
    </li>
  );
}

function SummaryRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="whitespace-pre-wrap text-sm">{value}</p>
    </div>
  );
}

function DischargeOrderForm({ admission }: { admission: AdmissionDetail }) {
  const order = useOrderDischarge(admission.id);
  const [form, setForm] = useState({
    dischargeType: DischargeType.HOME as DischargeType,
    dischargeDiagnosis: admission.admittingDiagnosis ?? "",
    dischargeSummary: "",
    conditionAtDischarge: "Improved",
    dischargeInstructions: "",
    followUpPlan: "",
  });
  const set = (k: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => setForm((p) => ({ ...p, [k]: e.target.value }));
  const valid =
    form.dischargeDiagnosis.trim().length >= 2 && form.dischargeSummary.trim().length >= 3;

  return (
    <Card className="p-4">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          order.mutate({
            dischargeType: form.dischargeType,
            dischargeDiagnosis: form.dischargeDiagnosis.trim(),
            dischargeSummary: form.dischargeSummary.trim(),
            conditionAtDischarge: form.conditionAtDischarge.trim() || undefined,
            dischargeInstructions: form.dischargeInstructions.trim() || undefined,
            followUpPlan: form.followUpPlan.trim() || undefined,
          });
        }}
      >
        <h3 className="text-sm font-semibold">Order discharge</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="d-type" className="text-xs">Outcome</Label>
            <select id="d-type" className={SELECT_CLASS} value={form.dischargeType} onChange={set("dischargeType")}>
              {Object.values(DischargeType).map((t) => (
                <option key={t} value={t}>
                  {DISCHARGE_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="d-cond" className="text-xs">Condition at discharge</Label>
            <Input id="d-cond" value={form.conditionAtDischarge} onChange={set("conditionAtDischarge")} />
          </div>
        </div>
        <div>
          <Label htmlFor="d-dx" className="text-xs">Discharge diagnosis *</Label>
          <Input id="d-dx" value={form.dischargeDiagnosis} onChange={set("dischargeDiagnosis")} />
        </div>
        <div>
          <Label htmlFor="d-sum" className="text-xs">Course in hospital &amp; treatment given *</Label>
          <Textarea id="d-sum" rows={4} value={form.dischargeSummary} onChange={set("dischargeSummary")} />
        </div>
        <div>
          <Label htmlFor="d-ins" className="text-xs">Medicines &amp; instructions at home</Label>
          <Textarea id="d-ins" rows={3} value={form.dischargeInstructions} onChange={set("dischargeInstructions")} />
        </div>
        <div>
          <Label htmlFor="d-fu" className="text-xs">Follow-up</Label>
          <Input id="d-fu" value={form.followUpPlan} onChange={set("followUpPlan")} placeholder="e.g. Review in OPD after 1 week" />
        </div>
        <p className="text-xs text-muted">
          Bed charges stop at this moment. The cashier is notified to settle the final bill.
        </p>
        <div className="flex justify-end">
          <Button type="submit" disabled={!valid || order.isPending}>
            {order.isPending ? "Ordering…" : "Order discharge"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
