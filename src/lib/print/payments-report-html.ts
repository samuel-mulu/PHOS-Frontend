import {
  ADJUSTMENT_TYPE_LABEL,
  type PaymentReport,
} from "@/features/payments/report";
import { formatCents } from "@/lib/format/money";
import { paymentMethodLabel } from "@/lib/format/payment-method";
import { HIWET_BRAND } from "@/lib/print/hiwet-brand";
import { formatDate } from "@/lib/format/date";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function patientName(row: Pick<PaymentReport["rows"][number], "patient">) {
  return [row.patient.firstName, row.patient.middleName, row.patient.lastName]
    .filter(Boolean)
    .join(" ");
}

export function buildPaymentsReportHtml(input: {
  report: PaymentReport;
  fromLabel: string;
  toLabel: string;
  title?: string;
  logoUrl?: string | null;
}): string {
  const {
    report,
    fromLabel,
    toLabel,
    title = "Cashier & front desk collections",
    logoUrl = null,
  } = input;
  const { colors } = HIWET_BRAND;

  const logoHtml = logoUrl
    ? `<img class="logo" src="${logoUrl}" alt="Hiwet Clinic" />`
    : `<div class="logo-fallback">${escapeHtml(HIWET_BRAND.nameEn.charAt(0))}</div>`;

  const methodRows = Object.entries(report.totals.byMethod).sort(
    (a, b) => b[1].amountCents - a[1].amountCents,
  );

  const methodSummary = methodRows
    .map(
      ([method, stats]) =>
        `<tr><td>${escapeHtml(paymentMethodLabel(method))}</td><td class="num">${stats.count}</td><td class="num">${escapeHtml(formatCents(stats.amountCents))}</td></tr>`,
    )
    .join("");

  const detailRows = report.rows
    .map((row) => {
      const recorded = `${row.recordedBy.firstName} ${row.recordedBy.lastName}`;
      return `<tr>
        <td class="nowrap">${escapeHtml(formatDate(new Date(row.createdAt), "dd MMM yyyy HH:mm"))}</td>
        <td>${escapeHtml(row.paymentNumber)}</td>
        <td>${escapeHtml(row.invoice.invoiceNumber)}</td>
        <td>${escapeHtml(row.patient.patientNumber)}</td>
        <td>${escapeHtml(patientName(row))}</td>
        <td>${escapeHtml(paymentMethodLabel(row.method))}</td>
        <td class="num">${escapeHtml(formatCents(row.amountCents))}</td>
        <td class="num">${row.refundedCents > 0 ? escapeHtml(formatCents(row.refundedCents)) : "-"}</td>
        <td class="num"><strong>${escapeHtml(formatCents(row.netCents))}</strong></td>
        <td>${escapeHtml(recorded)}</td>
      </tr>`;
    })
    .join("");

  const adjustments = report.adjustments ?? [];
  const adjustmentRows = adjustments
    .map((a) => {
      const recorded = `${a.recordedBy.firstName} ${a.recordedBy.lastName}`;
      const requested = a.requestedBy
        ? ` (requested by Dr ${a.requestedBy.firstName} ${a.requestedBy.lastName})`
        : "";
      return `<tr>
        <td class="nowrap">${escapeHtml(formatDate(new Date(a.createdAt), "dd MMM yyyy HH:mm"))}</td>
        <td>${escapeHtml(ADJUSTMENT_TYPE_LABEL[a.type])}</td>
        <td>${escapeHtml(a.invoice.invoiceNumber)}</td>
        <td>${escapeHtml(patientName(a))}</td>
        <td class="num">${escapeHtml(formatCents(a.amountCents))}</td>
        <td>${escapeHtml(a.reason)}</td>
        <td>${escapeHtml(recorded + requested)}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body {
    font-family: "Segoe UI", system-ui, sans-serif;
    color: ${colors.ink};
    font-size: 10px;
    margin: 0;
    padding: 16px 18px;
  }
  .header {
    display: flex;
    align-items: center;
    gap: 14px;
    border-bottom: 2px solid ${colors.tealBorder};
    padding-bottom: 12px;
    margin-bottom: 14px;
  }
  .logo, .logo-fallback {
    width: 48px;
    height: 48px;
    border-radius: 999px;
    object-fit: cover;
    border: 2px solid ${colors.teal};
  }
  .logo-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #ccfbf1;
    color: ${colors.teal};
    font-weight: 800;
    font-size: 18px;
  }
  h1 { margin: 0; font-size: 18px; color: ${colors.tealDark}; }
  .sub { margin: 4px 0 0; font-size: 11px; color: ${colors.muted}; }
  .summary {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-bottom: 14px;
  }
  .tile {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 8px 10px;
    background: #f8fafc;
  }
  .tile.net { border-color: ${colors.tealBorder}; background: #f0fdfa; }
  .tile .label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.06em; color: ${colors.muted}; }
  .tile .val { margin-top: 4px; font-size: 14px; font-weight: 700; }
  h2 { font-size: 12px; margin: 16px 0 6px; color: ${colors.tealDark}; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 700; font-size: 9px; text-transform: uppercase; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .nowrap { white-space: nowrap; }
  .footer {
    margin-top: 16px;
    padding-top: 10px;
    border-top: 1px solid ${colors.tealBorder};
    text-align: center;
    font-size: 9px;
    color: ${colors.muted};
  }
  @media print {
    .tile, th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style></head><body>
  <header class="header">
    ${logoHtml}
    <div>
      <h1>${escapeHtml(HIWET_BRAND.titleBilingual)}</h1>
      <p class="sub"><strong>${escapeHtml(title)}</strong> · ${escapeHtml(fromLabel)} – ${escapeHtml(toLabel)}</p>
      <p class="sub">Generated ${escapeHtml(formatDate(new Date(), "dd MMM yyyy HH:mm"))}</p>
    </div>
  </header>

  <div class="summary">
    <div class="tile"><div class="label">Payments</div><div class="val">${report.totals.count}</div></div>
    <div class="tile"><div class="label">Collected</div><div class="val">${escapeHtml(formatCents(report.totals.amountCents))}</div></div>
    <div class="tile"><div class="label">Refunded</div><div class="val">${escapeHtml(formatCents(report.totals.refundedCents))}</div></div>
    <div class="tile net"><div class="label">Net</div><div class="val">${escapeHtml(formatCents(report.totals.netCents))}</div></div>
  </div>
  ${report.totals.debtCollectedCents ? `<p class="sub">Of which old debt collected: <strong>${escapeHtml(formatCents(report.totals.debtCollectedCents))}</strong></p>` : ""}
  <p class="sub">Waived / free (${report.totals.waivedCount ?? 0}): <strong>${escapeHtml(formatCents(report.totals.waivedCents ?? 0))}</strong> · Cancelled - left without paying (${report.totals.cancelledCount ?? 0}): <strong>${escapeHtml(formatCents(report.totals.cancelledCents ?? 0))}</strong></p>

  ${methodRows.length > 0 ? `<h2>By payment method</h2>
  <table><thead><tr><th>Method</th><th class="num">Count</th><th class="num">Amount</th></tr></thead><tbody>${methodSummary}</tbody></table>` : ""}

  <h2>Payment detail (${report.rows.length} rows)</h2>
  <table>
    <thead>
      <tr>
        <th>Date / time</th>
        <th>Payment #</th>
        <th>Invoice</th>
        <th>Patient #</th>
        <th>Patient</th>
        <th>Method</th>
        <th class="num">Amount</th>
        <th class="num">Refunded</th>
        <th class="num">Net</th>
        <th>Cashier / staff</th>
      </tr>
    </thead>
    <tbody>
      ${detailRows || `<tr><td colspan="10">No payments in this period.</td></tr>`}
    </tbody>
  </table>

  ${adjustments.length > 0 ? `<h2>Waived &amp; cancelled (${adjustments.length} rows)</h2>
  <table>
    <thead><tr><th>Date / time</th><th>Type</th><th>Invoice</th><th>Patient</th><th class="num">Amount</th><th>Reason</th><th>By</th></tr></thead>
    <tbody>${adjustmentRows}</tbody>
  </table>` : ""}

  <footer class="footer">
    ${escapeHtml(HIWET_BRAND.footerAm)} · ${escapeHtml(HIWET_BRAND.phones)} · ${escapeHtml(HIWET_BRAND.locationEn)}
  </footer>
</body></html>`;
}
