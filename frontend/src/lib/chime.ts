/** A soft two-note chime when a focus phase ends, made in the browser (no sound files). */
let context: AudioContext | null = null;

export function chime() {
  try {
    context ??= new AudioContext();
    const now = context.currentTime;
    [660, 880].forEach((frequency, i) => {
      const osc = context!.createOscillator();
      const gain = context!.createGain();
      osc.type = "sine";
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.15, now + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.6);
      osc.connect(gain).connect(context!.destination);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 0.65);
    });
  } catch {
    // No sound available; the toast and the title still say it.
  }
}
