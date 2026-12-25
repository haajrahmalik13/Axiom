/**
 * Holidays and celebrations that dress up the app for the day.
 *
 * Dates are worked out, not typed in, wherever a rule exists: Canadian
 * holidays by weekday, Easter by its formula, and Jewish and Islamic dates
 * from the calendars built into the browser. Islamic dates depend on the
 * moon, so the two Eids cover two days. The rest come from TABLE, which needs
 * new years added.
 *
 * `quiet` days (Remembrance Day, Truth and Reconciliation...) get a small
 * mark and a few words: no decorations, no animation, no party.
 */
import { useSyncExternalStore } from "react";
import { DATES } from "./schoolInfo";
import { addDays, fromISO, toISO, todayISO } from "./time";
import { readPrefs } from "./prefs";

export type Fx = "snow" | "fireworks" | "confetti" | "petals" | "leaves" | "maple" | "hearts" | "shamrocks" | "lanterns" | "glow" | "stars" | "bats" | "powder";
export type Motif = "bulb" | "snowflake" | "star" | "maple" | "pumpkin" | "heart" | "shamrock" | "paperlantern" | "fanous" | "crescent"
  | "diya" | "candle" | "menorah" | "egg" | "flower" | "poppy" | "shirt" | "leaf" | "globe" | "flag" | "apple" | "mask" | "pie" | "sun" | "gift" | "pencil" | "lotus" | "kite";
export type Hat = "santa" | "party" | "bunny" | "witch" | "toque" | "flowers" | "leprechaun" | "grad";

export interface Holiday {
  id: string;
  name: string;
  /** What the chip on Today says. */
  hello: string;
  /** What Pip says about it. */
  pip: string;
  colors: [string, string, string];
  /** The app's accent colour for the day. Light enough to read on the dark pages. */
  accent: string;
  motif: Motif;
  fx: Fx;
  hat?: Hat;
  hold?: Motif;
  /** Looks best after dark, so the school starts at night. */
  night?: boolean;
  quiet?: boolean;
  starts: (iso: string) => boolean;
  days?: number;
  /** Begins at sundown the day before. */
  eve?: boolean;
  /** When two land together the higher one leads. */
  rank?: number;
}

// ---------- When ----------

const on = (month: number, day: number) => (iso: string) => iso.slice(5) === `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
/** The nth weekday of a month (Sun = 0); n = -1 is the last one. */
const nth = (n: number, weekday: number, month: number) => (iso: string) => {
  const d = fromISO(iso);
  if (d.getMonth() + 1 !== month || d.getDay() !== weekday) return false;
  return n > 0 ? Math.ceil(d.getDate() / 7) === n : fromISO(addDays(iso, 7)).getMonth() + 1 !== month;
};
/** The Monday before May 25. */
const victoria = (iso: string) => { const d = fromISO(iso); return d.getMonth() === 4 && d.getDay() === 1 && d.getDate() >= 18 && d.getDate() <= 24; };

export function easter(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return toISO(new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1));
}
export function orthodoxEaster(year: number): string {
  const d = (19 * (year % 19) + 15) % 30;
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7;
  const n = d + e + 114;
  return addDays(toISO(new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1)), 13);
}
const fromEaster = (offset: number) => (iso: string) => addDays(easter(+iso.slice(0, 4)), offset) === iso;

const formats = new Map<string, Intl.DateTimeFormat>();
/** The date in another calendar, like "Kislev 25" or "9 1". Empty if this browser can't. */
function inCalendar(calendar: "hebrew" | "islamic-umalqura", iso: string): string {
  try {
    let format = formats.get(calendar);
    if (!format) formats.set(calendar, format = new Intl.DateTimeFormat(`en-u-ca-${calendar}`, { month: calendar === "hebrew" ? "long" : "numeric", day: "numeric" }));
    if (!format.resolvedOptions().calendar.startsWith(calendar.split("-")[0])) return "";
    const parts = format.formatToParts(fromISO(iso));
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${part("month")} ${part("day")}`;
  } catch { return ""; }
}
const hebrew = (...dates: string[]) => (iso: string) => dates.includes(inCalendar("hebrew", iso));
const islamic = (month: number, day: number) => (iso: string) => inCalendar("islamic-umalqura", iso) === `${month} ${day}`;

/**
 * Add each new year here once it's published. (Browsers do have a Chinese
 * calendar, but it puts the 2027 new year a day late.)
 */
const TABLE = {
  lunarNewYear: ["2027-02-06", "2028-01-26"],
  midAutumn: ["2027-09-15"],
  holi: ["2027-03-22"],
  vesak: ["2027-05-20"],
  navratri: ["2027-09-30"],
  diwali: ["2026-11-08", "2027-10-29"],
  gurpurab: ["2026-11-24", "2027-11-14"],
};
const listed = (id: keyof typeof TABLE) => (iso: string) => TABLE[id].includes(iso);
const schoolDate = (name: string) => (iso: string) => DATES.some((d) => d.name === name && d.from === iso);

// ---------- What ----------

export const HOLIDAYS: Holiday[] = [
  { id: "new-year", name: "New Year’s Day", hello: "Happy New Year!", pip: "Happy New Year! No resolutions needed today.", colors: ["#FFD66B", "#8FD8FF", "#FF8FC7"], accent: "#FFD66B", motif: "star", fx: "fireworks", hat: "party", night: true, starts: on(1, 1) },
  { id: "orthodox-christmas", name: "Orthodox Christmas", hello: "Merry Orthodox Christmas!", pip: "Merry Christmas to everyone celebrating today!", colors: ["#FFD98A", "#FF9A8F", "#BFE3FF"], accent: "#FFD98A", motif: "star", fx: "snow", hat: "toque", hold: "candle", starts: on(1, 7) },
  { id: "pongal", name: "Thai Pongal", hello: "Happy Pongal!", pip: "Happy Pongal! Hope there’s something sweet on the stove.", colors: ["#FFC24D", "#9BE37D", "#FF8A5C"], accent: "#FFC861", motif: "sun", fx: "petals", hold: "sun", starts: on(1, 14), days: 2 },
  { id: "holocaust-remembrance", name: "Holocaust Remembrance Day", hello: "We remember", pip: "International Holocaust Remembrance Day.", colors: ["#F3E3C3", "#CFC7DD", "#FFFFFF"], accent: "#A99BFF", motif: "candle", fx: "glow", quiet: true, starts: on(1, 27) },
  { id: "black-history-month", name: "Black History Month begins", hello: "Black History Month", pip: "Black History Month starts today. The library is a good place to begin.", colors: ["#F2B632", "#5FCB82", "#F0705F"], accent: "#F7C45A", motif: "flag", fx: "confetti", rank: 1, starts: on(2, 1) },
  { id: "groundhog-day", name: "Groundhog Day", hello: "Happy Groundhog Day!", pip: "Six more weeks of winter? I’m asking the groundhog.", colors: ["#BFE3FF", "#E8C9A0", "#FFFFFF"], accent: "#A9DBFF", motif: "snowflake", fx: "snow", hat: "toque", rank: 1, starts: on(2, 2) },
  { id: "lunar-new-year", name: "Lunar New Year", hello: "Happy Lunar New Year!", pip: "Happy Lunar New Year! Wishing you luck and good food.", colors: ["#FF6B57", "#FFD15C", "#FF9E80"], accent: "#FF9C8A", motif: "paperlantern", fx: "fireworks", hold: "paperlantern", night: true, rank: 3, starts: listed("lunarNewYear"), days: 2 },
  { id: "valentines", name: "Valentine’s Day", hello: "Happy Valentine’s Day!", pip: "Happy Valentine’s Day! Friends count too.", colors: ["#FF7FA8", "#FFB3CB", "#FF5C7E"], accent: "#FF9DBD", motif: "heart", fx: "hearts", hold: "heart", starts: on(2, 14) },
  { id: "family-day", name: "Family Day", hello: "Happy Family Day!", pip: "Happy Family Day! Homework can wait a bit.", colors: ["#FFB65C", "#8BD8FF", "#FF93A9"], accent: "#FFC27A", motif: "kite", fx: "confetti", hat: "toque", hold: "heart", starts: nth(3, 1, 2) },
  { id: "flag-day", name: "Flag Day", hello: "Happy Flag Day!", pip: "The maple leaf flag first flew on this day in 1965.", colors: ["#FF5F5F", "#FFFFFF", "#FF9B9B"], accent: "#FF9C9C", motif: "maple", fx: "maple", hold: "maple", rank: 1, starts: on(2, 15) },
  { id: "ramadan", name: "Ramadan", hello: "Ramadan Mubarak", pip: "Ramadan Mubarak to everyone observing.", colors: ["#FFD98A", "#7FDCC3", "#B9A7FF"], accent: "#8FE0C6", motif: "fanous", fx: "stars", hold: "fanous", night: true, rank: 1, starts: islamic(9, 1), days: 30 },
  { id: "womens-day", name: "International Women’s Day", hello: "Happy Women’s Day!", pip: "Happy International Women’s Day!", colors: ["#C9A0FF", "#FFD166", "#9BE3B0"], accent: "#CFAEFF", motif: "flower", fx: "petals", hold: "flower", starts: on(3, 8) },
  { id: "eid-al-fitr", name: "Eid al-Fitr", hello: "Eid Mubarak!", pip: "Eid Mubarak! Enjoy the food, the family and the day.", colors: ["#FFD87A", "#6FE0B4", "#A8D8FF"], accent: "#7FE3B8", motif: "crescent", fx: "stars", hold: "fanous", night: true, rank: 4, starts: islamic(10, 1), days: 2 },
  { id: "pi-day", name: "Pi Day", hello: "Happy Pi Day!", pip: "Happy Pi Day! 3.14159… and then I got hungry.", colors: ["#F6B26B", "#FFE0A3", "#D98C5F"], accent: "#FFC27A", motif: "pie", fx: "confetti", hold: "pie", starts: on(3, 14) },
  { id: "st-patricks", name: "St. Patrick’s Day", hello: "Happy St. Patrick’s Day!", pip: "Happy St. Patrick’s Day! Good luck out there.", colors: ["#5FD583", "#B6F0A8", "#FFD15C"], accent: "#85E39F", motif: "shamrock", fx: "shamrocks", hat: "leprechaun", hold: "shamrock", starts: on(3, 17) },
  { id: "nowruz", name: "Nowruz", hello: "Nowruz Mubarak!", pip: "Happy Nowruz, and happy first day of spring!", colors: ["#8CE08A", "#FF9FB8", "#FFD666"], accent: "#A0E59B", motif: "flower", fx: "petals", hat: "flowers", rank: 3, starts: on(3, 20) },
  { id: "holi", name: "Holi", hello: "Happy Holi!", pip: "Happy Holi! Watch your clothes.", colors: ["#FF6FB1", "#FFD23F", "#4FD1E8"], accent: "#FF9CCB", motif: "flower", fx: "powder", hat: "flowers", rank: 3, starts: listed("holi") },
  { id: "purim", name: "Purim", hello: "Happy Purim!", pip: "Chag Purim sameach! Great day for a costume.", colors: ["#B892FF", "#FFD15C", "#5FD8C2"], accent: "#C9ADFF", motif: "mask", fx: "confetti", hat: "party", hold: "mask", eve: true, rank: 3, starts: hebrew("Adar 14", "Adar II 14") },
  { id: "good-friday", name: "Good Friday", hello: "Good Friday", pip: "It’s Good Friday. Have a peaceful day off.", colors: ["#F3E3C3", "#CFC7DD", "#FFFFFF"], accent: "#A99BFF", motif: "candle", fx: "glow", quiet: true, starts: fromEaster(-2) },
  { id: "easter", name: "Easter", hello: "Happy Easter!", pip: "Happy Easter! I hid the eggs. I forgot where.", colors: ["#FFB3D1", "#A8E6B0", "#FFE38A"], accent: "#FFB8D6", motif: "egg", fx: "petals", hat: "bunny", hold: "egg", rank: 3, starts: fromEaster(0) },
  { id: "easter-monday", name: "Easter Monday", hello: "Happy Easter Monday!", pip: "No school today. Leftover chocolate counts as breakfast.", colors: ["#A8E6B0", "#FFB3D1", "#B9D9FF"], accent: "#AEE8B6", motif: "egg", fx: "petals", hat: "bunny", rank: 1, starts: fromEaster(1) },
  { id: "vaisakhi", name: "Vaisakhi", hello: "Happy Vaisakhi!", pip: "Vaisakhi diyan vadhaiyan to everyone celebrating!", colors: ["#FFA63D", "#4F9BFF", "#FFE08A"], accent: "#FFB95E", motif: "sun", fx: "petals", hold: "flower", rank: 3, starts: on(4, 14) },
  { id: "tamil-new-year", name: "Tamil New Year", hello: "Puthandu Vazhthukal!", pip: "Happy Tamil New Year!", colors: ["#FFC24D", "#FF8A5C", "#9BE37D"], accent: "#FFC861", motif: "flower", fx: "petals", hat: "flowers", rank: 2, starts: on(4, 14) },
  { id: "passover", name: "Passover", hello: "Chag Pesach Sameach!", pip: "Happy Passover to everyone celebrating!", colors: ["#8FC7FF", "#F2D7A0", "#B8A6FF"], accent: "#9CCBFF", motif: "flower", fx: "glow", hold: "flower", eve: true, rank: 1, starts: hebrew("Nisan 15"), days: 8 },
  { id: "earth-day", name: "Earth Day", hello: "Happy Earth Day!", pip: "Happy Earth Day! Go stand near a tree.", colors: ["#6FD59A", "#6FC3FF", "#C8EFA0"], accent: "#85E0AB", motif: "globe", fx: "leaves", hold: "globe", starts: on(4, 22) },
  { id: "orthodox-easter", name: "Orthodox Easter", hello: "Happy Orthodox Easter!", pip: "Happy Easter to everyone celebrating today!", colors: ["#FF8A7A", "#FFE08A", "#A8D8FF"], accent: "#FFA698", motif: "egg", fx: "petals", hold: "egg", rank: 3, starts: (iso) => orthodoxEaster(+iso.slice(0, 4)) === iso },
  { id: "may-the-fourth", name: "Star Wars Day", hello: "May the 4th be with you!", pip: "Finish one task, you will. Enough, it is.", colors: ["#7FE0FF", "#9CFF9C", "#FFE27A"], accent: "#8FE3FF", motif: "star", fx: "stars", night: true, rank: 1, starts: on(5, 4) },
  { id: "mothers-day", name: "Mother’s Day", hello: "Happy Mother’s Day!", pip: "It’s Mother’s Day. A text or a hug goes a long way.", colors: ["#FFA6C9", "#FFD9A0", "#C7E8A8"], accent: "#FFB3D1", motif: "flower", fx: "petals", hold: "flower", starts: nth(2, 0, 5) },
  { id: "eid-al-adha", name: "Eid al-Adha", hello: "Eid Mubarak!", pip: "Eid al-Adha Mubarak! Enjoy the day with your people.", colors: ["#FFD87A", "#7FC8FF", "#6FE0B4"], accent: "#8CCFFF", motif: "crescent", fx: "stars", hold: "fanous", night: true, rank: 4, starts: islamic(12, 10), days: 2 },
  { id: "vesak", name: "Vesak", hello: "Happy Vesak!", pip: "Happy Vesak. Take a slow breath with me.", colors: ["#FFC3DA", "#FFE08A", "#A8D8FF"], accent: "#FFBFD9", motif: "lotus", fx: "lanterns", hold: "lotus", rank: 3, starts: listed("vesak") },
  { id: "victoria-day", name: "Victoria Day", hello: "Happy Victoria Day!", pip: "Happy long weekend! Fireworks tonight?", colors: ["#FFD15C", "#C39BFF", "#FF8FA8"], accent: "#CDAEFF", motif: "flag", fx: "fireworks", hat: "party", night: true, starts: victoria },
  { id: "indigenous-peoples-day", name: "National Indigenous Peoples Day", hello: "National Indigenous Peoples Day", pip: "Today celebrates First Nations, Inuit and Métis peoples.", colors: ["#FFC24D", "#FF8A5C", "#8FD8C0"], accent: "#FFC467", motif: "sun", fx: "glow", rank: 3, starts: on(6, 21) },
  { id: "fathers-day", name: "Father’s Day", hello: "Happy Father’s Day!", pip: "It’s Father’s Day. Laugh at one bad joke today.", colors: ["#7FC4FF", "#FFD98A", "#9BE3C0"], accent: "#97D0FF", motif: "kite", fx: "confetti", hold: "gift", starts: nth(3, 0, 6) },
  { id: "pride", name: "Toronto Pride", hello: "Happy Pride!", pip: "Happy Pride! You belong here.", colors: ["#FF7A8A", "#FFD84D", "#6FB8FF"], accent: "#FFA3C4", motif: "heart", fx: "confetti", hold: "heart", starts: nth(-1, 0, 6) },
  { id: "last-day", name: "Last day of school", hello: "Last day of school!", pip: "You made it! I’m so proud of you.", colors: ["#FFD15C", "#6FE0B4", "#FF8FC7"], accent: "#FFD66B", motif: "star", fx: "confetti", hat: "grad", rank: 4, starts: schoolDate("Last day of school") },
  { id: "canada-day", name: "Canada Day", hello: "Happy Canada Day!", pip: "Happy Canada Day! Tap the greeting on Today for fireworks.", colors: ["#FF5252", "#FFFFFF", "#FF8A8A"], accent: "#FF9C9C", motif: "maple", fx: "fireworks", hat: "party", hold: "maple", night: true, rank: 4, starts: on(7, 1) },
  { id: "islamic-new-year", name: "Islamic New Year", hello: "Happy Islamic New Year", pip: "Wishing a good new year to everyone marking it.", colors: ["#BFD0FF", "#FFD98A", "#8FE0C6"], accent: "#BFCBFF", motif: "crescent", fx: "stars", night: true, starts: islamic(1, 1) },
  { id: "emancipation-day", name: "Emancipation Day", hello: "Emancipation Day", pip: "Emancipation Day marks the end of slavery across the British Empire in 1834.", colors: ["#F2B632", "#5FCB82", "#F0705F"], accent: "#F7C45A", motif: "sun", fx: "glow", rank: 3, starts: on(8, 1) },
  { id: "civic-holiday", name: "Civic Holiday", hello: "Happy long weekend!", pip: "Long weekend! Go outside for a bit.", colors: ["#6FD0FF", "#FFE07A", "#FF9F7A"], accent: "#8AD8FF", motif: "sun", fx: "confetti", hold: "sun", rank: 1, starts: nth(1, 1, 8) },
  { id: "mawlid", name: "Mawlid", hello: "Mawlid Mubarak", pip: "Mawlid Mubarak to everyone observing.", colors: ["#7FDCC3", "#FFD98A", "#D5F5E3"], accent: "#8FE0C6", motif: "fanous", fx: "glow", hold: "fanous", night: true, starts: islamic(3, 12) },
  { id: "labour-day", name: "Labour Day", hello: "Happy Labour Day!", pip: "Last long weekend of summer. Rest up.", colors: ["#FFC27A", "#8AD8FF", "#A8E6B0"], accent: "#FFC98A", motif: "kite", fx: "leaves", starts: nth(1, 1, 9) },
  { id: "first-day", name: "First day of school", hello: "Welcome back!", pip: "First day! Check the map if you’re lost. Everyone is.", colors: ["#FFD15C", "#FF9F7A", "#8FD8FF"], accent: "#FFD66B", motif: "pencil", fx: "confetti", hold: "pencil", rank: 4, starts: schoolDate("First day of school") },
  { id: "mid-autumn", name: "Mid-Autumn Festival", hello: "Happy Mid-Autumn Festival!", pip: "Happy Mid-Autumn Festival! Look for the full moon tonight.", colors: ["#FFCF5C", "#FF8A5C", "#FFEFC2"], accent: "#FFD27A", motif: "paperlantern", fx: "lanterns", hold: "paperlantern", night: true, rank: 3, starts: listed("midAutumn") },
  { id: "rosh-hashanah", name: "Rosh Hashanah", hello: "Shanah Tovah!", pip: "Shanah Tovah! Wishing you a sweet new year.", colors: ["#FF9A7A", "#FFD15C", "#A8E6B0"], accent: "#FFC27A", motif: "apple", fx: "glow", hold: "apple", eve: true, rank: 3, starts: hebrew("Tishri 1"), days: 2 },
  { id: "yom-kippur", name: "Yom Kippur", hello: "Yom Kippur", pip: "Wishing an easy fast to everyone observing.", colors: ["#F3E3C3", "#CFC7DD", "#FFFFFF"], accent: "#A99BFF", motif: "candle", fx: "glow", quiet: true, eve: true, starts: hebrew("Tishri 10") },
  { id: "sukkot", name: "Sukkot", hello: "Chag Sukkot Sameach!", pip: "Happy Sukkot to everyone celebrating!", colors: ["#9BE37D", "#FFC24D", "#F0A070"], accent: "#A9E592", motif: "leaf", fx: "leaves", hold: "leaf", eve: true, rank: 1, starts: hebrew("Tishri 15"), days: 7 },
  { id: "truth-and-reconciliation", name: "National Day for Truth and Reconciliation", hello: "Every Child Matters", pip: "Today is for remembering residential school survivors, and the children who never came home.", colors: ["#FF8A3D", "#FFB27A", "#FFD9BC"], accent: "#A99BFF", motif: "shirt", fx: "glow", quiet: true, rank: 5, starts: on(9, 30) },
  { id: "navratri", name: "Navratri", hello: "Happy Navratri!", pip: "Happy Navratri! Nine nights of dancing.", colors: ["#FF7A5C", "#FFD15C", "#C39BFF"], accent: "#FFA68F", motif: "flower", fx: "petals", hat: "flowers", rank: 1, starts: listed("navratri"), days: 9 },
  { id: "thanksgiving", name: "Thanksgiving", hello: "Happy Thanksgiving!", pip: "Happy Thanksgiving! I’m thankful for you.", colors: ["#FF9F4D", "#E56B4E", "#FFD27A"], accent: "#FFB670", motif: "leaf", fx: "leaves", hold: "pie", starts: nth(2, 1, 10) },
  { id: "halloween", name: "Halloween", hello: "Happy Halloween!", pip: "Boo! That was me. Were you scared?", colors: ["#FF9233", "#B07CFF", "#9BE37D"], accent: "#FFAA5C", motif: "pumpkin", fx: "bats", hat: "witch", hold: "pumpkin", night: true, starts: on(10, 31) },
  { id: "diwali", name: "Diwali", hello: "Happy Diwali!", pip: "Happy Diwali! Wishing you light and lots of sweets.", colors: ["#FFB03D", "#FF6FA8", "#FFE08A"], accent: "#FFC05E", motif: "diya", fx: "fireworks", hold: "diya", night: true, rank: 4, starts: listed("diwali") },
  { id: "remembrance-day", name: "Remembrance Day", hello: "Lest we forget", pip: "Two minutes of silence at 11:00.", colors: ["#E5484D", "#2B2B2B", "#F3E3C3"], accent: "#A99BFF", motif: "poppy", fx: "glow", quiet: true, rank: 5, starts: on(11, 11) },
  { id: "gurpurab", name: "Guru Nanak Gurpurab", hello: "Happy Gurpurab!", pip: "Happy Gurpurab to everyone celebrating!", colors: ["#FFB03D", "#6FB0FF", "#FFE9B0"], accent: "#FFC05E", motif: "diya", fx: "glow", hold: "diya", night: true, rank: 3, starts: listed("gurpurab") },
  { id: "hanukkah", name: "Hanukkah", hello: "Happy Hanukkah!", pip: "Happy Hanukkah! Save me a sufganiyah.", colors: ["#7FB8FF", "#FFFFFF", "#FFD87A"], accent: "#9CCBFF", motif: "menorah", fx: "glow", hold: "menorah", eve: true, night: true, rank: 3, starts: hebrew("Kislev 25"), days: 8 },
  { id: "winter-solstice", name: "Winter solstice", hello: "Happy winter solstice!", pip: "Shortest day of the year. It gets brighter from here.", colors: ["#BFD9FF", "#FFE3A3", "#D6C9FF"], accent: "#B8D6FF", motif: "snowflake", fx: "snow", hat: "toque", night: true, rank: 1, starts: on(12, 21) },
  { id: "christmas-eve", name: "Christmas Eve", hello: "Merry Christmas Eve!", pip: "It’s Christmas Eve! I’m listening for sleigh bells.", colors: ["#FF6B6B", "#5FD58A", "#FFD66B"], accent: "#8FE3A8", motif: "bulb", fx: "snow", hat: "santa", hold: "gift", night: true, starts: on(12, 24) },
  { id: "christmas", name: "Christmas", hello: "Merry Christmas!", pip: "Merry Christmas to everyone celebrating! Today is for resting.", colors: ["#FF6B6B", "#5FD58A", "#FFD66B"], accent: "#FF9F98", motif: "bulb", fx: "snow", hat: "santa", hold: "gift", night: true, rank: 4, starts: on(12, 25) },
  { id: "kwanzaa", name: "Kwanzaa", hello: "Joyous Kwanzaa!", pip: "Joyous Kwanzaa to everyone celebrating!", colors: ["#F0605A", "#5FCB82", "#F2C45A"], accent: "#F7C45A", motif: "candle", fx: "glow", hold: "candle", night: true, rank: 1, starts: on(12, 26), days: 7 },
  { id: "boxing-day", name: "Boxing Day", hello: "Happy Boxing Day!", pip: "Boxing Day. Leftovers and pyjamas are allowed.", colors: ["#FF6B6B", "#8FD8FF", "#FFD66B"], accent: "#8FE3A8", motif: "gift", fx: "snow", hat: "toque", hold: "gift", rank: 0, starts: on(12, 26) },
  { id: "new-years-eve", name: "New Year’s Eve", hello: "Happy New Year’s Eve!", pip: "One more day of this year. You did a lot in it.", colors: ["#FFD66B", "#C39BFF", "#8FD8FF"], accent: "#FFD66B", motif: "star", fx: "fireworks", hat: "party", night: true, starts: on(12, 31) },
];

const SUNDOWN = 16 * 60;

/** How many days into a holiday a date is (0 = first day), or -1. */
export function dayOf(h: Holiday, iso: string): number {
  for (let k = 0; k < (h.days ?? 1); k++) if (h.starts(addDays(iso, -k))) return k;
  return -1;
}

const found = new Map<string, Holiday[]>();
/** Everything on a date, the one that leads first. After sundown it includes holidays starting that evening. */
export function holidaysOn(iso: string, minutes = 12 * 60): Holiday[] {
  const late = minutes >= SUNDOWN, key = `${iso} ${late}`;
  let list = found.get(key);
  if (!list) {
    const tomorrow = addDays(iso, 1);
    list = HOLIDAYS.filter((h) => dayOf(h, iso) >= 0 || (late && h.eve && h.starts(tomorrow)))
      .sort((a, b) => (b.rank ?? 2) - (a.rank ?? 2));
    // Eid is the end of Ramadan, however long the month was.
    if (list[0]?.id === "eid-al-fitr") list = list.filter((h) => h.id !== "ramadan");
    found.set(key, list);
  }
  return list;
}

/** Hanukkah candles burning now: one on the first evening, eight on the last. */
export function candlesLit(iso: string, minutes: number): number {
  const h = HOLIDAYS.find((x) => x.id === "hanukkah")!;
  const day = dayOf(h, iso);
  return Math.max(1, Math.min(8, day + 1 + (minutes >= SUNDOWN ? 1 : 0)));
}

// ---------- The one showing now ----------

export interface Festive { holiday: Holiday | null; also: Holiday[] }
const NONE: Festive = { holiday: null, also: [] };
let state: Festive | null = null;
let preview: string | null = null;
const listeners = new Set<() => void>();

const minutesNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

function compute(): Festive {
  if (preview) return { holiday: HOLIDAYS.find((h) => h.id === preview) ?? null, also: [] };
  if (!readPrefs().holidays) return NONE;
  const [holiday = null, ...also] = holidaysOn(todayISO(), minutesNow());
  return { holiday, also };
}

/** Look again: the day changed, a setting changed, or a preview was picked. */
export function refreshHoliday() {
  const next = compute();
  if (state && state.holiday === next.holiday && state.also.length === next.also.length) return;
  state = next;
  paint(next.holiday);
  listeners.forEach((l) => l());
}

/** Try a holiday on until the page is reloaded. Null goes back to today. */
export function previewHoliday(id: string | null) { preview = id; refreshHoliday(); }
export const previewed = () => preview;

/** The day's accent colour, for every page. Quiet days leave the app as it is. */
function paint(h: Holiday | null) {
  if (typeof document === "undefined") return;
  const { style, dataset } = document.documentElement;
  const names = ["--ho-iris", "--ho-iris-soft", "--ho-iris-line", "--ho-a", "--ho-b", "--ho-c"];
  if (!h || h.quiet) { names.forEach((n) => style.removeProperty(n)); delete dataset.holiday; return; }
  const values = [h.accent, `${h.accent}1c`, `${h.accent}6b`, ...h.colors];
  names.forEach((n, i) => style.setProperty(n, values[i]));
  dataset.holiday = h.id;
}

const snapshot = () => { if (!state) { state = compute(); paint(state.holiday); } return state; };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useHoliday = () => useSyncExternalStore(subscribe, snapshot, () => NONE);
export const currentHoliday = () => snapshot().holiday;
