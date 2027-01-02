import { Hono } from "hono";
import { z } from "zod";
import type { Project } from "../src/types";
import { auth } from "./auth";
import { pool, transaction } from "./db";
import { searchImages } from "./search";

const uuid = z.uuid();

export const app = new Hono<{ Variables: { userId: string } }>().basePath("/api");

app.onError((err, c) => {
  if (err instanceof z.ZodError) return c.json({ error: "Invalid request" }, 400);
  console.error(err);
  return c.json({ error: "Server error" }, 500);
});

app.all("/auth/*", (c) => auth.handler(c.req.raw));

// Everything below needs someone signed in. Every query checks the project is
// theirs; if not, the answer is the same as if it didn't exist.
app.use(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Not signed in" }, 401);
  c.set("userId", session.user.id);
  await next();
});

// /api/search?q=red+apples&page=2, or /api/search alone for random images
app.get("/search", async (c) => {
  const query = c.req.query("q")?.trim() || undefined;
  const page = Math.max(1, Number(c.req.query("page")) || 1);
  return c.json(await searchImages(process.env, page, query));
});

// Last opened first. Someone with no projects gets one to start with.
app.get("/projects", async (c) => {
  const userId = c.get("userId");
  const projects = await transaction(userId, async (db) => {
    const found = await db.query<Project>(
      "SELECT id, name FROM projects WHERE user_id = $1 ORDER BY last_opened_at DESC",
      [userId],
    );
    if (found.rowCount) return found.rows;
    const added = await db.query<Project>(
      "INSERT INTO projects (user_id, name) VALUES ($1, 'My first project') RETURNING id, name",
      [userId],
    );
    return added.rows;
  });
  return c.json(projects);
});

app.post("/projects/:id/open", async (c) => {
  const { rowCount } = await pool.query(
    "UPDATE projects SET last_opened_at = now() WHERE id = $1 AND user_id = $2",
    [uuid.parse(c.req.param("id")), c.get("userId")],
  );
  return rowCount ? c.body(null, 204) : c.notFound();
});
