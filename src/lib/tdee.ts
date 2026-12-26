import { query } from "@/src/lib/db";

export const SEXES = ["male", "female"] as const;
export const ACTIVITIES = [
  "sedentary",
  "light",
  "moderate",
  "very",
  "extreme",
] as const;
export const EXERCISES = [
  "none",
  "light",
  "moderate",
  "elevated",
  "intense",
] as const;
export const GOAL_OFFSETS = [0, 300, 500] as const;

export type Sex = (typeof SEXES)[number];
export type Activity = (typeof ACTIVITIES)[number];
export type Exercise = (typeof EXERCISES)[number];
export type GoalOffset = (typeof GOAL_OFFSETS)[number];

export type TdeeInput = {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  bodyFat: number | null;
  activity: Activity;
  exercise: Exercise;
};

export type TdeeResult = {
  formula: "mifflin" | "katch";
  bmr: number;
  tdee: number;
  multiplier: number;
};

const ACTIVITY_INDEX: Record<Activity, number> = {
  sedentary: 0,
  light: 1,
  moderate: 2,
  very: 3,
  extreme: 4,
};

const EXERCISE_INDEX: Record<Exercise, number> = {
  none: 0,
  light: 1,
  moderate: 2,
  elevated: 3,
  intense: 4,
};

// Zack Strength TDEE calculator matrix: activity rows, exercise columns.
const MULTIPLIERS = [
  [1.1, 1.2, 1.35, 1.45, 1.55],
  [1.2, 1.4, 1.45, 1.55, 1.6],
  [1.4, 1.45, 1.6, 1.65, 1.7],
  [1.6, 1.7, 1.75, 1.8, 1.9],
  [1.8, 1.9, 2.0, 2.1, 2.2],
] as const;

function oneOf<T extends string>(value: string, allowed: readonly T[]) {
  return allowed.includes(value as T) ? (value as T) : null;
}

function parseBounded(value: string, min: number, max: number) {
  if (!/^\d+(\.\d+)?$/.test(value)) {
    return null;
  }

  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    return null;
  }

  return number;
}

export function parseTdeeInput(fields: {
  sex: string;
  age: string;
  height: string;
  weight: string;
  bodyFat: string;
  activity: string;
  exercise: string;
}): TdeeInput | null {
  const sex = oneOf(fields.sex, SEXES);
  const activity = oneOf(fields.activity, ACTIVITIES);
  const exercise = oneOf(fields.exercise, EXERCISES);
  const age = parseBounded(fields.age, 10, 120);
  const heightCm = parseBounded(fields.height, 100, 250);
  const weightKg = parseBounded(fields.weight, 30, 250);
  const bodyFatText = fields.bodyFat.trim();
  const bodyFat = bodyFatText === "" ? null : parseBounded(bodyFatText, 2, 70);

  if (
    !sex ||
    !activity ||
    !exercise ||
    age === null ||
    !Number.isInteger(age) ||
    heightCm === null ||
    weightKg === null ||
    (bodyFatText !== "" && bodyFat === null)
  ) {
    return null;
  }

  return {
    sex,
    age,
    heightCm,
    weightKg,
    bodyFat,
    activity,
    exercise,
  };
}

export function parseGoalOffset(value: string): GoalOffset | null {
  if (value === "0" || value === "300" || value === "500") {
    return Number(value) as GoalOffset;
  }

  return null;
}

export function calculateTdee(input: TdeeInput): TdeeResult {
  const formula = input.bodyFat === null ? "mifflin" : "katch";
  const bmr =
    input.bodyFat === null
      ? mifflinBmr(input)
      : 370 + 21.6 * (input.weightKg * (1 - input.bodyFat / 100));
  const multiplier =
    MULTIPLIERS[ACTIVITY_INDEX[input.activity]][EXERCISE_INDEX[input.exercise]];

  return {
    formula,
    bmr,
    tdee: Math.round(bmr * multiplier),
    multiplier,
  };
}

function mifflinBmr(input: TdeeInput) {
  const base = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age;
  return input.sex === "male" ? base + 5 : base - 161;
}

export function goalFromTdee(tdee: number, offset: GoalOffset) {
  const kcal = tdee - offset;
  if (!Number.isInteger(kcal) || kcal <= 0) {
    return null;
  }

  return kcal;
}

export function tdeeQuery(input: TdeeInput) {
  const params = new URLSearchParams({
    sex: input.sex,
    age: String(input.age),
    height: String(input.heightCm),
    weight: String(input.weightKg),
    activity: input.activity,
    exercise: input.exercise,
  });

  if (input.bodyFat !== null) {
    params.set("bodyFat", String(input.bodyFat));
  }

  return params.toString();
}

export async function getCalorieGoal(userId: string) {
  const result = await query<{ kcal: number }>(
    "SELECT kcal FROM calorie_goal WHERE user_id = $1",
    [userId],
  );
  const kcal = result.rows[0]?.kcal;
  return typeof kcal === "number" && Number.isInteger(kcal) && kcal > 0
    ? kcal
    : null;
}

export async function saveCalorieGoal(userId: string, kcal: number) {
  await query(
    `INSERT INTO calorie_goal (user_id, kcal)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE
     SET kcal = EXCLUDED.kcal, updated_at = now()`,
    [userId, kcal],
  );
}
