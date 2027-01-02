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
  getCurrentUser,
  listPins,
  listProjects,
  openProject,
  updatePinAdjust,
} from "./storage";
import type {
  Adjustments,
  ImageResult,
  PinnedImage,
  Project,
  UserRow,
} from "./types";

// The whole page: the title, then pinned images above and search below, with a
// bar between them that can be dragged to resize
function App({ userName }: { userName: string }) {
  // The person using the page and their projects, loaded when the page opens
  const [user, setUser] = useState<UserRow | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string | null>(null);
  // The open project's pinned images
  const [pins, setPins] = useState<PinnedImage[]>([]);

  // The open project, for code that finishes after waiting (pinning, say), to
  // check the same project is still open
  const projectIdRef = useRef<string | null>(null);

  // The pin whose settings are open in the popup, if any
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = pins.find((p) => p.id === selectedId);

  // Opens a project: shows its pins and remembers it as the last one opened
  async function showProject(id: string) {
    projectIdRef.current = id;
    setProjectId(id);
    setSelectedId(null);
    setPins([]);
    openProject(id);
    const loaded = await listPins(id);
    if (projectIdRef.current === id) setPins(loaded);
  }

  // On opening the page, load the person, their projects, and the project
  // they had open last
  useEffect(() => {
    (async () => {
      const current = await getCurrentUser();
      const theirProjects = await listProjects(current.id);
      setUser(current);
      setProjects(theirProjects);
      showProject(theirProjects[0].id);
    })();
  }, []);

  // Adds a new pin for a search result. Pinning the same image again adds
  // another copy, so each can have different settings. A Pixabay image is
  // downloaded and saved first (see imageStore.ts), so it appears a moment
  // after the click.
  async function pin(result: ImageResult) {
    if (!user || !projectId) return;
    const image = await prepareToPin(result);
    const added = await addPin(user.id, projectId, image);
    // Only show it if its project is still the one open
    if (projectIdRef.current === projectId) {
      setPins((current) => [...current, added]);
    }
  }

  // Removes one pin (by the pin's own id, so other copies stay)
  async function unpin(pinId: string) {
    setPins((current) => current.filter((p) => p.id !== pinId));
    if (pinId === selectedId) setSelectedId(null);
    // A saved picture (pasted or Pixabay) is deleted too, once no pin shows it
    const removedImage = await deletePin(pinId);
    if (removedImage && hasSavedCopy(removedImage)) {
      deleteSavedCopy(removedImage.id);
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
    // Set up again when the person or project changes, so pasting pins to
    // the project that's open
  }, [user, projectId]);

  // Changes one pin's settings (from the popup's sliders)
  function updateAdjust(pinId: string, adjust: Adjustments) {
    setPins((current) =>
      current.map((p) => (p.id === pinId ? { ...p, adjust } : p)),
    );
    updatePinAdjust(pinId, adjust);
  }

  return (
    <main className="container">
      <header className="topbar">
        <h1>PaintHands</h1>
        {user && (
          <ProfileMenu
            userName={userName}
            projects={projects}
            onOpenProject={(project) => showProject(project.id)}
            onSignOut={() => auth.signOut()}
          />
        )}
      </header>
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
