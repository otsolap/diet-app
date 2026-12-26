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
  dayNumber: string;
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

export const CALENDAR_VIEWS = ["day", "week", "month"] as const;

export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export type CalendarMonthDay = CalendarDay & {
  inMonth: boolean;
};

export type CalendarMonth = {
  start: CalendarDate;
  label: string;
  previous: CalendarDate;
  next: CalendarDate;
  days: CalendarMonthDay[];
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

export function parseCalendarView(value: string): CalendarView {
  return CALENDAR_VIEWS.includes(value as CalendarView)
    ? (value as CalendarView)
    : "week";
}

export function monthStart(value: CalendarDate): CalendarDate {
  const parsed = parseCalendarDate(value) ?? todayDate();
  return `${parsed.slice(0, 8)}01`;
}

export function addMonths(value: CalendarDate, months: number): CalendarDate {
  const start = monthStart(value);
  const [year, month] = start.split("-").map(Number);
  const date = utcDate(year, month + months, 1);
  return formatDate(date);
}

export function monthEnd(value: CalendarDate): CalendarDate {
  return addDays(addMonths(value, 1), -1);
}

export function monthGridDates(value: CalendarDate) {
  const start = weekStart(monthStart(value));
  const end = addDays(weekStart(monthEnd(value)), 6);
  const dates: CalendarDate[] = [];
  let cursor = start;

  while (cursor <= end) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }

  return dates;
}

export function monthLabel(value: CalendarDate) {
  const start = monthStart(value);
  const [year, month] = start.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate(year, month, 1));
}

export function calendarHref(view: CalendarView, date: CalendarDate): string {
  if (view === "week") {
    return `/calendar?week=${weekStart(date)}`;
  }

  return `/calendar?view=${view}&date=${date}`;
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

function dayNumber(value: CalendarDate) {
  return String(Number(value.slice(8)));
}

export function sumPlaced(days: CalendarDay[]) {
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

async function plansByDate(
  userId: string,
  start: CalendarDate,
  end: CalendarDate,
) {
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

  return new Map(
    placements.rows.map((row) => [row.date, byId.get(row.day_plan_id) ?? null]),
  );
}

function calendarDay(
  date: CalendarDate,
  plan: DayPlanSummary | null,
): CalendarDay {
  return {
    date,
    weekday: weekdayLabel(date),
    label: dateLabel(date),
    dayNumber: dayNumber(date),
    plan,
  };
}

export async function getCalendarDay(userId: string, date: CalendarDate) {
  const parsed = parseCalendarDate(date) ?? todayDate();
  const byDate = await plansByDate(userId, parsed, parsed);
  return calendarDay(parsed, byDate.get(parsed) ?? null);
}

export async function getCalendarMonth(userId: string, date: CalendarDate) {
  const start = monthStart(date);
  const dates = monthGridDates(start);
  const gridStart = dates[0] ?? start;
  const gridEnd = dates[dates.length - 1] ?? start;
  const byDate = await plansByDate(userId, gridStart, gridEnd);
  const month = start.slice(0, 7);

  return {
    start,
    label: monthLabel(start),
    previous: addMonths(start, -1),
    next: addMonths(start, 1),
    days: dates.map((gridDate) => ({
      ...calendarDay(gridDate, byDate.get(gridDate) ?? null),
      inMonth: gridDate.startsWith(month),
    })),
  } satisfies CalendarMonth;
}

export async function getCalendarWeek(userId: string, week: CalendarDate) {
  const start = weekStart(week);
  const dates = weekDates(start);
  const end = dates[6] ?? start;
  const byDate = await plansByDate(userId, start, end);
  const days: CalendarDay[] = dates.map((date) =>
    calendarDay(date, byDate.get(date) ?? null),
  );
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

export const MAX_REPEAT_DAYS = 366;

export function datesInRange(from: CalendarDate, to: CalendarDate) {
  const start = parseCalendarDate(from);
  const end = parseCalendarDate(to);
  if (!start || !end) {
    return [];
  }

  const first = start <= end ? start : end;
  const last = start <= end ? end : start;
  const dates: CalendarDate[] = [];
  let cursor = first;

  while (cursor <= last) {
    dates.push(cursor);
    if (dates.length > MAX_REPEAT_DAYS) {
      return [];
    }
    cursor = addDays(cursor, 1);
  }

  return dates;
}

export function repeatRangeDayCount(from: CalendarDate, to: CalendarDate) {
  const start = parseCalendarDate(from);
  const end = parseCalendarDate(to);
  if (!start || !end) {
    return null;
  }

  const first = start <= end ? start : end;
  const last = start <= end ? end : start;
  const [firstYear, firstMonth, firstDay] = first.split("-").map(Number);
  const [lastYear, lastMonth, lastDay] = last.split("-").map(Number);
  const startMs = utcDate(firstYear, firstMonth, firstDay).getTime();
  const endMs = utcDate(lastYear, lastMonth, lastDay).getTime();
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

export function repeatRangeTooLong(from: CalendarDate, to: CalendarDate) {
  const count = repeatRangeDayCount(from, to);
  return count !== null && count > MAX_REPEAT_DAYS;
}

export function parseDateList(value: string) {
  const dates: CalendarDate[] = [];
  const seen = new Set<CalendarDate>();

  for (const part of value.split(/[\s,;]+/)) {
    const parsed = parseCalendarDate(part);
    if (parsed && !seen.has(parsed)) {
      seen.add(parsed);
      dates.push(parsed);
    }
  }

  return dates;
}

export function uniqueDates(dates: CalendarDate[]) {
  const unique: CalendarDate[] = [];
  const seen = new Set<CalendarDate>();

  for (const date of dates) {
    const parsed = parseCalendarDate(date);
    if (parsed && !seen.has(parsed)) {
      seen.add(parsed);
      unique.push(parsed);
    }
  }

  return unique;
}

async function placedDayPlanId(userId: string, date: CalendarDate) {
  const parsed = parseCalendarDate(date);
  if (!parsed) {
    return null;
  }

  const placed = await query<{ day_plan_id: string }>(
    `SELECT day_plan_id
     FROM calendar_day
     WHERE user_id = $1 AND date = $2`,
    [userId, parsed],
  );

  return placed.rows[0]?.day_plan_id ?? null;
}

export async function copyCalendarDay(
  userId: string,
  source: CalendarDate,
  target: CalendarDate,
) {
  const planId = await placedDayPlanId(userId, source);
  const targetDate = parseCalendarDate(target);
  if (!planId || !targetDate) {
    return false;
  }

  return assignCalendarDay(userId, targetDate, planId);
}

export async function repeatCalendarDay(
  userId: string,
  source: CalendarDate,
  dates: CalendarDate[],
) {
  const planId = await placedDayPlanId(userId, source);
  const targets = uniqueDates(dates);
  if (!planId || targets.length === 0 || targets.length > MAX_REPEAT_DAYS) {
    return false;
  }

  for (const date of targets) {
    const assigned = await assignCalendarDay(userId, date, planId);
    if (!assigned) {
      return false;
    }
  }

  return true;
}
