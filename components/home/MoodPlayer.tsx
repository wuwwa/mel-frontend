"use client";

import { useCallback, useEffect, useId, useRef, useState, type PointerEvent as RPointerEvent, type KeyboardEvent as RKeyboardEvent } from "react";

import { linesOf, REPLY, type Line, type VoiceData } from "@/lib/spoken-lines";
import { createAttention, type ScreenPoint } from "@/lib/orb-attention";
import { playLine, unlockVoice, voiceLevel, warmLine, type LineEnding, type Playback } from "@/lib/voice-player";
import {
  type Triple, type PaintEngine, type OrbDesign, GL_OPTS, orbPaint, DEFAULT_DESIGN,
  genPalette, rgb01, mixTriple, idleDrift,
} from "@/lib/orb-paint";


const DOUBLE_PRESS_MS = 400;
const TOUCH_SCROLL_SLOP_PX = 10;
const HOVER_LEAN = 0.65;
const VOICE_SWELL = 0.035;
const FLOW_SPEED = 0.88;
const DRIFT_PER_FRAME = 0.0115;
const HALO = { rest: 0.55, speaking: 0.3, voice: 0.15 };
const VISIBLE_COLOUR_STEP = 6;
const VISIBLE_HALO_STEP = 0.01;
const COLOUR_HOLD_MS = { finished: 3200, interrupted: 600, failed: 600 } satisfies Record<LineEnding, number>;

const DISC_EDGE = "radial-gradient(circle closest-side, #000 95.5%, transparent 96.5%)";
const DISC_MASK = { maskImage: DISC_EDGE, WebkitMaskImage: DISC_EDGE };
const RESTING_SILK = { ...DISC_MASK, background: "radial-gradient(circle at 50% 44%, #c79243, #7a5524 50%, #0f0d0d 100%)" };


const mixPalette = (from: Triple[], to: Triple[], amount: number) => from.map((stop, i) => mixTriple(stop, to[i], amount));
const restingAccents = (voice: VoiceData) => [...voice.restingAccents];
const paletteOf = (accent: string) => genPalette(rgb01(accent) ?? [1, 1, 1]);

export function MoodPlayer({ voice: v }: { voice: VoiceData }) {
  const engine: PaintEngine = orbPaint;
  const { reach: r } = v;
  const lines = linesOf(v);

  const playbackRef = useRef<Playback | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<{ colour: number[]; strength: number }>({ colour: [0, 0, 0], strength: 0 });
  const rafRef = useRef<number>(0);
  const lastPaintRef = useRef<number>(0);
  const tierRef = useRef<number>(0);
  const slowRef = useRef<{ slow: number; total: number }>({ slow: 0, total: 0 });
  const recovRef = useRef<{ attempts: number; clean: number }>({ attempts: 0, clean: 0 });
  const phaseRef = useRef<number>(0);
  const flowRef = useRef<number>(0);
  const orbitRef = useRef<number>(0);
  const lastTsRef = useRef<number>(0);
  const levelRef = useRef<number>(0);
  const energyRef = useRef<number>(0.5);
  const paletteRef = useRef<Triple[] | null>(null);
  const glowEnvRef = useRef<number>(0);
  const playEnvRef = useRef<number>(0);
  const idleAccentsRef = useRef<string[]>(restingAccents(v));
  const inViewRef = useRef<boolean>(true);
  const reducedRef = useRef<boolean>(false);
  const playingRef = useRef<boolean>(false);
  const colouredByRef = useRef<Line | null>(null);
  const reachedRef = useRef<Line | null>(null);
  const nextRef = useRef<number>(0);
  const releaseTimerRef = useRef<number>(0);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastPressRef = useRef<number>(-Infinity);
  const speakingRef = useRef<Line | null>(null);
  const designRef = useRef<OrbDesign>({ ...(v.design ?? DEFAULT_DESIGN) });
  const designTargetRef = useRef<OrbDesign>({ ...(v.design ?? DEFAULT_DESIGN) });
  const lastSpokenRef = useRef<Line | null>(null);

  const [attention] = useState(createAttention);
  const pointerRef = useRef<ScreenPoint | null>(null);
  const pressEnvRef = useRef<number>(0);
  const afterglowRef = useRef<number>(0);
  const warmedRef = useRef<boolean>(false);
  const warmTimersRef = useRef<number[]>([]);

  const glRef = useRef<object | null>(null);
  const glCtxRef = useRef<WebGL2RenderingContext | null>(null);
  const glLostRef = useRef<boolean>(false);
  const recoverRef = useRef<number>(0);
  const rebirthsRef = useRef<number>(0);
  const markLostRef = useRef<() => void>(() => {});
  const ctx2dRef = useRef<CanvasRenderingContext2D | null>(null);
  const modeRef = useRef<"gl" | "2d" | "none" | null>(null);

  const [playing, setPlaying] = useState(false);
  const [speaking, setSpeaking] = useState<Line | null>(null);
  const [announce, setAnnounce] = useState("");
  const [glLost, setGlLost] = useState(false);
  const [glEpoch, setGlEpoch] = useState(0);
  const rosterId = useId();

  function warmInTurn(clips: Array<string | undefined>) {
    clips.filter((src): src is string => !!src).forEach((src, i) => {
      warmTimersRef.current.push(window.setTimeout(() => warmLine(src), 250 * (i + 1)));
    });
  }

  function hush() {
    playbackRef.current?.stop();
  }

  function settle(ending: LineEnding) {
    playbackRef.current = null;
    playingRef.current = false;
    setPlaying(false);
    if (ending === "finished" && !reducedRef.current) afterglowRef.current = 1;
    if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
    speakingRef.current = null;
    setSpeaking(null);
    releaseTimerRef.current = window.setTimeout(releaseColour, COLOUR_HOLD_MS[ending]);
    kick();
  }

  function releaseColour() {
    releaseTimerRef.current = 0;
    colouredByRef.current = null;
    kick();
  }

  function speak(line: Line) {
    playbackRef.current = playLine({
      src: line.src,
      onStart: () => { playingRef.current = true; setPlaying(true); kick(); },
      onEnd: settle,
    });
    speakingRef.current = line;
    setSpeaking(line);
    if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
    releaseTimerRef.current = 0;
  }

  const syncSize = useCallback((): boolean => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w <= 0 || h <= 0) return false;
    const T = tierRef.current;
    const ssFloor = T === 0 ? 2 : T === 1 ? 1.15 : 1;
    const ssCap = T === 0 ? 2 : T === 1 ? 1.5 : 1.15;
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, ssFloor), ssCap);
    const W = Math.max(1, Math.round(w * dpr));
    const H = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    return true;
  }, []);

  const castHalo = useCallback((paint: Triple, strength: number) => {
    const orb = orbRef.current, halo = haloRef.current;
    if (!orb) return;
    const colour = paint.map((channel) => Math.round(channel * 255));
    if (colour.reduce((sum, channel, i) => sum + Math.abs(channel - halo.colour[i]), 0) > VISIBLE_COLOUR_STEP) {
      halo.colour = colour;
      orb.style.setProperty("--halo-colour", colour.join(" "));
    }
    if (Math.abs(strength - halo.strength) > VISIBLE_HALO_STEP) {
      halo.strength = strength;
      orb.style.setProperty("--halo-strength", strength.toFixed(2));
    }
  }, []);

  const draw = useCallback((now: number) => {
    rafRef.current = 0;
    if (!inViewRef.current) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const mode = modeRef.current;
    if (mode === null) { if (inViewRef.current) rafRef.current = requestAnimationFrame(draw); return; }
    if (mode === "none") return;

    const engaged = playingRef.current || reachedRef.current !== null
      || pressEnvRef.current > 0.001 || playEnvRef.current > 0.001 || glowEnvRef.current > 0.001
      || afterglowRef.current > 0.001 || attention.isStirred();
    const capMs = engaged ? 15.5 : 32;
    const since = now - lastPaintRef.current;
    if (since < capMs) {
      if (inViewRef.current) rafRef.current = requestAnimationFrame(draw);
      return;
    }
    if (since < 250) {
      const s = slowRef.current;
      s.total++;
      if (since > capMs + 14) s.slow++;
      if (s.total >= 48) {
        const rc = recovRef.current;
        if (s.slow >= 12 && tierRef.current < 2) {
          tierRef.current++;
          rc.attempts = Math.min(4, rc.attempts + 1);
          rc.clean = 0;
          try { sessionStorage.setItem("mel-orb-tier", String(tierRef.current)); } catch {}
        } else if (s.slow === 0 && tierRef.current > 0) {
          rc.clean++;
          if (rc.clean >= (4 << rc.attempts)) {
            rc.clean = 0;
            tierRef.current--;
            try { sessionStorage.setItem("mel-orb-tier", String(tierRef.current)); } catch {}
          }
        } else {
          rc.clean = 0;
        }
        s.slow = 0; s.total = 0;
      }
    }
    lastPaintRef.current = now;

    const last = lastTsRef.current;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    lastTsRef.current = now;
    const dts = dt * 60;

    if (!syncSize()) { rafRef.current = requestAnimationFrame(draw); return; }
    const W = canvas.width, H = canvas.height;

    const playing = playingRef.current;
    const cur = colouredByRef.current;

    const targetE = cur ? cur.arousal : 0.5;
    energyRef.current += (targetE - energyRef.current) * Math.min(1, 0.02 * dts);
    const energy = energyRef.current;

    const target = playing ? voiceLevel() : 0;
    const lv = levelRef.current;
    const k = Math.min(1, (target > lv ? 0.22 : 0.1) * dts);
    levelRef.current = lv + (target - lv) * k;
    const level = levelRef.current;

    {
      const ge = glowEnvRef.current;
      glowEnvRef.current = ge + (level - ge) * Math.min(1, (level > ge ? 0.18 : 0.07) * dts);
      const pe = playEnvRef.current;
      playEnvRef.current = pe + ((playing ? 1 : 0) - pe) * Math.min(1, 0.06 * dts);
      pressEnvRef.current += (0 - pressEnvRef.current) * Math.min(1, 0.07 * dts);
      afterglowRef.current += (0 - afterglowRef.current) * Math.min(1, 0.05 * dts);
    }
    {
      const d = designRef.current, dtgt = designTargetRef.current;
      const dk = reducedRef.current ? 1 : Math.min(1, 0.04 * dts);
      d.flowScale += (dtgt.flowScale - d.flowScale) * dk;
      d.warpAmp += (dtgt.warpAmp - d.warpAmp) * dk;
      d.swirl += (dtgt.swirl - d.swirl) * dk;
      d.anchorSpread += (dtgt.anchorSpread - d.anchorSpread) * dk;
      d.orbitSpeed += (dtgt.orbitSpeed - d.orbitSpeed) * dk;
      d.sheen += (dtgt.sheen - d.sheen) * dk;
      d.grain += (dtgt.grain - d.grain) * dk;
      d.dim += (dtgt.dim - d.dim) * dk;
      d.petals = dtgt.petals; d.lobe = dtgt.lobe;
    }
    const glow = Math.pow(Math.min(1, glowEnvRef.current), 0.8);
    const playEnv = playEnvRef.current;
    const strike = reducedRef.current ? 0 : pressEnvRef.current;
    const ag = reducedRef.current ? 0 : afterglowRef.current;
    const glowV = Math.min(1, glow + strike * 0.16 + ag * 0.16);
    const playV = playEnv;

    {
      const rm = reducedRef.current && !playing ? 0.16 : 1;
      phaseRef.current += DRIFT_PER_FRAME * dts * rm;
      const flowed = dt * FLOW_SPEED * rm;
      flowRef.current += flowed;
      orbitRef.current += flowed * designRef.current.orbitSpeed;
    }
    const flow = flowRef.current;

    const drift = paletteOf(idleDrift(idleAccentsRef.current, phaseRef.current));
    const restingPalette = cur ? paletteOf(cur.accent) : drift;
    const reachedAccent = playing ? undefined : reachedRef.current?.accent;
    const targetPalette = reachedAccent ? mixPalette(restingPalette, paletteOf(reachedAccent), HOVER_LEAN) : restingPalette;
    const snaps = !paletteRef.current || (reducedRef.current && !playing);
    const settleRate = Math.min(1, (reachedAccent ? 0.09 : cur ? 0.045 : 0.022) * dts);
    const pal = snaps ? targetPalette : mixPalette(paletteRef.current!, targetPalette, settleRate);
    paletteRef.current = pal;
    castHalo(pal[0], HALO.rest + HALO.speaking * playEnv + (reducedRef.current ? 0 : HALO.voice * level));
    canvas.style.transform = reducedRef.current ? "" : `scale(${(1 + VOICE_SWELL * level).toFixed(4)})`;

    const attending = reducedRef.current ? attention.rest() : attention.step(pointerRef.current, canvas.getBoundingClientRect(), dt);

    if (mode === "gl" && !glLostRef.current && glCtxRef.current?.isContextLost()) {
      markLostRef.current();
    }

    if (mode === "gl" && glRef.current && !glLostRef.current) {
      engine.renderGL(glRef.current, W, H, flow, glowV, energy, playV, pal, designRef.current, 1, attending, orbitRef.current);
    } else if (mode === "2d" && ctx2dRef.current) {
      engine.render2D(ctx2dRef.current, W, H, flow, glowV, energy, playV, pal);
    }

    if (inViewRef.current) {
      rafRef.current = requestAnimationFrame(draw);
    }
  }, [engine, syncSize, attention, castHalo]);

  const kick = useCallback(() => {
    if (!rafRef.current && inViewRef.current) rafRef.current = requestAnimationFrame(draw);
  }, [draw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let retryId = 0;
    let loseExt: WEBGL_lose_context | null = null;

    const rebuild = () => {
      const gl = glCtxRef.current;
      if (!gl || gl.isContextLost()) return;
      if (glRef.current) return;
      const st = engine.buildGL(gl);
      if (!st) return;
      glRef.current = st; glLostRef.current = false; lastTsRef.current = 0;
      rebirthsRef.current = 0;
      if (recoverRef.current) { clearInterval(recoverRef.current); recoverRef.current = 0; }
      setGlLost(false); kick();
    };
    const startWatchdog = () => {
      if (recoverRef.current) return;
      let deadTicks = 0;
      recoverRef.current = window.setInterval(() => {
        const gl = glCtxRef.current;
        if (!gl) return;
        if (gl.isContextLost()) {
          if (!loseExt) { try { loseExt = gl.getExtension("WEBGL_lose_context"); } catch {} }
          if (loseExt) {
            deadTicks = 0;
            try { loseExt.restoreContext(); } catch {}
          } else if (++deadTicks >= 4 && rebirthsRef.current < 3) {
            rebirthsRef.current += 1;
            clearInterval(recoverRef.current); recoverRef.current = 0;
            setGlEpoch((e) => e + 1);
          }
        } else rebuild();
      }, 800);
    };
    const markLost = () => {
      glLostRef.current = true; glRef.current = null; setGlLost(true);
      startWatchdog();
    };
    markLostRef.current = markLost;
    const onLost = (e: Event) => {
      e.preventDefault();
      markLost();
    };
    const onRestored = () => rebuild();

    const adoptGL = (gl: WebGL2RenderingContext) => {
      glCtxRef.current = gl;
      modeRef.current = "gl";
      canvas.addEventListener("webglcontextlost", onLost, false);
      canvas.addEventListener("webglcontextrestored", onRestored, false);
      try { loseExt = gl.getExtension("WEBGL_lose_context"); } catch {}
      const st = gl.isContextLost() ? null : engine.buildGL(gl);
      if (st) { glRef.current = st; glLostRef.current = false; rebirthsRef.current = 0; setGlLost(false); }
      else { glLostRef.current = true; setGlLost(true); startWatchdog(); }
    };

    const fallback2D = () => {
      try {
        const c2 = canvas.getContext("2d");
        if (c2) { ctx2dRef.current = c2; modeRef.current = "2d"; setGlLost(false); }
        else modeRef.current = "none";
      } catch { modeRef.current = "none"; }
      if (modeRef.current === "none") setGlLost(true);
      kick();
    };

    const tryInit = (attempt: number) => {
      if (disposed) return;
      let gl: WebGL2RenderingContext | null = null;
      try { gl = canvas.getContext("webgl2", GL_OPTS) as WebGL2RenderingContext | null; } catch {}
      if (gl) { adoptGL(gl); kick(); return; }
      if (attempt < 2) {
        setGlLost(true);
        retryId = window.setTimeout(() => tryInit(attempt + 1), attempt === 0 ? 800 : 2400);
      } else fallback2D();
    };
    tryInit(0);

    return () => {
      disposed = true;
      markLostRef.current = () => {};
      if (retryId) clearTimeout(retryId);
      canvas.removeEventListener("webglcontextlost", onLost, false);
      canvas.removeEventListener("webglcontextrestored", onRestored, false);
      if (recoverRef.current) { clearInterval(recoverRef.current); recoverRef.current = 0; }
      if (glRef.current) engine.deleteGL(glRef.current);
      glRef.current = null;
      glCtxRef.current = null;
      modeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glEpoch]);

  useEffect(() => {
    playingRef.current = playing;
    kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  useEffect(() => {
    const follow = (e: PointerEvent) => { pointerRef.current = { x: e.clientX, y: e.clientY }; };
    const letGo = () => { pointerRef.current = null; };
    const liftFinger = (e: PointerEvent) => { if (e.pointerType !== "mouse") letGo(); };
    const page = document.documentElement;
    window.addEventListener("pointermove", follow, { passive: true });
    window.addEventListener("pointerdown", follow, { passive: true });
    window.addEventListener("pointerup", liftFinger);
    window.addEventListener("pointercancel", letGo);
    page.addEventListener("pointerleave", letGo);
    return () => {
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerdown", follow);
      window.removeEventListener("pointerup", liftFinger);
      window.removeEventListener("pointercancel", letGo);
      page.removeEventListener("pointerleave", letGo);
    };
  }, []);

  const prevVoiceRef = useRef(v);
  useEffect(() => {
    if (prevVoiceRef.current === v) return;
    prevVoiceRef.current = v;
    warmTimersRef.current.forEach((t) => clearTimeout(t)); warmTimersRef.current = [];
    idleAccentsRef.current = restingAccents(v);
    designTargetRef.current = { ...(v.design ?? DEFAULT_DESIGN), seed: designRef.current.seed };
    warmInTurn(lines.map((line) => line.src));
    const again = lines.find((line) => line.key === lastSpokenRef.current?.key);
    if (again) say(again);
    else sayNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  useEffect(() => {
    try {
      const t = Number(sessionStorage.getItem("mel-orb-tier"));
      if (t === 1 || t === 2) tierRef.current = t;
    } catch {}
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onChange = () => { reducedRef.current = mq.matches; lastTsRef.current = 0; kick(); };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      inViewRef.current = e.isIntersecting;
      if (e.isIntersecting) {
        lastTsRef.current = 0; kick();
        if (!warmedRef.current) {
          warmedRef.current = true;
          warmInTurn(lines.map((line) => line.src));
        }
      } else if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
    }, { threshold: 0.01 });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glEpoch]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wake = () => { syncSize(); lastTsRef.current = 0; kick(); };
    const onVisible = () => { if (document.visibilityState === "visible") wake(); };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(wake) : null;
    if (ro && canvas) ro.observe(canvas);
    syncSize();
    window.addEventListener("resize", wake);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", wake);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", wake);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", wake);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glEpoch]);

  useEffect(() => {
    return () => {
      hush();
      warmTimersRef.current.forEach((t) => clearTimeout(t));
      warmTimersRef.current = [];
      if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function isOnDisc(clientX: number, clientY: number): boolean {
    const disc = canvasRef.current?.getBoundingClientRect();
    if (!disc) return false;
    return Math.hypot(clientX - (disc.left + disc.width / 2), clientY - (disc.top + disc.height / 2)) <= disc.width / 2;
  }

  function reach(line: Line | null) {
    reachedRef.current = line;
    kick();
  }

  function preview(shown: boolean) {
    const line = shown ? lines[nextRef.current] : null;
    if (line?.key !== reachedRef.current?.key) reach(line);
  }

  function press() {
    const now = performance.now();
    const sinceLastPress = now - lastPressRef.current;
    lastPressRef.current = now;
    if (sinceLastPress < DOUBLE_PRESS_MS) return;
    unlockVoice();
    if (speakingRef.current) hush();
    else sayNext();
  }

  function sayNext() {
    const line = lines[nextRef.current];
    nextRef.current = (nextRef.current + 1) % lines.length;
    say(line);
  }

  function say(line: Line) {
    const byline = line.key === REPLY ? v.name : `${v.name}, ${line.label.toLowerCase()}`;
    pressEnvRef.current = 1;
    lastSpokenRef.current = line;
    speak(line);
    colouredByRef.current = line;
    reach(null);
    setAnnounce(`${byline}: ${line.text}`);
  }

  function onKeyDown(e: RKeyboardEvent) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (!e.repeat) press();
  }

  function onPointerDown(e: RPointerEvent) {
    if (e.button !== 0) return;
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    preview(isOnDisc(e.clientX, e.clientY));
    unlockVoice();
  }
  function onPointerMove(e: RPointerEvent) { preview(isOnDisc(e.clientX, e.clientY)); }
  function onPointerUp(e: RPointerEvent) {
    const start = pressStartRef.current;
    pressStartRef.current = null;
    const travel = start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) : Infinity;
    const swiped = e.pointerType !== "mouse" && travel > TOUCH_SCROLL_SLOP_PX;
    if (start && isOnDisc(e.clientX, e.clientY) && !swiped) press();
    if (e.pointerType !== "mouse") preview(false);
  }
  function abandonPress() { pressStartRef.current = null; preview(false); }

  useEffect(() => {
    if (!speaking) return;
    const stopOnEscape = (e: KeyboardEvent) => { if (e.key === "Escape") hush(); };
    window.addEventListener("keydown", stopOnEscape);
    return () => window.removeEventListener("keydown", stopOnEscape);
  }, [speaking]);

  return (
    <div ref={orbRef} className="orb" data-speaking={speaking ? "" : undefined}>
      <div aria-hidden className="orb__halo" />
      <div className="relative size-full">
        <button
          type="button"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={abandonPress}
          onPointerCancel={abandonPress}
          onKeyDown={onKeyDown}
          onClick={(e) => { if (e.detail === 0) press(); }}
          aria-label={r.ariaLabel}
          aria-describedby={rosterId}
          style={{ touchAction: "pan-y" }}
          className="group relative block size-full rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/55 focus-visible:ring-offset-4 focus-visible:ring-offset-night"
        >
          <span aria-hidden style={RESTING_SILK}
            className="absolute inset-0 scale-[.93] rounded-full transition-transform duration-150 group-active:scale-[0.9]" />
          <canvas key={glEpoch} ref={canvasRef} aria-hidden style={DISC_MASK}
            className="absolute inset-0 size-full transition-[scale] duration-150 group-active:scale-[0.97]" />
          {glLost && (
            <span aria-hidden style={RESTING_SILK}
              className="orb-fallback absolute inset-0 rounded-full transition-transform duration-150 group-active:scale-[0.97]" />
          )}
        </button>
      </div>

      <span id={rosterId} className="sr-only">{r.roster}</span>
      <span aria-live="polite" className="sr-only">{announce}</span>
    </div>
  );
}
