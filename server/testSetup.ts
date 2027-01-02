import { runner } from "node-pg-migrate";
import pg from "pg";

const databaseUrl =
  "postgres://painthands:painthands_local@127.0.0.1:5432/painthands_test";

// Runs before the tests: empties the test database and creates its tables
export default async function setup() {
  const db = new pg.Client(databaseUrl);
  await db.connect();
  await db.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  await db.query("GRANT USAGE ON SCHEMA public TO painthands_app");
  await db.end();
  await runner({
    databaseUrl,
    dir: "db/migrations",
    direction: "up",
    migrationsTable: "pgmigrations",
    log: () => {},
  });
}
