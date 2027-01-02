import { useEffect, useRef, useState } from "react";
import AdjustPopup from "./AdjustPopup";
import { auth } from "./api";
import ConnectorLine from "./ConnectorLine";
import { frameColour } from "./frameColour";
import {
  deleteSavedCopy,
  hasSavedCopy,
  prepareToPin,
  savePastedImage,
} from "./imageStore";
import PinnedImages from "./PinnedImages";
import ProfileMenu from "./ProfileMenu";
import SearchPanel from "./SearchPanel";
import SplitView from "./SplitView";
import {
  addPin,
  deletePin,
  listPins,
  listProjects,
  openProject,
  saveAdjusts,
  updatePinAdjust,
} from "./storage";
import type { Adjustments, ImageResult, PinnedImage, Project } from "./types";

// The whole page: the title, then pinned images above and search below, with a
// bar between them that can be dragged to resize
function App({ userName }: { userName: string }) {
  // The person's projects, loaded when the page opens
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  // The open project's pinned images
  const [pins, setPins] = useState<PinnedImage[]>([]);

  // The open project, for code that finishes after waiting (pinning, say), to
  // check the same project is still open
  const projectIdRef = useRef<string | null>(null);

  // Something that went wrong, shown until it's clicked
  const [notice, setNotice] = useState("");
  function showError(what: string, err: unknown) {
    const reason = err instanceof Error ? err.message : err;
    setNotice(`Couldn't ${what} (${reason}). Try reloading the page.`);
  }

  // The pin whose settings are open in the popup, if any
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = pins.find((p) => p.id === selectedId);

  // Opens a project: shows its pins and remembers it as the last one opened
  async function showProject(id: string) {
    projectIdRef.current = id;
    setProjectId(id);
    setSelectedId(null);
    setPins([]);
    try {
      // Settings still waiting would otherwise load as they were before
      await saveAdjusts();
      const [loaded] = await Promise.all([listPins(id), openProject(id)]);
      if (projectIdRef.current === id) setPins(loaded);
    } catch (err) {
      showError("load the pins", err);
    }
  }

  // On opening the page, load the person's projects, and the project they had
  // open last
  useEffect(() => {
    listProjects()
      .then((theirProjects) => {
        setProjects(theirProjects);
        showProject(theirProjects[0].id);
      })
      .catch((err) => showError("load your projects", err));
    // Save settings still waiting if the page closes
    window.addEventListener("pagehide", saveAdjusts);
    return () => window.removeEventListener("pagehide", saveAdjusts);
  }, []);

  // Adds a new pin for a search result. Pinning the same image again adds
  // another copy, so each can have different settings. A Pixabay image is
  // downloaded and saved first (see imageStore.ts), so it appears a moment
  // after the click.
  async function pin(result: ImageResult) {
    if (!projectId) return;
    const image = await prepareToPin(result);
    try {
      const added = await addPin(projectId, image);
      // Only show it if its project is still the one open
      if (projectIdRef.current === projectId) {
        setPins((current) => [...current, added]);
      }
    } catch (err) {
      showError("pin that", err);
    }
  }

  // Removes one pin (by the pin's own id, so other copies stay)
  async function unpin(pinId: string) {
    const removed = pins.find((p) => p.id === pinId)!;
    setPins((current) => current.filter((p) => p.id !== pinId));
    if (pinId === selectedId) setSelectedId(null);
    try {
      await saveAdjusts();
      const stillUsed = await deletePin(pinId);
      // A saved picture (pasted or Pixabay) is deleted too, once no pin shows it
      if (!stillUsed && hasSavedCopy(removed.image)) deleteSavedCopy(removed.image.id);
    } catch (err) {
      showError("unpin that", err);
      if (projectIdRef.current === projectId) {
        setPins((current) => [...current, removed]);
      }
    }
  }

  // Pasting an image anywhere on the page (Cmd+V) pins it
  useEffect(() => {
    async function onPaste(e: ClipboardEvent) {
      // Pasting into the search box (or any text field) works as normal
      if ((e.target as HTMLElement | null)?.closest("input, textarea")) return;
      // The pictures have to be taken from the clipboard straight away; it
      // empties once this function first waits for something
      const pictures = [...(e.clipboardData?.items ?? [])]
        .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
        .map((item) => item.getAsFile())
        .filter((file): file is File => file !== null);
      if (pictures.length === 0) return;
      e.preventDefault();
      for (const picture of pictures) {
        const image = await savePastedImage(picture);
        if (image) pin(image);
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // Set up again when the project changes, so pasting pins to the one
    // that's open
  }, [projectId]);

  // Changes one pin's settings (from the popup's sliders)
  function updateAdjust(pinId: string, adjust: Adjustments) {
    setPins((current) =>
      current.map((p) => (p.id === pinId ? { ...p, adjust } : p)),
    );
    updatePinAdjust(pinId, adjust, (err) => showError("save the settings", err));
  }

  async function signOut() {
    try {
      await saveAdjusts();
      await auth.signOut({ fetchOptions: { throw: true } });
    } catch (err) {
      showError("sign out", err);
    }
  }

  return (
    <main className="container">
      <header className="topbar">
        <h1>PaintHands</h1>
        <ProfileMenu
          userName={userName}
          projects={projects}
          onOpenProject={(project) => showProject(project.id)}
          onSignOut={signOut}
        />
      </header>
      <div role="alert">
        {notice && (
          <button type="button" className="notice" onClick={() => setNotice("")}>
            {notice} ×
          </button>
        )}
      </div>
      <SplitView
        top={
          <PinnedImages
            pins={pins}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onUnpin={unpin}
          />
        }
        bottom={<SearchPanel onPin={pin} />}
      />
      {selected && (
        <>
          {/* Joins the popup to the pin it's editing, in the pin's colour */}
          <ConnectorLine colour={frameColour(selected.id)} />
          <AdjustPopup
            adjust={selected.adjust}
            onChange={(adjust) => updateAdjust(selected.id, adjust)}
            onClose={() => setSelectedId(null)}
          />
        </>
      )}
    </main>
  );
}

export default App;
