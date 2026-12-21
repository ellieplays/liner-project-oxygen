// Builds the Liner-styled Windows installer EXE.
//
// Stack: HTML/React Liner UI (dist/, incl. /glyph and /old) inside the
// Electron shell, with the Rust liner-core sidecar — all packaged by
// electron-builder into release/win-unpacked. This script then wraps
// that payload in the custom Liner-GUI installer bootstrapper
// (installer/LinerInstaller.cs, WinForms) as a single EXE:
//   release/Liner-Setup-<version>-LinerGUI.exe
//
// The bootstrapper extracts the payload to
// %LOCALAPPDATA%\Programs\Liner, creates shortcuts, and launches Liner.
// No NSIS wizard is shown.
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const releaseDir = join(root, "release");
const unpackedDir = join(releaseDir, "win-unpacked");
const stagingDir = join(root, ".installer-stage");
const payloadZip = join(stagingDir, "payload.zip");
const installerExe = join(root, "installer", "bin", "Liner-Setup.exe");
const pkg = JSON.parse(
  await import("node:fs").then((m) => m.readFileSync(join(root, "package.json"), "utf8")),
);
const finalExe = join(releaseDir, `Liner-Setup-${pkg.version}-LinerGUI.exe`);

function run(cmd, opts = {}) {
  console.log(`[installer] ${cmd}`);
  execSync(cmd, { stdio: "inherit", shell: true, ...opts });
}

for (const step of [
  "pnpm native:build",
  "pnpm glyph:build",
  "pnpm old:build",
  "pnpm electron:build:win",
]) {
  run(step, { cwd: root });
}

if (!existsSync(join(unpackedDir, "liner.exe"))) {
  throw new Error(`Packaged app not found at ${unpackedDir} (electron-builder output missing)`);
}

// Zip the unpacked app as the embedded payload.
rmSync(stagingDir, { recursive: true, force: true });
mkdirSync(stagingDir, { recursive: true });
console.log(`[installer] zipping payload -> ${payloadZip}`);
await zipDir(unpackedDir, payloadZip);

const csc = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe";
if (!existsSync(csc)) throw new Error(`C# compiler not found at ${csc}`);
mkdirSync(dirname(installerExe), { recursive: true });
const iconPath = join(root, "build", "icon.ico");
const iconArg = existsSync(iconPath) ? ` /win32icon:"${iconPath}"` : "";
// csc treats bare names as source files; reference assemblies need /r:.
run(
  `"${csc}" /nologo /target:winexe /platform:anycpu${iconArg} /out:"${installerExe}" /resource:"${payloadZip}",LinerPayload /r:System.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll "${join(root, "installer", "LinerInstaller.cs")}"`,
  { cwd: root },
);

mkdirSync(releaseDir, { recursive: true });
rmSync(finalExe, { force: true });
execSync(`copy /Y "${installerExe}" "${finalExe}"`, { stdio: "inherit", shell: true });
console.log(`[installer] done -> ${finalExe}`);

async function zipDir(sourceDir, zipPath) {
  // PowerShell's Compress-Archive writes a standard zip that .NET's
  // ZipArchive can read back. Prefer it for a valid archive.
  run(
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "Compress-Archive -Path '${sourceDir}\\*' -DestinationPath '${zipPath}' -Force"`,
  );
}
