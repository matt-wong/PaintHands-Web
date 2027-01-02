import { api } from "./api";
import type { Adjustments, ImageResult, PinnedImage, Project } from "./types";

// All saving and loading of projects and pins happens in this file. The server
// (server/app.ts) keeps them in its database.

// A unique id. randomUUID only exists on secure (https or localhost) pages, so
// there's a fallback for others.
export function newId(): string {
  return (
    crypto.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

// The person's projects, the one opened most recently first
export function listProjects(): Promise<Project[]> {
  return api("/projects");
}

// Notes that a project was opened, so it opens first next time
export function openProject(projectId: string): Promise<void> {
  return api(`/projects/${projectId}/open`, "POST");
}

// A project's pins, oldest first
export function listPins(projectId: string): Promise<PinnedImage[]> {
  return api(`/projects/${projectId}/pins`);
}

// Pins an image to a project, with nothing adjusted
export function addPin(projectId: string, image: ImageResult): Promise<PinnedImage> {
  return api(`/projects/${projectId}/pins`, "POST", image);
}

// Removes a pin. Returns whether another pin still shows the same picture.
export async function deletePin(pinId: string): Promise<boolean> {
  const answer = await api<{ pictureStillUsed: boolean }>(`/pins/${pinId}`, "DELETE");
  return answer.pictureStillUsed;
}

// Dragging a slider changes a pin's settings many times a second, so they wait
// here until it pauses, and only the latest are saved
const unsaved = new Map<string, Adjustments>();
let timer: ReturnType<typeof setTimeout> | undefined;
let lastSave: Promise<unknown> = Promise.resolve();

export function updatePinAdjust(
  pinId: string,
  adjust: Adjustments,
  onError: (err: unknown) => void,
): void {
  unsaved.set(pinId, adjust);
  clearTimeout(timer);
  timer = setTimeout(() => saveAdjusts().catch(onError), 300);
}

// Saves any settings still waiting. Each save waits for the one before, so an
// older one can't arrive last.
export function saveAdjusts(): Promise<unknown> {
  clearTimeout(timer);
  const changes = [...unsaved];
  unsaved.clear();
  lastSave = lastSave
    .catch(() => {})
    .then(() =>
      Promise.all(changes.map(([id, adjust]) => api(`/pins/${id}`, "PATCH", adjust))),
    );
  return lastSave;
}
