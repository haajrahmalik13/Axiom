import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { Inbox } from "./Inbox";

function renderMessage(dates: Partial<Item>, today = "2026-12-18") {
  const item: Item = {
    source: "announcements", id: "meeting", title: "Team meeting", content: "",
    priority: "medium", date_posted: "2026-12-18", ...dates,
  };
  return renderToStaticMarkup(
    <Inbox items={[item]} today={today} selectedId={null}
      filters={{ tab: "active", source: "all", query: "" }} onFilters={() => {}} onOpen={() => {}} />,
  );
}

describe("Inbox date details", () => {
  it("keeps a location but skips duplicate dates when both dates match the chip", () => {
    const html = renderMessage({ event_date: "2026-12-18", deadline: "2026-12-18", location: "Gym A" });
    expect(html).toContain("Due today");
    expect(html).toContain("Gym A");
    expect(html).not.toContain("Dec 18");
  });

  it("keeps the other date visible when the featured date switches after registration", () => {
    const dates = { registration_deadline: "2026-12-19", event_date: "2026-12-21" };
    const before = renderMessage(dates);
    expect(before).toContain("Sign up by tomorrow");
    expect(before).toContain("Mon, Dec 21");
    const after = renderMessage(dates, "2026-12-20");
    expect(after).toContain("Tomorrow");
    expect(after).toContain("Signup closed Sat, Dec 19");
    expect(after).not.toContain("Dec 21");
  });
});
