// Coordinates describe a view across the front loop. These are illustration
// proportions from the entrance photos, separate from the routing plan.
import type { SkyLight } from "../lib/daylight";
type Paint = string | CanvasGradient | CanvasPattern;
type Point = [number, number];

export function campusFrame(width: number, height: number) {
  const span = width < 740 ? 840 + width * 0.7 : 1600;
  const scale = width / span;
  const left = (1600 - span) * 0.96;
  return { span, scale, left, top: 540 - height / scale, door: (1155 - left) * scale, base: height - 113 * scale };
}

// Draw on resize or when the light changes. No per-frame terrain generation.
export function paintCampus(canvas: HTMLCanvasElement, light: SkyLight, width: number, height: number, lit = false) {
  const surface = canvas.getContext("2d", { alpha: false });
  if (!surface || !width || !height) return;
  let c: CanvasRenderingContext2D = surface;
  const { left, scale, top, span } = campusFrame(width, height);
  const resolution = Math.min(2, window.devicePixelRatio || 1, 2450 / width);
  canvas.width = Math.ceil(width * resolution);
  canvas.height = Math.ceil(height * resolution);
  const k = resolution * scale;
  c.setTransform(k, 0, 0, k, -left * k, -top * k);
  let seed = 749;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const night = light === "evening",
    dawn = light === "morning";
  function rect(x: number, y: number, w: number, h: number, paint: Paint) {
    c.fillStyle = paint;
    c.fillRect(x, y, w, h);
  }
  function oval(x: number, y: number, w: number, h: number, paint: Paint, angle = 0) {
    c.fillStyle = paint;
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
    c.fill();
  }
  function poly(paint: Paint, ...points: Point[]) {
    c.fillStyle = paint;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fill();
  }
  function line(paint: Paint, w: number, ...points: Point[]) {
    c.strokeStyle = paint;
    c.lineWidth = w;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
  }
  function gradient(x: number, y: number, X: number, Y: number, ...colors: string[]) {
    const g = c.createLinearGradient(x, y, X, Y);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  const vertical = (a: number, b: number, ...colors: string[]) => gradient(0, a, 0, b, ...colors);
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    rect(x - r, y - r, r * 2, r * 2, g);
  }

  // Atmospheric scattering and long banks of backlit, broken clouds.
  const skyEnd = top + (320 - top) * 0.87;
  const sky = night
    ? ["#121744", "#313675", "#5759ad", "#cd749e", "#ffad78"]
    : dawn
      ? ["#2e3a74", "#466fa7", "#8cc6e0", "#ffdbb0", "#ffe3ac"]
      : ["#3e4197", "#9171cd", "#f98b9c", "#ffb366", "#ffeeb6"];
  rect(left - 2, top - 2, span + 5, 545 - top, vertical(top, skyEnd, ...sky));
  const sunset = Math.max(top + 60, top + (210 - top) * (top < -230 ? 0.82 : 0.65));
  const sunX = 891 + left * 0.43;
  glow(sunX, sunset, 375, night ? "#aeccff44" : dawn ? "#fff1b69e" : "#ffac70b3");
  for (let n = 0; n < 138; n++) {
    const x = random() * 1650,
      y = top + random() * (245 - top);
    oval(x, y, random() * 1.25 + 0.4, 1.15, "#fff6e0" + (n % 5 === 0 ? "da" : "77"));
  }
  function cloud(x: number, y: number, rx: number, ry: number) {
    const tint = night ? "#76518b" : dawn ? "#fee9de" : "#f2a0ab";
    for (let i = 0; i < 33; i++) {
      const f = random() * 2 - 1;
      const px = x + rx * f,
        py = y - (1 - f * f) * ry * random();
      const w = rx * (0.09 + random() * 0.35),
        h = ry * (0.07 + random() * 0.35);
      oval(px, py + 2, w, h, night ? "#ffaa9657" : "#ffe5ba60", -0.035);
      oval(px, py, w, h, tint + "75", -0.035);
    }
    for (let j = 0; j < 18; j++) {
      const px = x + rx * (random() * 2 - 1),
        py = y + ry * random() * 0.6;
      line("#ffe1af70", 0.6 + random(), [px, py], [px + random() * rx * 0.6, py - 2]);
    }
  }
  cloud(695, sunset - 82, 157, 27);
  cloud(1410, sunset - 61, 246, 32);
  cloud(572, sunset + 43, 276, 20);
  cloud(1053, sunset - 42, 96, 10);
  cloud(755, sunset + 85, 218, 12);
  glow(sunX, sunset, 132, night ? "#d6e6ff93" : "#ffca83ce");
  if (night) {
    c.beginPath();
    c.arc(sunX, sunset, 39, -1.12, 2.72);
    c.arc(sunX - 15, sunset - 15, 36, 1.38, -0.55, true);
    c.closePath();
    c.fillStyle = "#fff3dd";
    c.fill();
  } else {
    oval(sunX, sunset, 44, 44, vertical(sunset - 44, sunset + 44, "#fffde9", "#ffdb9a"));
  }
  for (let i = 0; i < 12; i++) {
    const x = sunX - 110 + random() * 110,
      y = sunset + 8 + random() * 35;
    line("#ffe0a995", 1 + random() * 3, [x, y], [x + random() * 180, y - 3]);
  }
  // The far wing recedes toward the left. Each plane has its own slope.
  rect(left, 359, span + 2, 184, vertical(359, 540, "#c68b84", "#755f77", "#302e4e"));
  function wall(x: number, y: number, w: number, h: number, base: Paint, unit: number, block: number) {
    rect(x, y, w, h, base);
    for (let row = 0; row < h / unit; row++) {
      const yy = y + unit * row;
      for (let col = 0; col < w / block + 1; col++) {
        const xx = x + block * (col - (row % 2) * 0.5);
        const a = Math.max(x, xx),
          b = Math.min(x + w, xx + block);
        if (b <= a) continue;
        rect(a, yy, b - a, Math.min(unit, y + h - yy), random() > 0.55 ? "#fee5bc10" : "#321d4410");
        rect(a, yy, b - a, 0.7, "#38203950");
        rect(a, yy, 0.7, Math.min(unit, y + h - yy), "#34213c47");
      }
    }
  }
  function glass(x: number, y: number, w: number, h: number, panes: number, warm: boolean) {
    warm = warm || lit;
    rect(x - 2, y - 3, w + 4, h + 6, "#615064");
    rect(
      x,
      y,
      w,
      h,
      warm
        ? vertical(y, y + h, "#ab5650", "#fda65f", "#ffda95", "#c76950")
        : vertical(y, y + h, "#222747", "#3b5082", "#ae93ba", "#2c294d"),
    );
    if (warm) {
      glow(x + w * 0.55, y + h * 0.4, w * 0.79, "#ffb05048");
      for (let n = 0; n < panes; n++) rect(x + (n * w) / panes + 4, y + h * 0.22, w / panes - 10, 2, "#fff3b4");
    }
    poly("#fce2c42a", [x, y], [x + w * 0.7, y], [x + w * 0.2, y + h], [x, y + h]);
    // Reflected branches and the horizon in the lower panes.
    for (let i = 0; i < w; i += 2) {
      const ht = h * (0.12 + random() * 0.1 + 0.072 * Math.sin(i * 0.2));
      rect(x + i, y + h - ht, 2, ht, warm ? "#53293854" : "#211b3b8a");
    }
    for (let i = 0; i <= panes; i++) {
      const a = x + (i * w) / panes;
      rect(a - 1.3, y, 2.6, h, "#312b44");
      rect(a + 1, y, 1, h, "#ffc7a180");
    }
    line("#fff4dd90", 1, [x + 1, y + 2], [x + w - 1, y + 2]);
    rect(x, y, w, 6, "#210f344f");
    rect(x - 2, y + h, w + 4, 2, "#ecd1b6");
  }
  function plane(x: number, y: number, slope: number, draw: () => void) {
    c.save();
    c.translate(x, y);
    c.transform(1, slope, 0, 1, 0, 0);
    draw();
    c.restore();
  }
  // Tan gym wall and the two-storey bank of windows behind the white shades.
  plane(365, 253, -0.095, () => {
    wall(0, 0, 440, 159, vertical(0, 159, "#c88d72", "#855566"), 6, 18);
    for (const y of [0, 12, 69, 119]) rect(0, y, 440, 4, "#ffc593");
    for (const x of [97, 198, 286, 384]) glass(x, 89, 26, 60, 2, false);
  });
  plane(652, 214, -0.1, () => {
    wall(0, 0, 429, 214, vertical(0, 215, "#fff1d2", "#dbbfb2", "#96798b"), 14, 26);
    rect(0, -3, 429, 4, "#fff0cc");
    for (let i = 0; i < 5; i++) {
      const x = 13 + i * 81;
      glass(x, 37, 75, 46, 2, i === 1 || i === 3);
      glass(x, 104, 75, 29, 2, i === 2);
      glass(x, 149, 75, 60, 2, i % 3 === 0);
      for (const y of [86, 138]) {
        poly("#3b29498a", [x - 1, y], [x + 76, y], [x + 72, y + 22], [x - 2, y + 20]);
        poly("#ffe6ba", [x + 2, y - 1], [x + 77, y - 1], [x + 70, y + 12], [x - 7, y + 12]);
        // White projecting blades and their narrow, angled brackets.
        for (let blade = 0; blade < 4; blade++) {
          const a = x + 2 - blade * 2;
          rect(a, y + blade * 3, 75, 1.2, "#b4a0a7");
          rect(a, y + blade * 3 + 1.2, 75, 1.2, "#fff9e5");
        }
        rect(x - 7, y + 12, 77, 3, "#fff1df");
        line("#ffecd8", 2, [x + 67, y - 20], [x + 60, y + 13]);
      }
      rect(x - 9, 29, 8, 181, "#fff0da");
      rect(x - 1, 29, 4, 181, "#725678");
    }
  });
  poly("#956c72", [1081, 169], [1142, 196], [1142, 415], [1081, 409]);
  // The recessed clerestory and red-brick east wing.
  plane(1110, 218, 0.055, () => {
    wall(0, 0, 540, 183, vertical(0, 183, "#d69673", "#a7706b"), 5, 17);
    rect(0, -4, 540, 5, "#f0bf93");
    rect(0, 24, 540, 3, "#ffcc9d");
    rect(0, 78, 540, 5, "#efb690");
    wall(0, 85, 540, 96, vertical(85, 181, "#af5f4d", "#753949", "#472a45"), 5, 13);
    rect(0, 83, 540, 6, "#ffbc8c");
    rect(0, 156, 540, 4, "#d88c73");
    for (const x of [141, 247, 418]) {
      glass(x, 101, 65, 47, 2, x !== 247);
      rect(x - 10, 97, 9, 58, "#f3c5ac");
      rect(x + 66, 97, 9, 58, "#e2aea0");
    }
    rect(341, -5, 59, 190, "#eed1b7");
    glass(343, 33, 55, 39, 2, false);
    glass(343, 102, 55, 47, 2, true);
  });
  wall(1080, 208, 160, 187, vertical(208, 395, "#c59880", "#56415a"), 12, 24);
  glass(1094, 239, 132, 48, 5, true);
  rect(1070, 300, 165, 112, "#37273e");
  glass(1085, 318, 136, 82, 6, true);
  for (let i = 0; i < 4; i++) {
    const x = 1090 + i * 31;
    rect(x, 340, 30, 65, vertical(340, 405, "#b3908a", "#705463"));
    rect(x + 6, 349, 18, 25, "#272539");
    rect(x + 7, 350, 16, 23, vertical(350, 373, "#ffc473", "#a65e50", "#573a45"));
    rect(x + 5, 377, 20, 2, "#f6c89d");
    rect(x + 4, 380, 22, 1, "#3c293f");
    rect(x + 1, 399, 28, 5, "#ab8074");
  }
  poly("#654556", [1010, 300], [1270, 294], [1225, 324], [1064, 332]);
  for (const x of [1070, 1120, 1170, 1220]) {
    oval(x, 312, 6, 2, "#fff3c5");
    glow(x, 313, 25, "#ffac54b3");
  }
  rect(1213, 300, 6, 112, "#fff1df");
  rect(1219, 300, 3, 112, "#846074");
  poly(vertical(260, 309, "#fff9ea", "#f2e3e0", "#d4c4d0"), [1010, 261], [1270, 275], [1270, 304], [1010, 311]);
  for (let x = 1019; x < 1270; x += 29) rect(x, 262 + (x - 1010) * 0.053, 1, 48 - (x - 1010) * 0.08, "#98718198");
  line("#fff1cd", 3, [1010, 262], [1270, 275]);
  line("#b99ea4", 1, [1010, 276], [1270, 284]);
  line("#fff8d9", 2, [1010, 311], [1270, 304]);
  line("#553846", 2, [1078, 312], [1270, 305]);
  // Stone pier stands in front of the canopy.
  wall(1041, 110, 26, 300, vertical(110, 410, "#fddab2", "#d7a58e", "#b8887a"), 12, 26);
  poly("#89616c", [1067, 110], [1079, 116], [1079, 409], [1067, 410]);
  rect(1039, 107, 30, 4, "#fff0cb");
  rect(1040, 111, 28, 4, "#86536969");
  rect(1026, 389, 14, 22, "#525588");
  rect(1025, 387, 16, 4, "#a99caa");
  // Forecourt, curb, concrete joints and entrance light reflected on the path.
  poly(vertical(405, 540, "#d39a88", "#84647c"), [910, 406], [1310, 405], [1575, 540], [659, 540]);
  poly("#f5b68e88", [1091, 406], [1214, 406], [1330, 540], [1020, 540]);
  for (const x of [240, 610, 827, 1089, 1218, 1361, 1504]) {
    line("#4c385978", 1.5, [x, 413], [x + (x - 1110) * 0.83, 540]);
  }
  for (const y of [422, 450, 497]) line("#5a446096", 1, [676, y], [1580, y]);
  for (let j = 0; j < 78; j++) {
    const x = 1010 + random() * 300,
      y = 408 + random() * 112;
    rect(x, y, 2 + random() * 66, random() * 2, "#ffd29251");
  }
  line("#513953", 7, [320, 486], [786, 449], [1090, 452], [1442, 460], [1610, 478]);
  line("#f3b99e", 3, [320, 482], [786, 446], [1090, 449], [1442, 457], [1610, 475]);
  // Small amber reflections on the curb give the doors a clear sightline.
  line("#fff2cc80", 2, [1072, 414], [1220, 414]);
  line("#ffe2aa90", 1, [1082, 419], [1200, 419]);
  glow(1155, 354, 92, "#ff9b503d");

  // Small leaf clusters catch warm rim light along their upper edges.
  // Stamp a small collection of leaf clusters instead of repainting every
  // individual leaf on every tree. The cache lives for this painting only.
  const foliage = new Map<number, HTMLCanvasElement>();
  function crown(x: number, y: number, r: number, near: boolean) {
    const key = (near ? 4 : 0) + Math.floor(random() * 4);
    let stamp = foliage.get(key);
    if (!stamp) {
      stamp = document.createElement("canvas");
      stamp.width = stamp.height = 180;
      c = stamp.getContext("2d")!;
      drawLeaves(90, 90, 57, near);
      c = surface!;
      foliage.set(key, stamp);
    }
    c.drawImage(stamp, x - r * 1.58, y - r * 1.58, r * 3.16, r * 3.16);
  }
  function drawLeaves(x: number, y: number, r: number, near: boolean) {
    const colors = near
      ? ["#191931", "#20203e", "#302749", "#533455", "#895060"]
      : ["#231e3a", "#352747", "#54304d", "#83415a", "#c4645b", "#ffad67"];
    for (let i = 0; i < 48; i++) {
      const a = random() * Math.PI * 2,
        l = Math.sqrt(random());
      const X = x + Math.cos(a) * l * r,
        Y = y + Math.sin(a) * l * r * 0.85,
        rad = r * (0.12 + random() * 0.22);
      const lightness = Math.max(0, Math.min(0.99, 0.4 + ((x - X + y - Y) * 0.35) / r + random() * 0.16));
      const color = colors[Math.floor(lightness * colors.length)];
      oval(X, Y, rad, 0.83 * rad, color);
      for (let j = 0; j < 13; j++)
        oval(
          X + rad * (random() - 0.5) * 2.5,
          Y + rad * (random() - 0.57) * 2,
          rad * (0.1 + random() * 0.24),
          rad * 0.12,
          color,
          random() * 3,
        );
    }
  }
  function tree(x: number, y: number, h: number, near = false) {
    const trunk = "#211a33";
    line(trunk, h * 0.042, [x, y], [x - 3, y - h * 0.44], [x + 4, y - h * 0.75]);
    line("#b16d63", h * 0.005, [x - h * 0.02, y], [x - 3 - h * 0.02, y - h * 0.44]);
    for (let i = 0; i < 11; i++) {
      const dx = (i % 2 ? 1 : -1) * h * (0.1 + random() * 0.19),
        dy = h * (0.53 + random() * 0.4);
      line(
        trunk,
        h * 0.013,
        [x, y - h * (0.28 + 0.19 * random())],
        [x + dx * 0.64, y - dy * 0.72],
        [x + dx, y - dy],
      );
      crown(x + dx, y - dy, h * (0.105 + random() * 0.1), near);
    }
    crown(x, y - h * 0.9, h * 0.2, near);
  }
  for (let x = 300; x < 1600; x += 30)
    if (x < 1002 || x > 1245) crown(x, 404 + random() * 5, 13 + random() * 9, true);
  tree(647, 429, 200);
  tree(1380, 424, 152);
  tree(1532, 431, 218);
  tree(486, 458, 272, true);
  tree(1641, 501, 424, true);
  // Foreground shadows and lamp by the front walk.
  for (const x of [515, 635, 1370, 1500]) oval(x, 432, 73, 5, "#20162f65");
  line("#231d36", 6, [809, 437], [809, 256], [829, 256]);
  rect(804, 427, 10, 13, "#1f1830");
  rect(814, 252, 23, 7, "#3e2a42");
  rect(816, 259, 19, 3, "#fffbd4");
  if (night) glow(826, 261, 36, "#ffb04bbf");
  for (let x = 0; x < 1600; x += 36) if (x < 670 || x > 1455) crown(x, 543, 25 + random() * 36, true);
  // Light film grain unifies the material textures, without a live SVG filter.
  const grain = document.createElement("canvas");
  grain.width = grain.height = 128;
  const ctx = grain.getContext("2d")!;
  const data = ctx.createImageData(128, 128);
  for (let i = 0; i < data.data.length; i += 4) {
    data.data[i] = data.data[i + 1] = data.data[i + 2] = random() > 0.5 ? 255 : 0;
    data.data[i + 3] = random() * 11;
  }
  ctx.putImageData(data, 0, 0);
  if (night) {
    rect(left, top, span, 545 - top, vertical(top, 540, "#13124803", "#15165920", "#1817436b"));
    for (const x of [786, 946, 1107, 1152, 1192, 1280, 1550]) {
      glow(x, x < 1000 ? 246 : 351, 65, "#ff984242");
    }
    glow(1150, 405, 112, "#ffb85629");
    glow(826, 261, 57, "#ffb34088");
  }
  if (lit) {
    for (const x of [700, 782, 864, 946, 1028]) {
      const y = 272 - (x - 652) * .1;
      glow(x, y, 78, "#ffb45470");
      glow(x, y + 120, 65, "#ffad395b");
    }
    glow(1150, 397, 135, "#ffc96b70");
  }
  c.resetTransform();
  rect(0, 0, canvas.width, canvas.height, c.createPattern(grain, "repeat")!);
}
