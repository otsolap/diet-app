import { expect, test } from "@playwright/test";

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
