// Small shared pieces of the case-file look.

export function Sticker({ id, small }: { id: string; small?: boolean }) {
  return (
    <span className={`sticker${small ? " small" : ""}`} aria-label={`Exhibit ${id}`}>
      <span>Exhibit</span>
      <b>{id}</b>
    </span>
  );
}

export const longDate = (d: string | null | undefined) =>
  d ? new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "unknown date";

export const shortStamp = (at: string | null | undefined) => {
  if (!at) return "no date";
  const [d, t] = at.split("T");
  const day = new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  if (!t) return day;
  const [h, m] = t.split(":").map(Number);
  return `${day}, ${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export function Check({ ok }: { ok: boolean }) {
  return ok ? (
    <svg className="ico ok" viewBox="0 0 16 16" aria-hidden>
      <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg className="ico no" viewBox="0 0 16 16" aria-hidden>
      <path d="M8 3v6M8 12.2v.3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
