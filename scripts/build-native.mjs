// Builds the Rust core sidecar (native/liner-core) and copies the
// binary into resources/liner-core/ for packaging and dev runs.
// If cargo is not installed this warns and exits 0: the app then
// uses its JS implementations (crypto/music-metadata) instead.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exe = process.platform === "win32" ? "liner-core.exe" : "liner-core";
const env = { ...process.env };

if (process.platform === "win32" && !(env.RUSTFLAGS ?? "").includes("linker")) {
  // The default mingw gcc driver splits linker arguments at spaces in
  // paths (e.g. "C:\Users\First Last\..."). rustc bundles a fixed
  // lld that handles them correctly.
  env.RUSTFLAGS = [env.RUSTFLAGS, "-C linker=rust-lld"]
    .filter(Boolean)
    .join(" ");
}

const manifest = path.join(root, "native", "liner-core", "Cargo.toml");
const build = spawnSync(
  "cargo",
  ["build", "--release", "--manifest-path", manifest],
  {
    stdio: "inherit",
    env,
  },
);

if (build.error?.code === "ENOENT") {
  console.warn(
    "[native] cargo not found - skipping Rust core build (JS fallback will be used).",
  );
  process.exit(0);
}
if (build.status !== 0) process.exit(build.status ?? 1);

const src = path.join(root, "native", "liner-core", "target", "release", exe);
if (!fs.existsSync(src)) {
  console.error(`[native] build finished but binary missing at ${src}`);
  process.exit(1);
}
const destDir = path.join(root, "resources", "liner-core");
fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, path.join(destDir, exe));
console.log(`[native] liner-core ready at resources/liner-core/${exe}`);
