import { Hono } from "hono";
import { z } from "zod";
import type { PinnedImage, Project } from "../src/types";
import { auth } from "./auth";
import { pool, transaction } from "./db";
import { reportDownload, searchImages } from "./search";

const uuid = z.uuid();
const address = z.url({ protocol: /^https?$/ }).or(z.literal(""));
const imageSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  thumbnail: address,
  url: address,
  creator: z.string(),
  source: z.enum(["Unsplash", "Pixabay", "Pasted"]),
  page_url: address,
  saved: z.boolean().default(false),
  // Our Unsplash key is sent to this address, so it has to be Unsplash's
  download_location: z.string().startsWith("https://api.unsplash.com/photos/").optional(),
});
const percent = z.int().min(0).max(200);
const adjustSchema = z.object({
  brightness: percent,
  contrast: percent,
  saturation: percent,
  hue: z.int().min(-180).max(180),
});

// Selects a pin in the shape the page uses
const PINNED_IMAGE = `
  id,
  json_build_object(
    'id', source_id, 'title', title, 'thumbnail', thumbnail_url, 'url', url,
    'creator', creator, 'source', source, 'page_url', page_url,
    'saved', has_saved_copy) AS image,
  json_build_object(
    'brightness', brightness, 'contrast', contrast,
    'saturation', saturation, 'hue', hue) AS adjust`;

export const app = new Hono<{ Variables: { userId: string } }>().basePath("/api");

app.onError((err, c) => {
  if (err instanceof z.ZodError || err instanceof SyntaxError) {
    return c.json({ error: "Invalid request" }, 400);
  }
  console.error(err);
  return c.json({ error: "Server error" }, 500);
});

app.all("/auth/*", (c) => auth.handler(c.req.raw));

// Everything below needs someone signed in. Every query checks the project or
// pin is theirs; if not, the answer is the same as if it didn't exist.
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

app.get("/projects/:id/pins", async (c) => {
  const projectId = uuid.parse(c.req.param("id"));
  const project = await pool.query(
    "SELECT 1 FROM projects WHERE id = $1 AND user_id = $2",
    [projectId, c.get("userId")],
  );
  if (!project.rowCount) return c.notFound();
  const { rows } = await pool.query<PinnedImage>(
    `SELECT ${PINNED_IMAGE} FROM pins WHERE project_id = $1 ORDER BY created_at`,
    [projectId],
  );
  return c.json(rows);
});

app.post("/projects/:id/pins", async (c) => {
  const projectId = uuid.parse(c.req.param("id"));
  const image = imageSchema.parse(await c.req.json());
  const { rows } = await pool.query<PinnedImage>(
    `INSERT INTO pins (project_id, source_id, source, title, creator,
                       page_url, thumbnail_url, url, has_saved_copy)
     SELECT id, $3, $4, $5, $6, $7, $8, $9, $10
     FROM projects WHERE id = $1 AND user_id = $2
     RETURNING ${PINNED_IMAGE}`,
    [
      projectId, c.get("userId"), image.id, image.source, image.title,
      image.creator, image.page_url, image.thumbnail, image.url, image.saved,
    ],
  );
  if (!rows.length) return c.notFound();

  if (image.download_location) {
    reportDownload(process.env, image.download_location).catch(console.warn);
  }
  return c.json(rows[0], 201);
});

app.patch("/pins/:id", async (c) => {
  const pinId = uuid.parse(c.req.param("id"));
  const adjust = adjustSchema.parse(await c.req.json());
  const { rowCount } = await pool.query(
    `UPDATE pins SET brightness = $3, contrast = $4, saturation = $5, hue = $6
     FROM projects
     WHERE pins.id = $1 AND projects.id = project_id AND user_id = $2`,
    [pinId, c.get("userId"), adjust.brightness, adjust.contrast, adjust.saturation, adjust.hue],
  );
  return rowCount ? c.body(null, 204) : c.notFound();
});

// Also says whether another of their pins, in any project, shows the picture
app.delete("/pins/:id", async (c) => {
  const pinId = uuid.parse(c.req.param("id"));
  const userId = c.get("userId");
  const answer = await transaction(userId, async (db) => {
    const deleted = await db.query(
      `DELETE FROM pins USING projects
       WHERE pins.id = $1 AND projects.id = project_id AND user_id = $2
       RETURNING source_id`,
      [pinId, userId],
    );
    if (!deleted.rowCount) return null;
    const others = await db.query(
      `SELECT 1 FROM pins JOIN projects ON projects.id = project_id
       WHERE user_id = $1 AND source_id = $2 LIMIT 1`,
      [userId, deleted.rows[0].source_id],
    );
    return { pictureStillUsed: others.rowCount === 1 };
  });
  return answer ? c.json(answer) : c.notFound();
});
