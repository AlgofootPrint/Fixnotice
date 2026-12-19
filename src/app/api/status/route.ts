// GET /api/status: what this deployment can do right now (no secrets returned).
import { connection } from "next/server";
import { NEXUS_MODEL, NEXUS_URL } from "@/lib/nexus";
import { DRILLS } from "@/lib/replay";
import { loadRecording } from "@/lib/run";
import { SAMPLES } from "@/lib/samples";

export async function GET() {
  await connection();
  const recordings = Object.fromEntries(
    await Promise.all(
      SAMPLES.map(async (s) => {
        const r = await loadRecording(s.id);
        return [s.id, r ? { createdAt: r.createdAt, exchanges: r.exchanges.length, live: r.live ?? null } : null] as const;
      }),
    ),
  );
  return Response.json({ serverKey: Boolean(process.env.FIREWORKS_API_KEY), endpoint: NEXUS_URL, model: NEXUS_MODEL, recordings, drills: DRILLS });
}
