import { describe, expect, test } from "vitest";
import {
  dayPlanId,
  dayPlanName,
  daySlot,
  goalCompare,
  slotLabel,
} from "@/src/lib/day-plans";

describe("dayPlanName", () => {
  test("trims and collapses whitespace", () => {
    expect(dayPlanName("  Training   day  ")).toBe("Training day");
  });

  test("rejects empty or oversized names", () => {
    expect(dayPlanName("   ")).toBeNull();
    expect(dayPlanName("a".repeat(81))).toBeNull();
  });
});

describe("daySlot", () => {
  test("accepts the four meal slots", () => {
    expect(daySlot("breakfast")).toBe("breakfast");
    expect(daySlot("lunch")).toBe("lunch");
    expect(daySlot("dinner")).toBe("dinner");
    expect(daySlot("supper")).toBe("supper");
  });

  test("rejects unknown slots", () => {
    expect(daySlot("snack")).toBeNull();
    expect(daySlot("Breakfast")).toBeNull();
  });
});

describe("slotLabel", () => {
  test("returns the display name for each slot", () => {
    expect(slotLabel("breakfast")).toBe("Breakfast");
    expect(slotLabel("lunch")).toBe("Lunch");
    expect(slotLabel("dinner")).toBe("Dinner");
    expect(slotLabel("supper")).toBe("Supper");
  });
});

describe("dayPlanId", () => {
  test("accepts a UUID and lowercases it", () => {
    expect(dayPlanId("550E8400-E29B-41D4-A716-446655440000")).toBe(
      "550e8400-e29b-41d4-a716-446655440000",
    );
  });

  test("rejects values that are not UUIDs", () => {
    expect(dayPlanId("abc")).toBeNull();
  });
});

describe("goalCompare", () => {
  test("reports under, over, and on the saved calorie goal", () => {
    expect(goalCompare(1800, 1958)).toBe("under");
    expect(goalCompare(2100, 1958)).toBe("over");
    expect(goalCompare(1958, 1958)).toBe("on");
  });

  test("returns null when the day or the goal has no energy value", () => {
    expect(goalCompare(null, 1958)).toBeNull();
    expect(goalCompare(1800, null)).toBeNull();
    expect(goalCompare(null, null)).toBeNull();
  });
});
