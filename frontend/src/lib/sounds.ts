/**
 * Focus sounds: brown noise, pink noise and rain, made in the browser with
 * the Web Audio API. Nothing is downloaded. One player is shared by the
 * whole app, so the sound keeps going when you switch pages.
 *
 * Brown noise is white noise smoothed into a deep rumble; pink noise is in
 * between; rain is filtered noise that swells gently, like a shower.
 *
 * Your own tracks (lib/music.ts) play through the same player: one thing at a
 * time, one volume. They play in order and start over after the last one.
 */
import * as music from "./music";

export type SoundId = "brown" | "pink" | "rain";

export const SOUNDS: { id: SoundId; label: string }[] = [
  { id: "brown", label: "Brown noise" },
  { id: "pink", label: "Pink noise" },
  { id: "rain", label: "Rain" },
];

let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let nodes: AudioNode[] = [];
let playing: SoundId | null = null;
let track: string | null = null;       // id of your own track that's playing
let audio: HTMLAudioElement | null = null;
let order: string[] = [];              // your tracks, for "next"
let request = 0;                       // a later play or stop cancels a track still loading
let volume = 0.5;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((fn) => fn());

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function current(): { playing: SoundId | null; track: string | null; volume: number } {
  return { playing, track, volume };
}

/** Ten seconds of noise, looped. */
function noiseBuffer(audio: AudioContext, kind: "brown" | "pink" | "white"): AudioBuffer {
  const length = audio.sampleRate * 10;
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (kind === "brown") {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else if (kind === "pink") {
      // Paul Kellet's economy pink filter.
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
    } else {
      data[i] = white * 0.4;
    }
  }
  return buffer;
}

function loop(audio: AudioContext, kind: "brown" | "pink" | "white"): AudioBufferSourceNode {
  const source = audio.createBufferSource();
  source.buffer = noiseBuffer(audio, kind);
  source.loop = true;
  return source;
}

export function play(id: SoundId): void {
  stop(false);
  ctx ??= new AudioContext();
  void ctx.resume();
  gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 1.2); // fade in
  gain.connect(ctx.destination);

  if (id === "rain") {
    const source = loop(ctx, "white");
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1400;
    band.Q.value = 0.6;
    // A slow swell, so it sounds like rain and not static.
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.08;
    const depth = ctx.createGain();
    depth.gain.value = 0.25;
    const level = ctx.createGain();
    level.gain.value = 0.75;
    swell.connect(depth).connect(level.gain);
    source.connect(band).connect(level).connect(gain);
    source.start();
    swell.start();
    nodes = [source, swell, band, depth, level];
  } else {
    const source = loop(ctx, id);
    source.connect(gain);
    source.start();
    nodes = [source];
  }
  playing = id;
  notify();
}

/** Play one of your tracks; when it ends the next one starts. */
export async function playTrack(id: string, playlist: string[]): Promise<void> {
  stop(false);
  const mine = request;
  order = playlist;
  const file = await music.blob(id).catch(() => null);
  if (mine !== request) return;
  if (!file) { notify(); return; }
  audio = new Audio(URL.createObjectURL(file));
  audio.volume = volume;
  audio.onended = () => {
    const next = order[(order.indexOf(id) + 1) % order.length];
    if (next) void playTrack(next, order);
  };
  track = id;
  notify();
  try {
    await audio.play();
  } catch {
    stop(); // the browser refused (unsupported format): don't show it as playing
  }
}

export function stop(announce = true): void {
  request++;
  if (audio) {
    audio.onended = null;
    audio.pause();
    URL.revokeObjectURL(audio.src);
    audio = null;
  }
  track = null;
  for (const node of nodes) {
    if (node instanceof AudioScheduledSourceNode) node.stop();
    node.disconnect();
  }
  gain?.disconnect();
  nodes = [];
  gain = null;
  playing = null;
  if (announce) notify();
}

export function setVolume(value: number): void {
  volume = Math.min(1, Math.max(0, value));
  if (gain && ctx) gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.1);
  if (audio) audio.volume = volume;
  notify();
}
