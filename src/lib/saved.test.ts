import { describe, expect, it } from "vitest";
import { mergeSaved, parseSaved, shouldOfferSignIn, toggleIn } from "./saved";

describe("parseSaved", () => {
  it("reads a stored list and drops junk", () => {
    expect(parseSaved('["a","b","a",3,null]')).toEqual(["a", "b"]);
  });
  it("treats missing or broken storage as empty", () => {
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved("{not json")).toEqual([]);
    expect(parseSaved('{"a":1}')).toEqual([]);
  });
});

describe("toggleIn", () => {
  it("adds new saves to the front", () => {
    expect(toggleIn(["a"], "b")).toEqual(["b", "a"]);
  });
  it("removes a saved cafe", () => {
    expect(toggleIn(["b", "a"], "b")).toEqual(["a"]);
  });
});

describe("mergeSaved", () => {
  it("keeps this browser's order, then adds what only the account had", () => {
    expect(mergeSaved(["c", "a"], ["a", "b"])).toEqual(["c", "a", "b"]);
  });
  it("loses nothing when either side is empty", () => {
    expect(mergeSaved([], ["a"])).toEqual(["a"]);
    expect(mergeSaved(["a"], [])).toEqual(["a"]);
  });
});

describe("shouldOfferSignIn", () => {
  it("offers on the 2nd save to a visitor not signed in", () => {
    expect(shouldOfferSignIn(1, false, false)).toBe(false);
    expect(shouldOfferSignIn(2, false, false)).toBe(true);
  });
  it("never offers twice, or to someone signed in", () => {
    expect(shouldOfferSignIn(2, false, true)).toBe(false);
    expect(shouldOfferSignIn(3, true, false)).toBe(false);
  });
});
