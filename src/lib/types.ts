import type { Clock, HeatCheck, HeatReading } from "./clocks";
import type { PackId } from "./law";
import type { Condition } from "./packs";

export type Task = "look" | "verify" | "dates" | "thread" | "law" | "letter";

/** One uploaded file as the browser prepared it. The original never leaves the browser; only `image` is sent. */
export interface EvidenceFile {
  id: string; // "E1", "E2", ... in upload order: these are the exhibit numbers
  name: string;
  sha256: string; // SHA-256 of the ORIGINAL file bytes, computed in the browser before any resizing
  bytes: number; // original size
  image: string; // data:image/jpeg;base64,... (downscaled copy sent to Nexus)
  takenAt: string | null; // local "YYYY-MM-DDTHH:MM"
  dateSource: "photo metadata" | "file date" | "entered by tenant" | "sample manifest" | "none";
}

export interface CaseInput {
  pack: PackId;
  asOf: string; // YYYY-MM-DD
  tenant: { name: string; address: string };
  landlord: { name: string };
  files: EvidenceFile[];
  heatLog: HeatReading[];
  sample?: string | null; // id of a bundled sample case
}

export type Severity = "minor" | "moderate" | "severe";
export type Agreement = "agreed" | "disputed" | "unchecked";

export interface Finding {
  id: string; // "F1"
  fileId: string;
  condition: Condition;
  observed: string; // what is visible, in one factual sentence (first look)
  where: string | null;
  severity: Severity;
  confidence: "high" | "medium" | "low";
  agreement: Agreement; // did an independent second look see the same thing?
  secondLook: string | null; // what the second look said it saw
}

export interface Message {
  id: string; // "M1"
  fileId: string;
  sender: "tenant" | "landlord" | "unknown";
  stamp: string | null; // timestamp as shown on screen, verbatim
  date: string | null; // YYYY-MM-DD resolved deterministically from `stamp`
  dateAgreement: Agreement; // did a second read of the screenshot see the same stamp?
  text: string;
}

export interface ThreadFact {
  messageId: string;
  kind: "notice" | "promise" | "refusal" | "blame" | "entry" | "other";
  conditions: Condition[];
  quote: string; // exact words from the message
}

export interface Issue {
  condition: Condition;
  findingIds: string[];
  exhibits: string[]; // file ids
  provisions: { id: string; why: string; chosenBy: "model" | "fallback" | "code" }[];
  heatLog?: boolean; // the evidence includes the heat log (NYC)
  noticedOn: string | null; // first notice that mentions this condition
}

export interface LetterOut {
  subject: string;
  paragraphs: string[];
  removed: { sentence: string; reason: string }[]; // sentences the checker took out
}

export interface RejectedClaim {
  where: Task;
  claim: string;
  reason: string;
}

export interface LedgerEntry {
  id: number;
  task: Task;
  label: string;
  requestedModel: string;
  servedModel: string | null;
  ms: number;
  promptTokens: number | null;
  completionTokens: number | null;
  reasoningTokens: number | null;
  costUsd: number | null;
  reasoning: string | null;
  images: number;
  notes: string[];
  status: "ok" | "retried" | "failed";
  attempts: number;
  error?: string;
}

export interface CaseResult {
  pack: PackId;
  asOf: string;
  tenant: CaseInput["tenant"];
  landlord: CaseInput["landlord"];
  exhibits: (Omit<EvidenceFile, "image"> & { kind: "defect" | "message_screenshot" | "document" | "other" })[];
  findings: Finding[];
  messages: Message[];
  thread: ThreadFact[];
  firstNotice: { date: string; messageId: string } | null;
  issues: Issue[];
  clocks: Clock[];
  heat: HeatCheck[];
  weather: { source: string; place: string } | null;
  letter: LetterOut | null;
  rejected: RejectedClaim[];
  warnings: string[];
  ledger: LedgerEntry[];
  summary: {
    mode: "live" | "replay";
    drill: string | null;
    wallMs: number;
    calls: number;
    failedCalls: number;
    modelsServed: Record<string, number>;
    recordedLive: { wallMs: number; calls: number; recoveredCalls: number; costUsd: number | null } | null;
  };
}

export type Stage = "look" | "verify" | "thread" | "law" | "clocks" | "letter" | "done";

export type CaseEvent =
  | { type: "stage"; stage: Stage; detail: string }
  | { type: "progress"; stage: Stage; done: number; total: number }
  | { type: "finding"; finding: Finding }
  | { type: "message"; message: Message }
  | { type: "ledger"; entry: LedgerEntry }
  | { type: "warning"; message: string }
  | { type: "result"; result: CaseResult }
  | { type: "error"; message: string };

export type { HeatReading };
