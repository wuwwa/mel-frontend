"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Logo from "./Logo";
import { navHome, navMenus, navStudio, site } from "@/lib/content";

/**
 * Fixed top nav — Swiss chrome (pass 5). The old floating pill clusters with
 * frosted glass were the last of the Giga-replica styling; the bar is now part
 * of the site's rule apparatus: flush to the top, its inner width EXACTLY the
 * content Container (max-w-1600 + the same gutters), links in the marker mono,
 * and — once scrolled — a quiet surface closed by a hairline rule, so the nav
 * reads as the page's topmost grid line. Behavior: light text over dark
 * sections via `data-nav-theme`, hover dropdowns (120ms grace) for entries
 * with `items`, plain links for entries with `href` (Engine, and the
 * top-level Studio slot), Escape/outside-click close, scroll-locked mobile
 * overlay.
 */
export default function Nav({ initialTheme = "dark" }: { initialTheme?: "dark" | "light" }) {
  const [theme, setTheme] = useState(initialTheme);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const menusRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<number | null>(null);

  const openMenu = (label: string) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setMenu(label);
  };
  const scheduleClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setMenu(null), 120);
  };
  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  };

  useEffect(() => {
    const update = () => {
      // Re-query every pass: Nav lives in the root layout and never remounts, so a
      // captured NodeList goes stale after any client-side navigation (detached nodes
      // report zero rects and the bar would stick on the first page's theme forever).
      // A scroll-rate querySelectorAll over a handful of sections is trivial.
      const sections = document.querySelectorAll<HTMLElement>("[data-nav-theme]");
      const probe = 40; // nav midline
      let current = initialTheme;
      for (const s of sections) {
        const r = s.getBoundingClientRect();
        if (r.top <= probe && r.bottom >= probe) current = s.dataset.navTheme as "dark" | "light";
      }
      setTheme(current);
      setScrolled(scrollY > 8);
    };
    update();
    addEventListener("scroll", update, { passive: true });
    return () => removeEventListener("scroll", update);
  }, [initialTheme]);

  // Lock background scroll while the full-screen mobile menu is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = prev; };
  }, [open]);

  // Close the dropdown on outside click / Escape.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!menusRef.current?.contains(e.target as Node)) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    addEventListener("pointerdown", onDown);
    addEventListener("keydown", onKey);
    return () => { removeEventListener("pointerdown", onDown); removeEventListener("keydown", onKey); };
  }, [menu]);

  // Close the mobile overlay on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  const fg = theme === "dark" ? "text-white" : "text-night";

  // Unscrolled: the bar floats transparent on the hero. Scrolled: it becomes the
  // page's top rule — a quiet surface closed by a hairline, matching the markers.
  const bar = !scrolled
    ? "border-b border-transparent bg-transparent"
    : theme === "dark"
      ? "border-b border-white/15 bg-black/55 backdrop-blur-[20px]"
      : "border-b border-black/10 bg-white/80 backdrop-blur-[20px]";

  const mono = "font-mono text-[12px] uppercase tracking-[0.12em]";

  // Nested menus (e.g. Voice) collapse behind the mobile burger; flat destinations
  // don't need hiding — they show inline in the bar at every width. Right now Voice is
  // commented out in content.ts, so `nested` is empty and NO burger renders: the mobile
  // bar is just Engine · Studio · Install, all one tap away. Uncomment Voice → the burger
  // returns automatically, holding only Voice. (User, 2026-07-15: a burger guarding three
  // flat links was ceremony around nothing.)
  const nested = navMenus.filter((m) => m.items);
  const hasNested = nested.length > 0;
  // THE BUNDLED BUILD HAS ONE PAGE — and since 2026-07-24 that page is the studio APP,
  // which draws its own top bar (brand · status · advanced). The site Nav renders nothing
  // there: a second header over a one-page app is chrome with no destinations (every other
  // nav target 404s inside the image — the old trimmed logo+Studio variant was still a
  // header pretending there was somewhere to go). NEXT_PUBLIC_MEL_BUNDLED is set only by
  // scripts/build-bundled.mjs; nothing changes for the public site.
  const bundled = process.env.NEXT_PUBLIC_MEL_BUNDLED === "1";
  if (bundled) return null;

  // Home leads, because it is the one destination you reach for when you are lost rather
  // than when you have decided something. Mobile only — see navHome.
  const flatLinks = bundled ? [{ label: navStudio.label, href: navStudio.href }] : [
    { label: navHome.label, href: navHome.href },
    ...navMenus.filter((m) => !m.items).map((m) => ({ label: m.label, href: m.href! })),
    { label: navStudio.label, href: navStudio.href },
    { label: site.signIn.label, href: site.signIn.href },
  ];

  return (
    <>
      <header className={`fixed inset-x-0 top-0 z-50 transition-[background-color,color,border-color] duration-300 ease-out ${fg} ${bar}`}>
        <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center px-4 sm:px-8 lg:px-16">
          {/* Mark-only below 810px (reclaims the wordmark's width so the mobile bar
              breathes); full lockup on desktop. Footer keeps the full lockup — that's
              why the toggle lives here, not in Logo.tsx. */}
          <Link href={bundled ? navStudio.href : "/"} className="flex items-center" aria-label={bundled ? `${site.name} studio` : `${site.name} home`}>
            <span className="min-[810px]:hidden"><Logo withWordmark={false} /></span>
            <span className="hidden min-[810px]:inline-flex"><Logo /></span>
          </Link>
          <nav aria-label="Main" ref={menusRef} onMouseEnter={cancelClose} onMouseLeave={scheduleClose} className="relative ml-10 hidden items-center gap-7 min-[810px]:flex">
            {!bundled && (
              <Link href={navHome.href} className={`${mono} -my-3 py-3 opacity-80 transition hover:opacity-100`}>{navHome.label}</Link>
            )}
            {(bundled ? [] : navMenus).map((m) => {
              if (!m.items) {
                return (
                  <Link key={m.label} href={m.href!} onMouseEnter={scheduleClose} className={`${mono} -my-3 py-3 opacity-80 transition hover:opacity-100`}>{m.label}</Link>
                );
              }
              const isOpen = menu === m.label;
              return (
                <button key={m.label} onClick={() => setMenu(isOpen ? null : m.label)} onMouseEnter={() => openMenu(m.label)} aria-expanded={isOpen}
                  className={`flex items-center gap-1.5 ${mono} opacity-80 transition hover:opacity-100`}>
                  {m.label}
                  <svg width="9" height="6" viewBox="0 0 9 6" fill="none" className={`opacity-45 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}><path d="M1 1l3.5 3.5L8 1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
                </button>
              );
            })}
            {/* Studio — its own top-level slot (a direct link, not a dropdown). */}
            <Link href={navStudio.href} className={`${mono} -my-3 py-3 opacity-80 transition hover:opacity-100`}>{navStudio.label}</Link>
            {menu && (
              <div className="group/menu menu-enter absolute left-0 top-full mt-3 w-[400px] divide-y divide-white/10 border border-white/12 bg-night p-2 text-white shadow-[0_24px_60px_-20px_rgba(0,0,0,.5)]">
                {(navMenus.find((m) => m.label === menu)?.items ?? []).map((item) => (
                  <Link key={item.title} href={item.href} onClick={() => setMenu(null)}
                    className="flex flex-col gap-1 px-4 py-5 transition-[background-color,opacity] duration-200 ease-out hover:bg-white/10 group-has-[a:hover]/menu:opacity-25 hover:opacity-100!">
                    <span className="text-[15px] font-medium">{item.title}</span>
                    <span className="mt-1 block text-[12.5px] leading-snug text-white/60">{item.desc}</span>
                  </Link>
                ))}
              </div>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-4">
            {/* Desktop: the one action sits at the far right ("Install" since 2026-08-01,
                "Request" before it — site.signIn.label, still pointing at /request).
                NO ACCENT COLOUR (owner, 2026-08-01: "keep the INSTALL font as white"). It
                carried `text-ember` for part of that day, to stop the bar's one ACTION from
                being the fourth identical word; the ember read as a badge on a bar that is
                otherwise one grid line of type. The distinction it was making survives without
                the hue: this link sits at FULL opacity while Home / Engine / Studio sit at 80,
                so it is the brightest word in the bar. Do not re-propose ember here.
                No literal `text-white` either — the colour is inherited from the header's `fg`,
                which flips to `text-night` over a light section. Hardcoding white would make
                the CTA the one invisible item on /studio's light bands.
                NOT a button: nav pass 5 tore out the floating pill clusters as the last of
                the Giga-replica styling and rebuilt this bar as the page's topmost grid line,
                which a bordered box breaks — and at h-14 a px-6 py-3 control fills two thirds
                of the bar. */}
            {!bundled && (
              <a href={site.signIn.href} className={`-my-3 hidden py-3 ${mono} transition hover:opacity-80 min-[810px]:block`}>{site.signIn.label}</a>
            )}

            {/* Mobile: the flat destinations shown inline (Engine · Studio · Install) —
                nothing hidden, everything one tap away. The burger appears only when a
                nested menu (Voice) is present to disclose. */}
            <nav aria-label="Primary" className="flex items-center gap-6 min-[810px]:hidden">
              {flatLinks.map((l) => {
                // The signIn link is the one action — FULL opacity against the others' 80, so
                // the row reads as quiet links plus one lit CTA instead of identical words.
                // It was ember here too until 2026-08-01; see the desktop note above for why
                // the accent came out and why the colour is inherited rather than `text-white`.
                const isCta = l.href === site.signIn.href;
                return (
                  <Link key={l.href} href={l.href}
                    className={`-my-3 py-3 ${mono} transition ${isCta ? "hover:opacity-80" : "opacity-80 hover:opacity-100"}`}>{l.label}</Link>
                );
              })}
              {hasNested && (
                <button onClick={() => setOpen(!open)} className="relative -mr-1 size-9" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} type="button">
                  <span className={`absolute left-2 right-2 h-0.5 bg-current transition ${open ? "top-4 rotate-45" : "top-3"}`} />
                  <span className={`absolute left-2 right-2 top-4 h-0.5 bg-current transition ${open ? "opacity-0" : ""}`} />
                  <span className={`absolute left-2 right-2 h-0.5 bg-current transition ${open ? "top-4 -rotate-45" : "top-5"}`} />
                </button>
              )}
            </nav>
          </div>
        </div>
      </header>
      {/* Mobile overlay — only reachable via the burger, which only exists when there's a
          nested menu (Voice) to disclose. Flat links never land here; they're inline above. */}
      {open && hasNested && (
        <nav aria-label="Mobile" className="fade-in fixed inset-x-0 bottom-0 top-0 z-40 overflow-auto bg-black pt-24 text-white min-[810px]:hidden">
          <div className="px-4 pb-10">
            {nested.map((m) => (
              <div key={m.label} className="border-t border-white/15 pb-8 pt-4">
                <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-white/55">{m.label}</p>
                <div className="mt-4">
                  {m.items!.map((i) => (
                    <Link key={i.title} href={i.href} onClick={() => setOpen(false)} className="flex h-10 items-center text-[16px]">
                      {i.mobileTitle ?? i.title}
                      {i.badge && <span className="ml-1.5 text-ember">({i.badge})</span>}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
