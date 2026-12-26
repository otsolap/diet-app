import { randomUUID } from "node:crypto";
import { query, withTransaction } from "@/src/lib/db";
import { parseUuid } from "@/src/lib/id";
import { listMeals } from "@/src/lib/meals";

export const DAY_SLOTS = ["breakfast", "lunch", "dinner", "supper"] as const;

export type DaySlot = (typeof DAY_SLOTS)[number];

export type DayMealChoice = {
  id: string;
  name: string;
  kcal: number | null;
};

export type DayPlanMeal = {
  id: string;
  mealId: string;
  name: string;
  kcal: number | null;
};

export type DayPlanSlot = {
  slot: DaySlot;
  meals: DayPlanMeal[];
  kcal: number | null;
};

export type DayPlanSummary = {
  id: string;
  name: string;
  meals: number;
  kcal: number | null;
};

export type DayPlanDetail = {
  id: string;
  name: string;
  slots: DayPlanSlot[];
  kcal: number | null;
};

const SLOT_LABELS: Record<DaySlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  supper: "Supper",
};

export function dayPlanId(value: string) {
  return parseUuid(value);
}

export function dayPlanName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 80) {
    return null;
  }

  return name;
}

export function daySlot(value: string): DaySlot | null {
  return DAY_SLOTS.includes(value as DaySlot) ? (value as DaySlot) : null;
}

export function slotLabel(slot: DaySlot) {
  return SLOT_LABELS[slot];
}

function sumKcal(values: Array<number | null>) {
  let total = 0;
  for (const value of values) {
    if (value === null) {
      return null;
    }

    total += value;
  }

  return total;
}

function slotTotal(meals: DayPlanMeal[]) {
  if (meals.length === 0) {
    return 0;
  }

  return sumKcal(meals.map((meal) => meal.kcal));
}

async function mealMap(userId: string) {
  const meals = await listMeals(userId);
  return new Map(meals.map((meal) => [meal.id, meal]));
}

export async function listDayMealChoices(userId: string) {
  const meals = await listMeals(userId);
  return meals.map((meal) => ({
    id: meal.id,
    name: meal.name,
    kcal: meal.kcal,
  }));
}

export async function listDayPlans(userId: string) {
  const plans = await query<{ id: string; name: string }>(
    `SELECT id, name
     FROM day_plan
     WHERE user_id = $1
     ORDER BY created_at DESC, name ASC`,
    [userId],
  );
  const items = await query<{ day_plan_id: string; meal_id: string }>(
    `SELECT i.day_plan_id, i.meal_id
     FROM day_plan_item i
     JOIN day_plan d ON d.id = i.day_plan_id
     WHERE d.user_id = $1`,
    [userId],
  );
  const meals = await mealMap(userId);
  const byPlan = new Map<string, string[]>();

  for (const item of items.rows) {
    const list = byPlan.get(item.day_plan_id) ?? [];
    list.push(item.meal_id);
    byPlan.set(item.day_plan_id, list);
  }

  return plans.rows.map((plan) => {
    const mealIds = byPlan.get(plan.id) ?? [];
    const kcals = mealIds.map((id) => meals.get(id)?.kcal ?? null);

    return {
      id: plan.id,
      name: plan.name,
      meals: mealIds.length,
      kcal: mealIds.length === 0 ? 0 : sumKcal(kcals),
    } satisfies DayPlanSummary;
  });
}

export async function getDayPlan(
  userId: string,
  id: string,
): Promise<DayPlanDetail | null> {
  const plan = await query<{ id: string; name: string }>(
    "SELECT id, name FROM day_plan WHERE id = $1 AND user_id = $2",
    [id, userId],
  );
  const row = plan.rows[0];
  if (!row) {
    return null;
  }

  const items = await query<{ id: string; slot: string; meal_id: string }>(
    `SELECT i.id, i.slot, i.meal_id
     FROM day_plan_item i
     JOIN day_plan d ON d.id = i.day_plan_id
     WHERE i.day_plan_id = $1 AND d.user_id = $2
     ORDER BY i.created_at ASC`,
    [id, userId],
  );
  const meals = await mealMap(userId);
  const slots: DayPlanSlot[] = DAY_SLOTS.map((slot) => {
    const slotMeals: DayPlanMeal[] = [];

    for (const item of items.rows) {
      if (item.slot !== slot) {
        continue;
      }

      const meal = meals.get(item.meal_id);
      if (!meal) {
        continue;
      }

      slotMeals.push({
        id: item.id,
        mealId: meal.id,
        name: meal.name,
        kcal: meal.kcal,
      });
    }

    return {
      slot,
      meals: slotMeals,
      kcal: slotTotal(slotMeals),
    };
  });

  const filled = slots.flatMap((slot) => slot.meals);

  return {
    id: row.id,
    name: row.name,
    slots,
    kcal: filled.length === 0 ? 0 : sumKcal(filled.map((meal) => meal.kcal)),
  };
}

export async function createDayPlan(userId: string, name: string) {
  const id = randomUUID();
  await query("INSERT INTO day_plan (id, user_id, name) VALUES ($1, $2, $3)", [
    id,
    userId,
    name,
  ]);

  return id;
}

export async function renameDayPlan(userId: string, id: string, name: string) {
  await query("UPDATE day_plan SET name = $1 WHERE id = $2 AND user_id = $3", [
    name,
    id,
    userId,
  ]);
}

export async function removeDayPlan(userId: string, id: string) {
  await query("DELETE FROM day_plan WHERE id = $1 AND user_id = $2", [
    id,
    userId,
  ]);
}

export async function addDayPlanMeal(
  userId: string,
  dayId: string,
  slot: DaySlot,
  mealId: string,
) {
  return withTransaction(async (sql) => {
    const plan = await sql(
      "SELECT 1 AS found FROM day_plan WHERE id = $1 AND user_id = $2",
      [dayId, userId],
    );
    if (!plan.rows[0]) {
      return false;
    }

    const meal = await sql(
      "SELECT 1 AS found FROM meal WHERE id = $1 AND user_id = $2",
      [mealId, userId],
    );
    if (!meal.rows[0]) {
      return false;
    }

    await sql(
      `INSERT INTO day_plan_item (id, day_plan_id, slot, meal_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (day_plan_id, slot, meal_id) DO NOTHING`,
      [randomUUID(), dayId, slot, mealId],
    );
    return true;
  });
}

export async function removeDayPlanMeal(
  userId: string,
  dayId: string,
  itemId: string,
) {
  await query(
    `DELETE FROM day_plan_item
     WHERE id = $1
       AND day_plan_id = $2
       AND EXISTS (
         SELECT 1 FROM day_plan
         WHERE day_plan.id = day_plan_item.day_plan_id
           AND day_plan.user_id = $3
       )`,
    [itemId, dayId, userId],
  );
}

export function goalCompare(dayKcal: number | null, goal: number | null) {
  if (goal === null || dayKcal === null) {
    return null;
  }

  if (dayKcal < goal) {
    return "under" as const;
  }

  if (dayKcal > goal) {
    return "over" as const;
  }

  return "on" as const;
}
