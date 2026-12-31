import { resetE2eDatabase } from "./reset-db";

export default async function globalSetup() {
  await resetE2eDatabase();
}
