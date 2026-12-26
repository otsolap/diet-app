import { query } from "@/src/lib/db";
import { listDayPlans, type DayPlanSummary } from "@/src/lib/day-plans";

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export type CalendarDate = string;

export type CalendarDay = {
  date: CalendarDate;
  weekday: (typeof WEEKDAYS)[number];
  label: string;
  plan: DayPlanSummary | null;
};

export type CalendarWeek = {
  start: CalendarDate;
  end: CalendarDate;
  previous: CalendarDate;
  next: CalendarDate;
  days: CalendarDay[];
  placed: number;
  kcal: number | null;
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function utcDate(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDate(date: Date): CalendarDate {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function parseCalendarDate(value: string): CalendarDate | null {
  const match = DATE.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = utcDate(year, month, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return formatDate(date);
}

export function todayDate(now = new Date()): CalendarDate {
  return formatDate(
    utcDate(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()),
  );
}

export function addDays(value: CalendarDate, days: number): CalendarDate {
  const parsed = parseCalendarDate(value);
  if (!parsed) {
    return value;
  }

  const [year, month, day] = parsed.split("-").map(Number);
  const date = utcDate(year, month, day);
  date.setUTCDate(date.getUTCDate() + days);
  return formatDate(date);
}

export function weekStart(value: CalendarDate): CalendarDate {
  const parsed = parseCalendarDate(value) ?? todayDate();
  const [year, month, day] = parsed.split("-").map(Number);
  const date = utcDate(year, month, day);
  const weekday = date.getUTCDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  date.setUTCDate(date.getUTCDate() + offset);
  return formatDate(date);
}

export function weekDates(start: CalendarDate) {
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

function weekdayLabel(value: CalendarDate) {
  const [year, month, day] = value.split("-").map(Number);
  const date = utcDate(year, month, day);
  const weekday = date.getUTCDay();
  return WEEKDAYS[weekday === 0 ? 6 : weekday - 1];
}

function dateLabel(value: CalendarDate) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(utcDate(year, month, day));
}

function sumPlaced(days: CalendarDay[]) {
  const placed = days.filter((day) => day.plan);
  if (placed.length === 0) {
    return { placed: 0, kcal: null };
  }

  let total = 0;
  for (const day of placed) {
    if (day.plan?.kcal === null || day.plan?.kcal === undefined) {
      return { placed: placed.length, kcal: null };
    }

    total += day.plan.kcal;
  }

  return { placed: placed.length, kcal: total };
}

export async function getCalendarWeek(userId: string, week: CalendarDate) {
  const start = weekStart(week);
  const dates = weekDates(start);
  const end = dates[6] ?? start;
  const [plans, placements] = await Promise.all([
    listDayPlans(userId),
    query<{ date: string; day_plan_id: string }>(
      `SELECT date::text AS date, day_plan_id
       FROM calendar_day
       WHERE user_id = $1 AND date >= $2 AND date <= $3`,
      [userId, start, end],
    ),
  ]);
  const byId = new Map(plans.map((plan) => [plan.id, plan]));
  const byDate = new Map(
    placements.rows.map((row) => [row.date, byId.get(row.day_plan_id) ?? null]),
  );
  const days: CalendarDay[] = dates.map((date) => ({
    date,
    weekday: weekdayLabel(date),
    label: dateLabel(date),
    plan: byDate.get(date) ?? null,
  }));
  const totals = sumPlaced(days);

  return {
    start,
    end,
    previous: addDays(start, -7),
    next: addDays(start, 7),
    days,
    placed: totals.placed,
    kcal: totals.kcal,
  } satisfies CalendarWeek;
}

export async function assignCalendarDay(
  userId: string,
  date: CalendarDate,
  dayPlanId: string,
) {
  const plan = await query(
    "SELECT 1 AS found FROM day_plan WHERE id = $1 AND user_id = $2",
    [dayPlanId, userId],
  );
  if (!plan.rows[0]) {
    return false;
  }

  await query(
    `INSERT INTO calendar_day (user_id, date, day_plan_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, date) DO UPDATE
     SET day_plan_id = EXCLUDED.day_plan_id`,
    [userId, date, dayPlanId],
  );
  return true;
}

export async function clearCalendarDay(userId: string, date: CalendarDate) {
  await query("DELETE FROM calendar_day WHERE user_id = $1 AND date = $2", [
    userId,
    date,
  ]);
}

export function weekGoal(dailyGoal: number, placed: number) {
  return dailyGoal * placed;
}
