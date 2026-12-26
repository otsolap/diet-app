import {
  assignCalendarDay,
  calendarHref,
  clearCalendarDay,
  copyCalendarDay,
  datesInRange,
  parseCalendarDate,
  parseCalendarView,
  parseDateList,
  repeatCalendarDay,
  weekStart,
} from "@/src/lib/calendar";
import { dayPlanId } from "@/src/lib/day-plans";
import { redirectTo, requireFormUser } from "@/src/lib/http";

function calendarPath(week: string, viewValue: string, date: string | null) {
  const view = parseCalendarView(viewValue);
  const focus = date ?? weekStart(week);
  return calendarHref(view, focus);
}

export async function POST(request: Request) {
  const gate = await requireFormUser(request);
  if (!gate.ok) {
    return gate.response;
  }

  const { user, field } = gate;
  const date = parseCalendarDate(field("date"));
  const week = parseCalendarDate(field("week")) ?? date;
  const back = week ? calendarPath(week, field("view"), date) : "/calendar";

  if (!date) {
    return redirectTo(request, back);
  }

  const intent = field("intent");
  if (intent === "assign") {
    const planId = dayPlanId(field("dayPlanId"));
    if (planId) {
      await assignCalendarDay(user.id, date, planId);
    }

    return redirectTo(request, back);
  }

  if (intent === "clear") {
    await clearCalendarDay(user.id, date);
    return redirectTo(request, back);
  }

  if (intent === "copy") {
    const target = parseCalendarDate(field("targetDate"));
    if (target) {
      await copyCalendarDay(user.id, date, target);
    }

    return redirectTo(request, back);
  }

  if (intent === "repeat") {
    const from = parseCalendarDate(field("from"));
    const to = parseCalendarDate(field("to"));
    const range = from && to ? datesInRange(from, to) : [];
    const extra = parseDateList(field("dates"));
    await repeatCalendarDay(user.id, date, [...range, ...extra]);
    return redirectTo(request, back);
  }

  return redirectTo(request, back);
}
