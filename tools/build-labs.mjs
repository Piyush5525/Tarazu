// Builds the Tara lab (T1) and the report lab (A1) into .labs/. Same program,
// different first screen, so both always count the same way.
import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The trained estimate file stays outside Git. Without it the labs work, without estimates.
const model = process.env.TARAZU_MODEL ?? "E:/Tarazu-private/t1-a1/training/model-final.json";
const read = (f) => readFileSync("frontend/shop/" + f, "utf8");
for (const [lab, start, title] of [["t1", "tara", "Tara"], ["a1", "report", "Tarazu reports"]]) {
  const out = join(".labs", lab);
  mkdirSync(out, { recursive: true });
  await build({ entryPoints: { app: "frontend/shop/app.js" }, outdir: out, bundle: true, format: "esm", platform: "browser", target: "es2022", charset: "utf8", logLevel: "error" });
  await build({ entryPoints: { brain: "frontend/shop/brain.js" }, outdir: out, bundle: true, format: "iife", platform: "browser", target: "es2022", charset: "utf8", logLevel: "error" });
  writeFileSync(join(out, "index.html"), read("index.html").replace("__TITLE__", title).replace("__START__", start).replace("__CSS__", () => read("style.css")));
  writeFileSync(join(out, "sw.js"), read("sw.js").replace("__LAB__", lab));
  if (existsSync(model)) copyFileSync(model, join(out, "model.json")); else rmSync(join(out, "model.json"), { force: true });
}
console.log(".labs/t1 and .labs/a1 built" + (existsSync(model) ? "" : " WITHOUT estimates: no " + model));
