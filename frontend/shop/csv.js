// The same report as a spreadsheet file. A name that starts like a formula is made plain text.
export const cell = (v) => { let s = String(v ?? ""); if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
const rs = (p) => (p == null ? "not known" : Number((p / 100).toFixed(2)));
export function toCsv(r) {
  const name = (id) => r.products[id].name, n = r.now, b = r.before, rows = [["Shop", r.shop.name], ["Practice data", r.shop.practice ? "yes" : "no"], ["From", r.range.from], ["To", r.range.to], ["Compared with", `${r.range.compare.from} to ${r.range.compare.to}`], [], ["", "This period", "Before"]];
  const line = (label, get) => rows.push([label, get(n), get(b)]);
  line("Net sales (Rs)", (f) => rs(f.netPaise)); line("Bills", (f) => f.bills); line("Goods sold (Rs)", (f) => rs(f.grossPaise)); line("Discount (Rs)", (f) => rs(f.discountPaise)); line("Returns (Rs)", (f) => rs(f.returnsPaise));
  if (n.cash) { line("Cash received (Rs)", (f) => rs(f.cash.receivedPaise)); line("Cash given back (Rs)", (f) => rs(f.cash.refundedPaise)); line("UPI received (Rs)", (f) => rs(f.upi.receivedPaise)); line("UPI given back (Rs)", (f) => rs(f.upi.refundedPaise)); }
  if (r.dues) { line("Sold on credit (Rs)", (f) => rs(f.creditSalesPaise)); line("Old dues paid back (Rs)", (f) => rs(f.repaidPaise)); rows.push(["Customers owe now (Rs)", rs(r.dues.totalPaise)]); }
  if (n.profit) { line(n.profit.complete ? "Gross profit (Rs)" : "Gross profit, only goods with a known cost (Rs)", (f) => rs(f.profit.grossProfitPaise)); line("Sales without a known cost (Rs)", (f) => rs(f.profit.unknownNetPaise)); }
  rows.push([], ["Product", "Sold", "Returned", "Unit", "Net sales (Rs)", ...(n.profit ? ["Gross profit (Rs)"] : [])]);
  for (const x of [...n.items].sort((a, z) => z.netPaise - a.netPaise)) rows.push([name(x.productId), x.sold, x.returned, r.products[x.productId].unit, rs(x.netPaise), ...(n.profit ? [rs(x.profitPaise)] : [])]);
  if (r.trend) { rows.push([], ["Day", "Net sales (Rs)"]); for (const d of r.trend) rows.push([d.day, d.missing ? "no records" : rs(d.netPaise)]); }
  if (r.orders) { rows.push([], ["Suggested order (estimate)", "Quantity", "Unit", "Expected demand", "Extra reserve", "Usable stock", "Already ordered"]); for (const o of r.orders.list) rows.push([name(o.productId), o.order, r.products[o.productId].unit, o.expected, o.reserve, o.usable, o.incoming]); }
  return "\ufeff" + rows.map((x) => x.map(cell).join(",")).join("\r\n") + "\r\n";
}
