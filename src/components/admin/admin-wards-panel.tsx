"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
} from "@/components/shared/data-table";
import { EmptyState, ErrorState, LoadingBlock } from "@/components/shared/state-blocks";
import { StatusBadge, bedStatusBadge } from "@/components/shared/status-badge";
import { ExpandablePanel } from "@/components/shared/table-layout";
import { SELECT_CLASS } from "@/components/inpatient/inpatient-dialog";
import {
  useCreateBed,
  useCreateWard,
  useUpdateBed,
  useUpdateWard,
  useWards,
} from "@/features/inpatient/hooks";
import { formatCents } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { Ward } from "@/types/inpatient";

const toCents = (etb: string) => Math.round(Number(etb) * 100);
const byCode = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Administration → Wards & beds: two tables (wards with price, beds per ward). */
export function AdminWardsPanel() {
  const wards = useWards({ includeInactive: true });

  if (wards.isLoading) return <LoadingBlock variant="list" label="Loading wards" />;
  if (wards.isError)
    return <ErrorState message="Could not load wards." onRetry={() => void wards.refetch()} />;
  const list = wards.data ?? [];

  return (
    <div className="space-y-5">
      <WardsTable wards={list} />
      {list.length > 0 ? <BedsTable wards={list} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- wards

function WardsTable({ wards }: { wards: Ward[] }) {
  const createWard = useCreateWard();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [rate, setRate] = useState("");
  const rateCents = toCents(rate);
  const valid = code.trim() !== "" && name.trim().length >= 2 && rate !== "" && Number.isFinite(rateCents) && rateCents >= 0;

  return (
    <ExpandablePanel
      title={
        <div>
          <h2 className="text-sm font-semibold text-foreground">Wards</h2>
          <p className="text-xs text-muted">Bed price per day is charged per started 24 hours.</p>
        </div>
      }
      toolbar={
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            createWard.mutate(
              { code: code.trim(), name: name.trim(), dailyRateCents: rateCents },
              { onSuccess: () => { setCode(""); setName(""); setRate(""); } },
            );
          }}
        >
          <Input className="w-28" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (GEN)" aria-label="Ward code" />
          <Input className="min-w-48 flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ward name" aria-label="Ward name" />
          <Input className="w-40" type="number" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Price / day (ETB)" aria-label="Price per day in ETB" />
          <Button type="submit" disabled={!valid || createWard.isPending}>Add ward</Button>
        </form>
      }
    >
      {wards.length === 0 ? (
        <EmptyState title="No wards yet" description="Add a ward with its daily bed price, then add beds below." />
      ) : (
        <DataTable maxHeightClassName={false}>
          <DataTableHead>
            <tr>
              <DataTableHeaderCell>Code</DataTableHeaderCell>
              <DataTableHeaderCell>Name</DataTableHeaderCell>
              <DataTableHeaderCell>Price / day (ETB)</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Beds</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Occupied</DataTableHeaderCell>
              <DataTableHeaderCell>Status</DataTableHeaderCell>
              <DataTableHeaderCell stickyRight>Actions</DataTableHeaderCell>
            </tr>
          </DataTableHead>
          <DataTableBody>
            {wards.map((w) => <WardRow key={w.id} ward={w} />)}
          </DataTableBody>
        </DataTable>
      )}
    </ExpandablePanel>
  );
}

function WardRow({ ward }: { ward: Ward }) {
  const update = useUpdateWard();
  const [name, setName] = useState(ward.name);
  const [rate, setRate] = useState((ward.dailyRateCents / 100).toFixed(2));
  const dirty = name.trim() !== ward.name || toCents(rate) !== ward.dailyRateCents;
  const activeBeds = ward.beds.filter((b) => b.active);
  return (
    <DataTableRow className={cn(!ward.active && "opacity-60")}>
      <DataTableCell className="font-mono font-semibold">{ward.code}</DataTableCell>
      <DataTableCell>
        <Input className="h-8 min-w-48" value={name} onChange={(e) => setName(e.target.value)} aria-label={`Name of ${ward.code}`} />
      </DataTableCell>
      <DataTableCell>
        <Input className="h-8 w-32" type="number" min="0" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} aria-label={`Price per day of ${ward.code}`} />
      </DataTableCell>
      <DataTableCell className="text-right">{activeBeds.length}</DataTableCell>
      <DataTableCell className="text-right">{activeBeds.filter((b) => b.status === "OCCUPIED").length}</DataTableCell>
      <DataTableCell>
        <StatusBadge label={ward.active ? "Active" : "Inactive"} tone={ward.active ? "green" : "slate"} />
      </DataTableCell>
      <DataTableCell stickyRight>
        <div className="flex gap-1.5">
          <Button
            size="sm"
            disabled={!dirty || update.isPending}
            onClick={() => update.mutate({ id: ward.id, name: name.trim(), dailyRateCents: toCents(rate) })}
            title="New price applies to bed days posted from now on"
          >
            Save
          </Button>
          <Button size="sm" variant="ghost" disabled={update.isPending} onClick={() => update.mutate({ id: ward.id, active: !ward.active })}>
            {ward.active ? "Deactivate" : "Activate"}
          </Button>
        </div>
      </DataTableCell>
    </DataTableRow>
  );
}

// ---------------------------------------------------------------- beds

function BedsTable({ wards }: { wards: Ward[] }) {
  const addBed = useCreateBed();
  const updateBed = useUpdateBed();
  const [wardFilter, setWardFilter] = useState("");
  const [q, setQ] = useState("");
  const [newWard, setNewWard] = useState(wards.find((w) => w.active)?.id ?? "");
  const [newCode, setNewCode] = useState("");
  const [newNotes, setNewNotes] = useState("");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return wards
      .filter((w) => !wardFilter || w.id === wardFilter)
      .flatMap((w) => w.beds.map((b) => ({ ...b, ward: w })))
      .filter((b) => !needle || `bed ${b.code} ${b.notes ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => a.ward.name.localeCompare(b.ward.name) || byCode(a.code, b.code));
  }, [wards, wardFilter, q]);

  return (
    <ExpandablePanel
      title={
        <div>
          <h2 className="text-sm font-semibold text-foreground">Beds</h2>
          <p className="text-xs text-muted">Occupied beds cannot be removed. Removed beds keep their history.</p>
        </div>
      }
      toolbar={
        <div className="space-y-2">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newWard || !newCode.trim()) return;
              addBed.mutate(
                { wardId: newWard, code: newCode.trim(), notes: newNotes.trim() || undefined },
                { onSuccess: () => { setNewCode(""); setNewNotes(""); } },
              );
            }}
          >
            <select className={cn(SELECT_CLASS, "w-auto min-w-44")} value={newWard} onChange={(e) => setNewWard(e.target.value)} aria-label="Ward for new bed">
              {wards.filter((w) => w.active).map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
            <Input className="w-28" value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="Bed no." aria-label="New bed number" />
            <Input className="min-w-48 flex-1" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} placeholder="Note (optional, e.g. near window, oxygen point)" aria-label="Bed note" />
            <Button type="submit" disabled={!newWard || !newCode.trim() || addBed.isPending}>Add bed</Button>
          </form>
          <div className="flex flex-wrap items-center gap-2">
            <Input className="w-56" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search bed" aria-label="Search bed" />
            <select className={cn(SELECT_CLASS, "w-auto min-w-44")} value={wardFilter} onChange={(e) => setWardFilter(e.target.value)} aria-label="Filter by ward">
              <option value="">All wards</option>
              {wards.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
            <span className="text-xs text-muted">{rows.length} bed{rows.length === 1 ? "" : "s"}</span>
          </div>
        </div>
      }
    >
      {rows.length === 0 ? (
        <EmptyState title="No beds" description="Add beds with the form above." />
      ) : (
        <DataTable>
          <DataTableHead>
            <tr>
              <DataTableHeaderCell>Bed</DataTableHeaderCell>
              <DataTableHeaderCell>Ward</DataTableHeaderCell>
              <DataTableHeaderCell>Status</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Price / day</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Patients served</DataTableHeaderCell>
              <DataTableHeaderCell>Note</DataTableHeaderCell>
              <DataTableHeaderCell stickyRight>Actions</DataTableHeaderCell>
            </tr>
          </DataTableHead>
          <DataTableBody>
            {rows.map((b) => (
              <DataTableRow key={b.id} className={cn(!b.active && "opacity-50")}>
                <DataTableCell className="font-semibold">Bed {b.code}</DataTableCell>
                <DataTableCell>{b.ward.name}</DataTableCell>
                <DataTableCell>
                  {b.active ? bedStatusBadge(b.status) : <StatusBadge label="Removed" tone="slate" />}
                </DataTableCell>
                <DataTableCell className="text-right tabular-nums">{formatCents(b.ward.dailyRateCents)}</DataTableCell>
                <DataTableCell className="text-right tabular-nums">{b._count?.admissions ?? 0}</DataTableCell>
                <DataTableCell className="max-w-64 truncate text-muted">{b.notes ?? "-"}</DataTableCell>
                <DataTableCell stickyRight>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={updateBed.isPending || (b.active && b.status === "OCCUPIED")}
                    title={b.status === "OCCUPIED" ? "Discharge the patient first" : undefined}
                    onClick={() => updateBed.mutate({ id: b.id, active: !b.active })}
                  >
                    {b.active ? "Remove" : "Restore"}
                  </Button>
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTable>
      )}
    </ExpandablePanel>
  );
}
