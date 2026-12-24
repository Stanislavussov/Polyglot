import { Copy } from "lucide-vue-next";
import { describe, expect, it } from "vitest";
import { type BarAction, splitByRoom } from "./action-bar";

const actions: BarAction[] = ["remove", "share", "copy", "place"].map((key) => ({ key, label: key, icon: Copy }));
const keys = (width: number) => {
  const { shown, folded } = splitByRoom(actions, width);
  return [shown.map((a) => a.key), folded.map((a) => a.key)];
};

describe("splitByRoom", () => {
  it("shows every action when the row is exactly wide enough", () => {
    expect(keys(168)).toEqual([["remove", "share", "copy", "place"], []]);
  });

  it("folds from the end and keeps a place for the ⋯ button", () => {
    expect(keys(167)).toEqual([
      ["remove", "share"],
      ["copy", "place"],
    ]);
  });

  it("folds everything when there is room for one button or none", () => {
    expect(keys(40)).toEqual([[], ["remove", "share", "copy", "place"]]);
    expect(keys(0)).toEqual([[], ["remove", "share", "copy", "place"]]);
  });
});
