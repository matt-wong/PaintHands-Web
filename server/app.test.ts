import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import type { Project } from "../src/types";
import { app } from "./app";
import { pool } from "./db";

// These use the real sign-in code and a real Postgres. Only the answers from
// Google, Unsplash and Pixabay are made up.

const SITE = "http://localhost:5173";

// Who Google says is signing in
let googleProfile = {};

const fetchMock = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url.startsWith("https://oauth2.googleapis.com/token")) {
    const profile = Buffer.from(JSON.stringify(googleProfile)).toString("base64url");
    return Response.json({ access_token: "a", id_token: `e30.${profile}.x` });
  }
  if (url.includes("/photos/random")) return Response.json([{ id: "abc" }]);
  if (url.includes("/search/photos")) return Response.json({ results: [{ id: "abc" }] });
  if (url.includes("pixabay.com")) return Response.json({ hits: [{ id: 1 }] });
  return Response.json({});
});
vi.stubGlobal("fetch", fetchMock);
beforeEach(() => void fetchMock.mockClear());
// Opens every connection now, so requests made at once really do overlap
beforeAll(async () => {
  await Promise.all(Array.from({ length: 10 }, () => pool.query("SELECT pg_sleep(0.1)")));
});
afterAll(() => pool.end());

const callsTo = (part: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).includes(part));

const cookies = (res: Response) =>
  res.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");

// Goes to Google and back, like the browser does
async function signIn(email: string, email_verified = true) {
  googleProfile = { sub: email, name: "Ann", email, email_verified };
  const start = await app.request(`${SITE}/api/auth/sign-in/social`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: SITE },
    body: JSON.stringify({ provider: "google", callbackURL: "/" }),
  });
  const google = new URL((await start.json()).url);
  expect(google.searchParams.get("redirect_uri")).toBe(`${SITE}/api/auth/callback/google`);
  const back = await app.request(
    `${SITE}/api/auth/callback/google?code=c&state=${google.searchParams.get("state")}`,
    { headers: { Cookie: cookies(start) } },
  );
  return { goesTo: back.headers.get("location"), cookie: cookies(back) };
}

// Someone new who's signed in
async function newPerson() {
  const email = `${randomUUID()}@example.com`;
  process.env.ALLOWED_EMAILS = email;
  const { cookie } = await signIn(email);
  const send = (method: string, path: string, body?: unknown) =>
    app.request(`${SITE}/api${path}`, {
      method,
      headers: { Cookie: cookie, Origin: SITE, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  return {
    send,
    projects: async (): Promise<Project[]> => (await send("GET", "/projects")).json(),
    addProject: async (): Promise<string> => {
      const { rows } = await pool.query(
        `INSERT INTO projects (user_id, name)
         SELECT id, 'Another' FROM users WHERE email = $1 RETURNING id`,
        [email],
      );
      return rows[0].id;
    },
  };
}

test("only confirmed emails on the list can sign in", async () => {
  process.env.ALLOWED_EMAILS = "";
  expect((await signIn("ann@example.com")).goesTo).toMatch(/^\/\?error=not_allowed/);

  process.env.ALLOWED_EMAILS = "bob@example.com, Ann@Example.com";
  expect((await signIn("n@example.com")).goesTo).toMatch(/error=/);
  expect((await signIn("ann@example.com", false)).goesTo).toMatch(/error=/);
  expect((await pool.query("SELECT 1 FROM users WHERE email LIKE '%n@example.com'")).rowCount).toBe(0);

  expect((await signIn("ann@example.com")).goesTo).toBe("/");
  expect((await signIn("ann@example.com")).goesTo).toBe("/");
  expect((await pool.query("SELECT 1 FROM users WHERE email = 'ann@example.com'")).rowCount).toBe(1);

  // Taken off the list
  process.env.ALLOWED_EMAILS = "bob@example.com";
  expect((await signIn("ann@example.com")).goesTo).toMatch(/error=/);
});

test("everything needs someone signed in", async () => {
  for (const [method, path] of [
    ["GET", "/search?q=apples"],
    ["GET", "/projects"],
    ["POST", `/projects/${randomUUID()}/open`],
  ]) {
    expect((await app.request(`/api${path}`, { method })).status).toBe(401);
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

test("signing out ends the session", async () => {
  const me = await newPerson();
  expect((await me.send("POST", "/auth/sign-out", {})).status).toBe(200);
  expect((await me.send("GET", "/projects")).status).toBe(401);
});

test("several first visits at once add one project", async () => {
  const me = await newPerson();
  await Promise.all(Array.from({ length: 10 }, me.projects));
  expect(await me.projects()).toEqual([{ id: expect.any(String), name: "My first project" }]);
});

test("the project opened last comes first", async () => {
  const me = await newPerson();
  const [{ id: first }] = await me.projects();
  const another = await me.addProject();
  for (const id of [first, another]) {
    expect((await me.send("POST", `/projects/${id}/open`)).status).toBe(204);
    expect((await me.projects())[0].id).toBe(id);
  }
});

test("nobody can see or open someone else's project", async () => {
  const owner = await newPerson();
  const theirs = await owner.addProject();
  const other = await newPerson();
  expect((await other.projects()).map((p) => p.id)).not.toContain(theirs);
  expect((await other.send("POST", `/projects/${theirs}/open`)).status).toBe(404);
  expect((await other.send("POST", "/projects/nope/open")).status).toBe(400);
});

test("searches are remembered for 24 hours, but not Unsplash's random photos", async () => {
  const me = await newPerson();
  const search = async (path: string) => (await me.send("GET", path)).json();
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  const now = vi.spyOn(Date, "now");

  const first = await search("/search?q=apples");
  expect(first.results.map((r: { id: string }) => r.id)).toEqual(["unsplash-abc", "pixabay-1"]);
  expect(await search("/search?q=apples")).toEqual(first);
  expect(callsTo("/search/photos")).toHaveLength(1);
  expect(callsTo("pixabay.com")).toHaveLength(1);

  await search("/search");
  await search("/search");
  expect(callsTo("/photos/random")).toHaveLength(2);
  expect(callsTo("pixabay.com")).toHaveLength(2);

  now.mockReturnValue(Date.now() + 25 * 60 * 60 * 1000);
  await search("/search?q=apples");
  expect(callsTo("pixabay.com")).toHaveLength(3);
  vi.restoreAllMocks();
});

test("the API's database account can't change tables", async () => {
  await expect(pool.query("DROP TABLE projects")).rejects.toThrow("must be owner");
});
