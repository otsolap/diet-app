import { describe, expect, test } from "vitest";
import {
  calculateTdee,
  goalFromTdee,
  parseGoalOffset,
  parseTdeeInput,
  tdeeQuery,
  type TdeeInput,
} from "@/src/lib/tdee";

const maleMifflin: TdeeInput = {
  sex: "male",
  age: 30,
  heightCm: 180,
  weightKg: 80,
  bodyFat: null,
  activity: "sedentary",
  exercise: "none",
};

function fields(
  overrides: Partial<{
    sex: string;
    age: string;
    height: string;
    weight: string;
    bodyFat: string;
    activity: string;
    exercise: string;
  }> = {},
) {
  return {
    sex: "male",
    age: "30",
    height: "180",
    weight: "80",
    bodyFat: "",
    activity: "sedentary",
    exercise: "none",
    ...overrides,
  };
}

describe("parseTdeeInput", () => {
  test("accepts metric inputs and treats blank body fat as missing", () => {
    expect(parseTdeeInput(fields())).toEqual(maleMifflin);
    expect(parseTdeeInput(fields({ bodyFat: "  " }))).toEqual(maleMifflin);
  });

  test("accepts body fat and decimal height and weight", () => {
    expect(
      parseTdeeInput(
        fields({
          sex: "female",
          height: "165.5",
          weight: "62.4",
          bodyFat: "22.5",
          activity: "light",
          exercise: "moderate",
        }),
      ),
    ).toEqual({
      sex: "female",
      age: 30,
      heightCm: 165.5,
      weightKg: 62.4,
      bodyFat: 22.5,
      activity: "light",
      exercise: "moderate",
    });
  });

  test("rejects unknown enums, non-integer age, and out-of-range values", () => {
    expect(parseTdeeInput(fields({ sex: "other" }))).toBeNull();
    expect(parseTdeeInput(fields({ activity: "athlete" }))).toBeNull();
    expect(parseTdeeInput(fields({ exercise: "daily" }))).toBeNull();
    expect(parseTdeeInput(fields({ age: "30.5" }))).toBeNull();
    expect(parseTdeeInput(fields({ age: "9" }))).toBeNull();
    expect(parseTdeeInput(fields({ age: "121" }))).toBeNull();
    expect(parseTdeeInput(fields({ height: "99" }))).toBeNull();
    expect(parseTdeeInput(fields({ weight: "29" }))).toBeNull();
    expect(parseTdeeInput(fields({ bodyFat: "1.9" }))).toBeNull();
    expect(parseTdeeInput(fields({ bodyFat: "70.1" }))).toBeNull();
    expect(parseTdeeInput(fields({ bodyFat: "abc" }))).toBeNull();
  });
});

describe("calculateTdee", () => {
  test("uses Mifflin-St Jeor for male and female when body fat is empty", () => {
    expect(calculateTdee(maleMifflin)).toEqual({
      formula: "mifflin",
      bmr: 1780,
      tdee: 1958,
      multiplier: 1.1,
    });
    expect(calculateTdee({ ...maleMifflin, sex: "female" })).toEqual({
      formula: "mifflin",
      bmr: 1614,
      tdee: 1775,
      multiplier: 1.1,
    });
  });

  test("uses Katch-McArdle when body fat is entered", () => {
    expect(calculateTdee({ ...maleMifflin, bodyFat: 20 })).toEqual({
      formula: "katch",
      bmr: 1752.4,
      tdee: 1928,
      multiplier: 1.1,
    });
    expect(
      calculateTdee({ ...maleMifflin, sex: "female", bodyFat: 20 }),
    ).toEqual({
      formula: "katch",
      bmr: 1752.4,
      tdee: 1928,
      multiplier: 1.1,
    });
  });

  test("applies the activity and exercise multiplier matrix", () => {
    expect(
      calculateTdee({
        ...maleMifflin,
        activity: "moderate",
        exercise: "moderate",
      }),
    ).toMatchObject({ tdee: 2848, multiplier: 1.6 });
    expect(
      calculateTdee({
        ...maleMifflin,
        activity: "extreme",
        exercise: "intense",
      }),
    ).toMatchObject({ tdee: 3916, multiplier: 2.2 });
    expect(
      calculateTdee({
        ...maleMifflin,
        sex: "female",
        activity: "light",
        exercise: "light",
      }),
    ).toMatchObject({ tdee: 2260, multiplier: 1.4 });
  });
});

describe("goalFromTdee", () => {
  test("saves TDEE, TDEE-300, and TDEE-500", () => {
    expect(parseGoalOffset("0")).toBe(0);
    expect(parseGoalOffset("300")).toBe(300);
    expect(parseGoalOffset("500")).toBe(500);
    expect(goalFromTdee(1958, 0)).toBe(1958);
    expect(goalFromTdee(1958, 300)).toBe(1658);
    expect(goalFromTdee(1958, 500)).toBe(1458);
  });

  test("rejects unknown offsets and non-positive goals", () => {
    expect(parseGoalOffset("200")).toBeNull();
    expect(parseGoalOffset("")).toBeNull();
    expect(goalFromTdee(400, 500)).toBeNull();
    expect(goalFromTdee(1958.5, 0)).toBeNull();
  });
});

describe("tdeeQuery", () => {
  test("omits body fat when it was not entered", () => {
    expect(tdeeQuery(maleMifflin)).toBe(
      "sex=male&age=30&height=180&weight=80&activity=sedentary&exercise=none",
    );
    expect(tdeeQuery({ ...maleMifflin, bodyFat: 20 })).toContain("bodyFat=20");
  });
});
