// Runs a case live on Nexus or from a recording (server side only).
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { LiveTransport, NEXUS_MODEL, NEXUS_URL, NexusClient, type Transport } from "./nexus";
import { runCase } from "./pipeline";
import { FaultTransport, ReplayTransport, type Drill, type LiveFacts, type Recording } from "./replay";
import { sampleById } from "./samples";
import type { CaseEvent, CaseInput, CaseResult } from "./types";
import { LiveWeather, RecordedWeather } from "./weather";

export const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");

/** Fingerprint of everything that shapes a run except the image bytes themselves (covered by each file's sha256). */
export function caseSha(input: CaseInput): string {
  return sha256(
    JSON.stringify({
      pack: input.pack,
      asOf: input.asOf,
      tenant: input.tenant,
      landlord: input.landlord,
      files: input.files.map((f) => ({ id: f.id, sha256: f.sha256, takenAt: f.takenAt, dateSource: f.dateSource })),
      heatLog: input.heatLog,
    }),
  );
}

/** Build a sample's CaseInput exactly as the browser does: the JPEG bytes are sent as-is (no re-encoding). */
export async function loadSampleInput(id: string, root = process.cwd()): Promise<CaseInput> {
  const s = sampleById(id);
  if (!s) throw new Error(`unknown sample ${id}`);
  const files = await Promise.all(
    s.files.map(async (f, i) => {
      const bytes = new Uint8Array(await readFile(path.join(root, "public", "samples", s.id, f.file)));
      return {
        id: `E${i + 1}`,
        name: f.file,
        sha256: sha256(bytes),
        bytes: bytes.length,
        image: `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`,
        takenAt: f.takenAt,
        dateSource: "sample manifest" as const,
      };
    }),
  );
  return { pack: s.pack, asOf: s.asOf, tenant: s.tenant, landlord: s.landlord, files, heatLog: s.heatLog, sample: s.id };
}

export async function loadRecording(id: string, root = process.cwd()): Promise<Recording | null> {
  try {
    const dir = process.env.TENANTABLE_RECORDINGS_DIR ?? path.join(root, "data", "recordings");
    return JSON.parse(await readFile(path.join(dir, `${id}.recording.json`), "utf8")) as Recording;
  } catch {
    return null;
  }
}

export function liveFacts(result: CaseResult): LiveFacts {
  const costs = result.ledger.map((e) => e.costUsd).filter((c): c is number => typeof c === "number");
  return {
    wallMs: result.summary.wallMs,
    calls: result.summary.calls,
    failedCalls: result.summary.failedCalls,
    recoveredCalls: result.ledger.filter((e) => e.notes.length && e.status !== "failed").length,
    costUsd: costs.length ? Math.round(costs.reduce((a, b) => a + b, 0) * 1e6) / 1e6 : null,
  };
}

export interface ExecuteOptions {
  input: CaseInput;
  mode: "live" | "replay";
  apiKey?: string;
  recording?: Recording | null;
  drill?: Drill | null;
  emit: (e: CaseEvent) => void;
}

export async function execute(opts: ExecuteOptions): Promise<{ result: CaseResult; recording: Recording | null }> {
  const { input } = opts;
  const inputSha = caseSha(input);
  let transport: Transport;
  let weather;
  if (opts.mode === "replay") {
    const rec = opts.recording;
    if (!rec) throw new Error("No recording available to replay.");
    if (rec.inputSha !== inputSha) throw new Error("This recording was made from different evidence (SHA-256 mismatch). Replay refuses to run.");
    transport = new ReplayTransport(rec);
    weather = new RecordedWeather(rec.weather);
  } else {
    if (!opts.apiKey) throw new Error("No Fireworks API key: set FIREWORKS_API_KEY on the server or paste a key.");
    transport = new LiveTransport(opts.apiKey);
    weather = new LiveWeather();
  }
  if (opts.drill) transport = new FaultTransport(transport, opts.drill);
  const client = new NexusClient(transport, { onLedger: (entry) => opts.emit({ type: "ledger", entry }) });
  const recordedLive = opts.mode === "replay" && !opts.drill && opts.recording?.live ? opts.recording.live : null;
  const result = await runCase({ input, client, weather, emit: opts.emit, drill: opts.drill ?? null, recordedLive });

  const recording: Recording | null =
    opts.mode === "live" && !opts.drill && input.sample
      ? {
          version: 1,
          createdAt: new Date().toISOString(),
          endpoint: NEXUS_URL,
          requestedModel: NEXUS_MODEL,
          sample: input.sample,
          inputSha,
          exchanges: client.exchanges.filter((e) => e.status === 200 && !e.error),
          weather: weather instanceof LiveWeather ? weather.fetched : null,
          live: liveFacts(result),
        }
      : null;
  return { result, recording };
}
