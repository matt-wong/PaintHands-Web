import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import AdjustedImage from "./AdjustedImage";
import { frameColour } from "./frameColour";
import type { PinnedImage } from "./types";

// How the hand looks: how much each card tilts and shrinks per step from the
// front. How far apart the cards are is --fan-step in styles.css.
const TILT = 4;
const MAX_TILT = 16;
const SHRINK = 0.05;
// How far to scroll (mouse wheel or trackpad), in pixels, to move on by one
// card. Bigger is slower.
const SCROLL_PER_CARD = 120;
// How long the wheel must be still, in milliseconds, after the popup opens
// before scrolling steps through the cards
const WHEEL_QUIET = 200;
// How long the popup takes to fade out, in milliseconds (matches styles.css)
const FADE_OUT = 200;

type Props = {
  pins: PinnedImage[];
  // Which pin is in front when the popup opens
  start: number;
  // Called with a pin's id when its card is clicked at the front
  onPick: (id: string) => void;
  onClose: () => void;
};

// Where a card goes in the hand, given how many steps it is from the front
// card (negative is to the left). The front card is in the middle.
function cardStyle(steps: number): CSSProperties {
  const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, steps * TILT));
  const scale = 1 - Math.min(Math.abs(steps), 4) * SHRINK;
  return {
    transform: `translateX(calc(-50% + ${steps} * var(--fan-step))) rotate(${tilt}deg) scale(${scale})`,
    // Each card further from the front goes beneath the one before it
    zIndex: 100 - Math.abs(steps),
  };
}

// A popup in the middle of the window showing copies of the pinned images as
// a hand of cards, with one in front in the middle and the rest fanned out
// beneath it to the left and right. Clicking a side card brings it to the
// front; clicking the front card closes the popup and scrolls the row to
// that pin. The arrow keys and the mouse wheel step through the cards too.
// The real pinned images are left as they are.
function CardFan({ pins, start, onPick, onClose }: Props) {
  const [front, setFront] = useState(start);
  // How far the wheel has scrolled since the last step, in pixels
  const scrolled = useRef(0);
  // The popup can be opened by scrolling, and the rest of that scroll (a
  // trackpad keeps sending it for a moment after the fingers lift) would step
  // through the cards. So the wheel only counts once it has stopped for a
  // moment since the popup opened.
  const wheelReady = useRef(false);
  const lastWheel = useRef(Date.now());
  // Set while the popup fades out, just before it goes
  const [closing, setClosing] = useState(false);

  // Keeps the front card in range if pins are removed meanwhile
  const shown = Math.min(front, pins.length - 1);

  function close() {
    if (closing) return;
    setClosing(true);
    setTimeout(onClose, FADE_OUT);
  }

  function step(by: number) {
    setFront((f) => Math.max(0, Math.min(pins.length - 1, f + by)));
  }

  // Esc closes the popup, and the arrow keys step through the cards
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (pins.length === 0) return null;
  const current = pins[shown].image;

  // Drawn at the end of the page, so nothing on the page can clip it
  return createPortal(
    <div
      className={closing ? "card-fan closing" : "card-fan"}
      // Clicking the dark area around the cards closes the popup
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      // Scrolling steps through the cards: the distance is added up, and the
      // hand moves on one card for every SCROLL_PER_CARD pixels
      onWheel={(e) => {
        if (!wheelReady.current) {
          const now = Date.now();
          const quiet = now - lastWheel.current >= WHEEL_QUIET;
          lastWheel.current = now;
          if (!quiet) return;
          wheelReady.current = true;
        }
        const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        // Turning back the other way starts the count again
        if (Math.sign(by) !== Math.sign(scrolled.current)) scrolled.current = 0;
        scrolled.current += by;
        if (Math.abs(scrolled.current) >= SCROLL_PER_CARD) {
          step(Math.sign(scrolled.current));
          scrolled.current = 0;
        }
      }}
    >
      <button
        type="button"
        className="card-fan-close"
        aria-label="Close"
        title="Close"
        onClick={close}
      >
        ×
      </button>

      <div className="card-fan-hand">
        {pins.map(({ id, image, adjust }, index) => {
          const steps = index - shown;
          return (
            <div
              key={id}
              className={steps === 0 ? "card-fan-card front" : "card-fan-card"}
              style={{ ...cardStyle(steps), borderColor: frameColour(id) }}
              title={steps === 0 ? "Click to go to this image" : undefined}
              onClick={() => {
                if (steps !== 0) {
                  setFront(index);
                } else {
                  onPick(id);
                  close();
                }
              }}
            >
              <AdjustedImage image={image} adjust={adjust} />
            </div>
          );
        })}
      </div>

      {/* The front card's credit, and where it is in the hand */}
      <footer className="card-fan-caption">
        {current.page_url ? (
          <a href={current.page_url} target="_blank" rel="noreferrer">
            {current.creator ? `${current.creator} · ` : ""}
            {current.source}
          </a>
        ) : (
          current.source
        )}
        {` — ${shown + 1} of ${pins.length}`}
      </footer>
    </div>,
    document.body,
  );
}

export default CardFan;
