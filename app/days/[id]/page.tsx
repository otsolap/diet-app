import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import foodStyles from "@/app/foods/foods.module.css";
import { Button } from "@/src/components/button/button";
import { TextField } from "@/src/components/form/text-field";
import { BackLink } from "@/src/components/page/back-link";
import {
  DynamicPage,
  PageMain,
  PageTitle,
} from "@/src/components/page/page-frame";
import { MissingNote } from "@/src/components/page/missing-note";
import { requireUser } from "@/src/lib/auth";
import {
  dayPlanId,
  getDayPlan,
  goalCompare,
  listDayMealChoices,
  slotLabel,
} from "@/src/lib/day-plans";
import { formatKcal } from "@/src/lib/format";
import { getCalorieGoal } from "@/src/lib/tdee";
import { AddMeal } from "./add-meal";
import styles from "../days.module.css";

export const metadata: Metadata = {
  title: "Day",
};

function DayMissing() {
  return (
    <MissingNote title="Day not found" message="That day is not available." />
  );
}

function goalMessage(compare: "under" | "over" | "on") {
  if (compare === "under") {
    return "This day is under your daily goal.";
  }

  if (compare === "over") {
    return "This day is over your daily goal.";
  }

  return "This day is on your daily goal.";
}

async function DayView({ params }: Pick<PageProps<"/days/[id]">, "params">) {
  await connection();
  const user = await requireUser();
  const { id } = await params;
  const parsed = dayPlanId(id);
  if (!parsed) {
    return <DayMissing />;
  }

  const [day, choices, goal] = await Promise.all([
    getDayPlan(user.id, parsed),
    listDayMealChoices(user.id),
    getCalorieGoal(user.id),
  ]);
  if (!day) {
    return <DayMissing />;
  }

  const compare = goalCompare(day.kcal, goal);

  return (
    <PageMain>
      <BackLink href="/days" label="Days" />
      <PageTitle className={styles.dayTitle}>{day.name}</PageTitle>
      {day.slots.map((slot) => (
        <section className={styles.slot} key={slot.slot}>
          <h2 className={styles.slotTitle}>{slotLabel(slot.slot)}</h2>
          {slot.meals.length > 0 ? (
            <>
              <ul className={styles.lines}>
                {slot.meals.map((meal) => (
                  <li className={styles.line} key={meal.id}>
                    <div className={styles.identity}>
                      <Link
                        className={styles.name}
                        href={`/meals/${meal.mealId}`}
                      >
                        {meal.name}
                      </Link>
                      <p className={styles.unit}>{formatKcal(meal.kcal)}</p>
                      <form method="post" action="/api/days">
                        <input
                          type="hidden"
                          name="intent"
                          value="remove-item"
                        />
                        <input type="hidden" name="dayId" value={day.id} />
                        <input type="hidden" name="itemId" value={meal.id} />
                        <button className={styles.lineRemove} type="submit">
                          Remove
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
              <div className={styles.totalCard}>
                <p className={styles.totalLabel}>
                  {slotLabel(slot.slot)} total
                </p>
                <p className={styles.totalEnergy}>{formatKcal(slot.kcal)}</p>
              </div>
            </>
          ) : (
            <p className={styles.slotEmpty}>This slot is empty.</p>
          )}
          <AddMeal dayId={day.id} slot={slot.slot} choices={choices} />
        </section>
      ))}
      <div className={styles.totalCard}>
        <p className={styles.totalLabel}>Day total</p>
        <p className={styles.totalEnergy}>{formatKcal(day.kcal)}</p>
      </div>
      {goal === null ? (
        <p className={styles.goalNote}>
          Save a daily calorie goal on <Link href="/tdee">TDEE</Link> to compare
          this day.
        </p>
      ) : (
        <section className={styles.goalCard}>
          <p className={styles.totalLabel}>Daily goal {formatKcal(goal)}</p>
          {compare ? (
            <p className={styles.goalNote}>{goalMessage(compare)}</p>
          ) : (
            <p className={styles.goalNote}>
              This day has no energy value to compare with the goal.
            </p>
          )}
        </section>
      )}
      <form
        className={`${foodStyles.form} ${styles.renameForm}`}
        method="post"
        action="/api/days"
      >
        <input type="hidden" name="intent" value="rename" />
        <input type="hidden" name="dayId" value={day.id} />
        <TextField
          className={foodStyles.field}
          label="Name"
          name="name"
          type="text"
          maxLength={80}
          required
          defaultValue={day.name}
        />
        <Button className={foodStyles.submit}>Rename</Button>
      </form>
      <form method="post" action="/api/days">
        <input type="hidden" name="intent" value="delete" />
        <input type="hidden" name="dayId" value={day.id} />
        <button className={foodStyles.remove} type="submit">
          Delete day
        </button>
      </form>
    </PageMain>
  );
}

export default function DayPage({ params }: PageProps<"/days/[id]">) {
  return (
    <DynamicPage title="Day">
      <DayView params={params} />
    </DynamicPage>
  );
}
