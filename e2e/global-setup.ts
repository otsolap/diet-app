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

export default async function globalSetup() {
  loadLocalEnv();
  await query("DELETE FROM meal_item");
  await query("DELETE FROM meal");
  await query("DELETE FROM portion");
  await query("DELETE FROM saved_ingredient");
  await query("DELETE FROM sessions");
  await query("DELETE FROM invites");
  await query("DELETE FROM users");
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
