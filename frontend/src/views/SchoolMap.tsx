import { LOCAL } from "../lib/mode";
import { Sticker } from "../components/Sticker";
import { useLocation } from "./useLocation";
import { walkingLine, displayPath, stepPath } from "../lib/peths";
import { useMapMotion } from "../lib/mapMotion";
import { Component, type ReactNode, Suspense, lazy, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "../components/Icon";
import { corridorTiles, outdoorTiles, serviceBlocks, washrooms } from "../lib/building";
import { byId, findPlace, places, searchPlaces, stairCentre, stairs, type Floor, type Place } from "../lib/school";
import { routes, type Route, type Step } from "../lib/directions";
import "../styles/school.css";

// three.js is large: only download it when someone opens the Building view.
// Remember a failed renderer for this page lifetime. Retry only on request.
let failed3D = false;
const loadModel = () => lazy(() => import("../components/Building3D"));
class ModelBoundary extends Component<{children: ReactNode; fallback: () => void}> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.fallback(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const entrance = byId.get("Main entrance")!;
const landmarks: [string, IconName][] = [
  ["Office", "building"], ["Guidance", "heart"], ["Library", "map"],
  ["Cafeteria", "clock"], ["Gym A", "ball"], ["213", "palette"],
];
const roomLabels: Record<string, string> = {
  "Portable 1": "P1", "Portable 2": "P2", "Portable 3": "P3",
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
            {place.name}{roomLabels[place.id]?.includes("Art") && " · Art"}<small>{place.id.startsWith("Portable ") ? "Outdoors" : `Floor ${place.floor}`}</small>
          </div>
        ))}
        {!results.length && <p role="status">No match. Try a room number, landmark or P1–P3.</p>}
      </div>}
    </div>
  );
}

function FloorPlan({ floor, from, to, route, step, onPick, onStairs }: {
  floor: Floor; onStairs: () => void; from?: Place; to?: Place; route?: Route; step?: Step; onPick: (place: Place) => void;
}) {
  const tiles = useMemo(() => corridorTiles(floor), [floor]);
  const points = walkingLine(displayPath(route, floor));
  const highlight = walkingLine(stepPath(step, floor));
  return (
    <svg className={to ? "floor-plan has-focus" : "floor-plan"} viewBox={floor === 1 ? "0 -45 1000 810" : "0 0 1000 765"} role="group" aria-label={`Floor ${floor} plan. Use From and To to select rooms by name.`}>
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
      {floor === 1 && <g fill="#71d9ba" pointerEvents="none">
        {outdoorTiles(1).map(([x,y,w,d]) => <rect key={x+":"+y} x={x} y={y} width={w} height={d}/>)}
        <path d="M193 515v30" stroke="#a3ffda" strokeWidth="7"><title>West doors</title></path>
        <path d="M193 530H37m11-10-11 10 11 10" fill="none" stroke="currentColor" strokeWidth="6"/>
        <text x="109" y="561" className="department">To plaza</text>
      </g>}
      {serviceBlocks(floor).map(([x,y,w,d]) => <rect key={x} x={x} y={y} width={w} height={d} rx="4" fill="#39374e"/>)}
      {washrooms.map(([x,y]) => <g key={x} transform={`translate(${x} ${y})`}>
        <title>Washroom</title>
        <rect x="-11" y="-24" width="22" height="48" rx="3" fill="#256474"/>
        <circle cy="-9" r="3.5" fill="#e6ffff"/><path d="M-5-4H5V5H3V14H-3V5H-5Z" fill="#e6ffff"/>
      </g>)}
      <path className="hall" fill="#49445f"
        d={tiles.map(([x, y, w, d]) => `M${x},${y}h${w}v${d}h-${w}Z`).join("")} />
      {places.filter(p => p.floor === floor).map(place => {
        const [x, y, w, h] = place.box;
        const lines = (roomLabels[place.id] ?? place.id).split("|");
        const size = Math.min(w > 115 ? 23 : 19, ...lines.map(line => (w - 5) / (line.length * 0.59)));
        const selected = place === from ? "from" : place === to ? "to" : "";
        return (
          <g key={place.id} className={`room ${place.zone} ${selected}`} role="button" tabIndex={0}
            aria-label={place.name.toLowerCase().includes(lines.join(" ").toLowerCase()) ? place.name : `${lines.join(" ")}, ${place.name}`}
            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(place); } }} onClick={() => onPick(place)}>
                        <rect x={x + 1} y={y + 1} rx="7" width={w - 2} height={h - 2} />
            {lines.map((line, i) => <text key={line} x={x + w / 2} y={y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.14} fontSize={size}>{line}</text>)}
          </g>
        );
      })}
      {points && <g fill="none" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none">
        <path d={points} stroke="#19172b" strokeWidth="17" />
        <path d={points} stroke="#81d8ff" strokeWidth="10" />
        {highlight && <path d={highlight} stroke="white" strokeWidth="7" />}
      </g>}
      {stairs.map(stair => {
        const { at: [ax, ay], lower, upper } = stair;
        const [x, y] = stairCentre(stair);
        const [, , w, d] = stair.box;
        const active = route?.steps.some(s => s.from.floor !== s.to.floor && s.from.x === ax && s.from.y === ay);
        return <g className="map-stair" tabIndex={0} role="button" aria-label={`Stairs by ${floor === 1 ? lower : upper}`}
          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onStairs(); } }} onClick={onStairs} key={x + "-" + y} transform={`translate(${x} ${y})`}>
          <title>Stairs by {floor === 1 ? lower : upper}</title>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx="3" fill={active ? "#71ffdb" : "#86ceff"} />
          <rect x="-18" y="-18" width="36" height="36" fill="transparent" />
          <path transform={`scale(${Math.min(1, w / 29, d / 29)})`} d="M-11 10h7V3h7v-7h7v-7" strokeWidth="4" stroke="#211f30" fill="none" />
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

export function SchoolMap({ destination, account }: { destination?: Place; account?: string }) {
  const key = LOCAL ? "axiom:local:rooms" : account && "axiom:rooms:" + account;
  const [saved, setSaved] = useState<Place[]>(() => {
    try {
      const ids: unknown = key && JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(ids) ? [...new Set(ids)].flatMap(id => byId.get(id) ?? []) : [];
    } catch { return []; }
  });
  const [temporary, setTemporary] = useState(!key);
  function toggleRoom(room: Place) {
    const next = saved.includes(room) ? saved.filter(p => p !== room) : [...saved, room];
    setSaved(next);
    if (key) {
      try { localStorage.setItem(key, JSON.stringify(next.map(p => p.id))); }
      catch { setTemporary(true); }
    }
  }
  const canvasPanel = useRef<HTMLElement>(null);
  const [from, setFrom] = useState<Place | undefined>(entrance);
  const [to, setTo] = useState(destination);
  const [target, setTarget] = useState<End>("to");
  const [floor, setFloor] = useState<Floor>(1);
  const [model, setModel] = useState(!failed3D);
  const [failed, setFailed] = useState(failed3D);
  const [Building3D, setBuilding] = useState(loadModel);
  const [labels, setLabels] = useState(true);
  const [grounds, setGrounds] = useState(false);
  const [outside, setOutside] = useState(false);
  const { viewport, zoom, reset, zoomBy, gestures } = useMapMotion();
  const location = useLocation(floor, () => setOutside(false));
  const [choice, setChoice] = useState(0);
  const [step, setStep] = useState<Step>();
  const options = useMemo(() => from && to ? routes(from, to) : [], [from, to]);
  const route = options[choice];

  function showFloor(level: Floor, focus?: Step) {
    setOutside(false);
    setGrounds(false);
    setFloor(level);
    setStep(focus);
  }

  // The accuracy note expands above the map. Reveal the pin once per view, without
  // pulling students back to the map on each new GPS reading.
  const hasPin = Boolean(location.pin);
  useLayoutEffect(() => {
    if (hasPin && window.matchMedia("(max-width: 1070px)").matches) {
      canvasPanel.current?.scrollIntoView({ block: "nearest" });
    }
  }, [hasPin, model]);

  // Centre only after the flat map has a layout box. During 3D it's hidden.
  useLayoutEffect(() => {
    if (model) return;
    const el = viewport.current!;
    const focus = step;
    if (!focus) {
      reset();
      return;
    }
    // Keep both ends of the selected turn visible, including space for nearby labels.
    const { x: x1, y: y1 } = focus.from;
    const { x: x2, y: y2 } = focus.to;
    const height = floor === 1 ? 810 : 765;
    const fit = Math.min(1000 / (Math.abs(x1 - x2) + 175), height / (Math.abs(y1 - y2) + 175));
    const scale = Math.max(1, Math.floor(Math.min(fit, Math.max(2, 850 / el.clientWidth), 3) * 2) / 2);
    reset(scale, (x1 + x2) / 2000, ((y1 + y2) / 2 + height - 765) / height);
  }, [floor, model, reset, step, viewport]);
  const change = useCallback((a?: Place, b?: Place) => {
    setOutside(false);
    setFrom(a);
    setTo(b);
    setTarget(a ? "to" : "from");
    setChoice(0);
    setFloor(a?.floor ?? b?.floor ?? floor);
    setStep(undefined);
    if (!model) reset();
  }, [floor, model, reset]);
  const stair = route?.steps.find(s => s.from.floor !== s.to.floor);
  const otherFloor = floor === 1 ? 2 : 1;
  const tap = useCallback((place: Place) => target === "from" ? change(place, to) : change(from, place),
    [target, from, to, change]);
  const pickRoom = (place: Place) => { tap(place); setFloor(place.floor); };
  const switchFloor = () => showFloor(otherFloor);
  const fallback = useCallback(() => {
    failed3D = true;
    setFailed(true);
    setOutside(false);
    setGrounds(false);
    setModel(false);
  }, []);
  const setView = (in3D: boolean) => {
    if (in3D && failed) {
      failed3D = false;
      setFailed(false);
      setBuilding(loadModel());
    }
    if (model === in3D) return;
    setModel(in3D);
    showFloor(floor, step);
  };
  return (
    <div className="view school">
      <header>
        <div><h1 className="display"><Sticker page="map" />School map</h1>
          <p>100s on floor 1 · 200s on floor 2</p>
        </div>
        <div className="map-controls">
          <div>{[true, false].map(in3D => (
            <button key={String(in3D)} aria-pressed={model === in3D} onClick={() => setView(in3D)}>
              <Icon name={in3D ? "cube" : "map"} />{in3D ? "3D" : "2D"}
            </button>
          ))}</div>
        </div>
      </header>
      {failed && <p role="status">3D couldn’t load. Using 2D. Select 3D to retry.</p>}
      <div className="map-layout">
        <div className="map-start">
          <div className="map-fields">
            <PlaceInput end="from" value={from} onActivate={() => setTarget("from")} onPick={p => change(p, to)} />
            <button className="map-swap" title="Swap start and destination" onClick={() => change(to, from)}><Icon name="swap" size={19} /></button>
            <PlaceInput end="to" value={to} onActivate={() => setTarget("to")} onPick={p => change(from, p)} />
          </div>
          {location.controls}
          <div className="my-rooms">
            {to && <button className="text-btn" aria-pressed={saved.includes(to)} onClick={() => toggleRoom(to)}>
              <Icon name="bookmark" size={17}/>{saved.includes(to) ? "Remove " + to.name : "Save " + to.name}
            </button>}
            {!!saved.length && <>
              <strong>My rooms</strong>
              <div>{saved.map(room => <button key={room.id} aria-pressed={room === to} onClick={() => change(from, room)}>
                {room.id} <small>F{room.floor}</small>
              </button>)}</div>
              {to && <button className="text-btn" onClick={() => change(to, undefined)}>Start next route here <Icon name="arrow" size={15}/></button>}
              <small>{temporary ? "Saved until you leave the map." : "Saved in this browser."}</small>
            </>}
          </div>
        </div>
        <section ref={canvasPanel} className="map-canvas" aria-label="Floor plans">
          <div className="map-controls levels">
            <div>
              {model && <button aria-pressed={outside} onClick={() => { setGrounds(false); setOutside(true); }}>Exterior</button>}
              {([1, 2] as const).map(level => <button key={level} aria-pressed={!outside && floor === level} onClick={() => showFloor(level)}>
                Floor {level}
              </button>)}
            </div>
            {!model && <div>
              <button title="Zoom out" disabled={zoom === 1} onClick={() => zoomBy(-.5)}>−</button>
              <button title="Reset zoom" onClick={() => reset()}>{Math.round(zoom * 100)}%</button>
              <button title="Zoom in" disabled={zoom === 5} onClick={() => zoomBy(.5)}>+</button>
            </div>}
          </div>
          {model && <ModelBoundary fallback={fallback}><Suspense fallback={<div className="b3d-fallback">Loading PETHS…</div>}>
            <Building3D labels={labels} grounds={outside && grounds} level={outside ? "exterior" : floor} from={from} to={to} route={route}
              step={step} pin={location.pin} onPick={pickRoom} onLevel={showFloor} onFallback={fallback} />
          </Suspense></ModelBoundary>}
          <div className="map-scroll" style={{aspectRatio: floor === 1 ? "1000 / 810" : "1000 / 765"}} hidden={model} ref={viewport} {...gestures}>
            <div>
              {!model && <>
                <FloorPlan {...{ floor, from, to, route, step }} onPick={pickRoom} onStairs={switchFloor} />
                {location.marker}
              </>}
            </div>
          </div>
          <footer>
            {outside ? <button onClick={() => setGrounds(!grounds)} aria-pressed={grounds}><Icon name="map"/>{grounds ? "Building" : "Grounds"}</button> :
              <span className="stair-key"><i aria-hidden="true" />Stairs</span>}
            {model && !(outside && grounds) && <button className="label-switch" aria-pressed={labels} onClick={() => setLabels(!labels)}>
              Labels {labels ? "on" : "off"}
            </button>}
            {model && <span className="map-gesture-hint">{outside && grounds ? "Full campus · approximate" : outside ? "Blue markers show indoor stairs" : "Drag to rotate · Zoom for rooms"}</span>}
            {outside ? <button onClick={() => showFloor(from?.floor ?? 1)}>
              {route ? "See route" : "Go inside"} <Icon name="arrow" size={14} />
            </button> : stair ? <button onClick={switchFloor}>
              {stair.from.floor === floor ? "Continue on" : "Back to"} floor {otherFloor} <Icon name="arrow" size={14} />
            </button> : <span>{!model && zoom > 1 ? "Drag to pan" : target === "to" ? "Tap a room for directions" : "Tap a room to set start"}</span>}
          </footer>
        </section>
        <section className="map-results" aria-label="Directions" aria-live="polite">
          {route ? <>
            <div className="route-options">
              {options.map((r, i) => <button key={i} aria-pressed={choice === i}
                onClick={() => { setChoice(i); showFloor(from!.floor); canvasPanel.current?.scrollIntoView({block:"nearest"}); }}>
                <b>{i ? "Alternative" : "Shortest on map"}</b>
                <span>{r.via[0].toUpperCase() + r.via.slice(1)}</span>
              </button>)}
            </div>
            <a className="walk-start" href={`/walk#${new URLSearchParams({ from: from!.id, to: to!.id, route: String(choice) })}`}>
              <Icon name="compass" size={18} />
              <span><b>Walk with camera</b><small>At PETHS · Scan a room sign and follow arrows</small></span>
              <Icon name="arrow" size={15} />
            </a>
            <h2>Walking directions</h2>
            <p className="step-hint">Tap a step to see it on the map.</p>
            <ol>
              {route.steps.map((s, i) => <li key={i}>
                <button aria-pressed={step === s} onClick={() => {
                  showFloor(s.to.floor, s);
                  canvasPanel.current?.scrollIntoView({ block: "nearest" });
                }}><b>{i + 1}</b>{model ? s.text.replace(/^Head (up the|down the|left on the|right on the) map/, "Follow the path") : s.text}</button>
              </li>)}
            </ol>
          </> : from && to ? <p role="status">{from === to ? "You’re already there. Pick another room." : "No mapped route connects these places."}</p> : <>
            <h2>Popular places</h2>
            <div className="landmarks">{landmarks.map(([id, icon]) => (
              <button key={id} onClick={() => { tap(byId.get(id)!); canvasPanel.current?.scrollIntoView({block:"nearest"}); }}>
                <Icon name={icon} size={19} />{id === "213" ? "Art · 213" : id}
              </button>
            ))}</div>
          </>}
          <p className="map-note">Approximate map. Routes need school review and haven’t been verified on site. Accessibility details are limited. Follow posted signs and staff directions.</p>
          <details className="map-credit"><summary>About this model</summary>
            <p>The outside follows <a href="https://www.arcgis.com/home/item.html?id=1142c5a1212a47d48ad5e57ac296399d" target="_blank" rel="noreferrer">York Region’s building outline</a>. Heights, finishes and furnishings are illustrative. Routes use two photographed plans and need on-site verification.</p>
            <p>Contains public sector information made available under The Regional Municipality of York's Open Data Licence.</p>
          </details>
        </section>
      </div>
    </div>
  );
}
