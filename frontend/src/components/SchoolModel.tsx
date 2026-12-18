import { memo, useId } from "react";
import { halls, stairs, type Floor, type Place } from "../lib/school";
import { projection } from "../lib/projection";
import type { Route, Step } from "../lib/directions";

interface ModelProps {
  floor: Floor;
  angle: number;
  preview?: boolean;
  from?: Place;
  to?: Place;
  route?: Route;
  step?: Step;
  onPick?: (place: Place) => void;
  onStairs?: () => void;
}

const short: Record<string, string> = {
  "English office": "Off.", "French office": "Off.", "Gym office": "Gym|office",
  "Staff office": "Staff|office", "213": "213 · Art", "207": "207 · Art",
};

export const SchoolModel = memo(function SchoolModel({
  floor, angle, preview, from, to, route, step, onPick, onStairs,
}: ModelProps) {
  const id = useId();
  const { rooms, point, plane, scale, c, s } = projection(floor, angle, preview);
  const corridors = halls.filter(h => h.floor === floor);
  const path = route?.path.filter(p => p.floor === floor).map(p => point(p.x, p.y).join(",")).join(" ");
  const height = (p: Place) => {
    if (p.zone === "entry") return 0;
    if (preview) return p.zone === "sports" ? 66 : p.zone === "services" ? 32 : 48;
    return p === to || p === from ? 29 : 19;
  };

  return (
    <svg className="floor-plan model" viewBox="0 0 1000 765" role="img" aria-hidden={preview}
      aria-label={`3D floor ${floor}. Use From and To to select rooms by name.`}>
      <defs>
        <g id={id + "-base"}>
          {corridors.map((h, i) => <path key={i} d={`M${h.from} L${h.to}`} fill="none" stroke="currentColor" strokeWidth="45" strokeLinecap="round" />)}
          {rooms.filter(p => p.zone !== "entry").map(({ id, box: [x, y, w, h] }) =>
            <rect key={id} x={x-4} y={y-4} width={w+8} height={h+8} fill="currentColor" rx="6" />)}
        </g>
        <linearGradient id={id + "-sheen"} x2="0.35" y2="1">
          <stop stopColor="#fff" stopOpacity=".24" /><stop offset="1" stopColor="#271a57" stopOpacity=".05" />
        </linearGradient>
      </defs>
      <use href={"#" + id + "-base"} transform={plane(-15)} color="#100e23" />
      <use href={"#" + id + "-base"} transform={plane(-9)} color="#535075" />
      <use href={"#" + id + "-base"} transform={plane(0)} color="#34304d" />
      <g transform={plane(0)}>
        {corridors.map((h, i) => <path key={i} d={`M${h.from} L${h.to}`} fill="none" stroke="#686186" strokeWidth="33" strokeLinecap="round" />)}
      </g>
      {rooms.filter(p => p.zone !== "entry").map(place => {
        const [x, y, width, depth] = place.box;
        const x1 = x + 1, y1 = y + 1, x2 = x + width - 1, y2 = y + depth - 1;
        const front = c > 0 ? y2 : y1;
        const side = s > 0 ? x2 : x1;
        const z = height(place);
        const wall = (a: number, b: number, u: number, v: number) =>
          [point(a, b), point(u, v), point(u, v, z), point(a, b, z)].join(" ");
        const selected = place === from ? "from" : place === to ? "to" : "";
        return (
          <g key={place.id} className={`room ${place.zone} ${selected}`} onClick={() => onPick?.(place)}>
            <title>{place.name}</title>
            <polygon points={wall(x1, front, x2, front)} className="front-wall" />
            <polygon points={wall(side, y1, side, y2)} className="side-wall" />
            <g transform={plane(z)}>
              <rect x={x1} y={y1} width={width-2} height={depth-2} rx="3" />
              <path d={`M${x1+2} ${y1+2}H${x2-2}V${y2-2}H${x1+2}Z`} fill={`url(#${id}-sheen)`} />
            </g>
          </g>
        );
      })}
      {!preview && rooms.map(place => {
        const [x, y, w, h] = place.box;
        const lines = (short[place.id] ?? place.id).split("|");
        const entry = place.zone === "entry";
        const offset = place.id === "Crossroads" ? -6 : place.id === "Main entrance" ? 16 : 0;
        const [cx, cy] = point(x + w/2, y + h/2 + offset, height(place));
        // Keep short numbers horizontal. Long names follow the long edge of the roof.
        const rotate = entry || lines.some(line => line.length > 5) ? Math.atan(.71 * s / c) * 180 / Math.PI : 0;
        const size = scale * Math.min(entry ? 17 : w > 110 ? 20 : 17, ...lines.map(line => (w-3) / (.66 * line.length)));
        return <g key={place.id} transform={`translate(${cx} ${cy}) rotate(${rotate})`} className={entry ? "entry-name" : "roof-name"}
          onClick={() => onPick?.(place)}>
          {lines.map((line, i) => <text key={line} y={(i - (lines.length-1)/2)*size} fontSize={size}>{line}</text>)}
        </g>;
      })}
      {path && <g fill="none" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none">
        <polyline points={path} stroke="#16122a" strokeWidth="16" />
        <polyline points={path} stroke="#51ffcd" strokeWidth="9" />
        {step?.from.floor === floor && <polyline points={[point(step.from.x,step.from.y),point(step.to.x,step.to.y)].join(" ")} stroke="white" strokeWidth="7" />}
      </g>}
      {!preview && stairs.map(({ at: [x, y], lower, upper }) => {
        const active = route?.path.some(p => p.floor === floor && p.x === x && p.y === y);
        return <g key={x + "-" + y} transform={`translate(${point(x,y)})`} className="map-stair" onClick={onStairs}>
          <title>Stairs by {floor === 1 ? lower : upper}</title>
          <rect x="-14" y="-14" width="28" height="28" rx="6" fill={active ? "#51ffcd" : "#ffce72"} stroke="#231b36" strokeWidth="2"/>
          <path d="M-9 8h6V2h6v-6h6v-5" strokeWidth="3.5" stroke="#211f30" fill="none" />
        </g>;
      })}
      {preview && to && <g transform={`translate(${point(...to.stop)})`}>
        <path d="M0 0Q-42-43-42-71a42 42 0 1 1 84 0Q42-43 0 0Z" fill="#ff91b1" stroke="#342646" strokeWidth="7"/>
        <circle cy="-70" r="16" fill="#fff5f7" />
      </g>}
      {!preview && [from, to].map((place, i) => place?.floor === floor && (
        <g key={i} transform={`translate(${point(...place.stop)})`} pointerEvents="none">
          <circle r="16" stroke="#151325" strokeWidth="3" fill={i ? "#ffacc2" : "#b9acff"} />
          <text fontSize="20" fill="#171325">{i ? "B" : "A"}</text>
        </g>
      ))}
    </svg>
  );
});
