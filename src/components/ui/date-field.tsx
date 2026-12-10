"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Controller,
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Input, inputClassName } from "@/components/ui/input";
import { OverlayPortal } from "@/components/shared/overlay-portal";
import { useTranslation } from "@/i18n/context";
import {
  dateToGcIso,
  ecDaysInMonth,
  ecMonthName,
  ecMonthNameLatin,
  ecToGcIso,
  gcIsoToEc,
  type EthiopianYmd,
  type UiLocale,
} from "@/lib/calendar";
import { formatDate, useCalendarSystem } from "@/lib/format/date";
import { cn } from "@/lib/utils";

/*
 * Date entry that follows the header G.C. / E.C. switch.
 *
 * The value in and out is ALWAYS Gregorian (`yyyy-MM-dd` for DateField,
 * `yyyy-MM-ddTHH:mm` for DateTimeField) — exactly what native date inputs
 * produce — so forms, schemas and API payloads never change. In E.C. mode the
 * user picks from an Ethiopian month grid and we emit the Gregorian day.
 */

export type DateFieldProps = {
  /** Gregorian `yyyy-MM-dd` (longer ISO strings are accepted; first 10 chars used) or "". */
  value: string | null | undefined;
  /** Receives Gregorian `yyyy-MM-dd`, or "" when cleared. */
  onChange: (value: string) => void;
  onBlur?: () => void;
  id?: string;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  /** Gregorian `yyyy-MM-dd` bounds (inclusive). */
  min?: string;
  max?: string;
  className?: string;
  placeholder?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  title?: string;
};

const WEEKDAYS: Record<"en" | "et", string[]> = {
  en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  et: ["እሑ", "ሰኞ", "ማክ", "ረቡ", "ሐሙ", "ዓር", "ቅዳ"],
};

function noonOf(day: string): Date {
  return new Date(`${day.slice(0, 10)}T12:00:00`);
}

function isIsoDay(v: string | null | undefined): v is string {
  return !!v && /^\d{4}-\d{2}-\d{2}/.test(v);
}

function ecLabel(ec: EthiopianYmd, locale: UiLocale): string {
  return `${ec.day} ${ecMonthName(ec.month, locale)} ${ec.year}`;
}

function inRange(day: string, min?: string, max?: string): boolean {
  if (min && day < min.slice(0, 10)) return false;
  if (max && day > max.slice(0, 10)) return false;
  return true;
}

export function DateField(props: DateFieldProps) {
  const calendar = useCalendarSystem();
  if (calendar === "gregorian") {
    const { value, onChange, className, ...rest } = props;
    return (
      <Input
        type="date"
        {...rest}
        className={className}
        value={isIsoDay(value) ? value.slice(0, 10) : ""}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return <EthiopianDateField {...props} />;
}

function EthiopianDateField({
  value,
  onChange,
  onBlur,
  id,
  name,
  disabled,
  required,
  min,
  max,
  className,
  placeholder,
  title,
  ...aria
}: DateFieldProps) {
  const { locale } = useTranslation();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const day = isIsoDay(value) ? value.slice(0, 10) : "";
  const ec = day ? gcIsoToEc(day) : null;

  const close = useCallback(
    (refocus: boolean) => {
      setOpen(false);
      onBlur?.();
      if (refocus) triggerRef.current?.focus();
    },
    [onBlur],
  );

  const gcHint = day ? formatDate(noonOf(day), "dd MMM yyyy", "gregorian") : "";

  return (
    <div className="relative w-full">
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={aria["aria-label"]}
        title={title ?? (gcHint ? `${gcHint} G.C.` : "Ethiopian calendar (E.C.)")}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          inputClassName,
          "items-center gap-2 text-left",
          !ec && "text-muted",
          aria["aria-invalid"] && "border-red-500",
          className,
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          {ec ? (
            <>
              {ecLabel(ec, locale)}
              <span className="ml-1.5 text-xs text-muted">({gcHint})</span>
            </>
          ) : (
            (placeholder ?? "Select date (E.C.)")
          )}
        </span>
        <CalendarDays className="h-4 w-4 shrink-0 text-muted" aria-hidden />
      </button>
      {/* Keeps native `required` form validation and `name` working. */}
      <input
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
        name={name}
        value={day}
        required={required}
        disabled={disabled}
        onChange={() => {}}
        onFocus={() => triggerRef.current?.focus()}
      />
      {open ? (
        <EthiopianCalendarPopup
          anchor={triggerRef}
          value={day}
          min={min}
          max={max}
          clearable={!required}
          locale={locale}
          onSelect={(next) => {
            onChange(next);
            close(true);
          }}
          onClose={close}
        />
      ) : null}
    </div>
  );
}

const POPUP_WIDTH = 296;

/** Place the popup under the trigger (or above it when there's no room), clamped to the viewport. */
function placePopup(
  trigger: HTMLElement | null,
  pop: HTMLElement | null,
  setStyle: (s: CSSProperties) => void,
) {
  if (!trigger || !pop) return;
  const r = trigger.getBoundingClientRect();
  const h = pop.offsetHeight;
  const below = window.innerHeight - r.bottom;
  const top = below < h + 8 && r.top > h + 8 ? r.top - h - 4 : r.bottom + 4;
  const left = Math.max(8, Math.min(r.left, window.innerWidth - POPUP_WIDTH - 8));
  setStyle({ top, left, width: POPUP_WIDTH });
}

function EthiopianCalendarPopup({
  anchor,
  value,
  min,
  max,
  clearable,
  locale,
  onSelect,
  onClose,
}: {
  anchor: React.RefObject<HTMLButtonElement | null>;
  value: string;
  min?: string;
  max?: string;
  clearable: boolean;
  locale: UiLocale;
  onSelect: (gcDay: string) => void;
  onClose: (refocus: boolean) => void;
}) {
  const todayGc = dateToGcIso(new Date());
  const todayEc = gcIsoToEc(todayGc)!;
  const selectedEc = value ? gcIsoToEc(value) : null;
  const start = selectedEc ?? (max && todayGc > max ? gcIsoToEc(max) : null) ?? todayEc;
  const [view, setView] = useState({ year: start.year, month: start.month });
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  const popupRef = useRef<HTMLDivElement | null>(null);
  // OverlayPortal mounts its children one effect *after* this component, so the
  // node isn't there on our first layout pass. Track it in state so placement
  // (and initial focus) re-run once the popup actually exists in the DOM —
  // otherwise it stays `visibility: hidden` and the trigger looks dead.
  const [popupEl, setPopupEl] = useState<HTMLDivElement | null>(null);
  const setPopupNode = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node;
    setPopupEl(node);
  }, []);

  useLayoutEffect(() => {
    placePopup(anchor.current, popupEl, setStyle);
  }, [anchor, view, popupEl]);

  useEffect(() => {
    const position = () => placePopup(anchor.current, popupRef.current, setStyle);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (popupRef.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose(true);
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [anchor, onClose]);

  // Focus the selected (or today's) day so keyboard users land in the grid.
  useEffect(() => {
    if (!popupEl) return;
    const btn =
      popupEl.querySelector<HTMLButtonElement>("[data-selected=true]") ??
      popupEl.querySelector<HTMLButtonElement>("[data-today=true]");
    btn?.focus({ preventScroll: true });
  }, [popupEl]);

  const minEc = min ? gcIsoToEc(min) : null;
  const maxEc = max ? gcIsoToEc(max) : null;
  const firstYear = minEc?.year ?? todayEc.year - 120;
  const lastYear = maxEc?.year ?? todayEc.year + 10;
  const years: number[] = [];
  for (let y = lastYear; y >= firstYear; y--) years.push(y);

  const daysInMonth = ecDaysInMonth(view.year, view.month);
  const firstGc = ecToGcIso(view.year, view.month, 1);
  const lead = noonOf(firstGc).getDay();
  const cells: ({ day: number; gc: string } | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, gc: ecToGcIso(view.year, view.month, d) });
  }

  const step = (delta: number) =>
    setView((v) => {
      let month = v.month + delta;
      let year = v.year;
      if (month < 1) {
        month = 13;
        year -= 1;
      } else if (month > 13) {
        month = 1;
        year += 1;
      }
      return { year, month };
    });

  const canPrev = !minEc || view.year > minEc.year || (view.year === minEc.year && view.month > minEc.month);
  const canNext = !maxEc || view.year < maxEc.year || (view.year === maxEc.year && view.month < maxEc.month);
  const weekdays = locale === "en" ? WEEKDAYS.en : WEEKDAYS.et;
  const selectClass =
    "h-8 rounded-md border border-border bg-input px-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/30";
  const navClass =
    "inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-700";

  return (
    <OverlayPortal>
      <div
        ref={setPopupNode}
        role="dialog"
        aria-label="Choose date (Ethiopian calendar)"
        style={style}
        className="fixed z-[120] rounded-lg border border-border bg-card p-3 text-foreground shadow-xl"
      >
        <div className="mb-2 flex items-center gap-1">
          <button type="button" className={navClass} onClick={() => step(-1)} disabled={!canPrev} aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <select
            className={cn(selectClass, "min-w-0 flex-1")}
            value={view.month}
            onChange={(e) => setView((v) => ({ ...v, month: Number(e.target.value) }))}
            aria-label="Month"
          >
            {Array.from({ length: 13 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {locale === "en"
                  ? `${ecMonthName(m, locale)} (${ecMonthNameLatin(m)})`
                  : ecMonthName(m, locale)}
              </option>
            ))}
          </select>
          <select
            className={selectClass}
            value={view.year}
            onChange={(e) => setView((v) => ({ ...v, year: Number(e.target.value) }))}
            aria-label="Year"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button type="button" className={navClass} onClick={() => step(1)} disabled={!canNext} aria-label="Next month">
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center">
          {weekdays.map((w) => (
            <div key={w} className="py-1 text-2xs font-medium text-muted">
              {w}
            </div>
          ))}
          {cells.map((cell, i) =>
            cell ? (
              <button
                key={cell.gc}
                type="button"
                data-selected={cell.gc === value}
                data-today={cell.gc === todayGc}
                disabled={!inRange(cell.gc, min, max)}
                onClick={() => onSelect(cell.gc)}
                title={`${formatDate(noonOf(cell.gc), "EEE, dd MMM yyyy", "gregorian")} G.C.`}
                className={cn(
                  "h-8 rounded-md text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/40 disabled:cursor-not-allowed disabled:opacity-30",
                  cell.gc === value
                    ? "bg-teal-700 font-semibold text-white dark:bg-teal-500 dark:text-slate-950"
                    : "hover:bg-slate-100 dark:hover:bg-slate-700",
                  cell.gc === todayGc && cell.gc !== value && "ring-1 ring-inset ring-teal-600 font-semibold",
                )}
              >
                {cell.day}
              </button>
            ) : (
              <span key={`pad-${i}`} />
            ),
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2 text-xs">
          <span className="truncate text-muted">
            {selectedEc
              ? `${formatDate(noonOf(value), "dd MMM yyyy", "gregorian")} G.C.`
              : `${ecMonthName(view.month, locale)} ${view.year} E.C.`}
          </span>
          <div className="flex shrink-0 gap-1">
            {clearable && value ? (
              <button
                type="button"
                className="rounded px-2 py-1 font-medium text-muted hover:bg-slate-100 dark:hover:bg-slate-700"
                onClick={() => onSelect("")}
              >
                Clear
              </button>
            ) : null}
            <button
              type="button"
              className="rounded px-2 py-1 font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-40 dark:text-teal-300 dark:hover:bg-teal-400/10"
              disabled={!inRange(todayGc, min, max)}
              onClick={() => onSelect(todayGc)}
            >
              Today
            </button>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}

export type DateTimeFieldProps = Omit<DateFieldProps, "value" | "onChange"> & {
  /** Gregorian local `yyyy-MM-ddTHH:mm` (as `<input type="datetime-local">`) or "". */
  value: string | null | undefined;
  onChange: (value: string) => void;
  /** Time used when a day is picked before a time is entered. */
  defaultTime?: string;
};

/** Date + 24-hour time. G.C.: native datetime-local. E.C.: Ethiopian date picker + time input. */
export function DateTimeField({ defaultTime = "09:00", ...props }: DateTimeFieldProps) {
  const calendar = useCalendarSystem();
  const { value, onChange, className, ...rest } = props;
  const v = value ?? "";

  if (calendar === "gregorian") {
    return (
      <Input
        type="datetime-local"
        {...rest}
        className={className}
        min={rest.min ? `${rest.min.slice(0, 10)}T00:00` : undefined}
        max={rest.max ? `${rest.max.slice(0, 10)}T23:59` : undefined}
        value={v.slice(0, 16)}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  const day = isIsoDay(v) ? v.slice(0, 10) : "";
  const time = /T\d{2}:\d{2}/.test(v) ? v.slice(11, 16) : "";
  return (
    <div className={cn("flex w-full gap-2", className)}>
      <div className="min-w-0 flex-1">
        <DateField
          {...rest}
          value={day}
          onChange={(d) => onChange(d ? `${d}T${time || defaultTime}` : "")}
        />
      </div>
      <Input
        type="time"
        className="w-36 shrink-0"
        aria-label="Time (24-hour)"
        disabled={rest.disabled}
        required={rest.required}
        value={time}
        onChange={(e) => {
          const t = e.target.value;
          if (!t) return;
          onChange(`${day || dateToGcIso(new Date())}T${t}`);
        }}
      />
    </div>
  );
}

type FormFieldProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
};

/** react-hook-form binding for {@link DateField} (replaces `{...register("x")}` on date inputs). */
export function FormDateField<T extends FieldValues>({
  control,
  name,
  ...rest
}: FormFieldProps<T> & Omit<DateFieldProps, "value" | "onChange" | "onBlur" | "name">) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <DateField
          {...rest}
          name={field.name}
          value={field.value as string | undefined}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    />
  );
}

/** react-hook-form binding for {@link DateTimeField}. */
export function FormDateTimeField<T extends FieldValues>({
  control,
  name,
  ...rest
}: FormFieldProps<T> & Omit<DateTimeFieldProps, "value" | "onChange" | "onBlur" | "name">) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <DateTimeField
          {...rest}
          name={field.name}
          value={field.value as string | undefined}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    />
  );
}
