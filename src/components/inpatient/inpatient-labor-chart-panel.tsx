"use client";

import { useState } from "react";
import { format, subDays } from "date-fns";
import { Baby, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { LoadingBlock } from "@/components/shared/state-blocks";
import {
  formatContractions,
  useAddLaborRow,
  useSaveLaborHeader,
  type LaborRowBody,
  type ObstetricHeaderBody,
} from "@/features/inpatient/labor";
import { useLabor, usePatientMaternal } from "@/features/maternal/hooks";
import type { LaborAdmission, ObstetricHistory } from "@/features/maternal/types";
import { formatAge } from "@/lib/format/age";
import { loadClinicLogoDataUrl } from "@/lib/print/hiwet-brand";
import { buildLaborChartHtml } from "@/lib/print/labor-chart-html";
import { cn } from "@/lib/utils";
import type { AdmissionDetail } from "@/types/inpatient";
import { formatDate, formatDateOnly, useCalendarSystem } from "@/lib/format/date";

const MEMBRANE_OPTIONS = ["Intact", "Ruptured - clear", "Ruptured - meconium", "Ruptured - blood stained"];

/** Digital "Labor follow up chart" (same fields as the Hiwet paper form). */
export function InpatientLaborChartPanel({
  admission,
  canRecord,
}: {
  admission: AdmissionDetail;
  canRecord: boolean;
}) {
  useCalendarSystem();
  const encounterId = admission.encounterId;
  const patientId = admission.patient.id;
  const labor = useLabor(encounterId);
  const maternal = usePatientMaternal(patientId);
  const saveHeader = useSaveLaborHeader(encounterId, patientId);
  const open = admission.status === "ADMITTED" || admission.status === "DISCHARGE_PENDING";

  if (labor.isLoading || maternal.isLoading) return <LoadingBlock label="Loading labor chart" />;
  const record = labor.data ?? null;
  const obstetric = maternal.data?.obstetricHistory ?? null;

  if (!record)
    return (
      <Card className="flex flex-wrap items-center gap-3 p-5">
        <Baby className="h-6 w-6 text-muted" />
        <div className="mr-auto">
          <p className="font-semibold">No labor follow-up chart yet</p>
          <p className="text-sm text-muted">
            Start it when the mother is in labor. Rows are filled like the paper chart: time, BP, RR, T, PR, cervix, station, contractions, FHB, membrane, remark.
          </p>
        </div>
        {canRecord && open ? (
          <Button
            disabled={saveHeader.isPending}
            onClick={() =>
              saveHeader.mutate({
                labor: {
                  admittedAt: admission.admittedAt ?? new Date().toISOString(),
                  diagnosis: admission.admittingDiagnosis ?? undefined,
                },
                obstetric: null,
              })
            }
          >
            Start labor chart
          </Button>
        ) : null}
      </Card>
    );

  return (
    <div className="space-y-4">
      <ChartHeader
        key={`${record.updatedAt ?? ""}-${obstetric?.updatedAt ?? ""}`}
        admission={admission}
        labor={record}
        obstetric={obstetric}
        canEdit={canRecord && open}
        saving={saveHeader.isPending}
        onSave={(body) => saveHeader.mutate(body)}
      />
      <ChartTable admission={admission} labor={record} obstetric={obstetric} canAdd={canRecord && open} />
    </div>
  );
}

// ---------------------------------------------------------------- header

function ChartHeader({
  admission,
  labor,
  obstetric,
  canEdit,
  saving,
  onSave,
}: {
  admission: AdmissionDetail;
  labor: LaborAdmission;
  obstetric: ObstetricHistory | null;
  canEdit: boolean;
  saving: boolean;
  onSave: (body: { labor: { gaWeeks?: number; hemoglobinGdl?: number; diagnosis?: string }; obstetric: ObstetricHeaderBody | null }) => void;
}) {
  const para = (obstetric?.term ?? 0) + (obstetric?.preterm ?? 0);
  const initial = {
    gravidity: obstetric?.gravidity?.toString() ?? "",
    para: obstetric?.term != null || obstetric?.preterm != null ? String(para) : "",
    abortion: obstetric?.abortion?.toString() ?? "",
    lmp: obstetric?.lmp ? obstetric.lmp.slice(0, 10) : "",
    lmpUnknown: obstetric?.lmpStatus === "UNKNOWN" && !obstetric?.lmp,
    bloodGroup: obstetric?.bloodGroupRh ?? "",
    gaWeeks: labor.gaWeeks?.toString() ?? "",
    hgb: labor.hemoglobinGdl != null ? String(labor.hemoglobinGdl) : "",
    diagnosis: labor.diagnosis ?? "",
  };
  const [form, setForm] = useState(initial);
  const [lmpTouched, setLmpTouched] = useState(false);
  const set = (k: keyof typeof initial) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));

  function save() {
    const obstetricBody: ObstetricHeaderBody = {};
    if (form.gravidity !== initial.gravidity && num(form.gravidity) != null) obstetricBody.gravidity = num(form.gravidity);
    if (form.abortion !== initial.abortion && num(form.abortion) != null) obstetricBody.abortion = num(form.abortion);
    if (form.para !== initial.para && num(form.para) != null)
      obstetricBody.term = Math.max(0, num(form.para)! - (obstetric?.preterm ?? 0));
    if (form.bloodGroup !== initial.bloodGroup) obstetricBody.bloodGroupRh = form.bloodGroup.trim();
    // Only send dating when changed: an "unknown" LMP clears EDD on the server.
    if (lmpTouched) {
      if (form.lmpUnknown) Object.assign(obstetricBody, { lmp: null, lmpStatus: "UNKNOWN" as const });
      else if (form.lmp) Object.assign(obstetricBody, { lmp: form.lmp, lmpStatus: "KNOWN" as const });
    }
    onSave({
      labor: {
        gaWeeks: num(form.gaWeeks),
        hemoglobinGdl: num(form.hgb),
        diagnosis: form.diagnosis.trim() || undefined,
      },
      obstetric: obstetricBody,
    });
    setLmpTouched(false);
  }

  const p = admission.patient;
  const name = [p.firstName, p.middleName, p.lastName].filter(Boolean).join(" ");
  const field = "h-8";

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide">Labor follow up chart</h3>
        <span className="text-sm text-muted">Date: {formatDate(new Date(labor.admittedAt), "dd/MM/yyyy")}</span>
      </div>
      <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-6">
        <Info label="Name" value={name} className="lg:col-span-2" />
        <Info label="Age" value={formatAge(p.dateOfBirth) ?? "-"} />
        <Field label="Gravida" id="lc-g"><Input id="lc-g" className={field} type="number" min="0" value={form.gravidity} onChange={set("gravidity")} disabled={!canEdit} /></Field>
        <Field label="Para" id="lc-p"><Input id="lc-p" className={field} type="number" min="0" value={form.para} onChange={set("para")} disabled={!canEdit} /></Field>
        <Field label="Abortion" id="lc-a"><Input id="lc-a" className={field} type="number" min="0" value={form.abortion} onChange={set("abortion")} disabled={!canEdit} /></Field>

        <Field label="LNMP" id="lc-lmp" className="lg:col-span-2">
          <div className="flex items-center gap-2">
            <DateField
              id="lc-lmp"
              className={field}
              value={form.lmp}
              disabled={!canEdit || form.lmpUnknown}
              onChange={(value) => {
                setLmpTouched(true);
                setForm((p) => ({ ...p, lmp: value }));
              }}
            />
            <label className="flex items-center gap-1 whitespace-nowrap text-xs">
              <input
                type="checkbox"
                checked={form.lmpUnknown}
                disabled={!canEdit}
                onChange={(e) => {
                  setLmpTouched(true);
                  set("lmpUnknown")(e);
                }}
              />
              Unknown
            </label>
          </div>
        </Field>
        <Info label="EDD" value={obstetric?.edd ? formatDateOnly(obstetric.edd, "dd/MM/yyyy") : "-"} />
        <Field label="GA (weeks)" id="lc-ga"><Input id="lc-ga" className={field} type="number" min="0" max="45" value={form.gaWeeks} onChange={set("gaWeeks")} disabled={!canEdit} /></Field>
        <Field label="Blood group" id="lc-bg"><Input id="lc-bg" className={field} value={form.bloodGroup} onChange={set("bloodGroup")} placeholder="O+ve" disabled={!canEdit} /></Field>
        <Field label="Hgb (g/dL)" id="lc-hgb"><Input id="lc-hgb" className={field} type="number" step="0.1" value={form.hgb} onChange={set("hgb")} disabled={!canEdit} /></Field>

        <Field label="Diagnosis (Dx)" id="lc-dx" className="sm:col-span-2 lg:col-span-6">
          <Input id="lc-dx" className={field} value={form.diagnosis} onChange={set("diagnosis")} placeholder="e.g. Latent first stage of labor" disabled={!canEdit} />
        </Field>
      </div>
      {canEdit ? (
        <div className="flex justify-end">
          <Button size="sm" disabled={!dirty || saving} onClick={save}>
            {saving ? "Saving…" : "Save header"}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function Field({ label, id, className, children }: { label: string; id: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <Label htmlFor={id} className="text-xs text-muted">{label}</Label>
      {children}
    </div>
  );
}

function Info({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-xs text-muted">{label}</p>
      <p className="flex h-8 items-center font-medium">{value}</p>
    </div>
  );
}

// ---------------------------------------------------------------- table

const EMPTY_ROW = {
  time: "",
  bp: "",
  rr: "",
  t: "",
  pr: "",
  dila: "",
  eff: "",
  station: "",
  uxPer10: "",
  uxSec: "",
  fhb: "",
  membrane: "",
  remark: "",
};

/** HH:mm today; a time later than now means last night. */
function timeToIso(time: string) {
  const [h, m] = time.split(":").map(Number);
  let d = new Date();
  d.setHours(h, m, 0, 0);
  if (d.getTime() > Date.now() + 5 * 60_000) d = subDays(d, 1);
  return d.toISOString();
}

function ChartTable({
  admission,
  labor,
  obstetric,
  canAdd,
}: {
  admission: AdmissionDetail;
  labor: LaborAdmission;
  obstetric: ObstetricHistory | null;
  canAdd: boolean;
}) {
  const add = useAddLaborRow(admission.encounterId, admission.patient.id);
  const [row, setRow] = useState({ ...EMPTY_ROW, time: format(new Date(), "HH:mm") });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof EMPTY_ROW) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRow((p) => ({ ...p, [k]: e.target.value }));
  const entries = labor.monitoringEntries ?? [];

  function submit() {
    const n = (v: string) => (v.trim() === "" ? undefined : Number(v));
    const body: LaborRowBody = { recordedAt: timeToIso(row.time || format(new Date(), "HH:mm")) };
    if (row.bp.trim()) {
      const m = row.bp.trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
      if (!m) return setError("BP must look like 120/80");
      body.systolic = Number(m[1]);
      body.diastolic = Number(m[2]);
    }
    Object.assign(body, {
      respiratoryRate: n(row.rr),
      temperatureC: n(row.t),
      pulseRate: n(row.pr),
      cervicalDilatationCm: n(row.dila),
      cervicalEffacementPct: n(row.eff),
      station: row.station.trim() || undefined,
      contractionsPer10Min: n(row.uxPer10),
      contractionDurationSec: n(row.uxSec),
      fetalHeartRate: n(row.fhb),
      membraneLiquorNote: row.membrane.trim() || undefined,
      remark: row.remark.trim() || undefined,
    });
    const filled = Object.entries(body).filter(([k, v]) => k !== "recordedAt" && v !== undefined);
    if (filled.length === 0) return setError("Fill at least one column");
    if (filled.some(([, v]) => typeof v === "number" && !Number.isFinite(v)))
      return setError("Numbers only in the number columns");
    setError(null);
    add.mutate(body, { onSuccess: () => setRow({ ...EMPTY_ROW, time: format(new Date(), "HH:mm") }) });
  }

  async function print() {
    const logoUrl = await loadClinicLogoDataUrl();
    const html = buildLaborChartHtml({
      patient: admission.patient,
      labor,
      obstetric,
      admissionNumber: admission.admissionNumber,
      wardBed: admission.ward ? `${admission.ward.name} / Bed ${admission.bed?.code ?? "-"}` : undefined,
      logoUrl,
    });
    const w = window.open("", "_blank", "width=900,height=1100");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    window.setTimeout(() => w.print(), 120);
  }

  const cell = "h-8 px-1.5 text-center text-xs";
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Follow-up ({entries.length} row{entries.length === 1 ? "" : "s"})</h3>
        <Button size="sm" variant="outline" onClick={() => void print()}>
          <Printer className="mr-1 h-4 w-4" /> Print labor chart
        </Button>
      </div>
      <DataTable maxHeightClassName="max-h-[60vh]" className="[&_table]:min-w-[900px] [&_td]:px-1.5 [&_th]:px-1.5">
        <DataTableHead>
          <tr>
            {["Time", "BP", "RR", "T", "PR", "CX dila (cm)", "CX eff. (%)", "Station", "Ux cont (/10 · sec)", "FHB", "Membrane", "Remark"].map((h) => (
              <DataTableHeaderCell key={h} className="whitespace-normal text-center">{h}</DataTableHeaderCell>
            ))}
          </tr>
        </DataTableHead>
        <DataTableBody>
          {entries.map((e) => (
            <DataTableRow key={e.id}>
              <DataTableCell className="text-center">
                <span title={e.recordedBy ? `Recorded by ${e.recordedBy.firstName} ${e.recordedBy.lastName}` : undefined}>
                  {format(new Date(e.recordedAt), "HH:mm")}
                  <span className="block text-2xs text-muted">{formatDate(new Date(e.recordedAt), "dd MMM")}</span>
                </span>
              </DataTableCell>
              <DataTableCell className="text-center">{e.systolic != null ? `${e.systolic}/${e.diastolic ?? "?"}` : ""}</DataTableCell>
              <DataTableCell className="text-center">{e.respiratoryRate ?? ""}</DataTableCell>
              <DataTableCell className={cn("text-center", Number(e.temperatureC) >= 38 && "font-semibold text-red-600")}>{e.temperatureC ?? ""}</DataTableCell>
              <DataTableCell className="text-center">{e.pulseRate ?? ""}</DataTableCell>
              <DataTableCell className="text-center">{e.cervicalDilatationCm ?? ""}</DataTableCell>
              <DataTableCell className="text-center">{e.cervicalEffacementPct ?? ""}</DataTableCell>
              <DataTableCell className="text-center">{e.station ?? ""}</DataTableCell>
              <DataTableCell className="text-center">{formatContractions(e)}</DataTableCell>
              <DataTableCell
                className={cn(
                  "text-center",
                  e.fetalHeartRate != null && (e.fetalHeartRate < 110 || e.fetalHeartRate > 160) && "font-semibold text-red-600",
                )}
              >
                {e.fetalHeartRate ?? ""}
              </DataTableCell>
              <DataTableCell className="text-center">{e.membraneLiquorNote ?? ""}</DataTableCell>
              <DataTableCell className="max-w-56 whitespace-normal">{e.remark ?? e.medicationNote ?? ""}</DataTableCell>
            </DataTableRow>
          ))}
          {canAdd ? (
            <DataTableRow className="bg-teal-50/60 dark:bg-teal-950/20">
              <DataTableCell className="px-1"><Input aria-label="Time" type="time" className={cn(cell, "w-[5.5rem]")} value={row.time} onChange={set("time")} /></DataTableCell>
              <DataTableCell className="px-1"><Input aria-label="BP" className={cn(cell, "w-[4.5rem]")} value={row.bp} onChange={set("bp")} placeholder="120/80" /></DataTableCell>
              <DataTableCell className="px-1"><Input aria-label="RR" type="number" className={cn(cell, "w-12")} value={row.rr} onChange={set("rr")} /></DataTableCell>
              <DataTableCell className="px-1"><Input aria-label="Temperature" type="number" step="0.1" className={cn(cell, "w-12")} value={row.t} onChange={set("t")} /></DataTableCell>
              <DataTableCell className="px-1"><Input aria-label="Pulse" type="number" className={cn(cell, "w-12")} value={row.pr} onChange={set("pr")} /></DataTableCell>
              <DataTableCell className="px-1"><Input aria-label="Cervix dilatation cm" type="number" step="0.5" min="0" max="10" className={cn(cell, "w-12")} value={row.dila} onChange={set("dila")} /></DataTableCell>
              <DataTableCell className="px-1"><Input aria-label="Cervix effacement %" type="number" min="0" max="100" className={cn(cell, "w-12")} value={row.eff} onChange={set("eff")} /></DataTableCell>
              <DataTableCell className="px-1"><Input aria-label="Station" className={cn(cell, "w-12")} value={row.station} onChange={set("station")} placeholder="-2" /></DataTableCell>
              <DataTableCell className="px-1">
                <div className="flex items-center gap-1">
                  <Input aria-label="Contractions per 10 min" type="number" min="0" max="20" className={cn(cell, "w-11")} value={row.uxPer10} onChange={set("uxPer10")} placeholder="3" />
                  <span className="text-2xs text-muted">/10</span>
                  <Input aria-label="Contraction seconds" type="number" min="0" max="120" className={cn(cell, "w-12")} value={row.uxSec} onChange={set("uxSec")} placeholder="sec" />
                </div>
              </DataTableCell>
              <DataTableCell className="px-1"><Input aria-label="Fetal heart beat" type="number" className={cn(cell, "w-12")} value={row.fhb} onChange={set("fhb")} /></DataTableCell>
              <DataTableCell className="px-1">
                <Input aria-label="Membrane" list="lc-membrane" className={cn(cell, "w-28")} value={row.membrane} onChange={set("membrane")} />
                <datalist id="lc-membrane">
                  {MEMBRANE_OPTIONS.map((m) => <option key={m} value={m} />)}
                </datalist>
              </DataTableCell>
              <DataTableCell className="px-1">
                <Input
                  aria-label="Remark"
                  className={cn(cell, "w-36 text-left")}
                  value={row.remark}
                  onChange={set("remark")}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
                  placeholder="e.g. linked to CID"
                />
              </DataTableCell>
            </DataTableRow>
          ) : null}
        </DataTableBody>
      </DataTable>
      {canAdd ? (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {error ? <p className="mr-auto text-sm text-red-600">{error}</p> : null}
          <span className="text-xs text-muted">Fill the highlighted row like the paper chart, then</span>
          <Button size="sm" disabled={add.isPending} onClick={submit}>
            {add.isPending ? "Adding…" : "Add row"}
          </Button>
        </div>
      ) : null}
      <p className="text-xs text-muted">
        FHB outside 110-160 and temperature ≥ 38 °C are shown in red. The doctor sees the same chart in the consultation&apos;s Maternal tab.
      </p>
    </Card>
  );
}
