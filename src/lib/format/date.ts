import { format } from "date-fns";
import {
  dateToGcIso,
  toEthiopianParts,
  type CalendarSystem,
} from "@/lib/calendar";
import { useTranslation } from "@/i18n/context";
import { usePreferencesStore } from "@/stores/preferences-store";

/** Current display calendar (non-reactive read; use in plain functions / print builders). */
export function getCalendarSystem(): CalendarSystem {
  return usePreferencesStore.getState().calendar;
}

/**
 * Subscribe a component to the display calendar (and UI language, which picks
 * Ethiopian month names) so it re-renders when the user toggles G.C. / E.C.
 * in the header. Call it in any component that renders or edits dates.
 */
export function useCalendarSystem(): CalendarSystem {
  useTranslation();
  return usePreferencesStore((s) => s.calendar);
}

/** Today's local calendar day as Gregorian `yyyy-MM-dd` (not UTC). */
export function todayIso(): string {
  return dateToGcIso(new Date());
}

/** Gregorian `yyyy-MM-dd` → ISO instant at local start of that day (API `from`). */
export function toApiDayStart(day: string): string {
  return new Date(`${day.slice(0, 10)}T00:00:00`).toISOString();
}

/** Gregorian `yyyy-MM-dd` → ISO instant at local end of that day (API `to`). */
export function toApiDayEnd(day: string): string {
  return new Date(`${day.slice(0, 10)}T23:59:59.999`).toISOString();
}

const TOKEN_RE = /'(?:[^']|'')*'|[A-Za-z]+/g;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatEthiopian(date: Date, pattern: string): string {
  const ec = toEthiopianParts(date);
  // Numeric-only patterns (e.g. dd/MM/yyyy) are ambiguous, so tag them E.C.
  // Patterns with a month name (Meskerem, Tikimt…) are already unambiguous.
  const tagYear = /y/.test(pattern) && !/MMM/.test(pattern);
  let out = "";
  let last = 0;
  for (const match of pattern.matchAll(TOKEN_RE)) {
    const token = match[0];
    out += pattern.slice(last, match.index);
    last = match.index + token.length;
    if (token.startsWith("'")) {
      out += token.slice(1, -1).replace(/''/g, "'");
      continue;
    }
    switch (token) {
      case "yyyy":
      case "yyy":
      case "y":
        out += String(ec.year) + (tagYear ? " E.C." : "");
        break;
      case "yy":
        out += pad2(ec.year % 100) + (tagYear ? " E.C." : "");
        break;
      case "MMMM":
      case "MMM":
        out += ec.monthName;
        break;
      case "MM":
        out += pad2(ec.month);
        break;
      case "M":
        out += String(ec.month);
        break;
      case "dd":
        out += pad2(ec.day);
        break;
      case "d":
        out += String(ec.day);
        break;
      default:
        // Weekday and time tokens (EEEE, HH, mm, ss, a, …) are the same in both
        // calendars — let date-fns render them.
        out += format(date, token);
    }
  }
  out += pattern.slice(last);
  return out;
}

/**
 * Display-only date formatting that follows the user's G.C. / E.C. preference.
 * Takes date-fns style patterns ("dd MMM yyyy", "dd/MM/yyyy HH:mm", …).
 *
 * Do NOT use for values sent to the API — those stay Gregorian `yyyy-MM-dd`.
 * For date entry use `DateField` / `DateTimeField` (src/components/ui/date-field.tsx).
 */
export function formatDate(
  value: Date | string | number,
  pattern: string,
  calendar: CalendarSystem = getCalendarSystem(),
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return calendar === "ethiopian"
    ? formatEthiopian(date, pattern)
    : format(date, pattern);
}

/**
 * Display a date-only value (`@db.Date` columns: DOB, LMP, expiry, expenseDate…).
 * The API returns these as `yyyy-MM-ddT00:00:00.000Z`; only the first 10 chars
 * are meaningful, so read them at local noon to avoid any timezone day shift.
 */
export function formatDateOnly(
  value: string | null | undefined,
  pattern = "dd MMM yyyy",
  calendar: CalendarSystem = getCalendarSystem(),
): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return "—";
  return formatDate(new Date(`${value.slice(0, 10)}T12:00:00`), pattern, calendar);
}
