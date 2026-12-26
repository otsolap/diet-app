import { randomUUID } from "node:crypto";
import { query } from "@/src/lib/db";
import type { FoodListEntry } from "@/src/lib/food-list";
import type { FoodNutrient } from "@/src/lib/food-search";
import { parseUuid } from "@/src/lib/id";
import {
  amountLabel,
  DETAIL_NUTRIENTS,
  gramsLabel,
  kcalFromKj,
  shareLabel,
} from "@/src/lib/nutrition";

export type PortionHit = {
  id: string;
  name: string;
  grams: number;
  kcal: number | null;
  foodId: number;
  foodName: string;
  foodUseClass: string | null;
  foodUseParent: string | null;
};

export type PortionDetail = PortionHit & {
  gramsLabel: string;
  nutrients: FoodNutrient[];
};

type PortionRow = {
  id: string;
  name: string;
  grams: string;
  food_id: number;
  food_name: string | null;
  energy_kj: string | null;
  food_use_class: string | null;
  food_use_parent: string | null;
};

function scaleKcal(per100: number | null, grams: number) {
  if (per100 === null) {
    return null;
  }

  return Math.round((per100 * grams) / 100);
}

export function portionId(value: string) {
  return parseUuid(value);
}

export function portionName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 80) {
    return null;
  }

  return name;
}

export function portionGrams(value: string) {
  const text = value.trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const grams = Number(text);
  if (!Number.isFinite(grams) || grams <= 0) {
    return null;
  }

  return grams;
}

function hitsFromRows(rows: PortionRow[]) {
  return rows.flatMap((row) => {
    const hit = hitFromRow(row);
    return hit ? [hit] : [];
  });
}

function hitFromRow(row: PortionRow): PortionHit | null {
  const grams = Number(row.grams);
  if (!row.food_name || !Number.isFinite(grams) || grams <= 0) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    grams,
    kcal: scaleKcal(kcalFromKj(row.energy_kj), grams),
    foodId: row.food_id,
    foodName: row.food_name,
    foodUseClass: row.food_use_class,
    foodUseParent: row.food_use_parent,
  };
}

const PORTION_SELECT = `
  SELECT
    p.id,
    p.name,
    p.grams::text AS grams,
    p.food_id,
    NULLIF(btrim(f.name_en), '') AS food_name,
    v.value::text AS energy_kj,
    c.name AS food_use_class,
    c.parent_name AS food_use_parent
  FROM portion p
  JOIN fineli_food f ON f.id = p.food_id
  LEFT JOIN fineli_component_value v
    ON v.food_id = f.id AND v.component = 'ENERC'
  LEFT JOIN fineli_food_use_class c
    ON c.code = f.food_use_class
`;

export function portionEntry(portion: PortionHit): FoodListEntry {
  const weight = gramsLabel(portion.grams);

  return {
    id: portion.foodId,
    listKey: `portion:${portion.id}`,
    href: `/portions/${portion.id}`,
    name: portion.name,
    kcal: portion.kcal,
    foodUseClass: portion.foodUseClass,
    foodUseParent: portion.foodUseParent,
    gramsLabel: weight,
    idLabel: weight,
    kind: "portion",
    portionId: portion.id,
  };
}

export async function searchPortions(userId: string, term: string) {
  const trimmed = term.trim();
  if (!trimmed || trimmed.length > 80) {
    return [];
  }

  const result = await query<PortionRow>(
    `${PORTION_SELECT}
     WHERE p.user_id = $1
       AND (
         strpos(lower(p.name), lower($2)) > 0
         OR strpos(lower(f.name_en), lower($2)) > 0
         OR strpos(lower(f.name_fi), lower($2)) > 0
         OR strpos(lower(f.name_sv), lower($2)) > 0
       )
     ORDER BY p.created_at DESC
     LIMIT 40`,
    [userId, trimmed],
  );

  return hitsFromRows(result.rows);
}

export async function listPortions(userId: string) {
  const result = await query<PortionRow>(
    `${PORTION_SELECT}
     WHERE p.user_id = $1
     ORDER BY p.created_at DESC`,
    [userId],
  );

  return hitsFromRows(result.rows);
}

export async function getPortion(
  userId: string,
  id: string,
): Promise<PortionDetail | null> {
  const result = await query<PortionRow>(
    `${PORTION_SELECT}
     WHERE p.id = $1 AND p.user_id = $2`,
    [id, userId],
  );
  const hit = result.rows[0] ? hitFromRow(result.rows[0]) : null;
  if (!hit) {
    return null;
  }

  const per100Kcal = kcalFromKj(result.rows[0]?.energy_kj ?? null);
  const values = await query<{ component: string; value: string | null }>(
    `SELECT component, value::text AS value
     FROM fineli_component_value
     WHERE food_id = $1 AND component = ANY($2::text[])`,
    [hit.foodId, DETAIL_NUTRIENTS.map((item) => item.code)],
  );
  const byCode = new Map(
    values.rows.map((item) => [item.component, item.value]),
  );

  return {
    ...hit,
    gramsLabel: gramsLabel(hit.grams),
    nutrients: DETAIL_NUTRIENTS.flatMap((item) => {
      const raw = byCode.get(item.code);
      if (raw === undefined || raw === null) {
        return [];
      }

      const per100 = Number(raw);
      if (!Number.isFinite(per100)) {
        return [];
      }

      return [
        {
          label: item.label,
          amount: amountLabel((per100 * hit.grams) / 100),
          share: shareLabel(per100, item.kcalPerGram, per100Kcal),
        },
      ];
    }),
  };
}

export async function createPortion(
  userId: string,
  foodId: number,
  name: string,
  grams: number,
) {
  const food = await query("SELECT 1 AS found FROM fineli_food WHERE id = $1", [
    foodId,
  ]);
  if (!food.rows[0]) {
    return null;
  }

  const id = randomUUID();
  await query(
    `INSERT INTO portion (id, user_id, food_id, name, grams)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, userId, foodId, name, grams],
  );

  return id;
}

export async function updatePortion(
  userId: string,
  id: string,
  name: string,
  grams: number,
) {
  const result = await query(
    `UPDATE portion
     SET name = $3, grams = $4
     WHERE id = $1 AND user_id = $2`,
    [id, userId, name, grams],
  );

  return result.rowCount === 1;
}

export async function removePortion(userId: string, id: string) {
  const owned = await query(
    "SELECT 1 AS found FROM portion WHERE id = $1 AND user_id = $2",
    [id, userId],
  );
  if (!owned.rows[0]) {
    return "removed" as const;
  }

  const used = await query(
    "SELECT 1 AS found FROM meal_item WHERE portion_id = $1",
    [id],
  );
  if (used.rows[0]) {
    return "used" as const;
  }

  await query(
    `DELETE FROM portion
     WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );

  return "removed" as const;
}
