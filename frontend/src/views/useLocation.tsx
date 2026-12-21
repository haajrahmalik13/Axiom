import { useState } from "react";
import { Icon } from "../components/Icon";
import { aligned, configuredAnchors, locate, type Anchors, type Fix } from "../lib/position";
import { schoolPin } from "../lib/campus";
import type { Floor } from "../lib/school";
import { useSchoolLocation } from "./useSchoolLocation";

const configured = configuredAnchors(import.meta.env.VITE_SCHOOL_ENTRANCES);

export function useLocation(floor: Floor, onLocate: () => void) {
  const location = useSchoolLocation();
  const { fix, active } = location;
  const [first, setFirst] = useState<Fix>();
  const [anchors, setAnchors] = useState<Anchors | undefined>(configured);
  const [problem, setProblem] = useState("");

  function capture() {
    if (!fix) return;
    if (!first) setFirst(fix);
    else if (aligned(first, fix)) {
      setAnchors([first, fix]);
      setFirst(undefined);
      setProblem("");
    } else setProblem("Those readings are too close, too far apart or too uncertain. Check the entrances and retry.");
  }
  const pin = fix && (anchors ? locate(anchors, fix) : schoolPin(fix));
  const marker = pin && (
    <svg className="location-marker" viewBox="0 0 1000 765" aria-label="Approximate device position">
      <circle cx={pin.x} cy={pin.y} r={pin.radius} fill="#55caff33" stroke="#72cfff" strokeWidth="2" />
      <circle
        cx={pin.x}
        cy={pin.y}
        r="1"
        fill="#288bff"
        stroke="#288bff55"
        strokeWidth="46"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={pin.x}
        cy={pin.y}
        r="1"
        fill="#288bff"
        stroke="white"
        strokeWidth="24"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={pin.x}
        cy={pin.y}
        r="1"
        fill="#288bff"
        stroke="#1375ef"
        strokeWidth="17"
        vectorEffect="non-scaling-stroke"
      />
      <g transform={`translate(${Math.max(135, Math.min(865, pin.x))} ${pin.y < 132 ? pin.y + 96 : pin.y - 96})`}>
        <rect x="-130" y="-27" width="260" height="54" rx="25" fill="#134aa3" stroke="white" strokeWidth="3"/>
        <text textAnchor="middle" fill="white" y="11" fontSize="35" fontWeight="750">You are here</text>
      </g>
    </svg>
  );
  const controls = (
    <div className="device-location">
      <button
        className="locate"
        aria-pressed={active}
        onClick={() => {
          setFirst(undefined);
          setProblem("");
          if (active) location.stop();
          else {
            onLocate();
            location.start();
          }
        }}
      >
        <Icon name="locate" size={18} />
        {active ? "Stop location" : "Use my location"}
      </button>
      {!fix && location.message && (
        <p role="status">
          {location.message} {location.status === "outside" && "You can still plan a route here."}
        </p>
      )}
      {fix && (
        <div className="location-status">
          <b>Near PETHS · GPS ±{Math.ceil(fix.accuracy)} m</b>
          <p>
            {pin
              ? `Estimate on floor ${floor}. Choose your floor and starting room, or scan a room sign in Walk with camera.`
              : "Outside this drawing. Pick a room to start."}
          </p>
          <small>Private to this device. Tracking stops when you leave the map.</small>
          {!configured && (
            <details>
              <summary>Adjust map alignment</summary>
              <p>Stand at the {first ? "west" : "main"} entrance, then mark it.</p>
              <button onClick={capture}>Mark {first ? "west" : "main"} entrance</button>
              {problem && <p role="status">{problem}</p>}
              {(anchors || first) && (
                <div>
                  <button
                    onClick={() => {
                      setAnchors(undefined);
                      setFirst(undefined);
                      setProblem("");
                    }}
                  >
                    Clear alignment
                  </button>
                </div>
              )}
            </details>
          )}
        </div>
      )}
    </div>
  );
  return { marker, controls, pin };
}
