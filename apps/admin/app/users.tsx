import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, MailPlus, Search } from "lucide-react";
import type { Library } from "./scripts";
import { StudioHeader } from "./studio-header";
import "./users.css";

type User = { id: string; name: string; email: string };
type Props = {
  library: Library;
  busy: boolean;
  error: string;
  signOut: () => void;
  navigate: (next: "users" | "takes" | "data" | "scripts") => void;
};
const endpoint = "/api/v1/users";

export function UsersRoom({ library, busy, error, signOut, navigate }: Props) {
  const [users, setUsers] = useState<User[] | null>(null);
  const [query, search] = useState("");
  const [loading, load] = useState(true);
  const [failure, fail] = useState("");
  const [message, notify] = useState("");
  const [reset, select] = useState<User | null>(null);
  const disabled = busy || loading;

  async function refresh(signal?: AbortSignal) {
    load(true);
    fail("");
    notify("");
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal });
      if (!response.ok) throw Error();
      setUsers(await response.json());
    } catch {
      if (!signal?.aborted) fail("Could not load users. Refresh to try again.");
    } finally {
      if (!signal?.aborted) load(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    load(true);
    fail("");
    notify("");
    try {
      const response = await fetch(
        endpoint + (reset ? "/" + reset.id + "/reset-password" : ""),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) {
        const result = await response.json();
        fail(
          response.status === 401
            ? "Sign in again to manage users."
            : result.message || "Could not send email.",
        );
        return;
      }
      const user: User = await response.json();
      if (!reset) {
        form.reset();
        search("");
        setUsers((current) => [user, ...(current ?? [])]);
      }
      notify(
        (reset ? "New password" : "Invitation") +
          " sent to " +
          user.email +
          ".",
      );
      select(null);
    } catch {
      fail("Could not confirm delivery. Refresh the list before trying again.");
    } finally {
      load(false);
    }
  }

  const matches = users?.filter((u) =>
    (u.name + " " + u.email).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <main>
      <StudioHeader
        library={library}
        room="users"
        openUsers={() => navigate("users")}
        openData={() => navigate("data")}
        openScripts={() => navigate("scripts")}
        switchRoom={() => navigate("takes")}
        signOut={signOut}
        refresh={() => void refresh()}
        busy={disabled}
      />
      <div className="users">
        <h1>Users</h1>
        <p>Manage performer access to the ÓLÚ app.</p>
        <form onSubmit={submit} key={reset?.id ?? "invite"}>
          {reset ? (
            <>
              <div>
                <h2>Reset password for {reset.name}?</h2>
                <p>
                  We’ll email a new password to <strong>{reset.email}</strong>{" "}
                  and sign them out on all devices.
                </p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  select(null);
                  fail("");
                }}
              >
                Cancel
              </button>
              <button className="primary" disabled={disabled}>
                <KeyRound />
                Send new password
              </button>
            </>
          ) : (
            <>
              <div>
                <h2>Invite a user</h2>
                <p>
                  We’ll create their account and email them a generated
                  password.
                </p>
              </div>
              <label>
                Full name
                <input
                  name="name"
                  required
                  maxLength={100}
                  autoComplete="off"
                  disabled={disabled}
                />
              </label>
              <label>
                Email address
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="off"
                  disabled={disabled}
                />
              </label>
              <button className="primary" disabled={disabled || !users}>
                <MailPlus />
                Send invitation
              </button>
            </>
          )}
        </form>
        {(failure || error) && <p role="alert">{failure || error}</p>}
        {message && <p role="status">{message}</p>}
        <div className="user-tools">
          <h2>Performers{users && " (" + users.length + ")"}</h2>
          <label>
            <Search size={17} />
            <input
              type="search"
              placeholder="Search name or email"
              aria-label="Search users"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        </div>
        {loading && !users && <p>Loading users…</p>}
        {matches?.length === 0 && (
          <p>
            {users?.length ? "No matching performers." : "No performers yet."}
          </p>
        )}
        <ul>
          {matches?.map((user) => (
            <li key={user.id}>
              <div>
                <strong>{user.name}</strong>
                <p>{user.email}</p>
              </div>
              <button
                disabled={disabled || !!reset}
                onClick={() => {
                  select(user);
                  fail("");
                  notify("");
                  window.scrollTo(0, 0);
                }}
              >
                <KeyRound />
                Reset password
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
