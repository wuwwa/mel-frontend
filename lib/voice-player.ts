"use client";

export type LineEnding = "finished" | "interrupted" | "failed";

export type Line = {
  src: string;
  onStart?: () => void;
  onEnd?: (ending: LineEnding) => void;
};

export type Playback = { stop: () => void };

type Output = { context: AudioContext; mix: AnalyserNode; samples: Float32Array<ArrayBuffer> };

type Voicing = {
  line: Line;
  sounding: { source: AudioBufferSourceNode; gain: GainNode; buffer: AudioBuffer; startedAt: number } | null;
};

const FADE_SECONDS = 0.07;
const LONGEST_RELEASE_SECONDS = 0.28;
const PAUSE_FRAME_SECONDS = 0.02;
const RESUME_TIMEOUT_MS = 1500;
const METER_FLOOR_DB = -42;
const METER_CEILING_DB = -12;

const clips = new Map<string, Promise<AudioBuffer>>();
let output: Output | null = null;
let current: Voicing | null = null;
let silentAt = 0;

export function playLine(line: Line): Playback {
  const voicing: Voicing = { line, sounding: null };
  const interrupted = current;
  current = voicing;
  if (interrupted) end(interrupted, "interrupted");
  void begin(voicing);
  return { stop: () => { if (current === voicing) end(voicing, "interrupted"); } };
}

export function warmLine(src: string): void {
  void loadClip(src).catch(() => {});
}

export function unlockVoice(): void {
  const { context } = openOutput();
  if (context.state !== "running") void context.resume().catch(() => {});
}

export function voiceLevel(): number {
  if (!output || !current?.sounding) return 0;
  output.mix.getFloatTimeDomainData(output.samples);
  const decibels = 20 * Math.log10(rms(output.samples, 0, output.samples.length) + 1e-6);
  return clamp01((decibels - METER_FLOOR_DB) / (METER_CEILING_DB - METER_FLOOR_DB));
}

async function begin(voicing: Voicing): Promise<void> {
  try {
    const { context, mix } = openOutput();
    const [buffer] = await Promise.all([loadClip(voicing.line.src), resume(context)]);
    if (current !== voicing) return;

    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(mix);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (current === voicing) end(voicing, "finished");
    };
    const startedAt = Math.max(context.currentTime, silentAt);
    source.start(startedAt);
    voicing.sounding = { source, gain, buffer, startedAt };
    voicing.line.onStart?.();
  } catch {
    if (current === voicing) end(voicing, "failed");
  }
}

function end(voicing: Voicing, ending: LineEnding): void {
  if (current === voicing) current = null;
  if (ending === "interrupted") release(voicing);
  voicing.line.onEnd?.(ending);
}

function release({ sounding }: Voicing): void {
  if (!sounding || !output) return;
  const { source, gain, buffer, startedAt } = sounding;
  const now = output.context.currentTime;
  if (startedAt >= now) {
    source.stop();
    return;
  }
  const stopAt = now + secondsToNextPause(buffer, now - startedAt);
  gain.gain.setValueAtTime(1, stopAt - FADE_SECONDS);
  gain.gain.linearRampToValueAtTime(0, stopAt);
  source.stop(stopAt);
  silentAt = stopAt;
}

function secondsToNextPause(buffer: AudioBuffer, position: number): number {
  const samples = buffer.getChannelData(0);
  const frame = Math.round(PAUSE_FRAME_SECONDS * buffer.sampleRate);
  let quietest = Infinity;
  let pause = FADE_SECONDS;
  for (let wait = FADE_SECONDS; wait <= LONGEST_RELEASE_SECONDS; wait += PAUSE_FRAME_SECONDS / 2) {
    const from = Math.round((position + wait) * buffer.sampleRate);
    const loudness = rms(samples, from, from + frame);
    if (loudness < quietest) {
      quietest = loudness;
      pause = wait;
    }
  }
  return pause;
}

function openOutput(): Output {
  if (output) return output;
  playThroughSilentSwitch();
  const context = new AudioContext({ latencyHint: "interactive" });
  const mix = context.createAnalyser();
  mix.fftSize = 1024;
  mix.connect(context.destination);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && current) unlockVoice();
  });
  output = { context, mix, samples: new Float32Array(mix.fftSize) };
  return output;
}

function playThroughSilentSwitch(): void {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = "playback";
}

async function resume(context: AudioContext): Promise<void> {
  if (context.state === "running") return;
  await Promise.race([context.resume(), rejectAfter(RESUME_TIMEOUT_MS)]);
}

function rejectAfter(ms: number): Promise<never> {
  return new Promise((_, reject) => { window.setTimeout(() => reject(new Error("audio output stayed locked")), ms); });
}

function loadClip(src: string): Promise<AudioBuffer> {
  const known = clips.get(src);
  if (known) return known;
  const loading = firstDecodable(encodingsOf(src));
  clips.set(src, loading);
  loading.catch(() => clips.delete(src));
  return loading;
}

async function firstDecodable(urls: string[]): Promise<AudioBuffer> {
  const { context } = openOutput();
  let failure: unknown;
  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return await context.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

function encodingsOf(masterSrc: string): string[] {
  const as = (extension: string) => masterSrc.replace(/\.wav$/i, extension);
  const playsOpus = document.createElement("audio").canPlayType('audio/ogg; codecs="opus"') !== "";
  return playsOpus ? [as(".opus"), as(".m4a"), masterSrc] : [as(".m4a"), masterSrc];
}

function rms(samples: Float32Array, from: number, to: number): number {
  const last = Math.min(to, samples.length);
  let sum = 0;
  for (let i = from; i < last; i++) sum += samples[i] * samples[i];
  return last > from ? Math.sqrt(sum / (last - from)) : 0;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
