"use client";

import { useState } from "react";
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
import { useAddObservation, useObservations } from "@/features/inpatient/hooks";
import type { ObservationBody } from "@/features/inpatient/api";
import { formatDate, useCalendarSystem } from "@/lib/format/date";

const FIELDS: Array<{
  key: keyof Omit<ObservationBody, "note">;
  label: string;
  unit?: string;
  step?: string;
  min: number;
  max: number;
}> = [
  { key: "temperatureC", label: "Temp", unit: "°C", step: "0.1", min: 25, max: 45 },
  { key: "pulse", label: "Pulse", unit: "/min", min: 20, max: 250 },
  { key: "respiratoryRate", label: "Resp. rate", unit: "/min", min: 4, max: 80 },
  { key: "bpSystolic", label: "BP systolic", unit: "mmHg", min: 40, max: 300 },
  { key: "bpDiastolic", label: "BP diastolic", unit: "mmHg", min: 20, max: 200 },
  { key: "spo2", label: "SpO₂", unit: "%", min: 50, max: 100 },
  { key: "painScore", label: "Pain", unit: "0-10", min: 0, max: 10 },
  { key: "intakeMl", label: "Intake", unit: "ml", min: 0, max: 20000 },
  { key: "outputMl", label: "Output", unit: "ml", min: 0, max: 20000 },
];

const empty = () =>
  Object.fromEntries([...FIELDS.map((f) => [f.key, ""]), ["note", ""]]) as Record<
    string,
    string
  >;

/** Vitals rounds: quick entry form + history table (newest first). */
export function InpatientVitalsPanel({
  admissionId,
  canRecord,
}: {
  admissionId: string;
  canRecord: boolean;
}) {
  useCalendarSystem();
  const list = useObservations(admissionId);
  const add = useAddObservation(admissionId);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const body: ObservationBody = {};
    for (const f of FIELDS) {
      const raw = form[f.key].trim();
      if (!raw) continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < f.min || n > f.max) {
        setError(`${f.label} must be between ${f.min} and ${f.max}`);
        return;
      }
      (body as Record<string, number>)[f.key] =
        f.key === "temperatureC" ? Math.round(n * 10) / 10 : Math.round(n);
    }
    if (form.note.trim()) body.note = form.note.trim();
    if (Object.keys(body).length === 0) {
      setError("Enter at least one vital sign or a note");
      return;
    }
    setError(null);
    add.mutate(body, { onSuccess: () => setForm(empty()) });
  }

  return (
    <div className="space-y-4">
      {canRecord ? (
        <Card className="p-4">
          <form onSubmit={submit} className="space-y-3">
            <h3 className="text-sm font-semibold">Record vitals round</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {FIELDS.map((f) => (
                <div key={f.key}>
                  <Label htmlFor={`v-${f.key}`} className="text-xs">
                    {f.label} {f.unit ? <span className="text-muted">({f.unit})</span> : null}
                  </Label>
                  <Input
                    id={`v-${f.key}`}
                    type="number"
                    inputMode="decimal"
                    step={f.step ?? "1"}
                    value={form[f.key]}
                    onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <div>
              <Label htmlFor="v-note" className="text-xs">
                Nursing note (optional)
              </Label>
              <Input
                id="v-note"
                value={form.note}
                onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                placeholder="e.g. IV fluids running, tolerating oral feeds"
              />
            </div>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <div className="flex justify-end">
              <Button type="submit" disabled={add.isPending}>
                {add.isPending ? "Saving…" : "Save vitals"}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {list.isLoading ? (
        <LoadingBlock variant="list" label="Loading vitals" />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState title="No vitals recorded yet" />
      ) : (
        <DataTable>
          <DataTableHead>
            <tr>
              <DataTableHeaderCell>Time</DataTableHeaderCell>
              <DataTableHeaderCell>Temp</DataTableHeaderCell>
              <DataTableHeaderCell>Pulse</DataTableHeaderCell>
              <DataTableHeaderCell>RR</DataTableHeaderCell>
              <DataTableHeaderCell>BP</DataTableHeaderCell>
              <DataTableHeaderCell>SpO₂</DataTableHeaderCell>
              <DataTableHeaderCell>Pain</DataTableHeaderCell>
              <DataTableHeaderCell>In / Out</DataTableHeaderCell>
              <DataTableHeaderCell>Note</DataTableHeaderCell>
              <DataTableHeaderCell>By</DataTableHeaderCell>
            </tr>
          </DataTableHead>
          <DataTableBody>
            {list.data!.map((o) => (
              <DataTableRow key={o.id}>
                <DataTableCell>{formatDate(new Date(o.recordedAt), "dd MMM HH:mm")}</DataTableCell>
                <DataTableCell
                  className={Number(o.temperatureC) >= 38 ? "font-semibold text-red-600" : ""}
                >
                  {o.temperatureC != null ? `${o.temperatureC}°` : "-"}
                </DataTableCell>
                <DataTableCell>{o.pulse ?? "-"}</DataTableCell>
                <DataTableCell>{o.respiratoryRate ?? "-"}</DataTableCell>
                <DataTableCell>
                  {o.bpSystolic != null || o.bpDiastolic != null
                    ? `${o.bpSystolic ?? "?"}/${o.bpDiastolic ?? "?"}`
                    : "-"}
                </DataTableCell>
                <DataTableCell
                  className={o.spo2 != null && o.spo2 < 92 ? "font-semibold text-red-600" : ""}
                >
                  {o.spo2 != null ? `${o.spo2}%` : "-"}
                </DataTableCell>
                <DataTableCell>{o.painScore ?? "-"}</DataTableCell>
                <DataTableCell>
                  {o.intakeMl != null || o.outputMl != null
                    ? `${o.intakeMl ?? 0} / ${o.outputMl ?? 0} ml`
                    : "-"}
                </DataTableCell>
                <DataTableCell className="max-w-xs whitespace-normal">{o.note ?? ""}</DataTableCell>
                <DataTableCell>
                  {o.recordedBy.firstName} {o.recordedBy.lastName}
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTable>
      )}
    </div>
  );
}
