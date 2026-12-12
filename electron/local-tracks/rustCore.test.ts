import path from "node:path";
import { describe, it, expect } from "vitest";
import { coreCandidates, parseJsonLines, resolveCorePath } from "./rustCore.js";

describe("parseJsonLines", () => {
  it("parses JSONL and skips blank/noise lines", () => {
    const stdout =
      '{"path":"a.mp3","sha1":"abc"}\r\n\nnot json\n{"path":"b.mp3"}\n';
    expect(parseJsonLines<{ path: string }>(stdout)).toEqual([
      { path: "a.mp3", sha1: "abc" },
      { path: "b.mp3" },
    ]);
  });
  it("returns [] for empty output", () => {
    expect(parseJsonLines("")).toEqual([]);
  });
});

describe("resolveCorePath", () => {
  const existsOnly =
    (...present: string[]) =>
    (p: string) =>
      present.includes(p);

  it("honors LINER_CORE_PATH override", () => {
    expect(
      resolveCorePath(
        { LINER_CORE_PATH: "/x/liner-core" },
        "/work",
        existsOnly("/x/liner-core"),
      ),
    ).toBe("/x/liner-core");
    expect(
      resolveCorePath({ LINER_CORE_PATH: "/missing" }, "/work", existsOnly()),
    ).toBeNull();
  });

  it("prefers packaged resources, then dev resources, then cargo target", () => {
    const exe = process.platform === "win32" ? "liner-core.exe" : "liner-core";
    const packaged = path.join("/res", "liner-core", exe);
    const dev = path.join("/work", "resources", "liner-core", exe);
    const cargo = path.join(
      "/work",
      "native",
      "liner-core",
      "target",
      "release",
      exe,
    );
    expect(coreCandidates("/work", "/res")[0]).toBe(packaged);
    expect(
      resolveCorePath({}, "/work", existsOnly(packaged, dev, cargo), "/res"),
    ).toBe(packaged);
    expect(resolveCorePath({}, "/work", existsOnly(dev, cargo), "/res")).toBe(
      dev,
    );
    expect(resolveCorePath({}, "/work", existsOnly(cargo), "/res")).toBe(cargo);
    expect(resolveCorePath({}, "/work", existsOnly(), "/res")).toBeNull();
  });
});
