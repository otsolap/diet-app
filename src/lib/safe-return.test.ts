import { describe, expect, test } from "vitest";
import { safeReturn } from "@/src/lib/safe-return";

describe("safeReturn", () => {
  test("allows ingredient and saved-ingredient paths", () => {
    expect(safeReturn("/ingredients")).toBe("/ingredients");
    expect(safeReturn("/ingredients/12?q=oat")).toBe("/ingredients/12?q=oat");
    expect(safeReturn("/saved-ingredients")).toBe("/saved-ingredients");
  });

  test("rejects open redirects and unrelated paths", () => {
    expect(safeReturn("https://evil.example")).toBeNull();
    expect(safeReturn("//evil.example")).toBeNull();
    expect(safeReturn("/ingredients/../login")).toBeNull();
    expect(safeReturn("/meals")).toBeNull();
    expect(safeReturn("\\ingredients")).toBeNull();
  });
});
