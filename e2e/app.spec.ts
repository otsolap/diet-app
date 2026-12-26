import { expect, test, type Page } from "@playwright/test";

const ownerEmail = "owner@example.com";
const ownerPassword = "twelve chars!!";

test.describe.configure({ mode: "serial" });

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
