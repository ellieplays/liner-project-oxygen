// Builds the vendored v0.2.11 Liner UI (vendor/liner-old-ui) and copies
// it to public/old so Vite ships it at /old. The old server is NOT used:
// the build talks to the current api.tryliner.fun and bridges playback
// to the host engine (see features/glyph/oldBridge.ts). Run via
// `pnpm old:build`. Skips quietly when the vendor dir is absent.
import { execSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const uiDir = join(root, "vendor", "liner-old-ui");
const distDir = join(uiDir, "dist");
const outDir = join(root, "public", "old");

if (!existsSync(join(uiDir, "package.json"))) {
  console.log("[old] vendor/liner-old-ui not found, skipping old-ui build");
  process.exit(0);
}

const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
if (!existsSync(join(uiDir, "node_modules"))) {
  execSync(`${pnpm} install --frozen-lockfile --ignore-scripts`, {
    cwd: uiDir,
    stdio: "inherit",
  });
}
// Relative base: Oxygen serves this under /old/, so root-absolute asset
// URLs would miss.
execSync(`${pnpm} exec vite build --base=./`, { cwd: uiDir, stdio: "inherit" });

rmSync(outDir, { recursive: true, force: true });
cpSync(distDir, outDir, { recursive: true });
console.log(`[old] copied ${distDir} -> ${outDir}`);
