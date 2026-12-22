// Plugin catalog + install service for the Glyph UI embedded in Oxygen.
// Mirrors the native Glyph plugin flow (glyph-core plugins): checked
// listings come from glyphmusic/plugins index.json, community listings
// from the GitHub topic search for `glyph-plugin`, manifests are
// glyph-plugin.json files, and installed plugins live in
// <userData>/glyph-plugins/<id>/ (manifest, origin.json, code, look/).
// Plugin code (Wasm/JS) is downloaded and stored but not executed in
// Oxygen; data-only plugins (themes, looks, texts, settings) apply fully.
import { app } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { handleTrusted } from "./ipc-guard.js";

export const INDEX_URL =
  "https://raw.githubusercontent.com/glyphmusic/plugins/main/index.json";
export const SEARCH_URL =
  "https://api.github.com/search/repositories?q=topic:glyph-plugin+fork:true&sort=updated&order=desc&per_page=100";
const MANIFEST_FILE = "glyph-plugin.json";
const CATALOG_TTL_S = 3600;
const COMMUNITY_MAX = 60;
const MAX_MANIFEST = 256 * 1024;
const MAX_CODE = 16 * 1024 * 1024;
const MAX_SCRIPT = 2 * 1024 * 1024;
const MAX_ICON = 256 * 1024;
const MAX_LOOK_TOTAL = 32 * 1024 * 1024;
const MAX_ZIP_TOTAL = 64 * 1024 * 1024;
const APP_VERSION = "0.20.5";
const LOCAL_REPO = "local";

type AnyRecord = Record<string, any>;
type FetchFn = (url: string, init?: any) => Promise<any>;

interface Listing {
  repo: string;
  path: string;
  rev: string;
  checked: boolean;
  stars?: number | null;
  updated?: string | null;
  manifest: AnyRecord;
  versions: AnyRecord[];
}

interface Origin {
  repo: string;
  path: string;
  rev: string;
  checked: boolean;
  installed_at: number;
}

interface InstalledPlugin {
  manifest: AnyRecord;
  origin: Origin;
}

interface PluginStateFile {
  disabled: string[];
  localOnly: string[];
  order: string[];
}

interface CatalogCache {
  fetched_at: number;
  checked: Listing[];
  community: Listing[];
  search_etag: string | null;
  topic_repos: AnyRecord[];
  partial: boolean;
}

// ---------------------------------------------------------------- helpers

export function validId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    /^[a-z0-9-]+$/.test(id) &&
    id.length >= 1 &&
    id.length <= 64
  );
}

export function validRepo(repo: unknown): repo is string {
  if (typeof repo !== "string") return false;
  const parts = repo.split("/");
  return (
    parts.length === 2 &&
    parts.every((p) => /^[A-Za-z0-9_.-]+$/.test(p) && p !== "." && p !== "..")
  );
}

export function validPath(p: unknown): p is string {
  if (typeof p !== "string") return false;
  if (p === "") return true;
  if (p.startsWith("/") || p.includes("\\")) return false;
  return p
    .split("/")
    .every((seg) => seg !== "" && seg !== "." && seg !== ".." && /^[A-Za-z0-9_.\-]+$/.test(seg));
}

function validRev40(rev: unknown): rev is string {
  return typeof rev === "string" && /^[0-9a-f]{40}$/i.test(rev);
}

function parseVersion(v: string): number[] | null {
  const m = v.trim().match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
}

export function versionOrder(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (pa && pb) {
    for (let i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) return pa[i] - pb[i];
    }
    return 0;
  }
  if (pa) return 1;
  if (pb) return -1;
  return 0;
}

function isNewer(a: string, b: string): boolean {
  return versionOrder(a, b) > 0;
}

/** "ok" | "needs_newer_app" | "needs_older_app" for min/max against APP_VERSION. */
export function fitStatus(manifest: AnyRecord): string {
  const app = parseVersion(APP_VERSION)!;
  const min = manifest.min_app ? parseVersion(String(manifest.min_app)) : null;
  if (min) {
    for (let i = 0; i < 3; i++) {
      if (app[i] < min[i]) return "needs_newer_app";
      if (app[i] > min[i]) break;
    }
  }
  const maxRaw = manifest.max_app ? String(manifest.max_app) : "";
  if (maxRaw) {
    const minorOnly = /^(\d+)\.(\d+)(?:\.x|\.X)?$/.test(maxRaw.trim());
    const max = parseVersion(maxRaw);
    if (max) {
      if (minorOnly) {
        if (app[0] > max[0] || (app[0] === max[0] && app[1] > max[1]))
          return "needs_older_app";
      } else {
        for (let i = 0; i < 3; i++) {
          if (app[i] > max[i]) return "needs_older_app";
          if (app[i] < max[i]) break;
        }
      }
    }
  }
  return "ok";
}

export function validateManifest(m: AnyRecord): string {
  if (!m || typeof m !== "object") return "broken";
  if (typeof m.schema === "number" && m.schema > 3) return "needs_newer_app";
  if (!validId(m.id)) return "broken";
  if (typeof m.name !== "string" || !m.name) return "broken";
  if (typeof m.version !== "string" || !parseVersion(m.version)) return "broken";
  if (!["theme", "extension", "plugin", "bundle"].includes(String(m.kind)))
    return "needs_newer_app";
  const fit = fitStatus(m);
  if (fit !== "ok") return fit;
  if (m.theme && parseHexColor(m.theme.accent) === null) return "broken";
  return "ok";
}

export function installableOf(listing: Listing): string {
  const v = validateManifest(listing.manifest);
  if (v !== "ok") return v;
  if (!listing.checked && listing.manifest.main) return "broken";
  return "ok";
}

export function parseHexColor(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const h = s.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return parseInt(h, 16);
}

export function themeColors(m: AnyRecord): AnyRecord | null {
  const t = m.theme;
  if (!t || typeof t !== "object") return null;
  const accent = parseHexColor(t.accent);
  if (accent === null) return null;
  let glow: number[] | null = null;
  if (Array.isArray(t.glow)) {
    glow = [];
    for (const g of t.glow) {
      const c = parseHexColor(g);
      if (c === null) return null;
      glow.push(c);
    }
    if (glow.length !== 3) glow = glow.slice(0, 3) as number[];
  }
  const base = t.base !== undefined ? parseHexColor(t.base) : 0x030303;
  if (base === null) return null;
  return { accent, glow, base };
}

export function textGet(text: any, lang = "en"): string {
  if (typeof text === "string") return text;
  if (text && typeof text === "object") {
    if (typeof text[lang] === "string") return text[lang];
    if (typeof text.en === "string") return text.en;
    const first = Object.values(text).find((v) => typeof v === "string");
    if (typeof first === "string") return first;
  }
  return "";
}

const FONT_EXTS = ["woff2", "woff", "ttf", "otf"];
export function isFontFile(name: string): boolean {
  return FONT_EXTS.includes(extOf(name));
}

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function lookFiles(look: AnyRecord | undefined): string[] {
  if (!look) return [];
  const out = new Set<string>();
  const add = (v: any) => {
    if (typeof v === "string" && v) out.add(v);
  };
  add(look.css);
  for (const b of look.backgrounds ?? []) add(b);
  for (const a of look.assets ?? []) add(a);
  for (const f of Object.values(look.icons ?? {})) add(f);
  for (const f of Object.values(look.icons_hover ?? {})) add(f);
  for (const f of [look.font, look.mono]) {
    if (typeof f === "string" && isFontFile(f)) add(f);
  }
  add(look.app_icon);
  return [...out].sort();
}

export function manifestFiles(m: AnyRecord): string[] {
  const out = new Set(lookFiles(m.look));
  if (typeof m.icon === "string" && m.icon) out.add(m.icon);
  return [...out].sort();
}

function maxFileSize(m: AnyRecord, name: string): number {
  let max = 0;
  const look = m.look ?? {};
  if (look.css === name) max = Math.max(max, 1024 * 1024);
  if ((look.backgrounds ?? []).includes(name)) max = Math.max(max, 16 * 1024 * 1024);
  if ((look.assets ?? []).includes(name)) max = Math.max(max, 16 * 1024 * 1024);
  const iconFiles = [
    ...Object.values(look.icons ?? {}),
    ...Object.values(look.icons_hover ?? {}),
  ];
  if (iconFiles.includes(name)) max = Math.max(max, MAX_ICON);
  if (isFontFile(name)) max = Math.max(max, 16 * 1024 * 1024);
  if (look.app_icon === name) max = Math.max(max, 1024 * 1024);
  if (m.icon === name) max = Math.max(max, MAX_ICON);
  return max;
}

function pngSize(bytes: Buffer): [number, number] | null {
  if (
    bytes.length < 24 ||
    bytes.toString("latin1", 1, 4) !== "PNG" ||
    bytes.readUInt32BE(16) === undefined
  )
    return null;
  if (bytes[12] !== 73 || bytes[13] !== 72 || bytes[14] !== 68 || bytes[15] !== 82)
    return null;
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

export function checkPluginFile(m: AnyRecord, name: string, bytes: Buffer): void {
  const max = maxFileSize(m, name);
  if (max === 0) throw new Error(`${name}: not a file of the plugin`);
  if (bytes.length > max) throw new Error(`${name} is too large`);
  const ext = extOf(name);
  const text = bytes.toString("utf8");
  const isAppIcon = m.look?.app_icon === name;
  const isIcon = m.icon === name;
  let ok = false;
  if (ext === "css") ok = true;
  else if (ext === "png" && isAppIcon) {
    const size = pngSize(bytes);
    ok = !!size && size[0] === size[1] && size[0] >= 64 && size[0] <= 1024;
  } else if (ext === "png") ok = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50;
  else if (ext === "jpg" || ext === "jpeg") ok = bytes[0] === 0xff && bytes[1] === 0xd8;
  else if (ext === "webp")
    ok = text.startsWith("RIFF") && bytes.toString("latin1", 8, 12) === "WEBP";
  else if (ext === "gif") ok = text.startsWith("GIF8");
  else if (ext === "mp4" || ext === "webm") ok = true;
  else if (ext === "svg") ok = text.includes("<svg") && !text.toLowerCase().includes("<script");
  else if (ext === "woff2") ok = text.slice(0, 4) === "wOF2";
  else if (ext === "woff") ok = text.slice(0, 4) === "wOFF";
  else if (ext === "ttf") ok = bytes.readUInt32BE(0) === 0x00010000 || text.startsWith("true");
  else if (ext === "otf") ok = text.slice(0, 4) === "OTTO";
  if (isIcon && ext === "png") {
    const size = pngSize(bytes);
    ok = !!size && size[0] === size[1] && size[0] >= 32 && size[0] <= 1024;
  }
  if (!ok) throw new Error(`${name}: not a valid ${ext} file`);
}

export function checkCode(main: string, bytes: Buffer): void {
  if (main.endsWith(".js")) {
    if (bytes.length > MAX_SCRIPT) throw new Error("the script is too large");
    const text = bytes.toString("utf8");
    if (Buffer.from(text, "utf8").length !== bytes.length || text.includes("\0"))
      throw new Error("the script is not UTF-8 text");
    return;
  }
  if (bytes.length > MAX_CODE) throw new Error("plugin code is too large");
  if (!(bytes[0] === 0 && bytes.toString("latin1", 1, 4) === "asm"))
    throw new Error("plugin code is not a WebAssembly module");
}

export function isScript(main: string): boolean {
  return main.endsWith(".js");
}

function mimeOf(name: string): string | null {
  switch (extOf(name)) {
    case "png": return "image/png";
    case "jpg": case "jpeg": return "image/jpeg";
    case "webp": return "image/webp";
    case "gif": return "image/gif";
    case "svg": return "image/svg+xml";
    case "woff2": return "font/woff2";
    case "woff": return "font/woff";
    case "ttf": return "font/ttf";
    case "otf": return "font/otf";
    case "css": return "text/css";
    default: return null;
  }
}

export function coerceValue(item: AnyRecord, value: unknown): unknown {
  switch (item.kind) {
    case "toggle":
      return typeof value === "boolean" ? value : null;
    case "slider": {
      if (typeof value !== "number" || !Number.isFinite(value)) return null;
      const min = typeof item.min === "number" ? item.min : 0;
      const max = typeof item.max === "number" ? item.max : 100;
      let x = Math.min(max, Math.max(min, value));
      if (typeof item.step === "number" && item.step > 0) {
        x = Math.min(max, Math.max(min, min + Math.round((x - min) / item.step) * item.step));
      }
      return x;
    }
    case "select":
      return typeof value === "string" &&
        (item.options ?? []).some((o: AnyRecord) => o.value === value)
        ? value
        : null;
    case "text":
      return typeof value === "string" ? value.slice(0, 500) : null;
    default:
      return null;
  }
}

export function itemValue(item: AnyRecord, values: AnyRecord): unknown {
  if (item.id in values) return values[item.id];
  if (item.default !== undefined) return item.default;
  switch (item.kind) {
    case "toggle": return false;
    case "slider": return typeof item.min === "number" ? item.min : 0;
    case "select": return item.options?.[0]?.value ?? "";
    case "text": return "";
    default: return null;
  }
}

// Minimal zip reader (store + deflate) for plugin .zip installs.
export interface ZipEntry {
  name: string;
  data: Buffer;
}

export function readZip(buf: Buffer): ZipEntry[] {
  const EOCD_SIG = 0x06054b50;
  const CD_SIG = 0x02014b50;
  const LH_SIG = 0x04034b50;
  let eocd = -1;
  const minPos = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  if (count > 500) throw new Error("zip has too many files");
  const entries: ZipEntry[] = [];
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== CD_SIG) throw new Error("corrupt zip directory");
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const uncompSize = buf.readUInt32LE(off + 24);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString("utf8", off + 46, off + 46 + nameLen);
    off += 46 + nameLen + extraLen + commentLen;
    if (buf.readUInt32LE(localOff) !== LH_SIG) throw new Error("corrupt zip entry");
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const comp = buf.subarray(dataStart, dataStart + compSize);
    let data: Buffer;
    if (method === 0) data = Buffer.from(comp);
    else if (method === 8) data = inflateRawSync(comp);
    else throw new Error(`unsupported zip compression method ${method}`);
    if (data.length !== uncompSize) throw new Error(`zip entry ${name} is corrupt`);
    total += data.length;
    if (total > MAX_ZIP_TOTAL) throw new Error("zip is too large");
    entries.push({ name, data });
  }
  return entries;
}

function zipManifest(entries: ZipEntry[]): { manifest: AnyRecord; prefix: string } {
  const find = (name: string) =>
    entries.find((e) => e.name === name) ??
    entries.find((e) => e.name.endsWith(`/${name}`));
  const hit = find(MANIFEST_FILE);
  if (!hit) throw new Error("no glyph-plugin.json in the zip");
  const prefix = hit.name.slice(0, hit.name.length - MANIFEST_FILE.length);
  const manifest = JSON.parse(hit.data.toString("utf8")) as AnyRecord;
  return { manifest, prefix };
}

function safeJoin(root: string, rel: string): string {
  if (rel.startsWith("/") || rel.includes("\\") || rel.split("/").includes(".."))
    throw new Error(`unsafe path in plugin: ${rel}`);
  const full = path.join(root, ...rel.split("/"));
  if (full !== root && !full.startsWith(root + path.sep))
    throw new Error(`unsafe path in plugin: ${rel}`);
  return full;
}

// ------------------------------------------------------------------ store

export class GlyphPluginStore {
  constructor(
    private root: string,
    private fetchFn: FetchFn = (url, init) => fetch(url, init),
  ) {}

  private pluginsDir(): string {
    return this.root;
  }

  private async readJson<T>(file: string, fallback: T): Promise<T> {
    try {
      return JSON.parse(await fs.readFile(file, "utf8")) as T;
    } catch {
      return fallback;
    }
  }

  private async writeJson(file: string, value: unknown): Promise<void> {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(value, null, 2), "utf8");
  }

  private async loadState(): Promise<PluginStateFile> {
    const s = await this.readJson<Partial<PluginStateFile>>(
      path.join(this.root, "state.json"),
      {},
    );
    return {
      disabled: Array.isArray(s.disabled) ? s.disabled : [],
      localOnly: Array.isArray(s.localOnly) ? s.localOnly : [],
      order: Array.isArray(s.order) ? s.order : [],
    };
  }

  private async saveState(state: PluginStateFile): Promise<void> {
    await this.writeJson(path.join(this.root, "state.json"), state);
  }

  private async fetchJson(url: string, headers?: AnyRecord): Promise<any> {
    const r = await this.fetchFn(url, { headers });
    if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${url}`);
    return r.json();
  }

  private async fetchBytes(url: string, maxBytes: number): Promise<Buffer> {
    const r = await this.fetchFn(url);
    if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${url}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > maxBytes) throw new Error("file too large");
    return buf;
  }

  private rawUrl(repo: string, rev: string, file: string): string {
    return `https://raw.githubusercontent.com/${repo}/${rev}/${file}`;
  }

  private async fetchManifest(
    repo: string,
    rev: string,
    p: string,
  ): Promise<AnyRecord> {
    if (!validRepo(repo) || !validPath(p))
      throw new Error("invalid plugin location");
    const file = p ? `${p}/${MANIFEST_FILE}` : MANIFEST_FILE;
    const bytes = await this.fetchBytes(this.rawUrl(repo, rev, file), MAX_MANIFEST);
    return JSON.parse(bytes.toString("utf8")) as AnyRecord;
  }

  async catalog(force = false): Promise<CatalogCache> {
    const cacheFile = path.join(this.pluginsDir(), "catalog.json");
    const cached = await this.readJson<CatalogCache | null>(cacheFile, null);
    const now = Math.floor(Date.now() / 1000);
    if (
      cached &&
      !force &&
      !cached.partial &&
      now - (cached.fetched_at ?? 0) < CATALOG_TTL_S
    ) {
      return cached;
    }
    const prev: CatalogCache = cached ?? {
      fetched_at: 0,
      checked: [],
      community: [],
      search_etag: null,
      topic_repos: [],
      partial: false,
    };
    let partial = false;

    let checked = prev.checked;
    try {
      const index = await this.fetchJson(INDEX_URL);
      checked = listingsFromIndex(index);
    } catch {
      partial = true;
    }

    let topicRepos = prev.topic_repos;
    let etag = prev.search_etag;
    let refetch = false;
    try {
      const headers: AnyRecord = {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
      };
      if (etag) headers["if-none-match"] = etag;
      const r = await this.fetchFn(SEARCH_URL, { headers });
      if (r.status === 304) {
        refetch = false;
      } else if (r.status === 403 || r.status === 429) {
        throw new Error("GitHub rate limit reached");
      } else {
        if (!r.ok) throw new Error(`HTTP ${r.status} topic search`);
        const page = await r.json();
        etag = r.headers?.get?.("etag") ?? etag;
        topicRepos = (page.items ?? []).filter(
          (t: AnyRecord) => !t.archived && validRepo(t.full_name),
        );
        refetch = true;
      }
    } catch {
      partial = true;
    }

    for (const l of checked) {
      if (!l.path) {
        const t = topicRepos.find(
          (r: AnyRecord) => String(r.full_name).toLowerCase() === l.repo.toLowerCase(),
        );
        if (t) {
          l.stars = t.stargazers_count ?? l.stars;
          if (t.pushed_at) l.updated = t.pushed_at;
        }
      }
    }

    let community: Listing[];
    if (refetch || prev.community.length === 0 || force) {
      community = await this.communityListings(topicRepos, checked);
    } else {
      community = prev.community.filter(
        (l) =>
          !checked.some(
            (c) => c.manifest.id === l.manifest.id || c.repo.toLowerCase() === l.repo.toLowerCase(),
          ),
      );
    }

    const out: CatalogCache = {
      fetched_at: now,
      checked,
      community,
      search_etag: etag,
      topic_repos: topicRepos,
      partial,
    };
    if (checked.length === 0 && community.length === 0 && partial) {
      throw new Error("plugin catalog unreachable");
    }
    await this.writeJson(cacheFile, out).catch(() => undefined);
    return out;
  }

  async catalogWire(force = false): Promise<AnyRecord> {
    const c = await this.catalog(force);
    const { installed, unfit } = await this.scan();
    const installedIds = new Set(
      [...installed, ...unfit].map((p) => String(p.manifest.id)),
    );
    const map = (l: Listing) => toListingWire(l, APP_VERSION, () => c, installedIds);
    return {
      checked: c.checked.map(map),
      community: c.community.map(map),
      partial: c.partial,
    };
  }

  private async communityListings(
    repos: AnyRecord[],
    checked: Listing[],
  ): Promise<Listing[]> {
    const todo = repos
      .filter(
        (r) =>
          !checked.some(
            (c) => c.repo.toLowerCase() === String(r.full_name).toLowerCase(),
          ),
      )
      .slice(0, COMMUNITY_MAX);
    const found: Listing[] = [];
    for (let i = 0; i < todo.length; i += 8) {
      const chunk = todo.slice(i, i + 8);
      const results = await Promise.all(
        chunk.map(async (r) => {
          try {
            const manifest = await this.fetchManifest(String(r.full_name), "HEAD", "");
            return {
              repo: String(r.full_name),
              path: "",
              rev: "HEAD",
              checked: false,
              stars: r.stargazers_count ?? null,
              updated: r.pushed_at ? String(r.pushed_at) : null,
              manifest,
              versions: [],
            } satisfies Listing;
          } catch {
            return null;
          }
        }),
      );
      for (const l of results) if (l) found.push(l);
    }
    found.sort(
      (a, b) =>
        (b.stars ?? 0) - (a.stars ?? 0) || a.repo.localeCompare(b.repo),
    );
    const out: Listing[] = [];
    for (const l of found) {
      if (
        validId(l.manifest.id) &&
        !checked.some((c) => c.manifest.id === l.manifest.id) &&
        !out.some((c) => c.manifest.id === l.manifest.id)
      ) {
        out.push(l);
      }
    }
    return out;
  }

  private cachedCatalog(): Promise<CatalogCache | null> {
    return this.readJson<CatalogCache | null>(
      path.join(this.pluginsDir(), "catalog.json"),
      null,
    );
  }

  private async scan(): Promise<{
    installed: InstalledPlugin[];
    unfit: InstalledPlugin[];
  }> {
    let names: string[] = [];
    try {
      names = await fs.readdir(this.pluginsDir());
    } catch {
      return { installed: [], unfit: [] };
    }
    const installed: InstalledPlugin[] = [];
    const unfit: InstalledPlugin[] = [];
    for (const name of names.sort()) {
      const dir = path.join(this.pluginsDir(), name);
      const stat = await fs.stat(dir).catch(() => null);
      if (!stat?.isDirectory()) continue;
      const manifest = await this.readJson<AnyRecord | null>(
        path.join(dir, MANIFEST_FILE),
        null,
      );
      if (!manifest || manifest.id !== name) continue;
      const origin = await this.readJson<Origin>(path.join(dir, "origin.json"), {
        repo: LOCAL_REPO,
        path: "",
        rev: "local",
        checked: false,
        installed_at: 0,
      });
      const plugin = { manifest, origin };
      const fit = fitStatus(manifest);
      if (fit === "ok") installed.push(plugin);
      else if (fit === "needs_newer_app" || fit === "needs_older_app")
        unfit.push(plugin);
    }
    const byName = (a: InstalledPlugin, b: InstalledPlugin) =>
      String(a.manifest.name).toLowerCase().localeCompare(String(b.manifest.name).toLowerCase());
    installed.sort(byName);
    unfit.sort(byName);
    return { installed, unfit };
  }

  private sortByOrder(list: InstalledPlugin[], order: string[]): InstalledPlugin[] {
    return [...list].sort((a, b) => {
      const ia = order.indexOf(String(a.manifest.id));
      const ib = order.indexOf(String(b.manifest.id));
      return (ia < 0 ? Number.MAX_SAFE_INTEGER : ia) - (ib < 0 ? Number.MAX_SAFE_INTEGER : ib);
    });
  }

  private pluginDir(id: string): string {
    return path.join(this.pluginsDir(), id);
  }

  private lookPath(p: InstalledPlugin, name: string): string {
    const dir = this.pluginDir(String(p.manifest.id));
    return p.origin.repo === LOCAL_REPO
      ? path.join(dir, ...name.split("/"))
      : path.join(dir, "look", ...name.split("/"));
  }

  private async lookBytes(p: InstalledPlugin, name: string): Promise<Buffer | null> {
    if (!manifestFiles(p.manifest).includes(name) || !validPath(name.split("/").slice(0, -1).join("/")))
      return null;
    try {
      const bytes = await fs.readFile(this.lookPath(p, name));
      checkPluginFile(p.manifest, name, bytes);
      return bytes;
    } catch {
      return null;
    }
  }

  private async lookDataUrl(p: InstalledPlugin, name: string): Promise<string | null> {
    const mime = mimeOf(name);
    const bytes = await this.lookBytes(p, name);
    if (!mime || !bytes) return null;
    return `data:${mime};base64,${bytes.toString("base64")}`;
  }

  private async lookCssText(p: InstalledPlugin): Promise<string> {
    const cssName = p.manifest.look?.css;
    if (!cssName) return "";
    const bytes = await this.lookBytes(p, cssName);
    if (!bytes) return "";
    const css = bytes.toString("utf8");
    const assets: string[] = p.manifest.look.assets ?? [];
    const files = manifestFiles(p.manifest);
    const replacements = new Map<string, string>();
    for (const asset of [...assets, ...files]) {
      const url = await this.lookDataUrl(p, asset);
      if (url) replacements.set(asset, url);
    }
    return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (whole, _q, ref) => {
      const clean = String(ref).trim();
      return replacements.has(clean) ? `url(${replacements.get(clean)})` : whole;
    });
  }

  private listingWire(
    listing: Listing,
    catalog: CatalogCache | null,
    installedIds: Set<string>,
  ): AnyRecord {
    return toListingWire(listing, APP_VERSION, () => catalog, installedIds);
  }

  async state(): Promise<AnyRecord> {
    const [scanned, stateFile, catalog] = await Promise.all([
      this.scan(),
      this.loadState(),
      this.cachedCatalog(),
    ]);
    const installed = this.sortByOrder(scanned.installed, stateFile.order);
    const unfit = this.sortByOrder(scanned.unfit, stateFile.order);
    const installedIds = new Set(
      [...installed, ...unfit].map((p) => String(p.manifest.id)),
    );
    const toWire = async (p: InstalledPlugin, isUnfit: boolean) =>
      this.installedWire(p, catalog, installedIds, stateFile, isUnfit);
    return {
      installed: await Promise.all(installed.map((p) => toWire(p, false))),
      unfit: await Promise.all(unfit.map((p) => toWire(p, true))),
      ui: await this.uiState(installed, stateFile),
      can_pin_icon: false,
    };
  }

  private async installedWire(
    p: InstalledPlugin,
    catalog: CatalogCache | null,
    installedIds: Set<string>,
    stateFile: PluginStateFile,
    _isUnfit: boolean,
  ): Promise<AnyRecord> {
    const m = p.manifest;
    const fromCat = catalog
      ? [...catalog.checked, ...catalog.community].find(
          (l) =>
            l.manifest.id === m.id &&
            l.repo.toLowerCase() === String(p.origin.repo).toLowerCase(),
        )
      : undefined;
    const listing: Listing = {
      repo: p.origin.repo,
      path: p.origin.path ?? "",
      rev: p.origin.rev ?? "",
      checked: !!p.origin.checked,
      stars: fromCat?.stars ?? null,
      updated: fromCat?.updated ?? null,
      manifest: m,
      versions: fromCat?.versions ?? [],
    };
    const wire = toListingWire(listing, APP_VERSION, () => catalog, installedIds);
    // Update: newer catalog listing (same repo), else newest fitting version.
    let update: AnyRecord | null = null;
    if (fromCat && isNewer(String(fromCat.manifest.version), String(m.version))) {
      if (installableOf(fromCat) === "ok") {
        update = toListingWire(fromCat, APP_VERSION, () => catalog, installedIds);
      }
    }
    if (!update && fromCat) {
      const fitting = fittingVersion(fromCat);
      if (fitting) {
        update = withVersion(
          toListingWire(fromCat, APP_VERSION, () => catalog, installedIds),
          fitting,
        );
      }
    }
    wire.update = update;
    wire.latest = fromCat ? String(fromCat.manifest.version) : null;
    // Preview from disk for installed look files.
    if (m.look && wire.look && typeof wire.look === "object") {
      const icons: AnyRecord = {};
      for (const [name, file] of Object.entries(m.look.icons ?? {})) {
        const url = await this.lookDataUrl(p, String(file));
        if (url) icons[name] = url;
      }
      wire.look.preview = {
        app_icon: m.look.app_icon
          ? await this.lookDataUrl(p, String(m.look.app_icon))
          : null,
        icons,
        backgrounds: Array.isArray(wire.look.preview?.backgrounds)
          ? wire.look.preview.backgrounds
          : [],
      };
    }
    wire.look_problems = await this.lookProblems(p);
    const iconUrl = m.icon ? await this.lookDataUrl(p, String(m.icon)) : null;
    if (iconUrl) wire.icon = iconUrl;
    wire.local = p.origin.repo === LOCAL_REPO;
    wire.official =
      p.origin.repo !== LOCAL_REPO &&
      officialRepo(String(p.origin.repo));
    wire.installed_at = p.origin.installed_at ?? 0;
    const disabled = stateFile.disabled.includes(String(m.id));
    const values = await this.loadValues(String(m.id));
    wire.enabled = !disabled;
    wire.local_only = stateFile.localOnly.includes(String(m.id));
    wire.synced = false;
    wire.has_page =
      ((m.main && (p.origin.checked || p.origin.repo === LOCAL_REPO)) ||
        m.look) &&
      hasOwnPage(m) &&
      !disabled;
    wire.missing_credentials = (m.settings ?? [])
      .flatMap((s: AnyRecord) => s.items ?? [])
      .some(
        (i: AnyRecord) =>
          i.required && i.secret && !values[i.id],
      );
    wire.stopped = m.main
      ? "Plugin code does not run inside Oxygen yet"
      : null;
    wire.log = [];
    return wire;
  }

  private async lookProblems(p: InstalledPlugin): Promise<string[]> {
    const problems: string[] = [];
    for (const name of manifestFiles(p.manifest)) {
      const bytes = await this.lookBytes(p, name);
      if (!bytes) problems.push(`${name}: missing`);
      else {
        try {
          checkPluginFile(p.manifest, name, bytes);
        } catch (e) {
          problems.push(e instanceof Error ? e.message : String(e));
        }
      }
    }
    return problems;
  }

  private async loadValues(id: string): Promise<AnyRecord> {
    if (!validId(id)) return {};
    return this.readJson<AnyRecord>(
      path.join(this.pluginDir(id), "values.json"),
      {},
    );
  }

  private async uiState(
    installedSorted: InstalledPlugin[],
    stateFile: PluginStateFile,
  ): Promise<AnyRecord> {
    const enabled = installedSorted.filter(
      (p) => !stateFile.disabled.includes(String(p.manifest.id)),
    );
    const strings: AnyRecord = {};
    for (const p of enabled) {
      for (const [lang, map] of Object.entries(p.manifest.strings ?? {})) {
        const target = (strings[lang] ??= {});
        for (const [k, v] of Object.entries(map as AnyRecord)) {
          if (!(k in target)) target[k] = v;
        }
      }
    }
    const pages = enabled
      .filter(
        (p) =>
          ((p.manifest.main &&
            (p.origin.checked || p.origin.repo === LOCAL_REPO)) ||
            p.manifest.look) &&
          hasOwnPage(p.manifest),
      )
      .map((p) => ({ id: String(p.manifest.id), name: String(p.manifest.name) }));

    const sections: AnyRecord[] = [];
    for (const p of enabled) {
      if (p.manifest.main || !p.manifest.look) continue;
      const values = await this.loadValues(String(p.manifest.id));
      for (const s of p.manifest.settings ?? []) {
        sections.push({
          plugin: String(p.manifest.id),
          plugin_name: String(p.manifest.name),
          page: s.page ?? "own",
          title: textGet(s.title),
          after: s.after ?? "",
          items: (s.items ?? []).map((item: AnyRecord) =>
            this.itemWire(p, item, values),
          ),
        });
      }
    }

    const looks: AnyRecord[] = [];
    for (const p of enabled) {
      const look = p.manifest.look;
      if (!look) continue;
      const icons: AnyRecord = {};
      for (const [name, file] of Object.entries(look.icons ?? {})) {
        const bytes = await this.lookBytes(p, String(file));
        if (bytes) icons[name] = bytes.toString("utf8");
      }
      const iconsHover: AnyRecord = {};
      for (const [name, file] of Object.entries(look.icons_hover ?? {})) {
        const bytes = await this.lookBytes(p, String(file));
        if (bytes) iconsHover[name] = bytes.toString("utf8");
      }
      looks.push({
        plugin: String(p.manifest.id),
        theme: p.manifest.kind === "theme",
        font: fontName(look.font),
        radius: look.radius ?? null,
        radii: look.radii ?? {},
        font_data: look.font ? await this.lookDataUrl(p, String(look.font)) : null,
        mono: fontName(look.mono),
        mono_data: look.mono ? await this.lookDataUrl(p, String(look.mono)) : null,
        home: look.home ?? null,
        sidebar: look.sidebar ?? null,
        tabs: look.tabs ?? null,
        shell: look.shell ?? null,
        sidebar_position: look.sidebar_position ?? "",
        splash: look.splash ?? null,
        spacing: look.spacing ?? null,
        spacings: look.spacings ?? {},
        css: await this.lookCssText(p),
        icons,
        icons_hover: iconsHover,
        icon_hover: look.icon_hover ?? {},
      });
    }

    const icons: AnyRecord = {};
    for (const p of enabled) {
      if (!p.manifest.icon) continue;
      const url = await this.lookDataUrl(p, String(p.manifest.icon));
      if (url) icons[String(p.manifest.id)] = url;
    }

    const hidden = new Set<string>();
    for (const p of enabled) for (const h of p.manifest.hide ?? []) hidden.add(String(h));

    return {
      hidden: [...hidden].sort(),
      sections,
      pages,
      strings,
      looks,
      menus: [],
      commands: [],
      views: [],
      slots: [],
      songs: { rules: [], marks: {} },
      icons,
      songs_listen: false,
    };
  }

  private itemWire(p: InstalledPlugin, item: AnyRecord, values: AnyRecord): AnyRecord {
    const label = textGet(item.label);
    const caption = item.caption ? textGet(item.caption) : label;
    let desc = textGet(item.desc);
    if (item.credential) {
      const c = item.credential;
      desc = `${desc} · https://${c.host}${c.path} · ${c.location}: ${c.name}`;
    }
    const configured = !!values[item.id];
    return {
      id: String(item.id),
      kind: String(item.kind),
      label,
      desc,
      caption,
      url: typeof item.url === "string" ? item.url : "",
      unit: typeof item.unit === "string" ? item.unit : "",
      min: item.min ?? null,
      max: item.max ?? null,
      step: item.step ?? null,
      options: (item.options ?? []).map((o: AnyRecord) => ({
        value: String(o.value),
        label: textGet(o.label),
      })),
      value: item.secret ? "" : itemValue(item, values),
      status: null,
      disabled: false,
      secret: !!item.secret,
      configured: !!item.secret && configured,
    };
  }

  async install(input: {
    id: string;
    repo?: string;
    path?: string;
    rev?: string;
  }): Promise<void> {
    let catalog: CatalogCache;
    try {
      catalog = await this.catalog(false);
    } catch {
      catalog = await this.catalog(true);
    }
    const all = [...catalog.checked, ...catalog.community];
    let listing = all.find(
      (l) =>
        l.manifest.id === input.id &&
        (!input.repo || l.repo.toLowerCase() === String(input.repo).toLowerCase()) &&
        (input.path === undefined || l.path === input.path) &&
        (input.rev === undefined || l.rev === input.rev),
    );
    let earlier: AnyRecord | undefined;
    if (!listing && input.rev) {
      const base = all.find(
        (l) =>
          l.manifest.id === input.id &&
          (!input.repo || l.repo.toLowerCase() === String(input.repo).toLowerCase()) &&
          (input.path === undefined || l.path === input.path),
      );
      earlier = base?.versions?.find((v: AnyRecord) => v.rev === input.rev);
      if (base && earlier) {
        const manifest = await this.fetchManifest(base.repo, String(earlier.rev), base.path);
        if (manifest.id !== base.manifest.id || manifest.version !== earlier.version)
          throw new Error(`${base.manifest.id}: version ${earlier.version} is not at that commit`);
        listing = { ...base, rev: String(earlier.rev), manifest, versions: [] };
      }
    }
    if (!listing) throw new Error(`plugin not found: ${input.id}`);
    await this.installListingWithBundle(listing, catalog);
  }

  private async installListingWithBundle(
    listing: Listing,
    catalog: CatalogCache,
  ): Promise<void> {
    await this.installListing(listing);
    if (listing.manifest.kind !== "bundle") return;
    const failed: string[] = [];
    const added: string[] = [];
    for (const member of listing.manifest.bundle ?? []) {
      const memberListing = [...catalog.checked, ...catalog.community].find(
        (l) =>
          l.manifest.id === member.id &&
          (!member.repo ||
            l.repo.toLowerCase() === String(member.repo).toLowerCase()),
      );
      if (!memberListing) {
        failed.push(`${member.id}: not found`);
        continue;
      }
      if (memberListing.manifest.kind === "bundle") {
        failed.push(`${member.id}: a bundle in a bundle is not installed`);
        continue;
      }
      if (installableOf(memberListing) !== "ok") {
        failed.push(`${member.id}: not installable`);
        continue;
      }
      if (await this.isInstalled(String(member.id))) continue;
      try {
        await this.installListing(memberListing);
        added.push(String(member.id));
      } catch (e) {
        failed.push(`${member.id}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const dir = this.pluginDir(String(listing.manifest.id));
    const existing = await this.readJson<string[]>(
      path.join(dir, "bundle.json"),
      [],
    );
    await this.writeJson(
      path.join(dir, "bundle.json"),
      [...new Set([...existing, ...added])].sort(),
    );
    if (failed.length) throw new Error(failed.join("; "));
  }

  private async isInstalled(id: string): Promise<boolean> {
    const { installed, unfit } = await this.scan();
    return [...installed, ...unfit].some((p) => p.manifest.id === id);
  }

  private async installListing(listing: Listing): Promise<void> {
    const m = listing.manifest;
    if (!validId(m.id)) throw new Error("invalid plugin id");
    const status = installableOf(listing);
    if (status !== "ok") throw new Error(`${m.id}: not installable (${status})`);
    const dir = this.pluginDir(String(m.id));
    const existingOrigin = await this.readJson<Origin | null>(
      path.join(dir, "origin.json"),
      null,
    );
    if (
      existingOrigin &&
      existingOrigin.repo !== LOCAL_REPO &&
      existingOrigin.repo.toLowerCase() !== listing.repo.toLowerCase()
    ) {
      throw new Error(
        `another plugin (${existingOrigin.repo}) already uses the id ${m.id}`,
      );
    }
    // Fetch everything first, checked, before writing anything.
    let code: Buffer | null = null;
    if (m.main) {
      if (!validPath(String(m.main)))
        throw new Error("invalid plugin location");
      const file = listing.path ? `${listing.path}/${m.main}` : String(m.main);
      code = await this.fetchBytes(
        this.rawUrl(listing.repo, listing.rev, file),
        isScript(String(m.main)) ? MAX_SCRIPT : MAX_CODE,
      );
      checkCode(String(m.main), code);
    }
    const lookFilesData: [string, Buffer][] = [];
    let lookTotal = 0;
    for (const name of manifestFiles(m)) {
      if (!validPath(name)) throw new Error("invalid look file");
      const file = listing.path ? `${listing.path}/${name}` : name;
      const bytes = await this.fetchBytes(
        this.rawUrl(listing.repo, listing.rev, file),
        maxFileSize(m, name) || MAX_LOOK_TOTAL,
      );
      checkPluginFile(m, name, bytes);
      lookTotal += bytes.length;
      if (lookTotal > MAX_LOOK_TOTAL) throw new Error("the look's files are too large together");
      lookFilesData.push([name, bytes]);
    }

    await fs.mkdir(dir, { recursive: true });
    const keep = m.main ? codeFile(String(m.main)) : null;
    for (const f of ["code.wasm", "code.js"]) {
      if (f !== keep) await fs.rm(path.join(dir, f), { force: true });
    }
    if (code && keep) {
      const tmp = path.join(dir, `${keep}.part`);
      await fs.writeFile(tmp, code);
      await fs.rename(tmp, path.join(dir, keep));
    }
    const lookDir = path.join(dir, "look");
    const fresh = path.join(dir, "look.part");
    await fs.rm(fresh, { recursive: true, force: true });
    if (lookFilesData.length) {
      for (const [name, bytes] of lookFilesData) {
        const to = safeJoin(fresh, name);
        await fs.mkdir(path.dirname(to), { recursive: true });
        await fs.writeFile(to, bytes);
      }
    }
    await fs.rm(lookDir, { recursive: true, force: true });
    if (lookFilesData.length) await fs.rename(fresh, lookDir);
    else await fs.rm(fresh, { recursive: true, force: true });
    await this.writeJson(path.join(dir, MANIFEST_FILE), m);
    await this.writeJson(path.join(dir, "origin.json"), {
      repo: listing.repo,
      path: listing.path,
      rev: listing.rev,
      checked: listing.checked,
      installed_at: Math.floor(Date.now() / 1000),
    } satisfies Origin);
  }

  async uninstall(id: string): Promise<void> {
    if (!validId(id)) throw new Error("invalid plugin id");
    const dir = this.pluginDir(id);
    const members = await this.readJson<string[]>(
      path.join(dir, "bundle.json"),
      [],
    );
    for (const member of members) {
      if (member !== id && (await this.isInstalled(member))) {
        await this.uninstall(member);
      }
    }
    await fs.rm(dir, { recursive: true, force: true });
    const state = await this.loadState();
    state.disabled = state.disabled.filter((d) => d !== id);
    state.localOnly = state.localOnly.filter((d) => d !== id);
    state.order = state.order.filter((d) => d !== id);
    await this.saveState(state);
  }

  async setEnabled(id: string, on: boolean): Promise<void> {
    const state = await this.loadState();
    state.disabled = on
      ? state.disabled.filter((d) => d !== id)
      : [...new Set([...state.disabled, id])];
    await this.saveState(state);
  }

  async setLocalOnly(id: string, localOnly: boolean): Promise<void> {
    const state = await this.loadState();
    state.localOnly = localOnly
      ? [...new Set([...state.localOnly, id])]
      : state.localOnly.filter((d) => d !== id);
    await this.saveState(state);
  }

  async prefer(id: string, over: string): Promise<void> {
    const { installed } = await this.scan();
    const state = await this.loadState();
    const current = this.sortByOrder(installed, state.order).map((p) =>
      String(p.manifest.id),
    );
    const without = current.filter((x) => x !== id);
    const at = without.indexOf(over);
    without.splice(at < 0 ? 0 : at, 0, id);
    state.order = without;
    await this.saveState(state);
  }

  async setValue(plugin: string, item: string, value: unknown): Promise<unknown> {
    if (!validId(plugin)) return null;
    const manifest = await this.readJson<AnyRecord | null>(
      path.join(this.pluginDir(plugin), MANIFEST_FILE),
      null,
    );
    const found = (manifest?.settings ?? [])
      .flatMap((s: AnyRecord) => s.items ?? [])
      .find((i: AnyRecord) => i.id === item);
    if (!found) return null;
    const saved = coerceValue(found, value);
    if (saved === null) return null;
    const values = await this.loadValues(plugin);
    values[item] = saved;
    await this.writeJson(path.join(this.pluginDir(plugin), "values.json"), values);
    return saved;
  }

  async checkZip(dataB64: string): Promise<AnyRecord> {
    const entries = readZip(Buffer.from(dataB64, "base64"));
    const { manifest, prefix } = zipManifest(entries);
    const files = manifestFiles(manifest);
    const main = typeof manifest.main === "string" ? manifest.main : null;
    const used = new Set(
      [MANIFEST_FILE, ...files, ...(main ? [main] : [])].map((f) => `${prefix}${f}`),
    );
    const unused = entries
      .map((e) => e.name)
      .filter((n) => !n.endsWith("/") && !used.has(n))
      .map((n) => (prefix && n.startsWith(prefix) ? n.slice(prefix.length) : n));
    return {
      id: String(manifest.id ?? ""),
      name: String(manifest.name ?? ""),
      version: String(manifest.version ?? ""),
      author: String(manifest.author ?? ""),
      description: String(manifest.description ?? ""),
      kind: String(manifest.kind ?? ""),
      code: !!main,
      permissions: Array.isArray(manifest.permissions) ? manifest.permissions : [],
      network: Array.isArray(manifest.network) ? manifest.network : [],
      replaces: replacedKeys(manifest)[0] ?? null,
      unused,
    };
  }

  async installZip(dataB64: string): Promise<void> {
    const entries = readZip(Buffer.from(dataB64, "base64"));
    const { manifest, prefix } = zipManifest(entries);
    if (!validId(manifest.id)) throw new Error("invalid plugin id");
    const status = validateManifest(manifest);
    if (status !== "ok") throw new Error(`${manifest.id}: not installable (${status})`);
    if (manifest.main) {
      const hit = entries.find((e) => e.name === `${prefix}${manifest.main}`);
      if (!hit) throw new Error(`${manifest.id}: the plugin's code is missing`);
      checkCode(String(manifest.main), hit.data);
    }
    for (const name of manifestFiles(manifest)) {
      const hit = entries.find((e) => e.name === `${prefix}${name}`);
      if (!hit) throw new Error(`${manifest.id}: ${name} of the look is missing`);
      checkPluginFile(manifest, name, hit.data);
    }
    const dir = this.pluginDir(String(manifest.id));
    await fs.mkdir(dir, { recursive: true });
    for (const entry of entries) {
      if (entry.name.endsWith("/")) continue;
      const rel = prefix && entry.name.startsWith(prefix)
        ? entry.name.slice(prefix.length)
        : entry.name;
      if (!rel) continue;
      const to = safeJoin(dir, rel);
      await fs.mkdir(path.dirname(to), { recursive: true });
      await fs.writeFile(to, entry.data);
    }
    // Local plugin: no origin.json, code keeps its manifest name.
  }
}

function codeFile(main: string): string {
  return isScript(main) ? "code.js" : "code.wasm";
}

function officialRepo(repo: string): boolean {
  const parts = repo.split("/");
  return (
    parts.length === 2 &&
    parts[0].toLowerCase() === "glyphmusic" &&
    !!parts[1] &&
    !parts[1].includes("/")
  );
}

function fontName(font: unknown): string {
  if (typeof font !== "string" || !font) return "";
  return isFontFile(font) ? "" : font;
}

function fontKind(font: unknown): string {
  if (typeof font !== "string" || !font) return "";
  return isFontFile(font) ? "file" : font;
}

function replacedKeys(m: AnyRecord): string[] {
  const own = `${m.id}.`;
  const keys = new Set<string>();
  for (const map of Object.values(m.strings ?? {})) {
    if (map && typeof map === "object") {
      for (const k of Object.keys(map)) {
        if (!String(k).startsWith(own)) keys.add(String(k));
      }
    }
  }
  return [...keys].sort();
}

function hasOwnPage(m: AnyRecord): boolean {
  return (
    (m.settings ?? []).some((s: AnyRecord) => s.page === "own") ||
    (m.slots ?? []).some((s: AnyRecord) => s.place === "settings")
  );
}

function fittingVersion(listing: Listing): AnyRecord | undefined {
  const status = installableOf(listing);
  if (status !== "needs_newer_app" && status !== "needs_older_app")
    return undefined;
  const fitting = (listing.versions ?? []).filter(
    (v: AnyRecord) => fitStatus({ min_app: v.min_app, max_app: v.max_app }) === "ok",
  );
  fitting.sort((a: AnyRecord, b: AnyRecord) =>
    versionOrder(String(b.version), String(a.version)),
  );
  return fitting[0];
}

function rawBase(repo: string, rev: string, p: string): string | null {
  if (repo === LOCAL_REPO || !validRepo(repo) || !rev) return null;
  if (!/^[A-Za-z0-9_.\-]+$/.test(rev)) return null;
  const dir = p ? `${p}/` : "";
  return `https://raw.githubusercontent.com/${repo}/${rev}/${dir}`;
}

function withVersion(wire: AnyRecord, v: AnyRecord): AnyRecord {
  return {
    ...wire,
    version: String(v.version),
    rev: String(v.rev),
    min_app: v.min_app ?? null,
    max_app: v.max_app ?? null,
    changes: v.changes ?? "",
    code: !!v.code,
    permissions: v.permissions ?? [],
    installable: "ok",
  };
}

export function toListingWire(
  listing: Listing,
  _appVersion: string,
  getCatalog: () => CatalogCache | null,
  installedIds: Set<string>,
): AnyRecord {
  const m = listing.manifest;
  const base = rawBase(listing.repo, listing.rev, listing.path);
  const url = (f: string) => (base ? `${base}${f}` : null);
  const look = m.look;
  const lookWire = look
    ? {
        font: fontKind(look.font),
        mono: fontKind(look.mono),
        app_icon: !!look.app_icon,
        layout:
          !!look.home || !!look.sidebar || !!look.tabs || !!look.shell ||
          !!look.sidebar_position,
        shell: !!look.shell,
        home: !!look.home,
        sidebar: !!look.sidebar,
        tabs: !!look.tabs,
        sidebar_position: look.sidebar_position ?? "",
        splash: !!look.splash,
        splash_art: look.splash?.art ?? null,
        radius: look.radius ?? null,
        radii: look.radii ?? {},
        spacing: look.spacing ?? null,
        spacings: look.spacings ?? {},
        backgrounds: (look.backgrounds ?? []).length,
        css: !!look.css,
        assets: (look.assets ?? []).length,
        icons: Object.keys(look.icons ?? {}).length,
        icon_names: Object.keys(look.icons ?? {}),
        preview: base
          ? {
              app_icon: look.app_icon ? url(String(look.app_icon)) : null,
              icons: Object.fromEntries(
                Object.entries(look.icons ?? {}).map(([n, f]) => [
                  n,
                  url(String(f)) as string,
                ]),
              ),
              backgrounds: (look.backgrounds ?? [])
                .map((f: string) => url(String(f)))
                .filter(Boolean),
            }
          : null,
      }
    : null;
  const fitting = fittingVersion(listing);
  let bundle: AnyRecord[] | null = null;
  if (m.kind === "bundle") {
    const catalog = getCatalog();
    bundle = (m.bundle ?? []).map((member: AnyRecord) => {
      const found = catalog
        ? [...catalog.checked, ...catalog.community].find(
            (l) =>
              l.manifest.id === member.id &&
              (!member.repo ||
                l.repo.toLowerCase() === String(member.repo).toLowerCase()),
          )
        : undefined;
      return {
        id: String(member.id),
        repo: found?.repo ?? String(member.repo ?? ""),
        name: found ? String(found.manifest.name) : null,
        kind: found ? String(found.manifest.kind) : null,
        found: !!found,
        installed: installedIds.has(String(member.id)),
        installable: found ? installableOf(found) : null,
        code: found ? !!found.manifest.main : false,
        checked: found ? found.checked : false,
        official: found ? officialRepo(found.repo) : false,
        permissions: found
          ? [
              ...(found.manifest.permissions ?? []),
              ...(found.manifest.network ?? []).map((h: string) => `network:${h}`),
            ]
          : [],
      };
    });
  }
  return {
    id: String(m.id),
    name: String(m.name),
    author: String(m.author ?? ""),
    description: String(m.description ?? ""),
    version: String(m.version),
    license: String(m.license ?? ""),
    min_app: m.min_app ?? null,
    max_app: m.max_app ?? null,
    changes: m.changes ?? "",
    kind: String(m.kind),
    repo: listing.repo,
    path: listing.path,
    rev: listing.rev,
    checked: listing.checked,
    official: officialRepo(listing.repo),
    stars: listing.stars ?? null,
    updated: listing.updated ?? null,
    installable: installableOf(listing),
    code: !!m.main,
    permissions: [
      ...(m.permissions ?? []),
      ...(m.network ?? []).map((h: string) => `network:${h}`),
    ],
    theme: themeColors(m),
    sections: (m.settings ?? []).map((s: AnyRecord) => {
      const page = s.page === "own" ? "own page" : String(s.page ?? "own");
      const title = textGet(s.title);
      return title ? `${title} (${page})` : page;
    }),
    menus: (m.menus ?? []).map((e: AnyRecord) => textGet(e.label)),
    commands: (m.commands ?? []).map((c: AnyRecord) => textGet(c.label)),
    page: m.page ? textGet(m.page.title) : null,
    topbar: !!m.page?.topbar,
    slots: (m.slots ?? []).map((s: AnyRecord) => ({
      place: String(s.place),
      title: textGet(s.title),
    })),
    script: m.main ? isScript(String(m.main)) : false,
    strings: Math.max(
      0,
      ...Object.values(m.strings ?? {}).map((map: any) =>
        map && typeof map === "object" ? Object.keys(map).length : 0,
      ),
    ),
    hide: m.hide ?? [],
    setup: (m.settings ?? [])
      .flatMap((s: AnyRecord) => s.items ?? [])
      .filter((i: AnyRecord) => i.required)
      .map((i: AnyRecord) =>
        i.credential
          ? `${textGet(i.label)} (https://${i.credential.host}${i.credential.path}, ${i.credential.location}: ${i.credential.name})`
          : textGet(i.label),
      ),
    look: lookWire,
    replaces: replacedKeys(m),
    versions: (listing.versions ?? []).map((v: AnyRecord) => ({
      version: String(v.version),
      rev: String(v.rev),
      min_app: v.min_app ?? null,
      max_app: v.max_app ?? null,
      changes: v.changes ?? "",
      code: !!v.code,
      permissions: v.permissions ?? [],
      fits: fitStatus({ min_app: v.min_app, max_app: v.max_app }) === "ok",
    })),
    fitting: fitting ? String(fitting.version) : null,
    icon: m.icon && base ? `${base}${m.icon}` : null,
    bundle,
  };
}

function listingsFromIndex(index: any): Listing[] {
  const out: Listing[] = [];
  const seen = new Set<string>();
  for (const e of index?.plugins ?? []) {
    const manifest = e.manifest;
    if (!manifest || !validRepo(e.repo) || !validPath(e.path ?? "") || !validId(manifest.id))
      continue;
    if (seen.has(manifest.id)) continue;
    seen.add(manifest.id);
    const ownRepo = !(e.path ?? "");
    let versions = (e.versions ?? [])
      .filter(
        (v: AnyRecord) =>
          isNewer(String(manifest.version), String(v.version)) && validRev40(v.rev),
      )
      .sort((a: AnyRecord, b: AnyRecord) =>
        versionOrder(String(b.version), String(a.version)),
      )
      .slice(0, 10);
    versions = versions.filter(
      (v: AnyRecord, i: number, arr: AnyRecord[]) =>
        arr.findIndex((x) => x.version === v.version) === i,
    );
    out.push({
      repo: String(e.repo),
      path: String(e.path ?? ""),
      rev: String(e.rev ?? ""),
      checked: true,
      stars: ownRepo ? (e.stars ?? null) : null,
      updated: e.updated ?? null,
      manifest,
      versions,
    });
  }
  out.sort((a, b) =>
    String(a.manifest.name).toLowerCase().localeCompare(String(b.manifest.name).toLowerCase()),
  );
  return out;
}

export function registerGlyphPluginsIpc(): GlyphPluginStore {
  const store = new GlyphPluginStore(
    path.join(app.getPath("userData"), "glyph-plugins"),
  );
  handleTrusted("glyph-plugins:state", () => store.state());
  handleTrusted("glyph-plugins:catalog", (_e, force?: unknown) =>
    store.catalogWire(Boolean(force)),
  );
  handleTrusted("glyph-plugins:install", (_e, input: any) =>
    store.install({
      id: String(input?.id ?? ""),
      repo: input?.repo,
      path: input?.path,
      rev: input?.rev,
    }),
  );
  handleTrusted("glyph-plugins:uninstall", (_e, id: unknown) =>
    store.uninstall(String(id ?? "")),
  );
  handleTrusted("glyph-plugins:set-enabled", (_e, input: any) =>
    store.setEnabled(String(input?.id ?? ""), Boolean(input?.on)),
  );
  handleTrusted("glyph-plugins:set-value", (_e, input: any) =>
    store.setValue(
      String(input?.plugin ?? ""),
      String(input?.item ?? ""),
      input?.value ?? null,
    ),
  );
  handleTrusted("glyph-plugins:set-local-only", (_e, input: any) =>
    store.setLocalOnly(String(input?.id ?? ""), Boolean(input?.localOnly)),
  );
  handleTrusted("glyph-plugins:prefer", (_e, input: any) =>
    store.prefer(String(input?.id ?? ""), String(input?.over ?? "")),
  );
  handleTrusted("glyph-plugins:check-zip", (_e, data: unknown) =>
    store.checkZip(String(data ?? "")),
  );
  handleTrusted("glyph-plugins:install-zip", (_e, data: unknown) =>
    store.installZip(String(data ?? "")),
  );
  return store;
}

