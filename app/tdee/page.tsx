import type { Metadata } from "next";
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
import { formatKcal } from "@/src/lib/format";
import { firstQueryValue } from "@/src/lib/query";
import {
  calculateTdee,
  getCalorieGoal,
  parseTdeeInput,
  type TdeeInput,
} from "@/src/lib/tdee";
import styles from "./tdee.module.css";

export const metadata: Metadata = {
  title: "TDEE",
};

const ACTIVITY_OPTIONS = [
  { value: "sedentary", label: "Sedentary" },
  { value: "light", label: "Lightly Active" },
  { value: "moderate", label: "Moderately Active" },
  { value: "very", label: "Very Active" },
  { value: "extreme", label: "Extremely Active" },
] as const;

const EXERCISE_OPTIONS = [
  { value: "none", label: "None" },
  { value: "light", label: "Light Effort" },
  { value: "moderate", label: "Moderate Effort" },
  { value: "elevated", label: "Elevated Effort" },
  { value: "intense", label: "Intense Effort" },
] as const;

function fieldValue(
  params: Record<string, string | string[] | undefined>,
  name: string,
) {
  return firstQueryValue(params[name]) ?? "";
}

function formulaLabel(formula: "mifflin" | "katch") {
  return formula === "katch" ? "Katch-McArdle" : "Mifflin-St Jeor";
}

function HiddenInputs({ input }: { input: TdeeInput }) {
  return (
    <>
      <input type="hidden" name="sex" value={input.sex} />
      <input type="hidden" name="age" value={String(input.age)} />
      <input type="hidden" name="height" value={String(input.heightCm)} />
      <input type="hidden" name="weight" value={String(input.weightKg)} />
      <input
        type="hidden"
        name="bodyFat"
        value={input.bodyFat === null ? "" : String(input.bodyFat)}
      />
      <input type="hidden" name="activity" value={input.activity} />
      <input type="hidden" name="exercise" value={input.exercise} />
    </>
  );
}

async function TdeeCalculator({
  searchParams,
}: Pick<PageProps<"/tdee">, "searchParams">) {
  await connection();
  const user = await requireUser();
  const params = await searchParams;
  const submitted = [
    "sex",
    "age",
    "height",
    "weight",
    "bodyFat",
    "activity",
    "exercise",
  ].some((name) => fieldValue(params, name) !== "");
  const input = parseTdeeInput({
    sex: fieldValue(params, "sex") || "male",
    age: fieldValue(params, "age"),
    height: fieldValue(params, "height"),
    weight: fieldValue(params, "weight"),
    bodyFat: fieldValue(params, "bodyFat"),
    activity: fieldValue(params, "activity") || "sedentary",
    exercise: fieldValue(params, "exercise") || "none",
  });
  const result = submitted && input ? calculateTdee(input) : null;
  const invalid =
    firstQueryValue(params.error) === "invalid" || (submitted && !input);
  const goal = await getCalorieGoal(user.id);

  return (
    <PageMain>
      <PageTitle>TDEE</PageTitle>
      <p className={styles.note}>
        Estimate daily calories with metric units. Leave body fat empty to use
        Mifflin-St Jeor. Enter body fat to use Katch-McArdle.
      </p>
      {goal !== null ? (
        <section className={styles.goal} aria-labelledby="saved-goal-heading">
          <h2 className={styles.goalLabel} id="saved-goal-heading">
            Saved daily goal
          </h2>
          <p className={styles.goalValue}>{formatKcal(goal)}</p>
        </section>
      ) : (
        <p>You have no saved daily calorie goal.</p>
      )}
      {invalid ? (
        <p className={foodStyles.error}>
          Enter age, height, weight, activity, and exercise. Body fat must be
          between 2 and 70 when you use it.
        </p>
      ) : null}
      <form className={styles.form} method="get" action="/tdee">
        <label className={foodStyles.field}>
          Sex
          <select
            name="sex"
            required
            defaultValue={fieldValue(params, "sex") || "male"}
          >
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>
        </label>
        <TextField
          className={foodStyles.field}
          label="Age"
          name="age"
          type="number"
          min={10}
          max={120}
          step={1}
          required
          defaultValue={fieldValue(params, "age")}
        />
        <TextField
          className={foodStyles.field}
          label="Height (cm)"
          name="height"
          type="number"
          min={100}
          max={250}
          step={0.1}
          required
          defaultValue={fieldValue(params, "height")}
        />
        <TextField
          className={foodStyles.field}
          label="Weight (kg)"
          name="weight"
          type="number"
          min={30}
          max={250}
          step={0.1}
          required
          defaultValue={fieldValue(params, "weight")}
        />
        <TextField
          className={foodStyles.field}
          label="Body fat % (optional)"
          name="bodyFat"
          type="number"
          min={2}
          max={70}
          step={0.1}
          defaultValue={fieldValue(params, "bodyFat")}
        />
        <label className={foodStyles.field}>
          Activity level
          <select
            name="activity"
            required
            defaultValue={fieldValue(params, "activity") || "sedentary"}
          >
            {ACTIVITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className={foodStyles.field}>
          Exercise level
          <select
            name="exercise"
            required
            defaultValue={fieldValue(params, "exercise") || "none"}
          >
            {EXERCISE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <Button className={foodStyles.submit}>Calculate</Button>
      </form>
      {result && input ? (
        <section
          className={styles.result}
          aria-labelledby="tdee-result-heading"
        >
          <h2 className={styles.resultMeta} id="tdee-result-heading">
            Result
          </h2>
          <p className={styles.resultValue}>{formatKcal(result.tdee)}</p>
          <p className={styles.resultMeta}>
            {`BMR ${formatKcal(Math.round(result.bmr))} · ${formulaLabel(result.formula)} · × ${result.multiplier}`}
          </p>
          <div className={styles.saveRow}>
            <form method="post" action="/api/tdee">
              <HiddenInputs input={input} />
              <input type="hidden" name="offset" value="0" />
              <Button>Save TDEE</Button>
            </form>
            <form method="post" action="/api/tdee">
              <HiddenInputs input={input} />
              <input type="hidden" name="offset" value="300" />
              <Button variant="secondary">Save TDEE − 300 kcal</Button>
            </form>
            <form method="post" action="/api/tdee">
              <HiddenInputs input={input} />
              <input type="hidden" name="offset" value="500" />
              <Button variant="secondary">Save TDEE − 500 kcal</Button>
            </form>
          </div>
        </section>
      ) : null}
      <section className={styles.legend} aria-labelledby="tdee-legend-heading">
        <h2 id="tdee-legend-heading">Legend</h2>
        <div className={styles.legendBlock}>
          <h3>Activity level</h3>
          <p className={styles.legendLead}>
            Daily life outside workouts. Do not count gym time here.
          </p>
          <p className={styles.legendItem}>
            <strong>Sedentary</strong>
            You spend most of the day sitting. Office work, driving, screen
            time, and minimal walking between tasks.
          </p>
          <p className={styles.legendItem}>
            <strong>Lightly Active</strong>
            You are up and moving here and there throughout the day. Some
            errands on foot, a bit of housework, occasional stairs.
          </p>
          <p className={styles.legendItem}>
            <strong>Moderately Active</strong>
            You are on your feet for a good chunk of the day. Jobs like
            teaching, nursing, retail, or serving.
          </p>
          <p className={styles.legendItem}>
            <strong>Very Active</strong>
            Your job or lifestyle involves hard physical labor most of the day.
            Trades, landscaping, warehouse work, farming.
          </p>
          <p className={styles.legendItem}>
            <strong>Extremely Active</strong>
            Grueling physical demands from morning to night. Military training,
            tree work, heavy construction.
          </p>
          <p className={styles.hint}>
            Not sure? Pick Sedentary. Most people overestimate daily activity.
          </p>
        </div>
        <div className={styles.legendBlock}>
          <h3>Exercise level</h3>
          <p className={styles.legendLead}>
            Structured training and workouts only.
          </p>
          <p className={styles.legendItem}>
            <strong>None</strong>
            You do not work out. No structured training of any kind.
          </p>
          <p className={styles.legendItem}>
            <strong>Light Effort</strong>
            Occasional, low-intensity sessions, maybe 1 to 2 times a week.
          </p>
          <p className={styles.legendItem}>
            <strong>Moderate Effort</strong>
            Consistent training 3 to 5 days a week at a reasonable pace.
          </p>
          <p className={styles.legendItem}>
            <strong>Elevated Effort</strong>
            Dedicated training 6 to 7 days a week.
          </p>
          <p className={styles.legendItem}>
            <strong>Intense Effort</strong>
            Elite-level output. Long, demanding sessions, sometimes twice a day.
          </p>
          <p className={styles.hint}>
            Not sure? Pick Light Effort. Higher tiers raise TDEE more than they
            look.
          </p>
        </div>
      </section>
    </PageMain>
  );
}

export default function TdeePage({ searchParams }: PageProps<"/tdee">) {
  return (
    <DynamicPage title="TDEE">
      <TdeeCalculator searchParams={searchParams} />
    </DynamicPage>
  );
}
