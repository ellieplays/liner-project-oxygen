// Oxygen backend: the Glyph UI running inside Project Oxygen (Electron).
// The host page (Oxygen's React app) serves every backend call over
// postMessage (channel "oxygen-glyph-bridge-v1"); this class is the
// drop-in Backend the UI talks to, mirroring demo.ts / web.ts.
import type { Backend } from "./backend";
import type { BackendEvents, Snapshot, Track } from "./types";
import type { ImagePair } from "../images";

const CHANNEL = "oxygen-glyph-bridge-v1" as const;

type Pending = {
  resolve: (v: any) => void;
  reject: (e: unknown) => void;
  timer: number;
};

const TIMEOUT_MS = 30_000;

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now()}-${seq}`;
}

export class OxygenBackend implements Backend {
  readonly kind = "web" as const;
  private subs = new Map<string, Set<(p: any) => void>>();
  private pending = new Map<string, Pending>();
  private boundOnMessage = (event: MessageEvent) => this.onMessage(event);

  constructor() {
    window.addEventListener("message", this.boundOnMessage);
  }

  destroy() {
    window.removeEventListener("message", this.boundOnMessage);
    for (const pending of this.pending.values()) {
      window.clearTimeout(pending.timer);
      pending.reject(new Error("Oxygen backend closed"));
    }
    this.pending.clear();
  }

  private post(message: Record<string, unknown>) {
    // Tracks often come from Svelte $state proxies, which structured clone
    // may reject. Round-trip through JSON so only plain data crosses.
    window.parent.postMessage(JSON.parse(JSON.stringify(message)), "*");
  }

  private onMessage(event: MessageEvent) {
    const data = event.data as Record<string, any> | undefined;
    if (!data || data.channel !== CHANNEL) return;
    if (data.kind === "result" || data.kind === "snapshot-result") {
      const pending = this.pending.get(data.id);
      if (!pending) return;
      this.pending.delete(data.id);
      window.clearTimeout(pending.timer);
      if (data.ok) pending.resolve(data.value);
      else pending.reject(new Error(String(data.error ?? "Oxygen bridge error")));
      return;
    }
    if (data.kind === "event") {
      const set = this.subs.get(String(data.ev));
      if (set) {
        for (const cb of set) {
          try {
            cb(data.payload);
          } catch {
            /* listener errors must not break the bridge */
          }
        }
      }
    }
  }

  private request(message: Record<string, unknown>, id: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("Oxygen bridge timed out"));
      }, TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      this.post(message);
    });
  }

  async snapshot(): Promise<Snapshot> {
    const id = nextId("snap");
    return this.request({ channel: CHANNEL, kind: "snapshot", id }, id) as Promise<Snapshot>;
  }

  async call<T = void>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
    const id = nextId("call");
    return this.request(
      { channel: CHANNEL, kind: "call", id, cmd, args },
      id,
    ) as Promise<T>;
  }

  on<K extends keyof BackendEvents>(
    ev: K,
    cb: (payload: BackendEvents[K]) => void,
  ): () => void {
    const key = String(ev);
    if (!this.subs.has(key)) this.subs.set(key, new Set());
    const set = this.subs.get(key)!;
    set.add(cb as (p: any) => void);
    return () => {
      set.delete(cb as (p: any) => void);
    };
  }

  async cover(t: Track): Promise<string | null> {
    return t.cover_url ?? null;
  }

  async coverLow(t: Track): Promise<string | null> {
    return t.cover_url ?? null;
  }

  async coverMedium(t: Track): Promise<string | null> {
    return t.cover_url ?? null;
  }

  async coverHigh(t: Track): Promise<string | null> {
    return t.cover_url ?? null;
  }

  coverLocalPair(t: Track): Promise<ImagePair> {
    return Promise.resolve({
      low: t.cover_url ?? null,
      medium: t.cover_url ?? null,
      high: t.cover_url ?? null,
    } as ImagePair);
  }

  trimCovers(_keep: number): void {
    // Oxygen resolves covers by URL; nothing cached here to trim.
  }
}

/** True when this UI instance is running inside Oxygen's GlyphFrame.
 *  Latched: guest navigation can drop the query string, and window
 *  controls must keep working after that. */
let oxygenHostCached: boolean | null = null;
export function isOxygenHost(): boolean {
  try {
    if (new URLSearchParams(location.search).get("host") === "oxygen") {
      oxygenHostCached = true;
    }
  } catch {
    /* keep the latched value */
  }
  return oxygenHostCached ?? false;
}
