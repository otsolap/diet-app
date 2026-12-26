import { execFileSync, spawn } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { query } from "@/src/lib/db";
import { getFood } from "@/src/lib/food-search";

const zipPath = join(process.cwd(), "data", "fineli", "Fineli_Rel20.zip");
const savedFoodId = 101;
const portionFoodId = 102;
const mealFoodId = 103;
const droppedFoodId = 104;
const replacementFoodId = 201;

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

function csv(header: string, rows: string[]) {
  return [header, ...rows].join("\n") + "\n";
}

function writePackage(
  dir: string,
  foods: { id: number; name: string; grams: string }[],
) {
  writeFileSync(
    join(dir, "foodname_EN.csv"),
    csv(
      "FOODID;FOODNAME;LANG",
      foods.map((food) => `${food.id};${food.name};EN`),
    ),
  );
  writeFileSync(
    join(dir, "foodname_FI.csv"),
    csv(
      "FOODID;FOODNAME;LANG",
      foods.map((food) => `${food.id};${food.name};FI`),
    ),
  );
  writeFileSync(
    join(dir, "foodname_SV.csv"),
    csv(
      "FOODID;FOODNAME;LANG",
      foods.map((food) => `${food.id};${food.name};SV`),
    ),
  );
  writeFileSync(
    join(dir, "component_value.csv"),
    csv(
      "FOODID;EUFDNAME;BESTLOC;ACQTYPE;METHTYPE;METHIND",
      foods.flatMap((food) => [
        `${food.id};ENERC;418.4;;;`,
        `${food.id};FAT;7;;;`,
        `${food.id};PROT;13;;;`,
        `${food.id};CHOAVL;58;;;`,
      ]),
    ),
  );
  writeFileSync(
    join(dir, "fuclass_EN.csv"),
    csv("THSCODE;DESCRIPT;LANG", ["MILK;Milk;EN", "DAIRY;Dairy;EN"]),
  );
  writeFileSync(
    join(dir, "food.csv"),
    csv(
      "FOODID;FOODNAME;FOODTYPE;PROCESS;EDPORT;IGCLASS;IGCLASSP;FUCLASS;FUCLASSP",
      foods.map(
        (food) => `${food.id};${food.name};FOOD;RAW;100;MILK;MILK;MILK;DAIRY`,
      ),
    ),
  );
  writeFileSync(
    join(dir, "foodunit_EN.csv"),
    csv("THSCODE;DESCRIPT;LANG", ["DL;decilitre;EN"]),
  );
  writeFileSync(
    join(dir, "foodaddunit.csv"),
    csv(
      "FOODID;FOODUNIT;MASS",
      foods.map((food) => `${food.id};DL;${food.grams}`),
    ),
  );
}

async function importPackage(
  foods: { id: number; name: string; grams: string }[],
) {
  const dir = mkdtempSync(join(tmpdir(), "fineli-fixture-"));
  const zip = join(dir, "Fineli_Rel20.zip");

  try {
    writePackage(dir, foods);
    execFileSync("zip", ["-q", zip, ...foodsCsvNames()], { cwd: dir });
    mkdirSync(join(process.cwd(), "data", "fineli"), { recursive: true });
    copyFileSync(zip, zipPath);
    await runImport();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runImport() {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--experimental-strip-types",
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        "scripts/import-fineli.mts",
      ],
      {
        cwd: process.cwd(),
        env: process.env,
      },
    );
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(stderr || stdout || "Fineli import timed out."));
    }, 15_000);

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
      if (stdout.includes("Loaded Fineli release")) {
        clearTimeout(timer);
        child.kill("SIGTERM");
        resolve();
      }
    });
    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("exit", (code) => {
      if (stdout.includes("Loaded Fineli release")) {
        return;
      }

      clearTimeout(timer);
      reject(
        new Error(stderr || stdout || `Fineli import exited with ${code}.`),
      );
    });
  });
}

function foodsCsvNames() {
  return [
    "foodname_EN.csv",
    "foodname_FI.csv",
    "foodname_SV.csv",
    "component_value.csv",
    "fuclass_EN.csv",
    "food.csv",
    "foodunit_EN.csv",
    "foodaddunit.csv",
  ];
}

async function nutrientValue(foodId: number, component: string) {
  const result = await query<{ value: string | null }>(
    `SELECT value::text AS value
     FROM fineli_component_value
     WHERE food_id = $1 AND component = $2`,
    [foodId, component],
  );
  return result.rows[0]?.value ?? null;
}

async function householdGrams(foodId: number) {
  const result = await query<{ grams: string; name: string }>(
    `SELECT fu.grams::text AS grams, u.name
     FROM fineli_food_unit fu
     JOIN fineli_unit u ON u.code = fu.code
     WHERE fu.food_id = $1 AND fu.code = 'DL'`,
    [foodId],
  );
  return result.rows[0] ?? null;
}

async function restoreSeedFood() {
  await query("DELETE FROM meal_item");
  await query("DELETE FROM meal");
  await query("DELETE FROM portion");
  await query("DELETE FROM saved_ingredient");
  await query("DELETE FROM fineli_food_unit");
  await query("DELETE FROM fineli_unit");
  await query("DELETE FROM fineli_component_value");
  await query("DELETE FROM fineli_food");
  await query(
    `INSERT INTO fineli_food (id, name_en, name_fi, name_sv)
     VALUES (1, 'Oat flakes', 'Kaurahiutale', 'Havregryn')`,
  );
  await query(
    `INSERT INTO fineli_component_value (food_id, component, value)
     VALUES
       (1, 'ENERC', 418.4),
       (1, 'FAT', 7),
       (1, 'PROT', 13),
       (1, 'CHOAVL', 58)`,
  );
}

describe("Fineli reimport", () => {
  beforeAll(() => {
    loadLocalEnv();
  });

  afterAll(async () => {
    rmSync(zipPath, { force: true });
    await restoreSeedFood();
  }, 20_000);

  test("keeps nutrients and household units for referenced foods", async () => {
    await query("DELETE FROM meal_item");
    await query("DELETE FROM meal");
    await query("DELETE FROM portion");
    await query("DELETE FROM saved_ingredient");

    await importPackage([
      { id: savedFoodId, name: "Saved milk", grams: "150" },
      { id: portionFoodId, name: "Portion milk", grams: "160" },
      { id: mealFoodId, name: "Meal milk", grams: "170" },
      { id: droppedFoodId, name: "Dropped milk", grams: "180" },
    ]);

    const userId = "11111111-1111-4111-8111-111111111111";
    const portionId = "22222222-2222-4222-8222-222222222222";
    const mealId = "33333333-3333-4333-8333-333333333333";
    const mealItemId = "44444444-4444-4444-8444-444444444444";

    await query("DELETE FROM users WHERE email = $1 OR id = $2", [
      "fineli-reimport@example.com",
      userId,
    ]);
    await query(
      `INSERT INTO users (id, email, password_hash)
       VALUES ($1, $2, $3)`,
      [userId, "fineli-reimport@example.com", "unused"],
    );
    await query(
      `INSERT INTO saved_ingredient (user_id, food_id)
       VALUES ($1, $2)`,
      [userId, savedFoodId],
    );
    await query(
      `INSERT INTO portion (id, user_id, food_id, name, grams)
       VALUES ($1, $2, $3, $4, $5)`,
      [portionId, userId, portionFoodId, "milk glass", 200],
    );
    await query(`INSERT INTO meal (id, user_id, name) VALUES ($1, $2, $3)`, [
      mealId,
      userId,
      "Breakfast",
    ]);
    await query(
      `INSERT INTO meal_item (id, meal_id, food_id, quantity)
       VALUES ($1, $2, $3, 1)`,
      [mealItemId, mealId, mealFoodId],
    );

    await importPackage([
      { id: replacementFoodId, name: "New milk", grams: "100" },
    ]);

    for (const foodId of [savedFoodId, portionFoodId, mealFoodId]) {
      expect(await nutrientValue(foodId, "ENERC")).toBe("418.4");
      expect(await nutrientValue(foodId, "FAT")).toBe("7");
      expect(await nutrientValue(foodId, "PROT")).toBe("13");
      expect(await nutrientValue(foodId, "CHOAVL")).toBe("58");
      const grams =
        foodId === savedFoodId ? 150 : foodId === portionFoodId ? 160 : 170;
      expect(await householdGrams(foodId)).toEqual({
        grams: String(grams),
        name: "decilitre",
      });

      const detail = await getFood(foodId);
      expect(detail).toMatchObject({
        food: {
          id: foodId,
          kcal: 100,
        },
      });
      if ("food" in detail) {
        expect(detail.food.nutrients.map((item) => item.label)).toEqual([
          "Fat",
          "Protein",
          "Carbs",
        ]);
        expect(detail.food.units).toEqual([
          {
            code: "DL",
            label: `1 decilitre (${grams} g)`,
            grams,
          },
        ]);
      }
    }

    const dropped = await query("SELECT id FROM fineli_food WHERE id = $1", [
      droppedFoodId,
    ]);
    expect(dropped.rows).toEqual([]);
    expect(await nutrientValue(droppedFoodId, "ENERC")).toBeNull();
    expect(await householdGrams(droppedFoodId)).toBeNull();

    const replacement = await getFood(replacementFoodId);
    expect(replacement).toMatchObject({
      food: { id: replacementFoodId, name: "New milk", kcal: 100 },
    });
  }, 30_000);
});
