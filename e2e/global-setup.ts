import { readFileSync } from "node:fs";
import { query } from "../src/lib/db";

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
    // CI sets DATABASE_URL and auth values on the job.
  }
}

function isConcurrentSchemaError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505" &&
    "constraint" in error &&
    error.constraint === "pg_type_typname_nsp_index"
  );
}

async function queryReady(text: string, values: unknown[] = []) {
  let lastError: unknown;

  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      return await query(text, values);
    } catch (error) {
      lastError = error;
      if (!isConcurrentSchemaError(error) || attempt === 7) {
        throw error;
      }

      await new Promise((resolve) => {
        setTimeout(resolve, 50 * (attempt + 1));
      });
    }
  }

  throw lastError;
}

export default async function globalSetup() {
  loadLocalEnv();
  await queryReady("DELETE FROM meal_item");
  await queryReady("DELETE FROM meal");
  await queryReady("DELETE FROM portion");
  await queryReady("DELETE FROM saved_ingredient");
  await queryReady("DELETE FROM sessions");
  await queryReady("DELETE FROM invites");
  await queryReady("DELETE FROM users");
  await queryReady("DELETE FROM fineli_component_value");
  await queryReady("DELETE FROM fineli_food");

  await queryReady(
    `INSERT INTO fineli_food (id, name_en, name_fi, name_sv)
     VALUES (1, 'Oat flakes', 'Kaurahiutale', 'Havregryn')`,
  );
  await queryReady(
    `INSERT INTO fineli_component_value (food_id, component, value)
     VALUES
       (1, 'ENERC', 418.4),
       (1, 'FAT', 7),
       (1, 'PROT', 13),
       (1, 'CHOAVL', 58)`,
  );
}
