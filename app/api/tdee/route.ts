import { redirectTo, requireFormUser } from "@/src/lib/http";
import {
  calculateTdee,
  goalFromTdee,
  parseGoalOffset,
  parseTdeeInput,
  saveCalorieGoal,
  tdeeQuery,
} from "@/src/lib/tdee";

export async function POST(request: Request) {
  const gate = await requireFormUser(request);
  if (!gate.ok) {
    return gate.response;
  }

  const { user, field } = gate;
  const input = parseTdeeInput({
    sex: field("sex"),
    age: field("age"),
    height: field("height"),
    weight: field("weight"),
    bodyFat: field("bodyFat"),
    activity: field("activity"),
    exercise: field("exercise"),
  });
  const offset = parseGoalOffset(field("offset"));

  if (!input || offset === null) {
    return redirectTo(request, "/tdee?error=invalid");
  }

  const result = calculateTdee(input);
  const kcal = goalFromTdee(result.tdee, offset);
  if (kcal === null) {
    return redirectTo(request, `/tdee?${tdeeQuery(input)}&error=invalid`);
  }

  await saveCalorieGoal(user.id, kcal);
  return redirectTo(request, `/tdee?${tdeeQuery(input)}`);
}
