"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadClinicLogoDataUrl } from "@/lib/print/hiwet-brand";
import { buildExpensesReportHtml } from "@/lib/print/expenses-report-html";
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
  expenseReportToCsv,
  fetchExpenseReport,
  type ExpenseReport,
} from "@/features/expenses/report";
import { fetchPaymentReport } from "@/features/payments/report";
import {
  fetchOtherIncomeReport,
  otherIncomeReportToCsv,
  type OtherIncomeReport,
} from "@/features/other-income/report";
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

async function printPdf(
  report: ExpenseReport,
  from: string,
  to: string,
  collectionsNetCents: number | null,
  otherIncome: OtherIncomeReport | null,
) {
  const logoUrl = await loadClinicLogoDataUrl();
  const fromLabel = formatDate(new Date(`${from}T12:00:00`), "dd MMM yyyy");
  const toLabel = formatDate(new Date(`${to}T12:00:00`), "dd MMM yyyy");
  const html = buildExpensesReportHtml({
    report,
    fromLabel,
    toLabel,
    logoUrl,
    collectionsNetCents,
    otherIncome,
  });
  const w = window.open("", "_blank", "width=1100,height=800");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => w.print(), 80);
}

function downloadCsv(
  report: ExpenseReport,
  otherIncome: OtherIncomeReport | null,
  from: string,
  to: string,
) {
  const sections = [`"Expenses"`, expenseReportToCsv(report)];
  if (otherIncome) {
    sections.push("", `"Other income"`, otherIncomeReportToCsv(otherIncome));
  }
  const csv = sections.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `expenses-${from}-to-${to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExpensesReportPanel({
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

  const apiFrom = toApiFrom(from);
  const apiTo = toApiTo(to);

  const query = useQuery({
    queryKey: ["expenses", "report", from, to],
    queryFn: () => fetchExpenseReport(apiFrom, apiTo),
    enabled: Boolean(from && to),
  });

  const collectionsQuery = useQuery({
    queryKey: ["payments", "report", from, to, "for-expenses-net"],
    queryFn: () => fetchPaymentReport(apiFrom, apiTo),
    enabled: Boolean(from && to),
  });

  const otherIncomeQuery = useQuery({
    queryKey: ["other-income", "report", from, to],
    queryFn: () => fetchOtherIncomeReport(apiFrom, apiTo),
    enabled: Boolean(from && to),
  });

  const collectionsNet = collectionsQuery.data?.totals.netCents ?? null;
  const otherIncomeCents = otherIncomeQuery.data?.totals.amountCents ?? null;
  const clinicNet =
    collectionsNet != null && otherIncomeCents != null && query.data
      ? collectionsNet + otherIncomeCents - query.data.totals.amountCents
      : null;

  const incomeSourceRows = useMemo(
    () => otherIncomeQuery.data?.totals.bySource ?? [],
    [otherIncomeQuery.data],
  );

  const recordedIncomeRows = useMemo(
    () =>
      (otherIncomeQuery.data?.rows ?? []).filter(
        (r) => r.status === "RECORDED",
      ),
    [otherIncomeQuery.data],
  );

  const categoryRows = useMemo(
    () => query.data?.totals.byCategory ?? [],
    [query.data],
  );

  const periodLabel = `${formatDate(new Date(`${from}T12:00:00`), "dd MMM yyyy")} – ${formatDate(new Date(`${to}T12:00:00`), "dd MMM yyyy")}`;

  const recordedRows = useMemo(
    () => (query.data?.rows ?? []).filter((r) => r.status === "RECORDED"),
    [query.data],
  );

  return (
    <div className={cn("space-y-4", className)}>
      {showHeading ? (
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Expenses, other income &amp; clinic net
          </h2>
          <p className="text-xs text-muted">
            Collections + other income − expenses = clinic net · print PDF or
            CSV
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
            <Label htmlFor="exp-report-from">From</Label>
            <DateField
              id="exp-report-from"
              value={from}
              onChange={(value) => {
                setPreset("range");
                setFrom(value);
              }}
              className="mt-1 w-auto"
            />
          </div>
          <div>
            <Label htmlFor="exp-report-to">To</Label>
            <DateField
              id="exp-report-to"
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
              onClick={() =>
                void printPdf(
                  query.data!,
                  from,
                  to,
                  collectionsNet,
                  otherIncomeQuery.data ?? null,
                )
              }
            >
              Print / PDF
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                downloadCsv(query.data!, otherIncomeQuery.data ?? null, from, to)
              }
            >
              Export CSV
            </Button>
          </>
        ) : null}
      </div>

      {query.data ? (
        <p className="text-xs text-muted">Period: {periodLabel}</p>
      ) : null}

      {query.isLoading ? <LoadingBlock label="Loading expense report" /> : null}
      {query.isError ? (
        <ErrorState message="Could not load expense report." />
      ) : null}

      {query.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <SummaryTile
              label="Collections (net)"
              value={
                collectionsQuery.isLoading
                  ? "…"
                  : collectionsNet != null
                    ? formatCents(collectionsNet)
                    : "-"
              }
            />
            <SummaryTile
              label="Other income (+)"
              positive
              value={
                otherIncomeQuery.isLoading
                  ? "…"
                  : otherIncomeQuery.data
                    ? `+${formatCents(otherIncomeQuery.data.totals.amountCents)} (${otherIncomeQuery.data.totals.count})`
                    : "-"
              }
            />
            <SummaryTile
              label="Expenses"
              value={String(query.data.totals.count)}
            />
            <SummaryTile
              label="Total spent (−)"
              value={`−${formatCents(query.data.totals.amountCents)}`}
            />
            <SummaryTile
              label="Voided (expenses)"
              value={`${query.data.totals.voidedCount} · ${formatCents(query.data.totals.voidedCents)}`}
            />
            <SummaryTile
              label="Clinic net"
              value={
                clinicNet != null ? formatCents(clinicNet) : "-"
              }
              emphasize
            />
          </div>

          {categoryRows.length > 0 ? (
            <div className="flex flex-wrap gap-2 text-xs text-muted">
              {categoryRows.map((c) => (
                <span
                  key={c.categoryId}
                  className="rounded-md bg-muted-bg px-2 py-1 tabular-nums"
                >
                  {c.name}: {c.count} · {formatCents(c.amountCents)}
                </span>
              ))}
            </div>
          ) : null}

          <ExpandablePanel
            title={
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Expense detail
                </h2>
                <p className="text-xs text-muted">{periodLabel}</p>
              </div>
            }
          >
            {recordedRows.length === 0 ? (
              <EmptyState title="No recorded expenses in this period." />
            ) : (
              <DataTable>
                <DataTableHead>
                  <tr>
                    <DataTableHeaderCell>Date</DataTableHeaderCell>
                    <DataTableHeaderCell>Expense</DataTableHeaderCell>
                    <DataTableHeaderCell>Category</DataTableHeaderCell>
                    <DataTableHeaderCell>Method</DataTableHeaderCell>
                    <DataTableHeaderCell>Amount</DataTableHeaderCell>
                    <DataTableHeaderCell>Vendor / note</DataTableHeaderCell>
                    <DataTableHeaderCell>Receipt ref</DataTableHeaderCell>
                    <DataTableHeaderCell>Staff</DataTableHeaderCell>
                  </tr>
                </DataTableHead>
                <DataTableBody>
                  {recordedRows.map((row) => {
                    const note = [row.vendor, row.description]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <DataTableRow key={row.id}>
                        <DataTableCell className="whitespace-nowrap tabular-nums">
                          {row.expenseDate}
                        </DataTableCell>
                        <DataTableCell className="font-medium">
                          {row.expenseNumber}
                        </DataTableCell>
                        <DataTableCell>{row.category.name}</DataTableCell>
                        <DataTableCell>
                          {paymentMethodLabel(row.method)}
                        </DataTableCell>
                        <DataTableCell className="tabular-nums">
                          {formatCents(row.amountCents)}
                        </DataTableCell>
                        <DataTableCell className="max-w-[200px] truncate text-muted">
                          {note || "-"}
                        </DataTableCell>
                        <DataTableCell className="text-muted">
                          {row.receiptReference ?? "-"}
                        </DataTableCell>
                        <DataTableCell className="text-muted">
                          {row.recordedBy.firstName} {row.recordedBy.lastName}
                        </DataTableCell>
                      </DataTableRow>
                    );
                  })}
                </DataTableBody>
              </DataTable>
            )}
          </ExpandablePanel>

          {otherIncomeQuery.isError ? (
            <ErrorState message="Could not load other income." />
          ) : null}

          {incomeSourceRows.length > 0 ? (
            <div className="flex flex-wrap gap-2 text-xs text-muted">
              {incomeSourceRows.map((s) => (
                <span
                  key={s.sourceId}
                  className="rounded-md bg-teal-50/60 px-2 py-1 tabular-nums"
                >
                  {s.name}: {s.count} · {formatCents(s.amountCents)}
                </span>
              ))}
            </div>
          ) : null}

          <ExpandablePanel
            title={
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Other income detail
                </h2>
                <p className="text-xs text-muted">{periodLabel}</p>
              </div>
            }
          >
            {recordedIncomeRows.length === 0 ? (
              <EmptyState title="No other income in this period." />
            ) : (
              <DataTable>
                <DataTableHead>
                  <tr>
                    <DataTableHeaderCell>Date</DataTableHeaderCell>
                    <DataTableHeaderCell>Income</DataTableHeaderCell>
                    <DataTableHeaderCell>Source</DataTableHeaderCell>
                    <DataTableHeaderCell>Method</DataTableHeaderCell>
                    <DataTableHeaderCell>Amount</DataTableHeaderCell>
                    <DataTableHeaderCell>From / reason</DataTableHeaderCell>
                    <DataTableHeaderCell>Receipt ref</DataTableHeaderCell>
                    <DataTableHeaderCell>Staff</DataTableHeaderCell>
                  </tr>
                </DataTableHead>
                <DataTableBody>
                  {recordedIncomeRows.map((row) => {
                    const note = [row.payer, row.notes]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <DataTableRow key={row.id}>
                        <DataTableCell className="whitespace-nowrap tabular-nums">
                          {row.incomeDate}
                        </DataTableCell>
                        <DataTableCell className="font-medium">
                          {row.incomeNumber}
                        </DataTableCell>
                        <DataTableCell>{row.source.name}</DataTableCell>
                        <DataTableCell>
                          {paymentMethodLabel(row.method)}
                        </DataTableCell>
                        <DataTableCell className="tabular-nums font-medium text-emerald-700">
                          +{formatCents(row.amountCents)}
                        </DataTableCell>
                        <DataTableCell className="max-w-[240px] truncate text-muted">
                          {note || "-"}
                        </DataTableCell>
                        <DataTableCell className="text-muted">
                          {row.receiptReference ?? "-"}
                        </DataTableCell>
                        <DataTableCell className="text-muted">
                          {row.recordedBy.firstName} {row.recordedBy.lastName}
                        </DataTableCell>
                      </DataTableRow>
                    );
                  })}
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
  positive,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
  positive?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-md border border-border bg-card px-3 py-2",
        emphasize && "border-teal-200 bg-teal-50/40",
      )}
    >
      <div className="text-2xs font-medium uppercase tracking-wide text-muted">
        {label}
      </div>
      <div
        className={cn(
          "mt-0.5 text-base font-semibold tabular-nums",
          positive ? "text-emerald-700" : "text-foreground",
        )}
      >
        {value}
      </div>
    </div>
  );
}
