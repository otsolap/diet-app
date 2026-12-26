import { beforeEach, describe, expect, test, vi } from "vitest";
import { goalCompare, listDayPlans } from "@/src/lib/day-plans";
import { query } from "@/src/lib/db";
import {
  addDays,
  addMonths,
  calendarHref,
  copyCalendarDay,
  datesInRange,
  getCalendarDay,
  getCalendarMonth,
  getCalendarWeek,
  MAX_REPEAT_DAYS,
  monthEnd,
  monthGridDates,
  monthLabel,
  monthStart,
  parseCalendarDate,
  parseCalendarView,
  parseDateList,
  repeatCalendarDay,
  repeatRangeDayCount,
  repeatRangeTooLong,
  sumPlaced,
  todayDate,
  uniqueDates,
  weekDates,
  weekGoal,
  weekStart,
  type CalendarDay,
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

function day(date: string, plan: CalendarDay["plan"] = null): CalendarDay {
  return {
    date,
    weekday: "Monday",
    label: date,
    dayNumber: String(Number(date.slice(8))),
    plan,
  };
}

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

describe("parseCalendarView and calendarHref", () => {
  test("accepts day, week, and month and defaults to week", () => {
    expect(parseCalendarView("day")).toBe("day");
    expect(parseCalendarView("week")).toBe("week");
    expect(parseCalendarView("month")).toBe("month");
    expect(parseCalendarView("")).toBe("week");
    expect(parseCalendarView("agenda")).toBe("week");
  });

  test("builds week, day, and month calendar links", () => {
    expect(calendarHref("week", "2026-12-26")).toBe(
      "/calendar?week=2026-12-21",
    );
    expect(calendarHref("day", "2026-12-26")).toBe(
      "/calendar?view=day&date=2026-12-26",
    );
    expect(calendarHref("month", "2026-12-26")).toBe(
      "/calendar?view=month&date=2026-12-26",
    );
  });
});

describe("month helpers", () => {
  test("finds the month start, end, and label", () => {
    expect(monthStart("2026-12-26")).toBe("2026-12-01");
    expect(monthEnd("2026-12-26")).toBe("2026-12-31");
    expect(monthEnd("2024-02-10")).toBe("2024-02-29");
    expect(monthLabel("2026-12-26")).toBe("December 2026");
  });

  test("moves to the previous and next month", () => {
    expect(addMonths("2026-12-26", -1)).toBe("2026-11-01");
    expect(addMonths("2026-12-26", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-01");
  });

  test("builds a Monday-start grid that covers the whole month", () => {
    const dates = monthGridDates("2026-12-26");

    expect(dates[0]).toBe("2026-11-30");
    expect(dates.at(-1)).toBe("2027-01-03");
    expect(dates).toHaveLength(35);
    expect(dates).toContain("2026-12-01");
    expect(dates).toContain("2026-12-31");
  });
});

describe("sumPlaced", () => {
  test("sums only placed days and leaves empty dates out of the total", () => {
    expect(
      sumPlaced([
        day("2026-12-21", weekdayPlan),
        day("2026-12-22"),
        day("2026-12-26", weekendPlan),
      ]),
    ).toEqual({ placed: 2, kcal: 300 });
  });

  test("returns no energy total when a placed day has no calories", () => {
    expect(
      sumPlaced([
        day("2026-12-21", weekdayPlan),
        day("2026-12-26", { ...weekendPlan, kcal: null }),
      ]),
    ).toEqual({ placed: 2, kcal: null });
  });

  test("returns an empty total when no day plans are placed", () => {
    expect(sumPlaced([day("2026-12-21"), day("2026-12-22")])).toEqual({
      placed: 0,
      kcal: null,
    });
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
    expect(week.days.map((item) => item.plan?.name ?? null)).toEqual([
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

describe("getCalendarDay and getCalendarMonth", () => {
  beforeEach(() => {
    vi.mocked(listDayPlans).mockReset();
    vi.mocked(query).mockReset();
  });

  test("returns one date and its placed plan", async () => {
    vi.mocked(listDayPlans).mockResolvedValue([weekdayPlan]);
    vi.mocked(query).mockResolvedValue({
      rows: [{ date: "2026-12-21", day_plan_id: weekdayPlan.id }],
    } as never);

    const calendarDay = await getCalendarDay("user-1", "2026-12-21");

    expect(calendarDay.date).toBe("2026-12-21");
    expect(calendarDay.weekday).toBe("Monday");
    expect(calendarDay.dayNumber).toBe("21");
    expect(calendarDay.plan?.name).toBe("Weekday");
    expect(calendarDay.plan?.kcal).toBe(100);
  });

  test("returns an empty day when no plan is placed", async () => {
    vi.mocked(listDayPlans).mockResolvedValue([weekdayPlan]);
    vi.mocked(query).mockResolvedValue({ rows: [] } as never);

    const calendarDay = await getCalendarDay("user-1", "2026-12-22");

    expect(calendarDay.date).toBe("2026-12-22");
    expect(calendarDay.plan).toBeNull();
  });

  test("builds a month grid with placed plans and outside dates", async () => {
    vi.mocked(listDayPlans).mockResolvedValue([weekdayPlan, weekendPlan]);
    vi.mocked(query).mockResolvedValue({
      rows: [
        { date: "2026-12-21", day_plan_id: weekdayPlan.id },
        { date: "2026-12-26", day_plan_id: weekendPlan.id },
      ],
    } as never);

    const month = await getCalendarMonth("user-1", "2026-12-26");
    const monday = month.days.find((item) => item.date === "2026-12-21");
    const saturday = month.days.find((item) => item.date === "2026-12-26");
    const outside = month.days.find((item) => item.date === "2026-11-30");

    expect(month.start).toBe("2026-12-01");
    expect(month.label).toBe("December 2026");
    expect(month.previous).toBe("2026-11-01");
    expect(month.next).toBe("2027-01-01");
    expect(month.days).toHaveLength(35);
    expect(monday?.plan?.name).toBe("Weekday");
    expect(saturday?.plan?.name).toBe("Weekend");
    expect(outside?.inMonth).toBe(false);
    expect(monday?.inMonth).toBe(true);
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

describe("datesInRange", () => {
  test("returns an inclusive range in calendar order", () => {
    expect(datesInRange("2026-12-23", "2026-12-25")).toEqual([
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
    ]);
  });

  test("includes both ends when the range is a single day", () => {
    expect(datesInRange("2026-12-21", "2026-12-21")).toEqual(["2026-12-21"]);
  });

  test("orders a reversed range from the earlier date", () => {
    expect(datesInRange("2026-12-25", "2026-12-23")).toEqual([
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
    ]);
  });

  test("returns no dates when either end is invalid", () => {
    expect(datesInRange("2026-12-23", "not-a-date")).toEqual([]);
    expect(datesInRange("2026-02-30", "2026-03-01")).toEqual([]);
  });

  test("returns no dates when the range is longer than the repeat limit", () => {
    expect(datesInRange("2026-01-01", "2027-01-02")).toEqual([]);
    expect(datesInRange("2026-01-01", "2027-01-01")).toHaveLength(
      MAX_REPEAT_DAYS,
    );
  });
});

describe("repeatRangeDayCount and repeatRangeTooLong", () => {
  test("counts an inclusive range, including a reversed range", () => {
    expect(repeatRangeDayCount("2026-12-23", "2026-12-25")).toBe(3);
    expect(repeatRangeDayCount("2026-12-25", "2026-12-23")).toBe(3);
    expect(repeatRangeDayCount("2026-01-01", "2027-01-01")).toBe(
      MAX_REPEAT_DAYS,
    );
  });

  test("rejects a range longer than 366 days", () => {
    expect(repeatRangeDayCount("2026-01-01", "2027-01-02")).toBe(367);
    expect(repeatRangeTooLong("2026-01-01", "2027-01-02")).toBe(true);
    expect(repeatRangeTooLong("2026-01-01", "2027-01-01")).toBe(false);
  });

  test("returns no count when either end is invalid", () => {
    expect(repeatRangeDayCount("2026-01-01", "not-a-date")).toBeNull();
    expect(repeatRangeTooLong("2026-02-30", "2026-03-01")).toBe(false);
  });
});

describe("parseDateList and uniqueDates", () => {
  test("parses extra dates and drops duplicates and invalid values", () => {
    expect(
      parseDateList("2026-12-28, 2026-12-30; 2026-12-28 2026-02-30 nope"),
    ).toEqual(["2026-12-28", "2026-12-30"]);
  });

  test("keeps the first valid date when combining range and extra dates", () => {
    expect(
      uniqueDates([
        "2026-12-23",
        "2026-12-24",
        "2026-12-23",
        "bad",
        "2026-12-28",
      ]),
    ).toEqual(["2026-12-23", "2026-12-24", "2026-12-28"]);
  });

  test("counts a 366-day range plus an extra date as over the limit", () => {
    const targets = uniqueDates([
      ...datesInRange("2026-01-01", "2027-01-01"),
      ...parseDateList("2027-01-02"),
    ]);

    expect(targets).toHaveLength(MAX_REPEAT_DAYS + 1);
  });
});

function mockCalendarWrites(options: {
  sourcePlanId?: string | null;
  planExists?: boolean;
}) {
  const inserts: { date: string; dayPlanId: string }[] = [];

  vi.mocked(query).mockImplementation(async (sql, values) => {
    const text = String(sql);
    const params = (values ?? []) as string[];

    if (
      text.includes("SELECT day_plan_id") &&
      text.includes("FROM calendar_day")
    ) {
      return {
        rows: options.sourcePlanId
          ? [{ day_plan_id: options.sourcePlanId }]
          : [],
      } as never;
    }

    if (text.includes("FROM day_plan WHERE id")) {
      return {
        rows: options.planExists === false ? [] : [{ found: 1 }],
      } as never;
    }

    if (text.includes("INSERT INTO calendar_day")) {
      inserts.push({ date: params[1], dayPlanId: params[2] });
      return { rows: [] } as never;
    }

    return { rows: [] } as never;
  });

  return inserts;
}

describe("copyCalendarDay and repeatCalendarDay", () => {
  beforeEach(() => {
    vi.mocked(query).mockReset();
  });

  test("copies a placed day onto another date", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: weekdayPlan.id });

    await expect(
      copyCalendarDay("user-1", "2026-12-21", "2026-12-22"),
    ).resolves.toBe(true);
    expect(inserts).toEqual([
      { date: "2026-12-22", dayPlanId: weekdayPlan.id },
    ]);
  });

  test("overwrites a target date with the copied plan", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: weekdayPlan.id });

    await expect(
      copyCalendarDay("user-1", "2026-12-21", "2026-12-26"),
    ).resolves.toBe(true);
    expect(inserts).toEqual([
      { date: "2026-12-26", dayPlanId: weekdayPlan.id },
    ]);
    expect(vi.mocked(query).mock.calls.at(-1)?.[0]).toContain(
      "ON CONFLICT (user_id, date) DO UPDATE",
    );
  });

  test("does not copy when the source date has no placed plan", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: null });

    await expect(
      copyCalendarDay("user-1", "2026-12-22", "2026-12-23"),
    ).resolves.toBe(false);
    expect(inserts).toEqual([]);
  });

  test("repeats a placed day across an inclusive range", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: weekdayPlan.id });

    await expect(
      repeatCalendarDay(
        "user-1",
        "2026-12-21",
        datesInRange("2026-12-23", "2026-12-25"),
      ),
    ).resolves.toBe(true);
    expect(inserts.map((item) => item.date)).toEqual([
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
    ]);
    expect(inserts.every((item) => item.dayPlanId === weekdayPlan.id)).toBe(
      true,
    );
  });

  test("repeats a placed day onto extra dates", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: weekdayPlan.id });

    await expect(
      repeatCalendarDay(
        "user-1",
        "2026-12-21",
        parseDateList("2026-12-27, 2026-12-28"),
      ),
    ).resolves.toBe(true);
    expect(inserts.map((item) => item.date)).toEqual([
      "2026-12-27",
      "2026-12-28",
    ]);
  });

  test("repeats onto range dates and extra dates together", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: weekdayPlan.id });
    const targets = [
      ...datesInRange("2026-12-23", "2026-12-24"),
      ...parseDateList("2026-12-24, 2026-12-28"),
    ];

    await expect(
      repeatCalendarDay("user-1", "2026-12-21", targets),
    ).resolves.toBe(true);
    expect(inserts.map((item) => item.date)).toEqual([
      "2026-12-23",
      "2026-12-24",
      "2026-12-28",
    ]);
  });

  test("does not repeat when the source date has no placed plan", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: null });

    await expect(
      repeatCalendarDay("user-1", "2026-12-22", ["2026-12-23"]),
    ).resolves.toBe(false);
    expect(inserts).toEqual([]);
  });

  test("does not write when unique targets exceed the repeat limit", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: weekdayPlan.id });
    const dates = Array.from({ length: MAX_REPEAT_DAYS + 1 }, (_, index) =>
      addDays("2026-01-01", index),
    );

    await expect(
      repeatCalendarDay("user-1", "2026-12-21", dates),
    ).resolves.toBe(false);
    expect(inserts).toEqual([]);
  });

  test("does not copy when the target date is invalid", async () => {
    const inserts = mockCalendarWrites({ sourcePlanId: weekdayPlan.id });

    await expect(
      copyCalendarDay("user-1", "2026-12-21", "not-a-date"),
    ).resolves.toBe(false);
    expect(inserts).toEqual([]);
  });
});
