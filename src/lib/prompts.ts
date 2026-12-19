// Every instruction Tenantable gives a model. Each prompt asks for facts the code can check,
// and none asks the model to write legal text of its own.
import { CONDITIONS, CONDITION_LABEL, type Condition } from "./packs";

export const LOOK_SYSTEM = `You help a tenant document the condition of their rented home. You are shown one image.
First decide what it is:
- "defect": a photo of the home itself (a room, wall, ceiling, window, fixture, appliance, thermostat or thermometer).
- "message_screenshot": a screenshot of text messages, a chat, or an email.
- "document": a letter, notice, lease page, receipt or similar paper.
- "other": anything else.

For "defect": list each housing problem you can SEE. Clear signs count: droppings, insect specks or insects mean pests; stains and drips mean a leak. Report only what is visible in the image. Do not guess causes, hidden damage, or anything outside the frame. If nothing is wrong, return an empty list.
- "condition": one of ${JSON.stringify(CONDITIONS)}.
- "observed": one factual sentence describing what is visible (colours, extent, location in the frame). No legal words, no speculation.
- "where": the room or surface if it can be seen (e.g. "bathroom ceiling"), otherwise null.
- "severity": "minor", "moderate" or "severe", judged only from what is visible.
- "confidence": "high", "medium" or "low".
- "reading": if a thermometer or thermostat display is legible, the number and unit exactly as shown (e.g. "58°F"); otherwise null.

For "message_screenshot": transcribe every message, top to bottom.
- "sender": "tenant" for messages sent by the phone's owner (usually right-hand or coloured bubbles), "landlord" for the other party, "unknown" if you cannot tell.
- "stamp": the date or time stamp shown for that message (the nearest one above it), copied exactly as written, or null.
- "text": the message, copied exactly, character for character.

Return only JSON:
{"kind":"defect"|"message_screenshot"|"document"|"other","findings":[{"condition":string,"observed":string,"where":string|null,"severity":string,"confidence":string,"reading":string|null}],"messages":[{"sender":string,"stamp":string|null,"text":string}]}`;

export const lookUser = (hint: string) => `${hint}\nImage:`;

export const VERIFY_SYSTEM = `You check a claim about a photo of a rented home. Look at the photo yourself and decide whether it clearly shows the claimed problem.
Clear physical signs of the problem count as showing it: droppings, gnaw marks or nests show rodents; water stains or drips show a leak; a cold radiator cannot be seen, but a thermometer reading can.
Answer "yes" only if the problem or its clear signs are plainly visible. Answer "no" if the photo does not show it. Answer "unsure" if the photo is too unclear to tell.
Return only JSON: {"visible":"yes"|"no"|"unsure","what":"one sentence: what you see that decides it"}`;

export const verifyUser = (condition: Condition, where: string | null) =>
  `Claim: this photo shows "${CONDITION_LABEL[condition].toLowerCase()}"${where ? ` (at: ${where})` : ""}.\nPhoto:`;

export const DATES_SYSTEM = `You read date and time stamps in a screenshot of messages. List every date or time stamp that is visible, top to bottom, copied exactly as written (for example "Tue, Nov 3, 9:14 AM" or "11/20/26"). Do not list dates that appear inside message text.
Return only JSON: {"stamps":[string]}`;

export const THREAD_SYSTEM = `You read a tenant's message thread with their landlord and label what each message does.
For each message that matters, return a fact:
- "notice": the tenant tells the landlord about a problem in the home.
- "promise": the landlord says they will fix something, send someone, or gives a date.
- "refusal": the landlord says they will not fix it.
- "blame": the landlord says the tenant caused the problem.
- "entry": the landlord asks for or schedules access to the home.
- "other": anything else worth noting (skip small talk).
"conditions": which conditions the message is about, using only these ids: ${JSON.stringify(CONDITIONS)} (may be empty).
"quote": the exact words from that message that show it, copied character for character (at most 30 words).
Return only JSON: {"facts":[{"messageId":string,"kind":string,"conditions":[string],"quote":string}]}`;

export const threadUser = (messages: { id: string; sender: string; date: string | null; text: string }[], conditions: Condition[]) =>
  `Conditions already seen in the photos: ${JSON.stringify(conditions)}\nMessages:\n${JSON.stringify(messages, null, 1)}`;

export const LAW_SYSTEM = `You match a documented housing problem to the law. You are given what the tenant's photos show and a short list of statute provisions, each with an id and its exact text.
Choose only the provisions whose words actually cover what the photos show. For each, explain the fit in one plain sentence (at most 25 words) that a tenant can understand, linking what is visible to the provision's words.
Do not choose a provision just because it is general. Do not invent provisions: use only the ids given.
Return only JSON: {"chosen":[{"id":string,"why":string}]}`;

export const lawUser = (label: string, observed: string[], candidates: { id: string; cite: string; text: string; note?: string }[]) =>
  `Problem: ${label}\nWhat the photos show:\n${observed.map((o) => `- ${o}`).join("\n")}\nProvisions:\n${JSON.stringify(candidates, null, 1)}`;

export const LETTER_SYSTEM = `You write a repair-demand letter from a tenant to their landlord, using ONLY the facts given.
Rules:
- First person, from the tenant. Firm, polite and factual. Plain English, short paragraphs (4 to 7 paragraphs). No signature block, no addresses, no date line: those are added separately.
- Describe each problem briefly and refer to the photos as exhibits exactly as given (e.g. "Exhibit E3").
- Cite only the citations given, written exactly as given (e.g. "Cal. Civ. Code § 1941.1(a)(4)"). You may quote a provision's text only exactly as given.
- Mention only dates that appear in the facts, written like "November 3, 2026".
- Recall the tenant's earlier notice and any landlord promises from the facts.
- Ask for repairs to begin by the response date given, and ask for a written reply.
- Do not threaten, do not claim anything is illegal beyond what the cited provisions say, do not mention rent withholding or lawsuits, and do not give legal advice.
Return only JSON: {"subject":string,"paragraphs":[string]}`;
