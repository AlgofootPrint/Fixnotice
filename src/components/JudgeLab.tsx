"use client";
import { useRef, useState } from "react";
import { motion } from "motion/react";
import { FlaskConical, ImagePlus, MessageSquareText, RotateCcw, Sparkles, Upload, X } from "lucide-react";
import { localStamp, prepareFile } from "@/lib/prepare";
import { PACKS } from "@/lib/packs";
import type { PackId } from "@/lib/law";
import type { CaseEvent, CaseResult, EvidenceFile, Finding, LedgerEntry, Stage } from "@/lib/types";
import { CaseFile } from "./CaseFile";
import { Sticker } from "./Bits";

const MAX_FILES = 6;

const STAGES: { id: Stage; label: string; who: string }[] = [
  { id: "look", label: "Look at every image", who: "Nexus vision" },
  { id: "verify", label: "Second look, separately", who: "Nexus vision" },
  { id: "thread", label: "Read the landlord thread", who: "Nexus" },
  { id: "law", label: "Match curated law", who: "Nexus, from a fixed list" },
  { id: "clocks", label: "Legal clocks and heat rule", who: "Code" },
  { id: "letter", label: "Draft and check the letter", who: "Nexus, then code" },
];

/* Ready-made exhibits, so a judge with no photos of their own can still test the pipeline with one click. */
const PHOTO_EXAMPLES = [
  { src: "/samples/pdx/e1-ceiling-peeling.jpg", label: "Peeling ceiling" },
  { src: "/samples/pdx/e2-wall-mold.jpg", label: "Moldy wall" },
  { src: "/samples/pdx/e3-mouse-droppings.jpg", label: "Droppings" },
  { src: "/samples/hou/e1-ceiling-mold.jpg", label: "Moldy ceiling" },
  { src: "/samples/hou/e2-broken-window.jpg", label: "Broken window" },
  { src: "/samples/hou/e3-water-stain.jpg", label: "Water stain" },
];
const CHAT_EXAMPLES = [
  { src: "/samples/pdx/e4-messages-nov.jpg", label: "Landlord texts · Nov" },
  { src: "/samples/hou/e4-messages-dec.jpg", label: "Landlord texts · Dec" },
];

type Phase = "intake" | "running" | "done";

export function JudgeLab() {
  const [pack, setPack] = useState<PackId>("ca");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [files, setFiles] = useState<EvidenceFile[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("intake");
  const [stage, setStage] = useState<Stage | null>(null);
  const [detail, setDetail] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<Record<string, [number, number]>>({});
  const [findings, setFindings] = useState<Finding[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [result, setResult] = useState<CaseResult | null>(null);
  const [images, setImages] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState<"photo" | "chat" | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const chatInput = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);

  async function addFiles(list: FileList | File[] | null) {
    if (!list?.length) return;
    const incoming = [...list].filter((f) => /^image\//.test(f.type)).slice(0, MAX_FILES - files.length);
    if (!incoming.length) {
      setError(files.length >= MAX_FILES ? `That is ${MAX_FILES} images already: enough for one case.` : "Add photos or screenshots (JPEG, PNG or WebP).");
      return;
    }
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

  async function addExample(src: string, label: string) {
    try {
      const blob = await (await fetch(src)).blob();
      await addFiles([new File([blob], `${label.toLowerCase().replace(/\s+/g, "-")}.jpg`, { type: "image/jpeg" })]);
    } catch {
      setError("Could not load the example photo.");
    }
  }

  function resetRun() {
    setStage(null);
    setDetail({});
    setProgress({});
    setFindings([]);
    setLedger([]);
    setWarnings([]);
    setResult(null);
    setError(null);
  }

  async function run() {
    if (!files.length) return setError("Add at least one photo first, or pick one of the example exhibits below.");
    resetRun();
    const imgs = Object.fromEntries(files.map((f) => [f.id, f.image]));
    setImages(imgs);
    setPhase("running");
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const res = await fetch("/api/case", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "upload",
          mode: "live",
          input: { pack, asOf: localStamp(new Date()).slice(0, 10), tenant: { name, address }, landlord: { name: "" }, files, heatLog: [] },
        }),
      });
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
          } else if (e.type === "progress") setProgress((pr) => ({ ...pr, [e.stage]: [e.done, e.total] }));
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

  if (phase === "done" && result) {
    return (
      <div ref={top}>
        <div className="again no-print" style={{ padding: "12px 0 0" }}>
          <button type="button" className="cb-btn cb-btn-ghost" onClick={() => { setPhase("intake"); setResult(null); }}>
            <RotateCcw size={15} aria-hidden="true" /> Run another set of photos
          </button>
        </div>
        <CaseFile result={result} images={images} />
      </div>
    );
  }

  if (phase === "running") {
    const idx = STAGES.findIndex((s) => s.id === stage);
    return (
      <div ref={top} className="running" style={{ paddingTop: 8 }} aria-live="polite" aria-busy="true">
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
          <div>
            <div className="exhibit-wall">
              {files.map((f) => {
                const fs = findings.filter((x) => x.fileId === f.id);
                return (
                  <figure key={f.id} className={fs.length ? "seen" : ""}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.image} alt={`Exhibit ${f.id}`} />
                    <Sticker id={f.id} />
                    {fs.length > 0 && (
                      <figcaption>
                        {fs.map((x) => (
                          <span key={x.id} className={`tagline ${x.agreement}`}>{x.condition.replace(/_/g, " ")}</span>
                        ))}
                      </figcaption>
                    )}
                  </figure>
                );
              })}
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
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="lab" ref={top}>
      <div className="lab-grid">
        <div className="lab-controls">
          <fieldset className="juris">
            <legend>Where is the home?</legend>
            {(["ca", "nyc", "or", "tx"] as const).map((p) => (
              <label key={p} className={pack === p ? "on" : ""}>
                <input type="radio" name="lab-pack" checked={pack === p} onChange={() => setPack(p)} />
                {PACKS[p].name}
              </label>
            ))}
          </fieldset>
          <div className="grid2">
            <label className="field">
              <span>Your name (optional)</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Judge Tester" autoComplete="off" />
            </label>
            <label className="field">
              <span>Address (optional)</span>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="123 Example St" autoComplete="off" />
            </label>
          </div>

          <div
            className={`drop lab-drop${dragging === "photo" ? " over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragging("photo"); }}
            onDragLeave={() => setDragging(null)}
            onDrop={(e) => { e.preventDefault(); setDragging(null); addFiles(e.dataTransfer.files); }}
          >
            <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            <span className="lab-drop-ico" aria-hidden="true"><ImagePlus size={22} strokeWidth={1.8} /></span>
            <span className="lab-drop-text">
              <b>Drag photos of the home here</b>
              <span>Mold, a leak, a broken window, pests, peeling paint. Up to {MAX_FILES} images in all.</span>
            </span>
            <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
              <Upload size={15} aria-hidden="true" /> Choose photos
            </button>
          </div>
          <div
            className={`drop lab-drop lab-drop-chat${dragging === "chat" ? " over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragging("chat"); }}
            onDragLeave={() => setDragging(null)}
            onDrop={(e) => { e.preventDefault(); setDragging(null); addFiles(e.dataTransfer.files); }}
          >
            <input ref={chatInput} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            <span className="lab-drop-ico chat" aria-hidden="true"><MessageSquareText size={22} strokeWidth={1.8} /></span>
            <span className="lab-drop-text">
              <b>Drag your chat with the landlord here</b>
              <span>Screenshots of the text thread: notices, promises, refusals, blame. Each date is re-read and must match before it can start a deadline.</span>
            </span>
            <button type="button" className="btn" onClick={() => chatInput.current?.click()}>
              <Upload size={15} aria-hidden="true" /> Choose screenshots
            </button>
          </div>
          <p className="fine">
            Originals stay in your browser: each file is hashed here and only a resized copy is sent to Fireworks Nexus for analysis. Nothing is stored on this server. The run takes about ten seconds and costs a fraction of a cent on the server&apos;s key.
          </p>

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
                    <div className="own-date"><small>{f.dateSource}</small></div>
                  </div>
                  <button type="button" className="x" aria-label={`Remove ${f.name}`} onClick={() => setFiles((cur) => cur.filter((x) => x.id !== f.id).map((x, i) => ({ ...x, id: `E${i + 1}` })))}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {error && (
            <p className="error" role="alert">{error}</p>
          )}
          <button type="button" className="btn primary wide" onClick={run} disabled={!files.length || !!preparing}>
            <Sparkles size={16} aria-hidden="true" /> {preparing ? `Hashing and resizing ${preparing}…` : "Run my photos through Tenantable"}
          </button>
        </div>

        <div className="lab-examples">
          <p className="lab-examples-title"><FlaskConical size={15} aria-hidden="true" /> No photos handy? Add an example exhibit with one click</p>
          <div className="lab-example-grid">
            {PHOTO_EXAMPLES.map((ex, i) => (
              <motion.button
                key={ex.src}
                type="button"
                className="lab-example"
                onClick={() => addExample(ex.src, ex.label)}
                disabled={files.length >= MAX_FILES || !!preparing}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: i * 0.04 }}
                aria-label={`Add the example exhibit: ${ex.label}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ex.src} alt="" loading="lazy" />
                <span>{ex.label}</span>
              </motion.button>
            ))}
          </div>
          <p className="lab-examples-title lab-examples-chat"><MessageSquareText size={15} aria-hidden="true" /> Example landlord chats</p>
          <div className="lab-example-grid lab-example-grid-chat">
            {CHAT_EXAMPLES.map((ex, i) => (
              <motion.button
                key={ex.src}
                type="button"
                className="lab-example"
                onClick={() => addExample(ex.src, ex.label)}
                disabled={files.length >= MAX_FILES || !!preparing}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: i * 0.04 }}
                aria-label={`Add the example chat: ${ex.label}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ex.src} alt="" loading="lazy" className="lab-example-chat-img" />
                <span>{ex.label}</span>
              </motion.button>
            ))}
          </div>
          <p className="fine">
            Example exhibits are the AI-generated sample photos and fictional sample chats from the Portland and Houston cases. Drop in your own instead if you have them: the pipeline treats both the same.
          </p>
        </div>
      </div>
    </div>
  );
}
