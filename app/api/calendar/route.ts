import {
  assignCalendarDay,
  clearCalendarDay,
  parseCalendarDate,
  weekStart,
} from "@/src/lib/calendar";
import { dayPlanId } from "@/src/lib/day-plans";
import { redirectTo, requireFormUser } from "@/src/lib/http";

function calendarPath(week: string) {
  return `/calendar?week=${weekStart(week)}`;
}

export async function POST(request: Request) {
  const gate = await requireFormUser(request);
  if (!gate.ok) {
    return gate.response;
  }

  const { user, field } = gate;
  const date = parseCalendarDate(field("date"));
  const week = parseCalendarDate(field("week")) ?? date;
  const back = week ? calendarPath(week) : "/calendar";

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

  return redirectTo(request, back);
}
