/** The outfit sheet is drawn from the identity sheet, so this is also their order. */
export const SHEET_KINDS = ["identity", "outfit"] as const;
export type SheetKind = (typeof SHEET_KINDS)[number];
