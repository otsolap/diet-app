import { expect, test } from "vitest";
import { formatKcal } from "@/src/lib/format";

test("formats kilocalories and missing energy", () => {
  expect(formatKcal(null)).toBe("No energy value");
  expect(formatKcal(1234)).toBe("1,234 kcal");
  expect(formatKcal(0)).toBe("0 kcal");
});
