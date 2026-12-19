"use client";
import { useEffect, useRef, useState } from "react";
import { localStamp, prepareFile } from "@/lib/prepare";
import { SAMPLES } from "@/lib/samples";
import type { CaseEvent, CaseResult, EvidenceFile, Finding, LedgerEntry, Stage } from "@/lib/types";
import { CaseFile } from "./CaseFile";
import { Sticker } from "./Bits";

type Status = { serverKey: boolean; recordings: Record<string, { createdAt: string; exchanges: number; live: { wallMs: number; calls: number; costUsd: number | null } | null } | null>; drills: Record<string, string> };
type Phase = "intake" | "running" | "done";

const STAGES: { id: Stage; label: string; who: string }[] = [
  { id: "look", label: "Look at every image", who: "Nexus vision" },
  { id: "verify", label: "Second look, separately", who: "Nexus vision" },
  { id: "thread", label: "Read the landlord thread", who: "Nexus" },
  { id: "law", label: "Match curated law", who: "Nexus, from a fixed list" },
  { id: "clocks", label: "Legal clocks and heat rule", who: "Code" },
  { id: "letter", label: "Draft and check the letter", who: "Nexus, then code" },
];

interface HeatRow {
  at: string;
  indoorF: string;
}

export function CaseApp() {
  const [status, setStatus] = useState<Status | null>(null);
  const [tab, setTab] = useState<"sample" | "own">("sample");
  const [phase, setPhase] = useState<Phase>("intake");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"replay" | "live">("replay");
  const [drill, setDrill] = useState("");
  const [key, setKey] = useState("");
  // own case
  const [pack, setPack] = useState<"ca" | "nyc">("ca");
  const [tenant, setTenant] = useState({ name: "", address: "" });
  const [landlord, setLandlord] = useState("");
  const [files, setFiles] = useState<EvidenceFile[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [heat, setHeat] = useState<HeatRow[]>([]);
  // run
  const [stage, setStage] = useState<Stage | null>(null);
  const [detail, setDetail] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<Record<string, [number, number]>>({});
  const [findings, setFindings] = useState<Finding[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [result, setResult] = useState<CaseResult | null>(null);
  const [images, setImages] = useState<Record<string, string>>({});
  const [thumbs, setThumbs] = useState<{ id: string; src: string }[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const incoming = [...list].filter((f) => /^image\//.test(f.type)).slice(0, 12 - files.length);
    if (!incoming.length) return setError("Add photos or screenshots (JPEG, PNG, WebP or HEIC converted to JPEG).");
    setError(null);
    setPreparing(incoming.length);
    try {
      const prepared: EvidenceFile[] = [];
      for (const [i, f] of incoming.entries()) {
        prepared.push(await prepareFile(f, files.length + i));
        setPreparing(incoming.length - i - 1);
      }
      setFiles((cur) => [...cur, ...prepared].map((f, i) => ({ ...f, id: `E${i + 1}` })));
    } catch (e) {
      setError(`Could not read that image: ${(e as Error).message}`);
    } finally {
      setPreparing(0);
    }
  }

  function reset() {
    setStage(null);
    setDetail({});
    setProgress({});
    setFindings([]);
    setLedger([]);
    setWarnings([]);
    setResult(null);
    setError(null);
  }

  async function run(body: Record<string, unknown>, imgs: Record<string, string>, th: { id: string; src: string }[]) {
    reset();
    setImages(imgs);
    setThumbs(th);
    setPhase("running");
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const res = await fetch("/api/case", { method: "POST", headers: { "Content-Type": "application/json", ...(key.trim() ? { "x-fireworks-key": key.trim() } : {}) }, body: JSON.stringify(body) });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let got = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const p of parts) {
          if (!p.startsWith("data: ")) continue;
          const e = JSON.parse(p.slice(6)) as CaseEvent;
          if (e.type === "stage") {
            setStage(e.stage);
            setDetail((d) => ({ ...d, [e.stage]: e.detail }));
          } else if (e.type === "progress") setProgress((p) => ({ ...p, [e.stage]: [e.done, e.total] }));
          else if (e.type === "finding") setFindings((f) => [...f, e.finding]);
          else if (e.type === "ledger") setLedger((l) => [...l, e.entry]);
          else if (e.type === "warning") setWarnings((w) => [...w, e.message]);
          else if (e.type === "error") throw new Error(e.message);
          else if (e.type === "result") {
            got = true;
            setResult(e.result);
            setPhase("done");
          }
        }
      }
      if (!got) throw new Error("The connection closed before the case file was finished.");
    } catch (e) {
      setError((e as Error).message);
      setPhase("intake");
    }
  }

  function runSample(id: string) {
    const s = SAMPLES.find((x) => x.id === id)!;
    const imgs = Object.fromEntries(s.files.map((f, i) => [`E${i + 1}`, `/samples/${s.id}/${f.file}`]));
    run({ source: "sample", sample: id, mode, drill: drill || undefined }, imgs, Object.entries(imgs).map(([id, src]) => ({ id, src })));
  }

  function runOwn() {
    if (!files.length) return setError("Add at least one photo or screenshot first.");
    const heatLog = heat.filter((h) => h.at && h.indoorF).map((h) => ({ at: h.at, indoorF: Number(h.indoorF) }));
    const asOf = localStamp(new Date()).slice(0, 10);
    const imgs = Object.fromEntries(files.map((f) => [f.id, f.image]));
    run({ source: "upload", mode: "live", input: { pack, asOf, tenant, landlord: { name: landlord }, files, heatLog } }, imgs, files.map((f) => ({ id: f.id, src: f.image })));
  }

  const canLive = !!status?.serverKey || key.trim().length > 10;

  if (phase === "done" && result) {
    return (
      <div ref={top}>
        <div className="again no-print">
          <button type="button" className="link-btn" onClick={() => { setPhase("intake"); setResult(null); }}>
            ← Start another case
          </button>
        </div>
        <CaseFile result={result} images={images} />
      </div>
    );
  }

  return (
    <div ref={top}>
      {phase === "running" ? (
        <Running stage={stage} detail={detail} progress={progress} findings={findings} ledger={ledger} warnings={warnings} thumbs={thumbs} />
      ) : (
        <section className="intake" aria-labelledby="intake-h">
          <div className="intake-copy">
            <p className="kicker">For renters in California and New York City</p>
            <h1 id="intake-h">
              Your photos and texts, <em>filed as a repair case.</em>
            </h1>
            <p className="lede">
              Upload photos of what is broken and screenshots of your landlord&apos;s replies. Tenantable logs each file with a tamper-evident hash, has every finding confirmed by a second, independent look, finds the day you first gave notice, quotes the exact law that applies, counts your legal deadlines, and drafts a repair letter that cites nothing your evidence cannot back.
            </p>
            <ul className="promises">
              <li><b>Quotes, never paraphrases.</b> Every legal citation is a curated provision checked word for word against the statute text.</li>
              <li><b>Deadlines are computed, not guessed.</b> Clocks and the NYC heat rule are code, with the provision beside each one.</li>
              <li><b>Shows what it threw out.</b> Anything a second look or a checker could not confirm is held for you, with the reason.</li>
            </ul>
            <p className="fine">Not legal advice. Tenantable organizes your evidence and points to the law; a tenant union, legal aid office or lawyer can tell you what to do with it.</p>
          </div>

          <div className="folder">
            <div className="folder-tabs" role="tablist" aria-label="How to start">
              <button role="tab" aria-selected={tab === "sample"} className={tab === "sample" ? "on" : ""} onClick={() => setTab("sample")}>
                Open a sample case
              </button>
              <button role="tab" aria-selected={tab === "own"} className={tab === "own" ? "on" : ""} onClick={() => setTab("own")}>
                Build your own
              </button>
            </div>
            <div className="folder-body">
              {tab === "sample" ? (
                <>
                  <div className="samples">
                    {SAMPLES.map((s) => {
                      const rec = status?.recordings?.[s.id];
                      return (
                        <article key={s.id} className="sample">
                          <div className="sample-strip" aria-hidden style={{ gridTemplateColumns: `repeat(${Math.min(4, s.files.length)}, 1fr)` }}>
                            {s.files.slice(0, 4).map((f) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img key={f.file} src={`/samples/${s.id}/${f.file}`} alt="" loading="lazy" className={f.credit ? "" : "shot"} />
                            ))}
                          </div>
                          <h3>{s.title}</h3>
                          <p>{s.blurb}</p>
                          <p className="sample-meta">
                            {s.files.length} images{s.heatLog.length ? ` · ${s.heatLog.length} heat-log readings` : ""}
                            {rec?.live ? ` · recorded live: ${rec.live.calls} Nexus calls in ${(rec.live.wallMs / 1000).toFixed(1)} s` : ""}
                          </p>
                          <button type="button" className="btn primary" onClick={() => runSample(s.id)} disabled={mode === "live" && !canLive}>
                            {mode === "replay" ? "Open the recorded case" : "Build it live on Nexus"}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                  <fieldset className="modes">
                    <legend>Run</legend>
                    <label className={mode === "replay" ? "on" : ""}>
                      <input type="radio" name="mode" checked={mode === "replay"} onChange={() => setMode("replay")} />
                      <span><b>Recorded</b> replays the exact Nexus replies from a live run: no key, same result every time.</span>
                    </label>
                    <label className={mode === "live" ? "on" : ""}>
                      <input type="radio" name="mode" checked={mode === "live"} onChange={() => setMode("live")} />
                      <span><b>Live</b> calls Fireworks Nexus now{status?.serverKey ? " with this server's key" : ": paste a key below"}.</span>
                    </label>
                  </fieldset>
                  <details className="drills">
                    <summary>Failure drills</summary>
                    <p>Inject a fault into the Nexus traffic and watch the case file catch it.</p>
                    <select value={drill} onChange={(e) => setDrill(e.target.value)} aria-label="Failure drill">
                      <option value="">No drill</option>
                      {Object.entries(status?.drills ?? {}).map(([id, d]) => (
                        <option key={id} value={id}>
                          {id}: {d}
                        </option>
                      ))}
                    </select>
                  </details>
                </>
              ) : (
                <div className="own">
                  <fieldset className="juris">
                    <legend>Where is the home?</legend>
                    {(["ca", "nyc"] as const).map((p) => (
                      <label key={p} className={pack === p ? "on" : ""}>
                        <input type="radio" name="pack" checked={pack === p} onChange={() => setPack(p)} />
                        {p === "ca" ? "California" : "New York City"}
                      </label>
                    ))}
                  </fieldset>
                  <div className="grid2">
                    <label className="field">
                      <span>Your name</span>
                      <input value={tenant.name} onChange={(e) => setTenant({ ...tenant, name: e.target.value })} autoComplete="name" />
                    </label>
                    <label className="field">
                      <span>Landlord or manager</span>
                      <input value={landlord} onChange={(e) => setLandlord(e.target.value)} />
                    </label>
                  </div>
                  <label className="field">
                    <span>Address of the home</span>
                    <input value={tenant.address} onChange={(e) => setTenant({ ...tenant, address: e.target.value })} autoComplete="street-address" />
                  </label>

                  <div
                    className="drop"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      addFiles(e.dataTransfer.files);
                    }}
                  >
                    <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                    <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
                      Add photos and screenshots
                    </button>
                    <span>or drop them here · up to 12 · {preparing ? `hashing and resizing ${preparing}…` : "hashed on this device first"}</span>
                  </div>
                  {files.length > 0 && (
                    <ol className="own-files">
                      {files.map((f) => (
                        <li key={f.id}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={f.image} alt={`Exhibit ${f.id}`} />
                          <Sticker id={f.id} />
                          <div>
                            <div className="own-name">{f.name}</div>
                            <code title={f.sha256}>sha256 {f.sha256.slice(0, 16)}…</code>
                            <label className="own-date">
                              <input
                                type="datetime-local"
                                value={f.takenAt ?? ""}
                                onChange={(e) => setFiles((cur) => cur.map((x) => (x.id === f.id ? { ...x, takenAt: e.target.value || null, dateSource: e.target.value ? "entered by tenant" : "none" } : x)))}
                              />
                              <small>{f.dateSource}</small>
                            </label>
                          </div>
                          <button type="button" className="x" aria-label={`Remove ${f.name}`} onClick={() => setFiles((cur) => cur.filter((x) => x.id !== f.id).map((x, i) => ({ ...x, id: `E${i + 1}` })))}>
                            ×
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}

                  {pack === "nyc" && (
                    <div className="heat-entry">
                      <h4>Heat log (optional)</h4>
                      <p>Indoor readings you took. Each is checked against the NYC minimum for that hour, using the real outdoor temperature in New York City at that hour.</p>
                      {heat.map((h, i) => (
                        <div key={i} className="heat-row">
                          <input type="datetime-local" value={h.at} aria-label="When" onChange={(e) => setHeat(heat.map((x, j) => (j === i ? { ...x, at: e.target.value } : x)))} />
                          <input type="number" inputMode="decimal" value={h.indoorF} aria-label="Indoor °F" placeholder="°F inside" onChange={(e) => setHeat(heat.map((x, j) => (j === i ? { ...x, indoorF: e.target.value } : x)))} />
                          <button type="button" className="x" aria-label="Remove reading" onClick={() => setHeat(heat.filter((_, j) => j !== i))}>
                            ×
                          </button>
                        </div>
                      ))}
                      <button type="button" className="link-btn" onClick={() => setHeat([...heat, { at: "", indoorF: "" }])}>
                        + Add a reading
                      </button>
                    </div>
                  )}
                  <p className="fine privacy">
                    Your originals never leave this device; only resized copies are sent to Fireworks for analysis, and nothing is stored on this server. Only a city-level point is used for weather, never your address.
                  </p>
                  <button type="button" className="btn primary wide" onClick={runOwn} disabled={!files.length || !!preparing || !canLive}>
                    Build my case file
                  </button>
                </div>
              )}
              {(tab === "own" || mode === "live") && !status?.serverKey && (
                <label className="field key">
                  <span>Fireworks API key (sent only with this request, never stored)</span>
                  <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="fw_…" autoComplete="off" />
                </label>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function Running({ stage, detail, progress, findings, ledger, warnings, thumbs }: { stage: Stage | null; detail: Record<string, string>; progress: Record<string, [number, number]>; findings: Finding[]; ledger: LedgerEntry[]; warnings: string[]; thumbs: { id: string; src: string }[] }) {
  const idx = STAGES.findIndex((s) => s.id === stage);
  return (
    <section className="running" aria-live="polite" aria-busy="true">
      <div className="running-head">
        <p className="kicker">Filing in progress</p>
        <h2>{stage ? detail[stage] : "Opening the case"}</h2>
      </div>
      <div className="running-grid">
        <ol className="stages">
          {STAGES.map((s, i) => {
            const st = i < idx || stage === "done" ? "done" : i === idx ? "now" : "todo";
            const p = progress[s.id];
            return (
              <li key={s.id} className={st}>
                <span className="dot" aria-hidden />
                <div>
                  <b>{s.label}</b>
                  <small>{s.who}{p ? ` · ${p[0]}/${p[1]}` : ""}</small>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="exhibit-wall">
          {thumbs.map((t) => {
            const fs = findings.filter((f) => f.fileId === t.id);
            return (
              <figure key={t.id} className={fs.length ? "seen" : ""}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.src} alt={`Exhibit ${t.id}`} />
                <Sticker id={t.id} />
                {fs.length > 0 && (
                  <figcaption>
                    {fs.map((f) => (
                      <span key={f.id} className={`tagline ${f.agreement}`}>{f.condition.replace(/_/g, " ")}</span>
                    ))}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      </div>
      <div className="ticker" aria-label="Nexus calls so far">
        {ledger.slice(-6).map((e) => (
          <div key={e.id} className={`tick ${e.status}`}>
            <code>#{e.id}</code> {e.label} <span>→ {e.servedModel ?? "no reply"}</span> <span>{e.ms} ms</span>
          </div>
        ))}
        {warnings.map((w, i) => (
          <div key={`w${i}`} className="tick warn">{w}</div>
        ))}
      </div>
    </section>
  );
}
