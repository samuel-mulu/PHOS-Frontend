"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Printer, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
} from "@/components/shared/data-table";
import { EmptyState, LoadingBlock } from "@/components/shared/state-blocks";
import { useAllServices } from "@/features/facilities/hooks";
import { useAddInpatientCharge, useInpatientBill } from "@/features/inpatient/hooks";
import { formatCents } from "@/lib/format/money";
import { paymentMethodLabel } from "@/lib/format/payment-method";
import { cn } from "@/lib/utils";
import type { AdmissionDetail } from "@/types/inpatient";
import { SELECT_CLASS } from "./inpatient-dialog";
import { printInpatientBill } from "./inpatient-print";
import { formatDate, useCalendarSystem } from "@/lib/format/date";

const TYPE_LABEL: Record<string, string> = {
  BED: "Bed days",
  CONSULTATION: "Consultation",
  PROCEDURE: "Services / procedures",
  LAB: "Laboratory",
  MEDICINE: "Medicines",
  OTHER: "Other",
};

/** Running bill: every charge, payments, balance; add a service without a cashier trip. */
export function InpatientBillPanel({
  admission,
  canAddCharge,
  canTakePayment,
}: {
  admission: AdmissionDetail;
  canAddCharge: boolean;
  canTakePayment: boolean;
}) {
  useCalendarSystem();
  const bill = useInpatientBill(admission.id);
  const inBed = admission.status === "ADMITTED" || admission.status === "DISCHARGE_PENDING";

  if (bill.isLoading) return <LoadingBlock variant="list" label="Loading bill" />;
  if (!bill.data) return <EmptyState title="Bill not available" />;
  const b = bill.data;
  const s = b.summary;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MoneyTile label="Total charges" cents={s.totalCents} />
        <MoneyTile label="Paid" cents={s.paidCents} tone="green" />
        <MoneyTile label="Balance" cents={s.balanceCents} tone={s.balanceCents > 0 ? "amber" : "green"} />
        <MoneyTile
          label="Due now"
          cents={s.dueNowCents}
          tone={s.dueNowCents > 0 ? "amber" : "green"}
          hint={s.deferredCents > 0 ? `Pay later approved: ${formatCents(Math.min(s.deferredCents, s.balanceCents))}` : undefined}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {s.byType.map((g) => (
          <span key={g.type} className="rounded-full bg-muted-bg px-3 py-1 text-xs text-foreground ring-1 ring-border">
            {TYPE_LABEL[g.type] ?? g.type}: <strong>{formatCents(g.totalCents)}</strong>
            {g.type === "BED" ? ` (${s.bedDays} day${s.bedDays === 1 ? "" : "s"})` : ""}
          </span>
        ))}
        <div className="ml-auto flex gap-2">
          {canTakePayment && b.invoice && s.balanceCents > 0 ? (
            <Link href={`/cashier?tab=inpatients&admission=${admission.id}`}>
              <Button size="sm">
                <Wallet className="mr-1 h-4 w-4" /> Take payment
              </Button>
            </Link>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => void printInpatientBill(admission, b)}>
            <Printer className="mr-1 h-4 w-4" /> Print bill
          </Button>
        </div>
      </div>

      {canAddCharge && inBed ? <AddChargeForm admissionId={admission.id} /> : null}

      {(b.invoice?.items ?? []).length === 0 ? (
        <EmptyState title="No charges yet" />
      ) : (
        <DataTable>
          <DataTableHead>
            <tr>
              <DataTableHeaderCell>Description</DataTableHeaderCell>
              <DataTableHeaderCell>Type</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Qty</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Unit</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Amount</DataTableHeaderCell>
            </tr>
          </DataTableHead>
          <DataTableBody>
            {b.invoice!.items.map((item) => (
              <DataTableRow key={item.id}>
                <DataTableCell className="whitespace-normal">{item.description}</DataTableCell>
                <DataTableCell>{TYPE_LABEL[item.type] ?? item.type}</DataTableCell>
                <DataTableCell className="text-right">{item.quantity}</DataTableCell>
                <DataTableCell className="text-right">{formatCents(item.unitPriceCents)}</DataTableCell>
                <DataTableCell className="text-right font-medium">{formatCents(item.totalCents)}</DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTable>
      )}

      {(b.invoice?.payments ?? []).length > 0 || (b.invoice?.adjustments ?? []).length > 0 ? (
        <Card className="p-4">
          <h3 className="mb-2 text-sm font-semibold">Payments &amp; adjustments</h3>
          <ul className="space-y-1 text-sm">
            {b.invoice!.payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span>
                  {formatDate(new Date(p.createdAt), "dd MMM HH:mm")} · {p.paymentNumber} ·{" "}
                  {paymentMethodLabel(p.method)}
                </span>
                <span className="font-medium text-emerald-700">
                  {formatCents(p.amountCents - p.refundedCents)}
                </span>
              </li>
            ))}
            {b.invoice!.adjustments.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 text-muted">
                <span>
                  {formatDate(new Date(a.createdAt), "dd MMM HH:mm")} ·{" "}
                  {a.type === "DEFER" ? "Pay later" : a.type === "WAIVE" ? "Waived" : "Cancelled"} · {a.reason}
                </span>
                <span>{formatCents(a.amountCents)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <p className="text-xs text-muted">
        Bed days are charged per started 24 hours from admission and stop when the doctor orders discharge.
      </p>
    </div>
  );
}

function MoneyTile({
  label,
  cents,
  tone,
  hint,
}: {
  label: string;
  cents: number;
  tone?: "green" | "amber";
  hint?: string;
}) {
  return (
    <Card
      className={cn(
        "p-3",
        tone === "amber" && cents > 0 && "border-amber-300 bg-amber-50/50 dark:bg-amber-950/20",
      )}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p
        className={cn(
          "mt-1 text-xl font-semibold tabular-nums",
          tone === "green" && "text-emerald-700 dark:text-emerald-400",
          tone === "amber" && cents > 0 && "text-amber-800 dark:text-amber-300",
        )}
      >
        {formatCents(cents)}
      </p>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </Card>
  );
}

function AddChargeForm({ admissionId }: { admissionId: string }) {
  const services = useAllServices();
  const add = useAddInpatientCharge(admissionId);
  const [mode, setMode] = useState<"catalog" | "custom">("catalog");
  const [serviceId, setServiceId] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("1");

  const priced = useMemo(
    () =>
      (services.data ?? [])
        .filter((s) => s.active && s.priceCents > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [services.data],
  );
  const chosen = priced.find((s) => s.id === serviceId);
  const quantity = Math.max(1, Math.floor(Number(qty) || 1));
  const unitCents =
    mode === "catalog" ? (chosen?.priceCents ?? 0) : Math.round(Number(price) * 100) || 0;
  const valid =
    mode === "catalog"
      ? Boolean(chosen)
      : description.trim().length >= 2 && unitCents >= 1;

  function reset() {
    setServiceId("");
    setDescription("");
    setPrice("");
    setQty("1");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    add.mutate(
      mode === "catalog"
        ? { serviceId, quantity }
        : { description: description.trim(), unitPriceCents: unitCents, quantity },
      { onSuccess: reset },
    );
  }

  return (
    <Card className="p-4">
      <form onSubmit={submit} className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-semibold">Add service to the bill</h3>
          <Button
            type="button"
            size="sm"
            variant={mode === "catalog" ? "default" : "outline"}
            onClick={() => setMode("catalog")}
          >
            From price list
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "custom" ? "default" : "outline"}
            onClick={() => setMode("custom")}
          >
            Custom item
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_120px_auto]">
          {mode === "catalog" ? (
            <div>
              <Label htmlFor="charge-service" className="text-xs">Service</Label>
              <select
                id="charge-service"
                className={SELECT_CLASS}
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
              >
                <option value="">Select service…</option>
                {priced.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {formatCents(s.priceCents)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
              <div>
                <Label htmlFor="charge-desc" className="text-xs">Description</Label>
                <Input
                  id="charge-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Oxygen, dressing, injection"
                />
              </div>
              <div>
                <Label htmlFor="charge-price" className="text-xs">Unit price (ETB)</Label>
                <Input
                  id="charge-price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>
            </div>
          )}
          <div>
            <Label htmlFor="charge-qty" className="text-xs">Quantity</Label>
            <Input
              id="charge-qty"
              type="number"
              min="1"
              max="1000"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={!valid || add.isPending} className="w-full">
              {add.isPending ? "Adding…" : `Add ${unitCents ? formatCents(unitCents * quantity) : ""}`}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted">
          Goes straight onto the running bill - the patient is not sent to the cashier.
        </p>
      </form>
    </Card>
  );
}
