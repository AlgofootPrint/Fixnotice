// Fireworks Nexus client: every model call in Tenantable goes through here.
// Live calls use Nexus Auto (model "auto") on the OpenAI-compatible endpoint.
// Every exchange can be recorded and replayed so a run can be re-verified without a key.
import type { LedgerEntry, Task } from "./types";
import { fnv } from "./text";

export const NEXUS_URL = process.env.NEXUS_BASE_URL ?? "https://api.fireworks.ai/inference/v1";
export const NEXUS_MODEL = "auto";

export type { Task };

export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | ContentPart[];
}

/** Number of images in a request (shown in the ledger). */
export const imageCount = (req: { messages: ChatMessage[] }) =>
  req.messages.reduce((n, m) => n + (typeof m.content === "string" ? 0 : m.content.filter((p) => p.type === "image_url").length), 0);

export interface ChatRequest {
  task: Task;
  label: string;
  messages: ChatMessage[];
  maxTokens: number;
  /**
   * reasoning_effort sent to Nexus. Undefined = let the routed model decide.
   * Measured on Fireworks Nexus (2026-12-19): a routed reasoning model can spend the whole budget thinking and
   * return HTTP 200 with content null (finish_reason "length"). Fact-extraction tasks therefore send "none".
   */
  reasoning?: "none" | "low" | "medium" | "high";
}

export type Reasoning = ChatRequest["reasoning"];

/** What came back over the wire (or from a recording). */
export interface Exchange {
  key: string;
  task: Task;
  label: string;
  status: number; // HTTP status; 0 = network/timeout/no recording
  ms: number;
  model: string | null; // response.model: the model Nexus actually served
  content: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  reasoningTokens?: number | null;
  finishReason?: string | null;
  costUsd?: number | null; // as reported by the response's usage.cost, when present
  reasoningSent?: Reasoning | null; // reasoning_effort actually sent on this attempt
  error?: string;
}

export interface Transport {
  readonly mode: "live" | "replay";
  send(req: ChatRequest, key: string, attempt: number, jsonMode: boolean): Promise<Exchange>;
}

/** HTTP 200 whose budget went entirely to hidden reasoning: no usable content. */
export function reasoningExhausted(ex: Exchange): boolean {
  return ex.status === 200 && (ex.content == null || ex.content.trim() === "") && ex.finishReason === "length";
}

export function requestKey(req: ChatRequest): string {
  return fnv(req.task + "\u0000" + req.label + "\u0000" + JSON.stringify(req.messages));
}

export class LiveTransport implements Transport {
  readonly mode = "live" as const;
  constructor(private apiKey: string, private timeoutMs = 120_000) {}

  async send(req: ChatRequest, key: string, _attempt: number, jsonMode: boolean): Promise<Exchange> {
    const t0 = Date.now();
    const base: Exchange = { key, task: req.task, label: req.label, status: 0, ms: 0, model: null, content: null, promptTokens: null, completionTokens: null };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${NEXUS_URL}/chat/completions`, {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "Tenantable",
        },
        body: JSON.stringify({
          model: NEXUS_MODEL,
          messages: req.messages,
          max_tokens: req.maxTokens,
          temperature: 0,
          ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
          ...(req.reasoning ? { reasoning_effort: req.reasoning } : {}),
        }),
      });
      const ms = Date.now() - t0;
      const text = await res.text();
      if (!res.ok) {
        return { ...base, status: res.status, ms, error: summariseError(res.status, text), retryAfter: res.headers.get("retry-after") } as Exchange;
      }
      const body = JSON.parse(text);
      const choice = body.choices?.[0];
      return {
        ...base,
        status: res.status,
        ms,
        model: typeof body.model === "string" ? body.model : null,
        content: choice?.message?.content ?? null,
        promptTokens: body.usage?.prompt_tokens ?? null,
        completionTokens: body.usage?.completion_tokens ?? null,
        reasoningTokens: body.usage?.completion_tokens_details?.reasoning_tokens ?? null,
        finishReason: choice?.finish_reason ?? null,
        costUsd: typeof body.usage?.cost === "number" ? body.usage.cost : null,
        reasoningSent: req.reasoning ?? null,
      };
    } catch (e) {
      const aborted = (e as Error).name === "AbortError";
      return { ...base, ms: Date.now() - t0, error: aborted ? `timed out after ${this.timeoutMs / 1000}s` : `network error: ${(e as Error).message}` };
    } finally {
      clearTimeout(timer);
    }
  }
}

function summariseError(status: number, text: string): string {
  let msg = text.slice(0, 300);
  try {
    const j = JSON.parse(text);
    msg = j.error?.message ?? j.message ?? j.error ?? msg;
  } catch {}
  if (status === 401) return "401 unauthorized: the Fireworks API key was rejected";
  if (status === 403) return `403 forbidden: ${msg}`;
  if (status === 429) return "429 rate limited by Nexus";
  return `${status}: ${typeof msg === "string" ? msg : JSON.stringify(msg)}`;
}

export interface ClientOptions {
  maxAttempts?: number;
  concurrency?: number;
  onLedger?: (e: LedgerEntry) => void;
  sleep?: (ms: number) => Promise<void>;
}

/** Retries, JSON-mode fallback, concurrency limiting, ledger and recording. */
export class NexusClient {
  readonly exchanges: Exchange[] = [];
  readonly ledger: LedgerEntry[] = [];
  private active = 0;
  private queue: (() => void)[] = [];
  private jsonMode = true;
  private seq = 0;
  private opts: Required<ClientOptions>;

  constructor(readonly transport: Transport, opts: ClientOptions = {}) {
    this.opts = {
      maxAttempts: opts.maxAttempts ?? 3,
      concurrency: opts.concurrency ?? 6,
      onLedger: opts.onLedger ?? (() => {}),
      sleep: opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
    };
    if (transport.mode === "replay") this.opts.sleep = async () => {};
  }

  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.opts.concurrency) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }

  /**
   * Send a request; `parse` validates the reply. A reply that fails to parse is
   * retried like a transport error (models occasionally emit truncated JSON).
   * Returns null when every attempt fails; callers must surface that, never drop it.
   */
  async chat<T>(req: ChatRequest, parse: (content: string) => T): Promise<{ value: T; exchange: Exchange } | null> {
    return this.slot(async () => {
      const key = requestKey(req);
      const t0 = Date.now();
      let last: Exchange | null = null;
      let lastError = "";
      let attempt = 0;
      let current: ChatRequest = req;
      const notes: string[] = [];
      for (attempt = 1; attempt <= this.opts.maxAttempts; attempt++) {
        const ex = await this.transport.send(current, key, attempt, this.jsonMode);
        last = ex;
        if (ex.status === 400 && this.jsonMode && /response_format|json/i.test(ex.error ?? "")) {
          this.jsonMode = false; // endpoint/model refused JSON mode: fall back to prompt-only JSON
          attempt--;
          continue;
        }
        if (ex.status === 400 && current.reasoning && /reasoning/i.test(ex.error ?? "")) {
          current = { ...current, reasoning: undefined }; // model refused reasoning_effort: drop it
          notes.push("reasoning_effort refused; sent without it");
          attempt--;
          continue;
        }
        if (reasoningExhausted(ex)) {
          // Nexus routed to a reasoning model that spent the whole budget thinking. Retry with reasoning off.
          lastError = `reasoning used the whole ${current.maxTokens}-token budget (${ex.reasoningTokens ?? "?"} reasoning tokens, finish_reason=length, no content)`;
          this.exchanges.push({ ...ex, error: lastError });
          notes.push(`${ex.model ?? "model"} exhausted its budget reasoning; retried with reasoning_effort=none`);
          current = { ...current, reasoning: "none" };
          continue; // no backoff: this is not an overload
        }
        if (ex.status === 200 && ex.content != null) {
          try {
            const value = parse(ex.content);
            this.exchanges.push(ex);
            this.log(current, ex, attempt, Date.now() - t0, attempt > 1 ? "retried" : "ok", undefined, notes);
            return { value, exchange: ex };
          } catch (e) {
            lastError = `unparseable reply${ex.finishReason === "length" ? " (cut off at the token limit)" : ""}: ${(e as Error).message}`;
            this.exchanges.push({ ...ex, error: lastError });
            if (ex.finishReason === "length" && current.reasoning !== "none") {
              notes.push("reply cut off at the token limit; retried with reasoning_effort=none");
              current = { ...current, reasoning: "none" };
              continue;
            }
          }
        } else {
          lastError = ex.error ?? `status ${ex.status}`;
          if (ex.status === 401 || ex.status === 403 || ex.status === 404) break; // not retryable
        }
        if (attempt < this.opts.maxAttempts) {
          const ra = Number((ex as Exchange & { retryAfter?: string }).retryAfter);
          await this.opts.sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 10_000) : 700 * 2 ** (attempt - 1));
        }
      }
      if (last && !reasoningExhausted(last)) this.exchanges.push({ ...last, error: lastError });
      this.log(current, last, Math.min(attempt, this.opts.maxAttempts), Date.now() - t0, "failed", lastError, notes);
      return null;
    });
  }

  private log(req: ChatRequest, ex: Exchange | null, attempts: number, ms: number, status: LedgerEntry["status"], error?: string, notes: string[] = []) {
    const entry: LedgerEntry = {
      id: ++this.seq,
      task: req.task,
      label: req.label,
      requestedModel: NEXUS_MODEL,
      servedModel: ex?.model ?? null,
      ms: this.transport.mode === "replay" ? ex?.ms ?? ms : ms,
      promptTokens: ex?.promptTokens ?? null,
      completionTokens: ex?.completionTokens ?? null,
      reasoningTokens: ex?.reasoningTokens ?? null,
      costUsd: ex?.costUsd ?? null,
      reasoning: req.reasoning ?? null, // what was sent on the final attempt
      images: imageCount(req),
      notes,
      status,
      attempts,
      ...(error ? { error } : {}),
    };
    this.ledger.push(entry);
    this.opts.onLedger(entry);
  }
}
