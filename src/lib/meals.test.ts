import { describe, expect, test } from "vitest";
import { mealId, mealItemRef, mealName, mealQuantity } from "@/src/lib/meals";

describe("mealName", () => {
  test("trims and collapses whitespace", () => {
    expect(mealName("  Lunch   bowl  ")).toBe("Lunch bowl");
  });

  test("rejects empty or oversized names", () => {
    expect(mealName("   ")).toBeNull();
    expect(mealName("a".repeat(81))).toBeNull();
  });
});

describe("mealQuantity", () => {
  test("accepts whole numbers from 1 to 99", () => {
    expect(mealQuantity("1")).toBe(1);
    expect(mealQuantity("99")).toBe(99);
  });

  test("rejects values outside that range", () => {
    expect(mealQuantity("0")).toBeNull();
    expect(mealQuantity("01")).toBeNull();
    expect(mealQuantity("100")).toBeNull();
    expect(mealQuantity("1.5")).toBeNull();
  });
});

describe("mealItemRef", () => {
  test("parses saved foods and portions", () => {
    expect(mealItemRef("food:42")).toEqual({ kind: "food", id: 42 });
    expect(mealItemRef("portion:550e8400-e29b-41d4-a716-446655440000")).toEqual(
      {
        kind: "portion",
        id: "550e8400-e29b-41d4-a716-446655440000",
      },
    );
  });

  test("rejects malformed references", () => {
    expect(mealItemRef("food:0")).toBeNull();
    expect(mealItemRef("food:01")).toBeNull();
    expect(mealItemRef("portion:not-a-uuid")).toBeNull();
    expect(mealItemRef("42")).toBeNull();
  });
});

describe("mealId", () => {
  test("accepts a UUID and lowercases it", () => {
    expect(mealId("550E8400-E29B-41D4-A716-446655440000")).toBe(
      "550e8400-e29b-41d4-a716-446655440000",
    );
  });
});
