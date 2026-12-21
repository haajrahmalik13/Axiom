export function daylight(minutes: number) {
  if (minutes < 360 || minutes >= 1020) return "evening";
  return minutes < 660 ? "morning" : "day";
}

export type SkyLight = ReturnType<typeof daylight>;
const cycle: Record<SkyLight, SkyLight> = { morning: "day", day: "evening", evening: "morning" };

// Flying back to the actual time hands control back to the clock.
export function nextSky(current: SkyLight, preview?: SkyLight): SkyLight | undefined {
  const next = cycle[preview ?? current];
  return next === current ? undefined : next;
}
