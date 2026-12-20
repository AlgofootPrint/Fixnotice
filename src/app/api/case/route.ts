// POST /api/case: builds a case file and streams CaseEvents as Server-Sent Events.
// JSON body: { source: "sample", sample: "la"|"nyc", mode: "replay"|"live", drill? }
//         or { source: "upload", mode: "live", input: CaseInput }
// header x-fireworks-key: optional bring-your-own key (used for this request only, never stored or logged)
import { execute, loadRecording, loadSampleInput } from "@/lib/run";
import { isDrill } from "@/lib/replay";
import { sampleById } from "@/lib/samples";
import type { CaseEvent, CaseInput, EvidenceFile } from "@/lib/types";

export const maxDuration = 300;

const MAX_FILES = 12;
const MAX_IMAGE_CHARS = 2_800_000; // about 2 MB of JPEG as base64
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const DATE_SOURCES: EvidenceFile["dateSource"][] = ["photo metadata", "file date", "entered by tenant", "none"];
const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");

/** Validate an uploaded case. Returns an error message, or the cleaned input. */
function cleanInput(raw: unknown): CaseInput | string {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (o.pack !== "ca" && o.pack !== "nyc" && o.pack !== "or" && o.pack !== "tx") return "Choose California, New York City, Oregon or Texas.";
  if (typeof o.asOf !== "string" || !DATE.test(o.asOf)) return "Missing today's date.";
  const files = Array.isArray(o.files) ? o.files : [];
  if (!files.length) return "Add at least one photo or screenshot.";
  if (files.length > MAX_FILES) return `At most ${MAX_FILES} images per case.`;
  const cleanFiles: EvidenceFile[] = [];
  for (const [i, f] of (files as Record<string, unknown>[]).entries()) {
    const image = typeof f.image === "string" ? f.image : "";
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) return `Image ${i + 1} is not a JPEG, PNG or WebP image.`;
    if (image.length > MAX_IMAGE_CHARS) return `Image ${i + 1} is too large after resizing.`;
    const sha = typeof f.sha256 === "string" && /^[0-9a-f]{64}$/.test(f.sha256) ? f.sha256 : null;
    if (!sha) return `Image ${i + 1} has no SHA-256.`;
    const takenAt = typeof f.takenAt === "string" && DATETIME.test(f.takenAt) ? f.takenAt : null;
    const dateSource = DATE_SOURCES.includes(f.dateSource as EvidenceFile["dateSource"]) ? (f.dateSource as EvidenceFile["dateSource"]) : "none";
    cleanFiles.push({ id: `E${i + 1}`, name: text(f.name, 120) || `image-${i + 1}`, sha256: sha, bytes: Number(f.bytes) || 0, image, takenAt, dateSource: takenAt ? dateSource : "none" });
  }
  const heatLog = (Array.isArray(o.heatLog) ? o.heatLog : []).slice(0, 60).flatMap((h: Record<string, unknown>) => {
    const indoorF = Number(h?.indoorF);
    return typeof h?.at === "string" && DATETIME.test(h.at) && Number.isFinite(indoorF) && indoorF > 20 && indoorF < 110 ? [{ at: h.at, indoorF }] : [];
  });
  const tenant = (o.tenant ?? {}) as Record<string, unknown>;
  const landlord = (o.landlord ?? {}) as Record<string, unknown>;
  return {
    pack: o.pack,
    asOf: o.asOf,
    tenant: { name: text(tenant.name, 80), address: text(tenant.address, 160) },
    landlord: { name: text(landlord.name, 80) },
    files: cleanFiles,
    heatLog: o.pack === "nyc" ? heatLog : [],
    sample: null,
  };
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }
  const mode = body.mode === "live" ? "live" : "replay";
  const drill = typeof body.drill === "string" && isDrill(body.drill) ? body.drill : null;
  const apiKey = (req.headers.get("x-fireworks-key") || process.env.FIREWORKS_API_KEY || "").trim() || undefined;

  let input: CaseInput;
  if (body.source === "upload") {
    if (mode === "replay") return Response.json({ error: "Replay is only available for the bundled sample cases." }, { status: 400 });
    const c = cleanInput(body.input);
    if (typeof c === "string") return Response.json({ error: c }, { status: 400 });
    input = c;
  } else {
    const s = sampleById(typeof body.sample === "string" ? body.sample : null);
    if (!s) return Response.json({ error: "Unknown sample case." }, { status: 400 });
    input = await loadSampleInput(s.id);
  }
  const recording = mode === "replay" ? await loadRecording(input.sample!) : null;
  if (mode === "replay" && !recording) return Response.json({ error: "This sample has no recorded run yet. Run it live with a key." }, { status: 409 });
  if (mode === "live" && !apiKey) return Response.json({ error: "No Fireworks API key on this server. Paste your own key (sent only with this request), or replay the recorded run." }, { status: 401 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: CaseEvent) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      try {
        await execute({ input, mode, apiKey, recording, drill, emit: send });
      } catch (err) {
        send({ type: "error", message: (err as Error).message });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
