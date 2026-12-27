// Runs the fictional checked shop through an app's own ShopReadAdapter.
//   node tools/check-adapter.mjs <file that exports openShop>
// Use an empty test ledger. No customer record is needed, and none is printed.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { checkAdapter } from "../backend/shop/adapter-check.js";

const file = process.argv[2];
if (!file) throw Error("Name the file that exports openShop({ fixture, person, now })");
const { openShop } = await import(pathToFileURL(resolve(file)));
if (typeof openShop !== "function") throw Error(file + " does not export openShop");
const list = await checkAdapter(openShop), bad = list.filter((x) => !x.ok);
for (const x of list) console.log(`${x.ok ? "PASS" : "FAIL"} ${x.name}${x.ok ? "" : `\n     got  ${JSON.stringify(x.got)}\n     want ${JSON.stringify(x.want)}`}`);
console.log(`${list.length - bad.length} passed, ${bad.length} failed`);
process.exitCode = bad.length ? 1 : 0;
