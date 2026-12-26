import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import foodStyles from "@/app/foods/foods.module.css";
import { Button } from "@/src/components/button/button";
import { TextField } from "@/src/components/form/text-field";
import {
  DynamicPage,
  PageMain,
  PageTitle,
} from "@/src/components/page/page-frame";
import { requireUser } from "@/src/lib/auth";
import { listDayPlans, type DayPlanSummary } from "@/src/lib/day-plans";
import { formatKcal } from "@/src/lib/format";
import styles from "./days.module.css";

export const metadata: Metadata = {
  title: "Days",
};

function countLabel(total: number) {
  if (total === 1) {
    return "1 day";
  }

  return `${total} days`;
}

function mealLabel(total: number) {
  if (total === 1) {
    return "1 meal";
  }

  return `${total} meals`;
}

function dayMeta(day: DayPlanSummary) {
  if (day.kcal === null) {
    return mealLabel(day.meals);
  }

  return `${mealLabel(day.meals)} · ${formatKcal(day.kcal)}`;
}

async function DayList() {
  await connection();
  const user = await requireUser();
  const days = await listDayPlans(user.id);

  return (
    <PageMain>
      <PageTitle>Days</PageTitle>
      <form className={foodStyles.form} method="post" action="/api/days">
        <input type="hidden" name="intent" value="create" />
        <TextField
          className={foodStyles.field}
          label="Name"
          name="name"
          type="text"
          maxLength={80}
          required
          placeholder="Training day"
        />
        <Button className={foodStyles.submit}>Add day</Button>
      </form>
      {days.length > 0 ? (
        <>
          <p className={foodStyles.count}>{countLabel(days.length)}</p>
          <ul className={styles.list}>
            {days.map((day) => (
              <li className={styles.day} key={day.id}>
                <Link className={styles.dayName} href={`/days/${day.id}`}>
                  {day.name}
                </Link>
                <p className={styles.meta}>{dayMeta(day)}</p>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>You have no days.</p>
      )}
    </PageMain>
  );
}

export default function DaysPage() {
  return (
    <DynamicPage title="Days">
      <DayList />
    </DynamicPage>
  );
}
