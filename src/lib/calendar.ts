import { endOfMonth, format, startOfMonth } from "date-fns";
import { monthNames, toEC, toGC } from "kenat";

/**
 * Display / entry calendar. This is a client-side preference only (stored in
 * localStorage via the preferences store). The API and database always use
 * Gregorian ISO dates — convert E.C. → G.C. at the input edge, never send
 * Ethiopian dates to the backend.
 */
export type CalendarSystem = "gregorian" | "ethiopian";

export type UiLocale = "en" | "am" | "ti";

export const CALENDAR_OPTIONS: { value: CalendarSystem; label: string; title: string }[] = [
  { value: "gregorian", label: "G.C.", title: "Gregorian calendar" },
  { value: "ethiopian", label: "E.C.", title: "Ethiopian calendar (ዓ.ም)" },
];

/** Same key as src/i18n/context.tsx — read here so plain functions / print builders can localize. */
const LOCALE_STORAGE_KEY = "phos.locale";

export function getUiLocale(): UiLocale {
  if (typeof window === "undefined") return "en";
  try {
    const v = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return v === "am" || v === "ti" ? v : "en";
  } catch {
    return "en";
  }
}

export type EthiopianYmd = { year: number; month: number; day: number };

export type EthiopianDateParts = EthiopianYmd & { monthName: string };

/**
 * Ethiopian month name, always in Amharic script (ጥር, not "Tir") in every UI
 * language. `locale` is kept so callers don't change.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function ecMonthName(month: number, locale: UiLocale = getUiLocale()): string {
  return monthNames.amharic[month - 1] ?? String(month);
}

/** Transliterated English month name ("Tir"), for hints next to the Amharic name. */
export function ecMonthNameLatin(month: number): string {
  return monthNames.english[month - 1] ?? String(month);
}

export function isEcLeapYear(year: number): boolean {
  return year % 4 === 3;
}

/** 30 for months 1–12; Pagume (13) has 5 days, 6 in a leap year. */
export function ecDaysInMonth(year: number, month: number): number {
  if (month < 13) return 30;
  return isEcLeapYear(year) ? 6 : 5;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Gregorian Y/M/D → `yyyy-MM-dd`. */
export function gcIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

/** Local calendar day of a Date → `yyyy-MM-dd` (Gregorian). */
export function dateToGcIso(date: Date): string {
  return gcIso(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Gregorian `yyyy-MM-dd` (or any ISO string — only the first 10 chars are used)
 * → Ethiopian Y/M/D. Parsed directly so a timezone can never shift the day.
 */
export function gcIsoToEc(iso: string): EthiopianYmd | null {
  const m = ISO_DAY_RE.exec(iso);
  if (!m) return null;
  const ec = toEC(Number(m[1]), Number(m[2]), Number(m[3]));
  return { year: ec.year, month: ec.month, day: ec.day };
}

/** Ethiopian Y/M/D → Gregorian `yyyy-MM-dd`. */
export function ecToGcIso(year: number, month: number, day: number): string {
  const gc = toGC(year, month, day);
  return gcIso(gc.year, gc.month, gc.day);
}

/** Converts a JS Date (using its local calendar day) to Ethiopian date parts via Kenat. */
export function toEthiopianParts(
  date: Date,
  locale: UiLocale = getUiLocale(),
): EthiopianDateParts {
  const ec = toEC(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return {
    year: ec.year,
    month: ec.month,
    day: ec.day,
    monthName: ecMonthName(ec.month, locale),
  };
}

/**
 * The month containing `date` in the chosen calendar, as Gregorian
 * `yyyy-MM-dd` bounds (inclusive) — ready for API from/to.
 */
export function monthRangeIso(
  date: Date,
  calendar: CalendarSystem,
): { from: string; to: string } {
  if (calendar === "gregorian") {
    return {
      from: format(startOfMonth(date), "yyyy-MM-dd"),
      to: format(endOfMonth(date), "yyyy-MM-dd"),
    };
  }
  const ec = toEthiopianParts(date);
  return {
    from: ecToGcIso(ec.year, ec.month, 1),
    to: ecToGcIso(ec.year, ec.month, ecDaysInMonth(ec.year, ec.month)),
  };
}

/** Label for the month containing `date`, e.g. "Dec 2026" or "ህዳር 2019". */
export function monthLabel(date: Date, calendar: CalendarSystem): string {
  if (calendar === "gregorian") return format(date, "MMM yyyy");
  const ec = toEthiopianParts(date);
  return `${ec.monthName} ${ec.year}`;
}
