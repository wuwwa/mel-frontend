"use client";

import { useEffect, useRef } from "react";
import { studio } from "@/lib/content";

const c = studio.console;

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
 *  - demo — the probe fails (no reachable backend): the original WebAudio-tone stub,
 *    plus the off-state whisper (owner-approved 2026-07-18): the rail's brand mark sits
 *    gray (the power light), and one mono line under the transport reads "engine off ·
 *    takes here are sketches". When the API target is LOCAL the page keeps listening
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
    const API = c.backend;
    // is the API target this machine? (drives the quiet demo re-probe: a local engine may
    // simply not be running yet; a remote/deployed target will never appear mid-session)
    const LOCAL_API = (() => {
      try {
        const h = new URL(API || "/", window.location.href).hostname;
        return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
      } catch { return false; }
    })();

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

    // scope every lookup to THIS component's subtree (no global IDs)
    const $ = (name: string) => root.querySelector<HTMLElement>(`[data-el="${name}"]`)!;
    const say = $("say") as HTMLTextAreaElement, cc = $("cc");
    const vEn = $("v-en"), vLn = $("v-ln"), mdSw = $("md-sw");
    const pad = $("pad"), padDot = $("pad-dot");
    const md = $("md") as HTMLSelectElement;
    const gen = $("gen") as HTMLButtonElement, genT = $("gen-t"), durEl = $("dur");
    const takesEl = $("takes"), live = $("live"); // live = sr-only polite announcer
    const errEl = $("err"), ra = $("ra");
    const advt = $("advt") as HTMLButtonElement, advEl = $("adv");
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
      pad.setAttribute("aria-valuetext", "energy " + fmt(S.energy) + ", lean " + fmt(S.lean));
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
    const canGen = () => mode === "live" || mode === "demo";
    function paintTransport() {
      gen.setAttribute("aria-disabled", String(busy || !canGen()));
      const spin = busy || mode === "warming";
      const svg = gen.querySelector("svg"); if (svg) svg.outerHTML = spin ? SPINNER : SPARKLE;
      genT.textContent = busy ? "Working" : mode === "warming" ? "Warming" : "Generate";
    }
    function setMode(m: Mode) {
      const was = mode;
      mode = m;
      root!.dataset.mode = m;   // styling hook (hides Advanced in demo/probing; collapses the console in setup)
      if (was === "setup" && m !== "setup" && !advOpen) setVp(false);   // the panel returns to its drawer home
      paintTransport();
    }
    async function checkHealth(): Promise<"live" | "warming" | "down" | "setup"> {
      try {
        const r = await fetch(API + "/api/v1/health", { signal: AbortSignal.timeout(2500), cache: "no-store" });
        if (r.status === 503) return "warming";   // the model is loading
        if (!r.ok) return "down";                 // 404 etc. = no backend here (e.g. a same-origin build on static hosting) — demo, don't poll forever
        const j = (await r.json()) as { voice_ready?: boolean; voice_installed?: boolean };
        if (j.voice_installed === false) return "setup";   // voiceless BYO build — the cue for the setup surface
        return j.voice_ready ? "live" : "warming";
      } catch { return "down"; }
    }
    async function poll() {
      const h = await checkHealth();
      if (!alive) return;
      if (h === "live") {
        if (mode !== "live") {
          if (mode === "offline") errEl.textContent = "";   // the relink message has served
          setMode("live"); live.textContent = "Voice ready";
        }
        fireHear();   // a just-installed voice gets heard the moment the booth opens
        return;
      }
      if (h === "setup") {
        // voiceless build: the panel IS the console until a clip lands. No re-poll —
        // the only way out is our own upload, which re-probes.
        if (mode !== "setup") {
          errEl.textContent = "";
          setMode("setup"); setVp(true); void refreshVoice();
          live.textContent = "No voice installed yet";
        }
        return;
      }
      if (h === "warming") { setMode("warming"); pollT = window.setTimeout(poll, 3000); return; }
      // down: first probe failing means no backend at all — settle into demo. A LOCAL
      // target keeps quietly listening (the engine may simply not be running yet) and
      // self-links when it answers; a non-local target stays one-probe silent (the
      // deployed page). Losing an ESTABLISHED link is different — error line, fast retry.
      if (mode === "probing" || mode === "demo") {
        setMode("demo");
        if (LOCAL_API) pollT = window.setTimeout(poll, 10_000);
        return;
      }
      if (mode !== "offline") errEl.textContent = "backend unreachable — relinking";
      setMode("offline"); pollT = window.setTimeout(poll, 5000);
    }

    // ── Advanced drawer ──
    const onAdvT = () => {
      advOpen = !advOpen; advEl.hidden = !advOpen; advt.setAttribute("aria-expanded", String(advOpen));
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
    type VoiceInfo = { override?: { seconds?: number } | false; baked_voice?: boolean; voice_installed?: boolean };
    type Pend = { blob: Blob; name: string; seconds: number | null; buffer?: AudioBuffer };
    let V: VoiceInfo | null = null;      // last GET /api/v1/voice payload (drives the state line)
    let pend: Pend | null = null;        // the picked/recorded clip awaiting upload
    let upBusy = false;                  // a POST/DELETE in flight
    let vpOpen = false;
    let wantHear = false;                // set on a successful upload; fires one draft take at the next "live"
    let audSrc: AudioBufferSourceNode | null = null;   // the pending clip auditioning
    let rec: { stream: MediaStream; src: MediaStreamAudioSourceNode; proc: ScriptProcessorNode; sink: GainNode; chunks: Float32Array[]; samples: number; sr: number; timer: number } | null = null;

    function setVp(open: boolean) {
      vpOpen = open;
      vp.hidden = !open && mode !== "setup";   // setup keeps the panel up regardless
      vOpenB.setAttribute("aria-expanded", String(open));
    }
    const vperr = (msg: string) => { vErr.textContent = msg; };
    const fmtSec = (s: number) => s.toFixed(1) + " s";
    function paintVoice() {
      const ov = V && V.override && typeof V.override === "object" ? V.override : null;
      const cust = ov ? c.voice.customShort + " · " + fmtSec(ov.seconds || 0) : null;
      vState.textContent = !V ? "…" : cust ? cust : V.baked_voice ? c.voice.statePreset : c.voice.stateNone;
      vOpenB.textContent = cust || c.voice.open;
      vRestore.hidden = !ov;
      vRestore.textContent = V && V.baked_voice ? c.voice.restore : c.voice.remove;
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
      vUp.textContent = upBusy ? c.voice.uploading : c.voice.upload;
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
      const s = ac.createBufferSource(); s.buffer = pend.buffer; s.connect(ac.destination);
      s.onended = () => { if (audSrc === s) audSrc = null; if (alive) paintPend(); };
      audSrc = s; s.start(); paintPend();
    }
    async function uploadVoice() {
      if (!pend || upBusy || rec || busy) return;
      const tr = vTr.value.trim();
      if (!tr) { vperr(c.voice.needTranscript); vTr.focus(); return; }
      if (pend.seconds != null && pend.seconds < 3) { vperr(c.voice.tooShort); return; }
      if (pend.seconds != null && pend.seconds > 40) { vperr(c.voice.tooLong); return; }
      upBusy = true; vperr(""); paintPend();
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
        live.textContent = "Voice installed";
        wantHear = true;
        await refreshVoice();
        if (!alive) return;
        if (mode === "setup") { window.clearTimeout(pollT); void poll(); }   // the console un-collapses
        else fireHear();
      } catch (e) {
        if (!alive) return;
        wantHear = false;
        const name = e instanceof DOMException ? e.name : "";
        vperr(name === "AbortError" || name === "TimeoutError" ? "timed out" : e instanceof TypeError ? "backend unreachable" : e instanceof Error ? e.message : String(e));
      } finally {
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
        live.textContent = "Preset voice restored";
        await refreshVoice();
        if (!alive) return;
        window.clearTimeout(pollT); void poll();   // BYO build: this collapses back to setup
      } catch (e) {
        if (!alive) return;
        vperr(e instanceof TypeError ? "backend unreachable" : e instanceof Error ? e.message : String(e));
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
    // resting ruler height — the old 0.04 floor drew ~1px ghosts at 0.35 alpha and the idle
    // meter read as a blank, broken pill beside GENERATE. Gently sine-shaped so at rest it
    // reads as a level scale, never a solid strip; idle bars stay gray, never ember.
    const IDLE = 0.13;
    const restAt = (i: number) => IDLE * (0.7 + 0.3 * Math.sin((i / (bars - 1)) * Math.PI));
    const lvl = Array.from({ length: bars }, (_, i) => restAt(i));
    const cssVar = (v: string) => getComputedStyle(root!).getPropertyValue(v).trim();
    const mCol = { g: "#7c736a", em: "#e8963c" };
    const refreshMeterColors = () => { mCol.g = cssVar("--txt-3") || mCol.g; mCol.em = cssVar("--ember") || mCol.em; };
    refreshMeterColors();
    let meterRAF = 0;
    let freq: Uint8Array<ArrayBuffer> | null = null;  // analyser scratch (live playback only)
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
            : (reduce ? 0.2 + 0.6 * Math.sin((i / (bars - 1)) * Math.PI) : 0.15 + Math.random() * 0.85) * (0.5 + S.energy * 0.6)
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
    type WaveParams = { textLen: number; energy: number; accent: string; peaks?: Float32Array };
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
        const n = Math.max(48, Math.min(160, p.textLen * 2)); const rnd = mulberry(((p.textLen * 97) | 0) ^ ((p.energy * 1000) | 0));
        const bw = cw / n;
        for (let i = 0; i < n; i++) {
          const env = Math.sin((i / n) * Math.PI);
          const amp = (0.25 + rnd() * 0.75) * env * (0.5 + p.energy * 0.7) * mid;
          ctx.fillStyle = p.accent; ctx.globalAlpha = 0.42 + (amp / mid) * 0.4;
          ctx.fillRect(i * bw, mid - amp, Math.max(0.6, bw * 0.62), amp * 2);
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
    function stopTone() { if (curNode) { try { curNode.stop(); } catch { /* already stopped */ } curNode = null; } }
    function stopAudio() {
      if (curSrc) { curSrc.onended = null; try { curSrc.stop(); } catch { /* already stopped */ } curSrc = null; }
      if (audSrc) { const s = audSrc; audSrc = null; try { s.stop(); } catch { /* already stopped */ } }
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
      curNode = o; return t.dur * 1000;
    }
    function playBuffer(t: Take) {
      const ac = audioCtx(); if (!ac || !t.buffer) return;
      stopTone(); stopAudio();
      const src = ac.createBufferSource(); src.buffer = t.buffer;
      if (!analyser) { analyser = ac.createAnalyser(); analyser.fftSize = 64; analyser.smoothingTimeConstant = 0.5; analyser.connect(ac.destination); }
      src.connect(analyser);
      src.onended = () => { if (S.playing === t.id) { S.playing = null; renderTakes(); kickMeter(); } stopReadalong(); };
      playT0 = ac.currentTime; liveOut = true; curSrc = src;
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
      S.playing = t.id; renderTakes(); kickMeter();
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
      a.href = u; a.download = "mel_" + (t.persona || t.mood) + "_" + (t.seed ? t.seed.replace("#", "") : String(t.n)) + ".wav";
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
        row.innerHTML =
          '<button class="play" title="' + mood.label.toLowerCase() + " · e " + fmt(t.energy) + (t.seed ? " · " + t.seed : "") + '" aria-label="Play take ' + t.n + ", " + mood.label + '">' + (S.playing === t.id ? PAUSE : PLAY) + "</button>" +
          '<span class="pp" title="energy ' + fmt(t.energy) + " · lean " + fmt(t.lean) + '" aria-hidden="true"><i style="left:' + (15 + ((t.lean + 1) / 2) * 70).toFixed(1) + "%;top:" + (15 + (1 - t.energy) * 70).toFixed(1) + "%;background:" + mood.accent + '"></i></span>' +
          '<canvas class="wave"></canvas>' +
          '<span class="tm">' + mmss(t.dur) + "</span>" +
          '<div class="ops">' +
          (t.suspect ? '<span class="warn" title="text-check heard a mismatch even after retries — listen before trusting this take">' + c.suspect + "</span>" : "") +
          '<button class="dl" aria-label="Download">' + DL + "</button>" +
          '<button class="re" aria-label="Regenerate">' + RE + "</button>" +
          '<button class="rm" aria-label="Remove">' + RM + "</button>" +
          "</div>";
        const wc = row.querySelector<HTMLCanvasElement>("canvas.wave")!;
        requestAnimationFrame(() => drawWave(wc, { textLen: t.text.length, energy: t.energy, accent: mood.accent, peaks: t.peaks }));
        row.querySelector(".play")!.addEventListener("click", () => togglePlay(t));
        row.querySelector(".rm")!.addEventListener("click", () => { takes = takes.filter((x) => x !== t); if (S.playing === t.id) { stopTone(); stopAudio(); S.playing = null; } renderTakes(); live.textContent = `Take ${t.n} removed`; });
        row.querySelector(".re")!.addEventListener("click", () => regen(t));
        row.querySelector(".dl")!.addEventListener("click", (e) => download(t, e.currentTarget as HTMLElement));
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
      if (b) live.textContent = "Working";
    }
    const estDur = (text: string) => Math.max(1.2, text.trim().split(/\s+/).length / 2.6);

    function addTake(t: Take) {
      takes.unshift(t);
      while (takes.length > MAX_TAKES) { const old = takes.pop()!; if (S.playing === old.id) { stopTone(); stopAudio(); S.playing = null; } }
      renderTakes(); togglePlay(t);
      const mood = MOODS.find((m) => m.key === t.mood);
      live.textContent = `Take ${t.n} ready, ${mood ? mood.label : t.mood}`;
    }

    // ── the seam, made real: one call against POST /api/v1/say (URL mode keeps the meta) ──
    // forceDraft: the post-upload hear-it take always uses tries:1, whatever Advanced says
    async function generateLive(text: string, moodKey: string, freshSeed: boolean, forceDraft = false) {
      setBusy(true);
      errEl.textContent = "";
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
          throw new Error("the voice is still warming up");
        }
        let j: SayResponse;
        try { j = (await r.json()) as SayResponse; } catch { throw new Error("HTTP " + r.status); }
        if (!r.ok || j.ok === false || !j.url) {
          // no_voice = a voiceless build without its clip — route to the panel, not a raw error
          if (j.code === "no_voice") { routeToVoice(); throw new Error(c.voice.noVoiceErr); }
          throw new Error(j.error || j.detail || "HTTP " + r.status);
        }
        const wr = await fetch(API + j.url, { signal: ctl.signal });
        if (!wr.ok) throw new Error("audio fetch failed (HTTP " + wr.status + ")");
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
        if (name === "AbortError" || name === "TimeoutError") errEl.textContent = "timed out after 10 minutes";
        else if (e instanceof TypeError) {
          // the link itself died mid-request — relink in the background
          errEl.textContent = "backend unreachable — relinking";
          setMode("offline"); window.clearTimeout(pollT); pollT = window.setTimeout(poll, 5000);
        } else errEl.textContent = e instanceof Error ? e.message : String(e);
        live.textContent = "Generation failed";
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
      if (isBusy() || !canGen()) return;
      const text = say.value.trim(); if (!text) { say.focus(); return; }
      warmAudio(); // inside the gesture stack — the deferred first play inherits a running context
      const mood = nearestMood(S.energy, S.lean);
      if (mode === "live") void generateLive(text, mood.key, false);
      else generateDemo(text, mood);
    }
    function regen(src: Take) {
      // same text + same persona, seed omitted → a fresh roll of the same line (the contract's
      // Regenerate). Re-making an exact take needs no request — its bytes are already in hand.
      if (isBusy() || !canGen()) return;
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

    refl(); renderTakes(); onSayInput();
    setVp(false); paintVoice(); paintPend();   // idempotent under StrictMode remounts too
    setMode("probing");
    void poll();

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
      <div className="app" role="group" aria-label="Mel voice synthesis console">
        <div className="rail">
          <span className="brand">
            {/* a small soundwave mark — the tool is a voice; NOT an asterisk/sunburst emblem */}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true"><path d="M3 12h1.5M20.5 12H22M7 8v8M11 4.5v15M15 7v10M19 9.5v5" /></svg>
            Mel <span className="sub">studio</span>
          </span>
          <span className="rail-sp" aria-hidden="true" />
          <button className="advt" data-el="advt" aria-expanded="false" aria-controls="mel-adv">{c.adv.toggle}</button>
        </div>

        <div className="io">
          {/* no placeholder: the default line demonstrates the field ("Say something…" was an
              imperative, the shape the site retired); copy lives in content.ts */}
          <textarea data-el="say" maxLength={300} spellCheck={false} aria-label="Text to speak" defaultValue={c.defaultLine} />
          <span className="cc"><span data-el="cc">{c.defaultLine.length}</span></span>
        </div>

        <div className="rack">
          <div className="pad-cell">
            <div className="pad" data-el="pad" tabIndex={0} role="slider" aria-label="Voice field. Left and right sets lean; up and down sets energy." aria-valuemin={0} aria-valuemax={100} aria-valuenow={30} aria-valuetext="energy 0.30, lean -0.30">
              <span className="pad-g pad-gx" /><span className="pad-g pad-gy" />
              <span className="pad-lab lit">lit</span><span className="pad-lab quiet">quiet</span>
              <span className="pad-lab held">held</span><span className="pad-lab leans">leans</span>
              <span className="pad-dot" data-el="pad-dot" />
            </div>
          </div>
          <div className="side">
            <div className="side-row">
              <span className="nm">mood</span>
              <div className="sel"><span className="swatch" data-el="md-sw" /><select data-el="md" aria-label="Mood" /></div>
            </div>
            <div className="side-read">
              <span><i>energy</i> <b data-el="v-en">0.30</b></span>
              <span><i>lean</i> <b data-el="v-ln">-0.30</b></span>
            </div>
          </div>
        </div>

        {/* Advanced — the ONE toggle (design law). Hidden until opened; absent in demo mode. */}
        <div className="adv" data-el="adv" id="mel-adv" hidden>
          <div className="adv-row">
            <span className="nm">{c.adv.quality}</span>
            <div className="seg" role="group" aria-label="Quality">
              <button data-el="q-draft" aria-pressed="true">{c.adv.draft}</button>
              <button data-el="q-polish" aria-pressed="false">{c.adv.polish}</button>
            </div>
          </div>
          <div className="adv-row">
            <span className="nm">{c.adv.seed}</span>
            <input data-el="seed" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder={c.adv.seedAuto} aria-label="Seed. Blank rolls fresh; the same seed re-makes the exact take." />
          </div>
          <div className="adv-row">
            <span className="nm">{c.adv.verify}</span>
            <button className="tog" data-el="verify" role="switch" aria-checked="true" aria-label="Text check: transcribe each sentence and re-roll garble"><i aria-hidden="true" /></button>
          </div>
          <div className="adv-row">
            <span className="nm">{c.adv.timings}</span>
            <button className="tog" data-el="timings" role="switch" aria-checked="false" aria-label="Word timings: read along during playback"><i aria-hidden="true" /></button>
          </div>
          <div className="adv-row">
            <span className="nm">{c.adv.breaths}</span>
            <div className="step"><button data-el="br-dn" aria-label="Fewer breaths">–</button><span className="n" data-el="br-n">0</span><button data-el="br-up" aria-label="More breaths">+</button></div>
          </div>
          <div className="adv-row">
            <span className="nm">{c.voice.label}</span>
            <button className="vsm" data-el="v-open" aria-expanded="false" aria-controls="mel-vp">{c.voice.open}</button>
          </div>
        </div>

        {/* Voice — the ONE panel behind the Advanced entry (design law: a single panel,
            never a wizard, never on the default surface). On a voiceless build
            ([data-mode="setup"]) this panel IS the console until a clip installs. */}
        <div className="vp" data-el="vp" id="mel-vp" role="group" aria-label="Voice setup" hidden>
          <p className="vp-lead">{c.voice.setupLead}</p>
          <div className="vp-state">
            <span className="nm">{c.voice.label}</span>
            <b data-el="v-state">…</b>
            <button className="vsm" data-el="v-restore" hidden>{c.voice.restore}</button>
          </div>
          <div className="vp-src">
            <button className="vsm" data-el="v-file">{c.voice.pick}</button>
            <button className="vsm" data-el="v-rec">{c.voice.record}</button>
            <input data-el="v-in" type="file" accept="audio/wav,audio/x-wav,audio/flac,audio/mpeg,audio/ogg,.wav,.flac,.mp3,.ogg" hidden />
            <span className="vp-clip" data-el="v-clip" hidden>
              <button className="aud" data-el="v-aud" aria-label="Play the clip" hidden />
              <span data-el="v-name" />
              <button className="clr" data-el="v-clear" aria-label="Discard the clip">×</button>
            </span>
          </div>
          <textarea data-el="v-tr" maxLength={1000} rows={2} spellCheck={false} aria-label="Transcript. Type exactly what the clip says." placeholder={c.voice.transcriptPh} />
          <p className="vp-guide">{c.voice.guide}</p>
          <div className="vp-act">
            <button className="vp-up" data-el="v-up" aria-disabled="true">{c.voice.upload}</button>
            <span className="vp-err" data-el="v-err" aria-live="polite" />
          </div>
          <p className="vp-note">{c.voice.note}</p>
        </div>

        <div className="transport">
          <canvas data-el="meter" width={84} height={24} aria-hidden="true" />
          <button className="gen" data-el="gen" aria-label="Generate" aria-disabled="true">
            <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208,144a15.78,15.78,0,0,1-10.42,14.94l-51.65,19-19,51.61a15.92,15.92,0,0,1-29.88,0L78,178l-51.62-19a15.92,15.92,0,0,1,0-29.88L78,110l19-51.65a15.92,15.92,0,0,1,29.88,0l19,51.65,51.65,19A15.78,15.78,0,0,1,208,144ZM152,48h16V64a8,8,0,0,0,16,0V48h16a8,8,0,0,0,0-16H184V16a8,8,0,0,0-16,0V32H152a8,8,0,0,0,0,16Zm88,32h-8V72a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0V96h8a8,8,0,0,0,0-16Z" /></svg>
            <span data-el="gen-t">Generate</span>
          </button>
          <span className="dur" data-el="dur" />
        </div>

        {/* the off-state whisper — visible in demo mode only (CSS via [data-mode]); pairs
            with the gray brand mark. One honest line, not a chip. */}
        <div className="eng">{c.engineOff}</div>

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
