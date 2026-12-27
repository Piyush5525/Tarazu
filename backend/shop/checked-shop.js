// A FICTIONAL shop with answers worked out by hand. Used for three things: the
// owner's own test of Tara, the regression tests, and the check a developer runs
// against the real app's adapter. Written out as plain entries on purpose, so
// nothing in the lab calculates its own expected answers. Its clock stands still
// on Saturday 26 December 2026, 20:00.
export const CHECKED_NOW = Date.parse("2026-12-26T20:00:00+05:30");
const at = (day, time) => Date.parse(`2026-${day}T${time}:00+05:30`), Rs = (n) => Math.round(n * 100);
const P = (id, name, nameHi, aliases, category, unitLabel, lowStock, more = {}) => ({ id, name, nameHi, aliases, category, unit: "pc", unitLabel, lowStock, since: "2026-11-01", leadDays: 2, reviewDays: 7, caseSize: 1, ...more });
const products = [
  P("biscuit", "Test Biscuit", "टेस्ट बिस्कुट", ["biscuit", "biscuits", "biskut", "बिस्कुट"], "biscuit", "packet", 10),
  P("tea", "Test Tea", "टेस्ट चाय", ["tea", "chai", "chai patti", "चाय", "चाय पत्ती"], "tea", "packet", 5),
  P("milk", "Test Milk", "टेस्ट दूध", ["milk", "doodh", "dudh", "दूध"], "dairy", "packet", 4),
  P("soap", "Test Soap", "टेस्ट साबुन", ["soap", "sabun", "साबुन"], "soap", "piece", 5),
  P("candle", "Test Candle", "टेस्ट मोमबत्ती", ["candle", "candles", "mombatti", "मोमबत्ती"], "household", "piece", 3),
  P("juice", "Test Juice", "टेस्ट जूस", ["juice", "जूस"], "cold drink", "bottle", 3),
  P("butter", "Test Butter", "टेस्ट मक्खन", ["butter", "makhan", "मक्खन"], "dairy", "packet", 2),
  P("pickle", "Test Pickle", "टेस्ट अचार", ["pickle", "achar", "achaar", "अचार"], "grocery", "bottle", 2, { leadDays: null }),
  P("noodles", "Test Noodles", "टेस्ट नूडल्स", ["noodles", "noodle", "नूडल्स"], "noodles", "packet", 5),
  P("shampoo", "Test Shampoo", "टेस्ट शैम्पू", ["shampoo", "शैम्पू"], "personal care", "piece", 5, { since: "2026-12-22" }),
];
const got = (id, day, productId, qty, cost, batchId) => ({ id, type: "receipt", at: at(day, "08:00"), productId, qty, costPaise: cost === null ? null : Rs(cost), batchId });
/** product, quantity, bill amount, cost of those units (null: not written down), discount */
const sale = (id, day, time, [productId, qty, amount, cost, discount = 0], way, customerId) => ({ id, type: "sale", at: at(day, time), ...(customerId && { customerId }), lines: [{ productId, qty, amountPaise: Rs(amount), discountPaise: Rs(discount), costPaise: cost === null ? null : Rs(cost) }], payments: way === "credit" ? [] : [{ way, paise: Rs(amount - discount) }], creditPaise: way === "credit" ? Rs(amount) : 0 });
const facts = [
  got("in-1", "11-01", "biscuit", 100, 800, "b-biscuit"), got("in-2", "11-01", "tea", 10, 800, "b-tea"), got("in-3", "11-01", "soap", 20, 600, "b-soap"), got("in-4", "11-01", "candle", 20, 240, "b-candle"), got("in-5", "11-01", "juice", 10, 400, "b-juice"), got("in-6", "11-01", "butter", 8, 360, "b-butter"), got("in-7", "11-01", "pickle", 10, null, "b-pickle"), got("in-8", "11-01", "noodles", 30, 360, "b-noodles-1"),
  sale("s-1", "11-10", "11:00", ["biscuit", 10, 100, 80], "cash"), sale("s-2", "11-10", "12:00", ["noodles", 20, 300, 240], "upi"), sale("s-3", "11-18", "11:00", ["candle", 5, 100, 60], "cash"), sale("s-4", "11-18", "12:00", ["butter", 3, 165, 135], "upi"), sale("s-5", "11-20", "11:00", ["juice", 4, 200, 160], "cash"), sale("s-6", "11-25", "11:00", ["noodles", 10, 150, 120], "cash"),
  sale("s-7", "12-01", "11:00", ["tea", 2, 200, 160], "upi"), sale("s-8", "12-05", "11:00", ["soap", 1, 40, 30], "cash"),
  got("in-9", "12-08", "milk", 10, 250, "b-milk-1"), sale("s-9", "12-09", "11:00", ["milk", 6, 180, 150], "cash"),
  sale("s-10", "12-10", "11:00", ["biscuit", 20, 200, 160], "cash"),
  { id: "w-1", type: "adjust", at: at("12-13", "09:00"), productId: "milk", qty: -4, why: "expired", costPaise: Rs(100) },
  sale("s-11", "12-15", "11:00", ["pickle", 2, 120, null], "credit", "asha"), sale("s-12", "12-18", "11:00", ["tea", 1, 100, 80], "cash"), sale("s-13", "12-19", "11:00", ["biscuit", 5, 50, 40], "upi"),
  { id: "w-2", type: "adjust", at: at("12-20", "09:00"), productId: "soap", qty: -1, why: "damaged", costPaise: Rs(30) },
  sale("s-14", "12-21", "11:00", ["biscuit", 10, 100, 80], "cash"), got("in-10", "12-22", "shampoo", 20, 1200, "b-shampoo"),
  { id: "p-1", type: "repayment", at: at("12-22", "12:00"), customerId: "asha", paise: Rs(50), way: "cash" },
  sale("s-15", "12-23", "11:00", ["pickle", 1, 60, null], "upi"), got("in-11", "12-24", "noodles", 24, 288, "b-noodles-2"), sale("s-16", "12-24", "11:00", ["tea", 2, 200, 160, 10], "upi"),
  got("in-12", "12-25", "milk", 12, 300, "b-milk-2"), sale("s-17", "12-25", "11:00", ["biscuit", 6, 60, 48], "cash"), sale("s-18", "12-25", "12:00", ["milk", 3, 90, 75], "upi"),
  sale("s-19", "12-26", "10:00", ["biscuit", 8, 80, 64], "cash"), sale("s-20", "12-26", "11:00", ["milk", 4, 120, 100], "upi"), sale("s-21", "12-26", "12:00", ["tea", 1, 100, 80], "credit", "ravi"),
  { id: "r-1", type: "return", at: at("12-26", "13:00"), saleId: "s-19", lines: [{ productId: "biscuit", qty: 2, amountPaise: Rs(20), costPaise: Rs(16), restocked: true }], refunds: [{ way: "cash", paise: Rs(20) }], creditCutPaise: 0 },
  { id: "p-2", type: "repayment", at: at("12-26", "14:00"), customerId: "asha", paise: Rs(30), way: "upi" },
];
const date = (kind, exact, value) => ({ kind, exact, value }), batch = (id, productId, qty, cost, d, more = {}) => ({ id, productId, qty, status: "available", costPaise: cost === null ? null : Rs(cost), date: d, ...more }), none = { noDateOnPack: true };
export const checkedSnapshot = () => structuredClone({
  schema: "tarazu.shop-read/1", shop: { id: "checked", name: "Checked test shop (practice)", zone: "Asia/Kolkata", dayStartMinutes: 0, practice: true }, observedAt: CHECKED_NOW,
  sync: { lastSuccessAt: at("12-26", "19:30"), offline: false, devices: [{ id: "d1", name: "Owner's phone (practice)", lastSeenAt: CHECKED_NOW }, { id: "d2", name: "Helper's phone (practice)", lastSeenAt: at("12-26", "14:30") }], gaps: [{ from: "2026-12-03", to: "2026-12-03" }] },
  products, facts,
  batches: [batch("b-biscuit", "biscuit", 43, 344, date("best_before", "month", "2027-05")), batch("b-tea", "tea", 4, 320, date("best_before", "month", "2027-06")), batch("b-milk-2", "milk", 5, 125, date("expiry", "day", "2026-12-28")), batch("b-soap", "soap", 18, 540, null, none), batch("b-candle", "candle", 15, 180, null, none), batch("b-juice", "juice", 6, 240, date("expiry", "day", "2026-12-10")), batch("b-butter", "butter", 5, 225, date("expiry", "day", "2026-12-23")), batch("b-pickle", "pickle", 7, null, null), batch("b-noodles-2", "noodles", 24, 288, date("best_before", "month", "2027-08")), batch("b-shampoo", "shampoo", 20, 1200, null, none)],
  stock: Object.entries({ biscuit: 43, tea: 4, milk: 5, soap: 18, candle: 15, juice: 6, butter: 5, pickle: 7, noodles: 24, shampoo: 20 }).map(([productId, onHand]) => ({ productId, onHand, reserved: 0, incoming: 0 })),
  dues: [{ customerId: "asha", name: "Asha (practice)", paise: Rs(40) }, { customerId: "ravi", name: "Ravi (practice)", paise: Rs(100) }],
});

/** Worked out on paper from the entries above. Money in paise. null: must be said to be unknown. */
export const EXPECTED = {
  today: { gross: 30000, returns: 2000, net: 28000, cashIn: 8000, cashBack: 2000, upiIn: 15000, credit: 10000, repaid: 3000, profit: 5200, profitUnknown: 0 },
  yesterday: { gross: 15000, returns: 0, net: 15000, cashIn: 6000, cashBack: 0, upiIn: 9000, credit: 0, repaid: 0, profit: 2700, profitUnknown: 0 },
  thisWeek: { gross: 81000, returns: 2000, net: 78000, cashIn: 29000, cashBack: 2000, upiIn: 49000, credit: 10000, repaid: 8000, profit: 12900, profitUnknown: 6000 },
  lastWeek: { gross: 27000, returns: 0, net: 27000, cashIn: 10000, cashBack: 0, upiIn: 5000, credit: 12000, repaid: 0, profit: 3000, profitUnknown: 12000 },
  thisMonth: { gross: 170000, returns: 2000, net: 167000, cashIn: 81000, cashBack: 2000, upiIn: 74000, credit: 22000, repaid: 8000, profit: 27900, profitUnknown: 18000 },
  lastMonth: { gross: 101500, returns: 0, net: 101500, cashIn: 55000, cashBack: 0, upiIn: 46500, credit: 0, repaid: 0, profit: 22000, profitUnknown: 0 },
  dues: { total: 14000, asha: 4000, ravi: 10000 },
  usable: { biscuit: 43, tea: 4, milk: 5, soap: 18, candle: 15, juice: 0, butter: 0, pickle: 7, noodles: 24, shampoo: 20 },
  past: ["b-juice", "b-butter"], due7: ["b-milk-2"], noDate: ["pickle"], finished: ["butter", "juice"], low: ["tea"],
  // 27 November to 26 December. 3 December has no records, so it is not counted as an empty day.
  unsold: ["butter", "candle"], notCounted: { new: ["shampoo"], empty: ["noodles"], past: ["juice"] }, slow: ["soap", "pickle", "tea", "milk", "biscuit"], emptyDays: { noodles: 26, milk: 22 },
  waste: { entries: 2, cost: 13000, products: ["milk", "soap"] },
};
