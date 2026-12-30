import { Hono } from "hono";
import { searchImages } from "./search";

export const app = new Hono().basePath("/api");

// /api/search?q=red+apples&page=2, or /api/search alone for random images
app.get("/search", async (c) => {
  const query = c.req.query("q")?.trim() || undefined;
  const page = Math.max(1, Number(c.req.query("page")) || 1);
  return c.json(await searchImages(process.env, page, query));
});
