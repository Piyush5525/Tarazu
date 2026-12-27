// Runs the earlier Tarazu forecast from the old, read-only repository. Nothing is copied.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const [old, out] = process.argv.slice(2), dir = join(old, "Tarazu_ML/System_A/A1_Demand_Forecasting/V2/extracted");
const { predict } = await import(pathToFileURL(join(dir, "forecast.mjs")).href);
const bundle = JSON.parse(readFileSync(join(dir, "bundle.json"), "utf8")), price = Array(28).fill(10);
const jobs = JSON.parse(readFileSync(join(out, "old-jobs.json"), "utf8"));
writeFileSync(join(out, "old-out.json"), JSON.stringify(jobs.map((j) => predict(bundle, "short_" + j.h, j.u, price, j.c, j.day))));
