import type { ImageResult, SearchResponse } from "../src/types";

// The API keys. They live only on the server (in .env), never in the page.
export type Env = {
  UNSPLASH_ACCESS_KEY?: string;
  PIXABAY_API_KEY?: string;
};

// How many images one page of results shows: fills a 7 x 3 grid. Each site
// gives its share, so going to the next page never skips any images.
const UNSPLASH_PER_PAGE = 11;
const PIXABAY_PER_PAGE = 10;

// Pixabay only lets a search reach its first 500 images
const PIXABAY_MAX_PAGE = Math.floor(500 / PIXABAY_PER_PAGE);

// One site's page of images, and whether it has more after this page
type SourcePage = { images: ImageResult[]; hasMore: boolean };

// Unsplash and Pixabay each send their own shape of data, so read it loosely
type Json = any;

function apiKey(env: Env, name: keyof Env): string {
  const key = env[name]?.trim();
  if (!key) throw new Error(`${name} is not set`);
  return key;
}

// Pixabay asks apps to remember its answers for 24 hours. Unsplash's searches are
// remembered too, to save on its request limit.
const DAY = 24 * 60 * 60 * 1000;
const cache = new Map<string, { data: Json; expires: number }>();

async function fetchJson(
  endpoint: string,
  params: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Json> {
  const url = `${endpoint}?${new URLSearchParams(params)}`;
  const saved = cache.get(url);
  if (saved && saved.expires > Date.now()) return saved.data;
  // Pixabay turns away requests that don't say what program is asking
  // (it answers "429 Too Many Requests"), so always name the app
  const res = await fetch(url, {
    headers: { "User-Agent": "PaintHands", ...headers },
  });
  if (!res.ok) throw new Error(`returned ${res.status} ${res.statusText}`);
  const data = await res.json();
  // Unsplash's random photos have no page, and should be new every time
  if ("page" in params) {
    cache.set(url, { data, expires: Date.now() + DAY });
    // Full: the first is the oldest
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  return data;
}

// With no search term, asks for random photos instead (which have no pages:
// every call is a fresh batch)
async function unsplash(
  env: Env,
  page: number,
  query?: string,
): Promise<SourcePage> {
  const headers = {
    Authorization: `Client-ID ${apiKey(env, "UNSPLASH_ACCESS_KEY")}`,
  };
  let photos: Json[];
  // Random has no More: every call is just a fresh batch
  let hasMore = false;
  if (query) {
    // Search wraps the photos in a "results" field, with the number of pages
    const data = await fetchJson(
      "https://api.unsplash.com/search/photos",
      { query, page: String(page), per_page: String(UNSPLASH_PER_PAGE) },
      headers,
    );
    photos = data.results ?? [];
    hasMore = page < (data.total_pages ?? 0);
  } else {
    // Random sends back just the list of photos
    photos = await fetchJson(
      "https://api.unsplash.com/photos/random",
      { count: String(UNSPLASH_PER_PAGE) },
      headers,
    );
  }
  const images = (photos ?? []).map((photo) => ({
    id: `unsplash-${photo.id}`,
    title: photo.alt_description ?? "",
    thumbnail: photo.urls?.small ?? "",
    url: photo.urls?.regular ?? "",
    creator: photo.user?.name ?? "",
    source: "Unsplash",
    page_url: photo.links?.html ?? "",
    download_location: photo.links?.download_location,
  }));
  return { images, hasMore };
}

// Pixabay has no random option. With no search term it lists its most popular
// images, up to 500, so random picks one of the pages within those 500.
async function pixabay(
  env: Env,
  page: number,
  query?: string,
): Promise<SourcePage> {
  // Asking past image 500 is an error, so stop there
  if (query && page > PIXABAY_MAX_PAGE) return { images: [], hasMore: false };
  const params: Record<string, string> = {
    // Pixabay takes its key as a URL parameter rather than a header
    key: apiKey(env, "PIXABAY_API_KEY"),
    image_type: "photo",
    per_page: String(PIXABAY_PER_PAGE),
  };
  if (query) {
    params.q = query;
    params.page = String(page);
  } else {
    params.page = String(Math.floor(Math.random() * PIXABAY_MAX_PAGE) + 1);
  }

  const data = await fetchJson("https://pixabay.com/api/", params);
  const images = (data.hits ?? []).map((photo: Json) => ({
    id: `pixabay-${photo.id}`,
    title: photo.tags ?? "",
    thumbnail: photo.webformatURL ?? "",
    url: photo.largeImageURL ?? "",
    creator: photo.user ?? "",
    source: "Pixabay",
    page_url: photo.pageURL ?? "",
  }));
  const reachable = Math.min(data.totalHits ?? 0, 500);
  return {
    images,
    // Random has no More
    hasMore: !!query && page * PIXABAY_PER_PAGE < reachable,
  };
}

// One page of results (page 1 first). With no search term, sends one batch of
// random images instead, with no further pages.
export async function searchImages(
  env: Env,
  page: number,
  query?: string,
): Promise<SearchResponse> {
  const sources = [
    { name: "Unsplash", search: unsplash },
    { name: "Pixabay", search: pixabay },
  ];
  // Ask both sites at the same time; one failing doesn't stop the other
  const outcomes = await Promise.allSettled(
    sources.map(({ search }) => search(env, page, query)),
  );

  const lists: ImageResult[][] = [];
  const errors: string[] = [];
  let hasMore = false;
  outcomes.forEach((outcome, i) => {
    if (outcome.status === "fulfilled") {
      lists.push(outcome.value.images);
      if (outcome.value.hasMore) hasMore = true;
    }
    else
      errors.push(
        `${sources[i].name}: ${outcome.reason?.message ?? outcome.reason}`,
      );
  });

  // Alternate between the sources: one from each list in turn
  const results: ImageResult[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) if (list[i]) results.push(list[i]);
  }

  return { results, errors, hasMore };
}

// Tells Unsplash a photo was used, which its rules ask for
export async function reportDownload(env: Env, address: string): Promise<void> {
  const res = await fetch(address, {
    headers: { Authorization: `Client-ID ${apiKey(env, "UNSPLASH_ACCESS_KEY")}` },
    // Never takes our key to another address
    redirect: "error",
  });
  if (!res.ok) throw new Error(`Unsplash returned ${res.status} for a download`);
}
