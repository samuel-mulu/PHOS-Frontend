import { formatAge } from "@/lib/format/age";
import { formatCents } from "@/lib/format/money";
import { paymentMethodLabel } from "@/lib/format/payment-method";
import {
  printBlockField,
  printInlineField,
  wrapHiwetPrintDocument,
} from "@/lib/print/hiwet-print-shell";
import {
  DISCHARGE_TYPE_LABEL,
  type AdmissionDetail,
  type InpatientBill,
} from "@/types/inpatient";
import { formatDate } from "@/lib/format/date";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const when = (iso: string | null | undefined) =>
  iso ? formatDate(new Date(iso), "dd MMM yyyy HH:mm") : "";
const money = (cents: number) => escapeHtml(formatCents(cents));
const person = (u: { firstName: string; lastName: string } | null | undefined) =>
  u ? `${u.firstName} ${u.lastName}` : "";

function patientName(a: AdmissionDetail) {
  return [a.patient.firstName, a.patient.middleName, a.patient.lastName]
    .filter(Boolean)
    .join(" ");
}

const EXTRA_CSS = `
  .ip-title { font-size: 15pt; font-weight: 700; margin: 0 0 8px; letter-spacing: .02em; }
  .ip-grid { display: flex; flex-wrap: wrap; gap: 4px 0; margin-bottom: 10px; }
  .ip-table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin: 6px 0 10px; }
  .ip-table th, .ip-table td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
  .ip-table th { background: #f1f5f9; font-weight: 600; }
  .ip-table td.num, .ip-table th.num { text-align: right; white-space: nowrap; }
  .ip-table tr.total td { font-weight: 700; background: #f8fafc; }
  .ip-sign { display: flex; justify-content: space-between; gap: 24px; margin-top: 28px; }
  .ip-sign div { flex: 1; border-top: 1px solid #334155; padding-top: 4px; font-size: 9pt; }
  .ip-note { font-size: 8.5pt; color: #475569; margin-top: 6px; }
`;

function patientHeader(a: AdmissionDetail) {
  const age = formatAge(a.patient.dateOfBirth);
  return `<div class="ip-grid">
    ${printInlineField("Patient", patientName(a))}
    ${printInlineField("Patient ID", a.patient.patientNumber)}
    ${printInlineField("Sex / Age", `${a.patient.sex.replaceAll("_", " ")}${age ? ` / ${age}` : ""}`)}
    ${printInlineField("Admission No.", a.admissionNumber)}
    ${printInlineField("Ward / Bed", `${a.ward?.name ?? ""}${a.bed ? ` / Bed ${a.bed.code}` : ""}`)}
    ${printInlineField("Attending doctor", `Dr. ${person(a.attendingDoctor)}`)}
    ${printInlineField("Admitted", when(a.admittedAt))}
    ${a.dischargedAt
      ? printInlineField("Discharged", when(a.dischargedAt))
      : printInlineField("Discharge ordered", when(a.dischargeOrderedAt))}
    ${printInlineField("Length of stay", `${a.lengthOfStayDays} day${a.lengthOfStayDays === 1 ? "" : "s"}`)}
  </div>`;
}

/** A4 discharge summary on the clinic letterhead. */
export function buildDischargeSummaryHtml(input: {
  admission: AdmissionDetail;
  logoUrl?: string | null;
}) {
  const a = input.admission;
  const diagnoses = a.encounter.consultation?.diagnoses ?? [];
  const mainHtml = `
    <h2 class="ip-title">DISCHARGE SUMMARY</h2>
    ${patientHeader(a)}
    ${printBlockField("Reason for admission", a.admitReason, 2)}
    ${printBlockField(
      "Admitting diagnosis",
      a.admittingDiagnosis ??
        diagnoses.map((d) => d.label + (d.code ? ` (${d.code})` : "")).join("; "),
      2,
    )}
    ${printBlockField("Final / discharge diagnosis", a.dischargeDiagnosis ?? "", 2)}
    ${printBlockField("Course in hospital and treatment given", a.dischargeSummary ?? "", 6)}
    ${printBlockField("Condition at discharge", a.conditionAtDischarge ?? "", 1)}
    ${printBlockField("Discharge outcome", a.dischargeType ? DISCHARGE_TYPE_LABEL[a.dischargeType] : "", 1)}
    ${printBlockField("Medications and instructions at home", a.dischargeInstructions ?? "", 4)}
    ${printBlockField("Follow-up", a.followUpPlan ?? "", 2)}
    <div class="ip-sign">
      <div>Discharging doctor: Dr. ${escapeHtml(person(a.dischargeOrderedBy ?? a.attendingDoctor))}</div>
      <div>Signature &amp; stamp</div>
      <div>Date: ${escapeHtml(when(a.dischargeOrderedAt ?? a.dischargedAt) || formatDate(new Date(), "dd MMM yyyy"))}</div>
    </div>`;
  return wrapHiwetPrintDocument({
    title: `Discharge summary ${a.admissionNumber}`,
    mainHtml,
    logoUrl: input.logoUrl,
    encounterNumber: `${a.admissionNumber} · ${a.encounter.encounterNumber}`,
    sidebar: false,
    extraCss: EXTRA_CSS,
  });
}

/** Itemized inpatient bill: bed days, services, payments, balance. */
export function buildInpatientBillHtml(input: {
  admission: AdmissionDetail;
  bill: InpatientBill;
  logoUrl?: string | null;
}) {
  const { admission: a, bill } = input;
  const inv = bill.invoice;
  const s = bill.summary;
  const items = (inv?.items ?? [])
    .map(
      (item, i) => `<tr>
        <td class="num">${i + 1}</td>
        <td>${escapeHtml(item.description)}</td>
        <td>${escapeHtml(item.type.replaceAll("_", " "))}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${money(item.unitPriceCents)}</td>
        <td class="num">${money(item.totalCents)}</td>
      </tr>`,
    )
    .join("");
  const payments = (inv?.payments ?? [])
    .map(
      (p) => `<tr>
        <td>${escapeHtml(when(p.createdAt))}</td>
        <td>${escapeHtml(p.paymentNumber)}</td>
        <td>${escapeHtml(paymentMethodLabel(p.method))}</td>
        <td class="num">${money(p.amountCents - p.refundedCents)}</td>
      </tr>`,
    )
    .join("");
  const row = (label: string, cents: number, strong = false) =>
    `<tr${strong ? ' class="total"' : ""}><td>${escapeHtml(label)}</td><td class="num">${money(cents)}</td></tr>`;
  const mainHtml = `
    <h2 class="ip-title">INPATIENT BILL ${a.status === "DISCHARGED" ? "(FINAL)" : "(INTERIM)"}</h2>
    ${patientHeader(a)}
    ${printInlineField("Invoice", inv?.invoiceNumber ?? "-")}
    ${printInlineField("Printed", formatDate(new Date(), "dd MMM yyyy HH:mm"))}
    <table class="ip-table">
      <thead><tr><th class="num">#</th><th>Description</th><th>Type</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead>
      <tbody>${items || '<tr><td colspan="6">No charges yet</td></tr>'}</tbody>
    </table>
    <table class="ip-table" style="width:55%;margin-left:auto">
      <tbody>
        ${row(`Bed charges (${s.bedDays} day${s.bedDays === 1 ? "" : "s"})`, s.bedChargesCents)}
        ${s.discountCents > 0 ? row("Discount", -s.discountCents) : ""}
        ${row("Total charges", s.totalCents, true)}
        ${row("Paid", s.paidCents)}
        ${s.waivedCents > 0 ? row("Waived / free", s.waivedCents) : ""}
        ${s.deferredCents > 0 ? row("Approved pay later", Math.min(s.deferredCents, s.balanceCents)) : ""}
        ${row("Balance", s.balanceCents, true)}
        ${row("Due now", s.dueNowCents, true)}
      </tbody>
    </table>
    ${
      payments
        ? `<p class="block-label">Payments received</p>
    <table class="ip-table">
      <thead><tr><th>Date</th><th>Receipt</th><th>Method</th><th class="num">Amount</th></tr></thead>
      <tbody>${payments}</tbody>
    </table>`
        : ""
    }
    <p class="ip-note">Bed charges are counted per started 24 hours from admission time.</p>
    <div class="ip-sign">
      <div>Cashier</div>
      <div>Signature</div>
      <div>Patient / attendant</div>
    </div>`;
  return wrapHiwetPrintDocument({
    title: `Inpatient bill ${a.admissionNumber}`,
    mainHtml,
    logoUrl: input.logoUrl,
    encounterNumber: `${a.admissionNumber} · ${a.encounter.encounterNumber}`,
    sidebar: false,
    extraCss: EXTRA_CSS,
  });
}
