import { describe, expect, test } from "vitest";
import { portionGrams, portionId, portionName } from "@/src/lib/portions";

describe("portionName", () => {
  test("trims and collapses whitespace", () => {
    expect(portionName("  Small   bowl ")).toBe("Small bowl");
  });

  test("rejects empty or oversized names", () => {
    expect(portionName("")).toBeNull();
    expect(portionName("a".repeat(81))).toBeNull();
  });
});

describe("portionGrams", () => {
  test("accepts comma decimals and positive gram amounts", () => {
    expect(portionGrams("150")).toBe(150);
    expect(portionGrams("12,5")).toBe(12.5);
    expect(portionGrams("0.25")).toBe(0.25);
    expect(portionGrams("6.75")).toBe(6.75);
    expect(portionGrams("0.05")).toBe(0.05);
  });

  test("rejects zero, negative, and oversized values", () => {
    expect(portionGrams("0")).toBeNull();
    expect(portionGrams("-1")).toBeNull();
    expect(portionGrams("10000")).toBeNull();
    expect(portionGrams("1.234")).toBeNull();
  });
});

describe("portionId", () => {
  test("rejects values that are not UUIDs", () => {
    expect(portionId("abc")).toBeNull();
  });
});
