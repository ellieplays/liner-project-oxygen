import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Client for the Rust sidecar in native/liner-core (hash/probe/scan).
 * Every helper returns null when the binary is missing or fails, and
 * callers fall back to the JS implementations — the sidecar is an
 * optimization, never a requirement.
 */

export interface CoreHashResult {
  path: string;
  sha1?: string;
  error?: string;
}

export interface CoreProbeResult {
  path: string;
  title: string | null;
  artists: string[];
  album: string | null;
  durationMs: number;
  coverMime?: string;
  coverBase64?: string;
  error?: string;
}

const EXE_NAME = process.platform === "win32" ? "liner-core.exe" : "liner-core";

export function coreCandidates(
  cwd: string = process.cwd(),
  resourcesPath?: string,
): string[] {
  const candidates: string[] = [];
  // Packaged build: electron-builder extraResources -> <resources>/liner-core/
  if (resourcesPath)
    candidates.push(path.join(resourcesPath, "liner-core", EXE_NAME));
  candidates.push(path.join(cwd, "resources", "liner-core", EXE_NAME));
  candidates.push(
    path.join(cwd, "native", "liner-core", "target", "release", EXE_NAME),
  );
  return candidates;
}

export function resolveCorePath(
  env: Record<string, string | undefined> = process.env,
  cwd: string = process.cwd(),
  exists: (candidate: string) => boolean = fs.existsSync,
  resourcesPath?: string,
): string | null {
  const override = env.LINER_CORE_PATH;
  if (override) return exists(override) ? override : null;
  const effectiveResources =
    resourcesPath ??
    (typeof process.resourcesPath === "string"
      ? process.resourcesPath
      : undefined);
  for (const candidate of coreCandidates(cwd, effectiveResources)) {
    if (exists(candidate)) return candidate;
  }
  return null;
}

export function parseJsonLines<T>(stdout: string): T[] {
  const results: T[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      results.push(JSON.parse(trimmed) as T);
    } catch {
      // Ignore non-JSON noise on stdout; per-file errors ride inline.
    }
  }
  return results;
}

let cachedPath: string | null | undefined;

function runCore(args: string[]): Promise<string | null> {
  if (cachedPath === undefined) cachedPath = resolveCorePath();
  const bin = cachedPath;
  if (!bin) return Promise.resolve(null);
  return new Promise((resolve) => {
    execFile(
      bin,
      args,
      { maxBuffer: 64 * 1024 * 1024, windowsHide: true },
      (error, stdout) => resolve(error ? null : stdout),
    );
  });
}

/** Map of path -> 20-char content id (same ids the JS importer derives). */
export async function coreHashFiles(
  paths: string[],
): Promise<Map<string, string> | null> {
  if (paths.length === 0) return null;
  const stdout = await runCore(["hash", ...paths]);
  if (stdout === null) return null;
  const ids = new Map<string, string>();
  for (const result of parseJsonLines<CoreHashResult>(stdout)) {
    if (result.sha1) ids.set(result.path, result.sha1);
  }
  return ids.size > 0 ? ids : null;
}

export async function coreProbeFile(
  filePath: string,
): Promise<CoreProbeResult | null> {
  const stdout = await runCore(["probe", filePath]);
  if (stdout === null) return null;
  const [result] = parseJsonLines<CoreProbeResult>(stdout);
  return result && !result.error ? result : null;
}
