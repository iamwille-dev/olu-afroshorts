import { Clapperboard, LogOut, NotebookPen, RefreshCw } from "lucide-react";
import type { Library } from "./scripts";

export function Logo() {
  return (
    <div className="logo">
      <b>ÓLÚ</b> <span>Studio</span>
    </div>
  );
}

type Props = {
  library: Library | null;
  room: "takes" | "scripts";
  switchRoom: () => void;
  refresh: () => void;
  signOut: () => void;
  busy: boolean;
};

export function StudioHeader({
  library,
  room,
  switchRoom,
  refresh,
  signOut,
  busy,
}: Props) {
  const role = library?.role ?? "reviewer";
  const submitted = library?.scripts.filter(
    (s) => s.status === "submitted",
  ).length;
  const refreshLabel = room === "takes" ? "Refresh queue" : "Refresh scripts";

  return (
    <header className="studio-header">
      <Logo />
      {role !== "editor" && (
        <div className="rooms">
          {room === "takes" ? (
            <span aria-current="page">
              <Clapperboard />
              Takes
            </span>
          ) : (
            <button className="switch-room" onClick={switchRoom}>
              <Clapperboard />
              Takes
            </button>
          )}
          {room === "scripts" ? (
            <span aria-current="page">
              <NotebookPen />
              Scripts
            </span>
          ) : (
            <button className="switch-room" onClick={switchRoom}>
              <NotebookPen />
              Scripts
              {!!submitted && <span>{submitted}</span>}
            </button>
          )}
        </div>
      )}
      <div className="spacer" />
      <button
        className="icon"
        aria-label={refreshLabel}
        title={refreshLabel}
        onClick={refresh}
        disabled={busy}
      >
        <RefreshCw />
      </button>
      <div className="account">
        <span>{role[0].toUpperCase()}</span>
        {role[0].toUpperCase() + role.slice(1)}
      </div>
      <button className="sign-out" onClick={signOut} disabled={busy}>
        <LogOut /> Sign out
      </button>
    </header>
  );
}
