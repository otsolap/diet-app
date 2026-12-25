import { describe, expect, test } from "vitest";
import {
  amountLabel,
  gramsInput,
  gramsLabel,
  kcalFromKj,
  shareLabel,
} from "@/src/lib/nutrition";

describe("kcalFromKj", () => {
  test("converts Fineli kilojoules to rounded kilocalories", () => {
    expect(kcalFromKj("4184")).toBe(1000);
    expect(kcalFromKj("4.184")).toBe(1);
  });

  test("returns null for missing or invalid values", () => {
    expect(kcalFromKj(null)).toBeNull();
    expect(kcalFromKj("kcal")).toBeNull();
  });
});

describe("shareLabel", () => {
  test("returns the rounded energy share", () => {
    expect(shareLabel(10, 9, 200)).toBe("45%");
  });

  test("returns null when energy is missing or not positive", () => {
    expect(shareLabel(10, 9, null)).toBeNull();
    expect(shareLabel(10, 9, 0)).toBeNull();
    expect(shareLabel(10, 9, -1)).toBeNull();
  });
});

describe("amount and gram labels", () => {
  test("formats nutrient amounts and gram values", () => {
    expect(amountLabel(12.34)).toBe("12.3 g");
    expect(gramsLabel(12.345)).toBe("12.35 g");
    expect(gramsInput(12.345)).toBe("12.35");
  });
});
