import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { isPromotion, nextUp } from "./reasons";

const base = { content: "", date_posted: "2026-12-10", priority: "medium" } as const;
const item = (extra: Partial<Item>): Item => ({ id: "x", title: "t", source: "gmail", ...base, ...extra } as Item);

describe("next up", () => {
  const today = "2026-12-16";

  it("skips promotional email even when it has a deadline", () => {
    const census = item({ id: "mlh", title: "Developer census", category: "general", deadline: "2026-12-31" });
    expect(isPromotion(census)).toBe(true);
    expect(nextUp([census], today)).toBeNull();
  });

  it("skips announcements that aren't tasks", () => {
    const spirit = item({ id: "gear", source: "announcements", category: "general", event_date: today });
    expect(nextUp([spirit], today)).toBeNull();
  });

  it("picks schoolwork with a deadline", () => {
    const lab = item({ id: "lab", source: "classroom", category: "academic", deadline: "2026-12-18", priority: "high" });
    const census = item({ id: "mlh", category: "general", deadline: "2026-12-17", priority: "high" });
    expect(nextUp([census, lab], today)?.id).toBe("lab");
  });
});
