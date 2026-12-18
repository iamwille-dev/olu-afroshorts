import {
  Users,
  Table2,
  Clapperboard,
  LogOut,
  NotebookPen,
  RefreshCw,
} from "lucide-react";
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
  room: "takes" | "scripts" | "data" | "users";
  openUsers: () => void;
  openData?: () => void;
  openScripts?: () => void;
  switchRoom: () => void;
  refresh: () => void;
  signOut: () => void;
  busy: boolean;
};

export function StudioHeader({
  library,
  room,
  switchRoom,
  openData,
  openUsers,
  openScripts,
  refresh,
  signOut,
  busy,
}: Props) {
  const role = library?.role ?? "reviewer";
  const submitted = library?.scripts.filter(
    (s) => s.status === "submitted",
  ).length;
  const refreshLabel =
    room === "users"
      ? "Refresh users"
      : room === "data"
        ? "Refresh data"
        : room === "takes"
          ? "Refresh queue"
          : "Refresh scripts";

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
            <button className="switch-room" onClick={openScripts ?? switchRoom}>
              <NotebookPen />
              Scripts
              {!!submitted && <span>{submitted}</span>}
            </button>
          )}
          {role === "admin" &&
            (room === "data" ? (
              <span aria-current="page">
                <Table2 />
                Data
              </span>
            ) : (
              <button className="data-link" onClick={openData}>
                <Table2 />
                Data
              </button>
            ))}
          {role === "admin" &&
            (room === "users" ? (
              <span aria-current="page">
                <Users />
                Users
              </span>
            ) : (
              <button className="data-link" onClick={openUsers}>
                <Users />
                Users
              </button>
            ))}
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
