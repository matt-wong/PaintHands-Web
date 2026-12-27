import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { ImageResult } from "./types";

type Props = {
  image: ImageResult;
  // Pins the image (the popup then closes)
  onPin: () => void;
  onClose: () => void;
};

// A popup in the middle of the window showing a search result larger, with a
// Pin button. The X button, Esc, or clicking the dark area around it closes
// it without pinning.
function ImagePreview({ image, onPin, onClose }: Props) {
  // Esc closes the popup
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Drawn at the end of the page, so nothing on the page can clip it
  return createPortal(
    <div
      className="image-preview"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className="image-preview-close"
        aria-label="Close"
        title="Close (Esc)"
        onClick={onClose}
      >
        ×
      </button>

      <img src={image.url || image.thumbnail} alt={image.title} />

      <div className="image-preview-bar">
        {/* Credit the photographer and link back to the image's page */}
        <a href={image.page_url} target="_blank" rel="noreferrer">
          {image.creator ? `${image.creator} · ` : ""}
          {image.source}
        </a>
        <button type="button" className="pixel-btn" onClick={onPin}>
          Pin
        </button>
      </div>
    </div>,
    document.body,
  );
}

export default ImagePreview;
