// Wire protocol between the vendored Glyph UI (iframe) and the Oxygen
// host. The UI side lives in glyph-ui/src/lib/api/oxygen.ts; this file is
// the host half. Messages are JSON-serializable by construction.

export const GLYPH_BRIDGE_CHANNEL = "oxygen-glyph-bridge-v1" as const;

export type GlyphBridgeRequest = {
  channel: typeof GLYPH_BRIDGE_CHANNEL;
  kind: "call";
  id: string;
  cmd: string;
  args: Record<string, unknown>;
};

export type GlyphBridgeResult = {
  channel: typeof GLYPH_BRIDGE_CHANNEL;
  kind: "result";
  id: string;
  ok: boolean;
  value?: unknown;
  error?: string;
};

export type GlyphBridgeEvent = {
  channel: typeof GLYPH_BRIDGE_CHANNEL;
  kind: "event";
  ev: string;
  payload: unknown;
};

export type GlyphBridgeSnapshotRequest = {
  channel: typeof GLYPH_BRIDGE_CHANNEL;
  kind: "snapshot";
  id: string;
};

export type GlyphBridgeSnapshotResult = {
  channel: typeof GLYPH_BRIDGE_CHANNEL;
  kind: "snapshot-result";
  id: string;
  ok: boolean;
  value?: unknown;
  error?: string;
};

export type GlyphBridgeMessage =
  | GlyphBridgeRequest
  | GlyphBridgeResult
  | GlyphBridgeEvent
  | GlyphBridgeSnapshotRequest
  | GlyphBridgeSnapshotResult;

export function isGlyphBridgeMessage(
  value: unknown,
): value is GlyphBridgeMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { channel?: unknown }).channel === GLYPH_BRIDGE_CHANNEL
  );
}
