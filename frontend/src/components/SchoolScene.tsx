import { useId } from "react";

/* The school's main entrance at dusk, drawn in code in the app's colours.
   Made from scratch, not traced from photos. It shows the real building's
   shape: the stone-block wing with sunshades, the tall block pillar, the
   white canopy on one column over four doors, and the red-brick wing behind
   trees. There's no logo or crest anywhere.

   The scene comes in layers that share one 1600 × 1000 box, so the intro
   can move them at different speeds (parallax):
     Sky        sky, glow, stars, distant rooftops
     Building   the school, walkway and light from the entrance
     Foreground trees and lamp posts
     Hallway    the front hallway, seen through the open doors */

export const SCENE = { w: 1600, h: 1000 };
const GROUND = 760;

/** The opening behind the four doors, in scene units. */
export const DOORWAY = { x: 790, y: 640, w: 240, h: 120 };
export const LEAVES = [
  { x: 790, w: 56, hinge: "left" },
  { x: 846, w: 56, hinge: "right" },
  { x: 918, w: 56, hinge: "left" },
  { x: 974, w: 56, hinge: "right" },
] as const;
export const MULLION = { x: 902, w: 16 };
/** The middle of the doorway, as a share of the scene: where the camera aims. */
export const DOOR_FOCUS = {
  x: (DOORWAY.x + DOORWAY.w / 2) / SCENE.w,
  y: (DOORWAY.y + DOORWAY.h / 2) / SCENE.h,
};

/** Ids safe to use inside url(#…), unique per drawing. */
function useIds() {
  const base = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (name: string) => `${name}-${base}`;
}

/** The same "random" numbers every time, so the drawing never changes. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

type Box = readonly [number, number, number, number];

const VIEW = `0 0 ${SCENE.w} ${SCENE.h}`;

export function Sky({ className, stars = true, light = "evening" }: { className?: string; stars?: boolean; light?: "morning" | "day" | "evening" }) {
  const id = useIds();
  const palette = {
    morning: ["#3f426f", "#937fbc", "#ffba90", "#ffe2b5", "#e29f90"],
    day: ["#274777", "#5986b6", "#aae1f5", "#ffeed6", "#c8abba"],
    evening: ["#151330", "#534575", "#dd8586", "#ffbc91", "#C77F86"],
  }[light];
  const rand = seeded(7);
  const points = Array.from({ length: 80 }, () => ({
    x: rand() * SCENE.w, y: rand() * 420, r: 0.6 + rand() * 1.3, o: 0.25 + rand() * 0.6,
  }));
  // Rooftops and treetops of the neighbourhood behind the school.
  const rand2 = seeded(21);
  let skyline = `M0 ${GROUND}`;
  for (let x = 0; x <= SCENE.w; x += 40) {
    const roof = rand2() > 0.55;
    const h = roof ? 600 + rand2() * 30 : 585 + rand2() * 45;
    skyline += roof ? ` L${x} ${h + 18} L${x + 20} ${h} L${x + 40} ${h + 18}` : ` Q${x + 20} ${h - 22} ${x + 40} ${h}`;
  }
  skyline += ` L${SCENE.w} ${GROUND} Z`;
  return (
    <svg className={className} viewBox={VIEW} aria-hidden="true">
      <defs>
        <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette[0]} />
          <stop offset="0.26" stopColor={palette[1]} />
          <stop offset="0.48" stopColor={palette[2]} />
          <stop offset="0.74" stopColor={palette[3]} />
          <stop offset="0.82" stopColor={palette[4]} />
        </linearGradient>
        <radialGradient id={id("glow")}>
          <stop offset="0" stopColor="#FFC9A8" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#FF8FA3" stopOpacity="0.18" />
          <stop offset="1" stopColor="#FF8FA3" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={SCENE.w} height={SCENE.h} fill={`url(#${id("sky")})`} />
      <ellipse cx={1150} cy={390} rx={520} ry={300} fill={`url(#${id("glow")})`} />
      {stars && points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#F5F3FB" opacity={p.o} />)}
      <circle cx="1148" cy={light === "day" ? 354 : 310} r="54" fill="#ffefcc"/>
      <g fill={light === "day" ? "#ffffff" : "#ffcfad"} opacity=".42">
        <path d="M726 303q76-9 136-7 61-17 97-8l93 6-183 9zM993 336l136-9 96-3 113 9-100 2z"/>
        <path d="M1143 238q60-8 91-6 67-16 116-3l180 11zM805 382l113-21 57 2 95 7z"/>
      </g>
      <path d={skyline} fill="#2A2142" />
    </svg>
  );
}

export function Building({ className, ground = true }: { className?: string; ground?: boolean }) {
  const id = useIds();
  const u = (name: string) => `url(#${id(name)})`;

  // Which windows have the lights on. Fixed, so it looks the same each time.
  const rand = seeded(3);
  const lit = () => rand() > 0.71;

  const pane = ([x, y, w, h]: Box, on: boolean, key: string) => (
    <g key={key} className="sc-pane" data-on={on}>
      <rect x={x} y={y} width={w} height={h} fill={on ? u("lit") : u("glass")} />
      {on
        ? <rect x={x} y={y} width={w} height={h * 0.18} fill="#FFF4DC" opacity={0.35} />
        : <path d={`M${x} ${y + h * 0.75} L${x + w * 0.55} ${y} L${x + w * 0.8} ${y} L${x} ${y + h}Z`} fill="#A99BFF" opacity={0.08} />}
      <path d={`M${x} ${y}h${w}v${h*.11}l${-w+5} 1v${h*.88}h-5Z`} fill="#11172d" opacity=".29"/>
      <path d={`M${x} ${y+h-4}h${w}`} stroke="#f3cfb6" opacity=".52" strokeWidth="2"/>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="#1D1930" strokeOpacity={0.6} strokeWidth={1.5} />
    </g>
  );

  /** A window split into two panes, either half lit or both. */
  const window2 = (x: number, y: number, w: number, h: number, key: string) => {
    const a = lit();
    const b = a ? rand() > 0.3 : lit();
    return (
      <g key={key}>
        {pane([x, y, w / 2, h], a, "a")}
        {pane([x + w / 2, y, w / 2, h], b, "b")}
      </g>
    );
  };

  const sunshade = (a: number, b: number, y: number, key: string) => (
    <g key={key}>
      <rect x={a + 2} y={y + 36} width={b - a - 4} height={9} fill="#0E0B1A" opacity={0.3} />
      <path d={`M${a - 6} ${y} H${b + 6} L${b - 2} ${y + 34} H${a + 2}Z`} fill={u("shade")} />
      {[0.2, 0.4, 0.6, 0.8].map(t => (
        <line key={t} x1={a + (b - a) * t} y1={y + 2} x2={a + (b - a) * t} y2={y + 33} stroke="#7E7596" strokeWidth={1.2} opacity={0.55} />
      ))}
      <line x1={a - 6} y1={y} x2={b + 6} y2={y} stroke="#F2EEFA" strokeWidth={1.5} opacity={0.7} />
    </g>
  );

  const bays = Array.from({ length: 5 }, (_, i) => [91+i*110, 189+i*110]);
  // Low planting along the left wing: round bushes that all sit on one line.
  const bushRand = seeded(11);
  let hedge = `M40 ${GROUND} V744`;
  let hedgeRim = "";
  for (let x = 40; x < 720; x += 34) {
    const h = 16 + bushRand() * 16;
    hedge += ` q17 ${-h * 1.4} 34 0`;
    hedgeRim += ` M${x + 7} ${744 - h * 0.5} q10 ${-h * 0.4} 20 -2`;
  }
  hedge += ` V${GROUND} Z`;
  const columns = [78,188,298,408,518,628];
  const rightWindows = [[1088, 1128], [1168, 1248], [1288, 1328], [1388, 1468], [1508, 1532]] as const;

  return (
    <svg className={className} viewBox={VIEW} aria-hidden="true">
      <defs>
        <linearGradient id={id("stone")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dfc9ad" />
          <stop offset="1" stopColor="#837785" />
        </linearGradient>
        <linearGradient id={id("stoneDark")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ae9989" />
          <stop offset="1" stopColor="#5F5478" />
        </linearGradient>
        <linearGradient id={id("pillar")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#e5d4bc" />
          <stop offset="0.7" stopColor="#cdb399" />
          <stop offset="1" stopColor="#7A6D93" />
        </linearGradient>
        <linearGradient id={id("brick")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b3685a" />
          <stop offset="1" stopColor="#5E2F45" />
        </linearGradient>
        <linearGradient id={id("glass")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#74909b" />
          <stop offset="1" stopColor="#142c42" />
        </linearGradient>
        <linearGradient id={id("lit")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE3AE" />
          <stop offset="1" stopColor="#F4A86E" />
        </linearGradient>
        <linearGradient id={id("mull")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#E4DEF0" />
          <stop offset="1" stopColor="#A79FBE" />
        </linearGradient>
        <linearGradient id={id("shade")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D9D3E8" />
          <stop offset="1" stopColor="#9A92B2" />
        </linearGradient>
        <linearGradient id={id("canopy")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F1EDF8" />
          <stop offset="1" stopColor="#BDB4D2" />
        </linearGradient>
        <linearGradient id={id("ground")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3A3352" />
          <stop offset="1" stopColor="#17142A" />
        </linearGradient>
        <linearGradient id={id("walk")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5A5175" />
          <stop offset="1" stopColor="#2E2845" />
        </linearGradient>
        <radialGradient id={id("spill")}>
          <stop offset="0" stopColor="#FFD08A" stopOpacity="0.75" />
          <stop offset="0.5" stopColor="#FFC37A" stopOpacity="0.25" />
          <stop offset="1" stopColor="#FFC37A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id("downlight")}>
          <stop offset="0" stopColor="#FFF1CF" stopOpacity="0.8" />
          <stop offset="1" stopColor="#FFF1CF" stopOpacity="0" />
        </radialGradient>
        <pattern id={id("blocks")} width="48" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 0.5H48M0 12.5H48M0.5 0V12M24.5 12V24" stroke="#1D1530" strokeOpacity="0.2" fill="none" />
        </pattern>
        <pattern id={id("bricks")} width="28" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 0.5H28M0 6.5H28M0.5 0V6M14.5 6V12" stroke="#2A0E1C" strokeOpacity="0.35" fill="none" />
        </pattern>
        <linearGradient id={id("haze")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C77F86" stopOpacity="0" />
          <stop offset="1" stopColor="#C77F86" stopOpacity="0.16" />
        </linearGradient>
      </defs>

      {ground && <rect y={GROUND} width={SCENE.w} height={SCENE.h - GROUND} fill={u("ground")} />}

      {/* Red-brick wing on the right, with a stone upper storey */}
      <g>
        <rect x={1500} y={400} width={100} height={GROUND - 400} fill={u("stone")} />
        <rect x={1500} y={400} width={100} height={GROUND - 400} fill={u("blocks")} />
        <rect x={1534} y={430} width={34} height={290} fill={u("lit")} opacity={0.9} />
        <rect x={1060} y={450} width={440} height={GROUND - 450} fill={u("stoneDark")} />
        <rect x={1060} y={450} width={440} height={116} fill={u("blocks")} />
        {[[1110, 1200], [1260, 1350], [1410, 1490]].map(([a, b], i) => pane([a, 482, b - a, 40], i === 1, `s${a}`))}
        <rect x={1060} y={566} width={540} height={12} fill="#B7A9C4" />
        <rect x={1060} y={578} width={440} height={GROUND - 578} fill={u("brick")} />
        <rect x={1060} y={578} width={440} height={GROUND - 578} fill={u("bricks")} />
        {rightWindows.map(([a, b], i) => (
          <g key={a}>
            {pane([a, 612, b - a, 78], i % 2 === 0, "w")}
            <rect x={a - 4} y={690} width={b - a + 8} height={6} fill="#C5B8D0" />
          </g>
        ))}
        <rect x={1056} y={444} width={548} height={8} fill="#C4B8D2" />
      </g>

      {/* Middle block behind the canopy, with a band of upper windows */}
      <g>
        <rect x={764} y={420} width={296} height={GROUND - 420} fill={u("stoneDark")} />
        <rect x={764} y={420} width={296} height={30} fill="#B9B0CB" />
        {[800, 840, 880, 920, 960, 1000, 1040].map(x => <line key={x} x1={x} y1={420} x2={x} y2={450} stroke="#8F86A6" />)}
        <rect x={772} y={456} width={236} height={50} fill={u("lit")} />
        <rect x={772} y={456} width={236} height={10} fill="#FFF4DC" opacity={0.4} />
        {[811, 850, 890, 929, 968].map(x => <line key={x} x1={x} y1={456} x2={x} y2={506} stroke="#3B2F45" strokeWidth={3} />)}
        {/* Entrance frame, glass transom and the brick pier beside it */}
        <rect x={782} y={594} width={256} height={GROUND - 594} fill="#2C2740" />
        <rect x={790} y={602} width={240} height={34} fill={u("lit")} />
        {[846, 902, 918, 974].map(x => <line key={x} x1={x} y1={602} x2={x} y2={636} stroke="#2C2740" strokeWidth={4} />)}
        {LEAVES.map(leaf => <g key={leaf.x}>
          <rect x={leaf.x} y={640} width={leaf.w} height={120} stroke="#2d2a42" strokeWidth={3} fill="#868092"/>
          <rect x={leaf.x+9} y={651} width={leaf.w-18} height={41} fill={u("glass")}/>
          <rect x={leaf.x+6} y={704} width={leaf.w-12} height={3} fill="#dad1c0"/>
        </g>)}
        <rect x={1038} y={594} width={22} height={GROUND - 594} fill={u("brick")} />
        <rect x={1038} y={594} width={22} height={GROUND - 594} fill={u("bricks")} />
      </g>

      {/* Light from the open doors, across the walkway */}
      <ellipse className="sc-spill" cx={910} cy={GROUND + 18} rx={330} ry={70} fill={u("spill")} />

      {/* Left wing: two storeys of stone block, tall windows and sunshades */}
      <g>
        <rect x={40} y={330} width={680} height={GROUND - 330} fill={u("stone")} />
        <rect x={40} y={330} width={680} height={GROUND - 330} fill={u("blocks")} />
        <rect x={34} y={322} width={692} height={12} fill="#C9BDD6" />
        {columns.map(c => <rect key={c} x={c} y={346} width={16} height={389} fill={u("mull")} />)}
        {bays.map(([a, b]) => (
          <g key={a}>
            {window2(a + 6, 360, b - a - 12, 70, "u")}
            {sunshade(a, b, 434, "s1")}
            {window2(a + 6, 480, b - a - 12, 50, "m")}
            {sunshade(a, b, 534, "s2")}
            {window2(a + 6, 584, b - a - 12, 151, "g")}
            <line x1={a + 6} y1={612} x2={b - 6} y2={612} stroke="#1D1930" strokeOpacity={0.6} strokeWidth={2} />
          </g>
        ))}
        {/* Tall glass column: a stairwell, lights on */}
        <rect x={626} y={346} width={54} height={389} fill={u("lit")} />
        {[394, 442, 490, 538, 586, 634, 682].map(y => <line key={y} x1={626} y1={y} x2={680} y2={y} stroke="#4A3A4E" strokeWidth={2.5} />)}
        <rect x={626} y={346} width={54} height={389} fill="none" stroke="#E4DEF0" strokeWidth={3} />
        <rect x={40} y={735} width={680} height={25} fill="#4F4565" />
        {/* Low planting along the wing */}
        <path fill="#1F3A3E" d={hedge} />
        <path fill="none" stroke="#8BE3B5" strokeOpacity={0.2} strokeWidth={2} d={hedgeRim} />
      </g>

      {/* The white canopy over the entrance, sloping down at its left end */}
      <g>
        <rect x={764} y={576} width={396} height={20} fill="#0E0B1A" opacity={0.35} />
        <path d="M690 530 H1160 V576 L792 582 L690 616 Z" fill={u("canopy")} />
        <path d="M792 582 L690 616 L690 624 L800 590 Z" fill="#6A6082" />
        <line x1={690} y1={530} x2={1160} y2={530} stroke="#FFFFFF" strokeWidth={2} opacity={0.8} />
        {[736, 782, 828, 874, 920, 966, 1012, 1058, 1104].map(x => (
          <line key={x} x1={x} y1={532} x2={x} y2={576} stroke="#8A80A6" strokeOpacity={0.35} />
        ))}
        {[830, 910, 990, 1070].map(x => (
          <g key={x}>
            <ellipse cx={x} cy={640} rx={46} ry={60} fill={u("downlight")} opacity={0.5} />
            <ellipse cx={x} cy={588} rx={8} ry={2.5} fill="#FFF6DE" />
          </g>
        ))}
        <rect x={1128} y={576} width={10} height={GROUND - 576} fill={u("mull")} />
      </g>

      {/* The tall block pillar, in front of the canopy */}
      <g>
        <rect x={720} y={190} width={44} height={GROUND - 190} fill={u("pillar")} />
        {Array.from({ length: 20 }, (_, i) => 190 + 28 * (i + 1)).map(y => (
          <line key={y} x1={720} y1={y} x2={764} y2={y} stroke="#3A2E4E" strokeOpacity={0.22} />
        ))}
        <line x1={742} y1={190} x2={742} y2={GROUND} stroke="#3A2E4E" strokeOpacity={0.12} />
        <rect x={716} y={184} width={52} height={8} fill="#D6CBE2" />
        <rect x={721} y={190} width={3} height={GROUND - 190} fill="#FFFFFF" opacity={0.35} />
      </g>

      {/* Walkway to the doors, sidewalk and curb */}
      {ground && (
        <g>
          <rect y={GROUND} width={SCENE.w} height={40} fill="#3C3555" />
          <path d={`M780 ${GROUND} H1040 L1120 ${SCENE.h} H700 Z`} fill={u("walk")} />
          <path d={`M0 ${GROUND + 92} Q800 ${GROUND + 36} ${SCENE.w} ${GROUND + 100}`} fill="none" stroke="#7A6F98" strokeWidth={4} />
          <path d={`M0 ${GROUND + 96} Q800 ${GROUND + 40} ${SCENE.w} ${GROUND + 104} V${SCENE.h} H0 Z`} fill="#1C182E" opacity={0.55} />
          {[200, 330, 1260, 1390, 1520].map(x => (
            <line key={x} x1={x} y1={GROUND + 140} x2={x - 60} y2={SCENE.h} stroke="#FFC37A" strokeOpacity={0.18} strokeWidth={3} />
          ))}
          <ellipse className="sc-spill" cx={910} cy={GROUND + 60} rx={260} ry={90} fill={u("spill")} opacity={0.6} />
        </g>
      )}
      <rect y={440} width={SCENE.w} height={GROUND - 440} fill={u("haze")} />
    </svg>
  );
}

function tree(cx: number, top: number, r: number, key: string, fill: string, rim: string) {
  const rand = seeded(cx + 81);
  // Small, uneven silhouettes form the canopy without animating individual leaves.
  const crown = (x: number, y: number, radius: number) =>
    Array.from({length: 54}, (_, i) => {
      const angle = i * Math.PI / 27, d = radius * (.76 + .32 * rand());
      return (i ? "L" : "M") + Math.round(x + d * Math.cos(angle)) + " " + Math.round(y + d * Math.sin(angle));
    }).join("") + "Z";
  return <g key={key} transform={`translate(${cx} ${top})`}>
    <path d={`M-8 ${GROUND-top} 0 ${r*.45} 8 ${GROUND-top}Z`} fill="#201a2a"/>
    {Array.from({length: 17}, (_, i) => {
      const a = i*2.4, d = r * Math.sqrt(i/17);
      const x = d * Math.cos(a), y = r + d * Math.sin(a);
      const shape = crown(x,y,r*(.33+.18*rand()));
      return <g key={i}>
        <path d={`M0 ${r*1.85}Q${x*.2} ${y+24} ${x} ${y}`} stroke="#282136" strokeWidth="4" fill="none"/>
        <path fill={fill} d={shape}/>
        <path fill={i%3 === 0 ? rim : "#131733"} opacity={i%3 === 0 ? .14 : .26} d={shape}/>
      </g>;
    })}
  </g>;
}

export function Foreground({ className }: { className?: string }) {
  const id = useIds();
  return (
    <svg className={className} viewBox={VIEW} aria-hidden="true">
      <defs>
        <linearGradient id={id("leaf")} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#3E6E68" />
          <stop offset="1" stopColor="#173235" />
        </linearGradient>
        <radialGradient id={id("lamp")}>
          <stop offset="0" stopColor="#FFE2A8" stopOpacity="0.7" />
          <stop offset="1" stopColor="#FFE2A8" stopOpacity="0" />
        </radialGradient>
      </defs>
      {tree(1250, 448, 102, "t1", `url(#${id("leaf")})`, "#8BE3B5")}
      {tree(1468, 452, 100, "t2", `url(#${id("leaf")})`, "#8BE3B5")}
      {tree(14, 360, 132, "t3", `url(#${id("leaf")})`, "#8BE3B5")}
      {[[372, 870], [1440, 880]].map(([x, base]) => (
        <g key={x}>
          <circle cx={x + 18} cy={base - 196} r={70} fill={`url(#${id("lamp")})`} />
          <path d={`M${x} ${base} V${base - 190} Q${x} ${base - 200} ${x + 12} ${base - 200} H${x + 26}`} stroke="#1E1930" strokeWidth={6} fill="none" />
          <rect x={x + 10} y={base - 202} width={20} height={6} rx={2} fill="#FFF1CF" />
        </g>
      ))}
    </svg>
  );
}

/** The front hallway, straight down the middle: brick pillars, lockers,
    classroom windows, ceiling light panels and a tiled floor, all drawn in
    one-point perspective so it reads like a real corridor. */
export function Hallway({ className }: { className?: string }) {
  const id = useIds();
  const W = 480, H = 240;
  const vx = 240, vy = 108; // vanishing point
  const far = 0.8;           // how deep the hall goes
  /** A point on the front frame, moved t of the way toward the vanishing point. */
  const at = (x: number, y: number, t: number): [number, number] => [x + (vx - x) * t, y + (vy - y) * t];
  const poly = (pts: [number, number][]) => pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const [bl, bt] = at(0, 0, far);
  const [br, bb] = at(W, H, far);
  const pillars = [0.04, 0.3, 0.48, 0.6, 0.68, 0.74, 0.78];
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id("ceil")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C9C0DC" />
          <stop offset="1" stopColor="#F2E6D4" />
        </linearGradient>
        <linearGradient id={id("floor")} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#A88866" />
          <stop offset="1" stopColor="#EAD4B0" />
        </linearGradient>
        <linearGradient id={id("wallL")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5E2A3B" />
          <stop offset="1" stopColor="#B4707A" />
        </linearGradient>
        <linearGradient id={id("wallR")} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#5E2A3B" />
          <stop offset="1" stopColor="#B4707A" />
        </linearGradient>
        <linearGradient id={id("shine")} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="1" stopColor="#FFF6E2" stopOpacity="0.55" />
        </linearGradient>
        <radialGradient id={id("end")}>
          <stop offset="0" stopColor="#FFF7E6" stopOpacity="0.95" />
          <stop offset="1" stopColor="#FFD9A0" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ceiling, floor, the two walls and the bright far end */}
      <polygon points={poly([[0, 0], [W, 0], [br, bt], [bl, bt]])} fill={`url(#${id("ceil")})`} />
      <polygon points={poly([[0, H], [W, H], [br, bb], [bl, bb]])} fill={`url(#${id("floor")})`} />
      <polygon points={poly([[0, 0], [bl, bt], [bl, bb], [0, H]])} fill={`url(#${id("wallL")})`} />
      <polygon points={poly([[W, 0], [br, bt], [br, bb], [W, H]])} fill={`url(#${id("wallR")})`} />
      <rect x={bl} y={bt} width={br - bl} height={bb - bt} fill="#FFE8C2" />

      {/* Floor tiles: seams down the hall and across it */}
      {Array.from({ length: 13 }, (_, i) => -324 + i * 94).map(x => {
        const [x2, y2] = at(x, H, far);
        return <line key={x} x1={x} y1={H} x2={x2} y2={y2} stroke="#7E5E44" strokeOpacity={0.28} />;
      })}
      {[0.12, 0.25, 0.37, 0.47, 0.56, 0.63, 0.69, 0.74].map(t => {
        const [x1, y] = at(0, H, t);
        const [x2] = at(W, H, t);
        return <line key={t} x1={x1} y1={y} x2={x2} y2={y} stroke="#7E5E44" strokeOpacity={0.26} />;
      })}
      {/* Darker accent tiles down the middle, the way school floors are laid */}
      {[[0.12, 0.25], [0.37, 0.47], [0.56, 0.63]].map(([t1, t2]) => (
        [146, 240].map(x => (
          <polygon key={`${x}-${t1}`} fill="#6E4C32" opacity={x === 146 ? 0.32 : 0.2}
            points={poly([at(x, H, t1), at(x + 94, H, t1), at(x + 94, H, t2), at(x, H, t2)])} />
        ))
      ))}
      {/* Soft reflection of the far light on the polished floor */}
      <polygon points={poly([at(200, H, 0.15), at(280, H, 0.15), at(280, H, far), at(200, H, far)])} fill={`url(#${id("shine")})`} />

      {/* Light panels set into the ceiling, two rows */}
      {[0.06, 0.26, 0.42, 0.54, 0.63, 0.69, 0.74].map(t => (
        [148, 292].map(x => (
          <polygon key={`${x}-${t}`} fill="#FFFDF5"
            points={poly([at(x, 0, t), at(x + 40, 0, t), at(x + 40, 0, t + 0.05), at(x, 0, t + 0.05)])} />
        ))
      ))}

      {/* Left wall: lavender lockers between the pillars */}
      {pillars.slice(0, -1).map((t, i) => {
        const t1 = t + 0.04, t2 = pillars[i + 1];
        return (
          <g key={`l${t}`}>
            <polygon fill="#8A82AE" points={poly([at(0, 92, t1), at(0, 92, t2), at(0, 216, t2), at(0, 216, t1)])} />
            <polygon fill="#B9B1D8" opacity={0.7} points={poly([at(0, 92, t1), at(0, 92, t2), at(0, 100, t2), at(0, 100, t1)])} />
            {[0.25, 0.5, 0.75].map(f => {
              const tt = t1 + (t2 - t1) * f;
              const [x1, y1] = at(0, 100, tt);
              const [, y2] = at(0, 216, tt);
              return <line key={f} x1={x1} y1={y1} x2={x1} y2={y2} stroke="#5E567F" strokeOpacity={0.6} strokeWidth={0.8} />;
            })}
          </g>
        );
      })}
      {/* Right wall: windows into classrooms, lit from inside */}
      {pillars.slice(0, -1).map((t, i) => {
        const t1 = t + 0.06, t2 = pillars[i + 1] - 0.02;
        return (
          <g key={`r${t}`}>
            <polygon fill="#C9BEFF" opacity={0.42} points={poly([at(W, 64, t1), at(W, 64, t2), at(W, 150, t2), at(W, 150, t1)])} />
            <polygon fill="none" stroke="#F4EFFF" strokeOpacity={0.55} strokeWidth={1}
              points={poly([at(W, 64, t1), at(W, 64, t2), at(W, 150, t2), at(W, 150, t1)])} />
          </g>
        );
      })}
      {/* Brick pillars on both sides */}
      {pillars.map(t => (
        [0, W].map(x => (
          <polygon key={`${x}-${t}`} fill="#8A3C4E"
            points={poly([at(x, 0, t), at(x, 0, t + 0.04), at(x, H, t + 0.04), at(x, H, t)])} />
        ))
      ))}
      {/* A baseboard along each wall */}
      <polygon fill="#3E2A3A" opacity={0.55} points={poly([[0, H], at(0, H, far), at(0, H - 8, far), [0, H - 8]])} />
      <polygon fill="#3E2A3A" opacity={0.55} points={poly([[W, H], at(W, H, far), at(W, H - 8, far), [W, H - 8]])} />
      <ellipse cx={vx} cy={vy} rx={150} ry={80} fill={`url(#${id("end")})`} />
    </svg>
  );
}
