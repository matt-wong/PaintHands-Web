import { useRef, useState } from "react";
import ImagePreview from "./ImagePreview";
import type { ImageResult, SearchResponse } from "./types";

// How long a click waits, in milliseconds, to see whether it's the first half
// of a double-click before opening the popup
const DOUBLE_CLICK_WAIT = 250;

type Props = {
  // Adds a pin for a result (each click adds another)
  onPin: (image: ImageResult) => void;
};

// Search box, Search and Random along the top, results underneath, and a More
// button at the bottom that adds a search's next page (Random has none).
// Clicking a result shows it larger in a popup, with a Pin button;
// double-clicking it pins it straight away.
function SearchPanel({ onPin }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ImageResult[]>([]);
  // "Searching...", an error, or empty when there's nothing to say
  const [status, setStatus] = useState("");
  // The result shown larger in the popup, if any
  const [preview, setPreview] = useState<ImageResult | null>(null);
  // The popup waiting to open after a click, until it's clear no second click
  // is coming
  const clickTimer = useRef<number | undefined>(undefined);
  // The search box, so clearing can put the cursor back in it
  const searchBox = useRef<HTMLInputElement>(null);
  // Counts searches, so an answer that arrives after a newer search (or after
  // clearing) is ignored
  const searchCount = useRef(0);
  // What the results on screen were searched for (undefined for Random) and
  // the last page shown, so More knows what to ask for next
  const shown = useRef<{ text?: string; page: number }>({ page: 0 });
  // Whether the server says there's another page
  const [hasMore, setHasMore] = useState(false);
  // True while More is waiting for its page
  const [loadingMore, setLoadingMore] = useState(false);

  // Asks the server (server/search.ts) for one page. It calls Unsplash and
  // Pixabay and alternates them; without a search term it sends random images.
  async function fetchPage(text: string | undefined, page: number) {
    const params = new URLSearchParams({ page: String(page) });
    if (text) params.set("q", text);
    const res = await fetch(`/api/search?${params}`);
    if (!res.ok) throw new Error(`the server returned ${res.status}`);
    return (await res.json()) as SearchResponse;
  }

  // A new search (or Random): replaces the results with the first page
  async function loadImages(text?: string) {
    const thisSearch = ++searchCount.current;
    shown.current = { text, page: 0 };
    setStatus("Searching...");
    setResults([]);
    setHasMore(false);
    setLoadingMore(false);
    try {
      const data = await fetchPage(text, 1);
      if (thisSearch !== searchCount.current) return;
      shown.current.page = 1;
      setResults(data.results);
      setHasMore(data.hasMore);
      setStatus(
        data.errors.join(" · ") ||
          (data.results.length ? "" : "No images found."),
      );
    } catch (err) {
      if (thisSearch !== searchCount.current) return;
      setStatus(`Search failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  // The More button: adds the next page under the results already shown
  async function loadMore() {
    const thisSearch = searchCount.current;
    const { text, page } = shown.current;
    setLoadingMore(true);
    try {
      const data = await fetchPage(text, page + 1);
      if (thisSearch !== searchCount.current) return;
      shown.current.page = page + 1;
      // A site can send an image that's already showing, so skip repeats
      setResults((current) => {
        const ids = new Set(current.map((img) => img.id));
        return [...current, ...data.results.filter((img) => !ids.has(img.id))];
      });
      setHasMore(data.hasMore);
      setStatus(data.errors.join(" · "));
    } catch (err) {
      if (thisSearch !== searchCount.current) return;
      setStatus(`More failed: ${err instanceof Error ? err.message : err}`);
    } finally {
      if (thisSearch === searchCount.current) setLoadingMore(false);
    }
  }

  // The X button: empties the box and the results, and drops any search still
  // on its way
  function clear() {
    searchCount.current++;
    shown.current = { page: 0 };
    setQuery("");
    setResults([]);
    setStatus("");
    setHasMore(false);
    setLoadingMore(false);
    // Ready to type the next search
    searchBox.current?.focus();
  }

  // Before the first search there's nothing to show, so say what to do
  const message =
    status || (results.length ? "" : "");

  return (
    <section className="search-panel">
      <form
        className="search-header"
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim()) loadImages(query);
        }}
      >
        <span className="search-box">
          <input
            ref={searchBox}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search images..."
          />
          {/* Only shown when there's something to clear */}
          {(query || results.length > 0 || status) && (
            <button
              type="button"
              className="search-clear"
              title="Clear the search and results"
              onClick={clear}
            >
              ✕
            </button>
          )}
        </span>
        <button type="submit" className="pixel-btn">
          Search
        </button>
        <button
          type="button"
          className="pixel-btn pixel-btn--coral"
          onClick={() => loadImages()}
        >
          Random
        </button>
      </form>

      <div className="search-body">
        {message && <p className="hint">{message}</p>}
        <div className="results">
          {results.map((img) => (
            <figure key={img.id}>
              <img
                src={img.thumbnail}
                alt={img.title}
                loading="lazy"
                title="Click to see it larger, double-click to pin"
                onClick={(e) => {
                  // The second click of a double-click is handled below
                  if (e.detail > 1) return;
                  clearTimeout(clickTimer.current);
                  clickTimer.current = window.setTimeout(
                    () => setPreview(img),
                    DOUBLE_CLICK_WAIT,
                  );
                }}
                onDoubleClick={() => {
                  clearTimeout(clickTimer.current);
                  onPin(img);
                }}
              />
              {/* Credit the photographer and link back to the image's page */}
              <footer>
                <a href={img.page_url} target="_blank" rel="noreferrer">
                  {img.creator ? `${img.creator} · ` : ""}
                  {img.source}
                </a>
              </footer>
            </figure>
          ))}
        </div>
        {/* Stays at the bottom of the results area while they scroll */}
        {results.length > 0 && hasMore && (
          <div className="search-more">
            <button
              type="button"
              className="pixel-btn"
              onClick={loadMore}
              disabled={loadingMore}
            >
              {loadingMore ? "Loading..." : "More"}
            </button>
          </div>
        )}
      </div>
      {preview && (
        <ImagePreview
          image={preview}
          onPin={() => {
            onPin(preview);
            setPreview(null);
          }}
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  );
}

export default SearchPanel;
