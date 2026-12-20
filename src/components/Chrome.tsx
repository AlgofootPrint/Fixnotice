"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House } from "lucide-react";
import { Logo } from "./ui/fixnotice-kit";

/** The home route keeps its state (a finished case file, a running case) while the URL stays "/",
    so a link to "/" does nothing on its own. This event asks the page to return to its start. */
export const HOME_EVENT = "fixnotice:home";

export function Chrome({ current }: { current: "case" | "build" | "judges" }) {
  const pathname = usePathname();
  const onHome = (e: React.MouseEvent) => {
    if (pathname === "/") {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent(HOME_EVENT));
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    }
  };
  return (
    <header className="chrome no-print">
      <a className="skip" href="#main">Skip to content</a>
      <Link href="/" className="wordmark" aria-label="Fixnotice: home" onClick={onHome}>
        <Logo />
        Fixnotice
      </Link>
      <nav aria-label="Main">
        <Link href="/" className="nav-home" aria-label="Home" title="Home" aria-current={current === "case" ? "page" : undefined} onClick={onHome}>
          <House size={16} strokeWidth={2.2} aria-hidden="true" />
          <span className="max-sm:sr-only">Home</span>
        </Link>
        <Link href="/build" aria-current={current === "build" ? "page" : undefined}>Build your own</Link>
        <Link href="/judges" aria-current={current === "judges" ? "page" : undefined}>For judges</Link>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer no-print">
      <p>
        Fixnotice is not a law firm and this is not legal advice. Statute text: California Civil Code and Health &amp; Safety Code, New York Real Property Law, and the NYC Housing Maintenance Code, retrieved December 19, 2026; check the current text before relying on it.
      </p>
      <p>
        Sample cases are fictional; their photos are open-licence images from Wikimedia Commons or AI-generated illustrations (credits in <code>CREDITS.md</code>). Built on Fireworks Nexus. Source code: <a href="https://github.com/AlgofootPrint/Fixnotice" target="_blank" rel="noreferrer">github.com/AlgofootPrint/Fixnotice</a>.
      </p>
    </footer>
  );
}
