import { afterEach, describe, expect, it, vi } from "vitest";
import { api, VoiceBlocked } from "./api";

const reply = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })));

afterEach(() => vi.unstubAllGlobals());

describe("posting to Student Voice", () => {
  it("returns the new post when it's allowed", async () => {
    reply(201, { posted: true, id: "abc" });
    await expect(api.voicePost("more benches please", "idea", "2026-12-20")).resolves.toEqual({ posted: true, id: "abc" });
  });

  it("turns a blocked post into a friendly tip", async () => {
    reply(422, { posted: false, reason: "unkind", tip: "Try saying it kindly.", support: false });
    const error = await api.voicePost("x is the worst", "idea", "2026-12-20").catch((e) => e);
    expect(error).toBeInstanceOf(VoiceBlocked);
    expect(error.tip).toBe("Try saying it kindly.");
    expect(error.support).toBe(false);
  });

  it("flags posts that need support resources", async () => {
    reply(422, { posted: false, reason: "distress", tip: "Kids Help Phone…", support: true });
    const error = await api.voicePost("i can't do this anymore", "question", "2026-12-20").catch((e) => e);
    expect(error.support).toBe(true);
  });

  it("shows the server's message for the daily limit and an unavailable check", async () => {
    reply(429, { detail: "You can post 3 times a day. Come back tomorrow." });
    await expect(api.voicePost("hello there", "idea", "2026-12-20")).rejects.toThrow("3 times a day");
    reply(503, { detail: "Posting is paused right now." });
    await expect(api.voicePost("hello there", "idea", "2026-12-20")).rejects.not.toBeInstanceOf(VoiceBlocked);
  });

  it("sends who a post is for, and checks answers the same way", async () => {
    const sent = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ posted: true, id: "p" }), { status: 201 }));
    vi.stubGlobal("fetch", sent);
    await api.voicePost("A water fountain on floor 2 is broken", "fix", "2026-12-20", "office");
    expect(JSON.parse(sent.mock.calls[0][1].body as string)).toMatchObject({ kind: "fix", audience: "office" });
    reply(422, { posted: false, reason: "unkind", tip: "Try saying it kindly.", support: false });
    await expect(api.voiceAnswer("p", "whatever", "2026-12-20")).rejects.toBeInstanceOf(VoiceBlocked);
  });
});

describe("sign-in reminder", () => {
  it("shows when the server says to sign in", async () => {
    const { needsSignIn } = await import("./views/Voice");
    expect(needsSignIn("Sign in with Google first.")).toBe(true);
    expect(needsSignIn("Not Found")).toBe(false);
    expect(needsSignIn("")).toBe(false);
  });
});
