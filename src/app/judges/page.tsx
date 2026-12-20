import type { Metadata } from "next";
import { Chrome, Footer } from "@/components/Chrome";
import { Mesh } from "@/components/ui/tenantable-kit";
import { JudgeLab } from "@/components/JudgeLab";
import { PROVISIONS } from "@/lib/packs";
import { DRILLS } from "@/lib/replay";
import type { CaseResult } from "@/lib/types";
import la from "../../../data/results/la.result.json";
import nyc from "../../../data/results/nyc.result.json";
import pdx from "../../../data/results/pdx.result.json";
import hou from "../../../data/results/hou.result.json";

export const metadata: Metadata = { title: "How Tenantable works" };

const STEPS = [
  ["Look", "Nexus vision, one call per image, in parallel", "Classifies each image; lists only problems that are visible, or transcribes a message screenshot word for word."],
  ["Second look", "Nexus vision, a separate call per finding", "Asked cold whether the photo shows the claimed problem. Disagreement holds the finding back from the letter."],
  ["Date check", "Nexus vision, a separate call per screenshot", "Re-reads the on-screen time stamps. A date both reads agree on can start a deadline; any other cannot."],
  ["Dates", "Code", "Resolves stamps like “Tue, Nov 3, 9:14 AM” or “Yesterday” against the screenshot's date. A model never assigns a year."],
  ["Thread", "Nexus", "Labels notices, promises, refusals and blame. Every quote must appear in that message; a “notice” must come from the tenant."],
  ["Law", "Nexus, choosing from a fixed list", `Offered only the curated provisions for that problem (${PROVISIONS.length} in all, each verified word for word against the statute text at a pinpoint). Any other id is rejected.`],
  ["Clocks and heat rule", "Code", "California: 30-day reasonable-time presumption, 180-day retaliation window, 35-day inspection rule. New York City: one-year retaliation presumption, and § 27-2029 hour by hour against Open-Meteo outdoor temperatures. Oregon: 30-day notice to remedy, 48-hour essential-service notice, retaliation protection. Texas: seven-day reasonable-time presumption, six-month retaliation window."],
  ["Letter", "Nexus drafts, code checks", "Every sentence is checked: a citation, exhibit, date or quotation that is not in this case removes the sentence, and the removal is shown."],
] as const;

function Stat({ r, name }: { r: CaseResult; name: string }) {
  const live = r.summary.recordedLive ?? { wallMs: r.summary.wallMs, calls: r.summary.calls, costUsd: r.ledger.reduce((a, e) => a + (e.costUsd ?? 0), 0) };
  return (
    <tr>
      <td>{name}</td>
      <td className="num-c">{r.exhibits.length}</td>
      <td className="num-c">{r.findings.filter((f) => f.agreement === "agreed").length}/{r.findings.length}</td>
      <td className="num-c">{r.messages.length}</td>
      <td className="num-c">{r.issues.length}</td>
      <td className="num-c">{r.issues.reduce((a, i) => a + i.provisions.length, 0)}</td>
      <td className="num-c">{live.calls}</td>
      <td className="num-c">{(live.wallMs / 1000).toFixed(1)} s</td>
      <td className="num-c">{live.costUsd ? `$${live.costUsd.toFixed(4)}` : "—"}</td>
    </tr>
  );
}

export default function Judges() {
  const runs = [la, nyc, pdx, hou] as unknown as CaseResult[];
  const models = [...new Set(runs.flatMap((r) => r.ledger.map((e) => e.servedModel).filter(Boolean)))];
  return (
    <>
      <Chrome current="judges" />
      <main id="main" className="judges">
        <header className="j-head">
          <p className="kicker">How it works</p>
          <h1>Models look and write. Code decides what counts.</h1>
          <p className="lede">
            A renter with a leak, mold or no heat usually has the evidence already: photos on their phone and a text thread where they asked for repairs. What they do not have is that evidence in a form a landlord, an inspector or a housing court will take seriously. Tenantable builds that form, and every step that could be wrong is either checked by a second, independent call or done in code.
          </p>
        </header>

        <section className="sheet" id="try">
          <h2>Try it yourself</h2>
          <p className="sub">
            No screenshots of your own? Drop in photos of mold, a leak, a broken window or pests, and screenshots of your chat with the landlord, or click the example exhibits and example chats, then run it through the live pipeline on Fireworks Nexus. Nothing to install and no key needed. The case file below the run is the same one a tenant gets: two looks at every finding, law quoted from the curated list for the state you pick, deadlines in code, and a checked letter. Runs take about ten seconds.
          </p>
          <JudgeLab />
        </section>

        <section className="sheet">
          <h2>The pipeline</h2>
          <table className="steps-t">
            <thead>
              <tr><th>Step</th><th>Done by</th><th>What is checked</th></tr>
            </thead>
            <tbody>
              {STEPS.map(([a, b, c]) => (
                <tr key={a}><td><b>{a}</b></td><td>{b}</td><td>{c}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="sheet">
          <h2>The four recorded sample cases</h2>
          <p className="sub">Recorded live on Fireworks Nexus with <code>model: &quot;auto&quot;</code>; Nexus routed every call to {models.join(", ")}. Replays serve those exact replies, so the result is identical without a key. <code>npm run verify</code> replays all four, re-checks every hash, quote, citation and letter sentence independently, and runs every drill below.</p>
          <div className="ledger-wrap">
            <table className="ledger">
              <thead>
                <tr><th>Case</th><th>Images</th><th>Findings confirmed</th><th>Messages</th><th>Problems</th><th>Citations</th><th>Nexus calls</th><th>Live time</th><th>Cost</th></tr>
              </thead>
              <tbody>
                <Stat r={runs[0]} name="Los Angeles (CA)" />
                <Stat r={runs[1]} name="New York City (NYC)" />
                <Stat r={runs[2]} name="Portland (OR)" />
                <Stat r={runs[3]} name="Houston (TX)" />
              </tbody>
            </table>
          </div>
        </section>

        <section className="sheet">
          <h2>Failure drills</h2>
          <p className="sub">Each drill corrupts the Nexus traffic at the transport, below the pipeline, and the case file must catch it in the open. Pick one under “Failure drills” on the home page.</p>
          <dl className="drill-list">
            {Object.entries(DRILLS).map(([id, d]) => (
              <div key={id}><dt><code>{id}</code></dt><dd>{d}</dd></div>
            ))}
          </dl>
        </section>

        <section className="sheet">
          <h2>Limits, stated plainly</h2>
          <ul className="limits">
            <li><b>Not legal advice.</b> The file quotes the law and counts days; it does not tell anyone whether to withhold rent, repair and deduct, or sue.</li>
            <li><b>Four jurisdictions today: California, New York City, Oregon and Texas.</b> More states are coming soon; a state joins only after its statutes are checked word for word. The statute text was retrieved on December 19–20, 2026, and can change. Texas has no itemised habitability list, so most Texas conditions rest on one standard: that the condition materially affects the physical health or safety of an ordinary tenant.</li>
            <li><b>Vision can be wrong.</b> That is why every finding needs a second look, and why disagreements are shown rather than resolved by the model.</li>
            <li><b>A hash proves a file is unchanged since it was hashed,</b> not when the photo was taken. Each date is labelled with where it came from (photo metadata, file date, or typed in).</li>
            <li><b>Heat checks use a city-level weather point,</b> not the tenant&apos;s address, so outdoor temperatures are for New York City as a whole.</li>
            <li><b>The samples are fictional people.</b> Their photos are real open-licence images of housing damage from Wikimedia Commons, not of those homes; the message screenshots were made for the samples and are marked as such.</li>
          </ul>
        </section>
      </main>
      <Mesh />
      <Footer />
    </>
  );
}
