import { describe, expect, it } from "vitest";
import { hasMobileFixedBottomBar } from "../layout";

describe("hasMobileFixedBottomBar", () => {
  it("détecte les fiches mission", () => {
    expect(hasMobileFixedBottomBar("/missions/xyz")).toBe(true);
    expect(hasMobileFixedBottomBar("/results/abc/missions/xyz")).toBe(true);
  });

  it("ignore les autres pages", () => {
    expect(hasMobileFixedBottomBar("/")).toBe(false);
    expect(hasMobileFixedBottomBar("/quiz/age")).toBe(false);
    expect(hasMobileFixedBottomBar("/missions")).toBe(false);
    expect(hasMobileFixedBottomBar("/results/abc")).toBe(false);
  });
});
