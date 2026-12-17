import { describe, expect, it } from "vitest";
import { clock, finishEarly, fresh, pause, remaining, start, tick } from "./focus";

const T0 = 1_000_000;
const MIN = 60_000;

describe("focus timer", () => {
  it("counts down from the clock, not by itself", () => {
    const t = start(fresh("classic"), T0);
    expect(remaining(t, T0)).toBe(25 * 60);
    expect(remaining(t, T0 + 10 * MIN)).toBe(15 * 60);
  });

  it("pauses and resumes where it left off", () => {
    let t = start(fresh("classic"), T0);
    t = pause(t, T0 + 5 * MIN);
    expect(remaining(t, T0 + 60 * MIN)).toBe(20 * 60); // paused time doesn't count
    t = start(t, T0 + 60 * MIN);
    expect(remaining(t, T0 + 70 * MIN)).toBe(10 * 60);
  });

  it("reports a finished focus session and starts the break by itself", () => {
    const t = start(fresh("classic", "essay"), T0);
    expect(tick(t, T0 + 24 * MIN).finished).toBeNull();
    const { timer, finished } = tick(t, T0 + 25 * MIN);
    expect(finished).toEqual({ minutes: 25, itemId: "essay" });
    expect([timer.phase, timer.rounds, remaining(timer, T0 + 25 * MIN)]).toEqual(["short", 1, 5 * 60]);
  });

  it("still counts a session that ended while the tab was closed", () => {
    const t = start(fresh("quick"), T0);
    const { finished, timer } = tick(t, T0 + 3 * 60 * MIN);
    expect(finished?.minutes).toBe(15);
    expect(timer.phase).toBe("short");
  });

  it("gives a long break after every few rounds", () => {
    let t = start(fresh("classic"), T0);
    let now = T0;
    const phases: string[] = [];
    for (let i = 0; i < 4; i++) {
      now += 25 * MIN;
      t = tick(t, now).timer;              // focus over: break starts
      phases.push(t.phase);
      now += t.length * 1000;
      t = start(tick(t, now).timer, now);  // break over: start the next focus
    }
    expect(phases).toEqual(["short", "short", "short", "long"]);
  });

  it("after a break, waits for you", () => {
    let t = tick(start(fresh("classic"), T0), T0 + 25 * MIN).timer;
    t = tick(t, T0 + 30 * MIN).timer;
    expect([t.phase, t.endsAt, t.rounds]).toEqual(["focus", null, 1]);
  });

  it("finishing early counts whole minutes spent, if any", () => {
    const t = start(fresh("classic"), T0);
    expect(finishEarly(t, T0 + 30_000).finished).toBeNull();
    expect(finishEarly(t, T0 + 12.5 * MIN).finished?.minutes).toBe(12);
  });

  it("formats time", () => {
    expect([clock(1500), clock(245), clock(0)]).toEqual(["25:00", "4:05", "0:00"]);
  });
});
