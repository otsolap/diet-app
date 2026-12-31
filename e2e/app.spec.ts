import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { query } from "../src/lib/db";
import { resetE2eDatabase } from "./reset-db";

const ownerEmail = "owner@example.com";
const ownerPassword = "twelve chars!!";

function loadLocalEnv() {
  try {
    const text = readFileSync(".env", "utf8");
    for (const line of text.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }

      const separator = trimmed.indexOf("=");
      if (separator === -1) {
        continue;
      }

      const key = trimmed.slice(0, separator);
      const value = trimmed.slice(separator + 1);
      process.env[key] ??= value;
    }
  } catch {
    // CI sets DATABASE_URL on the job.
  }
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await resetE2eDatabase();
});

test("about page is public", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "Who am I?" })).toBeVisible();
});

test("search shows the seeded food and its kilocalories", async ({ page }) => {
  await page.goto("/ingredients");
  await page.getByRole("searchbox", { name: "Search" }).fill("oat");
  await page.getByRole("searchbox", { name: "Search" }).press("Enter");
  await expect(page.getByRole("link", { name: /Oat flakes/ })).toBeVisible();
  await expect(page.getByText("100 kcal")).toBeVisible();

  await page.getByRole("link", { name: /Oat flakes/ }).click();
  await expect(page.getByRole("heading", { name: "Oat flakes" })).toBeVisible();
  await expect(
    page.getByRole("main").getByText("100 kcal", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("per 100 g", { exact: true })).toBeVisible();
});

test("signed-out Save on public search is disabled and links to sign-in", async ({
  page,
}) => {
  const ingredientPosts: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().includes("/api/ingredients")
    ) {
      ingredientPosts.push(request.url());
    }
  });

  await page.goto("/ingredients?q=oat");
  const results = page.getByRole("main");
  const save = results.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await expect(results.locator('form[action="/api/ingredients"]')).toHaveCount(
    0,
  );
  await expect(results.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/login",
  );

  await save.click({ force: true });
  expect(ingredientPosts).toEqual([]);

  await results.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(ingredientPosts).toEqual([]);
});

test("signed-out Save on a public food page is disabled and links to sign-in", async ({
  page,
}) => {
  const ingredientPosts: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().includes("/api/ingredients")
    ) {
      ingredientPosts.push(request.url());
    }
  });

  await page.goto("/ingredients/1");
  const main = page.getByRole("main");
  const save = main.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeDisabled();
  await expect(main.locator('form[action="/api/ingredients"]')).toHaveCount(0);
  const saveSignIn = main
    .getByRole("paragraph")
    .filter({ hasText: "to save." })
    .getByRole("link", { name: "Sign in" });
  await expect(saveSignIn).toHaveAttribute("href", "/login");
  await expect(main.getByText("to save.")).toBeVisible();

  await save.click({ force: true });
  expect(ingredientPosts).toEqual([]);
  await expect(page.getByText("401")).toHaveCount(0);

  await saveSignIn.click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(ingredientPosts).toEqual([]);
});

test("signed-out visitors are sent from meals to login", async ({ page }) => {
  await page.goto("/meals");
  await expect(page).toHaveURL(/\/login\?error=signedout/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("signed-out visitors are sent from TDEE to login", async ({ page }) => {
  await page.goto("/tdee");
  await expect(page).toHaveURL(/\/login\?error=signedout/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("signed-out visitors are sent from days to login", async ({ page }) => {
  await page.goto("/days");
  await expect(page).toHaveURL(/\/login\?error=signedout/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("signed-out visitors are sent from calendar to login", async ({
  page,
}) => {
  await page.goto("/calendar");
  await expect(page).toHaveURL(/\/login\?error=signedout/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("owner can set up, save a food, and total a meal", async ({ page }) => {
  await page.goto("/setup");
  await page.getByLabel("Email").fill(ownerEmail);
  await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
  await page.getByLabel("Confirm password").fill(ownerPassword);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/saved-ingredients");

  await page.goto("/ingredients?q=oat");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved")).toBeVisible();

  await page.goto("/saved-ingredients");
  await expect(page.getByRole("link", { name: /Oat flakes/ })).toBeVisible();

  await page.goto("/meals");
  await page.getByLabel("Name").fill("Breakfast");
  await page.getByRole("button", { name: "Add meal" }).click();
  await expect(page.getByRole("heading", { name: "Breakfast" })).toBeVisible();

  await page
    .getByLabel("Ingredient")
    .selectOption({ label: "Oat flakes (100 g)" });
  await page.getByRole("button", { name: "Add ingredient" }).click();
  await expect(page.getByRole("link", { name: "Oat flakes" })).toBeVisible();
  await expect(page.getByText("Total", { exact: true })).toBeVisible();
  await expect(
    page
      .getByText("Total", { exact: true })
      .locator("..")
      .getByText("100 kcal", { exact: true }),
  ).toBeVisible();
});

test("signed-in search shows matching portions only on page 1", async ({
  page,
}) => {
  loadLocalEnv();
  await page.goto("/login");
  await page.getByLabel("Email").fill(ownerEmail);
  await page.getByLabel("Password").fill(ownerPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/saved-ingredients");

  await page.goto("/ingredients/1");
  await page.getByRole("button", { name: "Save a portion" }).click();
  await page.getByLabel("Name").fill("milk glass");
  await page.getByLabel("Grams").fill("200");
  await page.getByRole("button", { name: "Save portion" }).click();
  await expect(page.getByRole("heading", { name: "milk glass" })).toBeVisible();

  for (let index = 1; index <= 21; index += 1) {
    const id = 1000 + index;
    const name = `Milk item ${String(index).padStart(2, "0")}`;
    await query(
      `INSERT INTO fineli_food (id, name_en, name_fi, name_sv)
       VALUES ($1, $2, $2, $2)
       ON CONFLICT (id) DO UPDATE
       SET name_en = EXCLUDED.name_en,
           name_fi = EXCLUDED.name_fi,
           name_sv = EXCLUDED.name_sv`,
      [id, name],
    );
    await query(
      `INSERT INTO fineli_component_value (food_id, component, value)
       VALUES ($1, 'ENERC', 418.4)
       ON CONFLICT (food_id, component) DO UPDATE
       SET value = EXCLUDED.value`,
      [id],
    );
  }

  await page.goto("/ingredients?q=milk");
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.getByRole("link", { name: /milk glass/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Milk item 01/ })).toBeVisible();

  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/\/ingredients\?q=milk&page=2/);
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.getByRole("link", { name: /Milk item 21/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /milk glass/ })).toHaveCount(0);
});

test("portion create and update accept two-decimal gram weights", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(ownerEmail);
  await page.getByLabel("Password").fill(ownerPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/saved-ingredients");

  await page.goto("/ingredients/1");
  await page.getByRole("button", { name: "Save a portion" }).click();
  await page.getByLabel("Name").fill("teaspoon");
  await page.getByLabel("Grams").fill("6.75");
  await page.getByRole("button", { name: "Save portion" }).click();
  await expect(page.getByRole("heading", { name: "teaspoon" })).toBeVisible();
  await expect(page.getByText("6.75 g", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Grams")).toHaveValue("6.75");

  await page.getByLabel("Name").fill("small teaspoon");
  await page.getByRole("button", { name: "Update" }).click();
  await expect(
    page.getByRole("heading", { name: "small teaspoon" }),
  ).toBeVisible();
  await expect(page.getByText("6.75 g", { exact: true })).toBeVisible();

  await page.getByLabel("Grams").fill("0.05");
  await page.getByRole("button", { name: "Update" }).click();
  await expect(
    page.getByRole("heading", { name: "small teaspoon" }),
  ).toBeVisible();
  await expect(page.getByText("0.05 g", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Grams")).toHaveValue("0.05");

  await page.goto("/ingredients/1");
  await page.getByRole("button", { name: "Save a portion" }).click();
  await page.getByLabel("Name").fill("pinch");
  await page.getByLabel("Grams").fill("0.05");
  await page.getByRole("button", { name: "Save portion" }).click();
  await expect(page.getByRole("heading", { name: "pinch" })).toBeVisible();
  await expect(page.getByText("0.05 g", { exact: true })).toBeVisible();
});

function slotSection(page: Page, name: string) {
  return page.locator("section").filter({
    has: page.getByRole("heading", { name, exact: true }),
  });
}

test("signed-in user can plan a day before a calorie goal is saved", async ({
  page,
}) => {
  await page.goto("/days");
  if (page.url().includes("/login")) {
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(ownerPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/saved-ingredients");
    await page.goto("/days");
  }

  await expect(page.getByRole("heading", { name: "Days" })).toBeVisible();
  await page.getByLabel("Name").fill("Training day");
  await page.getByRole("button", { name: "Add day" }).click();
  await expect(
    page.getByRole("heading", { name: "Training day" }),
  ).toBeVisible();

  const breakfast = slotSection(page, "Breakfast");
  await breakfast
    .getByLabel("Meal")
    .selectOption({ label: "Breakfast (100 kcal)" });
  await breakfast.getByRole("button", { name: "Add meal" }).click();
  await expect(
    breakfast.getByRole("link", { name: "Breakfast" }),
  ).toBeVisible();
  await expect(
    breakfast
      .getByText("Breakfast total")
      .locator("..")
      .getByText("100 kcal", { exact: true }),
  ).toBeVisible();

  const lunch = slotSection(page, "Lunch");
  await lunch
    .getByLabel("Meal")
    .selectOption({ label: "Breakfast (100 kcal)" });
  await lunch.getByRole("button", { name: "Add meal" }).click();
  await expect(lunch.getByRole("link", { name: "Breakfast" })).toBeVisible();
  await expect(lunch.getByText("Lunch total")).toBeVisible();

  await expect(
    slotSection(page, "Dinner").getByText("This slot is empty."),
  ).toBeVisible();
  await expect(
    slotSection(page, "Supper").getByText("This slot is empty."),
  ).toBeVisible();

  await expect(page.getByText("Day total")).toBeVisible();
  await expect(
    page
      .getByText("Day total")
      .locator("..")
      .getByText("200 kcal", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Save a daily calorie goal on TDEE to compare this day."),
  ).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: "TDEE" }),
  ).toHaveAttribute("href", "/tdee");
});

test("signed-in user can calculate, save, and reload a TDEE goal", async ({
  page,
}) => {
  await page.goto("/tdee");
  if (page.url().includes("/login")) {
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(ownerPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/saved-ingredients");
    await page.goto("/tdee");
  }

  await expect(page.getByRole("heading", { name: "TDEE" })).toBeVisible();
  await expect(
    page.getByText("You have no saved daily calorie goal."),
  ).toBeVisible();

  await page.getByLabel("Sex").selectOption("male");
  await page.getByLabel("Age").fill("30");
  await page.getByLabel("Height (cm)").fill("180");
  await page.getByLabel("Weight (kg)").fill("80");
  await page.getByLabel("Activity level").selectOption("sedentary");
  await page.getByLabel("Exercise level").selectOption("none");
  await page.getByRole("button", { name: "Calculate" }).click();

  await expect(page.getByRole("heading", { name: "Result" })).toBeVisible();
  await expect(page.getByText("1,958 kcal")).toBeVisible();
  await expect(
    page.getByText("BMR 1,780 kcal · Mifflin-St Jeor · × 1.1"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Save TDEE", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Saved daily goal" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("heading", { name: "Saved daily goal" })
      .locator("..")
      .getByText("1,958 kcal"),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Saved daily goal" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("heading", { name: "Saved daily goal" })
      .locator("..")
      .getByText("1,958 kcal"),
  ).toBeVisible();
});

test("saved day compares against the saved calorie goal", async ({ page }) => {
  await page.goto("/days");
  if (page.url().includes("/login")) {
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(ownerPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/saved-ingredients");
    await page.goto("/days");
  }

  await page.getByRole("link", { name: "Training day" }).click();
  await expect(
    page.getByRole("heading", { name: "Training day" }),
  ).toBeVisible();
  await expect(page.getByText("Day total")).toBeVisible();
  await expect(
    page
      .getByText("Day total")
      .locator("..")
      .getByText("200 kcal", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Daily goal 1,958 kcal")).toBeVisible();
  await expect(
    page.getByText("This day is under your daily goal."),
  ).toBeVisible();
});

function dayCard(page: Page, weekday: string) {
  return page.locator("li").filter({
    has: page.getByText(weekday, { exact: true }),
  });
}

function calendarDateLabel(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

async function addMealToSlot(page: Page, slot: string) {
  const section = slotSection(page, slot);
  await section
    .getByLabel("Meal")
    .selectOption({ label: "Breakfast (100 kcal)" });
  await section.getByRole("button", { name: "Add meal" }).click();
  await expect(section.getByRole("link", { name: "Breakfast" })).toBeVisible();
}

test("signed-in user can place day plans on a week calendar", async ({
  page,
}) => {
  await page.goto("/days");
  if (page.url().includes("/login")) {
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(ownerPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/saved-ingredients");
    await page.goto("/days");
  }

  await page.getByLabel("Name").fill("Weekday");
  await page.getByRole("button", { name: "Add day" }).click();
  await expect(page.getByRole("heading", { name: "Weekday" })).toBeVisible();
  await addMealToSlot(page, "Breakfast");
  await expect(
    page
      .getByText("Day total")
      .locator("..")
      .getByText("100 kcal", { exact: true }),
  ).toBeVisible();

  await page.goto("/days");
  await page.getByLabel("Name").fill("Weekend");
  await page.getByRole("button", { name: "Add day" }).click();
  await expect(page.getByRole("heading", { name: "Weekend" })).toBeVisible();
  await addMealToSlot(page, "Breakfast");
  await addMealToSlot(page, "Lunch");
  await expect(
    page
      .getByText("Day total")
      .locator("..")
      .getByText("200 kcal", { exact: true }),
  ).toBeVisible();

  await page.goto("/calendar");
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", {
      name: "Week",
    }),
  ).toHaveAttribute("aria-current", "page");
  const weekRange = await page
    .locator("p")
    .filter({ hasText: "–" })
    .innerText();

  const monday = dayCard(page, "Monday");
  await monday
    .getByLabel("Day plan")
    .selectOption({ label: "Weekday (100 kcal)" });
  await monday.getByRole("button", { name: "Place day plan" }).click();
  await expect(monday.getByRole("link", { name: "Weekday" })).toBeVisible();
  await expect(monday.getByText("100 kcal", { exact: true })).toBeVisible();

  const saturday = dayCard(page, "Saturday");
  await saturday
    .getByLabel("Day plan")
    .selectOption({ label: "Weekend (200 kcal)" });
  await saturday.getByRole("button", { name: "Place day plan" }).click();
  await expect(saturday.getByRole("link", { name: "Weekend" })).toBeVisible();
  await expect(saturday.getByText("200 kcal", { exact: true })).toBeVisible();

  await expect(
    dayCard(page, "Tuesday").getByText("No day plan."),
  ).toBeVisible();
  await expect(
    dayCard(page, "Wednesday").getByText("No day plan."),
  ).toBeVisible();
  await expect(
    dayCard(page, "Thursday").getByText("No day plan."),
  ).toBeVisible();
  await expect(dayCard(page, "Friday").getByText("No day plan.")).toBeVisible();
  await expect(dayCard(page, "Sunday").getByText("No day plan.")).toBeVisible();
  await expect(
    page
      .getByText("Week total")
      .locator("..")
      .getByText("300 kcal", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Goal for 2 placed days 3,916 kcal"),
  ).toBeVisible();
  await expect(
    page.getByText(
      "This week is under the saved daily goal for the placed days.",
    ),
  ).toBeVisible();

  await page.getByRole("link", { name: "Next week" }).click();
  await expect(
    page.getByText("No day plans are placed this week."),
  ).toBeVisible();
  await expect(page.locator("p").filter({ hasText: "–" })).not.toHaveText(
    weekRange,
  );

  await page.getByRole("link", { name: "Previous week" }).click();
  await expect(page.locator("p").filter({ hasText: "–" })).toHaveText(
    weekRange,
  );
  await expect(monday.getByRole("link", { name: "Weekday" })).toBeVisible();
  await expect(saturday.getByRole("link", { name: "Weekend" })).toBeVisible();
  await expect(
    page
      .getByText("Week total")
      .locator("..")
      .getByText("300 kcal", { exact: true }),
  ).toBeVisible();
});

test("signed-in user can place and clear a plan in day view", async ({
  page,
}) => {
  await page.goto("/calendar?view=day&date=2026-12-21");
  if (page.url().includes("/login")) {
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(ownerPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/saved-ingredients");
    await page.goto("/calendar?view=day&date=2026-12-21");
  }

  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", {
      name: "Day",
    }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByText(`Monday ${calendarDateLabel("2026-12-21")}`),
  ).toBeVisible();
  await expect(dayCard(page, "Monday")).toHaveCount(1);
  await expect(dayCard(page, "Tuesday")).toHaveCount(0);

  const monday = dayCard(page, "Monday");
  if (await monday.getByRole("button", { name: "Clear" }).isVisible()) {
    await monday.getByRole("button", { name: "Clear" }).click();
    await expect(monday.getByText("No day plan.")).toBeVisible();
  }

  await monday
    .getByLabel("Day plan")
    .selectOption({ label: "Weekday (100 kcal)" });
  await monday.getByRole("button", { name: "Place day plan" }).click();
  await expect(monday.getByRole("link", { name: "Weekday" })).toBeVisible();
  await expect(monday.getByText("100 kcal", { exact: true })).toBeVisible();

  await monday.getByRole("button", { name: "Clear" }).click();
  await expect(monday.getByText("No day plan.")).toBeVisible();

  await monday
    .getByLabel("Day plan")
    .selectOption({ label: "Weekday (100 kcal)" });
  await monday.getByRole("button", { name: "Place day plan" }).click();
  await expect(monday.getByRole("link", { name: "Weekday" })).toBeVisible();
  await expect(monday.getByText("100 kcal", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/calendar\?view=day&date=2026-12-21/);
});

test("signed-in user can open a month date in day view", async ({ page }) => {
  await page.goto("/calendar?view=month&date=2026-12-01");
  if (page.url().includes("/login")) {
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(ownerPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/saved-ingredients");
    await page.goto("/calendar?view=month&date=2026-12-01");
  }

  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", {
      name: "Month",
    }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("December 2026")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Previous month" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Next month" })).toBeVisible();
  const weekdayRow = page.getByRole("main").getByRole("list").first();
  await expect(weekdayRow.getByText("Monday", { exact: true })).toBeVisible();
  await expect(weekdayRow.getByText("Sunday", { exact: true })).toBeVisible();
  const mondayLabel = calendarDateLabel("2026-12-21");
  await expect(
    page
      .locator("ul")
      .filter({ has: page.getByRole("link", { name: mondayLabel }) })
      .locator("li"),
  ).toHaveCount(35);

  await page.getByRole("link", { name: mondayLabel }).click();
  await expect(page).toHaveURL(/\/calendar\?view=day&date=2026-12-21/);
  await expect(page.getByText(`Monday ${mondayLabel}`)).toBeVisible();
  await expect(
    dayCard(page, "Monday").getByRole("link", { name: "Weekday" }),
  ).toBeVisible();
});

async function expectPlacedPlan(page: Page, weekday: string, plan: string) {
  const card = dayCard(page, weekday);
  await expect(card.getByRole("link", { name: plan })).toBeVisible();
}

test("signed-in user can copy and repeat a placed calendar day", async ({
  page,
}) => {
  await page.goto("/calendar?week=2026-12-21");
  if (page.url().includes("/login")) {
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(ownerPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/saved-ingredients");
    await page.goto("/calendar?week=2026-12-21");
  }

  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", {
      name: "Week",
    }),
  ).toHaveAttribute("aria-current", "page");

  const monday = dayCard(page, "Monday");
  await expect(monday.getByRole("link", { name: "Weekday" })).toBeVisible();
  await expect(monday.getByRole("button", { name: "Copy day" })).toBeVisible();
  await expect(
    monday.getByRole("button", { name: "Repeat day" }),
  ).toBeVisible();

  await monday.getByLabel("Copy to date").fill("2026-12-22");
  await monday.getByRole("button", { name: "Copy day" }).click();
  await expect(page).toHaveURL(/\/calendar\?week=2026-12-21/);
  await expect(page.getByText("Dec 21 – Dec 27")).toBeVisible();
  await expectPlacedPlan(page, "Monday", "Weekday");
  await expectPlacedPlan(page, "Tuesday", "Weekday");
  await expect(
    dayCard(page, "Tuesday").getByText("100 kcal", { exact: true }),
  ).toBeVisible();

  await monday.getByLabel("Repeat from").fill("2026-12-23");
  await monday.getByLabel("Repeat to").fill("2026-12-25");
  await monday.getByRole("button", { name: "Repeat day" }).click();
  await expectPlacedPlan(page, "Wednesday", "Weekday");
  await expectPlacedPlan(page, "Thursday", "Weekday");
  await expectPlacedPlan(page, "Friday", "Weekday");

  await monday.getByLabel("Extra dates").fill("2026-12-27, 2026-12-28");
  await monday.getByRole("button", { name: "Repeat day" }).click();
  await expectPlacedPlan(page, "Sunday", "Weekday");

  await page.goto("/calendar?week=2026-12-28");
  await expect(page.getByText("Dec 28 – Jan 3")).toBeVisible();
  await expectPlacedPlan(page, "Monday", "Weekday");
  await page.goto("/calendar?week=2026-12-21");
  await expect(page.getByText("Dec 21 – Dec 27")).toBeVisible();

  const saturday = dayCard(page, "Saturday");
  await saturday
    .getByLabel("Day plan")
    .selectOption({ label: "Weekend (200 kcal)" });
  await saturday.getByRole("button", { name: "Place day plan" }).click();
  await expect(saturday.getByRole("link", { name: "Weekend" })).toBeVisible();
  await expect(saturday.getByText("200 kcal", { exact: true })).toBeVisible();
  await monday.getByLabel("Copy to date").fill("2026-12-26");
  await monday.getByRole("button", { name: "Copy day" }).click();
  await expect(page.getByText("Dec 21 – Dec 27")).toBeVisible();
  await expectPlacedPlan(page, "Saturday", "Weekday");
  await expect(
    dayCard(page, "Saturday").getByText("100 kcal", { exact: true }),
  ).toBeVisible();
  await expect(
    dayCard(page, "Saturday").getByRole("link", { name: "Weekend" }),
  ).toHaveCount(0);

  await page.goto("/calendar?view=day&date=2026-12-22");
  await expect(
    page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", {
      name: "Day",
    }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByText(`Tuesday ${calendarDateLabel("2026-12-22")}`),
  ).toBeVisible();
  const tuesday = dayCard(page, "Tuesday");
  await expect(tuesday.getByRole("link", { name: "Weekday" })).toBeVisible();
  await expect(tuesday.getByRole("button", { name: "Copy day" })).toBeVisible();
  await expect(
    tuesday.getByRole("button", { name: "Repeat day" }),
  ).toBeVisible();
  await tuesday.getByLabel("Copy to date").fill("2026-12-29");
  await tuesday.getByRole("button", { name: "Copy day" }).click();
  await expect(page).toHaveURL(/\/calendar\?view=day&date=2026-12-22/);
  await expect(tuesday.getByRole("link", { name: "Weekday" })).toBeVisible();

  await page.goto("/calendar?view=day&date=2026-12-29");
  await expect(
    page.getByText(`Tuesday ${calendarDateLabel("2026-12-29")}`),
  ).toBeVisible();
  await expect(
    dayCard(page, "Tuesday").getByRole("link", { name: "Weekday" }),
  ).toBeVisible();

  await page.goto("/calendar?week=2026-12-21");
  await expect(
    page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", {
      name: "Week",
    }),
  ).toHaveAttribute("aria-current", "page");
  await expectPlacedPlan(page, "Monday", "Weekday");
  await expectPlacedPlan(page, "Tuesday", "Weekday");
  await expectPlacedPlan(page, "Saturday", "Weekday");
  await expect(
    page
      .getByText("Week total")
      .locator("..")
      .getByText("700 kcal", { exact: true }),
  ).toBeVisible();

  await page.goto("/calendar?view=month&date=2026-12-01");
  await expect(
    page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", {
      name: "Month",
    }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("December 2026")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy day" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Repeat day" })).toHaveCount(0);
  const tuesdayLabel = calendarDateLabel("2026-12-22");
  await expect(
    page
      .locator("li")
      .filter({ has: page.getByRole("link", { name: tuesdayLabel }) })
      .getByRole("link", { name: "Weekday" }),
  ).toBeVisible();
  await page.getByRole("link", { name: tuesdayLabel }).click();
  await expect(page).toHaveURL(/\/calendar\?view=day&date=2026-12-22/);
  await expect(
    dayCard(page, "Tuesday").getByRole("link", { name: "Weekday" }),
  ).toBeVisible();
});

async function signInIfNeeded(page: Page, path: string) {
  await page.goto(path);
  if (page.url().includes("/login")) {
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password").fill(ownerPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/saved-ingredients");
    await page.goto(path);
  }
}

test("over-limit repeat and failed copy or repeat show calendar errors", async ({
  page,
}) => {
  await signInIfNeeded(page, "/calendar?week=2026-12-21");

  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  await expect(page.getByText("Dec 21 – Dec 27")).toBeVisible();
  const monday = dayCard(page, "Monday");
  await expect(monday.getByRole("link", { name: "Weekday" })).toBeVisible();

  await monday.getByLabel("Repeat from").fill("2026-01-01");
  await monday.getByLabel("Repeat to").fill("2027-01-02");
  await monday.getByLabel("Extra dates").fill("2026-12-30");
  await monday.getByRole("button", { name: "Repeat day" }).click();
  await expect(page).toHaveURL(/error=repeat-limit/);
  await expect(
    page.getByText("Repeat cannot cover more than 366 days."),
  ).toBeVisible();
  await page.goto("/calendar?week=2026-12-28");
  await expect(page.getByText("Dec 28 – Jan 3")).toBeVisible();
  await expect(
    dayCard(page, "Wednesday").getByText("No day plan."),
  ).toBeVisible();

  await page.goto("/calendar?week=2026-12-21");
  await monday.getByLabel("Repeat from").fill("2026-01-01");
  await monday.getByLabel("Repeat to").fill("2027-01-01");
  await monday.getByLabel("Extra dates").fill("2027-01-02");
  await monday.getByRole("button", { name: "Repeat day" }).click();
  await expect(page).toHaveURL(/error=repeat-limit/);
  await expect(
    page.getByText("Repeat cannot cover more than 366 days."),
  ).toBeVisible();
  await page.goto("/calendar?week=2026-12-28");
  await expect(
    dayCard(page, "Wednesday").getByText("No day plan."),
  ).toBeVisible();
  await expect(
    dayCard(page, "Saturday").getByRole("link", { name: "Weekday" }),
  ).toHaveCount(0);

  await page.goto("/calendar?week=2026-12-21");
  await monday.getByRole("button", { name: "Repeat day" }).click();
  await expect(page).toHaveURL(/error=repeat/);
  await expect(page.getByText("Could not repeat that day.")).toBeVisible();
  await expect(monday.getByRole("link", { name: "Weekday" })).toBeVisible();

  await monday
    .getByLabel("Copy to date")
    .evaluate((input: HTMLInputElement) => {
      input.required = false;
    });
  await monday.getByRole("button", { name: "Copy day" }).click();
  await expect(page).toHaveURL(/error=copy/);
  await expect(page.getByText("Could not copy that day.")).toBeVisible();
  await expect(
    dayCard(page, "Tuesday").getByRole("link", { name: "Weekday" }),
  ).toBeVisible();

  await page.goto("/calendar?view=day&date=2026-12-21");
  await expect(
    page.getByRole("navigation", { name: "Calendar view" }).getByRole("link", {
      name: "Day",
    }),
  ).toHaveAttribute("aria-current", "page");
  const dayMonday = dayCard(page, "Monday");
  await dayMonday.getByRole("button", { name: "Repeat day" }).click();
  await expect(page).toHaveURL(/view=day&date=2026-12-21/);
  await expect(page).toHaveURL(/error=repeat/);
  await expect(page.getByText("Could not repeat that day.")).toBeVisible();

  await page.goto("/calendar?view=month&date=2026-12-01&error=copy");
  await expect(page.getByText("December 2026")).toBeVisible();
  await expect(page.getByText("Could not copy that day.")).toBeVisible();

  await page.goto("/calendar?week=2026-12-21");
  await monday.getByLabel("Copy to date").fill("2026-12-30");
  await monday.getByRole("button", { name: "Copy day" }).click();
  await expect(page).not.toHaveURL(/error=/);
  await expect(page.getByText("Could not copy that day.")).toHaveCount(0);
  await page.goto("/calendar?week=2026-12-28");
  await expectPlacedPlan(page, "Wednesday", "Weekday");

  await page.goto("/calendar?week=2026-12-21");
  await monday.getByLabel("Repeat from").fill("2026-12-31");
  await monday.getByLabel("Repeat to").fill("2026-12-31");
  await monday.getByRole("button", { name: "Repeat day" }).click();
  await expect(page).not.toHaveURL(/error=/);
  await expect(page.getByText("Could not repeat that day.")).toHaveCount(0);
  await page.goto("/calendar?week=2026-12-28");
  await expectPlacedPlan(page, "Thursday", "Weekday");
});

test("logging out protects meals again", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(ownerEmail);
  await page.getByLabel("Password").fill(ownerPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/saved-ingredients");

  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("button", {
      name: "Log out",
    })
    .click();
  await page.goto("/meals");
  await expect(page).toHaveURL(/\/login\?error=signedout/);
});
