import { useRef, useState } from "react";
import AdjustedImage from "./AdjustedImage";
import CardFan from "./CardFan";
import { frameColour } from "./frameColour";
import type { PinnedImage } from "./types";

// After the hand of cards closes, how long the wheel must be still, in
// milliseconds, before scrolling over the pins can open it again. Without this
// the rest of a big scroll (a trackpad keeps sending it for a moment after
// the fingers lift) reopens it straight away.
const WHEEL_QUIET = 300;

type Props = {
  pins: PinnedImage[];
  // The pin whose settings are open in the popup, if any
  selectedId: string | null;
  onSelect: (id: string) => void;
  onUnpin: (id: string) => void;
};

// The top of the page, showing the pinned images. Clicking one opens its
// settings.
function PinnedImages({ pins, selectedId, onSelect, onUnpin }: Props) {
  // While the pins are shown as a hand of cards in a popup: which pin was in
  // front when it opened. Null when it's closed.
  const [fanStart, setFanStart] = useState<number | null>(null);
  // Set when the hand of cards closes, until the wheel has been still for
  // WHEEL_QUIET; and when the wheel was last moved over the pins
  const wheelBlocked = useRef(false);
  const lastWheel = useRef(0);

  if (pins.length === 0) {
    return (
      <section className="pinned">
        <p className="hint">
          Click a search result, or paste an image, to pin it here.
        </p>
      </section>
    );
  }

  return (
    <section className="pinned">
      {fanStart !== null && (
        <CardFan
          pins={pins}
          start={fanStart}
          // Scrolls the row to the chosen pin, without opening its settings
          onPick={(id) => {
            // Scrolls the row so the real pinned image is in the middle
            document
              .querySelector(`.pinned-row figure[data-pin-id="${CSS.escape(id)}"]`)
              ?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
          }}
          onClose={() => {
            setFanStart(null);
            wheelBlocked.current = true;
            lastWheel.current = Date.now();
          }}
        />
      )}
      <div
        className="pinned-row"
        // Scrolling up or down over the pins also opens the hand of cards, with the
        // pin under the mouse in front (or the middle one, between pins).
        // Sideways scrolling still scrolls the row.
        onWheel={(e) => {
          if (fanStart !== null) return;
          const now = Date.now();
          const quiet = now - lastWheel.current >= WHEEL_QUIET;
          lastWheel.current = now;
          if (wheelBlocked.current) {
            if (!quiet) return;
            wheelBlocked.current = false;
          }
          if (e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
          const figure = (e.target as HTMLElement).closest("figure");
          const index = figure
            ? Array.from(e.currentTarget.children).indexOf(figure)
            : -1;
          setFanStart(index >= 0 ? index : Math.floor((pins.length - 1) / 2));
        }}
      >
        {/* Keyed by the pin's own id, since the same image can be pinned twice */}
        {pins.map(({ id, image: img, adjust }) => (
          <figure
            key={id}
            // So the hand of cards can find this pin to scroll to it
            data-pin-id={id}
            className={id === selectedId ? "selected" : undefined}
          >
            <button
              type="button"
              className="unpin"
              aria-label="Unpin"
              title="Unpin"
              onClick={() => onUnpin(id)}
            >
              ×
            </button>
            {/* The frame wraps the photo, so the settings change only the
                photo. Its colour comes from the pin's id, so two copies of a
                photo can differ. */}
            <div
              className="frame"
              style={{ borderColor: frameColour(id) }}
              title="Click to adjust"
              onClick={() => onSelect(id)}
            >
              <AdjustedImage image={img} adjust={adjust} />
            </div>
            {/* Credit the photographer and link back to the image's page.
                Pasted images have no page, so they just say "Pasted". */}
            <footer>
              {img.page_url ? (
                <a href={img.page_url} target="_blank" rel="noreferrer">
                  {img.creator ? `${img.creator} · ` : ""}
                  {img.source}
                </a>
              ) : (
                img.source
              )}
            </footer>
          </figure>
        ))}
      </div>
      {/* Shows the pins as a hand of cards in a popup, under the pins */}
      <button
        type="button"
        className="fan-open"
        aria-label="Show as a hand of cards"
        title="Show as a hand of cards"
        // Opens with the middle pin in front
        onClick={() => setFanStart(Math.floor((pins.length - 1) / 2))}
      >
        {/* Three cards fanned out from the bottom, the middle one in front */}
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="8" y="4" width="8" height="12" rx="1" transform="rotate(-25 12 20)" />
          <rect x="8" y="4" width="8" height="12" rx="1" transform="rotate(25 12 20)" />
          <rect x="8" y="4" width="8" height="12" rx="1" fill="currentColor" fillOpacity="0.25" />
        </svg>
      </button>
    </section>
  );
}

export default PinnedImages;
