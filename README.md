# Fixnotice

**Your photos and texts, filed as a repair case.**

A renter with a leak, mold, mice or no heat usually already has the evidence: photos on their phone and a text thread where they asked for repairs. What they lack is that evidence in a form a landlord, a housing inspector or a court will take seriously. Fixnotice builds that form in about ten seconds:

- **An evidence log.** Each original file gets a SHA-256 fingerprint, computed in the browser before anything is resized or sent, and the source of each date is labelled.
- **Findings seen twice.** Every problem Nexus vision finds in a photo is checked by a second, independent call. When the two disagree, the finding is held back for the tenant to review and kept out of the letter.
- **The day notice was given.** Message screenshots are transcribed and the time stamps re-read. Notices, promises, refusals and blame are labelled, and each label is tied to the exact words in the message.
- **The law, quoted exactly.** 66 curated provisions (28 California, 13 New York City, 18 Oregon, 7 Texas) of housing law in four jurisdictions, each verified word for word against the statute text at a pinpoint citation. Nexus picks which ones fit each problem, but only from that problem's list.
- **Deadlines computed in code:**
  - California's 30-day reasonable-time presumption
  - California's 180-day protection from retaliation
  - California's 35-day post-inspection rule
  - New York's one-year retaliation presumption
  - the NYC heat rule (§ 27-2029), checked hour by hour against the real outdoor temperature
  - Oregon's 30-day written notice to remedy and 48-hour essential-service notice (ORS 90.360, 90.365)
  - Texas's seven-day reasonable-time presumption and six-month retaliation window (Tex. Prop. Code § 92.056, 92.331)
- **A repair letter that cites nothing it cannot back.** A code checker reads every sentence. Any citation, exhibit, date or quotation that is not in the case is removed, and the tenant sees what was removed.
- **A printable case file** (print to PDF), with next steps and where to file a complaint.

Not legal advice. Fixnotice organizes evidence and quotes the law. A tenant union, legal aid office or lawyer can tell you what to do with it.

![Fixnotice home: the green case folder](docs/screenshots/home.png)

*Home: a frosted case folder. Open it and the exhibits slide out.*

![The folder open, with four exhibit prints laid out](docs/screenshots/folder-open.png)

*The folder opens onto the exhibits of the Los Angeles sample; one click opens the recorded case.*

![The Los Angeles case file](docs/screenshots/case-file.png)

*The case file cover for the Los Angeles sample: four confirmed problems, first written notice on November 3 (read from the landlord-thread screenshot), nothing held back. The tabs below jump to deadlines, problems and the law, messages, letter, held for you, evidence log, next steps and how it was built.*

![Problems and the law: only findings a second look confirmed, each citation a curated provision](docs/screenshots/problems-and-law.png)

*Problems and the law: each problem was seen in the photo and confirmed by a second, independent call. Beside the photos sits the statute Nexus chose from that problem's curated list, quoted word for word with its pinpoint citation.*

![The repair letter, drafted by Nexus and checked sentence by sentence](docs/screenshots/letter.png)

*The repair letter: Nexus drafts it from the facts above, then a code checker removes any sentence whose citation, exhibit, date or quote is not in the case. What remains points back to the evidence and the law.*

## Try it

Live at **https://tryfixnotice.vercel.app** · Code: **https://github.com/AlgofootPrint/Fixnotice**. Or run it locally:

```bash
npm install
npm run dev            # http://localhost:3000
```

Three pages: **Home** (`/`) with the folder and the four recorded samples, **Build your own** (`/build`) for your own photos and screenshots, and **For judges** (`/judges`): how it works, the recorded results, the failure drills, limits, and a Try it yourself panel where you can drop in photos and run the live pipeline.

![For judges: how it works, and the Try it yourself panel](docs/screenshots/how-it-works.png)

**Open a sample case** replays a recorded live run, so no key is needed and the result is the same every time. There are four samples:

- **Los Angeles (California):** leak, mold, broken window and mice; seven images.
- **New York City:** no heat, mold and peeling paint; a 7-reading heat log and three images.
- **Portland (Oregon):** peeling ceiling, mold and mice; four images.
- **Houston (Texas):** ceiling mold, a broken window and a water-stained ceiling; the thread also reports no hot water, which stays a notice in the thread because no photo shows it; four images.

Los Angeles and New York City use open-licence photos from Wikimedia Commons; Portland and Houston use AI-generated illustrations. Both are labelled as such in the app and in CREDITS.md.

![The four recorded sample cases](docs/screenshots/samples.png)

A whole run as it prints: **[Los Angeles case file, PDF](docs/sample-la-case-file.pdf)** (14 pages: cover, deadlines, problems and the law, messages, the checked letter, evidence log with hashes, next steps and the Nexus call ledger). Every case file prints this way with the browser's Print → Save as PDF.

To run live, put a Fireworks API key in `.env` (see `.env.example`), or paste one into the page; a pasted key is sent with that request only and never stored. **Build your own** takes up to 12 photos and screenshots.

![Build your own](docs/screenshots/build-your-own.png)

```bash
npm run live -- la     # build a sample case live on Nexus and record it
npm run verify         # keyless: replay all four recordings, re-check everything, run every failure drill
npm test               # unit tests: statute corpus, pinpoints, clocks, heat rule, dates, letter checker
```

## How it works

| Step | Done by | What is checked |
| --- | --- | --- |
| Look | Nexus vision, one call per image, in parallel | Lists only visible problems, or transcribes a message screenshot word for word |
| Second look | Nexus vision, a separate call per finding | Asked cold whether the photo shows the problem; disagreement holds the finding back |
| Date check | Nexus vision, a separate call per screenshot | Re-reads the time stamps; only a date both reads agree on can start a deadline |
| Dates | Code | Resolves "Tue, Nov 3, 9:14 AM" or "Yesterday" against the screenshot's date; a model never picks a year |
| Thread | Nexus | Each quote must be in its message; a "notice" must come from the tenant |
| Law | Nexus, from a fixed list | Only the curated provisions offered for that problem are accepted |
| Clocks and heat rule | Code | Each clock names the provision it implements; heat readings are checked against Open-Meteo hourly temperatures |
| Letter | Nexus drafts, code checks | A sentence with a citation, exhibit, date or quote that is not in the case is removed and listed |

Every call goes to Fireworks Nexus with `model: "auto"`. Of the 60 recorded calls, Nexus routed 59 to `deepseek-v4p1-flash-1214-ultrafast` and one New York call to `glm-5p3`; each is logged in a ledger that the case file shows: served model, latency, tokens and retries. Extraction calls run with `reasoning_effort: "none"`. The client handles 429s and 5xx with backoff, falls back when JSON mode is refused, and recovers when reasoning exhausts the token budget.

### Failure drills

`npm run verify` and the **Failure drills** menu inject faults at the transport, below the pipeline. Each drill must be caught in the open:

| Drill | What is injected | What the case file does |
| --- | --- | --- |
| `second-look-disagrees` | The second look denies a finding | Holds the finding for the tenant, out of the letter |
| `misread-date` | A screenshot's date is re-read differently | Keeps that date out of every deadline |
| `invented-quote` | The thread step quotes words the landlord never wrote | Rejects the quote |
| `invented-law` | The law step cites a provision it was not offered | Ignores the provision |
| `letter-overreach` | The letter cites § 1950.5, Exhibit E99 and a 2019 date | The checker removes each sentence and lists why |
| `malformed-json` | A truncated reply | Retries, then flags that exhibit |
| `rate-limit` | 429 twice per call | Backs off and recovers |
| `nexus-down` | 503 on every call | Reports a complete failure honestly |
| `bad-key` | 401 | Stops without pointless retries |

### Results

The four samples, recorded live (`data/results/`):

| Case | Images | Findings confirmed | Messages | Problems | Nexus calls | Live time | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Los Angeles (CA) | 7 | 5/5 | 6 | 4 | 20 | 10.1 s | $0.008 |
| New York City | 3 + heat log | 2/3 (1 held) | 3 | 3 | 11 | 11.6 s | $0.005 |
| Portland (OR) | 4 | 4/4 | 5 | 3 | 14 | 8.2 s | $0.006 |
| Houston (TX) | 4 | 4/4 | 5 | 4 | 15 | 8.3 s | $0.006 |

`npm run verify` passes 80/80 checks:

- each replay is identical to its live run
- every exhibit hash matches the file on disk
- every thread quote appears in its message
- every citation is a curated provision of that jurisdiction, found at its pinpoint in the statute text
- every issue rests only on findings a second look confirmed
- every sentence of the final letter passes the checker again
- all 9 drills are caught on all four cases

## Limits

- **Four jurisdictions today:** California statewide law, New York City, Oregon statewide and Texas statewide. More states are coming soon: a state joins only after its statutes are checked word for word. The statute text in `data/law/` was retrieved on December 19–20, 2026, and the source of each section is recorded. Laws change.
- **Oregon has no mold-specific provision for rentals.** Interior mold on a wall or ceiling rests on the general repair duty in ORS 90.320(1)(h) and the weatherproofing duty in § 90.320(1)(a).
- **Texas has no itemised habitability list.** Most Texas conditions rest on one standard, that the condition materially affects the physical health or safety of an ordinary tenant (§ 92.052(a)(3)(A)); repair and deduct is available only in the situations listed in § 92.0561(d)(3).
- **Oregon has no statewide housing inspector.** Complaints go to city or county code enforcement.
- **Vision can be wrong.** That is why every finding needs a second look, and why disagreements are shown to the tenant rather than settled by a model.
- **A hash proves a file is unchanged since it was hashed.** It does not prove when the photo was taken, so each date is labelled with its source.
- **Heat checks use a city-level weather point** for New York City, never the tenant's address.
- **Privacy:**
  - Original files never leave the browser; only resized copies are sent to Fireworks for analysis.
  - The server stores nothing from a user's case.

## Project layout

```
src/lib/pipeline.ts   the case pipeline (look, second look, thread, law, clocks, letter)
src/lib/packs.ts      66 curated provisions, conditions and complaint routes per jurisdiction
src/lib/law.ts        pinpoint locator over the statute corpus
src/lib/clocks.ts     legal clocks and the NYC heat rule
src/lib/dates.ts      time-stamp resolution
src/lib/letter.ts     the letter checker
src/lib/nexus.ts      Nexus client: retries, JSON-mode fallback, reasoning recovery, ledger
src/lib/replay.ts     record/replay and failure drills
scripts/build-law.ts  builds data/law/*.json from the statute sources (CA, NYC, OR, TX)
src/components/CaseApp.tsx   home (folder + samples), Build your own page, running view
src/components/CaseFile.tsx  the case file: cover, deadlines, problems, messages, letter, ledger
src/components/ui/frosted-folder-lookbook.tsx  the opening folder on the home page
src/components/ui/fixnotice-kit.tsx           shared motion pieces, logo mark, mesh background
```

## Credits and build disclosure

- Built during the Fireworks Ultra-fast Buildathon (Dec 14–20, 2026). All code in this repository was written during the build week.
- Sample photos are open-licence images from Wikimedia Commons (Los Angeles, New York City) or AI-generated illustrations made with Higgsfield/Seedream (Portland, Houston), and the sample message screenshots are fictional; see [CREDITS.md](CREDITS.md).
- Statute text: California.Public.Law and NewYork.Public.Law mirrors, the NYC Housing Maintenance Code PDF, Oregon.Public.Law and Texas.Public.Law mirrors; official source links are recorded on every section in `data/law/`.
- Weather data: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).
- Libraries: Next.js and React (MIT), exifr (MIT), unpdf (MIT), Vitest (MIT), Tailwind CSS (MIT), motion (MIT), lucide-react (ISC).
- Fonts: Urbanist, Newsreader and JetBrains Mono (OFL), via `next/font`.
- The app's model calls run on Fireworks Nexus (Nexus Auto). The project was developed with an AI coding agent connected through Nexus, as the buildathon requires; design decisions, evaluation and the submission are the author's.

MIT licence.
