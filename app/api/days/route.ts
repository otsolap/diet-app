import { redirectTo, requireFormUser } from "@/src/lib/http";
import {
  addDayPlanMeal,
  createDayPlan,
  dayPlanId,
  dayPlanName,
  daySlot,
  removeDayPlan,
  removeDayPlanMeal,
  renameDayPlan,
} from "@/src/lib/day-plans";
import { mealId } from "@/src/lib/meals";

export async function POST(request: Request) {
  const gate = await requireFormUser(request);
  if (!gate.ok) {
    return gate.response;
  }

  const { user, field } = gate;
  const intent = field("intent");
  const id = dayPlanId(field("dayId"));

  if (intent === "create") {
    const name = dayPlanName(field("name"));
    if (!name) {
      return redirectTo(request, "/days");
    }

    const created = await createDayPlan(user.id, name);
    return redirectTo(request, `/days/${created}`);
  }

  if (!id) {
    return redirectTo(request, "/days");
  }

  const back = `/days/${id}`;

  if (intent === "rename") {
    const name = dayPlanName(field("name"));
    if (name) {
      await renameDayPlan(user.id, id, name);
    }

    return redirectTo(request, back);
  }

  if (intent === "delete") {
    await removeDayPlan(user.id, id);
    return redirectTo(request, "/days");
  }

  if (intent === "add") {
    const slot = daySlot(field("slot"));
    const meal = mealId(field("mealId"));
    if (slot && meal) {
      await addDayPlanMeal(user.id, id, slot, meal);
    }

    return redirectTo(request, back);
  }

  if (intent === "remove-item") {
    const itemId = dayPlanId(field("itemId"));
    if (itemId) {
      await removeDayPlanMeal(user.id, id, itemId);
    }

    return redirectTo(request, back);
  }

  return redirectTo(request, back);
}
