import { progress, XP } from "./xp";
import { describe, expect, it } from "vitest";
import { STORE_KEY, createLocalServer } from "./localServer";
import type { Card } from "./study";
import type { FocusSummary, Item } from "../types";

function setup(day = "2026-12-21") {
  const saved = new Map<string, string>();
  const store = {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  };
  let today = day;
  const server = createLocalServer(store, () => today);
  const call = <T,>(path: string, method = "GET", body?: object) =>
    server.handle(path, { method, body: body && JSON.stringify(body) }) as Promise<T>;
  return { call, saved, server, setDay: (d: string) => { today = d; } };
}

describe("no-sign-in version: local server", () => {
  it("opens straight into the app, with nothing connected", async () => {
    const { call } = setup();
    expect(await call("/auth/status")).toEqual({ signed_in: true, google_connected: false });
    expect(await call("/announcements?include_noise=true")).toEqual([]);
    expect(await call<{ configured: boolean }>("/ai/status")).toMatchObject({ configured: false });
  });

  it("keeps the student's own tasks on the device, with done and undo", async () => {
    const { call, saved } = setup();
    const task = await call<Item>("/tasks", "POST", { title: "  Essay draft ", date: "2026-12-22", kind: "task" });
    expect(task).toMatchObject({ title: "Essay draft", source: "me", deadline: "2026-12-22", status: "open" });
    expect(saved.get(STORE_KEY)).toContain("Essay draft");

    const done = await call<Item>(`/announcements/${task.id}/status`, "PATCH", { status: "done", day: "2026-12-21" });
    expect(done).toMatchObject({ status: "done", done_on: "2026-12-21" });
    const undone = await call<Item>(`/announcements/${task.id}/status`, "PATCH", { status: "open", day: "2026-12-21" });
    expect(undone.done_on).toBeUndefined();

    const edited = await call<Item>(`/tasks/${task.id}`, "PUT", { title: "Band", date: "2026-12-23", kind: "event", start: "15:00", end: "16:00" });
    expect(edited).toMatchObject({ id: task.id, deadline: null, event_date: "2026-12-23", event_time: "15:00", end_time: "16:00" });

    await call(`/announcements/${task.id}`, "DELETE");
    expect(await call("/announcements")).toEqual([]);
  });

  it("checks tasks the same way the server does", async () => {
    const { call } = setup();
    await expect(call("/tasks", "POST", { title: " ", date: "2026-12-22", kind: "task" })).rejects.toThrow("Give it a name.");
    await expect(call("/tasks", "POST", { title: "Gym", date: "2026-12-22", kind: "task", start: "09:00" })).rejects.toThrow("Times are for events");
    await expect(call("/tasks", "POST", { title: "Gym", date: "2026-12-22", kind: "event", start: "10:00", end: "09:00" })).rejects.toThrow("after the start");
  });

  it("counts focus time and the day streak", async () => {
    const { call, setDay } = setup("2026-12-19");
    await call("/focus", "POST", { day: "2026-12-19", minutes: 25, item_id: null });
    setDay("2026-12-20");
    await call("/focus", "POST", { day: "2026-12-20", minutes: 10, item_id: null });
    const summary = await call<FocusSummary>("/focus", "POST", { day: "2026-12-20", minutes: 15, item_id: null });
    expect(summary).toMatchObject({ today_minutes: 25, today_sessions: 2, week_minutes: 50, streak: 2 });
    // Today isn't over, so yesterday's streak still counts this morning.
    expect(await call<FocusSummary>("/focus/summary?day=2026-12-21")).toMatchObject({ today_minutes: 0, streak: 2 });
    expect(await call("/focus/week?start=2026-12-14&today=2026-12-21")).toMatchObject({ total_minutes: 50, streak: 2, best_streak: 2 });
    expect(await call<unknown[]>("/focus/sessions?since=2026-12-20")).toHaveLength(2);
    await expect(call("/focus", "POST", { day: "2026-12-20", minutes: 500 })).rejects.toThrow();
  });

  it("schedules flashcards with spaced review", async () => {
    const { call } = setup();
    const [card] = await call<Card[]>("/study/cards", "POST", { deck: "Bio", day: "2026-12-21", cards: [{ front: "Cell", back: "Unit of life" }] });
    expect(card).toMatchObject({ box: 0, due: "2026-12-21", reviewed_on: null });
    const right = await call<Card>(`/study/cards/${card.id}/review`, "POST", { result: "right", day: "2026-12-21" });
    expect(right).toMatchObject({ box: 1, due: "2026-12-22", right: 1 });
    const again = await call<Card>(`/study/cards/${card.id}/review`, "POST", { result: "right", day: "2026-12-22" });
    expect(again).toMatchObject({ box: 2, due: "2026-12-25" });
    const wrong = await call<Card>(`/study/cards/${card.id}/review`, "POST", { result: "wrong", day: "2026-12-25" });
    expect(wrong).toMatchObject({ box: 1, due: "2026-12-26", wrong: 1 });
    expect(await call("/study/activity?since=2026-12-01")).toHaveLength(3);
    await call(`/study/cards/${card.id}`, "DELETE");
    expect(await call("/study/cards")).toEqual([]);
  });

  it("saves a study plan for one of the student's tasks", async () => {
    const { call } = setup();
    const test = await call<Item>("/tasks", "POST", { title: "Math test", date: "2026-12-23", kind: "task" });
    const block = { title: "Study: Math test", date: "2026-12-22", kind: "event", start: "16:00", end: "16:25",
      study_for: test.id, deadline: "2026-12-23", due_time: null };
    const [saved] = await call<Item[]>("/study/plan", "POST", { blocks: [block] });
    expect(saved).toMatchObject({ study_for: test.id, event_time: "16:00", end_time: "16:25" });
    // Saving the same plan again reuses it instead of doubling up.
    const [retry] = await call<Item[]>("/study/plan", "POST", { blocks: [block] });
    expect(retry.id).toBe(saved.id);
    expect(await call<Item[]>("/announcements")).toHaveLength(2);
    await expect(call("/study/plan", "POST", { blocks: [{ ...block, end: "16:40" }] })).rejects.toThrow("25 minutes");
  });

  it("says plainly what needs the school version, and erases on request", async () => {
    const { call, saved, server } = setup();
    await expect(call("/voice?today=2026-12-21")).rejects.toThrow("school version");
    await expect(call("/study/quiz", "POST", {})).rejects.toThrow("school version");
    await call("/tasks", "POST", { title: "x", date: "2026-12-22", kind: "task" });
    server.erase();
    expect(saved.has(STORE_KEY)).toBe(false);
  });
});

it("reports unavailable integrations rather than fabricated empty results", async () => {
  const { call } = setup();
  for (const path of ["/google-calendar", "/school/events", "/school/clubs", "/sync"]) {
    await expect(call(path, path === "/sync" ? "POST" : "GET")).rejects.toThrow("school version");
  }
});

it("does not overwrite unreadable planner data", async () => {
  const { call, saved } = setup();
  for (const value of ["{broken", '{"items":{}}', '{"cards":[null]}']) {
    saved.set(STORE_KEY, value);
    await expect(call("/tasks", "POST", {title:"New", kind:"task", date:"2026-12-21"})).rejects.toThrow("storage");
    expect(saved.get(STORE_KEY)).toBe(value);
  }
});

it("validates calendar days and times before saving", async () => {
  const { call } = setup();
  const task = {title:"Club", date:"2028-02-29", kind:"event", start:"16:00"};
  for (const bad of [{date:"2026-02-29"}, {date:"2026-13-01"}, {start:"24:30"}, {start:"13:66"}, {kind:"other"}]) {
    await expect(call("/tasks", "POST", {...task, ...bad})).rejects.toThrow();
  }
  expect(await call("/tasks", "POST", task)).toMatchObject({ event_date: task.date });
});

it("counts a toggled task once and retains older sessions", async () => {
  const { call } = setup();
  const day = "2026-12-21";
  const task = await call<Item>("/tasks", "POST", {title:"Notes", date:day, kind:"task"});
  for (const status of ["done", "open", "done", "open", "done"]) {
    await call(`/announcements/${task.id}/status`, "PATCH", {status, day});
    expect(progress(await call<Item[]>("/announcements"), [], day).xp).toBe(status === "done" ? XP.task : 0);
  }
  for (let i=0; i<52; i++) await call("/focus", "POST", {day, minutes:1});
  expect(await call("/focus/sessions?since=" + day)).toHaveLength(52);
});
