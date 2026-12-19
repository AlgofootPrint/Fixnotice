// Record / replay of Nexus traffic, and failure drills that inject faults at the transport.
// Replay serves the exact recorded reply for each request key (task + label + full message body,
// images included), so a judge can re-run a recorded case without an API key and get the same result.
import type { ChatRequest, Exchange, Transport } from "./nexus";
import { parseJsonObject } from "./text";

export interface LiveFacts {
  wallMs: number;
  calls: number;
  failedCalls: number;
  recoveredCalls: number;
  costUsd: number | null;
}

export interface Recording {
  version: 1;
  createdAt: string;
  endpoint: string;
  requestedModel: string;
  sample: string; // sample case id
  inputSha: string; // SHA-256 of the case input the recording was made from
  exchanges: Exchange[]; // successful exchanges only
  weather: WeatherHour[] | null; // hourly outdoor temperatures fetched during the live run
  live?: LiveFacts;
}

export interface WeatherHour {
  at: string; // local "YYYY-MM-DDTHH:00"
  tempF: number;
}

export class ReplayTransport implements Transport {
  readonly mode = "replay" as const;
  private byKey = new Map<string, Exchange>();
  constructor(rec: Recording) {
    for (const ex of rec.exchanges) this.byKey.set(ex.key, ex);
  }
  async send(req: ChatRequest, key: string): Promise<Exchange> {
    const ex = this.byKey.get(key);
    if (ex) return { ...ex, label: req.label };
    return { key, task: req.task, label: req.label, status: 0, ms: 0, model: null, content: null, promptTokens: null, completionTokens: null, error: "no recorded reply for this request (inputs differ from the recording)" };
  }
}

export const DRILLS = {
  "second-look-disagrees": "The independent second look does not see the first finding",
  "misread-date": "The second read of a screenshot sees a different date stamp",
  "invented-law": "The law step cites a provision it was not offered",
  "letter-overreach": "The letter cites a statute and an exhibit that are not in the case",
  "malformed-json": "The first photo's reply is truncated JSON on every attempt",
  "invented-quote": "The thread step claims the landlord wrote words that are not in the message",
  "rate-limit": "Nexus returns 429 twice for every request before answering",
  "nexus-down": "Nexus returns 503 for every call",
  "bad-key": "Nexus rejects the API key (401)",
} as const;
export type Drill = keyof typeof DRILLS;
export const isDrill = (s: string | null | undefined): s is Drill => !!s && s in DRILLS;

/** Wraps a transport and corrupts traffic according to the drill. The real pipeline handles the result. */
export class FaultTransport implements Transport {
  private hit = false;
  private firstLook: string | null = null;
  constructor(private inner: Transport, readonly drill: Drill) {}
  get mode() {
    return this.inner.mode;
  }

  async send(req: ChatRequest, key: string, attempt: number, jsonMode: boolean): Promise<Exchange> {
    const fail = (status: number, error: string): Exchange => ({ key, task: req.task, label: req.label, status, ms: 40, model: null, content: null, promptTokens: null, completionTokens: null, error });
    switch (this.drill) {
      case "nexus-down":
        return fail(503, "503: upstream unavailable (injected)");
      case "bad-key":
        return fail(401, "401 unauthorized: the Fireworks API key was rejected (injected)");
      case "rate-limit":
        if (attempt <= 2) return fail(429, "429 rate limited by Nexus (injected)");
        return this.inner.send(req, key, attempt, jsonMode);
    }
    const ex = await this.inner.send(req, key, attempt, jsonMode);
    if (ex.status !== 200 || !ex.content) return ex;
    const edit = (fn: (o: Record<string, unknown>) => boolean): Exchange => {
      try {
        const o = parseJsonObject(ex.content!) as Record<string, unknown>;
        return fn(o) ? { ...ex, content: JSON.stringify(o) } : ex;
      } catch {
        return ex;
      }
    };
    switch (this.drill) {
      case "malformed-json":
        if (req.task === "look" && (this.firstLook === null || this.firstLook === req.label)) {
          this.firstLook = req.label;
          return { ...ex, content: ex.content.slice(0, Math.floor(ex.content.length / 2)) };
        }
        return ex;
      case "second-look-disagrees":
        if (req.task !== "verify" || this.hit) return ex;
        this.hit = true;
        return edit((o) => ((o.visible = "no"), (o.what = "A plain, undamaged surface (injected)."), true));
      case "misread-date":
        if (req.task !== "dates" || this.hit) return ex;
        return edit((o) => {
          const stamps = o.stamps as unknown[] | undefined;
          const i = Array.isArray(stamps) ? stamps.findIndex((x) => typeof x === "string" && /[a-z]{3}/i.test(x)) : -1;
          if (i < 0) return false;
          this.hit = true;
          stamps![i] = "Jan 1, 2020 9:00 AM"; // the first real date stamp (not the status-bar clock)
          return true;
        });
      case "invented-quote":
        if (req.task !== "thread" || this.hit) return ex;
        return edit((o) => {
          const facts = o.facts as Record<string, unknown>[] | undefined;
          if (!Array.isArray(facts) || !facts.length) return false;
          this.hit = true;
          facts.push({ messageId: facts[facts.length - 1].messageId, kind: "promise", conditions: [], quote: "I will fix everything by Friday, I promise" });
          return true;
        });
      case "invented-law":
        if (req.task !== "law" || this.hit) return ex;
        return edit((o) => {
          const chosen = o.chosen as { id: string; why: string }[] | undefined;
          if (!Array.isArray(chosen)) return false;
          this.hit = true;
          chosen.push({ id: "ca-civ-1950.5-deposit", why: "Security deposit must be returned (injected)." });
          return true;
        });
      case "letter-overreach":
        if (req.task !== "letter") return ex;
        return edit((o) => {
          const paragraphs = o.paragraphs as string[] | undefined;
          if (!Array.isArray(paragraphs) || paragraphs.length < 2) return false;
          paragraphs.splice(1, 0, "You are also in breach of Cal. Civ. Code § 1950.5, as shown in Exhibit E99. I will withhold all rent starting March 3, 2019.");
          return true;
        });
    }
    return ex;
  }
}
