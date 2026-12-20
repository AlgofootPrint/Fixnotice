"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, Clock, Cpu, FileText, Fingerprint, Inbox, ListChecks, MessageSquare, Scale, Thermometer, Wrench, X } from "lucide-react";
import { daysBetween } from "@/lib/clocks";
import { CONDITION_LABEL, PACKS, PROVISIONS } from "@/lib/packs";
import type { CaseResult, Finding, Message, ThreadFact } from "@/lib/types";
import { Check, longDate, shortStamp, Sticker } from "./Bits";
import { Count, EXPO, PillTabs } from "./ui/fixnotice-kit";

const prov = (id: string) => PROVISIONS.find((p) => p.id === id)!;
const KIND_LABEL: Record<ThreadFact["kind"], string> = { notice: "Notice to landlord", promise: "Landlord promise", refusal: "Landlord refusal", blame: "Landlord blames tenant", entry: "Entry request", other: "Noted" };
const WHERE_LABEL: Record<string, string> = { look: "First look", verify: "Second look", dates: "Date check", thread: "Thread reading", law: "Law matching", letter: "Letter checker" };
const SECTION_ICON: Record<string, typeof Clock> = { deadlines: Clock, problems: Scale, thread: MessageSquare, heat: Thermometer, letter: FileText, held: Inbox, evidence: Fingerprint, next: ListChecks, nexus: Cpu };

function Highlight({ text, quotes }: { text: string; quotes: { q: string; kind: ThreadFact["kind"] }[] }) {
  const spans: { start: number; end: number; kind: string }[] = [];
  const low = text.toLowerCase();
  for (const { q, kind } of quotes) {
    const i = low.indexOf(q.toLowerCase());
    if (i >= 0 && !spans.some((s) => i < s.end && i + q.length > s.start)) spans.push({ start: i, end: i + q.length, kind });
  }
  spans.sort((a, b) => a.start - b.start);
  const out: React.ReactNode[] = [];
  let at = 0;
  spans.forEach((s, k) => {
    out.push(text.slice(at, s.start));
    out.push(<mark key={k} className={s.kind}>{text.slice(s.start, s.end)}</mark>);
    at = s.end;
  });
  out.push(text.slice(at));
  return <>{out}</>;
}

export function CaseFile({ result: r, images, sample = false }: { result: CaseResult; images: Record<string, string>; sample?: boolean }) {
  // sample addresses are stored with a "(fictional)" suffix; the cover shows the address plainly and says so once, quietly, below
  const pack = PACKS[r.pack];
  const address = r.tenant.address.replace(/\s*\(fictional\)\s*$/i, "");
  const [copied, setCopied] = useState(false);
  const [zoom, setZoom] = useState<{ src: string; title: string; caption: string } | null>(null);
  const onZoom = useCallback((z: { src: string; title: string; caption: string }) => setZoom(z), []);
  const closeZoom = useCallback(() => setZoom(null), []);
  const findingsBy = (ids: string[]) => ids.map((id) => r.findings.find((f) => f.id === id)!).filter(Boolean);
  const disputed = r.findings.filter((f) => f.agreement === "disputed");
  const noticeMsg = r.firstNotice ? r.messages.find((m) => m.id === r.firstNotice!.messageId) : null;
  const sinceNotice = r.firstNotice ? daysBetween(r.firstNotice.date, r.asOf) : null;
  const heatFails = r.heat.filter((h) => h.verdict === "below_minimum").length;
  const cost = r.summary.recordedLive?.costUsd ?? r.ledger.reduce((a, e) => a + (e.costUsd ?? 0), 0);
  const held = disputed.length + r.rejected.filter((x) => x.where !== "verify" && x.where !== "letter").length;
  const agreed = r.findings.filter((f) => f.agreement === "agreed").length;
  const sections = [
    ["deadlines", "Deadlines"],
    ["problems", "Problems & law"],
    ...(r.messages.length ? [["thread", "Messages"]] : []),
    ...(r.heat.length ? [["heat", "Heat log"]] : []),
    ["letter", "Letter"],
    ["held", `Held for you${held ? ` (${held})` : ""}`],
    ["evidence", "Evidence log"],
    ["next", "Next steps"],
    ["nexus", "How it was built"],
  ] as const;

  const [active, setActive] = useState<string>("deadlines");
  useEffect(() => {
    const onScroll = () => {
      let cur: string = sections[0][0];
      for (const [id] of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 150) cur = id;
      }
      setActive(cur);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const goTo = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const letterText = r.letter
    ? [r.tenant.name, address, "", longDate(r.asOf), "", `To: ${r.landlord.name || "Landlord"}`, `Re: ${r.letter.subject}`, "", ...r.letter.paragraphs.flatMap((p) => [p, ""]), "Sincerely,", r.tenant.name, "", `Exhibits: ${r.exhibits.map((e) => `${e.id} ${e.name} (SHA-256 ${e.sha256})`).join("; ")}`].join("\n")
    : "";

  const num = (id: string) => sections.findIndex(([s]) => s === id) + 1;

  return (
    <article className="casefile">
      <motion.header className="cover" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO }}>
        <div className="cover-top">
          <p className="kicker">Repair case file · {pack.name}</p>
          <p className="stamp-box">
            Prepared {longDate(r.asOf)}
            <br />
            {r.summary.mode === "replay" ? "Replayed from a recorded live run" : "Built live on Fireworks Nexus"}
            {r.summary.drill ? ` · drill: ${r.summary.drill}` : ""}
          </p>
        </div>
        <h1>{address || "Your home"}</h1>
        <p className="parties">
          <span><small>Tenant</small> {r.tenant.name || "—"}</span>
          <span><small>Landlord</small> {r.landlord.name || "—"}</span>
        </p>
        <dl className="facts">
          <motion.div className="fact-tile cb-tile" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO, delay: 0.12 }}>
            <span className="ft-top"><dt>Problems confirmed</dt><span className="ft-ico"><Wrench size={17} strokeWidth={2} aria-hidden="true" /></span></span>
            <dd><Count value={r.issues.length} format={(n) => String(Math.round(n))} duration={1.1} delay={0.35} /></dd>
            <small>{agreed} of {r.findings.length} findings seen twice</small>
          </motion.div>
          <motion.div className="fact-tile cb-tile t-mint" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO, delay: 0.2 }}>
            <span className="ft-top"><dt>First written notice</dt><span className="ft-ico"><CalendarClock size={17} strokeWidth={2} aria-hidden="true" /></span></span>
            <dd className="date">{r.firstNotice ? longDate(r.firstNotice.date).replace(/, \d{4}$/, "") : "None yet"}</dd>
            <small>{sinceNotice !== null ? `${sinceNotice} days ago · message ${r.firstNotice!.messageId}` : "Send the letter to start the clocks"}</small>
          </motion.div>
          {r.heat.length > 0 && (
            <motion.div className="fact-tile cb-tile t-lemon" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO, delay: 0.28 }}>
              <span className="ft-top"><dt>Heat readings below the legal minimum</dt><span className="ft-ico"><Thermometer size={17} strokeWidth={2} aria-hidden="true" /></span></span>
              <dd><Count value={heatFails} format={(n) => String(Math.round(n))} duration={1.1} delay={0.45} /><span className="of">/{r.heat.length}</span></dd>
              <small>checked hour by hour against outdoor temperature</small>
            </motion.div>
          )}
          <motion.div className="fact-tile cb-tile t-coral" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO, delay: 0.36 }}>
            <span className="ft-top"><dt>Held back for you</dt><span className="ft-ico"><Inbox size={17} strokeWidth={2} aria-hidden="true" /></span></span>
            <dd><Count value={held} format={(n) => String(Math.round(n))} duration={1.1} delay={0.55} /></dd>
            <small>{held ? "not confirmed, so not in the letter" : "nothing unconfirmed"}</small>
          </motion.div>
        </dl>
        <p className="disclaimer">
          Not legal advice. This file organizes your evidence and quotes the law; it does not decide your case.
          {sample && " Sample case: the names, address and messages are fictional; the photos are open-licence images from Wikimedia Commons or AI-generated illustrations."}
        </p>
      </motion.header>

      <nav className="tabs no-print" aria-label="Case file sections">
        <PillTabs
          variant="ink"
          label="Case file sections"
          value={active}
          onSelect={goTo}
          items={sections.map(([id, label]) => ({ id, label }))}
        />
      </nav>

      {r.warnings.length > 0 && (
        <div className="warnbox" role="status">
          {r.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
        </div>
      )}

      <section id="deadlines" className="sheet">
        <SheetHead id="deadlines" num={num("deadlines")} label="Deadlines" />
        <p className="sub">Counted in code from the date of your first written notice{noticeMsg ? ` (${noticeMsg.stamp}, message ${noticeMsg.id})` : ""}. Each comes with the words of the law it applies.</p>
        <div className="clocks">
          {r.clocks.map((c) => {
            const pct = c.start && c.end ? Math.max(0, Math.min(100, (daysBetween(c.start, r.asOf) / Math.max(1, daysBetween(c.start, c.end))) * 100)) : 0;
            return (
              <div key={c.id} className={`clock ${c.status}`}>
                <div className="clock-head">
                  <h3>{c.label}</h3>
                  <span className="chip">{c.status === "running" ? `${c.daysLeft} days left` : c.status === "passed" ? `passed ${-(c.daysLeft ?? 0)} days ago` : "not started"}</span>
                </div>
                {c.start && c.end && (
                  <div className="track" aria-hidden>
                    <motion.span className="fill" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1.1, ease: EXPO, delay: 0.3 }} />
                    <span className="today" style={{ left: `${pct}%` }} />
                    <span className="t0">{shortStamp(c.start)}</span>
                    <span className="t1">{shortStamp(c.end)}</span>
                  </div>
                )}
                <p>{c.plain}</p>
                {c.provisionIds.map((id) => {
                  const p = prov(id);
                  return (
                    <blockquote key={id} className="law">
                      “{p.quote}”<cite>{p.pinpoint}</cite>
                      {p.note && <small className="note">{p.note}</small>}
                    </blockquote>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>

      <section id="problems" className="sheet">
        <SheetHead id="problems" num={num("problems")} label="Problems and the law" />
        <p className="sub">Only problems an independent second look confirmed. Each citation is a curated provision, quoted exactly from the statute; Nexus chose which ones fit, from that problem&apos;s list only.</p>
        {r.issues.length === 0 && <p className="empty">No confirmed problems yet.</p>}
        {r.issues.map((i) => (
          <div key={i.condition} className="issue">
            <div className="issue-evidence">
              <h3>{CONDITION_LABEL[i.condition]}</h3>
              {i.noticedOn ? <p className="noticed">You reported it on {longDate(i.noticedOn)}</p> : <p className="noticed none">Not yet mentioned in a message to the landlord</p>}
              {findingsBy(i.findingIds).map((f) => (
                <FindingCard key={f.id} f={f} src={images[f.fileId]} onZoom={onZoom} />
              ))}
              {i.heatLog && <p className="heatref">Evidence: your heat log, {heatFails} reading{heatFails === 1 ? "" : "s"} below the minimum (section {num("heat")}).</p>}
            </div>
            <div className="issue-law">
              {i.provisions.map((p) => {
                const pr = prov(p.id);
                return (
                  <blockquote key={p.id} className="law">
                    “{pr.quote}”<cite>{pr.pinpoint}</cite>
                    {p.why && <span className="why">{p.why}</span>}
                    <span className={`by ${p.chosenBy}`}>{p.chosenBy === "model" ? "matched by Nexus" : p.chosenBy === "code" ? "applied by code" : "listed for this problem (Nexus chose none)"}</span>
                    {pr.note && <small className="note">{pr.note}</small>}
                  </blockquote>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      {r.messages.length > 0 && (
        <section id="thread" className="sheet">
          <SheetHead id="thread" num={num("thread")} label="Messages with your landlord" />
          <p className="sub">Transcribed from your screenshots. Dates come from the on-screen stamps, resolved in code, and a separate read of each screenshot must see the same stamp before a date can start a deadline.</p>
          <ol className="thread">
            {r.messages.map((m) => (
              <MessageRow key={m.id} m={m} facts={r.thread.filter((t) => t.messageId === m.id)} first={r.firstNotice?.messageId === m.id} />
            ))}
          </ol>
        </section>
      )}

      {r.heat.length > 0 && (
        <section id="heat" className="sheet">
          <SheetHead id="heat" num={num("heat")} label="Heat log" />
          <p className="sub">
            Each reading checked against N.Y.C. Admin. Code § 27-2029: 68°F from 6 a.m. to 10 p.m. when it is below 55°F outside; 62°F from 10 p.m. to 6 a.m. at any outdoor temperature. Outdoor temperatures: {r.weather ? `${r.weather.source}, ${r.weather.place}` : "unavailable"}.
          </p>
          <table className="heat">
            <thead>
              <tr>
                <th>When</th>
                <th>Inside</th>
                <th>Outside</th>
                <th className="bar-h">
                  Against the minimum
                  <span className="legend"><i className="lg-dot" /> inside <i className="lg-min" /> legal minimum · 50–75°F</span>
                </th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {r.heat.map((h, k) => {
                const lo = 50, hi = 75;
                const x = (v: number) => `${((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * 100}%`;
                return (
                  <tr key={k} className={h.verdict}>
                    <td>{shortStamp(h.reading.at)} <small>{h.period}</small></td>
                    <td className="num-c">{h.reading.indoorF}°F</td>
                    <td className="num-c">{h.reading.outdoorF != null ? `${Math.round(h.reading.outdoorF)}°F` : "—"}</td>
                    <td className="bar-c">
                      <span className="hbar" aria-hidden>
                        {h.minimumF != null && <span className="min" style={{ left: x(h.minimumF) }} />}
                        <span className="val" style={{ left: x(h.reading.indoorF) }} />
                      </span>
                    </td>
                    <td className="verdict" title={h.plain}>
                      {h.verdict === "below_minimum" ? `${(h.minimumF! - h.reading.indoorF).toFixed(0)}°F short` : h.verdict === "meets_minimum" ? (h.minimumF == null ? "rule not in force" : "meets minimum") : h.verdict === "depends_on_outdoor" ? "needs outdoor temp" : "out of season"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <section id="letter" className="sheet">
        <SheetHead id="letter" num={num("letter")} label="Repair letter" />
        <p className="sub">Drafted by Nexus from the facts above, then checked sentence by sentence: any citation, exhibit, date or quotation that is not in this case is removed and listed below. Read it, edit it, and send it in writing (keep a copy).</p>
        {r.letter ? (
          <>
            <div className="letter">
              <p className="from">
                {r.tenant.name}
                <br />
                {address}
              </p>
              <p>{longDate(r.asOf)}</p>
              <p>To: {r.landlord.name || "Landlord"}</p>
              <p className="re">Re: {r.letter.subject}</p>
              {r.letter.paragraphs.map((p, k) => (
                <p key={k}>{p}</p>
              ))}
              <p>Sincerely,</p>
              <p className="sig">{r.tenant.name}</p>
              <p className="encl">Enclosed: Exhibits {r.exhibits.map((e) => e.id).join(", ")} (see evidence log for SHA-256 fingerprints){r.heat.length ? " and heat log" : ""}.</p>
            </div>
            <div className="letter-actions no-print">
              <button type="button" className="cb-btn" onClick={() => navigator.clipboard.writeText(letterText).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); })}>
                {copied ? "Copied" : "Copy letter text"}
              </button>
              <button type="button" className="cb-btn cb-btn-ink" onClick={() => window.print()}>
                Print or save the case file as PDF
              </button>
            </div>
            {r.letter.removed.length > 0 && (
              <div className="removed">
                <h3>Removed by the checker</h3>
                {r.letter.removed.map((x, k) => (
                  <p key={k}><s>{x.sentence}</s> <span>It {x.reason}.</span></p>
                ))}
              </div>
            )}
          </>
        ) : (
          <p className="empty">No letter: there is no confirmed problem to write about yet.</p>
        )}
      </section>

      <section id="held" className="sheet">
        <SheetHead id="held" num={num("held")} label="Held for you" />
        <p className="sub">What the checks would not let through on their own. Nothing here is in the letter; look at each one yourself.</p>
        {disputed.length === 0 && r.rejected.length === 0 && <p className="empty">Nothing was held back in this case.</p>}
        {disputed.map((f) => (
          <div key={f.id} className="dispute">
            {images[f.fileId] && (
              <button type="button" className="zoomable" onClick={() => onZoom({ src: images[f.fileId], title: f.fileId, caption: `${CONDITION_LABEL[f.condition]}: ${f.observed}` })} aria-label={`View exhibit ${f.fileId} larger`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={images[f.fileId]} alt={`Exhibit ${f.fileId}`} />
              </button>
            )}
            <div>
              <h3>{CONDITION_LABEL[f.condition]} <Sticker id={f.fileId} small /></h3>
              <p><b>First look:</b> {f.observed}</p>
              <p><b>Second look:</b> {f.secondLook ?? "no answer"}</p>
              <p className="fine">The two looks disagree, so this is not cited. If you can see it, take a closer or better-lit photo and build the case again.</p>
            </div>
          </div>
        ))}
        {r.rejected.filter((x) => x.where !== "verify" && x.where !== "letter").length > 0 && (
          <ul className="rejected">
            {r.rejected.filter((x) => x.where !== "verify" && x.where !== "letter").map((x, k) => (
              <li key={k}>
                <span className="where">{WHERE_LABEL[x.where] ?? x.where}</span>
                <q>{x.claim}</q>
                <span>{x.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="evidence" className="sheet">
        <SheetHead id="evidence" num={num("evidence")} label="Evidence log" />
        <p className="sub">The SHA-256 fingerprint of each original file, computed before anything was resized or sent. If a file is ever questioned, the same file will produce the same fingerprint; any edit changes it.</p>
        <table className="evidence">
          <thead>
            <tr>
              <th>Exhibit</th>
              <th>File</th>
              <th>Date</th>
              <th>SHA-256</th>
            </tr>
          </thead>
          <tbody>
            {r.exhibits.map((e) => (
              <tr key={e.id}>
                <td>
                  {images[e.id] && (
                    <button type="button" className="zoomable" onClick={() => onZoom({ src: images[e.id], title: e.id, caption: `${e.name} · ${e.kind.replace(/_/g, " ")} · taken ${shortStamp(e.takenAt)} (from ${e.dateSource})` })} aria-label={`View exhibit ${e.id} larger`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={images[e.id]} alt="" />
                    </button>
                  )}
                  <Sticker id={e.id} small />
                </td>
                <td>
                  {e.name}
                  <small>{e.kind.replace(/_/g, " ")} · {(e.bytes / 1024).toFixed(0)} KB</small>
                </td>
                <td>
                  {shortStamp(e.takenAt)}
                  <small>from {e.dateSource}</small>
                </td>
                <td><code className="hash">{e.sha256}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section id="next" className="sheet">
        <SheetHead id="next" num={num("next")} label="Next steps" />
        <ol className="steps">
          <li><b>Send the letter in writing</b> and keep proof of the date: email, a text with the letter attached, or certified mail. A dated written notice is what starts the deadlines above.</li>
          <li><b>Ask for an inspection.</b> {pack.complaint.agency}: {pack.complaint.how} <a href={pack.complaint.url} target="_blank" rel="noreferrer">{pack.complaint.url.replace(/^https?:\/\//, "")}</a></li>
          <li><b>Keep adding evidence</b> with dates: new photos, every reply, and {r.pack === "nyc" ? "heat readings morning and night" : r.pack === "or" || r.pack === "tx" ? "receipts for any repair you arrange under the rules in this file" : "receipts for anything you pay to fix"}.</li>
          <li><b>Talk to a tenant union or legal aid</b> before withholding rent or repairing and deducting. Those remedies have conditions this file does not check.</li>
        </ol>
      </section>

      <section id="nexus" className="sheet ledger-sheet">
        <SheetHead id="nexus" num={num("nexus")} label="How this file was built" />
        <p className="sub">
          {r.summary.calls} calls to Fireworks Nexus with <code>model: &quot;auto&quot;</code>, routed to {Object.entries(r.summary.modelsServed).map(([m, n]) => `${m} (${n})`).join(", ") || "no model"}.{" "}
          {r.summary.recordedLive ? `Recorded live in ${(r.summary.recordedLive.wallMs / 1000).toFixed(1)} s` : `${(r.summary.wallMs / 1000).toFixed(1)} s`}
          {cost ? `, $${cost.toFixed(4)} in total` : ""}. {r.summary.failedCalls ? `${r.summary.failedCalls} failed.` : "None failed."}
        </p>
        <div className="ledger-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>#</th>
                <th>Step</th>
                <th>Served by</th>
                <th>Time</th>
                <th>Tokens</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {r.ledger.map((e) => (
                <tr key={e.id} className={e.status}>
                  <td>{e.id}</td>
                  <td>{e.label}{e.images ? <small> · {e.images} image</small> : null}</td>
                  <td><code>{e.servedModel ?? "—"}</code></td>
                  <td className="num-c">{e.ms.toLocaleString()} ms</td>
                  <td className="num-c">{e.promptTokens ?? "—"} → {e.completionTokens ?? "—"}</td>
                  <td>{e.status}{e.attempts > 1 ? ` ×${e.attempts}` : ""}{e.notes.length ? <small>{e.notes.join("; ")}</small> : null}{e.error ? <small>{e.error}</small> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <AnimatePresence>
        {zoom && <Lightbox key="zoom" src={zoom.src} title={zoom.title} caption={zoom.caption} onClose={closeZoom} />}
      </AnimatePresence>
    </article>
  );
}

/** The larger view of an exhibit: click the backdrop, the close button or press Escape to go back. */
function Lightbox({ src, title, caption, onClose }: { src: string; title: string; caption: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      back?.focus();
    };
  }, [onClose]);
  return (
    <motion.div
      className="lightbox no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Exhibit ${title}, larger view`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      transition={{ duration: 0.22 }}
      onClick={onClose}
    >
      <motion.figure className="lightbox-card" initial={{ opacity: 0, scale: 0.94, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.16 } }} transition={{ duration: 0.4, ease: EXPO }} onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={caption} />
        <figcaption>
          <b>Exhibit {title}</b>
          <span>{caption}</span>
        </figcaption>
      </motion.figure>
      <button ref={closeRef} type="button" className="lightbox-x" onClick={onClose} aria-label="Close the larger image">
        <X size={20} aria-hidden="true" />
      </button>
    </motion.div>
  );
}

function SheetHead({ id, label }: { id: string; num?: number; label: string }) {
  const Icon = SECTION_ICON[id] ?? FileText;
  return (
    <h2>
      <span className="s-ico"><Icon size={18} strokeWidth={2} aria-hidden="true" /></span>
      {label}
    </h2>
  );
}

function FindingCard({ f, src, onZoom }: { f: Finding; src?: string; onZoom: (z: { src: string; title: string; caption: string }) => void }) {
  return (
    <figure className="finding">
      <div className="finding-img">
        {src && (
          <button type="button" className="zoomable" onClick={() => onZoom({ src, title: f.fileId, caption: f.observed })} aria-label={`View exhibit ${f.fileId} larger`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`Exhibit ${f.fileId}: ${f.observed}`} />
          </button>
        )}
        <Sticker id={f.fileId} />
      </div>
      <figcaption>
        <p>{f.observed}</p>
        <p className="second">
          <Check ok={f.agreement === "agreed"} />
          <span><b>Second look:</b> {f.secondLook}</span>
        </p>
        <p className="meta">{f.severity}{f.where ? ` · ${f.where}` : ""}</p>
      </figcaption>
    </figure>
  );
}

function MessageRow({ m, facts, first }: { m: Message; facts: ThreadFact[]; first: boolean }) {
  return (
    <li className={`msg ${m.sender}`}>
      <div className="msg-meta">
        <span className="who">{m.sender === "tenant" ? "You" : m.sender === "landlord" ? "Landlord" : "Unknown"}</span>
        <span>{m.stamp ?? "no stamp"}</span>
        {m.date && <span className={`date ${m.dateAgreement}`}>{m.dateAgreement === "agreed" ? <Check ok /> : m.dateAgreement === "disputed" ? <Check ok={false} /> : null}{longDate(m.date)}</span>}
        <Sticker id={m.fileId} small />
      </div>
      <div className="bubble">
        <Highlight text={m.text} quotes={facts.map((f) => ({ q: f.quote, kind: f.kind }))} />
      </div>
      {(facts.length > 0 || first) && (
        <div className="facts-row">
          {first && <span className="fact first">First written notice: deadlines start here</span>}
          {facts.map((f, k) => (
            <span key={k} className={`fact ${f.kind}`}>
              {KIND_LABEL[f.kind]}
              {f.conditions.length ? `: ${f.conditions.map((c) => CONDITION_LABEL[c].toLowerCase()).join(", ")}` : ""}
            </span>
          ))}
        </div>
      )}
    </li>
  );
}
