/**
 * The no-sign-in version's "server": answers the same /api routes as the
 * FastAPI backend, from this browser's own storage. Nothing leaves the device.
 *
 * It covers what a student makes themselves: their own to-dos and events,
 * done and undo, study plans, flashcards with spaced review, and focus
 * sessions with streaks. The rules match backend/tasks.py, cards.py and
 * focus.py, so the app behaves the same with or without the server.
 */
import { SESSION_LIMIT } from "./focus";
import { isISODate } from "./time";
import type { Card, StudyDay } from "./study";
import type { FocusSessionLog, Item, Status, StudyBlock, TaskInput } from "../types";

export const STORE_KEY = "axiom:local:v1";
const NOT_HERE = "That needs the school version of PETHS Bulletin";

interface Data { items: Item[]; cards: (Card & { created: number })[]; days: StudyDay[]; focus: FocusSessionLog[] }
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const INTERVALS: Record<number, number> = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };
const MAX_CARDS = 5000;


const id = (prefix: string) =>
  prefix + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");

function addDays(iso: string, n: number) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const isDay = (v: unknown): v is string => typeof v === "string" && isISODate(v)
  && Number.isFinite(Date.parse(v + "T12:00:00Z"))
  && new Date(v + "T12:00:00Z").toISOString().slice(0, 10) === v;
const isTime = (v: unknown): v is string => typeof v === "string" && /^(?:[01][0-9]|2[0-3]):[0-5][0-9](:00)?$/.test(v);

export function createLocalServer(store: Store, today: () => string) {
  function read(): Data {
    try {
      const raw = store.getItem(STORE_KEY);
      if (raw !== null) {
        const value = JSON.parse(raw);
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
        const data = { items: [], cards: [], days: [], focus: [], ...value };
        if (![data.items, data.cards, data.days, data.focus].every(Array.isArray)) throw new Error();
        if (data.items.some((i: Item) => !i || typeof i.title !== "string" || typeof i.id !== "string") ||
            data.cards.some((c: Card) => !c || typeof c.front !== "string" || typeof c.back !== "string" || typeof c.deck !== "string") ||
            data.days.some((d: StudyDay) => !d || !isDay(d.day)) ||
            data.focus.some((f: FocusSessionLog) => !f || !isDay(f.day) || !Number.isInteger(f.minutes))) throw new Error();
        return data;
      }
    } catch {
      throw new Error("Can’t read this browser’s planner. Check site storage and try again. Your saved data hasn’t been replaced.");
    }
    return { items: [], cards: [], days: [], focus: [] };
  }
  function write(data: Data) {
    try {
      store.setItem(STORE_KEY, JSON.stringify(data));
    } catch {
      throw new Error("This device is out of space, so that wasn't saved");
    }
  }

  // Tasks (backend/tasks.py) -------------------------------------------------------

  function taskItem(input: TaskInput, itemId: string, posted: string, keep?: Item): Item {
    const title = (input.title ?? "").trim();
    if (!title) throw new Error("Give it a name.");
    if (title.length > 200) throw new Error("Keep the name under 200 characters.");
    if ((input.note ?? "").length > 2000) throw new Error("Keep the note under 2000 characters.");
    if (!isDay(input.date)) throw new Error("Pick a date.");
    if (input.kind !== "task" && input.kind !== "event") throw new Error("Choose a task or event.");
    const event = input.kind === "event";
    const start = input.start || null;
    const end = input.end || null;
    if (!event && (start || end)) throw new Error("Times are for events. A task is due on its day.");
    if ((start && !isTime(start)) || (end && !isTime(end))) throw new Error("Use a time like 15:30.");
    if (end && !start) throw new Error("An end time needs a start time.");
    if (start && end && minutes(end) <= minutes(start)) throw new Error("The end time must be after the start time.");
    const item: Item = {
      id: itemId, title, content: input.note ?? "", source: "me", date_posted: posted,
      category: event ? "event" : "task", relevance: "personal", priority: "medium",
      deadline: event ? null : input.date, event_date: event ? input.date : null,
      event_time: event && start ? start.slice(0, 5) : null, end_time: event && end ? end.slice(0, 5) : null,
      analyzed_by: "rules", status: "open",
    };
    if (keep) {
      item.status = keep.status ?? "open";
      if (keep.done_on) item.done_on = keep.done_on;
      if (event && keep.study_for) item.study_for = keep.study_for;
    }
    return item;
  }

  function planChanges(blocks: StudyBlock[], items: Item[]): Item[] {
    if (!Array.isArray(blocks) || !blocks.length || blocks.length > 28) throw new Error("Plan between 1 and 28 sessions.");
    for (const b of blocks) {
      if (!isDay(b.date) || !isDay(b.deadline) || b.kind !== "event") throw new Error("Invalid session date or type.");
      if (!isTime(b.start) || !isTime(b.end) || minutes(b.end) - minutes(b.start) !== 25) throw new Error("Study sessions last 25 minutes.");
    }
    const ordered = [...blocks].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    for (let i = 1; i < ordered.length; i++) {
      const [a, b] = [ordered[i - 1], ordered[i]];
      if (a.date === b.date && minutes(b.start) - minutes(a.end) < 5) throw new Error("Allow five minutes between sessions.");
    }
    const byId = new Map(items.map((i) => [i.id, i]));
    const personal = items.filter((i) => i.source === "me" && i.event_time && i.status !== "dismissed");
    const posted = today();
    return blocks.map((block) => {
      const parent = byId.get(block.study_for);
      const due = parent?.deadline || parent?.due_date;
      if (!parent || due !== block.deadline || (parent.due_time ?? null) !== (block.due_time ?? null)
        || (parent.status ?? "open") !== "open" || parent.merged_into
        || ["TURNED_IN", "RETURNED"].includes(parent.submission_state ?? "")) {
        throw new Error("Your deadlines changed. Refresh Today and check your plan.");
      }
      if (block.date > block.deadline || (block.date === block.deadline && (!block.due_time || minutes(block.end) > minutes(block.due_time)))) {
        throw new Error("Choose a time before the deadline.");
      }
      let proposed = { ...taskItem(block, id("me-"), posted), study_for: block.study_for };
      for (const existing of personal) {
        if (existing.event_date !== proposed.event_date) continue;
        const start = minutes(existing.event_time!);
        const end = existing.end_time ? minutes(existing.end_time) : null;
        if (existing.study_for === block.study_for && start === minutes(block.start) && end === minutes(block.end)) {
          proposed = existing as typeof proposed;
          continue;
        }
        const finish = end ?? start + 60;
        if (start < minutes(block.end) + 5 && minutes(block.start) < finish + 5) {
          throw new Error("Your schedule changed. Refresh Today to find new times.");
        }
      }
      return proposed;
    });
  }

  // Focus (backend/focus.py) -------------------------------------------------------

  function streak(days: Set<string>, day: string) {
    let d = days.has(day) ? day : addDays(day, -1);
    let count = 0;
    while (days.has(d)) { count++; d = addDays(d, -1); }
    return count;
  }
  function bestStreak(days: Set<string>) {
    let best = 0;
    for (const d of days) {
      if (days.has(addDays(d, -1))) continue;
      let n = 0;
      while (days.has(addDays(d, n))) n++;
      best = Math.max(best, n);
    }
    return best;
  }
  function focusSummary(data: Data, day: string) {
    const perDay = new Map<string, number>();
    for (const s of data.focus) perDay.set(s.day, (perDay.get(s.day) ?? 0) + s.minutes);
    const last7 = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
    return {
      today_minutes: perDay.get(day) ?? 0,
      today_sessions: data.focus.filter((s) => s.day === day).length,
      week_minutes: last7.reduce((sum, d) => sum + (perDay.get(d) ?? 0), 0),
      streak: streak(new Set(perDay.keys()), day),
      days: last7.map((d) => ({ day: d, minutes: perDay.get(d) ?? 0 })),
    };
  }

  // Flashcards (backend/cards.py) --------------------------------------------------

  const cardOut = ({ created: _, ...card }: Data["cards"][number]): Card => card;
  function cardText(body: { front?: string; back?: string }) {
    const front = (body.front ?? "").trim();
    const back = (body.back ?? "").trim();
    if (!front || !back) throw new Error("Both sides need some text.");
    if (front.length > 1000 || back.length > 2000) throw new Error("That card is too long.");
    return { front, back };
  }

  // Routes -------------------------------------------------------------------------

  async function handle(path: string, init?: RequestInit): Promise<unknown> {
    const url = new URL(path, "http://local");
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    const q = (name: string) => url.searchParams.get(name) ?? "";
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const route = `${method} /${parts.map((p, i) => (i > 0 && /^(me-|card-|[0-9a-f]{16}$)/.test(p) ? ":id" : p)).join("/")}`;
    if (route === "GET /auth/status") return { signed_in: true, google_connected: false };
    const data = read();

    switch (route) {
      case "GET /profile": return {};
      case "POST /auth/signout": return { message: "Nothing to sign out of" };
      case "GET /announcements": return data.items;
      case "GET /reconciliations": return [];
      case "POST /sync": throw new Error(NOT_HERE);
      case "GET /google-calendar": throw new Error(NOT_HERE);
      case "GET /ai/status":
        return { configured: false, paused: false, message_analysis: false,
          remaining: { quiz: 0, challenge: 0, cards: 0, resources: 0, analysis: 0, solve: 0, explain: 0 } };
      case "GET /school/events": throw new Error(NOT_HERE);
      case "GET /school/clubs": throw new Error("The club list comes with the school version of PETHS Bulletin");

      case "POST /tasks": {
        const item = taskItem(body, id("me-"), today());
        data.items.push(item);
        write(data);
        return item;
      }
      case "PUT /tasks/:id": {
        const index = data.items.findIndex((i) => i.id === parts[1] && i.source === "me");
        if (index < 0) throw new Error("No task of yours with that id");
        const old = data.items[index];
        data.items[index] = taskItem(body, old.id, old.date_posted, old);
        write(data);
        return data.items[index];
      }
      case "PATCH /announcements/:id/status": {
        const item = data.items.find((i) => i.id === parts[1]);
        if (!item) throw new Error("Announcement not found");
        const status = body.status as Status;
        if (!["open", "done", "dismissed"].includes(status)) throw new Error("Unknown status");
        item.status = status;
        delete item.done_on;
        if (status === "done") item.done_on = isDay(body.day) ? body.day : today();
        write(data);
        return item;
      }
      case "DELETE /announcements/:id": {
        data.items = data.items.filter((i) => i.id !== parts[1]);
        write(data);
        return { message: "Deleted" };
      }
      case "POST /study/plan": {
        const results = planChanges(body.blocks, data.items);
        const have = new Set(data.items.map((i) => i.id));
        data.items.push(...results.filter((r) => !have.has(r.id)));
        write(data);
        return results;
      }

      case "POST /focus": {
        const mins = Number(body.minutes);
        if (!isDay(body.day) || !Number.isInteger(mins) || mins < 1 || mins > SESSION_LIMIT) throw new Error("That session can't be saved");
        data.focus.push({ day: body.day, minutes: mins, item_id: body.item_id ?? null, finished_at: new Date().toISOString() });
        write(data);
        return focusSummary(data, body.day);
      }
      case "GET /focus/summary": return focusSummary(data, q("day"));
      case "GET /focus/sessions":
        return data.focus.filter((s) => s.day >= q("since"))
          .sort((a, b) => (b.day + b.finished_at).localeCompare(a.day + a.finished_at));
      case "GET /focus/week": {
        const days = Array.from({ length: 7 }, (_, i) => addDays(q("start"), i));
        const all = new Set(data.focus.map((s) => s.day));
        const on = (d: string) => data.focus.filter((s) => s.day === d);
        return {
          days: days.map((d) => ({ day: d, minutes: on(d).reduce((n, s) => n + s.minutes, 0), sessions: on(d).length })),
          total_minutes: data.focus.filter((s) => s.day >= days[0] && s.day <= days[6]).reduce((n, s) => n + s.minutes, 0),
          streak: streak(all, q("today")),
          best_streak: bestStreak(all),
        };
      }

      case "GET /study/cards": return [...data.cards].sort((a, b) => a.created - b.created).map(cardOut);
      case "GET /study/activity": return data.days.filter((d) => d.day >= q("since")).sort((a, b) => a.day.localeCompare(b.day));
      case "POST /study/cards": {
        const deck = (body.deck ?? "").trim();
        if (!deck) throw new Error("Both sides need some text.");
        const list: { front: string; back: string }[] = Array.isArray(body.cards) ? body.cards : [];
        if (!list.length || list.length > 300) throw new Error("Add between 1 and 300 cards at a time.");
        if (data.cards.length + list.length > MAX_CARDS) throw new Error(`That's more than ${MAX_CARDS} cards. Delete some first.`);
        const now = Date.now();
        const made = list.map((c, i) => ({
          id: id("card-"), deck, ...cardText(c), box: 0, due: isDay(body.day) ? body.day : today(),
          right: 0, wrong: 0, reviewed_on: null, created: now + i / 10_000,
        }));
        data.cards.push(...made);
        write(data);
        return made.map(cardOut);
      }
      case "PUT /study/cards/:id": {
        const card = data.cards.find((c) => c.id === parts[2]);
        if (!card) throw new Error("No card of yours with that id");
        Object.assign(card, cardText(body));
        write(data);
        return cardOut(card);
      }
      case "POST /study/cards/:id/review": {
        const card = data.cards.find((c) => c.id === parts[2]);
        if (!card) throw new Error("No card of yours with that id");
        const day = isDay(body.day) ? body.day : today();
        if (!["right", "wrong"].includes(body.result)) throw new Error("Unknown review result");
        const right = body.result === "right";
        card.box = right ? Math.min(5, Math.max(1, card.box + 1)) : 1;
        card.due = addDays(day, right ? INTERVALS[card.box] : 1);
        if (right) card.right++; else card.wrong++;
        card.reviewed_on = day;
        let log = data.days.find((d) => d.day === day);
        if (!log) data.days.push(log = { day, reviews: 0, right: 0 });
        log.reviews++;
        if (right) log.right++;
        write(data);
        return cardOut(card);
      }
      case "DELETE /study/cards/:id": {
        data.cards = data.cards.filter((c) => c.id !== parts[2]);
        write(data);
        return { message: "Card deleted" };
      }
    }
    throw new Error(NOT_HERE);
  }

  return { handle, erase: () => store.removeItem(STORE_KEY) };
}
