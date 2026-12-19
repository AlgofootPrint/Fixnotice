import Link from "next/link";

export function Chrome({ current }: { current: "case" | "judges" }) {
  return (
    <header className="chrome no-print">
      <a className="skip" href="#main">Skip to content</a>
      <Link href="/" className="wordmark" aria-label="Tenantable home">
        <svg viewBox="0 0 28 22" aria-hidden>
          <path d="M1.5 4.5h8l2.2 2.5h14.8v13.5H1.5z" fill="var(--manila)" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M6 12.5l3.2 3 6.8-6.5" fill="none" stroke="var(--red)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Tenantable
      </Link>
      <nav aria-label="Main">
        <Link href="/" aria-current={current === "case" ? "page" : undefined}>Build a case</Link>
        <Link href="/judges" aria-current={current === "judges" ? "page" : undefined}>How it works</Link>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer no-print">
      <p>
        Tenantable is not a law firm and this is not legal advice. Statute text: California Civil Code and Health &amp; Safety Code, New York Real Property Law, and the NYC Housing Maintenance Code, retrieved December 19, 2026; check the current text before relying on it.
      </p>
      <p>
        Sample cases are fictional; their photos are open-licence images from Wikimedia Commons (credits in <code>CREDITS.md</code>). Built on Fireworks Nexus.
      </p>
    </footer>
  );
}
