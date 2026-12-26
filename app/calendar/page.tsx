import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import foodStyles from "@/app/foods/foods.module.css";
import { Button } from "@/src/components/button/button";
import {
  DynamicPage,
  PageMain,
  PageTitle,
} from "@/src/components/page/page-frame";
import { requireUser } from "@/src/lib/auth";
import {
  getCalendarWeek,
  parseCalendarDate,
  todayDate,
  weekGoal,
  weekStart,
  type CalendarDay,
} from "@/src/lib/calendar";
import { goalCompare, listDayPlans } from "@/src/lib/day-plans";
import { formatKcal } from "@/src/lib/format";
import { firstQueryValue } from "@/src/lib/query";
import { getCalorieGoal } from "@/src/lib/tdee";
import styles from "./calendar.module.css";

export const metadata: Metadata = {
  title: "Calendar",
};

function weekMessage(compare: "under" | "over" | "on") {
  if (compare === "under") {
    return "This week is under the saved daily goal for the placed days.";
  }

  if (compare === "over") {
    return "This week is over the saved daily goal for the placed days.";
  }

  return "This week is on the saved daily goal for the placed days.";
}

function dayMessage(compare: "under" | "over" | "on") {
  if (compare === "under") {
    return "Under the daily goal.";
  }

  if (compare === "over") {
    return "Over the daily goal.";
  }

  return "On the daily goal.";
}

function DayCard({
  day,
  week,
  plans,
  goal,
}: {
  day: CalendarDay;
  week: string;
  plans: { id: string; name: string; kcal: number | null }[];
  goal: number | null;
}) {
  const compare =
    day.plan && goal !== null ? goalCompare(day.plan.kcal, goal) : null;

  return (
    <li className={styles.day}>
      <div className={styles.dayHead}>
        <p className={styles.weekday}>{day.weekday}</p>
        <p className={styles.date}>{day.label}</p>
      </div>
      {day.plan ? (
        <>
          <Link className={styles.planName} href={`/days/${day.plan.id}`}>
            {day.plan.name}
          </Link>
          <p className={styles.kcal}>{formatKcal(day.plan.kcal)}</p>
          {compare ? (
            <p className={styles.note}>{dayMessage(compare)}</p>
          ) : null}
          <form method="post" action="/api/calendar">
            <input type="hidden" name="intent" value="clear" />
            <input type="hidden" name="date" value={day.date} />
            <input type="hidden" name="week" value={week} />
            <button className={styles.clear} type="submit">
              Clear
            </button>
          </form>
        </>
      ) : (
        <p className={styles.empty}>No day plan.</p>
      )}
      {plans.length > 0 ? (
        <form
          className={styles.assignForm}
          method="post"
          action="/api/calendar"
        >
          <input type="hidden" name="intent" value="assign" />
          <input type="hidden" name="date" value={day.date} />
          <input type="hidden" name="week" value={week} />
          <label className={foodStyles.field}>
            <span className={foodStyles.srOnly}>Day plan</span>
            <select
              className={styles.select}
              name="dayPlanId"
              required
              defaultValue={day.plan?.id ?? ""}
            >
              <option value="">Choose a day plan</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} ({formatKcal(plan.kcal)})
                </option>
              ))}
            </select>
          </label>
          <Button variant="secondary" className={styles.assign}>
            {day.plan ? "Change day plan" : "Place day plan"}
          </Button>
        </form>
      ) : null}
    </li>
  );
}

async function CalendarView({
  searchParams,
}: Pick<PageProps<"/calendar">, "searchParams">) {
  await connection();
  const user = await requireUser();
  const params = await searchParams;
  const requested = parseCalendarDate(firstQueryValue(params.week) ?? "");
  const week = weekStart(requested ?? todayDate());
  const [calendar, plans, goal] = await Promise.all([
    getCalendarWeek(user.id, week),
    listDayPlans(user.id),
    getCalorieGoal(user.id),
  ]);
  const placedGoal =
    goal !== null && calendar.placed > 0
      ? weekGoal(goal, calendar.placed)
      : null;
  const compare =
    placedGoal !== null ? goalCompare(calendar.kcal, placedGoal) : null;

  return (
    <PageMain>
      <PageTitle>Calendar</PageTitle>
      <div className={styles.weekNav}>
        <Link
          className={styles.weekLink}
          href={`/calendar?week=${calendar.previous}`}
        >
          Previous week
        </Link>
        <p className={styles.weekRange}>
          {calendar.days[0]?.label} – {calendar.days[6]?.label}
        </p>
        <Link
          className={styles.weekLink}
          href={`/calendar?week=${calendar.next}`}
        >
          Next week
        </Link>
      </div>
      {plans.length === 0 ? (
        <p className={styles.note}>
          <Link href="/days">Save a day plan</Link> first.
        </p>
      ) : null}
      <ul className={styles.list}>
        {calendar.days.map((day) => (
          <DayCard
            day={day}
            week={calendar.start}
            plans={plans}
            goal={goal}
            key={day.date}
          />
        ))}
      </ul>
      {calendar.placed === 0 ? (
        <p className={styles.note}>No day plans are placed this week.</p>
      ) : (
        <div className={styles.totalCard}>
          <p className={styles.totalLabel}>Week total</p>
          <p className={styles.totalEnergy}>{formatKcal(calendar.kcal)}</p>
        </div>
      )}
      {goal === null ? (
        <p className={styles.goalNote}>
          Save a daily calorie goal on <Link href="/tdee">TDEE</Link> to compare
          this week.
        </p>
      ) : calendar.placed === 0 ? (
        <p className={styles.goalNote}>
          Daily goal {formatKcal(goal)}. Place day plans to compare the week
          total.
        </p>
      ) : (
        <section className={styles.goalCard}>
          <p className={styles.totalLabel}>
            Goal for {calendar.placed} placed{" "}
            {calendar.placed === 1 ? "day" : "days"} {formatKcal(placedGoal)}
          </p>
          {compare ? (
            <p className={styles.goalNote}>{weekMessage(compare)}</p>
          ) : (
            <p className={styles.goalNote}>
              This week has no energy value to compare with the goal.
            </p>
          )}
        </section>
      )}
    </PageMain>
  );
}

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <DynamicPage title="Calendar">
      <CalendarView searchParams={searchParams} />
    </DynamicPage>
  );
}
