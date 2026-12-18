import { SchoolModel } from "../components/SchoolModel";
import { projection } from "../lib/projection";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "../components/Icon";
import { byId, findPlace, halls, places, searchPlaces, stairs, type Floor, type Place } from "../lib/school";
import { routes, type Route, type Step } from "../lib/directions";
import "../styles/school.css";

const entrance = byId.get("Main entrance")!;
const landmarks: [string, IconName][] = [
  ["Office", "building"], ["Guidance", "heart"], ["Library", "map"],
  ["Cafeteria", "clock"], ["Gym A", "ball"], ["213", "palette"],
];
const roomLabels: Record<string, string> = {
  "English office": "Off.", "French office": "Off.", "172": "172|Weights", "178": "178|Theatre",
  "207": "207 · Art", "213": "213 · Art", "Staff office": "Staff|office", "Gym office": "Gym|office",
};

type End = "from" | "to";
function PlaceInput({ end, value, onPick, onActivate }: {
  end: End; value?: Place; onPick: (place?: Place) => void; onActivate: () => void;
}) {
  const [query, setQuery] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const open = query !== null;
  const results = open ? searchPlaces(query) : [];
  const id = "places-" + end;
  const label = end === "from" ? "From" : "To";
  function choose(place: Place) {
    onPick(place);
    input.current?.blur();
  }
  return (
    <div className="place-input">
      <label htmlFor={end} className={end}>{end === "from" ? "A" : "B"}</label>
      <div>
        <label htmlFor={end}>{label}</label>
        <input id={end} ref={input} role="combobox" autoComplete="off" aria-label={label}
          aria-expanded={open} aria-controls={open ? id : undefined} aria-autocomplete="list"
          aria-activedescendant={results[index] ? id + index : undefined}
          value={query ?? value?.name ?? ""} placeholder={value?.name ?? (end === "from" ? "Choose a start" : "Room or place")}
          onFocus={() => { onActivate(); setQuery(""); setIndex(0); }}
          onChange={event => { setQuery(event.target.value); setIndex(0); list.current?.scrollTo(0, 0); }}
          onBlur={() => setQuery(null)}
          onKeyDown={event => {
            if (event.key === "Escape") input.current?.blur();
            if (event.key === "Enter" && results[index]) choose(results[index]);
            if (event.key === "Tab") {
              const exact = findPlace(query);
              if (exact) onPick(exact);
            }
            if (results.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
              event.preventDefault();
              const next = (index + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
              setIndex(next);
              list.current?.children[next]?.scrollIntoView({ block: "nearest" });
            }
          }} />
      </div>
      {value && <button aria-label={"Clear " + label} onClick={() => { onPick(); input.current?.focus(); }}><Icon name="x" /></button>}
      {open && <div ref={list} className="place-options" role="listbox" id={id} aria-label={label}>
        {results.map((place, i) => (
          <div id={id + i} key={place.id} role="option" aria-selected={index === i}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(place)}>
            {place.name}{roomLabels[place.id]?.includes("Art") && " · Art"}<small>Floor {place.floor}</small>
          </div>
        ))}
        {!results.length && <p role="status">No match. Try a room number or landmark. Portables aren’t mapped yet.</p>}
      </div>}
    </div>
  );
}

function FloorPlan({ floor, from, to, route, step, onPick, onStairs }: {
  floor: Floor; onStairs: () => void; from?: Place; to?: Place; route?: Route; step?: Step; onPick: (place: Place) => void;
}) {
  const points = route?.path.filter(p => p.floor === floor).map(p => p.x + "," + p.y).join(" ");
  return (
    <svg className="floor-plan" viewBox="0 0 1000 765" role="img" aria-label={`Floor ${floor} plan. Use From and To to select rooms by name.`}>
      <defs>
        <pattern id="no-access" width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M0 16 16 0" stroke="#393448" strokeWidth="2" />
        </pattern>
      </defs>
      {floor === 2 && <g>
        <rect x="205" y="345" width="362" height="322" rx="20" fill="url(#no-access)" />
        <text x="386" y="507" className="department">No access</text>
      </g>}
      <text x="164" y="29" className="department">{floor === 1 ? "English" : "French"}</text>
      <text x="541" y="165" className="department">Science</text>
      {floor === 2 && <text x="413" y="51" className="department">Math</text>}
      {halls.filter(h => h.floor === floor).map(({ from: a, to: b }, i) => (
        <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#49445f" strokeWidth="32" strokeLinecap="round" />
      ))}
      {places.filter(p => p.floor === floor).map(place => {
        const [x, y, w, h] = place.box;
        const lines = (roomLabels[place.id] ?? place.id).split("|");
        const size = Math.min(w > 115 ? 23 : 19, ...lines.map(line => (w - 5) / (line.length * 0.59)));
        const selected = place === from ? "from" : place === to ? "to" : "";
        return (
          <g key={place.id} className={`room ${place.zone} ${selected}`} onClick={() => onPick(place)}>
            <title>{place.name}</title>
            <rect x={x + 1} y={y + 1} rx="7" width={w - 2} height={h - 2} />
            {lines.map((line, i) => <text key={line} x={x + w / 2} y={y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.14} fontSize={size}>{line}</text>)}
          </g>
        );
      })}
      {points && <g fill="none" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none">
        <polyline points={points} stroke="#19172b" strokeWidth="17" />
        <polyline points={points} stroke="#71ffdb" strokeWidth="10" />
        {step?.from.floor === floor && <line x1={step.from.x} x2={step.to.x} y1={step.from.y} y2={step.to.y} stroke="white" strokeWidth="7" />}
      </g>}
      {stairs.map(({ at: [x, y], lower, upper }) => {
        const active = route?.path.some(p => p.x === x && p.y === y && p.floor === floor);
        return <g className="map-stair" onClick={onStairs} key={x + "-" + y} transform={`translate(${x} ${y})`}>
          <title>Stairs by {floor === 1 ? lower : upper}</title>
          <rect x="-17" y="-17" width="34" height="34" rx="7" fill={active ? "#71ffdb" : "#ffd291"} />
          <path d="M-11 10h7V3h7v-7h7v-7" strokeWidth="4" stroke="#211f30" fill="none" />
        </g>;
      })}
      {[from, to].map((place, i) => place?.floor === floor && (
        <g key={i} transform={`translate(${place.stop.join(" ")})`} pointerEvents="none">
          <circle r="17" stroke="#151325" strokeWidth="3" fill={i ? "#ffacc2" : "#b9acff"} />
          <text fontSize="21" fill="#171325">{i ? "B" : "A"}</text>
        </g>
      ))}
    </svg>
  );
}

export function SchoolMap({ destination }: { destination?: Place }) {
  const [from, setFrom] = useState<Place | undefined>(entrance);
  const [to, setTo] = useState(destination);
  const [target, setTarget] = useState<End>("to");
  const [floor, setFloor] = useState<Floor>(1);
  const [model, setModel] = useState(true);
  const [angle, setAngle] = useState(-24);
  const [choice, setChoice] = useState(0);
  const [camera, setCamera] = useState({ zoom: 1, x: .5, y: .5 });
  const { zoom } = camera;
  const [step, setStep] = useState<Step>();
  const drag = useRef<{ x: number; angle: number; pointer: number; moved: boolean } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const options = useMemo(() => from && to ? routes(from, to) : [], [from, to]);
  const route = options[choice];

  useLayoutEffect(() => {
    const el = viewport.current!;
    el.scrollLeft = el.scrollWidth * camera.x - el.clientWidth / 2;
    el.scrollTop = el.scrollHeight * camera.y - el.clientHeight / 2;
  }, [camera]);

  function showFloor(level: Floor, focus?: Step, yaw = angle, in3D = model) {
    setFloor(level);
    setStep(focus);
    const el = viewport.current!;
    if (!focus) {
      setCamera({ zoom: 1, x: .5, y: .5 });
      return;
    }
    // Keep both ends of the selected turn visible, including space for nearby labels.
    const project = in3D ? projection(level, yaw).point : (x: number, y: number) => [x, y];
    const [x1, y1] = project(focus.from.x, focus.from.y);
    const [x2, y2] = project(focus.to.x, focus.to.y);
    const fit = Math.min(1000 / (Math.abs(x1 - x2) + 175), 765 / (Math.abs(y1 - y2) + 175));
    const scale = Math.max(1, Math.floor(Math.min(fit, 850 / el.clientWidth, 3) * 2) / 2);
    setCamera({ zoom: scale, x: (x1 + x2) / 2000, y: (y1 + y2) / 1530 });
  }
  function rotate(yaw: number) {
    setAngle(yaw);
    showFloor(floor, step, yaw);
  }
  function change(a?: Place, b?: Place) {
    setFrom(a);
    setTo(b);
    setTarget(a ? "to" : "from");
    setChoice(0);
    showFloor(a?.floor ?? b?.floor ?? floor);
  }
  function adjustZoom(amount: number) {
    const el = viewport.current!;
    setCamera({
      zoom: amount,
      x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
      y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight,
    });
  }
  const stair = route?.steps.find(s => s.from.floor !== s.to.floor);
  const otherFloor = floor === 1 ? 2 : 1;
  const tap = (place: Place) => target === "from" ? change(place, to) : change(from, place);
  return (
    <div className="view school">
      <header>
        <div><h1 className="display">School map</h1>
          <p>Search by room number or name, or tap a room on the map.</p>
        </div>
        <div className="map-controls">
          <div>{[true, false].map(in3D => (
            <button key={String(in3D)} aria-pressed={model === in3D} onClick={() => {
              setModel(in3D);
              showFloor(floor, step, angle, in3D);
            }}><Icon name={in3D ? "cube" : "map"} />{in3D ? "3D" : "2D"}</button>
          ))}</div>
        </div>
      </header>
      <div className="map-layout">
        <div className="map-fields">
          <PlaceInput end="from" value={from} onActivate={() => setTarget("from")} onPick={p => change(p, to)} />
          <button className="map-swap" title="Swap start and destination" onClick={() => change(to, from)}><Icon name="swap" size={19} /></button>
          <PlaceInput end="to" value={to} onActivate={() => setTarget("to")} onPick={p => change(from, p)} />
        </div>
        <section className="map-canvas" aria-label="Floor plans">
          <div className="map-controls">
            <div>{([1, 2] as const).map(level => <button key={level} aria-pressed={floor === level} onClick={() => showFloor(level)}>
              Floor {level}
            </button>)}</div>
            <div>
              <button title="Zoom out" disabled={zoom === 1} onClick={() => adjustZoom(zoom - .5)}>−</button>
              <button title="Reset zoom" onClick={() => adjustZoom(1)}>{zoom * 100}%</button>
              <button title="Zoom in" disabled={zoom === 3} onClick={() => adjustZoom(zoom + .5)}>+</button>
            </div>
          </div>
          <div className="map-scroll" ref={viewport} data-orbit={model && zoom === 1}
            onPointerDown={event => {
              drag.current = model && zoom === 1 && event.button === 0 && event.isPrimary
                ? { x: event.clientX, angle, pointer: event.pointerId, moved: false } : null;
            }}
            onPointerMove={event => {
              const start = drag.current;
              if (!start || !event.buttons || event.pointerId !== start.pointer) return;
              const dx = event.clientX - start.x;
              if (!start.moved && Math.abs(dx) < 7) return;
              if (!start.moved) event.currentTarget.setPointerCapture(event.pointerId);
              start.moved = true;
              setAngle(start.angle + dx * 180 / event.currentTarget.clientWidth);
            }}
            onPointerCancel={() => { drag.current = null; }}
            onClickCapture={event => {
              if (drag.current?.moved) event.stopPropagation();
              drag.current = null;
            }}>
            <div style={{ width: zoom * 100 + "%" }}>
              {model
                ? <SchoolModel {...{ floor, angle, from, to, route, step }} onPick={tap} onStairs={() => showFloor(otherFloor)} />
                : <FloorPlan {...{ floor, from, to, route, step }} onPick={tap} onStairs={() => showFloor(otherFloor)} />}
            </div>
          </div>
          <footer>
            {model ? <div className="map-turn">
              <button title="Rotate left" onClick={() => rotate(angle - 30)}><Icon name="undo" size={17} /></button>
              <button title="Reset angle" onClick={() => rotate(-24)}>Reset</button>
              <button title="Rotate right" onClick={() => rotate(angle + 30)}><Icon name="undo" size={17} /></button>
            </div> : <span><i />Stairs</span>}
            {stair ? <button onClick={() => showFloor(otherFloor)}>
              {stair.from.floor === floor ? "Continue on" : "Back to"} floor {otherFloor} <Icon name="arrow" size={14} />
            </button> : <span>{zoom > 1 ? "Scroll to move around" : model ? "Drag to rotate" : target === "to" ? "Tap to set destination" : "Tap to set start"}</span>}
          </footer>
        </section>
        <section className="map-results" aria-label="Directions" aria-live="polite">
          {route ? <>
            <div className="route-options">
              {options.map((r, i) => <button key={i} aria-pressed={choice === i}
                onClick={() => { setChoice(i); showFloor(from!.floor); }}>
                <b>{i ? "Alternative" : "Shortest on map"}</b>
                <span>{r.via[0].toUpperCase() + r.via.slice(1)}</span>
              </button>)}
            </div>
            <h2>Walking directions</h2>
            <p className="step-hint">Tap a step to see it on the map.</p>
            <ol>
              {route.steps.map((s, i) => <li key={i}>
                <button aria-pressed={step === s} onClick={() => {
                  showFloor(s.to.floor, s);
                  viewport.current?.parentElement?.scrollIntoView({ block: "nearest" });
                }}><b>{i + 1}</b>{model ? s.text.replace(/^Head (up the|down the|left on the|right on the) map/, "Follow the path") : s.text}</button>
              </li>)}
            </ol>
          </> : from && to ? <p role="status">{from === to ? "You’re already there. Pick another room." : "No mapped route connects these places."}</p> : <>
            <h2>Popular places</h2>
            <div className="landmarks">{landmarks.map(([id, icon]) => (
              <button key={id} onClick={() => tap(byId.get(id)!)}>
                <Icon name={icon} size={19} />{id === "213" ? "Art · 213" : id}
              </button>
            ))}</div>
          </>}
          <p className="map-note">Draft map. Routes and stair access need an on-site check. Follow school signs and staff directions.</p>
        </section>
      </div>
    </div>
  );
}
