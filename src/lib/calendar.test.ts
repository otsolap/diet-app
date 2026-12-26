import { beforeEach, describe, expect, test, vi } from "vitest";
import { goalCompare, listDayPlans } from "@/src/lib/day-plans";
import { query } from "@/src/lib/db";
import {
  addDays,
  getCalendarWeek,
  parseCalendarDate,
  todayDate,
  weekDates,
  weekGoal,
  weekStart,
} from "@/src/lib/calendar";

vi.mock("@/src/lib/db", () => ({
  query: vi.fn(),
}));

vi.mock("@/src/lib/day-plans", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/src/lib/day-plans")>();
  return {
    ...actual,
    listDayPlans: vi.fn(),
  };
});

const weekdayPlan = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Weekday",
  meals: 1,
  kcal: 100,
};

const weekendPlan = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Weekend",
  meals: 2,
  kcal: 200,
};

describe("parseCalendarDate", () => {
  test("accepts real calendar dates", () => {
    expect(parseCalendarDate("2026-12-26")).toBe("2026-12-26");
    expect(parseCalendarDate("2024-02-29")).toBe("2024-02-29");
  });

  test("rejects malformed or impossible dates", () => {
    expect(parseCalendarDate("2026-12-26T00:00:00Z")).toBeNull();
    expect(parseCalendarDate("26-12-2026")).toBeNull();
    expect(parseCalendarDate("2026-02-30")).toBeNull();
    expect(parseCalendarDate("2026-13-01")).toBeNull();
  });
});

describe("todayDate", () => {
  test("formats the UTC calendar date", () => {
    expect(todayDate(new Date("2026-12-26T22:15:00Z"))).toBe("2026-12-26");
  });
});

describe("weekStart and weekDates", () => {
  test("starts the week on Monday and ends on Sunday", () => {
    expect(weekStart("2026-12-21")).toBe("2026-12-21");
    expect(weekStart("2026-12-26")).toBe("2026-12-21");
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(weekDates("2026-12-21")).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
  });

  test("moves across month bounds for previous and next weeks", () => {
    expect(addDays("2026-12-21", -7)).toBe("2026-12-14");
    expect(addDays("2026-12-21", 7)).toBe("2026-12-28");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });
});

describe("getCalendarWeek placed-day totals", () => {
  beforeEach(() => {
    vi.mocked(listDayPlans).mockReset();
    vi.mocked(query).mockReset();
  });

  test("sums only placed days and leaves empty dates out of the total", async () => {
    vi.mocked(listDayPlans).mockResolvedValue([weekdayPlan, weekendPlan]);
    vi.mocked(query).mockResolvedValue({
      rows: [
        { date: "2026-12-21", day_plan_id: weekdayPlan.id },
        { date: "2026-12-26", day_plan_id: weekendPlan.id },
      ],
    } as never);

    const week = await getCalendarWeek("user-1", "2026-12-26");

    expect(week.start).toBe("2026-12-21");
    expect(week.end).toBe("2026-12-27");
    expect(week.previous).toBe("2026-12-14");
    expect(week.next).toBe("2026-12-28");
    expect(week.placed).toBe(2);
    expect(week.kcal).toBe(300);
    expect(week.days.map((day) => day.plan?.name ?? null)).toEqual([
      "Weekday",
      null,
      null,
      null,
      null,
      "Weekend",
      null,
    ]);
  });

  test("returns no energy total when a placed day has no calories", async () => {
    vi.mocked(listDayPlans).mockResolvedValue([
      weekdayPlan,
      { ...weekendPlan, kcal: null },
    ]);
    vi.mocked(query).mockResolvedValue({
      rows: [
        { date: "2026-12-21", day_plan_id: weekdayPlan.id },
        { date: "2026-12-26", day_plan_id: weekendPlan.id },
      ],
    } as never);

    const week = await getCalendarWeek("user-1", "2026-12-21");

    expect(week.placed).toBe(2);
    expect(week.kcal).toBeNull();
  });

  test("returns an empty week when no day plans are placed", async () => {
    vi.mocked(listDayPlans).mockResolvedValue([weekdayPlan]);
    vi.mocked(query).mockResolvedValue({ rows: [] } as never);

    const week = await getCalendarWeek("user-1", "2026-12-21");

    expect(week.placed).toBe(0);
    expect(week.kcal).toBeNull();
  });
});

describe("weekGoal", () => {
  test("multiplies the saved daily goal by the placed-day count", () => {
    expect(weekGoal(1958, 2)).toBe(3916);
    expect(weekGoal(1958, 5)).toBe(9790);
  });

  test("compares the placed-day total with that week goal", () => {
    const placedTotal = 300;
    const goal = weekGoal(1958, 2);

    expect(goalCompare(placedTotal, goal)).toBe("under");
    expect(goalCompare(goal, goal)).toBe("on");
    expect(goalCompare(goal + 1, goal)).toBe("over");
  });
});
