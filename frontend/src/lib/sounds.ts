/**
 * Focus sounds: brown noise, pink noise and rain, made in the browser with
 * the Web Audio API. Nothing is downloaded. One player is shared by the
 * whole app, so the sound keeps going when you switch pages.
 *
 * Brown noise is white noise smoothed into a deep rumble; pink noise is in
 * between; rain is filtered noise that swells gently, like a shower.
 */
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
let volume = 0.5;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((fn) => fn());

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function current(): { playing: SoundId | null; volume: number } {
  return { playing, volume };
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

export function stop(announce = true): void {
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
  notify();
}
