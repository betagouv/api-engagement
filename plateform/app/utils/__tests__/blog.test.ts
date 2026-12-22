import { describe, expect, it } from "vitest";

import { skipVideoParamRevalidation } from "../blog";

const check = (from: string, to: string) =>
  skipVideoParamRevalidation({ currentUrl: new URL(`https://x.test${from}`), nextUrl: new URL(`https://x.test${to}`), defaultShouldRevalidate: true });

describe("skipVideoParamRevalidation", () => {
  it("ne recharge pas quand seul ?video= change", () => {
    expect(check("/actualites", "/actualites?video=ressourcerie")).toBe(false);
    expect(check("/actualites?video=a", "/actualites?video=b")).toBe(false);
    expect(check("/actualites?page=2&video=a", "/actualites?page=2")).toBe(false);
  });

  it("recharge quand la page ou la route change", () => {
    expect(check("/actualites?video=a", "/actualites?page=2&video=a")).toBe(true);
    expect(check("/actualites", "/actualites/mon-article")).toBe(true);
  });
});
