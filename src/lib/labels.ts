import type { Role } from "@/types/role";

/*
 * Client-side wording for staff roles.
 *
 * To rename the nurse role across the whole UI, change NURSE_LABEL below —
 * nothing else needs to change. This is display text only: the role stored in
 * the database and sent to the API stays "NURSE".
 */

/** Title-case label, e.g. on buttons, headings and role badges. */
export const NURSE_LABEL = "Nurse/midwifery";

/** Same label for use inside a sentence ("Send to nurse/midwifery"). */
export const NURSE_LABEL_LOWER = NURSE_LABEL.toLowerCase();

/**
 * Name of the triage station, shown as the Triage page heading and its sidebar
 * menu item. Display only — the route (/nurse) and queue station stay the same.
 */
export const TRIAGE_LABEL = "Triage | Nurse | Midwife";

/** Roles whose display name differs from the enum value. */
const ROLE_LABELS: Partial<Record<Role, string>> = {
  NURSE: NURSE_LABEL,
};

/** Display name for a role: "NURSE" → "Nurse/midwifery", "LAB_TECH" → "LAB TECH". */
export function roleLabel(role: Role | string | null | undefined): string {
  if (!role) return "unknown";
  return ROLE_LABELS[role as Role] ?? role.replaceAll("_", " ");
}
