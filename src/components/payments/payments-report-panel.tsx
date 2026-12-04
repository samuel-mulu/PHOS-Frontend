"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadClinicLogoDataUrl } from "@/lib/print/hiwet-brand";
import { buildPaymentsReportHtml } from "@/lib/print/payments-report-html";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Label } from "@/components/ui/label";
import {
  EmptyState,
  ErrorState,
  LoadingBlock,
} from "@/components/shared/state-blocks";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
} from "@/components/shared/data-table";
import { ExpandablePanel } from "@/components/shared/table-layout";
import {
  ADJUSTMENT_TYPE_LABEL,
  fetchPaymentReport,
  paymentReportToCsv,
  type PaymentReport,
} from "@/features/payments/report";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatCents } from "@/lib/format/money";
import { paymentMethodLabel } from "@/lib/format/payment-method";
import { cn } from "@/lib/utils";
import {
  formatDate,
  todayIso,
  toApiDayEnd as toApiTo,
  toApiDayStart as toApiFrom,
  useCalendarSystem,
} from "@/lib/format/date";
import { monthLabel, monthRangeIso } from "@/lib/calendar";

type Preset = "day" | "month" | "range";

function patientName(row: Pick<PaymentReport["rows"][number], "patient">) {
  return [row.patient.firstName, row.patient.middleName, row.patient.lastName]
    .filter(Boolean)
    .join(" ");
}

async function printPdf(report: PaymentReport, from: string, to: string) {
  const logoUrl = await loadClinicLogoDataUrl();
  const fromLabel = formatDate(new Date(`${from}T12:00:00`), "dd MMM yyyy");
  const toLabel = formatDate(new Date(`${to}T12:00:00`), "dd MMM yyyy");
  const html = buildPaymentsReportHtml({
    report,
    fromLabel,
    toLabel,
    logoUrl,
  });
  const w = window.open("", "_blank", "width=1100,height=800");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => w.print(), 80);
}

function downloadCsv(report: PaymentReport, from: string, to: string) {
  const csv = paymentReportToCsv(report);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `payments-${from}-to-${to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function PaymentsReportPanel({
  className,
  showHeading = true,
}: {
  className?: string;
  showHeading?: boolean;
}) {
  const calendar = useCalendarSystem();
  const [preset, setPreset] = useState<Preset>("month");
  const [from, setFrom] = useState(() => monthRangeIso(new Date(), calendar).from);
  const [to, setTo] = useState(() => monthRangeIso(new Date(), calendar).to);
  // Re-snap the "This month" preset when the header calendar (G.C./E.C.) flips.
  const [rangeCalendar, setRangeCalendar] = useState(calendar);
  if (rangeCalendar !== calendar) {
    setRangeCalendar(calendar);
    if (preset === "month") {
      const r = monthRangeIso(new Date(), calendar);
      setFrom(r.from);
      setTo(r.to);
    }
  }

  function applyPreset(next: Preset) {
    setPreset(next);
    if (next === "day") {
      const d = todayIso();
      setFrom(d);
      setTo(d);
    } else if (next === "month") {
      const r = monthRangeIso(new Date(), calendar);
      setFrom(r.from);
      setTo(r.to);
    }
  }

  const query = useQuery({
    queryKey: ["payments", "report", from, to],
    queryFn: () => fetchPaymentReport(toApiFrom(from), toApiTo(to)),
    enabled: Boolean(from && to),
  });

  const methodRows = useMemo(() => {
    const by = query.data?.totals.byMethod ?? {};
    return Object.entries(by).sort((a, b) => b[1].amountCents - a[1].amountCents);
  }, [query.data]);

  const periodLabel = `${formatDate(new Date(`${from}T12:00:00`), "dd MMM yyyy")} – ${formatDate(new Date(`${to}T12:00:00`), "dd MMM yyyy")}`;

  return (
    <div className={cn("space-y-4", className)}>
      {showHeading ? (
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Cashier &amp; front desk collections
          </h2>
          <p className="text-xs text-muted">
            Payments recorded at cashier and front desk · default is this month ·
            print PDF or export CSV
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["day", "Today"],
              ["month", calendar === "ethiopian" ? monthLabel(new Date(), calendar) : "This month"],
              ["range", "Custom range"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium",
                preset === id
                  ? "bg-teal-800 text-white"
                  : "bg-muted-bg text-foreground hover:bg-muted-bg",
              )}
              onClick={() => applyPreset(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label htmlFor="pay-report-from">From</Label>
            <DateField
              id="pay-report-from"
              value={from}
              onChange={(value) => {
                setPreset("range");
                setFrom(value);
              }}
              className="mt-1 w-auto"
            />
          </div>
          <div>
            <Label htmlFor="pay-report-to">To</Label>
            <DateField
              id="pay-report-to"
              value={to}
              onChange={(value) => {
                setPreset("range");
                setTo(value);
              }}
              className="mt-1 w-auto"
            />
          </div>
        </div>

        {query.data ? (
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void printPdf(query.data!, from, to)}
            >
              Print / PDF
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => downloadCsv(query.data!, from, to)}
            >
              Export CSV
            </Button>
          </>
        ) : null}
      </div>
      {query.data ? (
        <p className="text-xs text-muted">Period: {periodLabel}</p>
      ) : null}

      {query.isLoading ? <LoadingBlock label="Loading payment report" /> : null}
      {query.isError ? (
        <ErrorState message="Could not load payment report." />
      ) : null}

      {query.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryTile label="Payments" value={String(query.data.totals.count)} />
            <SummaryTile
              label="Collected"
              value={formatCents(query.data.totals.amountCents)}
            />
            <SummaryTile
              label="Refunded"
              value={formatCents(query.data.totals.refundedCents)}
            />
            <SummaryTile
              label="Net"
              value={formatCents(query.data.totals.netCents)}
              emphasize
            />
            <SummaryTile
              label="Of which old debt"
              value={formatCents(query.data.totals.debtCollectedCents ?? 0)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryTile
              label={`Waived / free · ${query.data.totals.waivedCount ?? 0}`}
              value={formatCents(query.data.totals.waivedCents ?? 0)}
            />
            <SummaryTile
              label={`Cancelled · ${query.data.totals.cancelledCount ?? 0}`}
              value={formatCents(query.data.totals.cancelledCents ?? 0)}
              tone="red"
            />
          </div>

          {methodRows.length > 0 ? (
            <div className="flex flex-wrap gap-2 text-xs text-muted">
              {methodRows.map(([method, stats]) => (
                <span
                  key={method}
                  className="rounded-md bg-muted-bg px-2 py-1 tabular-nums"
                >
                  {paymentMethodLabel(method)}: {stats.count} ·{" "}
                  {formatCents(stats.amountCents)}
                </span>
              ))}
            </div>
          ) : null}

          <ExpandablePanel
            title={
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Payment detail
                </h2>
                <p className="text-xs text-muted">
                  {formatDate(new Date(query.data.period.from), "dd MMM yyyy")} -{" "}
                  {formatDate(new Date(query.data.period.to), "dd MMM yyyy")}
                </p>
              </div>
            }
          >
            {query.data.rows.length === 0 ? (
              <EmptyState title="No payments in this period." />
            ) : (
              <DataTable>
                <DataTableHead>
                  <tr>
                    <DataTableHeaderCell>Date / time</DataTableHeaderCell>
                    <DataTableHeaderCell>Payment</DataTableHeaderCell>
                    <DataTableHeaderCell>Patient</DataTableHeaderCell>
                    <DataTableHeaderCell>Invoice</DataTableHeaderCell>
                    <DataTableHeaderCell>Method</DataTableHeaderCell>
                    <DataTableHeaderCell>Amount</DataTableHeaderCell>
                    <DataTableHeaderCell>Net</DataTableHeaderCell>
                    <DataTableHeaderCell>Cashier</DataTableHeaderCell>
                  </tr>
                </DataTableHead>
                <DataTableBody>
                  {query.data.rows.map((row) => (
                    <DataTableRow key={row.id}>
                      <DataTableCell className="whitespace-nowrap tabular-nums">
                        {formatDate(new Date(row.createdAt), "dd MMM yyyy HH:mm")}
                      </DataTableCell>
                      <DataTableCell className="font-medium">
                        {row.paymentNumber}
                        {row.isDebtPayment ? (
                          <div className="text-2xs font-semibold text-amber-800">
                            Debt payment
                          </div>
                        ) : null}
                      </DataTableCell>
                      <DataTableCell>
                        <div className="font-medium text-foreground">
                          {patientName(row)}
                        </div>
                        <div className="text-xs text-muted">
                          {row.patient.patientNumber}
                        </div>
                      </DataTableCell>
                      <DataTableCell>{row.invoice.invoiceNumber}</DataTableCell>
                      <DataTableCell>
                        {paymentMethodLabel(row.method)}
                      </DataTableCell>
                      <DataTableCell className="tabular-nums">
                        {formatCents(row.amountCents)}
                        {row.refundedCents > 0 ? (
                          <div className="text-xs text-red-700">
                            −{formatCents(row.refundedCents)}
                          </div>
                        ) : null}
                      </DataTableCell>
                      <DataTableCell className="tabular-nums font-medium">
                        {formatCents(row.netCents)}
                      </DataTableCell>
                      <DataTableCell className="text-muted">
                        {row.recordedBy.firstName} {row.recordedBy.lastName}
                      </DataTableCell>
                    </DataTableRow>
                  ))}
                </DataTableBody>
              </DataTable>
            )}
          </ExpandablePanel>

          <ExpandablePanel
            title={
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Waived &amp; cancelled
                </h2>
                <p className="text-xs text-muted">
                  Not collected: free (waived) and cancelled when the patient
                  left without paying
                </p>
              </div>
            }
          >
            {(query.data.adjustments ?? []).length === 0 ? (
              <EmptyState title="Nothing waived or cancelled in this period." />
            ) : (
              <DataTable>
                <DataTableHead>
                  <tr>
                    <DataTableHeaderCell>Date / time</DataTableHeaderCell>
                    <DataTableHeaderCell>Type</DataTableHeaderCell>
                    <DataTableHeaderCell>Patient</DataTableHeaderCell>
                    <DataTableHeaderCell>Invoice</DataTableHeaderCell>
                    <DataTableHeaderCell>Amount</DataTableHeaderCell>
                    <DataTableHeaderCell>Reason</DataTableHeaderCell>
                    <DataTableHeaderCell>By</DataTableHeaderCell>
                  </tr>
                </DataTableHead>
                <DataTableBody>
                  {(query.data.adjustments ?? []).map((a) => (
                    <DataTableRow key={a.id}>
                      <DataTableCell className="whitespace-nowrap tabular-nums">
                        {formatDate(new Date(a.createdAt), "dd MMM yyyy HH:mm")}
                      </DataTableCell>
                      <DataTableCell>
                        <StatusBadge
                          label={ADJUSTMENT_TYPE_LABEL[a.type]}
                          tone={a.type === "CANCEL" ? "red" : "blue"}
                        />
                      </DataTableCell>
                      <DataTableCell>
                        <div className="font-medium text-foreground">
                          {patientName(a)}
                        </div>
                        <div className="text-xs text-muted">
                          {a.patient.patientNumber}
                        </div>
                      </DataTableCell>
                      <DataTableCell>{a.invoice.invoiceNumber}</DataTableCell>
                      <DataTableCell className="tabular-nums font-medium">
                        {formatCents(a.amountCents)}
                      </DataTableCell>
                      <DataTableCell className="max-w-[16rem] text-sm">
                        {a.reason}
                      </DataTableCell>
                      <DataTableCell className="text-muted">
                        {a.recordedBy.firstName} {a.recordedBy.lastName}
                        {a.requestedBy ? (
                          <div className="text-2xs text-violet-800">
                            Requested by Dr {a.requestedBy.firstName}{" "}
                            {a.requestedBy.lastName}
                          </div>
                        ) : null}
                      </DataTableCell>
                    </DataTableRow>
                  ))}
                </DataTableBody>
              </DataTable>
            )}
          </ExpandablePanel>
        </>
      ) : null}
    </div>
  );
}

function SummaryTile({
  label,
  value,
  emphasize,
  tone,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
  tone?: "red";
}) {
  return (
    <div
      className={cn(
        "rounded-md border border-border bg-card px-3 py-2",
        emphasize && "border-teal-200 bg-teal-50/40",
        tone === "red" && "border-red-200 bg-red-50/40",
      )}
    >
      <div className="text-2xs font-medium uppercase tracking-wide text-muted">
        {label}
      </div>
      <div className="mt-0.5 text-base font-semibold tabular-nums text-foreground">
        {value}
      </div>
    </div>
  );
}
