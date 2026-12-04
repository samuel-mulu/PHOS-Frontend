"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { CALENDAR_OPTIONS } from "@/lib/calendar";
import { formatDate } from "@/lib/format/date";
import { usePreferencesStore } from "@/stores/preferences-store";
import { cn } from "@/lib/utils";

/** Re-renders at local midnight so "today" stays correct on long-running stations. */
function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const next = new Date(today);
    next.setHours(24, 0, 5, 0);
    const id = window.setTimeout(() => setToday(new Date()), next.getTime() - Date.now());
    return () => window.clearTimeout(id);
  }, [today]);
  return today;
}

/** Header switch between Gregorian (G.C.) and Ethiopian (E.C.) date display. */
export function CalendarToggle({ className }: { className?: string }) {
  const calendar = usePreferencesStore((s) => s.calendar);
  const setCalendar = usePreferencesStore((s) => s.setCalendar);
  const today = useToday();

  const todayLabel =
    calendar === "ethiopian"
      ? `${formatDate(today, "EEE, d MMMM yyyy", "ethiopian")} E.C.`
      : formatDate(today, "EEE, dd MMM yyyy", "gregorian");

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <span
        className="hidden items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-600 dark:text-slate-300 lg:inline-flex"
        title={
          calendar === "ethiopian"
            ? `Gregorian: ${formatDate(today, "dd MMM yyyy", "gregorian")}`
            : `Ethiopian: ${formatDate(today, "d MMMM yyyy", "ethiopian")} E.C.`
        }
      >
        <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {todayLabel}
      </span>
      <div
        role="radiogroup"
        aria-label="Date calendar"
        className="flex h-8 overflow-hidden rounded-md border border-slate-300 bg-white text-xs font-medium shadow-sm dark:border-slate-500 dark:bg-slate-800"
      >
        {CALENDAR_OPTIONS.map((opt) => {
          const active = calendar === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={opt.title}
              onClick={() => setCalendar(opt.value)}
              className={cn(
                "px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600/40",
                active
                  ? "bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950"
                  : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
