import { halls, places, stairs, type Floor, type Place, type Point } from "./school";

export interface Stop {
  floor: Floor;
  x: number;
  y: number;
}
interface Edge {
  to: Stop;
  length: number;
  hall: string;
  outdoor: boolean;
}
export interface Step {
  from: Stop;
  to: Stop;
  text: string;
}
export interface Route {
  length: number;
  path: Stop[];
  steps: Step[];
  via: string;
}

// Drawing and routing use the same hall centrelines. Coincident endpoints
// and intermediate room stops split each hall into walkable edges.
const graph = new Map<Stop, Edge[]>();
const positions = new Map<string, Stop>();
function stop(floor: Floor, [x, y]: Point): Stop {
  const key = [floor, x, y].join("/");
  const existing = positions.get(key);
  if (existing) return existing;
  const node = { floor, x, y };
  positions.set(key, node);
  graph.set(node, []);
  return node;
}

function connect(a: Stop, b: Stop, hall: string, outdoor = false) {
  // A cross-floor journey uses exactly one flight, common to all candidates.
  const length = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  graph.get(a)!.push({ to: b, length, hall, outdoor });
  graph.get(b)!.push({ to: a, length, hall, outdoor });
}

for (const hall of halls) {
  stop(hall.floor, hall.from);
  stop(hall.floor, hall.to);
}
for (const place of places) stop(place.floor, place.stop);
for (const stair of stairs) connect(stop(1, stair.at), stop(2, stair.at), "stairs");

// Intersections that are interior to both crossing lines.
for (const horizontal of halls.filter(h => h.from[1] === h.to[1])) {
  for (const vertical of halls.filter(h => h.from[0] === h.to[0] && h.floor === horizontal.floor)) {
    const x = vertical.from[0];
    const y = horizontal.from[1];
    if (horizontal.from[0] <= x && x <= horizontal.to[0] && vertical.from[1] <= y && y <= vertical.to[1]) {
      stop(horizontal.floor, [x, y]);
    }
  }
}
for (const hall of halls) {
  const nodes = [...positions.values()].filter(p => p.floor === hall.floor
    && hall.from[0] <= p.x && p.x <= hall.to[0] && hall.from[1] <= p.y && p.y <= hall.to[1]);
  nodes.sort((a, b) => a.x - b.x || a.y - b.y);
  nodes.slice(1).forEach((node, i) => connect(nodes[i], node, hall.name, hall.outdoor));
}

function stairName(node: Stop) {
  const stair = stairs.find(s => s.at[0] === node.x && s.at[1] === node.y)!;
  return "stairs by " + (node.floor === 1 ? stair.lower : stair.upper);
}

function direction(from: Stop, to: Stop) {
  if (from.floor !== to.floor) return "stairs";
  if (from.x !== to.x) return from.x < to.x ? "right" : "left";
  return from.y < to.y ? "down" : "up";
}

function describe(path: Stop[], destination: Place): Step[] {
  const steps: Step[] = [];
  let start = 0;
  while (start < path.length - 1) {
    const from = path[start];
    const heading = direction(from, path[start + 1]);
    let end = start + 1;
    while (end + 1 < path.length && direction(path[end], path[end + 1]) === heading) end++;
    const to = path[end];
    if (heading === "stairs") {
      steps.push({ from, to, text: `Take the ${stairName(from)} ${to.floor === 2 ? "up" : "down"} to floor ${to.floor}.` });
    } else {
      const previous = steps.at(-1);
      let action = "Go";
      if (previous && previous.from.floor === from.floor) {
        const turn = (from.x - previous.from.x) * (to.y - from.y) - (from.y - previous.from.y) * (to.x - from.x);
        action = turn > 0 ? "Turn right" : "Turn left";
      }
      let target: string;
      if (end === path.length - 1) target = destination.name;
      else if (path[end + 1].floor !== to.floor) target = "the " + stairName(to);
      else if (to.x === 600 && to.y === 530) target = "Crossroads";
      else {
        const hall = graph.get(to)!.find(edge => edge.to === path[end + 1])!.hall;
        target = hall === "Crossroads" ? "the central hall" : "the " + hall;
      }
      if (action === "Go") {
        action = { up: "Head up the map", down: "Head down the map", left: "Head left on the map", right: "Head right on the map" }[heading];
      }
      if (from.floor === 1 && from.x === 600 && from.y === 704) {
        action = to.y < 648 ? "Walk past the office" : "Walk straight ahead";
      }
      const northPath = from.floor === 1 && (from.x === 448 || from.x === 688) && from.x === to.x;
      if (northPath && to.y === 26) action = "Go outside through the north doors";
      if (northPath && from.y === 26) action = "Enter through the north doors and continue";
      steps.push({ from, to, text: `${action} to ${target}.` });
    }
    start = end;
  }
  return steps;
}

// Dijkstra over the corridor graph. On the destination floor, never leave it.
function shortest(origin: Place, destination: Place, blocked?: [Stop, Stop]): Route | null {
  const start = stop(origin.floor, origin.stop);
  const goal = stop(destination.floor, destination.stop);
  const distances = new Map<Stop, number>([[start, 0]]);
  const previous = new Map<Stop, Stop>();
  const queue = new Set([start]);
  while (queue.size) {
    let current = queue.values().next().value!;
    for (const node of queue) if (distances.get(node)! < distances.get(current)!) current = node;
    if (current === goal) break;
    queue.delete(current);
    for (const edge of graph.get(current)!) {
      const next = edge.to;
      if (edge.outdoor && !origin.id.startsWith("Portable ") && !destination.id.startsWith("Portable ")) continue;
      if (current.floor === goal.floor && next.floor !== goal.floor) continue;
      if (blocked && blocked.includes(current) && blocked.includes(next)) continue;
      const distance = distances.get(current)! + edge.length;
      if (distance >= (distances.get(next) ?? Infinity)) continue;
      distances.set(next, distance);
      previous.set(next, current);
      queue.add(next);
    }
  }
  if (!distances.has(goal)) return null;
  const path = [goal];
  while (path[0] !== start) path.unshift(previous.get(path[0])!);
  const steps = describe(path, destination);
  const stair = steps.find(step => step.from.floor !== step.to.floor);
  const longest = [...steps].sort((a, b) => segmentLength(b) - segmentLength(a))[0];
  let via = "Same hallway";
  if (stair) via = stairName(stair.from);
  else if (longest) {
    const index = path.indexOf(longest.from);
    via = graph.get(longest.from)!.find(edge => edge.to === path[index + 1])!.hall;
  }
  return { length: distances.get(goal)!, path, steps, via };
}

function segmentLength(step: Step) {
  return Math.abs(step.from.x - step.to.x) + Math.abs(step.from.y - step.to.y);
}

export function routes(origin: Place, destination: Place): Route[] {
  if (origin === destination) return [];
  const best = shortest(origin, destination);
  if (!best) return [];
  // Any other simple path must skip at least one edge of the best path.
  // For different floors, prefer a different staircase for the alternative.
  const candidates: Route[] = [];
  for (let i = 1; i < best.path.length; i++) {
    const a = best.path[i - 1];
    const b = best.path[i];
    if (origin.floor !== destination.floor && a.floor === b.floor) continue;
    const alternative = shortest(origin, destination, [a, b]);
    if (alternative) candidates.push(alternative);
  }
  const other = candidates.sort((a, b) => a.length - b.length)[0];
  if (!other) return [best];
  if (other.via === best.via) {
    const newStop = other.path.find(node => !best.path.includes(node));
    const landmark = places.find(place => stop(place.floor, place.stop) === newStop);
    other.via = landmark ? "near " + landmark.name : "alternate hallway";
  }
  return [best, other];
}
