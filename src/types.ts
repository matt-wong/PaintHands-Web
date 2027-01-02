// Shared by the page (src/) and the server (server/), so both agree on the shape

// One image from a search, whichever site it came from
export type ImageResult = {
  id: string;
  title: string;
  // Small version for the results grid
  thumbnail: string;
  // Larger version for viewing up close
  url: string;
  creator: string;
  source: string;
  // The image's own page on Unsplash or Pixabay
  page_url: string;
  // Set by the page once the picture itself is saved in this browser
  // (imageStore.ts), so it's shown from there instead of its web address
  saved?: boolean;
  // Unsplash only: the address the server calls when the photo is pinned
  download_location?: string;
};

// What /api/search sends back. A site that fails adds a message to `errors`
// while the other site's images still come through.
export type SearchResponse = {
  results: ImageResult[];
  errors: string[];
  // Whether asking for the next page would bring more images
  hasMore: boolean;
};

// How a pinned image is shown. These are settings applied on top of the
// original photo when it's displayed; the photo itself is never changed.
export type Adjustments = {
  brightness: number; // percent, 100 = unchanged
  contrast: number; // percent, 100 = unchanged
  saturation: number; // percent, 100 = unchanged
  hue: number; // degrees, 0 = unchanged
};

// A newly pinned image starts with nothing changed
export const DEFAULT_ADJUSTMENTS: Adjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
};

// One pinned image: the search result plus its own settings. The same image
// can be pinned more than once (to try different settings), so each pin has
// its own id, separate from the image's.
export type PinnedImage = {
  id: string;
  // The saved image this pin shows (a row in the images table, storage.ts)
  imageId: string;
  image: ImageResult;
  adjust: Adjustments;
};

// One project (a painting's reference board), as the page shows it
export type Project = {
  id: string;
  name: string;
};

// How things are saved: one type per table (see storage.ts). The names match
// the columns of the SQL database they'll move to, so they use_underscores.

export type UserRow = {
  id: string;
  name: string;
  created_at: string;
};

export type ProjectRow = {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  last_opened_at: string;
};

export type ImageRow = {
  id: string;
  user_id: string;
  source_id: string;
  source: string;
  title: string;
  thumbnail_url: string;
  url: string;
  creator: string;
  page_url: string;
  // SQL has no true/false, so 1 = yes, 0 = no
  has_saved_copy: 0 | 1;
  created_at: string;
};

export type PinRow = {
  id: string;
  project_id: string;
  image_id: string;
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
  created_at: string;
};
