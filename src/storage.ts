import {
  DEFAULT_ADJUSTMENTS,
  type Adjustments,
  type ImageResult,
  type ImageRow,
  type PinnedImage,
  type PinRow,
  type Project,
  type ProjectRow,
  type UserRow,
} from "./types";

// All saving and loading of people, projects and pins happens in this file.
//
// For now everything is saved in the browser's storage (localStorage), but laid
// out like the tables of a SQL database, so it can move to one later (likely
// Cloudflare D1). Each table is saved under its own name as a list of flat
// rows, with the same columns the database will have:
//
//   users     id, name, created_at
//   projects  id, user_id -> users, name, created_at, last_opened_at
//   images    id, user_id -> users, source_id, source, title, thumbnail_url,
//             url, creator, page_url, has_saved_copy, created_at
//             (one per picture a person has pinned; pinning it again reuses it)
//   pins      id, project_id -> projects, image_id -> images,
//             brightness, contrast, saturation, hue, created_at
//
// Every function below is async (returns a Promise) even though localStorage
// answers straight away, so each one can later become a request to the server
// without changing the code that uses it.

type Tables = {
  users: UserRow;
  projects: ProjectRow;
  images: ImageRow;
  pins: PinRow;
};

// A unique id for a new row. randomUUID only exists on secure (https or
// localhost) pages, so there's a fallback for others.
export function newId(): string {
  return (
    crypto.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function now(): string {
  return new Date().toISOString();
}

// All the rows of one table, or none
function readTable<T extends keyof Tables>(table: T): Tables[T][] {
  try {
    const rows = JSON.parse(localStorage.getItem(`painthands.${table}`) ?? "[]");
    return Array.isArray(rows) ? rows : [];
  } catch {
    // Storage is blocked (e.g. a private window) or the data can't be read
    return [];
  }
}

function writeTable<T extends keyof Tables>(table: T, rows: Tables[T][]): void {
  try {
    localStorage.setItem(`painthands.${table}`, JSON.stringify(rows));
  } catch (err) {
    // Storage is blocked or full; things still work until the page reloads
    console.warn(`Couldn't save ${table}:`, err);
  }
}

// Quick stand-in until there's a login: the first person saved, or a new one
export async function getCurrentUser(): Promise<UserRow> {
  const users = readTable("users");
  if (users.length > 0) return users[0];
  const user: UserRow = { id: newId(), name: "Matthew", created_at: now() };
  writeTable("users", [user]);
  return user;
}

// A person's projects, the one opened most recently first. Someone with none
// yet gets one to start with.
export async function listProjects(userId: string): Promise<Project[]> {
  let projects = readTable("projects");
  let own = projects.filter((p) => p.user_id === userId);
  if (own.length === 0) {
    const first: ProjectRow = {
      id: newId(),
      user_id: userId,
      name: "My first project",
      created_at: now(),
      last_opened_at: now(),
    };
    projects = [...projects, first];
    writeTable("projects", projects);
    own = [first];
  }
  return own
    .sort((a, b) => b.last_opened_at.localeCompare(a.last_opened_at))
    .map((p) => ({ id: p.id, name: p.name }));
}

// Notes that a project was opened, so it opens first next time
export async function openProject(projectId: string): Promise<void> {
  writeTable(
    "projects",
    readTable("projects").map((p) =>
      p.id === projectId ? { ...p, last_opened_at: now() } : p,
    ),
  );
}

// A pin and its image as the page uses them
function toPinnedImage(pin: PinRow, image: ImageRow): PinnedImage {
  return {
    id: pin.id,
    imageId: image.id,
    image: {
      id: image.source_id,
      title: image.title,
      thumbnail: image.thumbnail_url,
      url: image.url,
      creator: image.creator,
      source: image.source,
      page_url: image.page_url,
      saved: image.has_saved_copy === 1,
    },
    // A setting missing from an older row counts as unchanged
    adjust: {
      brightness: pin.brightness ?? DEFAULT_ADJUSTMENTS.brightness,
      contrast: pin.contrast ?? DEFAULT_ADJUSTMENTS.contrast,
      saturation: pin.saturation ?? DEFAULT_ADJUSTMENTS.saturation,
      hue: pin.hue ?? DEFAULT_ADJUSTMENTS.hue,
    },
  };
}

// A project's pins, oldest first
export async function listPins(projectId: string): Promise<PinnedImage[]> {
  const images = new Map(readTable("images").map((i) => [i.id, i]));
  return readTable("pins")
    .filter((p) => p.project_id === projectId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .flatMap((p) => {
      const image = images.get(p.image_id);
      // Skip a pin whose image is missing (damaged data)
      return image ? [toPinnedImage(p, image)] : [];
    });
}

// Pins an image to a project, with nothing adjusted. An image this person has
// pinned before reuses its saved row.
export async function addPin(
  userId: string,
  projectId: string,
  result: ImageResult,
): Promise<PinnedImage> {
  const images = readTable("images");
  let image = images.find(
    (i) => i.user_id === userId && i.source_id === result.id,
  );
  if (!image) {
    image = {
      id: newId(),
      user_id: userId,
      source_id: result.id,
      source: result.source,
      title: result.title,
      thumbnail_url: result.thumbnail,
      url: result.url,
      creator: result.creator,
      page_url: result.page_url,
      has_saved_copy: result.saved ? 1 : 0,
      created_at: now(),
    };
    writeTable("images", [...images, image]);
  }

  const pin: PinRow = {
    id: newId(),
    project_id: projectId,
    image_id: image.id,
    ...DEFAULT_ADJUSTMENTS,
    created_at: now(),
  };
  writeTable("pins", [...readTable("pins"), pin]);
  return toPinnedImage(pin, image);
}

export async function updatePinAdjust(
  pinId: string,
  adjust: Adjustments,
): Promise<void> {
  writeTable(
    "pins",
    readTable("pins").map((p) => (p.id === pinId ? { ...p, ...adjust } : p)),
  );
}

// Removes a pin. If no other pin shows its image any more, the image is
// removed too and returned, so its saved picture can be deleted.
export async function deletePin(pinId: string): Promise<ImageResult | null> {
  const pins = readTable("pins");
  const pin = pins.find((p) => p.id === pinId);
  if (!pin) return null;
  const remaining = pins.filter((p) => p.id !== pinId);
  writeTable("pins", remaining);

  if (remaining.some((p) => p.image_id === pin.image_id)) return null;
  const images = readTable("images");
  const image = images.find((i) => i.id === pin.image_id);
  if (!image) return null;
  writeTable(
    "images",
    images.filter((i) => i.id !== image.id),
  );
  return toPinnedImage(pin, image).image;
}
