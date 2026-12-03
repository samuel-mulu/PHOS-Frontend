"use client";

import Link from "next/link";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** KPI tile (dashboard, bed board). */
export function StatCard({
  label,
  value,
  highlight,
  display,
  href,
}: {
  label: string;
  value: number;
  highlight?: boolean;
  /** Formatted text instead of the raw number (e.g. money). */
  display?: string;
  href?: string;
}) {
  const card = (
    <Card
      className={cn(
        "p-4",
        highlight && value > 0 && "border-amber-300 bg-amber-50/50",
        href && "transition-colors hover:border-teal-400",
      )}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
        {display ?? value}
      </p>
    </Card>
  );
  return href ? <Link href={href}>{card}</Link> : card;
}
