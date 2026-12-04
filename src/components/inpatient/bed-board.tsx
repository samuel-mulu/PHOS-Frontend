"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BedDouble, History, Search, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  WorkspacePageSkeleton,
} from "@/components/shared/state-blocks";
import {
  admissionStatusBadge,
  bedStatusBadge,
} from "@/components/shared/status-badge";
import { ExpandablePanel } from "@/components/shared/table-layout";
import { useCurrentUser } from "@/features/auth/hooks";
import {
  useAdmissions,
  useCancelAdmission,
  useOccupancy,
  useSetBedStatus,
  useWards,
} from "@/features/inpatient/hooks";
import { invoiceBalance } from "@/lib/billing/invoice-state";
import { formatAge } from "@/lib/format/age";
import { formatCents } from "@/lib/format/money";
import { formatWaitingSince } from "@/lib/format/wait-time";
import {
  canAssignBed,
  canManageWards,
  canRecordInpatientCare,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { Admission, Bed, Ward } from "@/types/inpatient";
import { AssignBedDialog, patientFullName } from "./assign-bed-dialog";
import { InpatientDialog, SELECT_CLASS } from "./inpatient-dialog";
import { formatDate, useCalendarSystem } from "@/lib/format/date";

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVE = "PENDING_BED,ADMITTED,DISCHARGE_PENDING";
const ALL = "PENDING_BED,ADMITTED,DISCHARGE_PENDING,DISCHARGED";

/** Patients-tab status filter → API status list. */
const PATIENT_STATUS: Array<{ value: string; label: string; api: string }> = [
  { value: "active", label: "In hospital (active)", api: ACTIVE },
  { value: "PENDING_BED", label: "Waiting for bed", api: "PENDING_BED" },
  { value: "ADMITTED", label: "Admitted", api: "ADMITTED" },
  { value: "DISCHARGE_PENDING", label: "Discharge ordered", api: "DISCHARGE_PENDING" },
  { value: "DISCHARGED", label: "Discharged", api: "DISCHARGED" },
  { value: "all", label: "All (incl. discharged)", api: ALL },
];

const BED_STATUS = [
  { value: "", label: "All statuses" },
  { value: "AVAILABLE", label: "Available" },
  { value: "OCCUPIED", label: "Occupied" },
  { value: "CLEANING", label: "Cleaning" },
  { value: "MAINTENANCE", label: "Out of service" },
];

type Tab = "patients" | "beds";
type BedRow = Bed & { ward: Ward };

function daysSince(iso: string | null) {
  if (!iso) return 0;
  return Math.max(1, Math.ceil((Date.now() - new Date(iso).getTime()) / DAY_MS));
}

const when = (iso: string | null) => (iso ? formatDate(new Date(iso), "dd MMM HH:mm") : "-");
const byCode = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** Filters live in the URL so links (KPI tiles, bed history) open the right view. */
function useBoardFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab: Tab = params.get("tab") === "beds" ? "beds" : "patients";
  const status = params.get("status") ?? "active";
  const ward = params.get("ward") ?? "";
  const bed = params.get("bed") ?? "";
  const bedStatus = params.get("bstatus") ?? "";
  function set(next: Record<string, string | null>) {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) q.set(k, v);
      else q.delete(k);
    }
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  }
  return { tab, status, ward, bed, bedStatus, set };
}

/** Inpatient workspace: patient list and bed list, both filterable tables. */
export function BedBoard() {
  useCalendarSystem();
  const { data: user } = useCurrentUser();
  const role = user?.role;
  const f = useBoardFilters();
  const wards = useWards({ poll: true });
  const occupancy = useOccupancy();
  const pending = useAdmissions({ status: "PENDING_BED" }, { poll: true });
  const settling = useAdmissions({ status: "DISCHARGE_PENDING" }, { poll: true });

  const [assignFor, setAssignFor] = useState<Admission | null>(null);
  const [assignBedId, setAssignBedId] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<Admission | null>(null);

  const mayAssign = role != null && canAssignBed(role);
  const mayCancel = role != null && canRecordInpatientCare(role);

  if (wards.isLoading) return <WorkspacePageSkeleton />;
  if (wards.isError)
    return <ErrorState message="Could not load wards." onRetry={() => void wards.refetch()} />;

  const t = occupancy.data?.totals;
  const pendingList = pending.data ?? [];
  const wardList = wards.data ?? [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <BedDouble className="h-5 w-5" aria-hidden /> Inpatient
          </h1>
          <p className="text-sm text-muted">
            Admitted patients and ward beds. Click a number to filter.
          </p>
        </div>
        {role != null && canManageWards(role) ? (
          <Link href="/admin?tab=wards">
            <Button variant="outline" size="sm">Wards &amp; beds setup</Button>
          </Link>
        ) : null}
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Waiting for bed" value={pendingList.length} highlight href="/inpatient?tab=patients&status=PENDING_BED" />
        <StatCard label="Admitted" value={t?.OCCUPIED ?? 0} href="/inpatient?tab=patients&status=ADMITTED" />
        <StatCard label="Ready to settle" value={settling.data?.length ?? 0} highlight href="/inpatient?tab=patients&status=DISCHARGE_PENDING" />
        <StatCard label="Free beds" value={t?.AVAILABLE ?? 0} href="/inpatient?tab=beds&bstatus=AVAILABLE" />
        <StatCard label="Cleaning" value={t?.CLEANING ?? 0} highlight href="/inpatient?tab=beds&bstatus=CLEANING" />
        <StatCard label="Total beds" value={t?.total ?? 0} href="/inpatient?tab=beds" />
      </div>

      <nav className="flex gap-1 border-b border-border" aria-label="Inpatient views">
        {(
          [
            ["patients", "Patients"],
            ["beds", "Beds"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => f.set({ tab: id })}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-medium",
              f.tab === id
                ? "border-teal-700 text-foreground"
                : "border-transparent text-muted hover:text-foreground",
            )}
          >
            {label}
            {id === "patients" && pendingList.length > 0 ? (
              <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-xs font-bold text-white">
                {pendingList.length}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      {wardList.length === 0 ? (
        <EmptyState
          title="No wards set up yet"
          description="An administrator adds wards, daily bed prices and beds under Administration → Wards & beds."
        />
      ) : f.tab === "patients" ? (
        <PatientsTable
          wards={wardList}
          filters={f}
          mayAssign={mayAssign}
          mayCancel={mayCancel}
          onAssign={setAssignFor}
          onCancel={setCancelFor}
        />
      ) : (
        <BedsTable
          wards={wardList}
          filters={f}
          mayAssign={mayAssign}
          hasPending={pendingList.length > 0}
          onAdmitHere={(bed) => setAssignBedId(bed.id)}
        />
      )}

      <AssignBedDialog open={assignFor != null} admission={assignFor} onClose={() => setAssignFor(null)} />
      <AssignBedDialog
        open={assignBedId != null}
        bedId={assignBedId}
        pending={pendingList}
        onClose={() => setAssignBedId(null)}
      />
      <CancelAdmissionDialog admission={cancelFor} onClose={() => setCancelFor(null)} />
    </div>
  );
}

// ---------------------------------------------------------------- toolbar

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative min-w-56 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
        aria-label={placeholder}
      />
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <select
      aria-label={label}
      className={cn(SELECT_CLASS, "w-auto min-w-40", className)}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {children}
    </select>
  );
}

function ResultCount({ shown, total, onClear }: { shown: number; total: number; onClear?: () => void }) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      <span>
        {shown === total ? `${total} row${total === 1 ? "" : "s"}` : `${shown} of ${total}`}
      </span>
      {onClear ? (
        <button type="button" onClick={onClear} className="inline-flex items-center gap-0.5 text-teal-700 hover:underline">
          <X className="h-3 w-3" /> Clear filters
        </button>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- patients

function PatientsTable({
  wards,
  filters: f,
  mayAssign,
  mayCancel,
  onAssign,
  onCancel,
}: {
  wards: Ward[];
  filters: ReturnType<typeof useBoardFilters>;
  mayAssign: boolean;
  mayCancel: boolean;
  onAssign: (a: Admission) => void;
  onCancel: (a: Admission) => void;
}) {
  const [q, setQ] = useState("");
  const statusApi = PATIENT_STATUS.find((s) => s.value === f.status)?.api ?? ACTIVE;
  const list = useAdmissions({ status: statusApi, bedId: f.bed || undefined }, { poll: true });
  const bedsOfWard = useMemo(
    () => wards.filter((w) => !f.ward || w.id === f.ward).flatMap((w) => w.beds.map((b) => ({ ...b, ward: w }))),
    [wards, f.ward],
  );

  const all = useMemo(() => list.data ?? [], [list.data]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((a) => !f.ward || a.ward?.id === f.ward || (!a.ward && a.requestedWard?.id === f.ward))
      .filter(
        (a) =>
          !needle ||
          [patientFullName(a.patient), a.patient.patientNumber, a.admissionNumber, a.patient.phone ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(needle),
      )
      // Waiting for a bed first, then ready to settle, then by newest.
      .sort(
        (a, b) =>
          rank(a.status) - rank(b.status) ||
          new Date(b.admittedAt ?? b.orderedAt).getTime() - new Date(a.admittedAt ?? a.orderedAt).getTime(),
      );
  }, [all, f.ward, q]);
  const filtered = q.trim() !== "" || f.ward !== "" || f.bed !== "" || f.status !== "active";

  return (
    <ExpandablePanel
      title="Patients"
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} placeholder="Search name, patient ID, admission no." />
          <FilterSelect label="Status" value={f.status} onChange={(v) => f.set({ status: v === "active" ? null : v })}>
            {PATIENT_STATUS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </FilterSelect>
          <FilterSelect label="Ward" value={f.ward} onChange={(v) => f.set({ ward: v || null, bed: null })}>
            <option value="">All wards</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </FilterSelect>
          <FilterSelect label="Bed" value={f.bed} onChange={(v) => f.set({ bed: v || null })}>
            <option value="">All beds</option>
            {bedsOfWard.map((b) => (
              <option key={b.id} value={b.id}>
                {f.ward ? "" : `${b.ward.name} · `}Bed {b.code}
              </option>
            ))}
          </FilterSelect>
          <ResultCount
            shown={rows.length}
            total={all.length}
            onClear={
              filtered
                ? () => {
                    setQ("");
                    f.set({ status: null, ward: null, bed: null });
                  }
                : undefined
            }
          />
        </div>
      }
    >
      {list.isLoading ? (
        <LoadingBlock variant="list" label="Loading patients" />
      ) : rows.length === 0 ? (
        <EmptyState
          title={filtered ? "No patients match these filters" : "No patients in hospital"}
          description={filtered ? "Change or clear the filters." : "Admissions ordered by doctors appear here."}
        />
      ) : (
        <DataTable>
          <DataTableHead>
            <tr>
              <DataTableHeaderCell>Patient</DataTableHeaderCell>
              <DataTableHeaderCell>Ward / bed · reason</DataTableHeaderCell>
              <DataTableHeaderCell>Status</DataTableHeaderCell>
              <DataTableHeaderCell>Admitted · doctor</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Balance</DataTableHeaderCell>
              <DataTableHeaderCell stickyRight>Actions</DataTableHeaderCell>
            </tr>
          </DataTableHead>
          <DataTableBody>
            {rows.map((a) => {
              const waiting = a.status === "PENDING_BED";
              return (
                <DataTableRow
                  key={a.id}
                  className={cn(
                    waiting && "bg-amber-50/60 dark:bg-amber-950/20",
                    a.status === "DISCHARGE_PENDING" && "bg-sky-50/60 dark:bg-sky-950/20",
                  )}
                >
                  <DataTableCell>
                    <Link href={`/inpatient/${a.id}`} className="font-medium text-foreground hover:underline">
                      {patientFullName(a.patient)}
                    </Link>
                    <div
                      className="text-xs text-muted"
                      title={`${formatAge(a.patient.dateOfBirth) ?? "-"} · ${a.patient.sex.toLowerCase()}`}
                    >
                      {a.patient.patientNumber} · {a.admissionNumber}
                    </div>
                  </DataTableCell>
                  <DataTableCell>
                    {a.ward ? (
                      <>
                        {a.ward.name} <span className="font-semibold">· Bed {a.bed?.code ?? "-"}</span>
                      </>
                    ) : (
                      <span className="text-muted">
                        {a.requestedWard ? `Wants ${a.requestedWard.name}` : "Any ward"}
                      </span>
                    )}
                    <div className="max-w-52 truncate text-xs text-muted" title={a.admitReason}>
                      {a.admitReason}
                    </div>
                  </DataTableCell>
                  <DataTableCell>{admissionStatusBadge(a.status)}</DataTableCell>
                  <DataTableCell>
                    {waiting ? (
                      <span className="text-amber-800 dark:text-amber-300">
                        Ordered {formatWaitingSince(a.orderedAt)}
                      </span>
                    ) : (
                      <>
                        {when(a.admittedAt)}
                        <span className="ml-1 text-xs text-muted">
                          {a.dischargedAt
                            ? `→ ${when(a.dischargedAt)} (${a.lengthOfStayDays} d)`
                            : `· day ${a.lengthOfStayDays}`}
                        </span>
                      </>
                    )}
                    <div className="text-xs text-muted">
                      Dr. {a.attendingDoctor.firstName} {a.attendingDoctor.lastName}
                    </div>
                  </DataTableCell>
                  <DataTableCell
                    className={cn(
                      "text-right font-semibold tabular-nums",
                      a.bill.balanceCents > 0 ? "text-amber-800 dark:text-amber-300" : "text-emerald-700",
                    )}
                  >
                    {waiting ? "-" : formatCents(a.bill.balanceCents)}
                  </DataTableCell>
                  <DataTableCell stickyRight>
                    <div className="flex gap-1.5">
                      {waiting && mayAssign ? (
                        <Button size="sm" onClick={() => onAssign(a)}>Assign bed</Button>
                      ) : null}
                      {waiting && mayCancel ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Cancel admission"
                          aria-label={`Cancel admission of ${patientFullName(a.patient)}`}
                          onClick={() => onCancel(a)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      ) : null}
                      {!waiting ? (
                        <Link href={`/inpatient/${a.id}`}>
                          <Button size="sm" variant="outline">Open</Button>
                        </Link>
                      ) : null}
                    </div>
                  </DataTableCell>
                </DataTableRow>
              );
            })}
          </DataTableBody>
        </DataTable>
      )}
    </ExpandablePanel>
  );
}

function rank(status: string) {
  return status === "PENDING_BED" ? 0 : status === "DISCHARGE_PENDING" ? 1 : status === "ADMITTED" ? 2 : 3;
}

// ---------------------------------------------------------------- beds

function BedsTable({
  wards,
  filters: f,
  mayAssign,
  hasPending,
  onAdmitHere,
}: {
  wards: Ward[];
  filters: ReturnType<typeof useBoardFilters>;
  mayAssign: boolean;
  hasPending: boolean;
  onAdmitHere: (bed: Bed) => void;
}) {
  const [q, setQ] = useState("");
  const setStatus = useSetBedStatus();
  const all: BedRow[] = useMemo(
    () =>
      wards
        .flatMap((w) => w.beds.map((b) => ({ ...b, ward: w })))
        .sort((a, b) => a.ward.name.localeCompare(b.ward.name) || byCode(a.code, b.code)),
    [wards],
  );
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((b) => !f.ward || b.ward.id === f.ward)
      .filter((b) => !f.bedStatus || b.status === f.bedStatus)
      .filter((b) => {
        if (!needle) return true;
        const stay = b.admissions[0];
        return [`bed ${b.code}`, b.code, b.ward.name, stay ? patientFullName(stay.patient) : "", stay?.patient.patientNumber ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      });
  }, [all, f.ward, f.bedStatus, q]);
  const filtered = q.trim() !== "" || f.ward !== "" || f.bedStatus !== "";

  return (
    <ExpandablePanel
      title="Beds"
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={q} onChange={setQ} placeholder="Search bed or patient" />
          <FilterSelect label="Ward" value={f.ward} onChange={(v) => f.set({ ward: v || null })}>
            <option value="">All wards</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </FilterSelect>
          <FilterSelect label="Bed status" value={f.bedStatus} onChange={(v) => f.set({ bstatus: v || null })}>
            {BED_STATUS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </FilterSelect>
          <ResultCount
            shown={rows.length}
            total={all.length}
            onClear={
              filtered
                ? () => {
                    setQ("");
                    f.set({ ward: null, bstatus: null });
                  }
                : undefined
            }
          />
        </div>
      }
    >
      {rows.length === 0 ? (
        <EmptyState title="No beds match these filters" description="Change or clear the filters." />
      ) : (
        <DataTable>
          <DataTableHead>
            <tr>
              <DataTableHeaderCell>Bed</DataTableHeaderCell>
              <DataTableHeaderCell>Ward</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Price / day</DataTableHeaderCell>
              <DataTableHeaderCell>Status</DataTableHeaderCell>
              <DataTableHeaderCell>Current patient</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Day</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right">Balance</DataTableHeaderCell>
              <DataTableHeaderCell className="text-right" >
                <span title="Patients who have used this bed">Served</span>
              </DataTableHeaderCell>
              <DataTableHeaderCell stickyRight>Actions</DataTableHeaderCell>
            </tr>
          </DataTableHead>
          <DataTableBody>
            {rows.map((b) => {
              const stay = b.admissions[0];
              const owed = stay ? invoiceBalance(stay.encounter.invoice) : 0;
              return (
                <DataTableRow key={b.id}>
                  <DataTableCell className="font-semibold">Bed {b.code}</DataTableCell>
                  <DataTableCell>{b.ward.name}</DataTableCell>
                  <DataTableCell className="text-right tabular-nums">{formatCents(b.ward.dailyRateCents)}</DataTableCell>
                  <DataTableCell>
                    {stay ? admissionStatusBadge(stay.status) : bedStatusBadge(b.status)}
                  </DataTableCell>
                  <DataTableCell>
                    {stay ? (
                      <Link href={`/inpatient/${stay.id}`} className="font-medium hover:underline">
                        {patientFullName(stay.patient)}
                        <span className="ml-1 text-xs font-normal text-muted">{stay.patient.patientNumber}</span>
                      </Link>
                    ) : (
                      <span className="text-muted">{b.notes ?? "-"}</span>
                    )}
                  </DataTableCell>
                  <DataTableCell className="text-right">{stay ? daysSince(stay.admittedAt) : "-"}</DataTableCell>
                  <DataTableCell
                    className={cn(
                      "text-right tabular-nums",
                      owed > 0 && "font-semibold text-amber-800 dark:text-amber-300",
                    )}
                  >
                    {stay ? formatCents(owed) : "-"}
                  </DataTableCell>
                  <DataTableCell className="text-right tabular-nums">{b._count?.admissions ?? 0}</DataTableCell>
                  <DataTableCell stickyRight>
                    <div className="flex gap-1.5">
                      {stay ? (
                        <Link href={`/inpatient/${stay.id}`}>
                          <Button size="sm" variant="outline">Open</Button>
                        </Link>
                      ) : null}
                      {mayAssign && b.status === "AVAILABLE" && hasPending ? (
                        <Button size="sm" onClick={() => onAdmitHere(b)}>Admit here</Button>
                      ) : null}
                      {mayAssign && b.status === "CLEANING" ? (
                        <Button size="sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: b.id, status: "AVAILABLE" })}>
                          Mark ready
                        </Button>
                      ) : null}
                      {mayAssign && b.status === "MAINTENANCE" ? (
                        <Button size="sm" variant="outline" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: b.id, status: "AVAILABLE" })}>
                          Back in service
                        </Button>
                      ) : null}
                      {mayAssign && b.status === "AVAILABLE" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Take out of service"
                          aria-label={`Take Bed ${b.code} out of service`}
                          disabled={setStatus.isPending}
                          onClick={() => setStatus.mutate({ id: b.id, status: "MAINTENANCE" })}
                        >
                          <Wrench className="h-4 w-4" />
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Bed history - every patient who used this bed"
                        aria-label={`History of Bed ${b.code}`}
                        onClick={() => f.set({ tab: "patients", status: "all", ward: b.ward.id, bed: b.id, bstatus: null })}
                      >
                        <History className="h-4 w-4" />
                      </Button>
                    </div>
                  </DataTableCell>
                </DataTableRow>
              );
            })}
          </DataTableBody>
        </DataTable>
      )}
    </ExpandablePanel>
  );
}

// ---------------------------------------------------------------- cancel

function CancelAdmissionDialog({ admission, onClose }: { admission: Admission | null; onClose: () => void }) {
  const cancel = useCancelAdmission();
  const [reason, setReason] = useState("");
  function close() {
    setReason("");
    onClose();
  }
  return (
    <InpatientDialog
      open={admission != null}
      title="Cancel admission"
      description={admission ? `${patientFullName(admission.patient)} goes back to the doctor's queue.` : undefined}
      onClose={close}
      footer={
        <>
          <Button variant="outline" onClick={close}>Keep</Button>
          <Button
            variant="destructive"
            disabled={reason.trim().length < 3 || cancel.isPending}
            onClick={() =>
              admission &&
              cancel.mutate({ admissionId: admission.id, reason: reason.trim() }, { onSuccess: close })
            }
          >
            Cancel admission
          </Button>
        </>
      }
    >
      <Textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason (e.g. referred elsewhere, family declined)"
        rows={3}
      />
    </InpatientDialog>
  );
}
