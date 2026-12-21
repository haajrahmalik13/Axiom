import { useEffect, useState } from "react";

/** A number that counts up to `target` over `ms`; jumps straight there with reduced motion. */
export function useCountUp(target: number, ms = 900): number {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const still = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || target <= 0) { setShown(target); return; }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setShown(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const settle = window.setTimeout(() => setShown(target), ms + 150); // in case frames are paused
    return () => { cancelAnimationFrame(frame); window.clearTimeout(settle); };
  }, [target, ms]);
  return shown;
}
