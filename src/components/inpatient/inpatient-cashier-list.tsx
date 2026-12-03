"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
} from "@/components/shared/data-table";
import { EmptyState, LoadingBlock } from "@/components/shared/state-blocks";
import { admissionStatusBadge } from "@/components/shared/status-badge";
import { formatCents } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { Admission } from "@/types/inpatient";
import { patientFullName } from "./assign-bed-dialog";

/** Cashier view of admitted patients' running bills; discharge-ordered first. */
export function InpatientCashierList({
  admissions,
  loading,
  selectedEncounterId,
  onCollect,
}: {
  admissions: Admission[];
  loading: boolean;
  selectedEncounterId: string;
  onCollect: (admission: Admission) => void;
}) {
  if (loading) return <LoadingBlock variant="list" label="Loading inpatients" />;
  if (admissions.length === 0)
    return (
      <EmptyState
        title="No admitted patients"
        description="Running bills of admitted patients appear here. Discharge-ordered patients are listed first."
      />
    );
  const rows = [...admissions].sort(
    (a, b) =>
      Number(b.status === "DISCHARGE_PENDING") - Number(a.status === "DISCHARGE_PENDING") ||
      b.bill.dueNowCents - a.bill.dueNowCents,
  );
  return (
    <DataTable>
      <DataTableHead>
        <tr>
          <DataTableHeaderCell>Patient</DataTableHeaderCell>
          <DataTableHeaderCell>Ward / bed</DataTableHeaderCell>
          <DataTableHeaderCell>Status</DataTableHeaderCell>
          <DataTableHeaderCell className="text-right">Days</DataTableHeaderCell>
          <DataTableHeaderCell className="text-right">Total</DataTableHeaderCell>
          <DataTableHeaderCell className="text-right">Paid</DataTableHeaderCell>
          <DataTableHeaderCell className="text-right">Balance</DataTableHeaderCell>
          <DataTableHeaderCell stickyRight>Action</DataTableHeaderCell>
        </tr>
      </DataTableHead>
      <DataTableBody>
        {rows.map((a) => (
          <DataTableRow
            key={a.id}
            className={cn(
              a.status === "DISCHARGE_PENDING" && "bg-amber-50/70 dark:bg-amber-950/20",
              a.encounterId === selectedEncounterId && "ring-2 ring-inset ring-teal-600",
            )}
          >
            <DataTableCell>
              <Link href={`/inpatient/${a.id}`} className="font-medium hover:underline">
                {patientFullName(a.patient)}
              </Link>
              <div className="text-xs text-muted">
                {a.patient.patientNumber} · {a.admissionNumber}
              </div>
            </DataTableCell>
            <DataTableCell>
              {a.ward ? `${a.ward.name} / ${a.bed?.code ?? "-"}` : "-"}
            </DataTableCell>
            <DataTableCell>
              {a.status === "DISCHARGE_PENDING" ? (
                <span className="font-semibold text-amber-800 dark:text-amber-300">
                  Ready to settle
                </span>
              ) : (
                admissionStatusBadge(a.status)
              )}
            </DataTableCell>
            <DataTableCell className="text-right">{a.lengthOfStayDays}</DataTableCell>
            <DataTableCell className="text-right">{formatCents(a.bill.totalCents)}</DataTableCell>
            <DataTableCell className="text-right">{formatCents(a.bill.paidCents)}</DataTableCell>
            <DataTableCell className="text-right font-semibold">
              {formatCents(a.bill.balanceCents)}
            </DataTableCell>
            <DataTableCell stickyRight>
              <Button
                size="sm"
                variant={a.status === "DISCHARGE_PENDING" ? "default" : "outline"}
                disabled={a.bill.balanceCents <= 0}
                onClick={() => onCollect(a)}
              >
                {a.status === "DISCHARGE_PENDING" ? "Settle" : "Take deposit"}
              </Button>
            </DataTableCell>
          </DataTableRow>
        ))}
      </DataTableBody>
    </DataTable>
  );
}
