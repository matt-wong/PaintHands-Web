// Tells a strong scroll (a firm flick, or a few quick wheel clicks) in one
// direction from a small nudge. A strong scroll down opens the hand of cards
// and a strong scroll up closes it. Because they're opposite ways, the glide a
// trackpad keeps sending after a flick can never undo it.

// The scrolling has to add up to STRONG_DISTANCE pixels, with
// no pause longer than STRONG_GAP milliseconds. Raise STRONG_DISTANCE to make
// it harder. (One mouse wheel click is about 100 pixels.)
const STRONG_DISTANCE = 250;
const STRONG_GAP = 150;
// The most one wheel event can add to the count, so one huge spike from a
// hard flick can't count as strong on its own: it takes several solid events
const MAX_PER_EVENT = 80;

type Wheel = { deltaX: number; deltaY: number; deltaMode: number };

export class StrongScroll {
  // How far the current scroll has gone, in pixels
  private distance = 0;
  private last = 0;

  // Which way counts: "up" or "down"
  constructor(private direction: "up" | "down") {}

  // Give it every wheel event; it says true once the scroll is strong enough,
  // then starts counting again
  feed(e: Wheel): boolean {
    const now = Date.now();
    // A pause starts the count again
    if (now - this.last > STRONG_GAP) this.distance = 0;
    this.last = now;
    // Sideways or the other way doesn't count, and starts it again too
    const wanted = this.direction === "up" ? e.deltaY < 0 : e.deltaY > 0;
    if (!wanted || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      this.distance = 0;
      return false;
    }
    // Some mice report lines rather than pixels; a line is about 16
    const pixels = Math.abs(e.deltaY) * (e.deltaMode === 1 ? 16 : 1);
    this.distance += Math.min(pixels, MAX_PER_EVENT);
    if (this.distance < STRONG_DISTANCE) return false;
    this.distance = 0;
    return true;
  }
}

