import { useEffect, useState } from "react";
import { afterReading, freshness, schoolCheck } from "../lib/campus";
import type { Fix } from "../lib/position";

const messages = {
  idle: "",
  checking: "Checking your location near PETHS…",
  outside: "You must be at school.",
  uncertain: "We can’t confirm you’re at PETHS. Try near an entrance with Precise Location on.",
  stale: "We lost your location. Stop somewhere safe and try again.",
  denied: "Location is blocked. Allow location for this site and try again.",
  unavailable: "Location needs a secure connection. Open the HTTPS link on your phone.",
  paused: "Location stopped when you left the page. Check again to continue.",
  near: "Near PETHS",
};
type Status = keyof typeof messages;
// `weak`: the school was confirmed, but GPS has since gone quiet or fuzzy.
type Reading =
  | { status: "near"; fix: Fix; weak: boolean }
  | { status: Exclude<Status, "near">; fix?: undefined; weak?: undefined };

/**
 * Watches the phone's location and checks it against the PETHS outline.
 *
 * `hold`: once the school has been confirmed, keep going when GPS gets weak.
 * GPS is poor inside a brick building, and walking guidance runs on steps and
 * taps anyway, so a fuzzy or missing reading there shouldn't end the walk.
 * Only a confident off-site reading or blocked permission stops it. The map
 * passes false: a stale pin on a map is worse than no pin.
 */
export function useSchoolLocation({ hold = false } = {}) {
  const [reading, setReading] = useState<Reading>({ status: "idle" });
  const active = reading.status === "checking" || reading.status === "near";
  useEffect(() => {
    if (!active) return;
    let closed = false,
      watch: number | undefined,
      expiry: number,
      refresh: number;
    const geo = navigator.geolocation;
    const options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };
    let lastTimestamp = 0;
    let lastFix: Fix | undefined;
    function clear() {
      if (closed) return;
      closed = true;
      if (watch !== undefined) geo.clearWatch(watch);
      window.clearTimeout(expiry);
      window.clearTimeout(refresh);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", pause);
    }
    function end(status: Exclude<Status, "near">) {
      if (closed) return;
      clear();
      setReading({ status });
    }
    // Lost or fuzzy signal: carry on with the last confirmed fix if allowed.
    function weaken(status: "uncertain" | "stale") {
      if (!hold || !lastFix) return end(status);
      setReading({ status: "near", fix: lastFix, weak: true });
      scheduleRefresh(10000); // keep asking, in case the signal comes back
    }
    function pause() {
      end("paused");
    }
    function hide() {
      if (document.hidden) pause();
    }
    function fail(error: GeolocationPositionError) {
      if (error.code === 1) end("denied");
      // Short signal gaps are common indoors. Only use the last fix until expiry.
      else if (!lastTimestamp) end("stale");
    }
    function scheduleRefresh(delay: number) {
      window.clearTimeout(refresh);
      // watchPosition may stop emitting while a phone is stationary.
      refresh = window.setTimeout(() => {
        try {
          geo.getCurrentPosition(receive, fail, options);
        } catch {
          weaken("stale");
        }
      }, delay);
    }
    function receive({ coords, timestamp }: GeolocationPosition) {
      if (closed || timestamp <= lastTimestamp) return;
      const { latitude, longitude, accuracy } = coords;
      const fix = { latitude, longitude, accuracy };
      const age = Date.now() - timestamp;
      const status = schoolCheck(fix, age);
      lastTimestamp = timestamp;
      const next = afterReading(status, !!lastFix, hold);
      if (next === "end") return end(status as Exclude<Status, "near">);
      if (next === "weak") return weaken(status as "uncertain" | "stale");
      lastFix = fix;
      setReading({ status: "near", fix, weak: false });
      window.clearTimeout(expiry);
      expiry = window.setTimeout(() => weaken("stale"), freshness - age);
      scheduleRefresh(Math.max(1000, freshness - age - 16000));
    }
    if (!window.isSecureContext || !geo) return end("unavailable");
    if (document.hidden) return pause();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", pause);
    expiry = window.setTimeout(() => end("stale"), 20000);
    try {
      watch = geo.watchPosition(receive, fail, options);
    } catch {
      end("denied");
    }
    return clear;
  }, [active, hold]);

  return {
    ...reading,
    active,
    message: messages[reading.status],
    start: () => setReading({ status: "checking" }),
    stop: () => setReading({ status: "idle" }),
  };
}
