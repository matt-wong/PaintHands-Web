import { useEffect, useRef, useState } from "react";
import AdjustedImage from "./AdjustedImage";
import CardFan from "./CardFan";
import { frameColour } from "./frameColour";
import { StrongScroll } from "./strongScroll";
import type { PinnedImage } from "./types";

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
  // Only a strong scroll down opens the hand, not a small nudge (see
  // strongScroll.ts)
  const [strong] = useState(() => new StrongScroll("down"));

  const row = useRef<HTMLDivElement>(null);

  // A strong scroll down over the pins opens the hand of cards, with the
  // pin under the mouse in front (or the middle one, between pins). Sideways
  // scrolling still scrolls the row. Listens on the whole window and checks
  // what's under the mouse itself: the browser keeps sending a scroll to
  // wherever it started (the hand of cards, if it closed it), so events over
  // the pins can go elsewhere for a while.
  useEffect(() => {
    function onWheel(e: WheelEvent) {
      if (fanStart !== null || !row.current) return;
      const under = document.elementFromPoint(e.clientX, e.clientY);
      if (!under || !row.current.contains(under)) return;
      if (!strong.feed(e)) return;
      const figure = under.closest("figure");
      const index = figure ? Array.from(row.current.children).indexOf(figure) : -1;
      setFanStart(index >= 0 ? index : Math.floor((pins.length - 1) / 2));
    }
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  });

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
          onClose={() => setFanStart(null)}
        />
      )}
      <div
        className="pinned-row"
        ref={row}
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
    </section>
  );
}

export default PinnedImages;
