import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
  app: { getPath: () => "" },
  ipcMain: { handle: vi.fn(), on: vi.fn() },
  shell: { openExternal: vi.fn() },
}));

import { GlyphPluginStore, INDEX_URL, SEARCH_URL } from "./glyph-plugins.js";

const REV = "a".repeat(40);
const PNG = Bufferfrom([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

function Bufferfrom(bytes: number[]): Buffer {
  return Buffer.from(bytes);
}

const themeManifest = {
  schema: 3,
  id: "theme-one",
  name: "Theme One",
  version: "1.0.0",
  author: "Acme",
  description: "A theme",
  license: "MIT",
  kind: "theme",
  theme: {
    accent: "#ff0000",
    glow: ["#111111", "#222222", "#333333"],
    base: "#030303",
  },
  look: { css: "style.css", assets: ["bg.png"], backgrounds: [] },
};

const extManifest = {
  schema: 3,
  id: "cool-ext",
  name: "Cool Ext",
  version: "0.1.0",
  author: "Someone",
  description: "Cool",
  license: "MIT",
  kind: "extension",
  strings: { en: { "cool.hello": "Hi" } },
  hide: ["some.row"],
};

function jsonRes(body: unknown): any {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => body,
    arrayBuffer: async () =>
      Uint8Array.from(Buffer.from(JSON.stringify(body))).buffer,
  };
}

function bytesRes(buf: Buffer): any {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => {
      throw new Error("not json");
    },
    arrayBuffer: async () => Uint8Array.from(buf).buffer,
  };
}

function fakeFetch(url: string): Promise<any> {
  const u = String(url);
  if (u === INDEX_URL) {
    return Promise.resolve(
      jsonRes({
        plugins: [
          {
            repo: "acme/theme-one",
            path: "",
            rev: REV,
            stars: 7,
            updated: "2026-01-02T00:00:00Z",
            manifest: themeManifest,
            versions: [],
          },
        ],
      }),
    );
  }
  if (u === SEARCH_URL) {
    return Promise.resolve(
      jsonRes({
        items: [
          {
            full_name: "someone/cool-ext",
            stargazers_count: 3,
            archived: false,
            pushed_at: "2026-01-01T00:00:00Z",
          },
        ],
      }),
    );
  }
  if (u.includes("someone/cool-ext/HEAD/glyph-plugin.json")) {
    return Promise.resolve(jsonRes(extManifest));
  }
  if (u.includes(`acme/theme-one/${REV}/glyph-plugin.json`)) {
    return Promise.resolve(jsonRes(themeManifest));
  }
  if (u.endsWith("/style.css")) {
    return Promise.resolve(bytesRes(Buffer.from("body{background:url(bg.png)}")));
  }
  if (u.endsWith("/bg.png")) {
    return Promise.resolve(bytesRes(PNG));
  }
  return Promise.resolve({
    ok: false,
    status: 404,
    headers: { get: () => null },
    json: async () => ({}),
    arrayBuffer: async () => new ArrayBuffer(0),
  });
}

function storeZip(files: Record<string, Buffer>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const nameBuf = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(20, 8);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(files).length, 8);
  eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

describe("GlyphPluginStore", () => {
  let root: string;
  let store: GlyphPluginStore;

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "glyph-plugins-"));
    store = new GlyphPluginStore(root, fakeFetch as any);
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  it("builds the catalog from the index and the topic search", async () => {
    const catalog = await store.catalogWire(true);
    expect(catalog.partial).toBe(false);
    expect(catalog.checked).toHaveLength(1);
    expect(catalog.checked[0].id).toBe("theme-one");
    expect(catalog.checked[0].checked).toBe(true);
    expect(catalog.checked[0].installable).toBe("ok");
    expect(catalog.checked[0].theme.accent).toBe(0xff0000);
    expect(catalog.community).toHaveLength(1);
    expect(catalog.community[0].id).toBe("cool-ext");
    expect(catalog.community[0].checked).toBe(false);
  });

  it("installs a theme plugin and uninstalls it again", async () => {
    await store.catalog(true);
    await store.install({ id: "theme-one" });
    const state = await store.state();
    expect(state.installed).toHaveLength(1);
    expect(state.installed[0].id).toBe("theme-one");
    expect(state.installed[0].enabled).toBe(true);
    expect(state.ui.looks).toHaveLength(1);
    expect(state.ui.looks[0].css).toContain("data:image/png;base64,");

    await store.uninstall("theme-one");
    const after = await store.state();
    expect(after.installed).toHaveLength(0);
  });

  it("checks and installs a plugin zip", async () => {
    const zipManifest = {
      schema: 3,
      id: "zip-ext",
      name: "Zip Ext",
      version: "0.2.0",
      author: "Me",
      description: "From zip",
      license: "MIT",
      kind: "extension",
      hide: ["zip.row"],
    };
    const zip = storeZip({
      "glyph-plugin.json": Buffer.from(JSON.stringify(zipManifest)),
    });
    const b64 = zip.toString("base64");
    const report = await store.checkZip(b64);
    expect(report.id).toBe("zip-ext");
    await store.installZip(b64);
    const state = await store.state();
    expect(state.installed.map((p: any) => p.id)).toContain("zip-ext");
    expect(state.ui.hidden).toContain("zip.row");
  });
});
