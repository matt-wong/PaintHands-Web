import { createAuthClient } from "better-auth/react";

export const auth = createAuthClient();

// Sends a request to our server and returns its answer
export async function api<T = void>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // Lets a save finish even if the page is closing
    keepalive: true,
  });
  // Their session ran out: reloading shows the sign-in screen
  if (res.status === 401) window.location.reload();
  if (!res.ok) throw new Error(`the server returned ${res.status}`);
  return res.status === 204 ? (undefined as T) : res.json();
}
