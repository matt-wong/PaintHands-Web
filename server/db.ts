import pg from "pg";

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
// The pool replaces a connection that drops. Without this, the server would stop.
pool.on("error", (err) => console.error("Database connection lost:", err.message));

// Runs queries as one transaction: all of them are saved, or none. Each person's
// transactions take turns, so two at once can't act on out-of-date answers.
export async function transaction<T>(
  userId: string,
  run: (db: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId]);
    const result = await run(db);
    await db.query("COMMIT");
    db.release();
    return result;
  } catch (err) {
    // Closing the connection undoes everything
    db.release(true);
    throw err;
  }
}
