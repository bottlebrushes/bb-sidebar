import { describe, expect, it } from "vitest";
import { moveKey } from "./column-order";

describe("moveKey", () => {
  it("puts a column beside its target, and leaves the order alone for an unknown target", () => {
    expect(moveKey(["a", "b", "c", "d"], "a", { key: "c", side: "after" })).toEqual(["b", "c", "a", "d"]);
    expect(moveKey(["a", "b", "c", "d"], "d", { key: "a", side: "before" })).toEqual(["d", "a", "b", "c"]);
    expect(moveKey(["a", "b"], "a", { key: "x", side: "before" })).toEqual(["a", "b"]);
  });
});
