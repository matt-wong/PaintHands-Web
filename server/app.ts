import { Hono } from "hono";
import { auth } from "./auth";
import { searchImages } from "./search";

export const app = new Hono<{ Variables: { userId: string } }>().basePath("/api");

app.all("/auth/*", (c) => auth.handler(c.req.raw));

// Everything below needs someone signed in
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
