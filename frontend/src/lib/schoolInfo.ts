// Facts copied from Pierre Elliott Trudeau HS's public website (trudeau-hs.yrdsb.ca)
// and the YRDSB school-year calendar (www2.yrdsb.ca/school-year-calendar), read Dec 2026.
// Nothing here is made up: if the school site doesn't list it, it isn't here.
import { addDays, fromISO } from "./time";

export const SITE = "https://trudeau-hs.yrdsb.ca";

export const SCHOOL = {
  name: "Pierre Elliott Trudeau High School",
  address: "90 Bur Oak Ave., Markham ON, L6C 2E6",
  grades: "Grades 9 to 12, English and French Immersion",
  phones: ["905-887-2216", "647-795-7555"],
  email: "pierre.elliott.trudeau.hs@yrdsb.ca",
  attendance: { phone: "905-887-2216", ext: "190" },
  principal: "Sonya Borrell",
  vicePrincipals: ["Jason Havelock", "Stacey Sadacharan", "Joanne Tang"],
};

/** The bell schedule from the school's Timetable page. Times are minutes after midnight. */
export const BELLS: { name: string; start: number; end: number; lunch?: string }[] = [
  { name: "Homeroom", start: 8 * 60 + 10, end: 8 * 60 + 15 },
  { name: "Period 1", start: 8 * 60 + 15, end: 9 * 60 + 30 },
  { name: "Period 2", start: 9 * 60 + 35, end: 10 * 60 + 50, lunch: "Lunch 11, 12" },
  { name: "Period 3", start: 10 * 60 + 55, end: 12 * 60 + 10, lunch: "Lunch 9, 11, 12" },
  { name: "Period 4", start: 12 * 60 + 15, end: 13 * 60 + 30, lunch: "Lunch 10, 11, 12" },
  { name: "Period 5", start: 13 * 60 + 35, end: 14 * 60 + 50 },
];

/** Where the school day is at a given minute: in a period, between two, or outside school hours. */
export function bellNow(minutes: number): { now: number | null; next: number | null } {
  const now = BELLS.findIndex((b) => minutes >= b.start && minutes < b.end);
  if (now !== -1) return { now, next: now + 1 < BELLS.length ? now + 1 : null };
  const next = BELLS.findIndex((b) => b.start > minutes);
  return { now: null, next: next === -1 ? null : next };
}

/** Guidance counsellors by student last name (Guidance page, 2026-2027). `from` is where each range starts. */
export const COUNSELLORS: { name: string; range: string; from: string }[] = [
  { name: "Ms. Yu", range: "A to Gao, C.", from: "a" },
  { name: "Mr. Lee", range: "Gao, D. to Li, L.", from: "gao d" },
  { name: "Mr. Annett", range: "Li, M. to Liu, J.", from: "li m" },
  { name: "Ms. Twiddy", range: "Liu, K. to Mo", from: "liu k" },
  { name: "Ms. Webster", range: "Mu to Ri", from: "mu" },
  { name: "Ms. Sterrett", range: "Ro to Wang, T.", from: "ro" },
  { name: "Ms. Sacranie", range: "Wang, V. to Z", from: "wang v" },
];
// Last names where the split depends on the first initial.
const SPLIT = new Set(["gao", "li", "liu", "wang"]);

/** A student's counsellor, or "initial" when the first initial is needed to tell. */
export function counsellorFor(last: string, first = ""): (typeof COUNSELLORS)[number] | "initial" | null {
  const surname = last.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
  if (!surname) return null;
  const initial = first.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "").slice(0, 1);
  if (SPLIT.has(surname) && !initial) return "initial";
  const key = SPLIT.has(surname) ? `${surname} ${initial}` : surname;
  let found = COUNSELLORS[0];
  for (const c of COUNSELLORS) if (key >= c.from) found = c;
  return found;
}

export const BOOKING = [
  "Sign in to TeachAssist with your student number and password.",
  "Scroll to the bottom of the home screen and pick your counsellor, a date and a time.",
  "Choose a time when you don’t have class. Lunch or a spare is best.",
];

export const LIBRARY = {
  hours: "Monday to Friday, 7:50 AM to 3:30 PM",
  open: 7 * 60 + 50,
  close: 15 * 60 + 30,
  staff: [["Ms. C. Barbu", "Teacher-librarian"], ["Ms. A. Yun-Lee", "Teacher-librarian"], ["Mr. R. Sharma", "Library technician"]],
  facts: [
    "Come before school, after school, at lunch, in study hall, or from class with your teacher’s OK.",
    "Show your student card to borrow. Most items are out for 3 weeks, and you can renew them.",
    "You get $2.00 of printing each semester (about 90 black-and-white pages). Top up at the coin kiosk.",
    "Book the Think Tank seminar room at the circulation desk.",
    "The makerspace is free to use (materials may cost a little). The 3D printer, laser cutter and other tools need a quick training first.",
    "No food or drinks except water.",
  ],
  classroom: "x5po4qq",
};

export const COUNCIL = {
  about: "Families, staff and community members who advise the principal on school matters. They meet about once a month.",
  meetings: ["2026-09-24", "2026-10-15", "2026-12-10", "2027-02-18", "2027-04-15", "2027-05-13"],
  email: "pierre.elliott.trudeau.hs@sc.yrdsb.ca",
};

/** YRDSB 2026-2027 calendar for regular secondary schools. `off` means no school that day. */
export const DATES: { from: string; to?: string; name: string; off: boolean }[] = [
  { from: "2026-09-02", to: "2026-09-03", name: "PA days", off: true },
  { from: "2026-09-07", name: "Labour Day", off: true },
  { from: "2026-09-08", name: "First day of school", off: false },
  { from: "2026-10-12", name: "Thanksgiving", off: true },
  { from: "2026-11-20", name: "PA day", off: true },
  { from: "2026-12-21", to: "2027-01-01", name: "Winter break", off: true },
  { from: "2027-02-02", name: "PA day", off: true },
  { from: "2027-02-15", name: "Family Day", off: true },
  { from: "2027-03-15", to: "2027-03-19", name: "March break", off: true },
  { from: "2027-03-26", name: "Good Friday", off: true },
  { from: "2027-03-29", name: "Easter Monday", off: true },
  { from: "2027-05-03", name: "PA day", off: true },
  { from: "2027-05-24", name: "Victoria Day", off: true },
  { from: "2027-06-28", name: "Last day of school", off: false },
  { from: "2027-06-29", to: "2027-06-30", name: "PA days", off: true },
];

const weekend = (iso: string) => [0, 6].includes(fromISO(iso).getDay());
export function offOn(iso: string) {
  return DATES.find((d) => d.off && iso >= d.from && iso <= (d.to ?? d.from)) ?? null;
}
export function isSchoolDay(iso: string) {
  return iso >= "2026-09-08" && iso <= "2027-06-28" && !weekend(iso) && !offOn(iso);
}
/** The next day with classes, from `iso` on (inclusive). */
export function nextSchoolDay(iso: string): string | null {
  for (let day = iso, i = 0; i < 120; day = addDays(day, 1), i++) if (isSchoolDay(day)) return day;
  return null;
}
/** The next break, holiday or PA day that starts after `iso`. */
export function nextDayOff(iso: string) {
  return DATES.find((d) => d.off && d.from > iso) ?? null;
}

/** Staff as listed on each department page. A role is shown only where the page gives one. */
export const STAFF: { dept: string; people: [string, string?][] }[] = [
  { dept: "Administration", people: [["Sonya Borrell", "Principal"], ["Jason Havelock", "Vice-principal"], ["Stacey Sadacharan", "Vice-principal"], ["Joanne Tang", "Vice-principal"]] },
  { dept: "Guidance", people: COUNSELLORS.map((c) => [c.name, `Counsellor · last names ${c.range}`]) },
  { dept: "Library", people: LIBRARY.staff as [string, string][] },
  { dept: "Business", people: [["Mr. A. Gandhi", "Department head"], ["Ms. L. Cai"], ["Mr. B. Taylor"], ["Ms. A. Wong"]] },
  { dept: "Co-op", people: [["Ms. J. Black", "Subject head · ext. 370"], ["Mrs. L. Butler", "ext. 371"], ["Ms. S. Fusco", "ext. 371"]] },
  { dept: "Computer Studies", people: [["Mr. J. Cohen", "Department head"], ["Mr. S. Chan"]] },
  { dept: "Drama and Performance Arts", people: [["Ms. M. Boyd-Navazo", "Department head"], ["Ms. D. Campanotti"], ["Ms. B. Caraghin"], ["Ms. K. McGibbon"], ["Mr. A. Rajah"], ["Ms. K. Stevenson"]] },
  { dept: "English", people: [["Ms. K. Webster", "Department head"], ["Ms. S. Babcock", "Assistant head"], ["Ms. C. Barbu"], ["Mr. D. Campoli"], ["Ms. E. Dagenais"], ["Ms. S. Fusco"], ["Ms. K. Gibb"], ["Ms. R. Groen"], ["Ms. B. Humphrey"], ["Ms. K. Keystone"], ["Ms. J. Lim"], ["Mr. S. Nunez"], ["Ms. R. Riggillo"], ["Ms. J. Ro"], ["Mr. J. San Luis"], ["Ms. M. Strauss"]] },
  { dept: "English as a Second Language", people: [["Ms. L. Sterrett", "Department head"], ["Mr. V. Bilous"], ["Ms. K. Gibb"], ["Ms. K. Lee"]] },
  { dept: "Family Studies", people: [["Ms. E. Kelly", "Department head"], ["Ms. W. Finlay"], ["Mr. G. Kraemer"], ["Ms. V. Mound"], ["Mr. S. Nunez"]] },
  { dept: "Geography", people: [["Ms. M. Faizi", "Department head"], ["Ms. C. Butler"], ["Ms. K. Keystone"], ["Mr. G. Kraemer"], ["Mme. K. Moh"], ["Ms. S. Singh"]] },
  { dept: "History", people: [["Ms. J. Miyauchi", "Department head"], ["Ms. E. Cipolla"], ["Mr. R. Davidson"], ["Mr. T. Hindel"], ["Ms. K. Joshi"], ["Mr. S. Logan"], ["M. E. Nguyen"], ["Mr. S. Nunez"], ["Mme. E. Seni"]] },
  { dept: "Math", people: [["Mr. Pournasrola", "Department head"], ["Mr. E. Tang", "Assistant head"], ["Ms. N. Afshari"], ["Ms. R. Bhaghani"], ["Mr. R. Ghobrial"], ["Ms. S. Gupta"], ["Ms. N. Ko"], ["Ms. A. Kowalewski"], ["Mr. T. Kutluoglu"], ["Ms. S. Lee"], ["Ms. S. Louie"], ["Ms. C. Mak"], ["Mr. C. Trinh"], ["Mr. C. Tsang"], ["Ms. A. Wong"]] },
  { dept: "Music", people: [["Mr. G. Colley", "Department head"], ["Ms. S. Fabbro"], ["Mr. T. Hindel"], ["Ms. L. Thomas"]] },
  { dept: "Personalized Alternative Education", people: [["Ms. J. McCallum", "Department head"], ["Mr. M. Jeddi"], ["Ms. K. Keystone"]] },
  { dept: "Physical Education", people: [["Ms. M. Wong", "Department head"], ["Ms. L. Shin"], ["Ms. A. Kowalewski"], ["Mr. D. Kroetsch"], ["Mr. D. Weber"], ["Mr. M. Jeddi"], ["Mr. D. Scapinello"]] },
  { dept: "Science", people: [["Mr. P. Annett", "Subject head"], ["Mr. D. Cheung", "Assistant subject head"], ["Ms. K. Brundage"], ["Ms. C. Butler"], ["Ms. M. Constas"], ["Ms. E. De Freitas"], ["Mr. J. Gadjiev"], ["Mr. R. Ghobrial"], ["Mr. M. McCumber"], ["Ms. N. Nedai"], ["Mr. A. Rajah"], ["Mr. J. Reyes"], ["Mr. J. Siconolfi"], ["Ms. R. Tang"], ["Mr. K. Tse"], ["Ms. F. Twiddy"], ["Mr. J. Yang"], ["Ms. T. Yang"]] },
  { dept: "Student Services and Special Education", people: [["Ms. C. Ng", "Department head"], ["Ms. K. Willey", "Assistant head"], ["Ms. S. Gillett"], ["Ms. R. Groen"], ["Mr. D. Kroetsch"], ["Ms. T. Lee"], ["Ms. K. Milne"], ["Ms. K. Moh"], ["Mr. D. Scapinello"], ["Ms. S. Singh"], ["Mr. D. Weber"], ["Ms. L. Young"], ["Ms. M. Bhatt", "Support staff"], ["Ms. A. Brum", "Support staff"], ["Ms. K. Kahin", "Support staff"], ["Ms. R. Karatsoreos", "Support staff"], ["Ms. N. Kartash", "Support staff"], ["Ms. A. Li", "Support staff"], ["Ms. M. Mohamed", "Support staff"], ["Ms. L. Nation", "Support staff"], ["Ms. S. Somrah", "Support staff"], ["Mr. R. Rayner", "Support staff"], ["Ms. T. Rodney", "Support staff"], ["Ms. S. Yeung", "Support staff"]] },
  { dept: "Student Success", people: [["Ms. F. Twiddy"], ["Ms. M. Constas"], ["Ms. K. Kahin"], ["Mr. R. Rayner"]] },
  { dept: "Technology", people: [["Ms. J. Petkovic", "Department head · Computer Technology"], ["Ms. J. Heisler", "Computer Technology"], ["Mr. N. Neps", "Communications Technology, Skilled Trades"], ["Mr. N. Shrubsole", "Communications Technology"], ["Mr. T. Chisholm", "Construction Technology"], ["Ms. C. Meleca", "Hairstyling and Aesthetics, Skilled Trades"], ["Mr. E. Pang", "Technological Design"], ["Mr. J. Siconolfi", "Technological Design, Skilled Trades"]] },
  { dept: "Visual Arts", people: [["S. Robertson", "Department head"], ["L. Montanaro"], ["J. Ro"], ["P. Wong"]] },
];

/** Departments and people matching a search, by name, department or role. */
export function searchStaff(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return STAFF;
  return STAFF.map((d) => {
    const deptHit = words.every((w) => d.dept.toLowerCase().includes(w));
    const people = deptHit ? d.people : d.people.filter(([name, role]) => {
      const hay = `${name} ${role ?? ""} ${d.dept}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    return { ...d, people };
  }).filter((d) => d.people.length);
}

/** Only show the countdown during the regular timetable, including passing time. */
export function bellCountdown(date: string, minutes: number): string | undefined {
  if (!isSchoolDay(date) || minutes < BELLS[0].start) return;
  const { now, next } = bellNow(minutes);
  if (now !== null) return BELLS[now].name + " · " + (BELLS[now].end - minutes) + " min left";
  if (next !== null) return BELLS[next].name + " in " + (BELLS[next].start - minutes) + " min";
}
