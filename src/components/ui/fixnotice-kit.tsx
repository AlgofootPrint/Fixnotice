"use client";
/* Fixnotice kit, adapted from Corbel's motion vocabulary: things arrive fast and settle long,
   figures count to their value, a pill travels between tabs, a segmented control slides its thumb. */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";

export const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
const BACK: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** The Fixnotice mark: a T whose stem carries a lit keyhole. Rounded tile, ink to teal. */
export function Logo({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#122a1c" />
          <stop offset="0.55" stopColor="#1f6b3f" />
          <stop offset="1" stopColor="#4cc27a" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9.5" fill={`url(#${id}g)`} />
      <path d="M11 9.8h11" stroke="#f3f7f8" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M11 9.8v12.4" stroke="#f3f7f8" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M11 16.2h7.2" stroke="#f3f7f8" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="11" cy="19.4" r="2.5" fill="#b9f5c6" />
      <circle cx="11" cy="19.4" r="0.9" fill="#0a2414" />
    </svg>
  );
}

export function Mesh() {
  return (
    <div className="mesh" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}

/** Wrap any client tree that uses motion, so the user's reduced-motion setting is honoured. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** A figure that counts to its value, through a formatter, from where it is. */
export function Count({ value, format, duration = 1.2, delay = 0, className }: { value: number; format: (n: number) => string; duration?: number; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (reduce) { mv.set(value); return; }
    const c = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] });
    return () => c.stop();
  }, [value, duration, delay, reduce, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

/** Equal-column segmented control: the thumb only ever moves on x. */
export function Segmented<T extends string>({ items, value, onChange, label, small = false, counts }: {
  items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; small?: boolean; counts?: Partial<Record<T, number>>;
}) {
  const i = Math.max(0, items.findIndex((x) => x.id === value));
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = (i + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length;
    const next = items[n];
    if (!next) return;
    onChange(next.id);
    (e.currentTarget.querySelectorAll("button")[n] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="group" aria-label={label} onKeyDown={onKey} className="cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]">
      <span className="pointer-events-none absolute inset-y-[3px] left-[3px]" style={{ width: `calc((100% - 6px) / ${items.length})` }} aria-hidden="true">
        <motion.span className="block h-full rounded-full bg-white shadow-[0_2px_8px_rgba(20,40,56,.14)]" initial={false} animate={{ x: `${i * 100}%` }} transition={{ duration: 0.5, ease: EXPO }} />
      </span>
      {items.map((it) => {
        const on = it.id === value;
        const n = counts?.[it.id];
        return (
          <button key={it.id} type="button" aria-pressed={on} onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors ${small ? "h-7 px-[11px] text-xs" : "h-8 px-3.5 text-[12.5px]"}`}>
            <span className={on ? "text-[var(--text)]" : "text-[var(--muted)]"}>{it.label}</span>
            {n !== undefined && <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-[18px] ${on ? "bg-[var(--primary-soft)] text-[var(--primary-ink)]" : "bg-[var(--well)] text-[var(--faint)]"}`}>{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Tabs with an ink pill whose two edges travel on their own: it stretches toward the new tab, never scales. */
export interface PillItem<T extends string> { id: T; label: string; count?: number }
export function PillTabs<T extends string>({ items, value, onSelect, label, variant = "ink" }: {
  items: PillItem<T>[]; value: T | null; onSelect: (v: T) => void; label: string; variant?: "ink" | "glass";
}) {
  const track = useRef<HTMLDivElement>(null);
  const l = useMotionValue(0);
  const r = useMotionValue(0);
  const t = useMotionValue(0);
  const b = useMotionValue(0);
  const op = useMotionValue(0);
  const clip = useTransform([l, r, t, b], ([a, c, d, e]) => `inset(${d}px ${c}px ${e}px ${a}px round 999px)`);
  const prev = useRef<[number, number] | null>(null);
  const reduce = useReducedMotion();
  const place = useCallback((animated: boolean) => {
    const box = track.current;
    if (!box) return;
    const el = value ? box.querySelector<HTMLElement>(`[data-tab="${value}"]`) : null;
    if (!el || !el.offsetWidth) { animate(op, 0, { duration: 0.2 }); prev.current = null; return; }
    const W = box.scrollWidth, H = box.offsetHeight;
    const L0 = el.offsetLeft, R0 = W - (el.offsetLeft + el.offsetWidth);
    t.set(el.offsetTop); b.set(H - (el.offsetTop + el.offsetHeight));
    const p = prev.current;
    prev.current = [L0, R0];
    if (!animated || reduce || !p) { l.set(L0); r.set(R0); animate(op, 1, { duration: p || !animated ? 0 : 0.25 }); return; }
    animate(op, 1, { duration: 0.2 });
    const right = L0 > p[0];
    animate(l, L0, { duration: right ? 0.55 : 0.36, ease: right ? IN_OUT : BACK });
    animate(r, R0, { duration: right ? 0.36 : 0.55, ease: right ? BACK : IN_OUT });
  }, [value, reduce, l, r, t, b, op]);
  useLayoutEffect(() => { place(true); }, [place]);
  useEffect(() => {
    const box = track.current;
    if (!box) return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    return () => ro.disconnect();
  }, [place]);
  const ink = variant === "ink";
  const row = (copy: boolean) =>
    items.map((it) => {
      const on = it.id === value;
      const inner = (
        <>
          {it.label}
          {it.count ? <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-4 ${copy ? (ink ? "bg-white/20" : "bg-[var(--well)]") : "bg-[var(--well)]"}`}>{it.count}</span> : null}
        </>
      );
      const cls = `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold ${ink ? "px-4 py-2.5 text-[13.5px]" : "px-[15px] py-2 text-[13.5px]"}`;
      return copy ? (
        <span key={it.id} className={cls}>{inner}</span>
      ) : (
        <button key={it.id} type="button" data-tab={it.id} aria-current={on ? "true" : undefined} onClick={() => onSelect(it.id)}
          className={`${cls} relative z-[1] transition-colors ${ink ? (on ? "" : "hover:bg-[var(--well)]") : on ? "" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>
          {inner}
        </button>
      );
    });
  return (
    <nav aria-label={label} className={`min-w-0 max-w-full overflow-x-auto rounded-full backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${ink ? "bg-[rgba(251,252,253,0.94)] shadow-[inset_0_0_0_1px_var(--rim),var(--shadow-lift)]" : "bg-[var(--glass)] shadow-[inset_0_0_0_1px_var(--rim),var(--shadow)]"}`}>
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {row(false)}
        <motion.span aria-hidden="true" className={`pointer-events-none absolute inset-0 z-[2] flex gap-0.5 p-1 ${ink ? "bg-[var(--pill)] text-[var(--on-pill)]" : "bg-[var(--glass-3)]"}`} style={{ clipPath: clip, opacity: op }}>
          {row(true)}
        </motion.span>
      </div>
    </nav>
  );
}

/** A card landing in reading order: up, a touch of scale, settle. */
export function Land({ i = 0, className = "", children, as = "section", label, id }: { i?: number; className?: string; children: ReactNode; as?: "section" | "div" | "article" | "li"; label?: string; id?: string }) {
  const Comp = as === "section" ? motion.section : as === "article" ? motion.article : as === "li" ? motion.li : motion.div;
  return (
    <Comp id={id} aria-label={label} className={className} initial={{ opacity: 0, y: 26, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.9, ease: EXPO, delay: 0.05 + i * 0.07 }}>
      {children}
    </Comp>
  );
}

/** A number that rolls like an odometer (used for the live counters). */
export function Odometer({ value }: { value: number }) {
  const s = Math.round(value).toLocaleString("en-US");
  return (
    <span className="inline-flex h-[1.3em] overflow-hidden leading-[1.3]" aria-hidden="true">
      {[...s].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={s.length - i} className="inline-block h-[1.3em] w-[.6em] overflow-hidden text-center">
            <motion.span className="flex flex-col" initial={false} animate={{ y: `${-Number(ch) * 1.3}em` }} transition={{ duration: 0.9, ease: EXPO }}>
              {"0123456789".split("").map((d) => <span key={d} className="h-[1.3em]">{d}</span>)}
            </motion.span>
          </span>
        ) : (
          <span key={`s${s.length - i}`}>{ch}</span>
        ),
      )}
    </span>
  );
}

/** Letters ride up out of a per-word mask. */
export function RiseTitle({ text }: { text: string }) {
  const words = text.split(" ");
  let n = 0;
  return (
    <h1 aria-label={text} className="text-[28px] font-[650] leading-[1.04] tracking-[-0.03em] lg:text-[clamp(28px,2.6vw,40px)]">
      {words.map((w, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="inline-block overflow-hidden pb-[.08em] align-top -mb-[.08em]">
            {[...w].map((c, ci) => {
              const d = n++ * 0.02;
              return (
                <motion.span key={ci} className="inline-block" initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ duration: 0.8, ease: EXPO, delay: d }}>
                  {c}
                </motion.span>
              );
            })}
          </span>
          {wi < words.length - 1 ? " " : null}
        </span>
      ))}
    </h1>
  );
}

export { AnimatePresence, motion, useReducedMotion, type CSSProperties };
