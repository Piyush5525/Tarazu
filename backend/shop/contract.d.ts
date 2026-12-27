/** tarazu.shop-read/1. Money: whole paise. Quantities: whole base units of the product. Times: ms since 1970. */
export type Unit = "pc" | "g" | "ml";
export type Way = "cash" | "upi" | "unknown";
export type Right = "sales" | "money" | "inventory" | "balances" | "costs" | "profit" | "export";

/** Write this in the app. Both calls only read. */
export interface ShopReadAdapter {
  /** The signed-in person, from the app's own login. Never from Tara's text. */
  viewer(shopId: string): Promise<{ id: string; role: "owner" | "helper"; changes?: Partial<Record<Right, boolean>> } | null>;
  read(shopId: string): Promise<Snapshot>;
}
export interface Snapshot {
  schema: "tarazu.shop-read/1";
  shop: { id: string; name: string; zone: string; dayStartMinutes: number; practice: boolean };
  /** The moment these records were read. Facts after it are ignored and counted. */
  observedAt: number;
  sync: { lastSuccessAt: number | null; offline?: boolean; devices: { id: string; name: string; lastSeenAt: number | null }[]; /** days whose records are known to be incomplete */ gaps: { from: string; to: string }[] };
  products: Product[]; batches: Batch[]; stock: Stock[]; facts: Fact[];
  /** Balances now. Positive: the customer owes the shop. */
  dues: { customerId: string; name: string; paise: number }[];
}
export interface Product {
  id: string; name: string; nameHi?: string; brand?: string; variant?: string; aliases?: string[]; category?: string;
  unit: Unit; /** "packet", "bottle"; for g and ml shown as kg and litre */ unitLabel?: string;
  /** what is printed on one pack: 250 ml */ packSize?: number; packUnit?: "g" | "kg" | "ml" | "l" | "pc";
  /** first day in the shop */ since?: string; lowStock?: number;
  /** ordering facts. null or absent: not known, then no order is suggested */ leadDays?: number | null; reviewDays?: number; caseSize?: number; minOrder?: number; shelfLifeDays?: number;
}
export interface Batch { id: string; productId: string; qty: number; status?: "available" | "quarantined" | "damaged"; mrpPaise?: number; /** cost of the remaining quantity */ costPaise?: number | null; date?: { kind: "expiry" | "best_before"; exact: "day" | "month"; /** YYYY-MM-DD or YYYY-MM */ value: string } | null; /** a person said there is none */ noDateOnPack?: boolean }
export interface Stock { productId: string; /** null: disputed or never counted */ onHand: number | null; reserved?: number; /** confirmed deliveries on the way */ incoming?: number; disputed?: boolean }
interface Base { /** Stable. The same id twice is one entry; two ids are two entries. */ id: string; at: number; deviceId?: string }
export type Fact =
  | (Base & { type: "sale"; customerId?: string; lines: { productId: string; qty: number; /** before discount */ amountPaise: number; discountPaise?: number; /** cost of these units; null: not known */ costPaise?: number | null }[]; payments: { way: Way; paise: number }[]; creditPaise?: number })
  /** `at`: when the goods came back. `refunds`: how the money really went back. */
  | (Base & { type: "return"; saleId: string; lines: { productId: string; qty: number; amountPaise: number; costPaise?: number | null; restocked: boolean }[]; refunds: { way: Way; paise: number }[]; creditCutPaise?: number })
  /** old dues paid back; never a sale */
  | (Base & { type: "repayment"; customerId: string; paise: number; way: Way })
  /** dues written down without goods, for example an opening balance */
  | (Base & { type: "credit"; customerId: string; paise: number })
  | (Base & { type: "receipt"; productId: string; qty: number; costPaise?: number | null; batchId?: string })
  | (Base & { type: "adjust"; productId: string; /** signed */ qty: number; why: "expired" | "damaged" | "lost" | "count" | "other"; costPaise?: number | null })
  /** takes the entry out as if it never happened */
  | (Base & { type: "cancel"; targetId: string });
