import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { query } from "../src/lib/db";

const ownerEmail = "owner@example.com";
const ownerPassword = "twelve chars!!";
const longEmail = "otsolappalainen@gmail.com";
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

async function setOwnerEmail(email: string) {
  loadLocalEnv();
  await query("UPDATE users SET email = $1 WHERE email = $2 OR email = $3", [
    email,
    ownerEmail,
    longEmail,
  ]);
}

function visibleHeaderLogout(page: Page) {
  return page
    .getByRole("banner")
    .getByRole("button", { name: "Log out" })
    .filter({ visible: true });
}

function visibleHeaderSignIn(page: Page) {
  return page
    .getByRole("banner")
    .getByRole("link", { name: "Sign in" })
    .filter({ visible: true });
}

function visibleHeaderEmail(page: Page, email: string) {
  return page.getByRole("banner").getByTitle(email).filter({ visible: true });
}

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

async function expectFocusInsideMenu(page: Page) {
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  expect(
    await menu.evaluate((dialog) => dialog.contains(document.activeElement)),
  ).toBe(true);
}

async function expectMenuButtonFocused(page: Page) {
  await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
}

test("open menu covers the mobile bottom bar and Meals does not navigate", async ({
  page,
}) => {
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  const meals = page
    .getByRole("navigation", { name: "Mobile" })
    .getByRole("link", { name: "Meals" });
  const box = await meals.boundingBox();
  expect(box).not.toBeNull();
  if (!box) {
    return;
  }

  await openMenu(page);

  const covered = await page.evaluate(
    ({ x, y }) => {
      const hit = document.elementFromPoint(x, y);
      return hit?.closest("a")?.textContent?.includes("Meals") ?? false;
    },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  expect(covered).toBe(false);

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL("/about");
  await expect(page.getByRole("heading", { name: "Who am I?" })).toBeVisible();
});

test("opening the menu moves focus into the dialog", async ({ page }) => {
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");
  await openMenu(page);
  await expect(page.getByRole("button", { name: "Close menu" })).toBeFocused();
  await expectFocusInsideMenu(page);

  await page.getByRole("button", { name: "Close menu" }).click();
  await page.setViewportSize(desktopViewport);
  await page.goto("/about");
  await openMenu(page);
  await expect(page.getByRole("button", { name: "Close menu" })).toBeFocused();
  await expectFocusInsideMenu(page);
});

test("Tab and Shift+Tab stay inside the open menu", async ({ page }) => {
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");
  const menu = await openMenu(page);
  const close = menu.getByRole("button", { name: "Close menu" });
  await expect(close).toBeFocused();

  for (let step = 0; step < 16; step += 1) {
    await page.keyboard.press("Tab");
    await expectFocusInsideMenu(page);
    if (await close.evaluate((button) => button === document.activeElement)) {
      break;
    }
  }
  await expect(close).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expectFocusInsideMenu(page);
  await expect(close).not.toBeFocused();

  for (let step = 0; step < 16; step += 1) {
    await page.keyboard.press("Shift+Tab");
    await expectFocusInsideMenu(page);
    if (await close.evaluate((button) => button === document.activeElement)) {
      break;
    }
  }
  await expect(close).toBeFocused();
});

test("Close, backdrop click, and Escape return focus to the menu button", async ({
  page,
}) => {
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  await openMenu(page);
  await page.getByRole("button", { name: "Close menu" }).click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expectMenuButtonFocused(page);

  await openMenu(page);
  await page.mouse.click(12, 420);
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expectMenuButtonFocused(page);

  await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expectMenuButtonFocused(page);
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

test("signed-out mobile header still shows Sign in", async ({ page }) => {
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  await expect(visibleHeaderSignIn(page)).toBeVisible();
  await expect(visibleHeaderLogout(page)).toHaveCount(0);
});

test("signed-in mobile header shows Log out", async ({ page }) => {
  await signInOwner(page);
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  await expect(visibleHeaderEmail(page, ownerEmail)).toBeVisible();
  await expect(visibleHeaderLogout(page)).toHaveCount(1);
  await expect(visibleHeaderLogout(page)).toBeVisible();
  await expect(visibleHeaderSignIn(page)).toHaveCount(0);
});

test("a long email does not break the signed-in mobile header", async ({
  page,
}) => {
  await signInOwner(page);
  await setOwnerEmail(longEmail);

  try {
    await page.setViewportSize(mobileViewport);
    await page.goto("/about");

    const header = page.getByRole("banner");
    const email = visibleHeaderEmail(page, longEmail);
    const logout = visibleHeaderLogout(page);
    await expect(email).toBeVisible();
    await expect(email).toHaveCSS("overflow", "hidden");
    await expect(email).toHaveCSS("text-overflow", "ellipsis");
    await expect(email).toHaveCSS("white-space", "nowrap");
    await expect(logout).toBeVisible();

    const emailBox = await email.boundingBox();
    const logoutBox = await logout.boundingBox();
    const headerBox = await header.boundingBox();
    expect(emailBox).not.toBeNull();
    expect(logoutBox).not.toBeNull();
    expect(headerBox).not.toBeNull();
    expect(emailBox!.width).toBeLessThanOrEqual(96);
    expect(logoutBox!.x + logoutBox!.width).toBeLessThanOrEqual(390);
    expect(headerBox!.x + headerBox!.width).toBeLessThanOrEqual(390);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);

    await logout.click();
    await page.goto("/about");
    await expect(visibleHeaderSignIn(page)).toBeVisible();
  } finally {
    await setOwnerEmail(ownerEmail);
  }
});

test("header Log out signs the user out on mobile", async ({ page }) => {
  await signInOwner(page);
  await page.setViewportSize(mobileViewport);
  await page.goto("/about");

  await visibleHeaderLogout(page).click();
  await expect(visibleHeaderSignIn(page)).toBeVisible();
  await page.goto("/meals");
  await expect(page).toHaveURL(/\/login\?error=signedout/);
});

test("desktop signed-in header still shows the account controls", async ({
  page,
}) => {
  await signInOwner(page);
  await page.setViewportSize(desktopViewport);
  await page.goto("/about");

  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByText(ownerEmail)).toBeVisible();
  await expect(nav.getByRole("button", { name: "Log out" })).toBeVisible();
  await expect(visibleHeaderLogout(page)).toHaveCount(0);
});
