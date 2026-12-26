import Link from "next/link";
import foodStyles from "@/app/foods/foods.module.css";
import { Button } from "@/src/components/button/button";
import { formatKcal } from "@/src/lib/format";
import type { DayMealChoice, DaySlot } from "@/src/lib/day-plans";
import styles from "../days.module.css";

export function AddMeal({
  dayId,
  slot,
  choices,
}: {
  dayId: string;
  slot: DaySlot;
  choices: DayMealChoice[];
}) {
  if (choices.length === 0) {
    return (
      <p className={foodStyles.hint}>
        <Link href="/meals">Save a meal</Link> first.
      </p>
    );
  }

  return (
    <form className={styles.addForm} method="post" action="/api/days">
      <input type="hidden" name="intent" value="add" />
      <input type="hidden" name="dayId" value={dayId} />
      <input type="hidden" name="slot" value={slot} />
      <label className={foodStyles.field}>
        <span className={foodStyles.srOnly}>Meal</span>
        <select
          className={styles.select}
          name="mealId"
          required
          defaultValue=""
        >
          <option value="">Choose a meal</option>
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.name} ({formatKcal(choice.kcal)})
            </option>
          ))}
        </select>
      </label>
      <Button variant="secondary" className={styles.add}>
        Add meal
      </Button>
    </form>
  );
}
