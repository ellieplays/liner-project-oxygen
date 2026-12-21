// Builds the vendored Glyph UI (vendor/glyph-apps/glyph-ui, MIT/Apache-2.0,
// (c) 2026 Glyph contributors) and copies it to public/glyph so Vite ships
// it at /glyph. Run after updating the vendored checkout, or via
// `pnpm glyph:build`. Skips quietly when the vendor dir is absent.
import { execSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const uiDir = join(root, "vendor", "glyph-apps", "glyph-ui");
const distDir = join(uiDir, "dist");
const outDir = join(root, "public", "glyph");

if (!existsSync(join(uiDir, "package.json"))) {
  console.log(
    "[glyph] vendor/glyph-apps/glyph-ui not found, skipping glyph build",
  );
  process.exit(0);
}

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
if (!existsSync(join(uiDir, "node_modules"))) {
  execSync(`${npm} ci --ignore-scripts`, { cwd: uiDir, stdio: "inherit" });
}
// Relative base: Oxygen serves this under /glyph/, so root-absolute
// asset URLs would miss. The UI also reads its own location for routing.
execSync(`${npm} exec -- vite build --base=./`, { cwd: uiDir, stdio: "inherit" });

rmSync(outDir, { recursive: true, force: true });
cpSync(distDir, outDir, { recursive: true });
console.log(`[glyph] copied ${distDir} -> ${outDir}`);
