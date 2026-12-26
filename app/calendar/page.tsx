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
  addDays,
  calendarHref,
  getCalendarDay,
  getCalendarMonth,
  getCalendarWeek,
  parseCalendarDate,
  parseCalendarView,
  todayDate,
  weekGoal,
  weekStart,
  type CalendarDay,
  type CalendarMonthDay,
  type CalendarView,
} from "@/src/lib/calendar";
import { goalCompare, listDayPlans } from "@/src/lib/day-plans";
import { formatKcal } from "@/src/lib/format";
import { firstQueryValue } from "@/src/lib/query";
import { getCalorieGoal } from "@/src/lib/tdee";
import styles from "./calendar.module.css";

export const metadata: Metadata = {
  title: "Calendar",
};

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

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

function viewLabel(view: CalendarView) {
  if (view === "day") {
    return "Day";
  }

  if (view === "month") {
    return "Month";
  }

  return "Week";
}

function CalendarFields({
  intent,
  date,
  week,
  view,
}: {
  intent: string;
  date: string;
  week: string;
  view: CalendarView;
}) {
  return (
    <>
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="week" value={week} />
      <input type="hidden" name="view" value={view} />
    </>
  );
}

function periodNav(
  view: CalendarView,
  focus: string,
  week: {
    previous: string;
    next: string;
    days: CalendarDay[];
  },
  month: { previous: string; next: string; label: string } | null,
  day: CalendarDay | null,
) {
  if (view === "day") {
    return {
      previousHref: calendarHref("day", addDays(focus, -1)),
      nextHref: calendarHref("day", addDays(focus, 1)),
      previousLabel: "Previous day",
      nextLabel: "Next day",
      periodLabel: `${day?.weekday ?? ""} ${day?.label ?? ""}`,
    };
  }

  if (view === "month") {
    return {
      previousHref: calendarHref("month", month?.previous ?? focus),
      nextHref: calendarHref("month", month?.next ?? focus),
      previousLabel: "Previous month",
      nextLabel: "Next month",
      periodLabel: month?.label ?? "",
    };
  }

  return {
    previousHref: `/calendar?week=${week.previous}`,
    nextHref: `/calendar?week=${week.next}`,
    previousLabel: "Previous week",
    nextLabel: "Next week",
    periodLabel: `${week.days[0]?.label} – ${week.days[6]?.label}`,
  };
}

function calendarErrorMessage(code: string) {
  if (code === "copy") {
    return "Could not copy that day.";
  }

  if (code === "repeat-limit") {
    return "Repeat cannot cover more than 366 days.";
  }

  if (code === "repeat") {
    return "Could not repeat that day.";
  }

  return null;
}

function DayCard({
  day,
  week,
  view,
  plans,
  goal,
  today,
  compact,
  outside,
}: {
  day: CalendarDay;
  week: string;
  view: CalendarView;
  plans: { id: string; name: string; kcal: number | null }[];
  goal: number | null;
  today: string;
  compact?: boolean;
  outside?: boolean;
}) {
  const compare =
    day.plan && goal !== null ? goalCompare(day.plan.kcal, goal) : null;
  const className = [
    styles.day,
    day.date === today ? styles.dayToday : "",
    outside ? styles.dayOutside : "",
    compact ? styles.dayCompact : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li className={className}>
      <div className={styles.dayHead}>
        <p className={styles.weekday}>{day.weekday}</p>
        {compact ? (
          <Link
            className={`${styles.date} ${styles.dateLink}`}
            href={calendarHref("day", day.date)}
          >
            <span className={styles.dateFull}>{day.label}</span>
            <span className={styles.dateShort}>{day.dayNumber}</span>
          </Link>
        ) : (
          <p className={styles.date}>{day.label}</p>
        )}
      </div>
      {day.plan ? (
        <>
          <Link className={styles.planName} href={`/days/${day.plan.id}`}>
            {day.plan.name}
          </Link>
          <p className={styles.kcal}>
            {compact ? (
              <>
                <span className={styles.kcalFull}>
                  {formatKcal(day.plan.kcal)}
                </span>
                <span className={styles.kcalShort}>
                  {day.plan.kcal === null ? "—" : day.plan.kcal}
                </span>
              </>
            ) : (
              formatKcal(day.plan.kcal)
            )}
          </p>
          {compare && !compact ? (
            <p className={styles.note}>{dayMessage(compare)}</p>
          ) : null}
          {compact ? null : (
            <>
              <form method="post" action="/api/calendar">
                <CalendarFields
                  intent="clear"
                  date={day.date}
                  week={week}
                  view={view}
                />
                <button className={styles.clear} type="submit">
                  Clear
                </button>
              </form>
              <form
                className={styles.copyForm}
                method="post"
                action="/api/calendar"
              >
                <CalendarFields
                  intent="copy"
                  date={day.date}
                  week={week}
                  view={view}
                />
                <label className={styles.fieldLabel}>
                  Copy to date
                  <input
                    className={styles.dateInput}
                    type="date"
                    name="targetDate"
                    required
                  />
                </label>
                <Button variant="secondary" className={styles.assign}>
                  Copy day
                </Button>
              </form>
              <form
                className={styles.copyForm}
                method="post"
                action="/api/calendar"
              >
                <CalendarFields
                  intent="repeat"
                  date={day.date}
                  week={week}
                  view={view}
                />
                <p className={styles.note}>
                  Repeat across a range, extra dates, or both.
                </p>
                <label className={styles.fieldLabel}>
                  Repeat from
                  <input className={styles.dateInput} type="date" name="from" />
                </label>
                <label className={styles.fieldLabel}>
                  Repeat to
                  <input className={styles.dateInput} type="date" name="to" />
                </label>
                <label className={styles.fieldLabel}>
                  Extra dates
                  <input
                    className={styles.dateInput}
                    type="text"
                    name="dates"
                    placeholder="2026-12-28, 2026-12-30"
                    autoComplete="off"
                  />
                </label>
                <Button variant="secondary" className={styles.assign}>
                  Repeat day
                </Button>
              </form>
            </>
          )}
        </>
      ) : (
        <p className={styles.empty}>
          {compact ? (
            <>
              <span className={styles.emptyFull}>No day plan.</span>
              <span className={styles.emptyShort}>Empty</span>
            </>
          ) : (
            "No day plan."
          )}
        </p>
      )}
      {!compact && plans.length > 0 ? (
        <form
          className={styles.assignForm}
          method="post"
          action="/api/calendar"
        >
          <CalendarFields
            intent="assign"
            date={day.date}
            week={week}
            view={view}
          />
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

function WeekTotals({
  placed,
  kcal,
  goal,
}: {
  placed: number;
  kcal: number | null;
  goal: number | null;
}) {
  const placedGoal =
    goal !== null && placed > 0 ? weekGoal(goal, placed) : null;
  const compare = placedGoal !== null ? goalCompare(kcal, placedGoal) : null;

  return (
    <>
      {placed === 0 ? (
        <p className={styles.note}>No day plans are placed this week.</p>
      ) : (
        <div className={styles.totalCard}>
          <p className={styles.totalLabel}>Week total</p>
          <p className={styles.totalEnergy}>{formatKcal(kcal)}</p>
        </div>
      )}
      {goal === null ? (
        <p className={styles.goalNote}>
          Save a daily calorie goal on <Link href="/tdee">TDEE</Link> to compare
          this week.
        </p>
      ) : placed === 0 ? (
        <p className={styles.goalNote}>
          Daily goal {formatKcal(goal)}. Place day plans to compare the week
          total.
        </p>
      ) : (
        <section className={styles.goalCard}>
          <p className={styles.totalLabel}>
            Goal for {placed} placed {placed === 1 ? "day" : "days"}{" "}
            {formatKcal(placedGoal)}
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
    </>
  );
}

async function CalendarView({
  searchParams,
}: Pick<PageProps<"/calendar">, "searchParams">) {
  await connection();
  const user = await requireUser();
  const params = await searchParams;
  const view = parseCalendarView(firstQueryValue(params.view) ?? "");
  const requestedDate = parseCalendarDate(firstQueryValue(params.date) ?? "");
  const requestedWeek = parseCalendarDate(firstQueryValue(params.week) ?? "");
  const errorMessage = calendarErrorMessage(
    firstQueryValue(params.error) ?? "",
  );
  const today = todayDate();
  const focus = requestedDate ?? requestedWeek ?? today;
  const week = weekStart(focus);
  const [plans, goal, calendarWeek, calendarDay, calendarMonth] =
    await Promise.all([
      listDayPlans(user.id),
      getCalorieGoal(user.id),
      getCalendarWeek(user.id, week),
      view === "day" ? getCalendarDay(user.id, focus) : Promise.resolve(null),
      view === "month"
        ? getCalendarMonth(user.id, focus)
        : Promise.resolve(null),
    ]);

  const { previousHref, nextHref, previousLabel, nextLabel, periodLabel } =
    periodNav(view, focus, calendarWeek, calendarMonth, calendarDay);

  return (
    <PageMain>
      <PageTitle>Calendar</PageTitle>
      {errorMessage ? <p className={styles.error}>{errorMessage}</p> : null}
      <div className={styles.toolbar}>
        <nav className={styles.views} aria-label="Calendar view">
          {(["day", "week", "month"] as const).map((item) => (
            <Link
              className={
                item === view
                  ? `${styles.viewLink} ${styles.viewLinkCurrent}`
                  : styles.viewLink
              }
              href={calendarHref(item, focus)}
              aria-current={item === view ? "page" : undefined}
              key={item}
            >
              {viewLabel(item)}
            </Link>
          ))}
        </nav>
      </div>
      <div className={styles.periodNav}>
        <Link className={styles.periodLink} href={previousHref}>
          {previousLabel}
        </Link>
        <p className={styles.periodLabel}>{periodLabel}</p>
        <Link className={styles.periodLink} href={nextHref}>
          {nextLabel}
        </Link>
      </div>
      {plans.length === 0 ? (
        <p className={styles.note}>
          <Link href="/days">Save a day plan</Link> first.
        </p>
      ) : null}
      {view === "day" && calendarDay ? (
        <ul className={styles.list}>
          <DayCard
            day={calendarDay}
            week={week}
            view={view}
            plans={plans}
            goal={goal}
            today={today}
          />
        </ul>
      ) : null}
      {view === "week" ? (
        <ul className={styles.list}>
          {calendarWeek.days.map((day) => (
            <DayCard
              day={day}
              week={calendarWeek.start}
              view={view}
              plans={plans}
              goal={goal}
              today={today}
              key={day.date}
            />
          ))}
        </ul>
      ) : null}
      {view === "month" && calendarMonth ? (
        <>
          <ul className={styles.weekdayRow}>
            {WEEKDAYS.map((weekday) => (
              <li className={styles.weekdayHead} key={weekday}>
                <span className={styles.weekdayLong}>{weekday}</span>
                <span className={styles.weekdayShort}>
                  {weekday.slice(0, 3)}
                </span>
              </li>
            ))}
          </ul>
          <ul className={styles.month}>
            {calendarMonth.days.map((day: CalendarMonthDay) => (
              <DayCard
                day={day}
                week={weekStart(day.date)}
                view={view}
                plans={plans}
                goal={goal}
                today={today}
                compact
                outside={!day.inMonth}
                key={day.date}
              />
            ))}
          </ul>
        </>
      ) : null}
      <WeekTotals
        placed={calendarWeek.placed}
        kcal={calendarWeek.kcal}
        goal={goal}
      />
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
