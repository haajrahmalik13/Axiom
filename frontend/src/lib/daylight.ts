export function daylight(minutes: number) {
  if (minutes < 360 || minutes >= 1020) return "evening";
  return minutes < 660 ? "morning" : "day";
}
