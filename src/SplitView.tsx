import { useRef, useState, type ReactNode } from "react";

// How far the bar can go, as a share of the height (keeps both panes usable)
const MIN_PERCENT = 10;
const MAX_PERCENT = 85;

type Props = {
  top: ReactNode;
  bottom: ReactNode;
};

// Two panes stacked on top of each other, with a bar between them that can be
// dragged up and down, or double-clicked to put it back in the middle. Its Up
// and Down buttons jump it to 20/80 or 80/20.
function SplitView({ top, bottom }: Props) {
  // How much of the height the top pane gets, in percent
  const [topPercent, setTopPercent] = useState(50);
  const area = useRef<HTMLDivElement>(null);

  // Puts the bar wherever the pointer is
  function dragTo(pointerY: number) {
    const box = area.current?.getBoundingClientRect();
    if (!box) return;
    const percent = ((pointerY - box.top) / box.height) * 100;
    setTopPercent(Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, percent)));
  }

  return (
    <div className="split" ref={area}>
      <div className="split-pane" style={{ flex: `0 0 ${topPercent}%` }}>
        {top}
      </div>

      <div
        className="splitter"
        onPointerDown={(e) => {
          // Stops the drag selecting text on the page
          e.preventDefault();
          // Keeps the moves coming to the bar even when the pointer leaves it,
          // until the button is let go
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) dragTo(e.clientY);
        }}
        // Double-clicking the bar puts it back in the middle
        onDoubleClick={() => setTopPercent(50)}
      >
        <div
          className="splitter-buttons"
          // Pressing a button doesn't start a drag or count as a double-click
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            title="Up: search gets 80%"
            onClick={() => setTopPercent(20)}
          >
            ▲
          </button>
          <button
            type="button"
            title="Down: pinned images get 80%"
            onClick={() => setTopPercent(80)}
          >
            ▼
          </button>
        </div>
      </div>

      <div className="split-pane split-bottom">{bottom}</div>
    </div>
  );
}

export default SplitView;
