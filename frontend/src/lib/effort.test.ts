import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { EFFORT, effortOf } from "./effort";

function item(id: string, extra: Partial<Item>): Item {
  return { id, title: id, content: "", source: "gmail", date_posted: "2026-12-10", priority: "medium", ...extra };
}

describe("effortOf", () => {
  it("weighs tests and assignments more than other deadlines, and events least", () => {
    expect(effortOf(item("a", { title: "Unit 4 test" }), "deadline")).toBe(EFFORT.bigTask);
    expect(effortOf(item("b", { title: "Return library book" }), "deadline")).toBe(EFFORT.deadline);
    expect(effortOf(item("c", { title: "Unit 4 test" }), "event")).toBe(EFFORT.event);
  });
});
