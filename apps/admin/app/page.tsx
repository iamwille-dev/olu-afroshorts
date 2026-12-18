"use client";
import { UsersRoom } from "./users";
import { DataRoom } from "./data-room";
import { Scripts, type Library } from "./scripts";
import { Logo, StudioHeader } from "./studio-header";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clapperboard,
  Inbox,
  Layers,
  LockKeyhole,
  LogOut,
  RefreshCw,
  Search,
  Video,
  X,
  ArrowRight,
  Headphones,
  LayoutGrid,
  Languages,
  TextAlignStart,
  TriangleAlert,
} from "lucide-react";
import { spokenPrompt } from "./spoken";
type Status = "pending" | "approved" | "rejected";
type Take = {
  receiptId: string;
  title: string;
  role: string;
  lineId: string;
  spokenLanguage?: string;
  ig?: string;
  translation?: string;
  en: string;
  direction: string;
  mode: "video" | "audio";
  receivedAt: string;
  seconds: number;
  bytes: number;
  participant: string;
  status: Status;
  reason: string | null;
  reviewedAt: string | null;
  ttsFee?: { amountKobo: number; paidAt: string | null };
};
const endpoint = "/api/v1/reviews";
const filters = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  all: "All takes",
};
const icons = {
  pending: Inbox,
  approved: CircleCheck,
  rejected: CircleX,
  all: Layers,
};
const prompt = (t: Take) => spokenPrompt(t.spokenLanguage ?? "ig-NG");
const line = (t: Take) =>
  "Line " + t.lineId.padStart(2, "0") + " · " + prompt(t).label;
const date = (s: string) =>
  new Date(s).toLocaleString("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const post = (path: string, data: object) =>
  fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
function Fee({ take, refresh }: { take: Take; refresh: () => Promise<void> }) {
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fee = take.ttsFee;
  if (!fee) return null;
  const amount =
    "₦" +
    (fee.amountKobo / 100).toLocaleString("en-NG", {
      minimumFractionDigits: 2,
    });
  return (
    <section
      aria-label="Voice license payment"
      style={{ display: "grid", gap: 12, marginTop: 16 }}
    >
      <strong>Commercial TTS · {amount}</strong>
      {fee.paidAt ? (
        <p>Paid {date(fee.paidAt)}</p>
      ) : (
        <>
          <p>
            Pay {take.participant} separately. Record the completed transfer
            here. This action does not send money.
          </p>
          <label>
            Unique transfer reference
            <input
              style={{
                display: "block",
                maxWidth: "100%",
                width: "100%",
                padding: 10,
              }}
              value={reference}
              disabled={busy}
              maxLength={128}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          <button
            disabled={
              busy || !/^[A-Za-z0-9_.:-]{3,128}$/.test(reference.trim())
            }
            onClick={async () => {
              if (
                !window.confirm(
                  "Confirm " +
                    amount +
                    " was paid to " +
                    take.participant +
                    " for " +
                    line(take) +
                    "?",
                )
              )
                return;
              setBusy(true);
              setError("");
              try {
                const response = await post(
                  "/api/v1/tts/fees/" + take.receiptId + "/paid",
                  { reference: reference.trim(), amountKobo: fee.amountKobo },
                );
                if (!response.ok) throw Error();
                await refresh();
              } catch {
                setError(
                  "Could not verify payment. Refresh the queue and check the reference.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Record completed payment
          </button>
          <Notice message={error} />
        </>
      )}
    </section>
  );
}
function Notice({ message }: { message: string }) {
  return message ? (
    <div className="notice" role="alert">
      <TriangleAlert size={17} />
      {message}
    </div>
  ) : null;
}
function SignIn({
  refresh,
  denied,
}: {
  refresh: () => Promise<void>;
  denied: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    try {
      if (denied) {
        if (!(await post("/api/auth/sign-out", {})).ok) throw Error();
      } else {
        const res = await post("/api/auth/sign-in/email", {
          email: String(data.get("email")).trim(),
          password: data.get("password"),
          rememberMe: false,
        });
        if (!res.ok) {
          setError(
            res.status === 429
              ? "Too many attempts. Try again later."
              : "Could not sign in. Check your email and password.",
          );
          return;
        }
      }
      await refresh();
    } catch {
      setError("Connection failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <section>
        <Logo />
        <form onSubmit={submit}>
          <div className="symbol">
            <Clapperboard size={27} />
          </div>
          <h1>{denied ? "Studio access required" : "Welcome back"}</h1>
          <p>
            {denied
              ? "This account doesn’t have Studio access. Sign out to switch accounts."
              : "Sign in to write scripts and review auditions."}
          </p>
          {!denied && (
            <>
              <label>
                Email address
                <input
                  autoComplete="username"
                  type="email"
                  name="email"
                  required
                  placeholder="you@example.com"
                />
              </label>
              <label>
                Password
                <input
                  autoComplete="current-password"
                  type="password"
                  name="password"
                  required
                  placeholder="Enter your password"
                />
              </label>
            </>
          )}
          <Notice message={error} />
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : denied ? "Sign out" : "Sign in"}
            {denied ? <LogOut /> : <ArrowRight />}
          </button>
        </form>
        <small>
          <LockKeyhole size={14} /> Private Studio workspace
        </small>
      </section>
      <div className="photo" />
    </main>
  );
}
function Player({ take }: { take: Take }) {
  const [failed, setFailed] = useState(false);
  const attrs = {
    controls: true,
    playsInline: true,
    preload: "metadata",
    controlsList: "nodownload",
    src: endpoint + "/" + take.receiptId + "/media",
    onError: () => setFailed(true),
    "aria-label": line(take) + " recording",
  };
  return (
    <div className={"player " + take.mode}>
      {failed ? (
        <div className="failure">
          <p>Playback unavailable</p>
          <button onClick={() => setFailed(false)}>
            <RefreshCw /> Retry
          </button>
        </div>
      ) : take.mode === "video" ? (
        <video {...attrs} />
      ) : (
        <>
          <AudioLines size={72} />
          <audio {...attrs} />
        </>
      )}
    </div>
  );
}
function Decision({
  take,
  choice,
  close,
  save,
}: {
  take: Take;
  choice: "approved" | "rejected" | "feedback";
  close: () => void;
  save: (t: Take) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const editing = choice === "feedback";
  const [reason, setReason] = useState(editing ? (take.reason ?? "") : ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const reject = choice === "rejected" || editing;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const url = endpoint + "/" + take.receiptId;
      const res = editing
        ? await post(url + "/feedback", { previous: take.reason, reason })
        : await post(url + "/decision", {
            status: choice,
            reason: reason.trim(),
          });
      if (!res.ok) {
        setError(
          res.status === 409
            ? "Review changed. Close and refresh the queue."
            : res.status === 401
              ? "Session expired. Reload and sign in again."
              : "Could not save. Please try again.",
        );
        return;
      }
      save({ ...take, ...(await res.json()) });
    } catch {
      setError(
        "Could not confirm the decision. Refresh the queue before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      aria-labelledby="dialog-title"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="dialog-title">
          {editing
            ? "Edit feedback"
            : reject
              ? "Reject this take?"
              : "Approve this take?"}
        </h2>
        <p>
          {take.title} · {line(take)}
        </p>
        <strong lang={take.spokenLanguage ?? "ig-NG"}>
          {take[prompt(take).field]}
        </strong>
        {reject && (
          <label>
            Reason for rejection
            <textarea
              autoFocus
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe what needs to change in this take."
              required
            />
          </label>
        )}
        <p>
          {editing
            ? "The performer will see this update in My tapes. The take stays rejected."
            : "This decision is final."}
        </p>
        <Notice message={error} />
        <div className="actions">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            disabled={busy || (reject && !reason.trim())}
            className={reject && !editing ? "danger" : "primary"}
          >
            {busy
              ? "Saving…"
              : editing
                ? "Save feedback"
                : reject
                  ? "Reject take"
                  : "Approve take"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
export default function Studio() {
  const [library, setLibrary] = useState<Library | null>(null),
    [room, setRoom] = useState<"takes" | "scripts" | "data" | "users">("takes");
  const [takes, setTakes] = useState<Take[] | null>(null),
    [auth, setAuth] = useState("loading"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<keyof typeof filters>("pending"),
    [query, setQuery] = useState(""),
    [mode, setMode] = useState("all"),
    [selected, select] = useState(""),
    [choice, choose] = useState<"approved" | "rejected" | "feedback" | null>(
      null,
    ),
    [toast, setToast] = useState("");
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/v1/scripts", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setAuth(res.status === 401 ? "login" : "denied");
        setTakes(null);
        return;
      }
      if (!res.ok) throw Error();
      const data: Library = await res.json();
      let list: Take[] = [];
      if (data.role !== "editor") {
        const queue = await fetch(endpoint, { cache: "no-store" });
        if (!queue.ok) throw Error();
        list = await queue.json();
      }
      setLibrary(data);
      setTakes(list.reverse());
      setAuth("ready");
    } catch {
      setError("Could not load the queue. Check your connection and refresh.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (location.hash === "#users") setRoom("users");
    if (location.hash === "#data") setRoom("data");
    void refresh();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  async function signOut() {
    setBusy(true);
    try {
      if (!(await post("/api/auth/sign-out", {})).ok) throw Error();
      location.replace("/studio");
    } catch {
      setError("Sign out failed. Try again.");
      setBusy(false);
    }
  }
  if (auth === "login" || auth === "denied")
    return <SignIn refresh={refresh} denied={auth === "denied"} />;
  if (!takes)
    return (
      <main className="loading">
        <Logo />
        <Notice message={error} />
        {error ? (
          <button onClick={refresh}>Retry</button>
        ) : (
          <p role="status">Loading auditions…</p>
        )}
      </main>
    );
  function navigate(next: "users" | "data" | "scripts" | "takes") {
    history.replaceState(
      history.state,
      "",
      location.pathname +
        location.search +
        (next === "data" || next === "users" ? "#" + next : ""),
    );
    setRoom(next);
  }
  const openUsers = () => navigate("users");
  const openData = () => navigate("data");
  if (library?.role === "admin" && room === "users")
    return (
      <UsersRoom
        library={library}
        busy={busy}
        error={error}
        signOut={signOut}
        navigate={(next) => {
          navigate(next);
          if (next === "takes" || next === "scripts") void refresh();
        }}
      />
    );
  if (library?.role === "admin" && room === "data")
    return (
      <DataRoom
        openUsers={openUsers}
        library={library}
        signOut={signOut}
        busy={busy}
        error={error}
        back={() => {
          navigate("takes");
          void refresh();
        }}
        scripts={() => {
          navigate("scripts");
          void refresh();
        }}
      />
    );
  if (library && (library.role === "editor" || room === "scripts"))
    return (
      <Scripts
        openData={openData}
        openUsers={openUsers}
        library={library}
        setLibrary={setLibrary}
        back={() => {
          navigate("takes");
          void refresh();
        }}
        refresh={refresh}
        signOut={signOut}
        busy={busy}
        error={error}
      />
    );
  const matches = takes.filter(
    (t) =>
      (filter === "all" || t.status === filter) &&
      (mode === "all" || t.mode === mode) &&
      [t.title, t.ig, t.translation, t.en, t.role, line(t), t.participant]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const index = Math.max(
      0,
      matches.findIndex((t) => t.receiptId === selected),
    ),
    take = matches[index];
  const move = (n: number) => select(matches[n]?.receiptId ?? "");
  function save(t: Take) {
    setTakes(
      (prev) => prev?.map((v) => (v.receiptId === t.receiptId ? t : v)) ?? null,
    );
    setToast(
      choice === "feedback" ? "Feedback saved" : line(t) + " " + t.status,
    );
    choose(null);
    if (library?.role === "admin" && t.status === "approved") void refresh();
    if (filter === "pending")
      move(index + 1 < matches.length ? index + 1 : index - 1);
  }
  return (
    <main className="studio">
      <StudioHeader
        library={library}
        room="takes"
        switchRoom={() => setRoom("scripts")}
        openData={openData}
        openUsers={openUsers}
        refresh={refresh}
        signOut={signOut}
        busy={busy}
      />
      <div className="workspace">
        <nav aria-label="Review status">
          {(Object.keys(filters) as (keyof typeof filters)[]).map((k) => {
            const Icon = icons[k];
            return (
              <button
                key={k}
                aria-pressed={filter === k}
                onClick={() => {
                  setFilter(k);
                  select("");
                }}
              >
                <Icon />
                {filters[k]}
              </button>
            );
          })}
        </nav>
        <aside>
          <div className="queueHead">
            <h2>
              {filter === "pending" ? "Review queue" : filters[filter]}{" "}
              <span>{matches.length}</span>
            </h2>
            <div className="search">
              <Search />
              <input
                type="search"
                aria-label="Search auditions"
                value={query}
                placeholder="Search auditions"
                onChange={(e) => {
                  setQuery(e.target.value);
                  select("");
                }}
              />
            </div>
            <div className="modes">
              {["all", "video", "audio"].map((m) => (
                <button
                  key={m}
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m);
                    select("");
                  }}
                >
                  {m === "all" ? (
                    <LayoutGrid />
                  ) : m === "audio" ? (
                    <Headphones />
                  ) : (
                    <Video />
                  )}
                  {m[0].toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="list">
            {matches.map((t) => (
              <button
                className="item"
                key={t.receiptId}
                aria-current={take === t}
                onClick={() => select(t.receiptId)}
              >
                <span className="type">
                  {t.mode === "video" ? <Video /> : <AudioLines />}
                </span>
                <span className="summary">
                  <b>{t.title}</b>
                  <span lang={t.spokenLanguage ?? "ig-NG"}>
                    {t[prompt(t).field]}
                  </span>
                  <small>
                    {line(t)} · {t.seconds.toFixed(1)}s
                    {filter === "all" ? " · " + filters[t.status] : ""}
                  </small>
                </span>
              </button>
            ))}
            {!matches.length && <p>No matching takes</p>}
          </div>
        </aside>
        <section className="detail">
          <Notice message={error} />
          {take ? (
            <>
              <div className="title">
                <div>
                  <div className="eyebrow">
                    {take.role} <i /> {line(take)} <i />{" "}
                    <span className={`take-status ${take.status}`}>
                      {filters[take.status]}
                    </span>
                  </div>
                  <h1>{take.title}</h1>
                </div>
                <div className="pager">
                  <span>
                    {index + 1} of {matches.length}
                  </span>
                  <button
                    aria-label="Previous take"
                    disabled={!index}
                    onClick={() => move(index - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    aria-label="Next take"
                    disabled={index === matches.length - 1}
                    onClick={() => move(index + 1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>
              <div className="review">
                <div className="screen">
                  <Player key={take.receiptId} take={take} />
                  <div className="caption">
                    {take.mode === "video" ? <Video /> : <Headphones />}
                    {take.mode === "video" ? "Video" : "Audio"} ·{" "}
                    {take.seconds.toFixed(1)}s ·{" "}
                    {(take.bytes / 1000000).toFixed(2)} MB
                  </div>
                </div>
                <article>
                  <div className="meta">
                    <span>{take.participant}</span>
                    <time dateTime={take.receivedAt}>
                      {date(take.receivedAt)}
                    </time>
                  </div>
                  <section>
                    <h3>
                      <Languages />
                      {prompt(take).label} script
                    </h3>
                    <div
                      className="script"
                      lang={take.spokenLanguage ?? "ig-NG"}
                    >
                      {take[prompt(take).field]}
                    </div>
                    <h3>
                      <TextAlignStart />
                      {prompt(take).field !== "en"
                        ? "Nigerian English"
                        : "Igbo"}{" "}
                      reference
                    </h3>
                    <p>{prompt(take).field !== "en" ? take.en : take.ig}</p>
                  </section>
                  <section>
                    <h3>
                      <Clapperboard />
                      Director’s note
                    </h3>
                    <p>{take.direction}</p>
                  </section>
                  {take.status === "pending" ? (
                    <div className="decision">
                      <p>
                        Check the wording, pronunciation, delivery and sound
                        quality
                        {take.mode === "video"
                          ? ", plus framing and lip sync"
                          : ""}
                        .
                      </p>
                      <div className="actions">
                        <button
                          className="reject"
                          onClick={() => choose("rejected")}
                        >
                          <X />
                          Reject
                        </button>
                        <button
                          className="primary"
                          onClick={() => choose("approved")}
                        >
                          <Check />
                          Approve take
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="decision">
                      <h3 className={take.status}>
                        {filters[take.status]} · {date(take.reviewedAt!)}
                      </h3>
                      {take.reason && <p>{take.reason}</p>}
                      {library?.role === "admin" && take.ttsFee && (
                        <Fee
                          key={take.receiptId}
                          take={take}
                          refresh={refresh}
                        />
                      )}
                      {library?.role === "admin" &&
                        take.status === "rejected" && (
                          <button onClick={() => choose("feedback")}>
                            Edit feedback
                          </button>
                        )}
                    </div>
                  )}
                </article>
              </div>
              {choice && (
                <Decision
                  take={take}
                  choice={choice}
                  save={save}
                  close={() => choose(null)}
                />
              )}
            </>
          ) : (
            <div className="empty">
              <Inbox size={38} />
              <h2>
                {query || mode !== "all"
                  ? "No matching takes"
                  : filter === "pending"
                    ? "You’re all caught up"
                    : "No takes here yet"}
              </h2>
              {query || mode !== "all" ? (
                <button
                  onClick={() => {
                    setQuery("");
                    setMode("all");
                  }}
                >
                  Clear filters
                </button>
              ) : (
                <button onClick={refresh}>Refresh queue</button>
              )}
            </div>
          )}
        </section>
      </div>
      {toast && (
        <div role="status" className="toast">
          <CircleCheck />
          {toast}
        </div>
      )}
    </main>
  );
}
