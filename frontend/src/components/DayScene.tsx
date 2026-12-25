import { memo, useLayoutEffect, useRef, useState } from "react";
import type { SkyLight } from "../lib/daylight";
import { campusFrame, paintCampus } from "./campusPainting";
import { Icon } from "./Icon";
import { Garland } from "./HolidayDecor";
import { HolidayAmbient } from "./HolidayFx";
import type { Holiday } from "../lib/holidays";

export const CampusPainting = memo(function CampusPainting({ light, lit = false }: { light: SkyLight; lit?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const painted = useRef("");
  useLayoutEffect(() => {
    const canvas = ref.current!;
    function redraw() {
      if (document.hidden) return;
      const { clientWidth: w, clientHeight: h } = canvas;
      const key = [light, lit, w, h, window.devicePixelRatio].join("-");
      if (!w || !h || painted.current === key) return;
      const { door, base } = campusFrame(w, h);
      canvas.parentElement?.style.setProperty("--door-x", door + "px");
      canvas.parentElement?.style.setProperty("--door-y", base + "px");
      paintCampus(canvas, light, w, h, lit);
      painted.current = key;
    }
    redraw();
    const resize = new ResizeObserver(redraw);
    resize.observe(canvas);
    document.addEventListener("visibilitychange", redraw);
    return () => {
      resize.disconnect();
      document.removeEventListener("visibilitychange", redraw);
    };
  }, [light, lit]);
  return <canvas aria-hidden="true" ref={ref} />;
});

export function DayScene({
  light,
  onFly,
  destination,
  onMap,
  holiday,
}: {
  holiday?: Holiday | null;
  light: SkyLight;
  onFly: () => void;
  destination?: string;
  onMap: () => void;
}) {
  const [lit, setLit] = useState(false);
  return (
    <div className="day-scene" data-sky={light}>
      <CampusPainting light={light} lit={lit} />
      {holiday && !holiday.quiet && <>{holiday.fx === "snow" && <SnowyGround />}<HolidayAmbient holiday={holiday} /><Garland holiday={holiday} /></>}
      <button className="campus-light" title="School window lights" aria-label="School window lights"
        aria-pressed={lit} onClick={() => setLit(!lit)}>
        <svg viewBox="0 0 44 54" fill="none" aria-hidden="true">
          <path d="M22 0v13" stroke="#ffefd7" strokeWidth="2" />
          <path d="M16 25v-9a6 4 0 0 1 12 0v9" fill="#5c4669" stroke="#ffce8a" strokeWidth="2" />
          <path d="M16 23h12c0 8 6 7 6 15a12 12 0 0 1-24 0c0-8 6-7 6-15Z"
            fill={lit ? "#ffe68b" : "#57446abe"} stroke="#fff6d3" strokeWidth="2" />
          <path d="M20 24v9l-3 5 5-2 5 2-3-5v-9" stroke={lit ? "#ff875b" : "#ffe1a3"} strokeWidth="1.6" />
          <path d="M15 41q1 4 6 5" stroke="white" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </button>
      <PaperPlane onFly={onFly} />
      <button
        className="campus-pin"
        onClick={onMap}
        aria-label={destination ? "School map · Directions to " + destination : "School map"}
      >
        <Icon name="pin" size={17} />
        <span>{destination ? "Map to " + destination : "School map"}</span>
        <Icon name="arrow" size={14} />
      </button>
    </div>
  );
}

/** Snow settled along the path in front of the school. */
function SnowyGround() {
  return (
    <svg className="snowy-ground" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 62C150 30 300 48 460 40S760 20 900 34s220 4 300-8v94H0Z" fill="#cfd8f5" opacity=".55" />
      <path d="M0 84C180 58 340 74 520 66s300-22 440-8 170 2 240-6v68H0Z" fill="#f4f6ff" opacity=".85" />
    </svg>
  );
}

export function PaperPlane({ onFly }: { onFly: () => void }) {
  const [flight, setFlight] = useState(0);
  return (
    <button
      className="bulletin-plane"
      aria-label="Fly a paper plane and change the sky"
      title="Fly a paper plane and change the sky"
      onClick={() => {
        setFlight((n) => n + 1);
        onFly();
      }}
    >
      <svg viewBox="0 0 202 96" aria-hidden="true" key={flight} className={flight ? "flying" : undefined}>
        <path
          className="plane-trail"
          d="M4 87C56 85 86 21 52 27C19 34 60 95 146 35"
          stroke="#fff1d5"
          strokeWidth="2.1"
          strokeDasharray="6 7"
          fill="none"
          strokeLinecap="round"
        />
        <g className="plane-fold">
          <path fill="#fff9dc" d="M131 14L200 4L158 50L155 30Z" />
          <path fill="#bc9eb7" d="M131 14L200 4L152 22L158 50L145 28Z" />
          <path fill="#806390" d="M145 28L200 4L156 35L147 42Z" />
          <path fill="#fff0cd" d="M124 16L200 4L145 28Z" />
          <path fill="#ffdcc1" d="M150 31L200 4L166 54Z" />
          <path fill="#d99a8e" d="M150 31L156 40L147 42Z" />
        </g>
      </svg>
    </button>
  );
}
