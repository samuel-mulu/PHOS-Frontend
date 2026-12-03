"use client";

import { loadClinicLogoDataUrl } from "@/lib/print/hiwet-brand";
import {
  buildDischargeSummaryHtml,
  buildInpatientBillHtml,
} from "@/lib/print/inpatient-print-html";
import type { AdmissionDetail, InpatientBill } from "@/types/inpatient";

async function openAndPrint(html: string) {
  const w = window.open("", "_blank", "width=900,height=1100");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  window.setTimeout(() => w.print(), 120);
}

export async function printDischargeSummary(admission: AdmissionDetail) {
  const logoUrl = await loadClinicLogoDataUrl();
  await openAndPrint(buildDischargeSummaryHtml({ admission, logoUrl }));
}

export async function printInpatientBill(
  admission: AdmissionDetail,
  bill: InpatientBill,
) {
  const logoUrl = await loadClinicLogoDataUrl();
  await openAndPrint(buildInpatientBillHtml({ admission, bill, logoUrl }));
}
