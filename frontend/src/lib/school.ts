// Schematic coordinates traced from the two supplied plans. A place's stop
// is in the hallway beside it. Room interiors are never through routes.
export type Floor = 1 | 2;
export type Point = [number, number];
export type Zone = "class" | "science" | "sports" | "arts" | "services" | "entry";
export interface Place {
  id: string;
  name: string;
  floor: Floor;
  zone: Zone;
  box: [number, number, number, number];
  stop: Point;
  aliases: string[];
}
export interface Hall {
  floor: Floor;
  from: Point;
  to: Point;
  name: string;
}
export const places: Place[] = [];
export const halls: Hall[] = [];
export const stairs: { at: Point; lower: string; upper: string }[] = [
  { at: [32, 126], lower: "160", upper: "255" },
  { at: [476, 166], lower: "148", upper: "247" },
  { at: [688, 120], lower: "121", upper: "226" },
  { at: [253, 310], lower: "the caretaker’s office", upper: "251" },
  { at: [892, 310], lower: "110A", upper: "216" },
  { at: [892, 625], lower: "104", upper: "204" },
  // The two blue stair bars at the Crossroads on the school's first-floor plan.
  { at: [600, 290], lower: "the gym office", upper: "236" },
  { at: [600, 500], lower: "the library", upper: "207" },
];

function add(floor: Floor, id: string, zone: Zone, box: Place["box"], stop: Point, ...aliases: string[]) {
  const name = /^\d/.test(id) ? "Room " + id : id;
  places.push({ floor, id, name, zone, box, stop, aliases });
}

for (const floor of [1, 2] as const) {
  const first = floor === 1;
  const hall = (from: Point, to: Point, name: string) => halls.push({ floor, from, to, name });
  hall([32, 126], [300, 126], first ? "English hall" : "French hall");
  hall([300, 126], [300, first ? 694 : 310], first ? "west hall" : "math hall");
  hall([388, 166], [388, 310], first ? "hall by 146" : "hall by 245");
  hall([388, 166], [476, 166], first ? "hall by 149" : "hall by 248");
  hall([253, 310], [892, 310], "science hall");
  hall([600, 250], [600, first ? 704 : 530], "Crossroads");
  hall([680, 152], [680, 310], first ? "hall by 122" : "hall by 227");
  hall([765, 152], [765, 310], first ? "hall by 118" : "computer hall");
  hall([680, 152], [765, 152], first ? "hall by 120" : "business hall");
  hall([688, 120], [688, 152], first ? "stairs by 121" : "stairs by 226");
  hall([855, 310], [855, 625], first ? "east hall" : "geography hall");
  hall([855, 625], [892, 625], first ? "hall by 104" : "history hall");
  hall([first ? 217 : 600, 530], [855, 530], first ? "gym hall" : "Crossroads");

  // West classroom wing and the central stairwell.
  const subject = first ? "English" : "French";
  const west = first ? ["160", "159", "158", "157"] : ["255", "254", "253", "252"];
  west.forEach((id, i) => add(floor, id, "class", [55 + i * 56, 53, 54, 50], [82 + i * 56, 126], subject));
  const opposite = first ? ["161", "162", "163"] : ["256", "257", "258"];
  opposite.forEach((id, i) => add(floor, id, "class", [65 + i * 60, 149, 58, 50], [94 + i * 60, 126], subject));
  add(floor, first ? "English office" : "French office", "services", [245, 149, 34, 50], [262, 126]);
  const middle = first ? ["150", "151", "152"] : ["249", "250", "251"];
  middle.forEach((id, i) => add(floor, id, "class", [322, 111 + i * 59, 45, 57], [300, 139 + i * 59], first ? "English" : "Math"));
  add(floor, first ? "149" : "248", "class", [370, 85, 76, 58], [409, 166]);
  add(floor, first ? "148" : "247", "class", [450, 70, 74, 73], [461, 166]);
  add(floor, first ? "146" : "245", "class", [410, 188, 65, 49], [388, 212]);
  add(floor, first ? "144" : "243", "class", [410, 239, 65, 49], [388, 263]);

  // Science and the small loop around the two interior classrooms.
  add(floor, first ? "147" : "246", "science", [484, 186, 61, 48], [514, 310], "Science");
  add(floor, first ? "135" : "236", "science", [548, 186, 58, 48], [600, 250], "Science", "Lab");
  add(floor, first ? "122" : "227", "science", [609, 186, 50, 48], [680, 210], "Science");
  add(floor, first ? "121" : "226", "science", [605, 65, 55, 88], [680, 164]);
  add(floor, first ? "120" : "225", "science", [712, 72, 55, 58], [740, 152], first ? "Science" : "Business");
  const inner = first ? ["117", "116"] : ["222", "221"];
  inner.forEach((id, i) => add(floor, id, "science", [700, 174 + i * 58, 45, 56], [680, 202 + i * 58]));
  const east = first ? ["119", "118", "115"] : ["224", "223", "220"];
  east.forEach((id, i) => add(floor, id, "science", [787, 84 + i * 69, 67, 67], [765, 158 + i * 49], first ? "Science" : "Computer science"));
}

// Portables 1 to 3 stand in a row outside the north doors, beside the track.
// A path runs along them from the doors by 149 and by 121.
halls.push(
  { floor: 1, from: [400, 50], to: [688, 50], name: "path by the portables" },
  { floor: 1, from: [448, 50], to: [448, 166], name: "north doors by 149" },
  { floor: 1, from: [688, 50], to: [688, 120], name: "north doors by 121" },
);
[[392, 84], [480, 100], [584, 100]].forEach(([x, w], i) =>
  add(1, `Portable ${i + 1}`, "class", [x, 6, w, 38], [x + w / 2, 50], `P${i + 1}`, "portable", "portables"));

add(1, "Main entrance", "entry", [505, 716, 190, 30], [600, 704], "front doors", "main doors");
add(1, "West entrance", "entry", [56, 514, 143, 32], [217, 530], "west parking");
add(1, "Music entrance", "entry", [214, 716, 172, 30], [300, 694]);
add(1, "Crossroads", "entry", [615, 503, 139, 16], [600, 530], "intersection");
add(1, "Caretakers", "services", [201, 333, 77, 82], [300, 372]);
add(1, "172", "sports", [201, 418, 77, 89], [300, 462], "Weight room");
add(1, "Changerooms", "sports", [322, 333, 180, 57], [411, 310], "locker rooms", "change rooms");
add(1, "Gym office", "sports", [505, 333, 73, 57], [542, 310], "phys ed");
["Gym C", "Gym B", "Gym A"].forEach((id, i) =>
  add(1, id, "sports", [322 + 86 * i, 393, 84, 114], [364 + 86 * i, 530], "gymnasium"));
add(1, "Guidance", "services", [622, 333, 211, 56], [722, 310], "counsellor", "counselor");
add(1, "Library", "services", [622, 392, 211, 106], [725, 530], "learning commons");
add(1, "Office", "services", [622, 608, 211, 83], [600, 648], "main office", "reception");
add(1, "102", "services", [622, 552, 65, 53], [654, 530]);
add(1, "102A", "services", [690, 552, 60, 53], [720, 530]);
add(1, "175", "arts", [199, 555, 79, 62], [300, 586], "Music");
add(1, "177", "arts", [199, 620, 79, 71], [300, 656], "Music");
add(1, "178", "arts", [322, 608, 81, 83], [300, 646], "Theatre", "drama", "theater");
add(1, "179", "arts", [322, 552, 81, 53], [363, 530]);
add(1, "Servery", "services", [406, 552, 80, 53], [445, 530]);
add(1, "Staff office", "services", [489, 552, 89, 53], [534, 530]);
add(1, "Stage", "arts", [406, 608, 46, 83], [600, 651], "cafeteria stage");
add(1, "Cafeteria", "arts", [455, 608, 123, 83], [600, 651], "caf", "lunch");
["110A", "110", "106", "105", "104"].forEach((id, i) =>
  add(1, id, "class", [877, 333 + i * 54, 91, 52], [855, 359 + i * 54]));

// On floor two there is no corridor across the gym roof.
["218", "213", "207"].forEach((id, i) =>
  add(2, id, "arts", [622, 333 + i * 57, 211, 55], [855, 360 + i * 57], ...(i ? ["Art room"] : [])));
add(2, "203", "arts", [719, 601, 114, 46], [855, 623]);
add(2, "200", "arts", [719, 553, 114, 46], [855, 576]);
["216", "215", "210", "206", "205", "204"].forEach((id, i) =>
  add(2, id, "class", [877, 333 + 45 * i, 91, 43], [855, 354 + 45 * i], i < 3 ? "Geography" : "History"));

export const byId = new Map(places.map(place => [place.id, place]));
const normalize = (value: string) => value.trim().toLowerCase().replace(/^(?:room|rm)\.?\s*#?\s*/i, "").replace(/\s+/g, " ");

export function findPlace(value?: string | null): Place | undefined {
  if (!value) return;
  const query = normalize(value);
  const matches = places.filter(place => [place.id, ...place.aliases].some(name => normalize(name) === query));
  return matches.length === 1 ? matches[0] : undefined;
}

export function searchPlaces(value: string): Place[] {
  const query = normalize(value);
  if (!query) return places;
  const found = places.filter(place => [place.id, place.name, ...place.aliases]
    .some(name => name.toLowerCase().includes(query)));
  const exact = findPlace(value);
  return exact ? [exact, ...found.filter(place => place !== exact)] : found;
}
