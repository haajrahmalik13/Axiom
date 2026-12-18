import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { aligned, configuredAnchors, locate, usable, type Anchors, type Fix } from "../lib/position";
import { projection } from "../lib/projection";
import type { Floor } from "../lib/school";

const configured = configuredAnchors(import.meta.env.VITE_SCHOOL_ENTRANCES);

export function useLocation(floor: Floor, angle: number, model: boolean) {
  const [watching, setWatching] = useState(false);
  const [fix, setFix] = useState<Fix>();
  const [error, setError] = useState("");
  const [first, setFirst] = useState<Fix>();
  const [anchors, setAnchors] = useState<Anchors | undefined>(configured);
  const [problem, setProblem] = useState("");

  function stop() {
    setWatching(false);
    setFix(undefined);
    setError("");
    setFirst(undefined);
    setProblem("");
  }

  useEffect(() => {
    if (!watching) return;
    let active = true;
    let timer: number;
    let watch: number;
    function hide() {
      if (document.hidden) stop();
    }
    function unavailable(message: string) {
      window.clearTimeout(timer);
      setError(message);
      setFix(undefined);
    }
    try {
      if (!window.isSecureContext || !navigator.geolocation) throw new Error();
      watch = navigator.geolocation.watchPosition(position => {
        if (!active) return;
        window.clearTimeout(timer);
        const { latitude, longitude, accuracy } = position.coords;
        setFix({latitude, longitude, accuracy});
        setError("");
        timer = window.setTimeout(() => unavailable("Waiting for a fresh location…"), 30000);
      }, reason => {
        if (!active) return;
        if (reason.code === 1) {
          stop();
          setError("Location is blocked. Allow it in browser settings or pick a room.");
        } else unavailable("No recent signal. Try near an entrance or pick a room.");
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    } catch {
      stop();
      setError("Location needs a supported browser on HTTPS or localhost.");
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", hide);
      window.clearTimeout(timer);
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
    };
  }, [watching]);

  function capture() {
    if (!fix || !usable(fix)) return;
    if (!first) setFirst(fix);
    else if (aligned(first,fix)) {
      setAnchors([first,fix]);
      setFirst(undefined);
      setProblem("");
    } else setProblem("Those readings are too close, too far apart or too uncertain. Check the entrances and retry.");
  }
  const pin = fix && anchors ? locate(anchors, fix) : undefined;
  const view = pin && model ? projection(floor, angle) : undefined;
  const coords = pin && (view ? view.point(pin.x, pin.y) : [pin.x, pin.y]);
  const radius = pin && pin.radius * (view?.scale ?? 1);
  const marker = pin && coords && <svg className="location-marker" viewBox="0 0 1000 765" aria-label="Approximate device position">
    <ellipse cx={coords[0]} cy={coords[1]} rx={radius} ry={radius! * (model ? .71 : 1)} fill="#55caff33" stroke="#72cfff" strokeWidth="2" />
    <circle cx={coords[0]} cy={coords[1]} r="12" fill="#2487ff" stroke="white" strokeWidth="5" />
  </svg>;
  const controls = <div className="device-location">
    <button className="locate" aria-pressed={watching} onClick={() => {
      if (watching) stop();
      else { setError(""); setWatching(true); }
    }}><Icon name="locate" size={18} />{watching ? "Stop location" : "Use my location"}</button>
    {error && <p role="status">{error}</p>}
    {watching && <div className="location-status">
      {!error && !fix && <p>Getting a device reading…</p>}
      {fix && <>
        <b>Device accuracy ±{Math.ceil(fix.accuracy)} m</b>
        {!usable(fix) ? <p>Signal too imprecise to place you on this map.</p>
          : anchors ? <p>{pin ? `Approximate position on floor ${floor}. Select your floor manually.` : "Reading outside the mapped area."}</p>
          : <p>Align this plan once per map visit. Stand at the {first ? "west" : "main"} entrance, then mark it.</p>}
        {!anchors && usable(fix) && <button onClick={capture}>Mark {first ? "west" : "main"} entrance</button>}
        {problem && <p role="status">{problem}</p>}
        <details><summary>Device coordinates</summary>{fix.latitude.toFixed(5)}, {fix.longitude.toFixed(5)}</details>
      </>}
      <small>Only on this device. Tracking stops when you hide or leave the map. Pick your starting room to route.</small>
    </div>}
    {!configured && (anchors || first) && <button onClick={() => {setAnchors(undefined); setFirst(undefined); setProblem("");}}>Clear alignment</button>}
  </div>;
  return { marker, controls };
}
