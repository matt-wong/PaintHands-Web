import pg from "pg";

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
// The pool replaces a connection that drops. Without this, the server would stop.
pool.on("error", (err) => console.error("Database connection lost:", err.message));
