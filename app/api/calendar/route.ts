import {
  assignCalendarDay,
  calendarHref,
  clearCalendarDay,
  copyCalendarDay,
  datesInRange,
  MAX_REPEAT_DAYS,
  parseCalendarDate,
  parseCalendarView,
  parseDateList,
  repeatCalendarDay,
  repeatRangeTooLong,
  uniqueDates,
  weekStart,
} from "@/src/lib/calendar";
import { dayPlanId } from "@/src/lib/day-plans";
import { redirectTo, requireFormUser } from "@/src/lib/http";

function calendarPath(week: string, viewValue: string, date: string | null) {
  const view = parseCalendarView(viewValue);
  const focus = date ?? weekStart(week);
  return calendarHref(view, focus);
}

function calendarErrorPath(back: string, error: string) {
  const join = back.includes("?") ? "&" : "?";
  return `${back}${join}error=${error}`;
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
    if (!target) {
      return redirectTo(request, calendarErrorPath(back, "copy"));
    }

    const copied = await copyCalendarDay(user.id, date, target);
    if (!copied) {
      return redirectTo(request, calendarErrorPath(back, "copy"));
    }

    return redirectTo(request, back);
  }

  if (intent === "repeat") {
    const from = parseCalendarDate(field("from"));
    const to = parseCalendarDate(field("to"));
    if (from && to && repeatRangeTooLong(from, to)) {
      return redirectTo(request, calendarErrorPath(back, "repeat-limit"));
    }

    const range = from && to ? datesInRange(from, to) : [];
    const extra = parseDateList(field("dates"));
    const targets = uniqueDates([...range, ...extra]);
    if (targets.length === 0) {
      return redirectTo(request, calendarErrorPath(back, "repeat"));
    }

    if (targets.length > MAX_REPEAT_DAYS) {
      return redirectTo(request, calendarErrorPath(back, "repeat-limit"));
    }

    const repeated = await repeatCalendarDay(user.id, date, targets);
    if (!repeated) {
      return redirectTo(request, calendarErrorPath(back, "repeat"));
    }

    return redirectTo(request, back);
  }

  return redirectTo(request, back);
}
