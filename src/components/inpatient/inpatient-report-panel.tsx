"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateField } from "@/components/ui/date-field";
import { Label } from "@/components/ui/label";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
} from "@/components/shared/data-table";
import { StatCard } from "@/components/shared/stat-card";
import {
  EmptyState,
  ErrorState,
  LoadingBlock,
} from "@/components/shared/state-blocks";
import { admissionStatusBadge } from "@/components/shared/status-badge";
import { useInpatientReport } from "@/features/inpatient/hooks";
import { formatCents } from "@/lib/format/money";
import { wrapHiwetPrintDocument } from "@/lib/print/hiwet-print-shell";
import { loadClinicLogoDataUrl } from "@/lib/print/hiwet-brand";
import {
  DISCHARGE_TYPE_LABEL,
  type InpatientReport,
} from "@/types/inpatient";
import { patientFullName } from "./assign-bed-dialog";
import {
  formatDate,
  todayIso,
  toApiDayEnd as toApiTo,
  toApiDayStart as toApiFrom,
  useCalendarSystem,
} from "@/lib/format/date";
import { monthRangeIso } from "@/lib/calendar";

const dateLabel = (date: string) => formatDate(new Date(`${date}T12:00:00`), "dd MMM yyyy");
const fmt = (d: string | null) => (d ? formatDate(new Date(d), "dd MMM HH:mm") : "-");

const TYPE_LABEL: Record<string, string> = {
  BED: "Bed days",
  CONSULTATION: "Consultation",
  PROCEDURE: "Services",
  LAB: "Laboratory",
  MEDICINE: "Medicines",
  OTHER: "Other",
};

function esc(v: string) {
  return v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function toCsv(r: InpatientReport) {
  const head = [
    "admission",
    "patient_number",
    "patient",
    "ward",
    "bed",
    "admitted",
    "discharged",
    "outcome",
    "los_days",
    "total_etb",
    "paid_etb",
    "paid_in_period_etb",
    "waived_etb",
    "balance_etb",
  ];
  const cell = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = r.rows.map((x) =>
    [
      x.admissionNumber,
      x.patient.patientNumber,
      patientFullName(x.patient),
      x.ward?.name ?? "",
      x.bedCode ?? "",
      x.admittedAt,
      x.dischargedAt ?? "",
      x.dischargedAt ? (x.dischargeType ?? x.status) : x.status,
      x.lengthOfStayDays,
      (x.totalCents / 100).toFixed(2),
      (x.paidCents / 100).toFixed(2),
      (x.paidInPeriodCents / 100).toFixed(2),
      (x.waivedCents / 100).toFixed(2),
      (x.balanceCents / 100).toFixed(2),
    ]
      .map(cell)
      .join(","),
  );
  return [head.join(","), ...rows].join("\n");
}

async function printReport(r: InpatientReport, from: string, to: string) {
  const t = r.totals;
  const logoUrl = await loadClinicLogoDataUrl();
  const rows = r.rows
    .map(
      (x) => `<tr><td>${esc(x.admissionNumber)}</td><td>${esc(patientFullName(x.patient))}</td>
      <td>${esc(x.ward?.name ?? "")} ${esc(x.bedCode ?? "")}</td><td>${esc(fmt(x.admittedAt))}</td>
      <td>${esc(fmt(x.dischargedAt))}</td><td class="num">${x.lengthOfStayDays}</td>
      <td class="num">${esc(formatCents(x.totalCents))}</td><td class="num">${esc(formatCents(x.paidCents))}</td>
      <td class="num"><strong>${esc(formatCents(x.balanceCents))}</strong></td></tr>`,
    )
    .join("");
  const kv = (k: string, v: string) => `<tr><td>${esc(k)}</td><td class="num">${esc(v)}</td></tr>`;
  const html = wrapHiwetPrintDocument({
    title: "Inpatient report",
    logoUrl,
    sidebar: false,
    landscape: true,
    extraCss: `table{width:100%;border-collapse:collapse;font-size:9pt;margin:6px 0 12px}th,td{border:1px solid #cbd5e1;padding:3px 5px;text-align:left}th{background:#f1f5f9}.num{text-align:right;white-space:nowrap}.two{display:flex;gap:16px}.two>table{flex:1}`,
    mainHtml: `<h2 style="margin:0 0 6px">Inpatient report · ${esc(dateLabel(from))} – ${esc(dateLabel(to))}</h2>
      <div class="two"><table><tbody>
        ${kv("Admissions", String(t.admissions))}${kv("Discharges", String(t.discharges))}${kv("Deaths", String(t.deaths))}
        ${kv("Currently admitted", String(t.currentlyAdmitted))}${kv("Average length of stay", `${t.averageLengthOfStayDays} days`)}
        ${kv("Bed occupancy", `${t.occupancyPercent}% (${t.occupiedBedDays} of ${t.beds} beds)`)}
      </tbody></table><table><tbody>
        ${kv("Billed", formatCents(t.billedCents))}${kv("Collected in period", formatCents(t.collectedCents))}
        ${kv("Outstanding", formatCents(t.outstandingCents))}${kv("of which pay later", formatCents(t.payLaterCents))}
        ${kv("Waived", formatCents(t.waivedCents))}
        ${t.billedByType.map((b) => kv(`  ${TYPE_LABEL[b.type] ?? b.type}`, formatCents(b.totalCents))).join("")}
      </tbody></table></div>
      <table><thead><tr><th>Admission</th><th>Patient</th><th>Ward/bed</th><th>Admitted</th><th>Discharged</th><th class="num">Days</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Balance</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="9">No stays in this period</td></tr>'}</tbody></table>`,
  });
  const w = window.open("", "_blank", "width=1100,height=800");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => w.print(), 100);
}

/** Admissions, occupancy and inpatient money for a period. */
export function InpatientReportPanel() {
  const calendar = useCalendarSystem();
  const [from, setFrom] = useState(() => monthRangeIso(new Date(), calendar).from);
  const [to, setTo] = useState(() => monthRangeIso(new Date(), calendar).to);
  // Re-snap the default month when the header calendar flips (unless the user changed the range).
  const [rangeCalendar, setRangeCalendar] = useState(calendar);
  if (rangeCalendar !== calendar) {
    setRangeCalendar(calendar);
    const prev = monthRangeIso(new Date(), rangeCalendar);
    if (from === prev.from && to === prev.to) {
      const r = monthRangeIso(new Date(), calendar);
      setFrom(r.from);
      setTo(r.to);
    }
  }
  const report = useInpatientReport(toApiFrom(from), toApiTo(to), Boolean(from && to));
  const r = report.data;

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <Label htmlFor="ip-from" className="text-xs">From</Label>
          <DateField id="ip-from" value={from} onChange={(value) => setFrom(value)} />
        </div>
        <div>
          <Label htmlFor="ip-to" className="text-xs">To</Label>
          <DateField id="ip-to" value={to} onChange={(value) => setTo(value)} />
        </div>
        <Button variant="outline" size="sm" onClick={() => { const d = todayIso(); setFrom(d); setTo(d); }}>
          Today
        </Button>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" disabled={!r} onClick={() => r && void printReport(r, from, to)}>
            Print / PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!r}
            onClick={() => {
              if (!r) return;
              const url = URL.createObjectURL(new Blob([toCsv(r)], { type: "text/csv;charset=utf-8" }));
              const a = document.createElement("a");
              a.href = url;
              a.download = `inpatient-${from}-to-${to}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Export CSV
          </Button>
        </div>
      </div>

      {report.isLoading ? <LoadingBlock label="Loading inpatient report" /> : null}
      {report.isError ? <ErrorState message="Could not load the inpatient report." onRetry={() => void report.refetch()} /> : null}
      {r ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
            <StatCard label="Admissions" value={r.totals.admissions} />
            <StatCard label="Discharges" value={r.totals.discharges} />
            <StatCard label="In bed now" value={r.totals.currentlyAdmitted} />
            <StatCard label="Avg stay (days)" value={r.totals.averageLengthOfStayDays} />
            <StatCard label="Occupancy" value={r.totals.occupancyPercent} display={`${r.totals.occupancyPercent}%`} />
            <StatCard label="Deaths" value={r.totals.deaths} highlight />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatCard label="Billed" value={r.totals.billedCents} display={formatCents(r.totals.billedCents)} />
            <StatCard label="Collected" value={r.totals.collectedCents} display={formatCents(r.totals.collectedCents)} />
            <StatCard label="Outstanding" value={r.totals.outstandingCents} display={formatCents(r.totals.outstandingCents)} highlight />
            <StatCard label="Pay later" value={r.totals.payLaterCents} display={formatCents(r.totals.payLaterCents)} />
            <StatCard label="Waived" value={r.totals.waivedCents} display={formatCents(r.totals.waivedCents)} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Billed by type</h3>
              <ul className="space-y-1 text-sm">
                {r.totals.billedByType.map((b) => (
                  <li key={b.type} className="flex justify-between">
                    <span>{TYPE_LABEL[b.type] ?? b.type}</span>
                    <span className="font-medium tabular-nums">{formatCents(b.totalCents)}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-4">
              <h3 className="mb-2 text-sm font-semibold">Discharge outcomes</h3>
              <ul className="space-y-1 text-sm">
                {r.totals.byDischargeType.length === 0 ? <li className="text-muted">No discharges</li> : null}
                {r.totals.byDischargeType.map((d) => (
                  <li key={d.type} className="flex justify-between">
                    <span>{DISCHARGE_TYPE_LABEL[d.type]}</span>
                    <span className="font-medium">{d.count}</span>
                  </li>
                ))}
                <li className="flex justify-between border-t border-border pt-1 text-muted">
                  <span>Admitted M / F</span>
                  <span>
                    {r.totals.bySex.admitted.M} / {r.totals.bySex.admitted.F}
                  </span>
                </li>
              </ul>
            </Card>
          </div>
          {r.rows.length === 0 ? (
            <EmptyState title="No inpatient stays in this period" />
          ) : (
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell>Admission</DataTableHeaderCell>
                  <DataTableHeaderCell>Patient</DataTableHeaderCell>
                  <DataTableHeaderCell>Ward / bed</DataTableHeaderCell>
                  <DataTableHeaderCell>Admitted</DataTableHeaderCell>
                  <DataTableHeaderCell>Discharged</DataTableHeaderCell>
                  <DataTableHeaderCell>Status</DataTableHeaderCell>
                  <DataTableHeaderCell className="text-right">Days</DataTableHeaderCell>
                  <DataTableHeaderCell className="text-right">Total</DataTableHeaderCell>
                  <DataTableHeaderCell className="text-right">Paid</DataTableHeaderCell>
                  <DataTableHeaderCell className="text-right">Balance</DataTableHeaderCell>
                </tr>
              </DataTableHead>
              <DataTableBody>
                {r.rows.map((x) => (
                  <DataTableRow key={x.admissionId}>
                    <DataTableCell>{x.admissionNumber}</DataTableCell>
                    <DataTableCell>{patientFullName(x.patient)}</DataTableCell>
                    <DataTableCell>{x.ward ? `${x.ward.name} / ${x.bedCode ?? "-"}` : "-"}</DataTableCell>
                    <DataTableCell>{fmt(x.admittedAt)}</DataTableCell>
                    <DataTableCell>{fmt(x.dischargedAt)}</DataTableCell>
                    <DataTableCell>
                      {x.dischargedAt && x.dischargeType
                        ? DISCHARGE_TYPE_LABEL[x.dischargeType]
                        : admissionStatusBadge(x.status)}
                    </DataTableCell>
                    <DataTableCell className="text-right">{x.lengthOfStayDays}</DataTableCell>
                    <DataTableCell className="text-right">{formatCents(x.totalCents)}</DataTableCell>
                    <DataTableCell className="text-right">{formatCents(x.paidCents)}</DataTableCell>
                    <DataTableCell className="text-right font-semibold">{formatCents(x.balanceCents)}</DataTableCell>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          )}
        </>
      ) : null}
    </div>
  );
}
