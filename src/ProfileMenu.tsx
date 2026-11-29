import { useEffect, useRef, useState } from "react";
import type { RateLimit } from "./types";

export type Project = {
  id: string;
  name: string;
};

type Props = {
  // Shown as the button's initial and at the top of the menu
  userName: string;
  projects: Project[];
  // Left out of the menu when empty (no search has reported any yet)
  limits: RateLimit[];
  onOpenProject: (project: Project) => void;
  onSignOut: () => void;
};

// A round button with the person's initial. Clicking it opens a menu with
// their projects, how many image-search requests are used, and a sign-out
// button.
function ProfileMenu({
  userName,
  projects,
  limits,
  onOpenProject,
  onSignOut,
}: Props) {
  const [open, setOpen] = useState(false);
  // Whether the Projects list is showing beside the menu
  const [projectsOpen, setProjectsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Closes both the menu and the projects list
  function close() {
    setOpen(false);
    setProjectsOpen(false);
  }

  // While the menu is open, clicking anywhere else or pressing Escape closes it
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!menuRef.current?.contains(e.target as Node)) close();
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="profile" ref={menuRef}>
      <button
        className="profile-button"
        aria-label="Profile"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {userName.charAt(0).toUpperCase()}
      </button>

      {open && (
        <div className="profile-menu" role="menu">
          <div className="profile-name">{userName}</div>

          {/* Projects: hovering (or clicking, on touch screens) shows the list */}
          <div
            className="profile-submenu"
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setProjectsOpen(true);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setProjectsOpen(false);
            }}
          >
            <button
              className="profile-item"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={projectsOpen}
              onClick={() => setProjectsOpen((o) => !o)}
            >
              <span>Projects</span>
              <span aria-hidden="true">›</span>
            </button>

            {projectsOpen && (
              <div className="profile-menu profile-projects" role="menu">
                {projects.length === 0 ? (
                  <div className="profile-empty">No projects yet</div>
                ) : (
                  projects.map((project) => (
                    <button
                      key={project.id}
                      className="profile-item"
                      role="menuitem"
                      onClick={() => {
                        onOpenProject(project);
                        close();
                      }}
                    >
                      {project.name}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {limits.length > 0 && (
            <div className="profile-limits">
              {limits.map((l) => {
                const used = Math.max(0, l.limit - l.remaining);
                // How full the bar is, from 0 to 100
                const percent =
                  l.limit > 0 ? Math.min(100, (used / l.limit) * 100) : 0;
                return (
                  <div key={l.source} className="profile-limit">
                    <div>
                      {l.source}: {used.toLocaleString()} of{" "}
                      {l.limit.toLocaleString()} requests used this {l.per}
                    </div>
                    <div
                      className="profile-meter"
                      role="progressbar"
                      aria-label={`${l.source} requests used`}
                      aria-valuemin={0}
                      aria-valuemax={l.limit}
                      aria-valuenow={used}
                    >
                      <div
                        // Turns orange once four fifths are used
                        className={`profile-meter-fill${percent >= 80 ? " low" : ""}`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <button
            className="profile-item profile-signout"
            role="menuitem"
            onClick={() => {
              close();
              onSignOut();
            }}
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}

export default ProfileMenu;
