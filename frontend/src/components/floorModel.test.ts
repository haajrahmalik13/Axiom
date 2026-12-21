import { Color, Matrix4 } from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { places, byId } from "../lib/school";
import { buildFloor, highlightRooms } from "./floorModel";
import { disposeModel } from "./modelKit";

beforeEach(() => {
  // The only DOM dependency is the hand-painted tile texture.
  const ctx = { fillRect() {}, strokeRect() {} };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
});
afterEach(() => vi.unstubAllGlobals());

it("batches the cutaway into two meshes and only includes rooms on the chosen floor", () => {
  for (const floor of [1, 2] as const) {
    const model = buildFloor(floor);
    expect(model.group.children).toHaveLength(2);
    expect([...model.rooms.keys()]).toEqual(places.filter(p => p.floor === floor && p.zone !== "entry"));
    for (const [room, index] of model.rooms) {
      const matrix = new Matrix4();
      model.batch.getMatrixAt(index, matrix);
      const [x, y, w, h] = room.box;
      expect(matrix.elements.slice(12, 15)).toEqual([x+w/2, -.25, y+h/2]);
    }
    disposeModel(model.group);
  }
});

it("updates the destination without recolouring nearby rooms and restores the original finish", () => {
  const model = buildFloor(2);
  const room = byId.get("213")!;
  function colour(id: string) {
    const c = new Color();
    model.batch.getColorAt(model.rooms.get(byId.get(id)!)!, c);
    return c.getHex();
  }
  const original = colour("213"), neighbour = colour("207");
  highlightRooms(model, undefined, room);
  expect(colour("213")).not.toBe(original);
  expect(colour("207")).toBe(neighbour);
  highlightRooms(model);
  expect(colour("213")).toBe(original);
  disposeModel(model.group);
});
