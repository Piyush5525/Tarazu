export type LookupStatus =
  | "LINKED"
  | "SUGGESTED"
  | "UNKNOWN"
  | "SHOP_LABEL"
  | "CONFLICT"
  | "INVALID"
  | "AMBIGUOUS";
export type ItemOption = {
  productId: string | null;
  variantId: string | null;
  productName: string | null;
  brand: string | null;
  variant: string | null;
  packSize: number | null;
  unit: string | null;
};
export type ScanCandidate = ItemOption & {
  schemaVersion: 1;
  attemptId: string;
  /** Goes up when the same attempt is looked up again. Only the newest counts. */
  revision: number;
  shopId: string;
  rawBarcode: string | null;
  format: string | null;
  normalizedGTIN: string | null;
  lookupStatus: LookupStatus;
  category: string | null;
  mrpPaise: null;
  sellingPricePaise: null;
  manufacturingDate: null;
  expiryDate: null;
  batchNumber: null;
  source: "shop_link" | "shop_import" | "public_catalogue" | "none";
  requiresConfirmation: true;
  warnings: string[];
  reason: string;
  /** Products in a CONFLICT, or an unconfirmed import. Never pre-select one. */
  options: ItemOption[];
};
/** Made only after a person pressed "use for this scan". */
export type Handoff = {
  handoffId: string;
  candidate: ScanCandidate;
  item: ItemOption & { productId: string; productName: string };
  basis: "LINKED_PRODUCT" | "PERSON_SELECTED";
  /** For PERSON_SELECTED: how the choice compares with the public list. */
  warnings: string[];
  checked: string[];
  confirmedBy: string;
  confirmedAt: string;
};
export function validateCandidate(value: unknown): string[];
