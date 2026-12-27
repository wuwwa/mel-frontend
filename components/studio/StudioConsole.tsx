"use client";

import { useEffect, useRef } from "react";
import { studio, asset } from "@/lib/content";

const c = studio.console;

/** Fill "{name}" slots in a content string. Copy stays in content.ts; only values come from here. */
const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_m, k) => String(v[k] ?? ""));

/**
 * The Mel Studio console — a self-contained synthesis instrument wired to the real
 * voice backend (docs/MEL-STUDIO.md in the Iris repo is the binding contract; the
 * canonical API reference is docs/AGENT-API.md). Ported from the standalone
 * glass-console prototype; the imperative DOM logic runs once inside a useEffect scoped
 * to this component's root, so React just mounts the frosted shell and lets the widget
 * manage its own subtree. Everything is namespaced under `.mel-studio`.
 *
 * TWO MODES, decided by one health probe at mount:
 *  - live — `GET {backend}/api/v1/health` answers: Generate does a real
 *    `POST /api/v1/say` (URL mode, so the meta JSON survives), fetches the WAV, decodes
 *    it, and the take rows carry her actual waveform, duration, seed, and bytes
 *    (Download = the real file). Generation is NOT real-time (~1 min for a short line,
 *    1–5 min long) — the Working state shows honest elapsed · ~estimate, the client
 *    timeout is 600 s, and exactly one request is ever in flight (the server serializes
 *    behind one lock anyway).
 *  - demo — the probe fails (no reachable engine): the original WebAudio-tone stub,
 *    plus the off-state whisper (owner-approved 2026-07-18): the rail's brand mark sits
 *    gray (the power light), and one mono line under the transport reads
 *    "No engine is connected. This audio is a placeholder."
 *    When the API target is LOCAL the page keeps listening
 *    (10 s re-probe) and self-links the moment the engine answers — line clears, mark
 *    warms, takes go real. A non-local target (the deployed page) keeps the original
 *    one-probe silence: a dead poll from a deployed HTTPS page is pure console noise.
 *  - setup — health answers with voice_installed:false (the voiceless BYO build): the
 *    console collapses to the voice panel until a clip is installed, then un-collapses.
 *
 * Design law (MEL-STUDIO.md, binding): the default surface is text, mood, Generate,
 * takes — nothing else; every generate silently uses the draft profile (tries:1,
 * verify on). ONE Advanced toggle exposes the curated set — quality draft/polish
 * (tries), seed pin (seed), text-check (verify), word timings (timestamps → read-along),
 * breaths (opt-in per the 2026-07-13 verdict), and "use my voice" (POST/DELETE
 * /api/v1/voice — ONE panel, never a wizard; all 8 moods re-anchor to the uploaded
 * identity at once). The identity/QA plumbing (min_sim, sim_reroll, xfade_ms,
 * consistency, pitch_align) is NEVER exposed. The pace stepper was dropped: no
 * identity-safe time-stretch exists, and playbackRate would shift pitch.
 *
 * Own dark theme, isolated from the site's nav-theme system.
 */
export function StudioConsole() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let API = c.backend;   // mutable: the loopback port-scan may rebind it (site build only)
    // is the API target this machine? (drives the quiet demo re-probe: a local engine may
    // simply not be running yet; a remote/deployed target will never appear mid-session)
    const LOCAL_API = (() => {
      try {
        const h = new URL(API || "/", window.location.href).hostname;
        return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
      } catch { return false; }
    })();
    // Port scan is for the SITE build only (an absolute loopback target): the installer runs
    // the container on the first free of 8080–8083, so the engine may sit on a sibling port.
    // Same-origin ("") never scans — the server that served this page IS the engine.
    const SCAN = LOCAL_API && !!API;

    type Mood = { key: string; label: string; accent: string; arousal: number; lean: number };
    const MOODS: Mood[] = [
      { key: "warm", label: "Warm", accent: "#e8963c", arousal: 0.45, lean: -1.0 },
      { key: "supportive", label: "Supportive", accent: "#7bbf5a", arousal: 0.66, lean: -1.0 },
      { key: "excited", label: "Excited", accent: "#ff7a59", arousal: 0.95, lean: 0.0 },
      { key: "soothing", label: "Soothing", accent: "#6f9fe0", arousal: 0.15, lean: -1.0 },
      { key: "curious", label: "Curious", accent: "#48b0c0", arousal: 0.58, lean: 1.0 },
      { key: "playful", label: "Playful", accent: "#e07ab0", arousal: 0.82, lean: 1.0 },
      { key: "earnest", label: "Earnest", accent: "#8f7ae0", arousal: 0.32, lean: 1.0 },
      { key: "tender", label: "Tender", accent: "#7585a0", arousal: 0.05, lean: 0.0 },
    ];
    const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
    const nearestMood = (a: number, l: number) =>
      MOODS.map((m) => { const da = m.arousal - a, dl = m.lean - l; return { m, d: da * da * 1.1 + dl * dl * 0.5 }; })
        .sort((x, y) => x.d - y.d)[0].m;

    type Word = { word: string; start: number; end: number };
    type Take = {
      id: number; n: number; text: string; energy: number; lean: number; mood: string;
      seed: string; dur: number;
      // live-take payload (absent on demo takes → the row falls back to the stub wave/tone)
      persona?: string; wav?: ArrayBuffer; buffer?: AudioBuffer; peaks?: Float32Array;
      suspect?: boolean; words?: Word[]; _to?: number;
      // the seeded sample: real audio that predates this session. Regenerate is withheld on
      // it, because re-rolling a recording you did not make here can only produce a tone.
      sample?: boolean;
    };
    type SayMeta = { seed?: number | null; verify_failed?: number };
    type SayResponse = {
      ok?: boolean; url?: string; persona?: string; seconds?: number;
      error?: string; detail?: string; code?: string; meta?: SayMeta; words?: Word[];
    };
    type Mode = "probing" | "demo" | "warming" | "live" | "offline" | "setup";

    const S: { energy: number; lean: number; playing: number | null } =
      { energy: 0.3, lean: -0.3, playing: null };
    // the Advanced drawer's state — the design-law curated set, nothing more
    const A = { polish: false, seed: null as number | null, verify: true, timings: false, breaths: 0 };
    let mode: Mode = "probing";
    let busy = false;
    let advOpen = false;
    let seq = 0;
    let takes: Take[] = [];
    let alive = true;   // flips false on unmount; gates every deferred callback
    let genTimer = 0;   // the pending DEMO generate/regen shot
    let pollT = 0;      // health re-poll
    let tickT = 0;      // the Working elapsed ticker
    let reqCtl: AbortController | null = null;  // the one in-flight live request
    const PAD_PAD = 7;
    const MAX_TAKES = 12;
    const SAMPLE_ID = -1;   // outside `seq`'s range (see seedSample) so the sample never numbers itself
    // 40 s of any sane codec is far under this; it exists to reject the 200 MB video someone
    // picks by accident before it is read into memory, not to police format.
    const MAX_CLIP_BYTES = 80 * 1024 * 1024;

    // scope every lookup to THIS component's subtree (no global IDs)
    const $ = (name: string) => root.querySelector<HTMLElement>(`[data-el="${name}"]`)!;
    const say = $("say") as HTMLTextAreaElement, cc = $("cc");
    const vEn = $("v-en"), vLn = $("v-ln"), mdSw = $("md-sw");
    const pad = $("pad"), padDot = $("pad-dot");
    const md = $("md") as HTMLSelectElement;
    const gen = $("gen") as HTMLButtonElement, genT = $("gen-t"), durEl = $("dur");
    const takesEl = $("takes"), live = $("live"); // live = sr-only polite announcer
    const errEl = $("err"), ra = $("ra");
    // ONE PATH FOR EVERY FAILURE (2026-07-26, owner: "any type of error should be error
    // checked or have an error notification"). Failures used to be written straight to
    // errEl.textContent from six places, which meant each one chose for itself whether to
    // announce, and a validation that simply returned early — the empty-text case — announced
    // nothing at all. `fail` is now the only way a message reaches that band: it paints, it
    // re-runs the entrance animation so a second failure is visibly a NEW one rather than
    // text quietly swapping under the button, and it pushes the same words to the polite live
    // region so a screen reader hears what everyone else reads.
    const fail = (msg: string) => {
      errEl.textContent = msg;
      if (msg) {
        // restart the CSS entrance: without this, replacing text in an already-visible band
        // is silent motion-wise and reads as if nothing happened.
        errEl.style.animation = "none"; void errEl.offsetWidth; errEl.style.animation = "";
        live.textContent = msg;
      }
    };
    const advt = $("advt") as HTMLButtonElement, advEl = $("adv");
    // The drawer's animating wrapper. `.adv` itself keeps its class, id and data-el so
    // setDead's `.adv` lookup and every [data-mode] rule still hit the same element; only
    // the OPEN/CLOSED mechanism moved out to the parent. See setAdv.
    const advWrap = $("adv-wrap");
    // 0fr → 1fr on a grid row: the one way to transition to auto height without measuring.
    // `hidden` could not animate at all (display:none is not interpolable), so the card used
    // to grow ~100px in a single frame — the tell of markup being toggled rather than an
    // instrument opening. `inert` replaces what `hidden` was doing for focus, and is NOT
    // paired with aria-hidden: a closed drawer should be unreachable, not unspeakable.
    const setAdv = (open: boolean) => {
      advOpen = open;
      advWrap.dataset.open = String(open);
      if (open) advWrap.removeAttribute("inert");
      else advWrap.setAttribute("inert", "");
      advt.setAttribute("aria-expanded", String(open));
    };
    const qD = $("q-draft") as HTMLButtonElement, qP = $("q-polish") as HTMLButtonElement;
    const seedIn = $("seed") as HTMLInputElement;
    const verT = $("verify") as HTMLButtonElement, timT = $("timings") as HTMLButtonElement;
    const brDn = $("br-dn") as HTMLButtonElement, brUp = $("br-up") as HTMLButtonElement, brN = $("br-n");
    const vp = $("vp"), vOpenB = $("v-open") as HTMLButtonElement, vState = $("v-state");
    const vRestore = $("v-restore") as HTMLButtonElement;
    const vFileB = $("v-file") as HTMLButtonElement, vRecB = $("v-rec") as HTMLButtonElement;
    const vIn = $("v-in") as HTMLInputElement, vClip = $("v-clip"), vName = $("v-name");
    const vAud = $("v-aud") as HTMLButtonElement, vClear = $("v-clear") as HTMLButtonElement;
    const vTr = $("v-tr") as HTMLTextAreaElement, vUp = $("v-up") as HTMLButtonElement, vErr = $("v-err");
    const vWarm = $("v-warm"), vNote = $("v-note");

    // idempotent under StrictMode/Fast Refresh remounts (the effect re-runs on the same DOM)
    md.replaceChildren();
    MOODS.forEach((m) => { const o = document.createElement("option"); o.value = m.key; o.textContent = m.label; md.appendChild(o); });

    const fmt = (n: number) => n.toFixed(2);
    function refl() {
      vEn.textContent = fmt(S.energy);
      vLn.textContent = fmt(S.lean);
      const nm = nearestMood(S.energy, S.lean);
      md.value = nm.key;
      mdSw.style.background = nm.accent;
      padDot.style.left = (PAD_PAD + ((S.lean + 1) / 2) * (100 - 2 * PAD_PAD)) + "%";
      padDot.style.top = (PAD_PAD + (1 - S.energy) * (100 - 2 * PAD_PAD)) + "%";
      padDot.style.background = "color-mix(in oklab, var(--txt) 78%, " + nm.accent + ")";
      pad.setAttribute("aria-valuenow", String(Math.round(S.energy * 100))); // slider role requires a now-value
      pad.setAttribute("aria-valuetext", fill(c.a11y.padValue, { e: fmt(S.energy), lean: fmt(S.lean) }));
      // the meter's resting shape is a readout of this state, so it repaints with the rest
      // of the row (see restAt). Safe against the TDZ: every refl() call site — the pad's
      // pointer/key handlers, the mood select, and the one synchronous call at the end of
      // the effect — runs after `kickMeter` is initialised.
      kickMeter();
    }

    function padSet(clientX: number, clientY: number) {
      const r = pad.getBoundingClientRect();
      const x = clamp((clientX - r.left) / r.width, 0, 1);
      const y = clamp((clientY - r.top) / r.height, 0, 1);
      S.lean = clamp(x * 2 - 1, -1, 1);
      S.energy = clamp(1 - y, 0, 1);
      refl();
    }
    let padDrag = false;
    const onPadDown = (e: PointerEvent) => { pad.setPointerCapture(e.pointerId); padDrag = true; pad.classList.add("grab"); padSet(e.clientX, e.clientY); };
    const onPadMove = (e: PointerEvent) => { if (padDrag) padSet(e.clientX, e.clientY); };
    const onPadUp = () => { padDrag = false; pad.classList.remove("grab"); };
    const onPadKey = (e: KeyboardEvent) => {
      const s = 0.05;
      if (e.key === "ArrowUp") S.energy = clamp(S.energy + s, 0, 1);
      else if (e.key === "ArrowDown") S.energy = clamp(S.energy - s, 0, 1);
      else if (e.key === "ArrowLeft") S.lean = clamp(S.lean - s * 2, -1, 1);
      else if (e.key === "ArrowRight") S.lean = clamp(S.lean + s * 2, -1, 1);
      else return;
      e.preventDefault(); refl();
    };
    pad.addEventListener("pointerdown", onPadDown);
    pad.addEventListener("pointermove", onPadMove);
    pad.addEventListener("pointerup", onPadUp);
    pad.addEventListener("pointercancel", onPadUp);
    pad.addEventListener("keydown", onPadKey);

    const onMood = () => { const m = MOODS.find((x) => x.key === md.value); if (!m) return; S.energy = m.arousal; S.lean = m.lean; refl(); };
    md.addEventListener("change", onMood);
    const onSayInput = () => { cc.textContent = String(say.value.length); };
    say.addEventListener("input", onSayInput);

    // ── mode. NO status chip (owner verdict 2026-07-18) — the transport IS the status:
    // Generate reads Warming while the model loads, Working while a take is in the booth,
    // and plain Generate when the instrument is simply ready. Demo gets no label either
    // (the page's dateline framing carries "preview"); a lost link speaks via the error line.
    // DEMO CANNOT GENERATE (2026-07-26, owner: "when someone presses the generate button with
    // no engine connected ... it should provide an error"). It could until today: the press
    // ran the WebAudio stub, so a visitor with no engine heard a tone come back and had every
    // reason to think the site had just synthesised it. The console was demonstrating a
    // capability it did not have on that machine. Now demo joins setup/warming/offline in
    // blockedReason and the press says what is coming and what works today.
    // The rack is NOT empty as a result: the seeded sample take is real audio and still plays,
    // so the output half of the instrument still demonstrates itself. What is gone is the
    // pretend take. `generateDemo` and its envelope stay in the file, unreached from here, for
    // whoever decides the stub should come back for a local-only build.
    const canGen = () => mode === "live";
    // ERROR-BASED, NOT DISABLED (2026-07-26, owner: "we should move to an error-based system.
    // If the user clicks generate and there's no voice, then give that error to the user.
    // That should be the way."). Generate used to sit aria-disabled in every state that
    // cannot produce a take, which told the visitor that something was wrong but never what:
    // a dimmed button is a dead end, and on the BYO front door it was the dead end a
    // recipient hit first. The button is live in every state except while a take is actually
    // in the booth; press it when the console cannot answer and it says why, in the same
    // notice band every other failure uses.
    const blockedReason = (): string =>
      mode === "setup" ? c.error.noVoice
      : mode === "demo" ? c.error.noEngine
      : mode === "warming" ? c.error.warmingUp
      : mode === "offline" ? c.error.engineDown
      : c.error.connecting;   // probing — one health check, gone in well under a second
    function paintTransport() {
      // busy is the ONLY thing that disables it now; every other state answers with a reason
      gen.setAttribute("aria-disabled", String(busy));
      const spin = busy || mode === "warming";
      const svg = gen.querySelector("svg"); if (svg) svg.outerHTML = spin ? SPINNER : SPARKLE;
      genT.textContent = busy ? c.status.working : mode === "warming" ? c.status.warming : c.status.generate;
    }
    // Whatever a mode greys out must also stop working — but it must stay READABLE. A
    // greyed region is switched off, not deleted: the whole point of dimming the drawer
    // instead of hiding it is that a visitor still learns the studio has quality, seed,
    // text-check, timings, breaths and a voice swap. `inert` used to do this job and did it
    // wrong: it drops the entire subtree out of the accessibility tree, so a screen-reader
    // user opened ADVANCED (aria-expanded="true") onto nothing at all.
    // The replacement is three parts, and all three are needed:
    //   aria-disabled  — the control keeps its name and its place, and announces that it
    //                    cannot be used. NOT the `disabled` attribute: that drops focus to
    //                    <body> if the mode flips while a control is focused.
    //   tabindex="-1"  — out of the tab order. A tab stop that cannot act is worse than none.
    //   [data-dead]    — the CSS hook for pointer-events: none (studio-console.css).
    // Belt and braces for the one hole left (a screen reader's virtual cursor can still
    // activate an aria-disabled control): onDeadEvent below swallows it at the root.
    const DIMMABLE = [".io", ".rack", ".transport", ".adv"];
    const deadIn = (m: Mode): string[] =>
      // SETUP IS NO LONGER DEAD (2026-07-26). It used to grey .io/.rack/.transport so a
      // voiceless build showed "the studio as a preview of itself". That was the right
      // instinct — show the instrument — implemented as a dead end: the transport was
      // pointer-events:none, so pressing Generate did nothing at all and the recipient was
      // left to infer why from a dimmed button. Under the error-based rule the studio is
      // fully operable and Generate answers with the reason (see blockedReason), which shows
      // MORE of the instrument than dimming it did, and tells the visitor what to do next.
      m === "demo" ? [".adv"]   // no engine: nothing in the drawer can reach one
      : [];
    const DEAD_CTRL = "button, input, select, textarea, [tabindex]";
    function setDead(el: HTMLElement, dead: boolean) {
      if ((el.dataset.dead === "true") === dead) return;   // idempotent: no attribute churn
      el.dataset.dead = String(dead);
      // `inert` used to move focus out for free. Without this, a region can die under a
      // focused control and leave the caret parked on something that no longer responds.
      if (dead && el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur?.();
      el.querySelectorAll<HTMLElement>(DEAD_CTRL).forEach((n) => {
        if (dead) {
          // remember what the control said before, so reviving it says that again
          n.dataset.deadTab = n.getAttribute("tabindex") ?? "";
          n.dataset.deadAria = n.getAttribute("aria-disabled") ?? "";
          n.setAttribute("tabindex", "-1");
          n.setAttribute("aria-disabled", "true");
        } else {
          const tab = n.dataset.deadTab, aria = n.dataset.deadAria;
          if (tab != null) { if (tab) n.setAttribute("tabindex", tab); else n.removeAttribute("tabindex"); delete n.dataset.deadTab; }
          if (aria != null) { if (aria) n.setAttribute("aria-disabled", aria); else n.removeAttribute("aria-disabled"); delete n.dataset.deadAria; }
        }
      });
    }
    // A click or an ACTIVATION key inside a dead region never reaches the control (capture
    // phase, so the control's own listener is never dispatched).
    //
    // Navigation keys must pass through. Swallowing every keydown — Tab included — builds a
    // keyboard trap: focus enters the dead region and cannot leave it, which fails WCAG
    // 2.1.2 and is worse than the problem this replaced. Only the keys that would OPERATE a
    // control are cancelled; Tab, Shift+Tab, Escape and the arrows still move focus out.
    const PASS_THROUGH = new Set(["Tab", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);
    const onDeadEvent = (e: Event) => {
      if (e instanceof KeyboardEvent && PASS_THROUGH.has(e.key)) return;
      const t = e.target as HTMLElement | null;
      if (t && typeof t.closest === "function" && t.closest('[data-dead="true"]')) { e.preventDefault(); e.stopPropagation(); }
    };
    root.addEventListener("click", onDeadEvent, true);
    root.addEventListener("keydown", onDeadEvent, true);
    // voiceArrived: health ANSWERED and its payload does not say voice_installed:false.
    // Only that proves a clip landed — see the drawer branch below.
    function setMode(m: Mode, voiceArrived = false) {
      const was = mode;
      mode = m;
      root!.dataset.mode = m;   // styling hook (greys the drawer in demo; greys the studio in setup)
      const dead = deadIn(m);
      for (const sel of DIMMABLE) {
        const el = root!.querySelector(sel) as HTMLElement | null;
        if (el) setDead(el, dead.includes(sel));
      }
      // The whisper explains WHY the drawer is inert, so point the toggle at it — but only
      // while the whisper is on screen. #mel-eng is display:none outside demo mode, and a
      // description that resolves to nothing (or worse, to stale text) is a false statement
      // to a screen reader in the four modes where the drawer works normally.
      if (m === "demo") advt.setAttribute("aria-describedby", "mel-eng");
      else advt.removeAttribute("aria-describedby");
      // A clip just landed. Do NOT fold the panel away: open the drawer around it so the
      // visitor watches the voice control settle into the place it lives from now on.
      // Vanishing it here is how "I installed a voice and now I cannot change it" happened
      // (owner, 2026-07-25).
      // Leaving setup is NOT the same event. The console also leaves setup when the engine
      // stops answering (offline) or returns 503 (warming) — neither says anything about a
      // voice — and greeting a recipient who installed nothing with a drawer full of
      // controls is the opposite of what this branch is for. So it waits for a health
      // payload that proves the voice is there.
      if (was === "setup" && m !== "setup" && voiceArrived && !advOpen) {
        setAdv(true);
        setVp(true);
      }
      paintTransport();
    }
    let lastHealth: { voice_ready?: boolean; voice_installed?: boolean } | null = null;
    // did the LAST probe come back with a payload that proves a voice is installed? A 503,
    // a 404 and a dead socket all prove nothing, so they clear it.
    let healthVoice = false;
    async function checkHealth(): Promise<"live" | "warming" | "down" | "setup"> {
      try {
        const r = await fetch(API + "/api/v1/health", { signal: AbortSignal.timeout(2500), cache: "no-store" });
        if (r.status === 503) { healthVoice = false; return "warming"; }   // the model is loading
        if (!r.ok) { healthVoice = false; return "down"; }                 // 404 etc. = no backend here (e.g. a same-origin build on static hosting) — demo, don't poll forever
        const j = (await r.json()) as { voice_ready?: boolean; voice_installed?: boolean };
        lastHealth = j;
        healthVoice = j.voice_installed !== false;
        if (j.voice_installed === false) return "setup";   // voiceless BYO build — the cue for the setup surface
        return j.voice_ready ? "live" : "warming";
      } catch { healthVoice = false; return "down"; }
    }
    // Site build, loopback target: the installer publishes the container on the first free
    // of 8080–8083, so a dead 8080 does not mean no engine — sweep the sibling ports. Any
    // HTTP answer (including 503 warming) counts as found; refused/timed-out does not.
    async function scanPorts(): Promise<boolean> {
      if (!SCAN) return false;
      let u: URL;
      try { u = new URL(API); } catch { return false; }
      const cur = u.port || "80";
      const hits = await Promise.all(["8080", "8081", "8082", "8083"].filter((p) => p !== cur).map(async (p) => {
        try {
          const r = await fetch(`${u.protocol}//${u.hostname}:${p}/api/v1/health`, { signal: AbortSignal.timeout(1500), cache: "no-store" });
          return r.ok || r.status === 503 ? p : null;
        } catch { return null; }
      }));
      const hit = hits.find(Boolean);
      if (hit) { API = `${u.protocol}//${u.hostname}:${hit}`; return true; }
      return false;
    }
    async function poll() {
      const h = await checkHealth();
      if (!alive) return;
      if (h === "live") {
        if (mode !== "live") {
          if (mode === "offline") fail("");   // the relink message has served
          setMode("live", healthVoice); live.textContent = c.status.voiceReady;
        }
        fireHear();   // a just-installed voice gets heard the moment the booth opens
        return;
      }
      if (h === "setup") {
        // voiceless build: the panel IS the console until a clip lands. A slow re-poll
        // keeps it honest — it notices a CLI/TUI install made outside this page, and it
        // drives the warming line (the model load and the voice install are independent).
        if (mode !== "setup") {
          fail("");
          setMode("setup"); setVp(true); void refreshVoice();
          live.textContent = c.status.noVoiceYet;
        }
        vWarm.hidden = !!lastHealth?.voice_ready;
        pollT = window.setTimeout(poll, 5000);
        return;
      }
      // warming from a PAYLOAD (voice_ready:false) still proves the voice; warming from a
      // bare 503 does not, and healthVoice already knows the difference.
      if (h === "warming") { setMode("warming", healthVoice); pollT = window.setTimeout(poll, 3000); return; }
      // down: first probe failing means no backend at all — settle into demo. A LOCAL
      // target keeps quietly listening (the engine may simply not be running yet) and
      // self-links when it answers; a non-local target stays one-probe silent (the
      // deployed page). Losing an ESTABLISHED link is different — error line, fast retry.
      if (mode === "probing" || mode === "demo") {
        if (await scanPorts()) { void poll(); return; }   // found on a sibling port — re-probe there
        if (!alive) return;
        setMode("demo");
        if (LOCAL_API) pollT = window.setTimeout(poll, 10_000);
        return;
      }
      if (mode !== "offline") fail(c.error.engineDown);
      setMode("offline"); pollT = window.setTimeout(poll, 5000);
    }

    // ── Advanced drawer ──
    const onAdvT = () => {
      setAdv(!advOpen);
      if (!advOpen && mode !== "setup") setVp(false);   // the voice panel lives in the drawer — it folds with it
    };
    advt.addEventListener("click", onAdvT);
    const setQ = (p: boolean) => { A.polish = p; qD.setAttribute("aria-pressed", String(!p)); qP.setAttribute("aria-pressed", String(p)); };
    const onQD = () => setQ(false), onQP = () => setQ(true);
    qD.addEventListener("click", onQD);
    qP.addEventListener("click", onQP);
    const onSeedIn = () => {
      const v = seedIn.value.replace(/\D/g, "");
      if (v !== seedIn.value) seedIn.value = v;
      A.seed = v ? parseInt(v, 10) : null;
    };
    seedIn.addEventListener("input", onSeedIn);
    const flipTog = (el: HTMLElement) => { const v = el.getAttribute("aria-checked") !== "true"; el.setAttribute("aria-checked", String(v)); return v; };
    const onVer = () => { A.verify = flipTog(verT); };
    const onTim = () => { A.timings = flipTog(timT); };
    verT.addEventListener("click", onVer);
    timT.addEventListener("click", onTim);
    const setBr = (d: number) => { A.breaths = clamp(A.breaths + d, 0, 2); brN.textContent = String(A.breaths); };
    const onBrDn = () => setBr(-1), onBrUp = () => setBr(1);
    brDn.addEventListener("click", onBrDn);
    brUp.addEventListener("click", onBrUp);

    // ── voice: the one custom slot (Advanced → "use my voice"; the whole surface on a
    // voiceless build). POST /api/v1/voice re-anchors all 8 moods to the uploaded clip
    // (identity swaps, mood knobs stay); DELETE restores the preset. Mic capture renders
    // to WAV client-side — the contract's documented-safe path (MediaRecorder's
    // webm/opus merely happens to survive the server's ffmpeg). Upload takes effect on
    // the next Generate; old seed chips re-make their takes only under the old voice.
    // `baked_voice_synthetic` marks the BYO image's shipped default, which is generated by a
    // TTS model rather than recorded from a person (csm-streaming/tools/make_default_voice.py).
    // The console cannot tell it from the owner's baked voice otherwise — both are just
    // `baked_voice: true`. Older images and the personal edition omit the field, and then
    // every line below falls back to the wording they already had.
    type VoiceInfo = { override?: { seconds?: number } | false; baked_voice?: boolean; voice_installed?: boolean; baked_voice_synthetic?: boolean };
    type Pend = { blob: Blob; name: string; seconds: number | null; buffer?: AudioBuffer };
    let V: VoiceInfo | null = null;      // last GET /api/v1/voice payload (drives the state line)
    let pend: Pend | null = null;        // the picked/recorded clip awaiting upload
    let upBusy = false;                  // a POST/DELETE in flight
    let upT0 = 0; let upTick = 0;        // the `installing · 0:12` elapsed ticker
    let vpOpen = false;
    let wantHear = false;                // set on a successful upload; fires one draft take at the next "live"
    let audSrc: AudioBufferSourceNode | null = null;   // the pending clip auditioning
    let audGain: GainNode | null = null;               // its release gain (see fadeStop)
    let rec: { stream: MediaStream; src: MediaStreamAudioSourceNode; proc: ScriptProcessorNode; sink: GainNode; chunks: Float32Array[]; samples: number; sr: number; timer: number } | null = null;

    function setVp(open: boolean) {
      vpOpen = open;
      vp.hidden = !open && mode !== "setup";   // setup keeps the panel up regardless
      vOpenB.setAttribute("aria-expanded", String(open));
    }
    // The panel's field-level failures. Same contract as `fail` above — paint, replay the
    // entrance so a repeat failure is visibly new, and announce. vErr carries aria-live in
    // the markup, but replacing identical text in a live region is NOT re-announced by most
    // screen readers, so picking two bad files in a row was silent the second time; clearing
    // first forces the region to change.
    const vperr = (msg: string) => {
      if (msg && vErr.textContent === msg) vErr.textContent = "";
      vErr.textContent = msg;
      if (msg) { vErr.style.animation = "none"; void vErr.offsetWidth; vErr.style.animation = ""; }
    };
    const fmtSec = (s: number) => s.toFixed(1) + " s";
    function paintVoice() {
      const ov = V && V.override && typeof V.override === "object" ? V.override : null;
      const cust = ov ? c.voice.customShort + " · " + fmtSec(ov.seconds || 0) : null;
      // A synthesised default is still a baked voice, but it is a placeholder rather than
      // the identity the product is built on — so it gets its own word, its own restore
      // label, and a note that says what it is and how to replace it.
      // `!ov` matters: the baked voice stays present underneath an upload, so without it
      // someone who has just recorded their own clip is told to go and record a clip.
      const synth = !!(V && V.baked_voice && V.baked_voice_synthetic && !ov);
      const bakedLabel = synth ? c.voice.stateDefault : c.voice.statePreset;
      vState.textContent = !V ? "…" : cust ? cust : V.baked_voice ? bakedLabel : c.voice.stateNone;
      vOpenB.textContent = cust || c.voice.open;
      vRestore.hidden = !ov;
      vRestore.textContent = !V || !V.baked_voice ? c.voice.remove
        : synth ? c.voice.restoreDefault : c.voice.restore;
      // the caveat note mentions the preset voice only where a preset exists
      vNote.textContent = synth ? c.voice.noteDefault
        : V && V.baked_voice ? c.voice.note : c.voice.noteSetup;
    }
    function paintPend() {
      vRecB.textContent = rec ? c.voice.stop + " · " + mmss(rec.samples / rec.sr) : c.voice.record;
      vRecB.dataset.on = String(!!rec);
      vFileB.setAttribute("aria-disabled", String(!!rec || upBusy));
      vClip.hidden = !pend;
      if (pend) {
        vName.textContent = pend.name + (pend.seconds != null ? " · " + fmtSec(pend.seconds) : "");
        vAud.hidden = !pend.buffer;
        vAud.innerHTML = audSrc ? PAUSE : PLAY;
      }
      vUp.textContent = upBusy ? c.voice.uploading + " · " + mmss((performance.now() - upT0) / 1000) : c.voice.upload;
      vUp.setAttribute("aria-disabled", String(!pend || !!rec || upBusy || busy));
      vRestore.setAttribute("aria-disabled", String(upBusy || busy));
    }
    async function refreshVoice() {
      try {
        const r = await fetch(API + "/api/v1/voice", { signal: AbortSignal.timeout(5000), cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as VoiceInfo;
        if (!alive) return;
        V = j; paintVoice();
      } catch { /* the panel keeps its last known state */ }
    }
    function fireHear() {
      // the post-upload nicety: one short draft take, so the new voice is heard immediately
      if (!wantHear || busy || mode !== "live") return;
      wantHear = false;
      void generateLive(c.voice.hearLine, nearestMood(S.energy, S.lean).key, true, true);
    }
    // /say answered code:"no_voice" — a voiceless build without its clip. Open the panel
    // where the fix lives, and re-probe (health collapses the console to the setup surface).
    function routeToVoice() {
      if (!advOpen && mode !== "setup") onAdvT();
      setVp(true);
      void refreshVoice();
      window.clearTimeout(pollT); void poll();
    }
    function encodeWav(chunks: Float32Array[], samples: number, sr: number): Blob {
      const buf = new ArrayBuffer(44 + samples * 2), v = new DataView(buf);
      const wstr = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      wstr(0, "RIFF"); v.setUint32(4, 36 + samples * 2, true); wstr(8, "WAVE");
      wstr(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      wstr(36, "data"); v.setUint32(40, samples * 2, true);
      let o = 44, w = 0;
      for (const chk of chunks) {
        for (let i = 0; i < chk.length && w < samples; i++, w++) {
          const s = Math.max(-1, Math.min(1, chk[i]));
          v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
          o += 2;
        }
        if (w >= samples) break;
      }
      return new Blob([buf], { type: "audio/wav" });
    }
    async function startRec() {
      const ac = audioCtx();
      if (!ac || !navigator.mediaDevices) { vperr(c.voice.micDenied); return; }
      // a playing take would bleed from the speakers straight into this mic
      stopTone(); stopAudio();
      if (S.playing !== null) { S.playing = null; renderTakes(); kickMeter(); }
      let stream: MediaStream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch { if (alive) vperr(c.voice.micDenied); return; }
      if (!alive || rec) { stream.getTracks().forEach((t) => t.stop()); return; }
      vperr("");
      const src = ac.createMediaStreamSource(stream);
      const proc = ac.createScriptProcessor(4096, 1, 1);
      const sink = ac.createGain(); sink.gain.value = 0;   // ScriptProcessor only runs when routed to the destination; the sink keeps it silent
      const R = { stream, src, proc, sink, chunks: [] as Float32Array[], samples: 0, sr: ac.sampleRate, timer: 0 };
      proc.onaudioprocess = (e) => {
        if (rec !== R) return;
        const d = e.inputBuffer.getChannelData(0);
        R.chunks.push(new Float32Array(d));
        R.samples += d.length;
        if (R.samples / R.sr >= 40) stopRec(false);   // the API's hard ceiling; stopRec trims to safely under it
      };
      src.connect(proc); proc.connect(sink); sink.connect(ac.destination);
      rec = R;
      R.timer = window.setInterval(() => { if (rec === R) paintPend(); }, 250);
      paintPend();
    }
    function stopRec(discard: boolean) {
      const R = rec; if (!R) return;
      rec = null;
      window.clearInterval(R.timer);
      R.proc.onaudioprocess = null;
      try { R.src.disconnect(); R.proc.disconnect(); R.sink.disconnect(); } catch { /* already torn down */ }
      R.stream.getTracks().forEach((t) => t.stop());
      if (!discard && alive) {
        // trim to just under the 40 s cap — the auto-stop lands one 4096-frame block late
        const n = Math.min(R.samples, Math.floor(39.9 * R.sr));
        const secs = n / R.sr;
        if (secs < 3) vperr(c.voice.tooShort);
        else {
          const ac = audioCtx();
          let buffer: AudioBuffer | undefined;
          if (ac) {
            buffer = ac.createBuffer(1, n, R.sr);
            const d = buffer.getChannelData(0); let o = 0;
            for (const chk of R.chunks) {
              if (o >= n) break;
              const m = Math.min(chk.length, n - o);
              d.set(m === chk.length ? chk : chk.subarray(0, m), o); o += m;
            }
          }
          stopAudio();
          pend = { blob: encodeWav(R.chunks, n, R.sr), name: "recording.wav", seconds: Math.round(secs * 10) / 10, buffer };
          vperr("");
        }
      }
      if (alive) paintPend();
    }
    async function takeFile(f: File) {
      vperr("");
      // CHECK BEFORE ACCEPTING (2026-07-26). A file picked through the OS dialog can be
      // anything — the accept="" list is a filter the user can switch off in every browser —
      // and an empty file, a 90 MB one, or a .txt used to sail past this function and fail
      // minutes later inside the upload, or silently degrade every mood. These three are the
      // ones the client can judge for itself; duration is checked below, and the server's
      // ffmpeg still has the last word on the codec.
      if (f.size === 0) { vperr(c.voice.fileEmpty); return; }
      if (f.size > MAX_CLIP_BYTES) { vperr(c.voice.fileTooBig); return; }
      if (f.type && !f.type.startsWith("audio/") && !f.type.startsWith("video/")) { vperr(c.voice.fileNotAudio); return; }
      let buffer: AudioBuffer | undefined;
      let secs: number | null = null;
      const ac = audioCtx();
      if (ac) {
        try { buffer = await ac.decodeAudioData(await f.arrayBuffer()); secs = buffer.duration; }
        catch { /* the server's ffmpeg decodes more than the browser — let it judge */ }
      }
      if (!alive) return;
      if (secs != null && secs < 3) { vperr(c.voice.tooShort); return; }
      if (secs != null && secs > 40) { vperr(c.voice.tooLong); return; }
      stopAudio();
      pend = { blob: f, name: f.name, seconds: secs, buffer };
      paintPend();
    }
    function audition() {
      const ac = audioCtx();
      if (!ac || !pend || !pend.buffer) return;
      if (audSrc) { stopAudio(); paintPend(); return; }
      stopTone(); stopAudio();
      if (S.playing !== null) { S.playing = null; renderTakes(); kickMeter(); }
      const s = ac.createBufferSource(); s.buffer = pend.buffer;
      const g = ac.createGain(); s.connect(g); g.connect(ac.destination);   // fadeStop's handle on this source
      s.onended = () => { if (audSrc === s) { audSrc = null; audGain = null; } if (alive) paintPend(); };
      audSrc = s; audGain = g; s.start(); paintPend();
    }
    async function uploadVoice() {
      if (!pend || upBusy || rec || busy) return;
      const tr = vTr.value.trim();
      if (!tr) { vperr(c.voice.needTranscript); vTr.focus(); return; }
      if (pend.seconds != null && pend.seconds < 3) { vperr(c.voice.tooShort); return; }
      if (pend.seconds != null && pend.seconds > 40) { vperr(c.voice.tooLong); return; }
      upBusy = true; upT0 = performance.now(); vperr(""); paintPend();
      window.clearInterval(upTick);
      upTick = window.setInterval(() => { if (upBusy && alive) paintPend(); }, 1000);
      try {
        const fd = new FormData();
        fd.append("audio", pend.blob, pend.name);
        fd.append("transcript", tr);
        const r = await fetch(API + "/api/v1/voice", { method: "POST", body: fd, signal: AbortSignal.timeout(120_000) });
        let j: { ok?: boolean; error?: string } = {};
        try { j = (await r.json()) as { ok?: boolean; error?: string }; } catch { /* non-JSON error body */ }
        if (!r.ok || j.ok === false) throw new Error(j.error || "HTTP " + r.status);
        if (!alive) return;
        stopAudio();
        pend = null; vTr.value = "";
        live.textContent = c.status.voiceInstalled;
        wantHear = true;
        await refreshVoice();
        if (!alive) return;
        if (mode === "setup") { window.clearTimeout(pollT); void poll(); }   // the console un-collapses
        else fireHear();
      } catch (e) {
        if (!alive) return;
        wantHear = false;
        const name = e instanceof DOMException ? e.name : "";
        const transient = name === "AbortError" || name === "TimeoutError" || e instanceof TypeError;
        if (transient) {
          // the request died, but the server may well have finished the install — check
          // before declaring failure, and re-arm the health poll either way (the setup
          // surface must never dead-end on one lost request)
          vperr(c.voice.uploadRecheck);
          await refreshVoice();
          if (!alive) return;
          if (V && V.override) {
            stopAudio(); pend = null; vTr.value = "";
            vperr(""); live.textContent = c.status.voiceInstalled; wantHear = true;
            window.clearTimeout(pollT); void poll();
          } else {
            vperr(name === "AbortError" || name === "TimeoutError" ? c.error.timedOut : c.error.engineDown);
            window.clearTimeout(pollT); pollT = window.setTimeout(poll, 3000);
          }
        } else vperr(e instanceof Error ? e.message : String(e));
      } finally {
        window.clearInterval(upTick);
        if (alive) { upBusy = false; paintPend(); }
      }
    }
    async function restoreVoice() {
      if (upBusy || rec || busy) return;
      upBusy = true; vperr(""); paintPend();
      try {
        const r = await fetch(API + "/api/v1/voice", { method: "DELETE", signal: AbortSignal.timeout(30_000) });
        let j: { ok?: boolean; error?: string } = {};
        try { j = (await r.json()) as { ok?: boolean; error?: string }; } catch { /* non-JSON error body */ }
        if (!r.ok || j.ok === false) throw new Error(j.error || "HTTP " + r.status);
        if (!alive) return;
        live.textContent = c.status.presetRestored;
        await refreshVoice();
        if (!alive) return;
        window.clearTimeout(pollT); void poll();   // BYO build: this collapses back to setup
      } catch (e) {
        if (!alive) return;
        vperr(e instanceof TypeError ? c.error.engineDown : e instanceof Error ? e.message : String(e));
      } finally {
        if (alive) { upBusy = false; paintPend(); }
      }
    }
    const onVOpen = () => { const open = !vpOpen; setVp(open); if (open) void refreshVoice(); };
    const onVFile = () => { if (rec || upBusy) return; vIn.click(); };
    const onVIn = () => { const f = vIn.files && vIn.files[0]; vIn.value = ""; if (f) void takeFile(f); };
    const onVRec = () => { if (upBusy) return; if (rec) stopRec(false); else void startRec(); };
    const onVClear = () => { stopAudio(); pend = null; vperr(""); paintPend(); };
    const onVUp = () => { void uploadVoice(); };
    const onVRestore = () => { void restoreVoice(); };
    const onVTr = () => { if (vErr.textContent === c.voice.needTranscript) vperr(""); };
    vOpenB.addEventListener("click", onVOpen);
    vFileB.addEventListener("click", onVFile);
    vIn.addEventListener("change", onVIn);
    vRecB.addEventListener("click", onVRec);
    vAud.addEventListener("click", audition);
    vClear.addEventListener("click", onVClear);
    vUp.addEventListener("click", onVUp);
    vRestore.addEventListener("click", onVRestore);
    vTr.addEventListener("input", onVTr);

    // ── level meter ──
    const mc = $("meter") as unknown as HTMLCanvasElement, mx = mc.getContext("2d")!, DPR = Math.min(window.devicePixelRatio || 1, 2);
    mc.width = 84 * DPR; mc.height = 24 * DPR;   // matches the CSS box (3.5 × 1 module)
    const bars = 16;
    // THE METER ANSWERS THE PAD (2026-07-26). It used to rest at a fixed 0.13 sine — 3px of
    // grey stubble that read as a broken pill beside GENERATE — and then, during a demo take,
    // animate `Math.random()`. A level meter showing noise next to the one button you are
    // meant to press is the same family of lie as the status badge the design law bans, and
    // the honest `.eng` line under the transport should not have to carry a second one.
    //
    // Now the resting shape IS the voice setting: lean puts the crest where the dot is
    // (held ← → leans), energy sets how tall and how focused the hill is. Dragging the pad
    // moves the dot, the mood name, the swatch, both numbers AND the meter on one gesture —
    // which is the console teaching its own model by moving, rather than by a sentence.
    // refl() calls kickMeter() for exactly this.
    const restAt = (i: number) => {
      const t = i / (bars - 1);                       // 0..1 across the strip
      const crest = (S.lean + 1) / 2;                 // -1..1 → 0..1, the dot's x
      const width = 0.30 + 0.22 * (1 - S.energy);     // quiet spreads out, lit draws in
      const d = (t - crest) / width;
      return 0.08 + (0.10 + 0.62 * S.energy) * Math.exp(-d * d);
    };
    // The demo take's level, deterministic. One fixed mulberry envelope, scrubbed by elapsed
    // time, so the strip shows the same shape family the take row draws instead of noise —
    // and two plays of one take look identical, because they ARE identical.
    const STUB_N = 256;
    let stubEnv: Float32Array | null = null;
    const stubEnvelope = () => {
      if (!stubEnv) {
        const rnd = mulberry(0x5eed);
        stubEnv = new Float32Array(STUB_N);
        for (let i = 0; i < STUB_N; i++) stubEnv[i] = 0.28 + rnd() * 0.72;
      }
      return stubEnv;
    };
    const lvl = Array.from({ length: bars }, (_, i) => restAt(i));
    const cssVar = (v: string) => getComputedStyle(root!).getPropertyValue(v).trim();
    const mCol = { g: "#7c736a", em: "#e8963c" };
    const refreshMeterColors = () => { mCol.g = cssVar("--txt-3") || mCol.g; mCol.em = cssVar("--ember") || mCol.em; };
    refreshMeterColors();
    let meterRAF = 0;
    let freq: Uint8Array<ArrayBuffer> | null = null;  // analyser scratch (live playback only)
    // wall-clock start of the current DEMO take, and the window offset it implies. 24 steps
    // a second: fast enough to read as speech, slow enough not to strobe.
    let demoT0 = 0;
    const demoScrub = () => Math.floor(((performance.now() - demoT0) / 1000) * 24);
    function meterFrame() {
      const W = mc.width, H = mc.height, playing = S.playing !== null;
      mx.clearRect(0, 0, W, H);
      const bw = W / bars, gap = 2 * DPR; let settled = true;
      // real levels while a live take is audible: 16 low-frequency analyser bins (fftSize 64
      // → 32 bins; the voice's energy lives in the bottom half). Demo tone keeps the shimmer.
      let real: Uint8Array<ArrayBuffer> | null = null;
      if (playing && liveOut && analyser && !reduce) {
        if (!freq) freq = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(freq);
        real = freq;
      }
      for (let i = 0; i < bars; i++) {
        // reduced motion: a still, deterministic level shape (data, not animation) — one
        // paint per state change via kickMeter(), no rAF loop, no jitter.
        const target = playing
          ? real
            ? clamp(0.06 + (real[i] / 255) * 1.05, 0, 1)
            : reduce
              ? (0.2 + 0.6 * Math.sin((i / (bars - 1)) * Math.PI)) * (0.5 + S.energy * 0.6)
              // demo take, motion allowed: scrub the fixed envelope instead of rolling dice
              : stubEnvelope()[(((demoScrub() + i) % STUB_N) + STUB_N) % STUB_N] * (0.5 + S.energy * 0.6)
          : restAt(i);
        if (reduce) lvl[i] = target;
        else lvl[i] += (target - lvl[i]) * (playing ? 0.35 : 0.12);
        if (Math.abs(lvl[i] - target) > 0.006) settled = false; // settle toward the CURRENT target (rest shape at idle)
        const h = Math.max(1 * DPR, lvl[i] * H);
        const lit = playing && lvl[i] > 0.06;
        mx.fillStyle = lit ? mCol.em : mCol.g;
        mx.globalAlpha = lit ? (0.55 + lvl[i] * 0.45) : 0.55;
        mx.fillRect(i * bw + gap * 0.5, H - h, bw - gap, h);
      }
      mx.globalAlpha = 1;
      if (!reduce && (playing || !settled)) meterRAF = requestAnimationFrame(meterFrame);
      else meterRAF = 0;
    }
    const kickMeter = () => { if (!meterRAF) meterRAF = requestAnimationFrame(meterFrame); };
    kickMeter();

    // ── waveforms: real peaks for live takes, the deterministic stub for demo takes ──
    function peaksOf(buf: AudioBuffer, n = 120): Float32Array {
      const ch = buf.getChannelData(0), out = new Float32Array(n), step = Math.max(1, Math.floor(ch.length / n));
      for (let i = 0; i < n; i++) {
        let m = 0; const a = i * step, b = Math.min(ch.length, a + step);
        for (let k = a; k < b; k += 8) { const v = Math.abs(ch[k]); if (v > m) m = v; }
        out[i] = m;
      }
      let max = 0;
      for (let i = 0; i < n; i++) if (out[i] > max) max = out[i];
      if (max > 0) for (let i = 0; i < n; i++) out[i] /= max;  // her denoised voice runs quiet — normalize to the clip peak
      return out;
    }
    const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // `muted` is the placeholder ink (see the else-branch of drawWave); read from the theme
    // rather than hardcoded so a token change carries.
    type WaveParams = { textLen: number; energy: number; accent: string; muted: string; peaks?: Float32Array };
    function drawWave(canvas: HTMLCanvasElement & { _w?: WaveParams }, p: WaveParams) {
      canvas._w = p;
      const cw = Math.round(canvas.getBoundingClientRect().width);
      if (cw <= 0) { if (alive) requestAnimationFrame(() => drawWave(canvas, p)); return; }
      const ctx = canvas.getContext("2d")!, dpr = Math.min(window.devicePixelRatio || 1, 2), ch = 24;
      canvas.width = cw * dpr; canvas.height = ch * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      const mid = ch / 2;
      if (p.peaks) {
        const n = p.peaks.length, bw = cw / n;
        for (let i = 0; i < n; i++) {
          const amp = Math.max(0.05, p.peaks[i]) * mid * 0.92;
          ctx.fillStyle = p.accent; ctx.globalAlpha = 0.42 + p.peaks[i] * 0.4;
          ctx.fillRect(i * bw, mid - amp, Math.max(0.6, bw * 0.62), amp * 2);
        }
      } else {
        // A PLACEHOLDER TAKE, AND IT LOOKS LIKE ONE (2026-07-26). No decoded buffer means no
        // real audio behind this row — it is the WebAudio tone. It used to draw in the mood's
        // accent at the same weight as a real take, so the only thing separating a recording
        // from a beep was a sentence of 10px prose under the transport telling you which was
        // which. Now the row says it: a placeholder has no body. Hairline ticks in the muted
        // grey instead of solid accent bars, so beside the sample take's filled ember wave the
        // difference is legible at a glance and needs no caption. Same deterministic mulberry
        // shape as before — only the ink changed.
        const n = Math.max(48, Math.min(160, p.textLen * 2)); const rnd = mulberry(((p.textLen * 97) | 0) ^ ((p.energy * 1000) | 0));
        const bw = cw / n;
        for (let i = 0; i < n; i++) {
          const env = Math.sin((i / n) * Math.PI);
          const amp = (0.25 + rnd() * 0.75) * env * (0.5 + p.energy * 0.7) * mid;
          ctx.fillStyle = p.muted; ctx.globalAlpha = 0.3 + (amp / mid) * 0.22;
          ctx.fillRect(i * bw, mid - amp, Math.min(1.1, Math.max(0.5, bw * 0.3)), amp * 2);
        }
      }
      ctx.globalAlpha = 1;
    }
    function redrawWaves() {
      const cans = takesEl.querySelectorAll<HTMLCanvasElement & { _w?: WaveParams }>("canvas.wave");
      cans.forEach((cv) => { const p = cv._w; if (p) drawWave(cv, p); });
    }
    let rzT = 0;
    const ro = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => { if (rzT) return; rzT = requestAnimationFrame(() => { rzT = 0; redrawWaves(); }); })
      : null;
    ro?.observe(takesEl);

    // ── audio out: real buffers (live takes) + the stand-in tone (demo takes) ──
    type AC = typeof AudioContext;
    const ACtor: AC | undefined = window.AudioContext || (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
    let actx: AudioContext | null = null, curNode: OscillatorNode | null = null;
    let curSrc: AudioBufferSourceNode | null = null, analyser: AnalyserNode | null = null;
    let curGain: GainNode | null = null, srcGain: GainNode | null = null;   // release gains for curNode/curSrc (see fadeStop)
    let liveOut = false;   // true while a real buffer is audible (routes the meter to the analyser)
    let playT0 = 0;        // actx.currentTime at real-playback start (read-along clock)
    // iOS/Safari: a context created OUTSIDE a user gesture starts "suspended" and stays
    // silent. Real playback lands minutes after the Generate click, so the click stack
    // calls warmAudio() synchronously and every play path re-resumes for good measure —
    // mirrors MoodPlayer's resume-on-gesture.
    function audioCtx(): AudioContext | null {
      if (!ACtor) return null;
      if (!actx) actx = new ACtor();
      if (actx.state !== "running") void actx.resume();
      return actx;
    }
    const warmAudio = () => { void audioCtx(); };
    // Interrupts must not pop: .stop() on a live source is a hard amplitude cut. Anchor the
    // gain where it audibly is (read BEFORE cancel — cancelling an in-flight ramp snaps the
    // value back to the ramp's start), ramp to silence, stop past the ramp's end. Callers
    // clear their refs synchronously; the dying source tails out under a fresh play.
    function fadeStop(node: AudioScheduledSourceNode, g: GainNode | null) {
      try {
        if (actx && g) {
          const now = actx.currentTime, v = g.gain.value;
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(v, now);
          g.gain.linearRampToValueAtTime(0, now + 0.03);
          node.stop(now + 0.04);
        } else node.stop();
      } catch { /* already stopped */ }
    }
    function stopTone() { if (curNode) { fadeStop(curNode, curGain); curNode = null; curGain = null; } }
    function stopAudio() {
      if (curSrc) { curSrc.onended = null; fadeStop(curSrc, srcGain); curSrc = null; srcGain = null; }
      if (audSrc) { const s = audSrc, g = audGain; audSrc = null; audGain = null; fadeStop(s, g); }
      liveOut = false;
      stopReadalong();
    }
    function playTone(t: Take) {
      const ac = audioCtx(); if (!ac) return t.dur * 1000;
      stopTone();
      const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = "sine"; const base = 150 + t.energy * 180;
      o.frequency.setValueAtTime(base, ac.currentTime);
      o.frequency.linearRampToValueAtTime(base * (1 + t.lean * 0.12), ac.currentTime + t.dur);
      f.type = "lowpass"; f.frequency.value = 700 + t.energy * 1500;
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.09, ac.currentTime + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t.dur);
      o.connect(f); f.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + t.dur + 0.05);
      curNode = o; curGain = g; return t.dur * 1000;
    }
    function playBuffer(t: Take) {
      const ac = audioCtx(); if (!ac || !t.buffer) return;
      stopTone(); stopAudio();
      const src = ac.createBufferSource(); src.buffer = t.buffer;
      if (!analyser) { analyser = ac.createAnalyser(); analyser.fftSize = 64; analyser.smoothingTimeConstant = 0.5; analyser.connect(ac.destination); }
      const g = ac.createGain(); src.connect(g); g.connect(analyser);   // fadeStop's handle on this source
      src.onended = () => { if (S.playing === t.id) { S.playing = null; renderTakes(); kickMeter(); } stopReadalong(); };
      playT0 = ac.currentTime; liveOut = true; curSrc = src; srcGain = g;
      src.start();
      startReadalong(t);
    }
    const mmss = (s: number) => { const t = Math.round(s), m = Math.floor(t / 60), r = t % 60; return m + ":" + (r < 10 ? "0" : "") + r; };

    // ── read-along (word timings, Advanced) ──
    let raRAF = 0;
    function stopReadalong() {
      if (raRAF) cancelAnimationFrame(raRAF);
      raRAF = 0; ra.hidden = true; ra.replaceChildren();
    }
    function startReadalong(t: Take) {
      stopReadalong();
      const words = t.words;
      if (!words || !words.length || !actx) return;
      ra.hidden = false;
      words.forEach((w) => { const sp = document.createElement("span"); sp.textContent = w.word + " "; ra.appendChild(sp); });
      const spans = Array.from(ra.children) as HTMLElement[];
      let idx = -1;
      const step = () => {
        if (!alive || !actx || S.playing !== t.id) return;   // playback paths already tore the strip down
        const time = actx.currentTime - playT0;
        let i = words.length - 1;
        for (let k = 0; k < words.length; k++) { if (time < words[k].end) { i = k; break; } }
        if (i !== idx && time >= words[i].start - 0.02) { spans[idx]?.classList.remove("on"); spans[i].classList.add("on"); idx = i; }
        raRAF = requestAnimationFrame(step);
      };
      raRAF = requestAnimationFrame(step);
    }

    const PLAY = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M240,128a15.74,15.74,0,0,1-7.6,13.51L88.32,229.65a16,16,0,0,1-16.2.3A15.86,15.86,0,0,1,64,216.13V39.87a15.86,15.86,0,0,1,8.12-13.82,16,16,0,0,1,16.2.3L232.4,114.49A15.74,15.74,0,0,1,240,128Z"/></svg>';
    const PAUSE = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216,48V208a16,16,0,0,1-16,16H160a16,16,0,0,1-16-16V48a16,16,0,0,1,16-16h40A16,16,0,0,1,216,48ZM96,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16H96a16,16,0,0,0,16-16V48A16,16,0,0,0,96,32Z"/></svg>';
    const DL = '<svg viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="16" aria-hidden="true"><path d="M74.34,133.66a8,8,0,0,1,11.32-11.32L120,156.69V40a8,8,0,0,1,16,0V156.69l34.34-34.35a8,8,0,0,1,11.32,11.32l-48,48a8,8,0,0,1-11.32,0Z" fill="currentColor" stroke="none"/><path d="M216,144v56a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V144" stroke-linecap="round"/></svg>';
    const RE = '<svg viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M176,104h32V72"/><path d="M191.86,104A80,80,0,1,0,193,150.52"/></svg>';
    const RM = '<svg viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="18" stroke-linecap="round" aria-hidden="true"><line x1="200" y1="56" x2="56" y2="200"/><line x1="56" y1="56" x2="200" y2="200"/></svg>';
    const SPARKLE = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208,144a15.78,15.78,0,0,1-10.42,14.94l-51.65,19-19,51.61a15.92,15.92,0,0,1-29.88,0L78,178l-51.62-19a15.92,15.92,0,0,1,0-29.88L78,110l19-51.65a15.92,15.92,0,0,1,29.88,0l19,51.65,51.65,19A15.78,15.78,0,0,1,208,144ZM152,48h16V64a8,8,0,0,0,16,0V48h16a8,8,0,0,0,0-16H184V16a8,8,0,0,0-16,0V32H152a8,8,0,0,0,0,16Zm88,32h-8V72a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0V96h8a8,8,0,0,0,0-16Z"/></svg>';
    const SPINNER = '<svg class="spin" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M136,32V64a8,8,0,0,1-16,0V32a8,8,0,0,1,16,0Zm37.25,58.75a8,8,0,0,0,5.66-2.35l22.63-22.62a8,8,0,0,0-11.32-11.32L167.6,77.09a8,8,0,0,0,5.65,13.66ZM224,120H192a8,8,0,0,0,0,16h32a8,8,0,0,0,0-16Zm-45.09,47.6a8,8,0,0,0-11.31,11.31l22.62,22.63a8,8,0,0,0,11.32-11.32ZM128,184a8,8,0,0,0-8,8v32a8,8,0,0,0,16,0V192A8,8,0,0,0,128,184ZM77.09,167.6,54.46,190.22a8,8,0,0,0,11.32,11.32L88.4,178.91A8,8,0,0,0,77.09,167.6ZM72,128a8,8,0,0,0-8-8H32a8,8,0,0,0,0,16H64A8,8,0,0,0,72,128ZM65.78,54.46A8,8,0,0,0,54.46,65.78L77.09,88.4A8,8,0,0,0,88.4,77.09Z"/></svg>';

    function flash(btn: HTMLElement) { const o = btn.style.color; btn.style.color = "var(--ember)"; setTimeout(() => { btn.style.color = o; }, 500); }

    function togglePlay(t: Take) {
      if (S.playing === t.id) { stopTone(); stopAudio(); S.playing = null; renderTakes(); kickMeter(); return; }
      S.playing = t.id; demoT0 = performance.now(); renderTakes(); kickMeter();
      if (t.buffer) { playBuffer(t); return; }   // real audio: onended clears the state
      stopAudio();
      const ms = reduce ? 800 : playTone(t);
      window.clearTimeout(t._to); t._to = window.setTimeout(() => { if (S.playing === t.id) { S.playing = null; renderTakes(); kickMeter(); } }, ms);
    }

    function download(t: Take, btn: HTMLElement) {
      flash(btn);
      if (!t.wav) return;   // demo takes have no bytes — the flash is the whole stub
      const blob = new Blob([t.wav], { type: "audio/wav" });
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      // the sample is named for what it is: "mel_sample_warm.wav", never "mel_warm_1.wav",
      // which would put a file on disk labelled as this session's take 1 that this session
      // did not produce.
      a.href = u; a.download = t.sample ? "mel_sample_" + t.mood + ".wav" : "mel_" + (t.persona || t.mood) + "_" + (t.seed ? t.seed.replace("#", "") : String(t.n)) + ".wav";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
    }

    function renderTakes() {
      // innerHTML rebuild strands keyboard focus on <body> — capture which control had it
      // (take id + op class) and restore onto the same control in the fresh DOM below.
      const prev = document.activeElement as HTMLElement | null;
      let restore: { id: number; cls: string } | null = null;
      if (prev && takesEl.contains(prev)) {
        const prevRow = prev.closest<HTMLElement>("[data-take]");
        const cls = ["play", "dl", "re", "rm"].find((cl) => prev.classList.contains(cl));
        if (prevRow && cls) restore = { id: Number(prevRow.dataset.take), cls };
      }
      takesEl.innerHTML = "";
      takes.forEach((t) => {
        const row = document.createElement("div");
        row.className = "take" + (S.playing === t.id ? " playing" : "");
        row.dataset.take = String(t.id);
        row.setAttribute("role", "listitem");
        const mood = MOODS.find((m) => m.key === t.mood) || MOODS[0];
        const tv = { mood: mood.label.toLowerCase(), energy: fmt(t.energy), lean: fmt(t.lean), seed: t.seed };
        row.innerHTML =
          // The sample is never "take N": it is not output of this session, and numbering it
          // alongside the visitor's own takes is exactly how it would be mistaken for one.
          '<button class="play" title="' + (t.sample ? fill(c.titles.sample, tv) : fill(t.seed ? c.titles.takeSeed : c.titles.take, tv)) + '" aria-label="' + (t.sample ? fill(c.a11y.playSample, { mood: mood.label }) : fill(c.a11y.playTake, { n: t.n, mood: mood.label })) + '">' + (S.playing === t.id ? PAUSE : PLAY) + "</button>" +
          // and it gets no pad-print: those coordinates are the pad position captured when a
          // take was generated, and nobody set a pad position for a clip made months ago. The
          // cell still has to exist or the row's 5-column grid shifts.
          (t.sample
            ? '<span class="pp pp-none" aria-hidden="true"></span>'
            : '<span class="pp" title="' + fill(c.titles.padPrint, tv) + '" aria-hidden="true"><i style="left:' + (15 + ((t.lean + 1) / 2) * 70).toFixed(1) + "%;top:" + (15 + (1 - t.energy) * 70).toFixed(1) + "%;background:" + mood.accent + '"></i></span>') +
          '<canvas class="wave"></canvas>' +
          '<span class="tm">' + mmss(t.dur) + "</span>" +
          '<div class="ops">' +
          (t.suspect ? '<span class="warn" title="' + c.suspectTitle + '">' + c.suspect + "</span>" : "") +
          // Download only where there are bytes to hand over. A placeholder take has none, so
          // the button used to flash ember and save nothing — a dead affordance drawn at the
          // same weight as a live one, and after the sample landed it was the row the visitor
          // did NOT make that worked. Same rule as the greyed regions: no false affordances.
          (t.wav ? '<button class="dl" aria-label="' + c.a11y.download + '">' + DL + "</button>" : "") +
          // no Regenerate on the sample — see Take.sample
          (t.sample ? "" : '<button class="re" aria-label="' + c.a11y.regenerate + '">' + RE + "</button>") +
          '<button class="rm" aria-label="' + c.a11y.remove + '">' + RM + "</button>" +
          "</div>";
        const wc = row.querySelector<HTMLCanvasElement>("canvas.wave")!;
        requestAnimationFrame(() => drawWave(wc, { textLen: t.text.length, energy: t.energy, accent: mood.accent, muted: cssVar("--txt-3") || "#7c736a", peaks: t.peaks }));
        row.querySelector(".play")!.addEventListener("click", () => togglePlay(t));
        row.querySelector(".rm")!.addEventListener("click", () => { takes = takes.filter((x) => x !== t); if (S.playing === t.id) { stopTone(); stopAudio(); S.playing = null; } renderTakes(); live.textContent = fill(c.status.takeRemoved, { n: t.n }); });
        row.querySelector(".re")?.addEventListener("click", () => regen(t));
        row.querySelector(".dl")?.addEventListener("click", (e) => download(t, e.currentTarget as HTMLElement));
        takesEl.appendChild(row);
      });
      if (restore) {
        // same control if its take survived; else the first row's same op; else Generate
        const target =
          takesEl.querySelector<HTMLElement>(`[data-take="${restore.id}"] .${restore.cls}`) ??
          takesEl.querySelector<HTMLElement>(`.take .${restore.cls}`) ?? gen;
        target.focus();
      }
    }

    // aria-disabled (not disabled): a disabled button drops keyboard focus to <body> mid-flow.
    // CSS kills pointer events while busy; the keyboard path is guarded in generate()/regen().
    const isBusy = () => busy;
    function setBusy(b: boolean) {
      busy = b;
      paintTransport();
      paintPend();   // the voice panel's upload/restore also lock while a take is in the booth
      if (b) live.textContent = c.status.working;
    }
    const estDur = (text: string) => Math.max(1.2, text.trim().split(/\s+/).length / 2.6);

    function addTake(t: Take) {
      takes.unshift(t);
      while (takes.length > MAX_TAKES) { const old = takes.pop()!; if (S.playing === old.id) { stopTone(); stopAudio(); S.playing = null; } }
      renderTakes(); togglePlay(t);
      const mood = MOODS.find((m) => m.key === t.mood);
      live.textContent = fill(c.status.takeReady, { n: t.n, mood: mood ? mood.label : t.mood });
    }

    // ── the seam, made real: one call against POST /api/v1/say (URL mode keeps the meta) ──
    // forceDraft: the post-upload hear-it take always uses tries:1, whatever Advanced says
    async function generateLive(text: string, moodKey: string, freshSeed: boolean, forceDraft = false) {
      setBusy(true);
      fail("");
      const audioEst = estDur(text);
      // the in-flight estimate is GENERATION time, not audio length: CSM runs ~3–4×
      // real-time, × tries, plus ASR overhead when text-check/timings are on (measured
      // 2026-07-18: short line ≈25 s draft, 50–57 s with verify). Rough on purpose —
      // elapsed is the honest number, and once it passes the estimate we stop showing one.
      const est = audioEst * 4 * (A.polish ? 3 : 1) + (A.verify ? 20 : 4) + (A.timings ? 8 : 0);
      const t0 = performance.now();
      durEl.textContent = "0:00 · ~" + mmss(est);
      window.clearInterval(tickT);
      tickT = window.setInterval(() => {
        const el = (performance.now() - t0) / 1000;
        durEl.textContent = el > est ? mmss(el) : mmss(el) + " · ~" + mmss(est);
      }, 1000);
      const ctl = new AbortController();
      reqCtl = ctl;
      const kill = window.setTimeout(() => ctl.abort(), 600_000);   // minutes, not seconds — real
      try {
        const sentSeed = freshSeed ? null : A.seed;   // Regenerate always rolls fresh
        const body: Record<string, unknown> = {
          text, persona: moodKey,
          tries: !forceDraft && A.polish ? 3 : 1,    // explicit: the server default is 2; draft IS tries:1
          verify: A.verify,
        };
        if (sentSeed != null) body.seed = sentSeed;
        if (A.timings) body.timestamps = true;
        if (A.breaths > 0) body.breaths = A.breaths;
        const r = await fetch(API + "/api/v1/say", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: ctl.signal,
        });
        if (r.status === 503) {
          window.clearTimeout(pollT); pollT = window.setTimeout(poll, 3000); setMode("warming");
          throw new Error(c.error.stillWarming);
        }
        let j: SayResponse;
        try { j = (await r.json()) as SayResponse; } catch { throw new Error("HTTP " + r.status); }
        if (!r.ok || j.ok === false || !j.url) {
          // no_voice = a voiceless build without its clip — route to the panel, not a raw error
          if (j.code === "no_voice") { routeToVoice(); throw new Error(c.voice.noVoiceErr); }
          throw new Error(j.error || j.detail || "HTTP " + r.status);
        }
        const wr = await fetch(API + j.url, { signal: ctl.signal });
        if (!wr.ok) throw new Error(fill(c.error.audioFetch, { status: wr.status }));
        const wav = await wr.arrayBuffer();
        // decode a COPY — decodeAudioData detaches its buffer and Download needs the bytes
        let buffer: AudioBuffer | undefined, pk: Float32Array | undefined;
        const ac = ACtor ? audioCtx() : null;
        if (ac) { buffer = await ac.decodeAudioData(wav.slice(0)); pk = peaksOf(buffer); }
        if (!alive) return;
        const meta = j.meta;
        const sd = meta && meta.seed != null ? meta.seed : sentSeed;
        const secs = typeof j.seconds === "number" ? j.seconds : buffer ? buffer.duration : audioEst;
        window.clearInterval(tickT);
        durEl.textContent = mmss(secs);
        addTake({
          id: ++seq, n: seq, text, energy: S.energy, lean: S.lean, mood: moodKey,
          seed: sd != null ? "#" + sd : "", dur: secs,
          persona: j.persona, wav, buffer, peaks: pk,
          suspect: ((meta && meta.verify_failed) || 0) > 0,
          words: Array.isArray(j.words) && j.words.length ? j.words : undefined,
        });
      } catch (e) {
        if (!alive) return;
        window.clearInterval(tickT);
        durEl.textContent = "";
        const name = e instanceof DOMException ? e.name : "";
        if (name === "AbortError" || name === "TimeoutError") fail(c.error.timedOutLong);
        else if (e instanceof TypeError) {
          // the link itself died mid-request — relink in the background
          fail(c.error.engineDown);
          setMode("offline"); window.clearTimeout(pollT); pollT = window.setTimeout(poll, 5000);
        } else fail(e instanceof Error ? e.message : String(e));
        // `fail` already announced the specific reason. This used to overwrite it with the
        // generic "Generation failed", so a screen-reader user got strictly less than the
        // sighted one: "Generation failed" instead of "the engine is not responding".
      } finally {
        window.clearTimeout(kill);
        reqCtl = null;
        if (alive) setBusy(false);
      }
    }

    // demo mode: the original stand-in shot (kept verbatim so the deployed page still operates)
    function generateDemo(text: string, mood: Mood, srcSeed?: string) {
      setBusy(true);
      const dur = estDur(text);
      durEl.textContent = mmss(dur);
      genTimer = window.setTimeout(() => {
        if (!alive) return;
        setBusy(false);
        addTake({ id: ++seq, n: seq, text, energy: S.energy, lean: S.lean, mood: mood.key, seed: srcSeed || ("#" + (1000 + Math.floor((text.length * 37 + seq * 61) % 9000))), dur });
      }, reduce ? 300 : 700 + Math.min(600, text.length * 3));
    }

    function generate() {
      if (isBusy()) return;
      // the state that cannot produce a take names itself rather than greying the button out
      // (no focus move: in setup the voice panel is already on screen directly below, and
      // yanking the caret into it decides for the visitor which half of the panel they need)
      if (!canGen()) { fail(blockedReason()); return; }
      // Empty field used to move the caret and say nothing at all — the one failure in the
      // console with no message anywhere, visible or announced. On a wide screen the textarea
      // is far enough from the button that a silent focus jump reads as "the button is
      // broken". Now it states the condition, like every other failure.
      const text = say.value.trim();
      if (!text) { fail(c.error.needText); say.focus(); return; }
      warmAudio(); // inside the gesture stack — the deferred first play inherits a running context
      const mood = nearestMood(S.energy, S.lean);
      if (mode === "live") void generateLive(text, mood.key, false);
      else generateDemo(text, mood);
    }
    function regen(src: Take) {
      // same text + same persona, seed omitted → a fresh roll of the same line (the contract's
      // Regenerate). Re-making an exact take needs no request — its bytes are already in hand.
      if (isBusy()) return;
      // Same rule as Generate (2026-07-26): a control that cannot answer says why. This used
      // to return in silence, which was survivable while demo could still make a take and is
      // not now — Regenerate sits on every take row, and on the deployed site every one of
      // them would have been a button that did nothing at all.
      if (!canGen()) { fail(blockedReason()); return; }
      warmAudio();
      const mood = MOODS.find((m) => m.key === src.mood) || MOODS[0];
      if (mode === "live") void generateLive(src.text, src.mood, true);
      else generateDemo(src.text, mood);
    }
    gen.addEventListener("click", generate);
    const onSayKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); generate(); } };
    say.addEventListener("keydown", onSayKey);
    // Cmd/Ctrl+Enter from anywhere on the page — but only while the studio is in view-ish;
    // scoped to document, removed on unmount.
    const onDocKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && document.activeElement !== say && root.contains(document.activeElement)) { e.preventDefault(); generate(); } };
    document.addEventListener("keydown", onDocKey);

    // ── the sample take ──────────────────────────────────────────────────────────────
    // One real take, already in the rack when you arrive. Without it the output half of the
    // instrument (waveform, duration, play transport, pad-print) does not exist until you
    // press something, and `.takes:empty` collapses the region entirely — which is most of
    // why the console read as bare.
    // Decoded through an OfflineAudioContext ON PURPOSE: decodeAudioData works there without
    // a user gesture and without instantiating a playback context, so this never trips the
    // autoplay policy and never logs the "AudioContext was not allowed to start" warning on
    // load. The real playback context is still built lazily on the first press, as before.
    // Fire-and-forget: every failure path leaves the console exactly as it was without one.
    async function seedSample() {
      try {
        const s = c.sample;
        const mood = MOODS.find((m) => m.key === s.mood);
        if (!mood) return;
        const r = await fetch(asset(s.src), { cache: "force-cache" });
        if (!r.ok || !alive) return;
        const bytes = await r.arrayBuffer();
        if (!alive) return;
        const OAC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
        if (!OAC) return;
        // decodeAudioData detaches the buffer it is handed, so keep Download its own copy
        const buffer = await new OAC(1, 1, 44100).decodeAudioData(bytes.slice(0));
        // LOSE THE RACE, DROP THE SAMPLE. warm.wav is ~290 KB and a demo generate lands in
        // ~1.0-1.3 s, so on a slow link the visitor can press GENERATE before this resolves.
        // Unshifting then put the sample ON TOP of their take — drawn as a filled ember wave
        // beside their grey placeholder — which is precisely "mistaken for output they just
        // produced". The sample's only job is to make an EMPTY rack not empty; if anything is
        // already there, it has no job. (`takes.some(t => t.sample)` also covers a StrictMode
        // double-mount, which is why the check is on the array rather than a flag.)
        if (!alive || takes.length) return;
        takes.unshift({
          // n: 0 and a FIXED NEGATIVE id — never a session number, and `seq` is untouched, so
          // the visitor's first generate is still "take 1". (Bumping seq here made it take 2,
          // which is the same impersonation problem one step removed: the rack implied a take
          // the visitor never made.) `seq` only ever counts up from 0, so -1 cannot collide,
          // and ids are used purely for identity — S.playing and the row's data-take.
          id: SAMPLE_ID, n: 0, text: s.text, energy: mood.arousal, lean: mood.lean, mood: mood.key,
          seed: "", dur: buffer.duration, buffer, peaks: peaksOf(buffer), wav: bytes, sample: true,
        });
        renderTakes();
      } catch { /* no sample; the console is exactly what it was before it */ }
    }

    refl(); renderTakes(); onSayInput();
    setVp(false); paintVoice(); paintPend();   // idempotent under StrictMode remounts too
    setMode("probing");
    void poll();
    void seedSample();

    // ── cleanup (unmount) ──
    return () => {
      alive = false;
      stopTone();
      stopAudio();
      reqCtl?.abort();
      if (meterRAF) cancelAnimationFrame(meterRAF);
      if (raRAF) cancelAnimationFrame(raRAF);
      window.clearTimeout(genTimer);
      window.clearTimeout(pollT);
      window.clearInterval(tickT);
      window.clearInterval(upTick);
      ro?.disconnect();
      takes.forEach((t) => window.clearTimeout(t._to));
      pad.removeEventListener("pointerdown", onPadDown);
      pad.removeEventListener("pointermove", onPadMove);
      pad.removeEventListener("pointerup", onPadUp);
      pad.removeEventListener("pointercancel", onPadUp);
      pad.removeEventListener("keydown", onPadKey);
      md.removeEventListener("change", onMood);
      say.removeEventListener("input", onSayInput);
      say.removeEventListener("keydown", onSayKey);
      gen.removeEventListener("click", generate);
      document.removeEventListener("keydown", onDocKey);
      root.removeEventListener("click", onDeadEvent, true);
      root.removeEventListener("keydown", onDeadEvent, true);
      advt.removeEventListener("click", onAdvT);
      qD.removeEventListener("click", onQD);
      qP.removeEventListener("click", onQP);
      seedIn.removeEventListener("input", onSeedIn);
      verT.removeEventListener("click", onVer);
      timT.removeEventListener("click", onTim);
      brDn.removeEventListener("click", onBrDn);
      brUp.removeEventListener("click", onBrUp);
      stopRec(true);   // discard: stops the mic tracks + the elapsed timer
      vOpenB.removeEventListener("click", onVOpen);
      vFileB.removeEventListener("click", onVFile);
      vIn.removeEventListener("change", onVIn);
      vRecB.removeEventListener("click", onVRec);
      vAud.removeEventListener("click", audition);
      vClear.removeEventListener("click", onVClear);
      vUp.removeEventListener("click", onVUp);
      vRestore.removeEventListener("click", onVRestore);
      vTr.removeEventListener("input", onVTr);
      if (actx) actx.close().catch(() => {});
    };
  }, []);

  // the frosted shell — static markup; the effect wires it and manages the takes subtree.
  return (
    <div className="mel-studio" data-studio-theme="dark" ref={rootRef}>
      {/* role=group (not application: that flips screen readers out of browse mode over
          what is mostly ordinary form controls) */}
      <div className="app" role="group" aria-label={c.a11y.app}>
        <div className="rail">
          <span className="brand">
            {/* a small soundwave mark — the tool is a voice */}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true"><path d="M3 12h1.5M20.5 12H22M7 8v8M11 4.5v15M15 7v10M19 9.5v5" /></svg>
            Mel <span className="sub">studio</span>
          </span>
          <span className="rail-sp" aria-hidden="true" />
          {/* described by the off-state whisper: in demo the drawer opens onto controls that
              are switched off, and this is where a screen reader hears why. The line is
              display:none in every other mode, so the description is simply empty there. */}
          {/* A STANDARD DISCLOSURE (2026-07-26, owner: "the Advanced feature button screams
              AI. There needs to be a more standard way for that button"). It was a bordered
              uppercase mono pill floating at the end of the rail — which is a chip, the exact
              shape the design law bans everywhere else in this console, and it did not look
              like a control that opens anything. This is the disclosure pattern every desktop
              UI has used for thirty years: a chevron and a word, no box, the chevron rotating
              to point at what it revealed. The rotation is the state, so no label change and
              no second colour are needed. */}
          <button className="advt" data-el="advt" aria-expanded="false" aria-controls="mel-adv">
            <svg className="advt-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5 L10.5 8 L6 12.5" /></svg>
            {c.adv.toggle}
          </button>
        </div>

        <div className="io">
          {/* no placeholder: the default line demonstrates the field ("Say something…" was an
              imperative, the shape the site retired); copy lives in content.ts */}
          <textarea data-el="say" maxLength={300} spellCheck={false} aria-label={c.a11y.say} defaultValue={c.defaultLine} />
          <span className="cc"><span data-el="cc">{c.defaultLine.length}</span></span>
        </div>

        <div className="rack">
          <div className="pad-cell">
            {/* The hint is a STATIC sibling, not written by setMode — a description built at
                runtime is how #mel-eng once resolved to stale text. */}
            <span id="mel-pad-hint" className="sr-only">{c.a11y.padHint}</span>
            <div className="pad" data-el="pad" tabIndex={0} role="slider" aria-label={c.a11y.pad} aria-describedby="mel-pad-hint" aria-valuemin={0} aria-valuemax={100} aria-valuenow={30} aria-valuetext={fill(c.a11y.padValue, { e: "0.30", lean: "-0.30" })}>
              <span className="pad-g pad-gx" /><span className="pad-g pad-gy" />
              <span className="pad-lab lit">{c.field.lit}</span><span className="pad-lab quiet">{c.field.quiet}</span>
              <span className="pad-lab held">{c.field.held}</span><span className="pad-lab leans">{c.field.leans}</span>
              <span className="pad-dot" data-el="pad-dot" />
            </div>
          </div>
          <div className="side">
            <div className="side-row">
              <span className="nm">{c.field.mood}</span>
              <div className="sel"><span className="swatch" data-el="md-sw" /><select data-el="md" aria-label={c.a11y.mood} /></div>
            </div>
            <div className="side-read">
              <span><i>{c.field.energy}</i> <b data-el="v-en">0.30</b></span>
              <span><i>{c.field.lean}</i> <b data-el="v-ln">-0.30</b></span>
            </div>
          </div>
        </div>

        {/* Advanced — the ONE toggle (design law). Hidden until opened; greyed and switched
            off in demo mode, where nothing in it can reach an engine — still readable, and
            still announced (see setDead). */}
        {/* data-open drives the 0fr → 1fr row transition (studio-console.css). Starts closed
            and inert; setAdv owns both from here. The inner .adv keeps the id the toggle's
            aria-controls points at. */}
        <div className="adv-wrap" data-el="adv-wrap" data-open="false" inert>
        <div className="adv" data-el="adv" id="mel-adv">
          <div className="adv-row">
            <span className="nm">{c.adv.quality}</span>
            <div className="seg" role="group" aria-label={c.a11y.quality}>
              <button data-el="q-draft" aria-pressed="true">{c.adv.draft}</button>
              <button data-el="q-polish" aria-pressed="false">{c.adv.polish}</button>
            </div>
          </div>
          <div className="adv-row">
            <span className="nm">{c.adv.seed}</span>
            <input data-el="seed" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder={c.adv.seedAuto} aria-label={c.a11y.seed} aria-describedby="mel-seed-hint" />
            <span id="mel-seed-hint" className="sr-only">{c.a11y.seedHint}</span>
          </div>
          <div className="adv-row">
            <span className="nm">{c.adv.verify}</span>
            <button className="tog" data-el="verify" role="switch" aria-checked="true" aria-label={c.a11y.verify}><i aria-hidden="true" /></button>
          </div>
          <div className="adv-row">
            <span className="nm">{c.adv.timings}</span>
            <button className="tog" data-el="timings" role="switch" aria-checked="false" aria-label={c.a11y.timings}><i aria-hidden="true" /></button>
          </div>
          <div className="adv-row">
            <span className="nm">{c.adv.breaths}</span>
            <div className="step"><button data-el="br-dn" aria-label={c.a11y.breathsDown}>–</button><span className="n" data-el="br-n">0</span><button data-el="br-up" aria-label={c.a11y.breathsUp}>+</button></div>
          </div>
          <div className="adv-row">
            <span className="nm">{c.voice.label}</span>
            <button className="vsm" data-el="v-open" aria-expanded="false" aria-controls="mel-vp">{c.voice.open}</button>
          </div>
        </div>
        </div>

        {/* Voice — the ONE panel behind the Advanced entry (design law: a single panel,
            never a wizard, never on the default surface). On a voiceless build
            ([data-mode="setup"]) this panel IS the console until a clip installs. */}
        <div className="vp" data-el="vp" id="mel-vp" role="group" aria-label={c.a11y.voiceSetup} hidden>
          <p className="vp-lead">{c.voice.setupLead}</p>
          {/* voice_ready is independent of the voice install — say so while the model loads */}
          <p className="vp-warm" data-el="v-warm" hidden>{c.voice.setupWarming}</p>
          <div className="vp-state">
            <span className="nm">{c.voice.label}</span>
            <b data-el="v-state">…</b>
            <button className="vsm" data-el="v-restore" hidden>{c.voice.restore}</button>
          </div>
          {/* ABOVE the buttons it governs (2026-07-26). The half of the old `guide` that
              constrains the clip has to be read before you pick one; it used to sit two
              elements below the transcript box, i.e. after both decisions it was about. */}
          <p className="vp-guide">{c.voice.clipSpec}</p>
          <div className="vp-src">
            <button className="vsm" data-el="v-file">{c.voice.pick}</button>
            <button className="vsm" data-el="v-rec">{c.voice.record}</button>
            {/* audio/* + explicit extensions: phone recorders hand over .m4a/.opus/.webm and
                the server's decoder judges, matching the CLI and TUI contract */}
            <input data-el="v-in" type="file" accept="audio/*,.wav,.flac,.mp3,.ogg,.oga,.m4a,.aac,.opus,.webm" hidden />
            <span className="vp-clip" data-el="v-clip" hidden>
              <button className="aud" data-el="v-aud" aria-label={c.a11y.playClip} hidden />
              <span data-el="v-name" />
              <button className="clr" data-el="v-clear" aria-label={c.a11y.discardClip}>×</button>
            </span>
          </div>
          <textarea data-el="v-tr" maxLength={1000} rows={2} spellCheck={false} aria-label={c.a11y.transcript} placeholder={c.voice.transcriptPh} />
          <p className="vp-guide">{c.voice.guide}</p>
          <div className="vp-act">
            <button className="vp-up" data-el="v-up" aria-disabled="true">{c.voice.upload}</button>
            <span className="vp-err" data-el="v-err" aria-live="polite" />
          </div>
          {/* Empty in the static export: refreshVoice() writes the edition's note once it
              knows which voice is installed. It used to ship `note` — the preset-voice
              sentence — so a BYO build asserted a preset it does not have for one frame
              before hydration. `vState` already ships "…" for exactly this window; the
              caveat should not be louder than the state. Empty collapses (`.vp-note:empty`). */}
          <p className="vp-note" data-el="v-note" />
        </div>

        <div className="transport">
          <canvas data-el="meter" width={84} height={24} aria-hidden="true" />
          <button className="gen" data-el="gen" aria-label={c.status.generate} aria-disabled="true">
            <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208,144a15.78,15.78,0,0,1-10.42,14.94l-51.65,19-19,51.61a15.92,15.92,0,0,1-29.88,0L78,178l-51.62-19a15.92,15.92,0,0,1,0-29.88L78,110l19-51.65a15.92,15.92,0,0,1,29.88,0l19,51.65,51.65,19A15.78,15.78,0,0,1,208,144ZM152,48h16V64a8,8,0,0,0,16,0V48h16a8,8,0,0,0,0-16H184V16a8,8,0,0,0-16,0V32H152a8,8,0,0,0,0,16Zm88,32h-8V72a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0V96h8a8,8,0,0,0,0-16Z" /></svg>
            <span data-el="gen-t">{c.status.generate}</span>
          </button>
          <span className="dur" data-el="dur" />
        </div>

        {/* the off-state whisper — visible in demo mode only (CSS via [data-mode]); pairs
            with the gray brand mark. One honest line, not a chip. */}
        <div className="eng" id="mel-eng">{c.engineOff}</div>

        {/* read-along strip: only while a take with word timings plays (aria-hidden — the
            audio itself is the accessible content; the strip is a visual echo) */}
        <div className="ra" data-el="ra" hidden aria-hidden="true" />
        {/* visible error line (announced via the live region below) */}
        <div className="err" data-el="err" />

        <div className="takes" data-el="takes" role="list" />
        {/* assistive announcements only (Working / take ready / removed) — no visual chrome */}
        <span data-el="live" aria-live="polite" className="sr-only" />
      </div>
    </div>
  );
}
