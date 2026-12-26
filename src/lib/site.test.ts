import { describe, expect, test } from "vitest";
import { mainNav, site } from "@/src/lib/site";

describe("mainNav", () => {
  test("lists Search through Calendar first so the bottom bar can keep five links", () => {
    expect(mainNav.map((link) => link.title)).toEqual([
      "Search",
      "Ingredients",
      "Meals",
      "Days",
      "Calendar",
      "TDEE",
    ]);
    expect(mainNav.slice(0, 5).map((link) => link.title)).toEqual([
      "Search",
      "Ingredients",
      "Meals",
      "Days",
      "Calendar",
    ]);
  });

  test("keeps About and Sign in as named destinations", () => {
    expect(site.footer.about.link).toEqual({ href: "/about", title: "About" });
    expect(site.header.callToAction).toEqual({
      href: "/login",
      title: "Sign in",
    });
  });
});
