import { describe, expect, test } from "vitest";
import { foodId } from "@/src/lib/food-search";
import { parseUuid } from "@/src/lib/id";
import { firstQueryValue } from "@/src/lib/query";
import { isCurrentPath, isMainNavActive } from "@/src/lib/path";

describe("foodId", () => {
  test("accepts positive integer ids in range", () => {
    expect(foodId("1")).toBe(1);
    expect(foodId("2147483647")).toBe(2147483647);
  });

  test("rejects leading zeros and out-of-range values", () => {
    expect(foodId("0")).toBeNull();
    expect(foodId("01")).toBeNull();
    expect(foodId("2147483648")).toBeNull();
  });
});

describe("parseUuid", () => {
  test("lowercases a valid UUID", () => {
    expect(parseUuid("550E8400-E29B-41D4-A716-446655440000")).toBe(
      "550e8400-e29b-41d4-a716-446655440000",
    );
  });

  test("rejects other strings", () => {
    expect(parseUuid("not-a-uuid")).toBeNull();
  });
});

describe("firstQueryValue", () => {
  test("returns the first array value or the string itself", () => {
    expect(firstQueryValue(["oat", "rye"])).toBe("oat");
    expect(firstQueryValue("oat")).toBe("oat");
    expect(firstQueryValue(undefined)).toBeUndefined();
  });
});

describe("path helpers", () => {
  test("treats trailing slashes as the same path", () => {
    expect(isCurrentPath("/meals/", "/meals")).toBe(true);
  });

  test("marks nested ingredient, portion, and meal routes active", () => {
    expect(isMainNavActive("/ingredients/12", "/ingredients")).toBe(true);
    expect(isMainNavActive("/portions/abc", "/saved-ingredients")).toBe(true);
    expect(isMainNavActive("/meals/abc", "/meals")).toBe(true);
    expect(isMainNavActive("/about", "/meals")).toBe(false);
  });
});
