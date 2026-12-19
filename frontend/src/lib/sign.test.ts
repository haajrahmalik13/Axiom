import { describe, expect, it } from "vitest";
import { roomOnSign } from "./sign";

describe("reading a room sign", () => {
  it("accepts single mapped numbers only, including the 110A suffix", () => {
    expect(roomOnSign(" Room 213\n", 92)?.floor).toBe(2);
    expect(roomOnSign("110 A", 88)?.id).toBe("110A");
    expect(roomOnSign("Rm. 204", 91)?.id).toBe("204");
    for (const text of ["204 205", "2031", "999", "214", "Room 204B", "202-204", ""])
      expect(roomOnSign(text, 90)).toBeUndefined();
    expect(roomOnSign("213", 30)).toBeUndefined();
  });
});
