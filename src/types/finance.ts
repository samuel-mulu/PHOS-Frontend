export const InvoiceItemType = {
  CONSULTATION: "CONSULTATION",
  LAB: "LAB",
  MEDICINE: "MEDICINE",
  PROCEDURE: "PROCEDURE",
  OTHER: "OTHER",
  /** Inpatient bed day (one line per started 24h). */
  BED: "BED",
} as const;

export type InvoiceItemType =
  (typeof InvoiceItemType)[keyof typeof InvoiceItemType];

export const PaymentMethod = {
  CASH: "CASH",
  CARD: "CARD",
  TELEBIRR: "TELEBIRR",
  BANK_TRANSFER: "BANK_TRANSFER",
  INSURANCE: "INSURANCE",
  OTHER: "OTHER",
} as const;

export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];
