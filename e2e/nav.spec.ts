import { expect, test, type Page } from "@playwright/test";

const ownerEmail = "owner@example.com";
const ownerPassword = "twelve chars!!";
const mobileViewport = { width: 390, height: 844 };
const desktopViewport = { width: 1280, height: 720 };
const bottomBarLinks = [
  "Search",
  "Ingredients",
  "Meals",
  "Days",
  "Calendar",
] as const;
const menuLinks = [...bottomBarLinks, "TDEE", "About"] as const;

async function signInOwner(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(ownerEmail);
  await page.getByLabel("Password").fill(ownerPassword);
  await page.getByRole("button", { name: "Sign in" }).click();

  const signedIn = await page
    .waitForURL("/saved-ingredients", { timeout: 3000 })
    .then(() => true)
    .catch(() => false);

  if (!signedIn) {
    await page.goto("/setup");
    await page.getByLabel("Email").fill(ownerEmail);
    await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
    await page.getByLabel("Confirm password").fill(ownerPassword);
    await page.getByRole("button", { name: "Create account" }).click();
  }

  await expect(page).toHaveURL("/saved-ingredients");
}

async function openMenu(page: Page) {
  const openButton = page.getByRole("button", { name: "Open menu" });
  await expect(openButton).toHaveAttribute("aria-expanded", "false");
  await openButton.click();
  await expect(openButton).toHaveAttribute("aria-expanded", "true");
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  return menu;
}

async function expectRightSideMenu(page: Page, width: "mobile" | "desktop") {
  const menu = page.getByRole("dialog", { name: "Menu" });
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();

  await expect
    .poll(async () => {
      const box = await menu.boundingBox();
      if (!box || !viewport) {
        return null;
      }

      const expectedWidth = width === "desktop" ? 450 : viewport.width * 0.85;

      return {
        onRight: Math.abs(box.x + box.width - viewport.width) < 2,
        widthMatches: Math.abs(box.width - expectedWidth) < 2,
        fromRight: box.x > viewport.width * 0.1,
      };
    })
    .toEqual({
      onRight: true,
      widthMatches: true,
      fromRight: true,
    });
}

test("hamburger opens and closes the right-side menu on mobile", async ({
  page,
}) => {
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  const menu = await openMenu(page);
  await expectRightSideMenu(page, "mobile");

  await menu.getByRole("button", { name: "Close menu" }).click();
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();

  await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
});

test("hamburger opens and closes the right-side menu on desktop", async ({
  page,
}) => {
  await page.setViewportSize(desktopViewport);
  await page.goto("/about");

  await openMenu(page);
  await expectRightSideMenu(page, "desktop");
  await expect(page.getByRole("dialog", { name: "Menu" })).toHaveCSS(
    "width",
    "450px",
  );
  await page.getByRole("button", { name: "Close menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
});

test("mobile bottom bar has at most five links", async ({ page }) => {
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  const bottomBar = page.getByRole("navigation", { name: "Mobile" });
  await expect(bottomBar.getByRole("link")).toHaveCount(5);
  for (const name of bottomBarLinks) {
    await expect(bottomBar.getByRole("link", { name })).toBeVisible();
  }
  await expect(bottomBar.getByRole("link", { name: "TDEE" })).toHaveCount(0);
});

test("signed-out menu keeps TDEE, About, and Sign in reachable", async ({
  page,
}) => {
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  const menu = await openMenu(page);
  for (const name of menuLinks) {
    await expect(menu.getByRole("link", { name })).toBeVisible();
  }
  await expect(menu.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Log out" })).toHaveCount(0);

  await menu.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL("/about");
  await expect(page.getByRole("heading", { name: "Who am I?" })).toBeVisible();

  await openMenu(page);
  await page
    .getByRole("dialog", { name: "Menu" })
    .getByRole("link", { name: "TDEE" })
    .click();
  await expect(page).toHaveURL(/\/login\?error=signedout/);

  await page.goto("/about");
  await openMenu(page);
  await page
    .getByRole("dialog", { name: "Menu" })
    .getByRole("link", { name: "Sign in" })
    .click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("signed-in menu keeps TDEE, About, and Log out reachable", async ({
  page,
}) => {
  await signInOwner(page);
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  const menu = await openMenu(page);
  for (const name of menuLinks) {
    await expect(menu.getByRole("link", { name })).toBeVisible();
  }
  await expect(menu.getByText(ownerEmail)).toBeVisible();
  await expect(menu.getByRole("button", { name: "Log out" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Sign in" })).toHaveCount(0);

  await menu.getByRole("link", { name: "TDEE" }).click();
  await expect(page).toHaveURL("/tdee");
  await expect(page.getByRole("heading", { name: "TDEE" })).toBeVisible();

  await page.goto("/about");
  await openMenu(page);
  await page
    .getByRole("dialog", { name: "Menu" })
    .getByRole("link", { name: "About" })
    .click();
  await expect(page).toHaveURL("/about");
  await expect(page.getByRole("heading", { name: "Who am I?" })).toBeVisible();

  await openMenu(page);
  await page
    .getByRole("dialog", { name: "Menu" })
    .getByRole("button", { name: "Log out" })
    .click();
  await page.goto("/meals");
  await expect(page).toHaveURL(/\/login\?error=signedout/);
});
