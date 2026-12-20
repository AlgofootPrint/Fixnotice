"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Every page change starts at the top of the new page (the hero on home, the heading on For judges and Build your own).
    The stylesheet asks for smooth scrolling, so the jump is forced with an instant scroll, once now and again after the
    new page has laid out, so the router's own restore cannot leave the view part-way down. */
export function ScrollToTop() {
  const pathname = usePathname();
  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const jump = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    jump();
    const raf = requestAnimationFrame(jump);
    const t1 = window.setTimeout(jump, 60);
    const t2 = window.setTimeout(jump, 220);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [pathname]);
  return null;
}
