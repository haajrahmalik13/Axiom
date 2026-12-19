import { useEffect, useRef, useState, type RefObject } from "react";
import { cropSign } from "../lib/sign";
import { findPlace, type Place } from "../lib/school";

export function RoomCheck({
  video,
  camera,
  confirm,
  cancel,
}: {
  video: RefObject<HTMLVideoElement | null>;
  camera: boolean;
  confirm: (place: Place) => void;
  cancel: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const match = findPlace(query);
  useEffect(() => () => controller.current?.abort(), []);
  async function scan() {
    if (!video.current || !frame.current || busy) return;
    const run = new AbortController();
    controller.current = run;
    setQuery("");
    setMessage("Reading the sign on your phone…");
    setBusy(true);
    const timer = window.setTimeout(() => {
      if (run.signal.aborted) return;
      run.abort();
      setMessage("That took too long. Enter the number below.");
      setBusy(false);
    }, 18000);
    run.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    try {
      const image = cropSign(video.current, frame.current);
      const reader = await import("../lib/readSign");
      const place = await reader.readSign(image, run.signal);
      if (run.signal.aborted) return;
      setQuery(place?.id ?? "");
      setMessage(place ? "Check the number against the door." : "No clear match. Move closer or type the number.");
    } catch {
      if (!run.signal.aborted) setMessage("Couldn’t read the sign. Type the room below.");
    } finally {
      clearTimeout(timer);
      if (!run.signal.aborted) setBusy(false);
    }
  }
  return (
    <div className="walk-scan">
      {camera && (
        <div className="scan-frame" ref={frame}>
          <span>Line up just the room number</span>
        </div>
      )}
      <section className="walk-sheet">
        <h2>Which door are you beside?</h2>
        <p role="status">
          {message ||
            (camera
              ? "Stand still and aim at a sign. Keep people out of the frame."
              : "Enter a room number or landmark like Library.")}
        </p>
        <div className="scan-fields">
          <input
            type="text"
            autoComplete="off"
            aria-label="Room number or place"
            placeholder="Room or place"
            disabled={busy}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setMessage("");
            }}
          />
          {camera && (
            <button className="walk-button" onClick={scan} disabled={busy}>
              {busy ? "Reading…" : "Read sign"}
            </button>
          )}
        </div>
        {query && (
          <p className="scan-result" role="status">
            {match ? match.name + " · Floor " + match.floor : "No matching door on this map."}
          </p>
        )}
        <div className="walk-actions">
          <button className="walk-button" onClick={cancel}>
            Cancel
          </button>
          <button className="walk-button is-primary" disabled={!match || busy} onClick={() => match && confirm(match)}>
            I’m at this door
          </button>
        </div>
      </section>
    </div>
  );
}
