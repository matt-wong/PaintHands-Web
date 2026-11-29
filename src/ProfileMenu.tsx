import { useEffect, useRef, useState } from "react";

export type Project = {
  id: string;
  name: string;
};

type Props = {
  // Shown as the button's initial and at the top of the menu
  userName: string;
  projects: Project[];
  onOpenProject: (project: Project) => void;
  onSignOut: () => void;
};

// A round button with the person's initial. Clicking it opens a menu with
// their projects and a sign-out button.
function ProfileMenu({
  userName,
  projects,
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
