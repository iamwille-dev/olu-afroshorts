"use client";
import {
  useEffect,
  useState,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CircleCheck,
  CircleDashed,
  CloudUpload,
  Globe,
  LoaderCircle,
  MessageSquareDiff,
  TextAlignStart,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  CloudCheck,
  FileText,
  Languages,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Send,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { Logo, StudioHeader } from "./studio-header";

const names = new Intl.DisplayNames("en", { type: "language" });
const languageName = (code = "ig") => names.of(code) ?? code;
type Line = {
  en: string;
  ig?: string;
  translation?: string;
  direction: string;
};
type Brief = {
  title: string;
  description: string;
  role: string;
  rateKobo: number;
};
type Content = Brief & { lines: Line[] };
const labels = {
  draft: "Draft",
  changes: "Changes requested",
  submitted: "In review",
  approved: "Approved",
  published: "Published",
};
type Script = Content & {
  id: string;
  language?: string;
  version: number;
  status: keyof typeof labels;
  updatedAt: string;
  feedback: string | null;
};
export type Library = {
  role: "editor" | "reviewer" | "admin";
  scripts: Script[];
};
type Props = {
  library: Library;
  setLibrary: (l: Library) => void;
  openUsers: () => void;
  back: () => void;
  openData: () => void;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  busy: boolean;
  error: string;
};
const blank = (): Line => ({ en: "", direction: "" });
const complete = (l: Line) =>
  Boolean(l.en.trim() && (l.translation ?? l.ig)?.trim() && l.direction.trim());
const number = (n: number) => String(n + 1).padStart(2, "0");
const amount = (k: number) =>
  "₦" + (k / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const content = ({ title, role, description, rateKobo, lines }: Content) => ({
  title,
  role,
  description,
  rateKobo,
  lines,
});
const message = (err: unknown) =>
  err instanceof Error ? err.message : "Connection failed. Try again.";
async function write<T = Script>(path: string, data: object): Promise<T> {
  const res = await fetch("/api/v1/scripts" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (res.status === 409)
    throw Error(
      "This script changed in another session. Copy your changes before reloading.",
    );
  if (res.status === 401)
    throw Error("Session expired. Sign in again in another tab, then retry.");
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => null))?.message ||
        "Could not save. Please retry.",
    );
  return res.json();
}
function Modal({
  close,
  title,
  children,
  busy = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="script-modal"
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="between">
        <h2 id="modal-title">{title}</h2>
        <button
          className="icon"
          disabled={busy}
          aria-label="Close"
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function BriefForm({
  initial,
  close,
  save,
}: {
  initial?: Script;
  close: () => void;
  save: (v: Content) => Promise<void>;
}) {
  const [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      field = (k: string) => String(data.get(k) ?? "").trim();
    const lines =
      initial?.lines ??
      field("english")
        .split(/\r?\n/)
        .filter((x) => x.trim())
        .map((en) => ({ ...blank(), en }));
    if (lines.length > 50 || lines.some((l) => l.en.length > 300)) {
      fail("Use up to 50 lines with at most 300 characters each.");
      return;
    }
    if (!field("title") || !field("role") || !field("description")) {
      fail("Enter a title, character and scene context.");
      return;
    }
    setBusy(true);
    try {
      await save({
        title: field("title"),
        role: field("role"),
        description: field("description"),
        rateKobo: Math.round(Number(field("rate")) * 100),
        lines: lines.length ? lines : [blank()],
      });
    } catch (err) {
      fail(message(err));
      setBusy(false);
    }
  }
  return (
    <Modal
      title={initial ? "Edit audition brief" : "New audition"}
      close={close}
      busy={busy}
    >
      <form onSubmit={submit}>
        <label>
          Audition title
          <input
            name="title"
            autoFocus
            required
            maxLength={100}
            placeholder="A mother’s concern"
            defaultValue={initial?.title}
          />
        </label>
        <div className="brief-pair">
          <label>
            Character
            <input
              required
              name="role"
              maxLength={60}
              placeholder="Mother"
              defaultValue={initial?.role}
            />
          </label>
          <label>
            Pilot rate per recording (₦)
            <input
              required
              name="rate"
              type="number"
              min="0"
              max="1000000"
              step="0.01"
              defaultValue={(initial?.rateKobo ?? 20000) / 100}
            />
          </label>
        </div>
        <label>
          Scene context
          <textarea
            name="description"
            required
            maxLength={500}
            placeholder="Who is speaking, to whom, and what just happened?"
            defaultValue={initial?.description}
          />
        </label>
        {!initial && (
          <label>
            English lines <small>Optional</small>
            <textarea
              name="english"
              placeholder="Paste one sentence per line or write them in the editor."
            />
          </label>
        )}
        <p>
          {languageName(initial?.language)} and Nigerian English · Private pilot
          · Rates are examples only.
        </p>
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        <div className="actions">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {initial ? "Update brief" : "Create audition"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function Badge({ status }: { status: Script["status"] }) {
  const Icon = {
    draft: Pencil,
    changes: MessageSquareDiff,
    submitted: CircleDashed,
    approved: CircleCheck,
    published: Globe,
  }[status];
  return (
    <span className={"badge " + status}>
      <Icon /> {labels[status]}
    </span>
  );
}
function AddLanguage({
  close,
  done,
  count,
}: {
  close: () => void;
  done: (language: string, drafts: Script[]) => void;
  count: number;
}) {
  const [choice, choose] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const language =
      choice === "other" ? new FormData(e.currentTarget).get("code") : choice;
    setBusy(true);
    try {
      const result = await write<{ language: string; drafts: Script[] }>(
        "/languages",
        { language },
      );
      done(result.language, result.drafts);
    } catch (err) {
      fail(message(err));
      setBusy(false);
    }
  }
  return (
    <Modal title="Add language" close={close} busy={busy}>
      <form onSubmit={submit}>
        <label>
          Target language
          <select
            required
            value={choice}
            onChange={(e) => choose(e.target.value)}
            disabled={busy}
          >
            <option value="" disabled>
              Choose a language
            </option>
            {["bin", "efi", "ff", "ha", "ibb", "kr", "pcm", "tiv", "yo"].map(
              (code) => (
                <option key={code} value={code}>
                  {languageName(code)}
                </option>
              ),
            )}
            <option value="other">Other language</option>
          </select>
        </label>
        {choice === "other" && (
          <label>
            Language code
            <input
              name="code"
              required
              pattern="[a-zA-Z]{2,3}"
              maxLength={3}
              placeholder="Two or three letters, e.g. fr"
              disabled={busy}
            />
          </label>
        )}
        <p>
          Copy briefs, rates, English lines and directions from all {count}{" "}
          original {count === 1 ? "audition" : "auditions"} in your library.
          Translations start blank. Existing translations are skipped.
        </p>
        <p>
          Once published, performers record the new language with English for
          reference.
        </p>
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        <div className="actions">
          <button type="button" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Creating…" : "Create drafts"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function Scripts({
  library,
  setLibrary,
  busy,
  error,
  refresh,
  signOut,
  openUsers,
  back,
  openData,
}: Props) {
  const [current, open] = useState(""),
    [adding, add] = useState(false),
    [language, selectLanguage] = useState(""),
    [notice, announce] = useState(""),
    [creating, create] = useState(false),
    [query, search] = useState(""),
    [status, filter] = useState("all");
  const editor = library.role !== "reviewer";
  const reviewer = library.role !== "editor";
  const active = library.scripts.find((s) => s.id === current);
  function record(s: Script) {
    setLibrary({
      ...library,
      scripts: [s, ...library.scripts.filter((x) => x.id !== s.id)],
    });
  }
  const targets = [...new Set(library.scripts.map((s) => s.language ?? "ig"))];
  const originals = library.scripts.filter((s) => !s.language).length;
  const list = library.scripts.filter(
    (s) =>
      (!language || (s.language ?? "ig") === language) &&
      (status === "all" || s.status === status) &&
      [s.title, s.role, s.description]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (active)
    return (
      <Room
        key={active.id}
        initial={active}
        editor={editor}
        reviewer={reviewer}
        close={() => {
          open("");
          announce("");
          if (language) selectLanguage(active.language ?? "ig");
          filter("all");
          search("");
          void refresh();
        }}
        record={record}
      />
    );
  return (
    <main className="scripts">
      <StudioHeader
        openUsers={openUsers}
        library={library}
        room="scripts"
        switchRoom={back}
        openData={openData}
        refresh={refresh}
        signOut={signOut}
        busy={busy}
      />
      <div className="shelf">
        <div className="between">
          <div>
            <h1>{editor ? "Audition scripts" : "Script review"}</h1>
            <p>
              {editor
                ? "Write dialogue, direct each line and review translations."
                : "Check meaning, natural phrasing, spelling and performance direction."}
            </p>
          </div>
          {editor && (
            <div className="script-actions">
              {originals > 0 && (
                <button disabled={busy} onClick={() => add(true)}>
                  <Languages />
                  Add language
                </button>
              )}
              <button
                className="primary"
                disabled={busy}
                onClick={() => create(true)}
              >
                <Plus />
                New audition
              </button>
            </div>
          )}
        </div>
        {error && (
          <div role="alert" className="notice">
            {error}
          </div>
        )}
        {!library.scripts.length ? (
          <div className="first">
            <div className="paper">
              <Languages />
              <span>English</span>
              <strong lang="ig">Igbo</strong>
            </div>
            <h2>
              {editor
                ? "Start your first audition"
                : "No scripts to review yet"}
            </h2>
            <p>
              {editor
                ? "Bring a scene to life with a character, a setting and a few lines of dialogue."
                : "Scripts appear here when an editor submits them."}
            </p>
            {editor && (
              <button onClick={() => create(true)}>
                <NotebookPen />
                Open script editor
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="between tools">
              <div className="search">
                <Search />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Search scripts"
                  aria-label="Search scripts"
                />
              </div>
              {targets.length > 1 && (
                <select
                  aria-label="Filter by language"
                  value={language}
                  onChange={(e) => {
                    selectLanguage(e.target.value);
                    announce("");
                  }}
                >
                  <option value="">All languages</option>
                  {targets.map((code) => (
                    <option key={code} value={code}>
                      {languageName(code)}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Filter scripts"
                value={status}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="all">All statuses</option>
                {Object.entries(labels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            {notice && <p role="status">{notice}</p>}
            {!list.length && <p>No matching scripts</p>}
            {list.map((s) => (
              <button
                key={s.id}
                disabled={busy}
                className="script-row"
                onClick={() => open(s.id)}
              >
                <span className="symbol">
                  <FileText />
                </span>
                <span className="script-name">
                  {s.title}
                  <small>
                    {s.role} · {s.lines.length}{" "}
                    {s.lines.length === 1 ? "line" : "lines"} ·{" "}
                    {languageName(s.language)} and Nigerian English
                  </small>
                </span>
                <Badge status={s.status} />
                <time>
                  {new Date(s.updatedAt).toLocaleDateString("en", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </time>
                <ChevronRight />
              </button>
            ))}
          </>
        )}
      </div>
      {adding && (
        <AddLanguage
          count={originals}
          close={() => add(false)}
          done={(code, drafts) => {
            setLibrary({
              ...library,
              scripts: [...drafts, ...library.scripts],
            });
            selectLanguage(code);
            search("");
            filter("all");
            add(false);
            announce(
              drafts.length
                ? `Created ${drafts.length} ${languageName(code)} ${drafts.length === 1 ? "draft" : "drafts"}.`
                : `All auditions already have a ${languageName(code)} version.`,
            );
            if (!drafts.length) void refresh();
          }}
        />
      )}
      {creating && (
        <BriefForm
          close={() => create(false)}
          save={async (v) => {
            const s = await write("", v);
            record(s);
            create(false);
            open(s.id);
          }}
        />
      )}
    </main>
  );
}

const prompts = {
  submit: [
    "Send for review",
    "A reviewer will check the dialogue and direction. Editing pauses until the script is returned.",
  ],
  approve: [
    "Approve script",
    "Check both spoken versions, spelling and performance directions for every line. Approval locks this version.",
  ],
  return: ["Request changes", "Tell the editor which lines need work and why."],
  publish: [
    "Publish audition",
    "This version will appear in Available for everyone in the private mobile pilot. Published scripts are locked.",
  ],
  remove: ["Delete line", "This removes the selected line from your draft."],
};
type Action = keyof typeof prompts;
function Room({
  initial,
  editor,
  reviewer,
  close,
  record,
}: {
  initial: Script;
  editor: boolean;
  reviewer: boolean;
  close: () => void;
  record: (s: Script) => void;
}) {
  const target = languageName(initial.language);
  const field = initial.language ? "translation" : "ig";
  const targetCode = initial.language ?? "ig-NG";
  const [previewLanguage, preview] = useState(targetCode);
  const [doc, setDoc] = useState(initial),
    [index, setIndex] = useState(0),
    [dirty, mark] = useState(false),
    [saving, setSaving] = useState(false),
    [error, fail] = useState(""),
    [popup, show] = useState<Action | "brief" | "preview" | null>(null),
    [feedback, note] = useState(""),
    [busy, block] = useState(false);
  const ig = useRef<HTMLTextAreaElement>(null),
    current = useRef(initial),
    writing = useRef<Promise<boolean> | null>(null);
  const editable =
    editor && (doc.status === "draft" || doc.status === "changes");
  const reviewing = reviewer && doc.status === "submitted";
  const selected = doc.lines[index];
  const translated = selected?.[field] ?? "";
  const ready = doc.lines.filter(complete).length;
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current
      ?.querySelector("[aria-current=true]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index, doc.lines.length]);
  function update(change: Partial<Content>) {
    current.current = { ...current.current, ...change };
    setDoc(current.current);
    mark(true);
    fail("");
  }
  function modify(key: keyof Line, value: string) {
    update({
      lines: doc.lines.map((item, i) =>
        index === i ? { ...item, [key]: value } : item,
      ),
    });
  }
  function move(to: number) {
    const lines = [...doc.lines];
    lines.splice(to, 0, ...lines.splice(index, 1));
    update({ lines });
    setIndex(to);
  }
  function insert(char: string) {
    const box = ig.current;
    if (!box) return;
    const tone = /[\u0300-\u036f]/.test(char);
    const start = tone ? box.selectionEnd : box.selectionStart,
      end = box.selectionEnd;
    if (tone && (!start || !/[\p{L}\p{M}]/u.test(translated[start - 1]))) {
      box.focus();
      return;
    }
    const value = translated.slice(0, start) + char + translated.slice(end);
    if (value.length > 300) return;
    modify(field, value);
    box.focus();
    requestAnimationFrame(() =>
      box.setSelectionRange(start + char.length, start + char.length),
    );
  }
  // Serialize writes. If typing continues, advance only the version of the newer draft.
  async function save() {
    if (writing.current) return writing.current;
    if (!dirty) return true;
    setSaving(true);
    fail("");
    const sent = current.current;
    writing.current = write("/" + sent.id, {
      ...content(sent),
      version: sent.version,
    })
      .then((saved) => {
        record(saved);
        const unchanged = current.current === sent;
        current.current = unchanged
          ? saved
          : {
              ...current.current,
              version: saved.version,
              updatedAt: saved.updatedAt,
            };
        setDoc(current.current);
        mark(!unchanged);
        return unchanged;
      })
      .catch((err) => {
        fail(message(err));
        return false;
      })
      .finally(() => {
        writing.current = null;
        setSaving(false);
      });
    return writing.current;
  }
  useEffect(() => {
    if (!editable || !dirty || saving || error || busy) return;
    const timeout = setTimeout(() => void save(), 850);
    return () => clearTimeout(timeout);
  }, [doc, dirty, editable, saving, error, busy]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function leave() {
    block(true);
    if (await save()) close();
    else block(false);
  }
  async function act(action: Action) {
    if (action === "remove") {
      update({ lines: doc.lines.filter((_, i) => i !== index) });
      setIndex(Math.min(index, doc.lines.length - 2));
      show(null);
      return;
    }
    block(true);
    fail("");
    try {
      if (!(await save())) return;
      const saved = await write("/" + doc.id + "/" + action, {
        version: current.current.version,
        feedback,
      });
      current.current = saved;
      setDoc(saved);
      record(saved);
      show(null);
      note("");
    } catch (err) {
      fail(message(err));
    } finally {
      block(false);
    }
  }
  const nav = (
    <div className="pager">
      <button
        title="Previous line"
        aria-label="Previous line"
        disabled={!index}
        onClick={() => setIndex(index - 1)}
      >
        <ChevronLeft />
      </button>
      <button
        title="Next line"
        aria-label="Next line"
        disabled={index === doc.lines.length - 1}
        onClick={() => setIndex(index + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
  const action =
    popup && popup !== "brief" && popup !== "preview" ? popup : null;
  return (
    <main className="scripts">
      <header className="room-header">
        <Logo />
        <button
          className="switch-room"
          disabled={busy || saving}
          onClick={leave}
        >
          <ArrowLeft />
          Scripts
        </button>
        <div className="spacer" />
        {editable ? (
          <>
            <button
              className="save"
              disabled={!dirty || saving || busy}
              onClick={() => void save()}
            >
              {saving ? (
                <LoaderCircle className="spin" />
              ) : dirty ? (
                <CloudUpload />
              ) : (
                <CloudCheck />
              )}
              {saving ? "Saving…" : dirty ? "Save draft" : "Draft saved"}
            </button>
            <button
              className="primary"
              title={
                ready !== doc.lines.length
                  ? `Complete the English, ${target} and performance direction for every line.`
                  : undefined
              }
              disabled={saving || busy || !ready || ready !== doc.lines.length}
              onClick={() => show("submit")}
            >
              <Send />
              Send for review
            </button>
          </>
        ) : reviewing ? (
          <>
            <button onClick={() => show("return")}>
              <MessageSquareDiff /> Request changes
            </button>
            <button className="primary" onClick={() => show("approve")}>
              <Check />
              Approve script
            </button>
          </>
        ) : editor && doc.status === "approved" ? (
          <button className="primary" onClick={() => show("publish")}>
            <Send />
            Publish audition
          </button>
        ) : (
          <Badge status={doc.status} />
        )}
      </header>
      <div className="room">
        <aside className="outline">
          <div className="outline-head">
            <div className="between">
              <h2>Dialogue</h2>
              <span>
                {ready} / {doc.lines.length} complete
              </span>
            </div>
            <progress
              max={doc.lines.length}
              value={ready}
              aria-label="Completed lines"
            />
          </div>
          <div className="line-list" ref={listRef}>
            {doc.lines.map((item, i) => (
              <button
                key={i}
                className="turn"
                disabled={busy}
                aria-current={index === i}
                onClick={() => setIndex(i)}
              >
                <div className="between">
                  <b>
                    {number(i)} · {doc.role}
                  </b>
                  {complete(item) && <CircleCheck aria-label="Complete" />}
                </div>
                <span>{item.en || "New line"}</span>
              </button>
            ))}
          </div>
          {editable && (
            <button
              className="add"
              disabled={busy || doc.lines.length >= 50}
              onClick={() => {
                update({ lines: [...doc.lines, blank()] });
                setIndex(doc.lines.length);
              }}
            >
              <Plus />
              Add line
            </button>
          )}
        </aside>
        <div className="manuscript" inert={busy}>
          <div className="sheet">
            <div className="between">
              <div className="eyebrow">
                <Languages />
                {target} and Nigerian English
              </div>
              <button onClick={() => show("preview")}>
                <Smartphone />
                Performer preview
              </button>
            </div>
            <div className="scene-title">
              <h1>{doc.title}</h1>
              {editable && (
                <button
                  className="icon"
                  aria-label="Edit brief"
                  title="Edit brief"
                  onClick={() => show("brief")}
                >
                  <Pencil />
                </button>
              )}
            </div>
            <p className="context">{doc.description}</p>
            <div className="scene-details">
              {doc.role} · {amount(doc.rateKobo)} per approved recording · Pilot
            </div>
            {doc.feedback && (
              <div className="feedback">
                <b>Reviewer feedback</b>
                <p>{doc.feedback}</p>
              </div>
            )}
            {doc.status === "published" && (
              <div className="success">
                <Check />
                Published to the mobile app
              </div>
            )}
            {doc.status === "submitted" && editor && (
              <div className="success">Sent for language review</div>
            )}
            {error && !action && (
              <div className="notice" role="alert">
                {error}
                <button onClick={() => void save()}>Retry</button>
              </div>
            )}
            {selected && (
              <>
                <div className="between turn-tools">
                  <h2>
                    Line {number(index)} <small>of {doc.lines.length}</small>
                  </h2>
                  <div className="pager">
                    {editable && (
                      <>
                        <button
                          title="Move up"
                          aria-label="Move up"
                          disabled={!index}
                          onClick={() => move(index - 1)}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          title="Move down"
                          aria-label="Move down"
                          disabled={index === doc.lines.length - 1}
                          onClick={() => move(index + 1)}
                        >
                          <ArrowDown />
                        </button>
                        <button
                          className="reject"
                          title="Delete line"
                          aria-label="Delete line"
                          disabled={doc.lines.length === 1}
                          onClick={() => show("remove")}
                        >
                          <Trash2 />
                        </button>
                      </>
                    )}
                    {nav}
                  </div>
                </div>
                <fieldset disabled={busy}>
                  <label>
                    <TextAlignStart />
                    Nigerian English
                    <textarea
                      rows={2}
                      value={selected.en}
                      readOnly={!editable}
                      maxLength={300}
                      onChange={(e) => modify("en", e.target.value)}
                      placeholder="What does the character say?"
                    />
                  </label>
                  <label>
                    <Languages />
                    Conversational {target}
                    <textarea
                      rows={2}
                      className="spoken"
                      lang={targetCode}
                      dir="auto"
                      ref={ig}
                      value={translated}
                      readOnly={!editable}
                      maxLength={300}
                      onChange={(e) => modify(field, e.target.value)}
                      placeholder="Write it as the character would say it."
                    />
                  </label>
                  {editable && !doc.language && (
                    <div className="glyphs" aria-label="Igbo characters">
                      {Array.from("ịọụṅỊỌỤṄ").map((c) => (
                        <button
                          key={c}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => insert(c)}
                        >
                          {c}
                        </button>
                      ))}
                      {["\u0301", "\u0300", "\u0304"].map((c, i) => (
                        <button
                          key={c}
                          aria-label={
                            ["Add high tone", "Add low tone", "Add macron"][i]
                          }
                          title={
                            ["Add high tone", "Add low tone", "Add macron"][i]
                          }
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => insert(c)}
                        >
                          {"áàā"[i]}
                        </button>
                      ))}
                    </div>
                  )}
                  <label>
                    <Clapperboard />
                    Performance direction
                    <textarea
                      value={selected.direction}
                      readOnly={!editable}
                      maxLength={300}
                      rows={2}
                      placeholder="Describe the expression, tone or gesture for this line."
                      onChange={(e) => modify("direction", e.target.value)}
                    />
                  </label>
                </fieldset>
              </>
            )}
          </div>
        </div>
      </div>
      {popup === "brief" && (
        <BriefForm
          initial={doc}
          close={() => show(null)}
          save={async (v) => {
            update(v);
            show(null);
          }}
        />
      )}
      {popup === "preview" && selected && (
        <Modal title="Performer preview" close={() => show(null)}>
          <div className="phone">
            <small>
              {doc.title} · {doc.role}
            </small>
            <p>{doc.description}</p>
            <small>
              Line {number(index)} of {doc.lines.length}
            </small>
            <label>
              Recording language
              <select
                value={previewLanguage}
                onChange={(e) => preview(e.target.value)}
              >
                <option value={targetCode}>{target}</option>
                {!doc.language && (
                  <option value="en-NG">Nigerian English</option>
                )}
              </select>
            </label>
            <h2 lang={previewLanguage} dir="auto">
              {previewLanguage === targetCode
                ? translated || target + " line"
                : selected.en || "Nigerian English line"}
            </h2>
            <p
              lang={previewLanguage === targetCode ? "en-NG" : targetCode}
              dir="auto"
            >
              {previewLanguage === targetCode ? selected.en : translated}
            </p>
            <div>
              <Clapperboard />
              {selected.direction || "Performance direction"}
            </div>
          </div>
          {nav}
        </Modal>
      )}
      {action && (
        <Modal title={prompts[action][0]} busy={busy} close={() => show(null)}>
          <p>
            {doc.title} ·{" "}
            {action === "remove"
              ? "Line " + number(index)
              : doc.lines.length +
                " lines · " +
                target +
                " and Nigerian English"}
          </p>
          <p>{prompts[action][1]}</p>
          {action === "publish" && doc.language && (
            <p>
              Only {target} will be recorded. English is for reference. These
              takes are for private review and are outside the current
              commercial voice license.
            </p>
          )}
          {action === "publish" && !doc.language && (
            <strong>
              {amount(doc.rateKobo * doc.lines.length)} per language ·{" "}
              {amount(doc.rateKobo * doc.lines.length * 2)} for both per
              performer
            </strong>
          )}
          {action === "return" && (
            <label>
              Feedback
              <textarea
                autoFocus
                maxLength={1000}
                value={feedback}
                onChange={(e) => note(e.target.value)}
              />
            </label>
          )}
          {error && (
            <div role="alert" className="notice">
              {error}
            </div>
          )}
          <div className="actions">
            <button disabled={busy} onClick={() => show(null)}>
              Cancel
            </button>
            <button
              className={action === "remove" ? "danger" : "primary"}
              disabled={busy || (action === "return" && !feedback.trim())}
              onClick={() => act(action)}
            >
              {busy ? "Saving…" : prompts[action][0]}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
