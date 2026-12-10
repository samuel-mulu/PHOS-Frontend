import { format } from "date-fns";
import type { LaborAdmission, ObstetricHistory } from "@/features/maternal/types";
import { formatContractions } from "@/features/inpatient/labor";
import { formatAge } from "@/lib/format/age";
import {
  printInlineField,
  wrapHiwetPrintDocument,
} from "@/lib/print/hiwet-print-shell";
import { formatDate, formatDateOnly } from "@/lib/format/date";
import { NURSE_LABEL } from "@/lib/labels";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const txt = (v: unknown) => (v == null || v === "" ? "" : escapeHtml(String(v)));

/** Rows on the printed sheet; blank rows stay for handwriting, like the paper form. */
const MIN_ROWS = 16;

const EXTRA_CSS = `
  .labor-head .row-inline { margin-bottom: 6px; flex-wrap: nowrap; }
  .labor-head .inline-field { min-width: 0; flex: 1 1 0; }
  .labor-head .inline-field.wide { flex: 3 1 0; }
  .labor-head .inline-field.full { flex: 1 1 100%; }
  .labor-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-top: 10px; table-layout: fixed; }
  .labor-table th, .labor-table td { border: 1px solid #334155; padding: 3px 3px; text-align: center; vertical-align: middle; height: 22px; overflow-wrap: anywhere; }
  .labor-table th { background: #f1f5f9; font-weight: 700; line-height: 1.1; }
  .labor-table td.remark { text-align: left; }
  .labor-sign { display: flex; gap: 24px; margin-top: 22px; font-size: 9pt; }
  .labor-sign div { flex: 1; border-top: 1px solid #334155; padding-top: 4px; }
`;

/**
 * Hiwet "Labor follow up chart" on the clinic letterhead (header, side panel,
 * footer) - same columns as the paper form.
 */
export function buildLaborChartHtml(input: {
  patient: {
    firstName: string;
    middleName?: string | null;
    lastName: string;
    patientNumber: string;
    dateOfBirth: string | null;
  };
  labor: LaborAdmission;
  obstetric?: ObstetricHistory | null;
  admissionNumber?: string;
  wardBed?: string;
  logoUrl?: string | null;
}) {
  const { patient, labor, obstetric } = input;
  const name = [patient.firstName, patient.middleName, patient.lastName].filter(Boolean).join(" ");
  const para =
    obstetric?.term != null || obstetric?.preterm != null
      ? String((obstetric?.term ?? 0) + (obstetric?.preterm ?? 0))
      : "";
  const lnmp = obstetric?.lmp
    ? formatDateOnly(obstetric.lmp, "dd/MM/yyyy")
    : obstetric?.lmpStatus === "UNKNOWN"
      ? "Unknown"
      : "";
  const edd = obstetric?.edd ? formatDateOnly(obstetric.edd, "dd/MM/yyyy") : "";
  const f = (label: string, value: string, full = false) => printInlineField(label, value, full);
  const wide = (label: string, value: string) =>
    printInlineField(label, value).replace('class="inline-field"', 'class="inline-field wide"');

  const entries = labor.monitoringEntries ?? [];
  const filled = entries.map(
    (e) => `<tr>
      <td>${txt(formatDate(new Date(e.recordedAt), "HH:mm"))}<br/><span style="font-size:7pt;color:#64748b">${txt(format(new Date(e.recordedAt), "dd/MM"))}</span></td>
      <td>${e.systolic != null || e.diastolic != null ? `${txt(e.systolic ?? "")}/${txt(e.diastolic ?? "")}` : ""}</td>
      <td>${txt(e.respiratoryRate)}</td>
      <td>${txt(e.temperatureC)}</td>
      <td>${txt(e.pulseRate)}</td>
      <td>${e.cervicalDilatationCm != null ? `${txt(e.cervicalDilatationCm)}cm` : ""}</td>
      <td>${e.cervicalEffacementPct != null ? `${txt(e.cervicalEffacementPct)}%` : ""}</td>
      <td>${txt(e.station)}</td>
      <td>${txt(formatContractions(e))}</td>
      <td>${txt(e.fetalHeartRate)}</td>
      <td>${txt(e.membraneLiquorNote)}</td>
      <td class="remark">${txt(e.remark)}</td>
    </tr>`,
  );
  const blanks = Array.from(
    { length: Math.max(0, MIN_ROWS - entries.length) },
    () => `<tr>${"<td></td>".repeat(12)}</tr>`,
  );

  const mainHtml = `
    <h2 class="sheet-title">LABOR FOLLOW UP CHART</h2>
    <div class="labor-head">
      <div class="row-inline">
        ${wide("Name", name)}
        ${f("Age", formatAge(patient.dateOfBirth) ?? "")}
        ${f("Gra", txt(obstetric?.gravidity))}
        ${f("Para", para)}
        ${f("Abo", txt(obstetric?.abortion))}
      </div>
      <div class="row-inline">
        ${f("MRN", patient.patientNumber)}
        ${input.admissionNumber ? wide("Adm. No.", input.admissionNumber) : ""}
        ${input.wardBed ? wide("Ward / bed", input.wardBed) : ""}
      </div>
      <div class="row-inline">
        ${f("LNMP", lnmp)}
        ${f("EDD", edd)}
        ${f("GA", labor.gaWeeks != null ? `${labor.gaWeeks} wks` : "")}
      </div>
      <div class="row-inline">
        ${f("BG", obstetric?.bloodGroupRh ?? "")}
        ${f("Hgb", labor.hemoglobinGdl != null ? `${labor.hemoglobinGdl} g/dL` : "")}
      </div>
      <div class="row-inline">${f("DX", labor.diagnosis ?? "", true)}</div>
    </div>
    <table class="labor-table">
      <colgroup>
        <col style="width:8%"/><col style="width:8%"/><col style="width:5%"/><col style="width:5%"/><col style="width:5%"/>
        <col style="width:7%"/><col style="width:7%"/><col style="width:7%"/><col style="width:9%"/><col style="width:6%"/>
        <col style="width:9%"/><col style="width:24%"/>
      </colgroup>
      <thead><tr>
        <th>TIME</th><th>BP</th><th>RR</th><th>T</th><th>PR</th><th>CX<br/>dila</th><th>CX<br/>efface</th>
        <th>station</th><th>Ux<br/>cont</th><th>FHB</th><th>Mem-<br/>brane</th><th>remark</th>
      </tr></thead>
      <tbody>${[...filled, ...blanks].join("")}</tbody>
    </table>
    <div class="labor-sign">
      <div>${NURSE_LABEL}</div>
      <div>Signature</div>
      <div>Doctor</div>
    </div>`;

  return wrapHiwetPrintDocument({
    title: `Labor follow up chart - ${name}`,
    mainHtml,
    logoUrl: input.logoUrl,
    headerMetaHtml: `<strong>Date:</strong> ${escapeHtml(formatDate(new Date(labor.admittedAt), "dd/MM/yyyy"))}`,
    encounterNumber: input.admissionNumber ?? "",
    sidebar: true,
    extraCss: EXTRA_CSS,
  });
}
