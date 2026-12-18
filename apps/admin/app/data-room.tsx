import { useState, useEffect, useRef } from "react";
import {
  AudioLines,
  Video,
  Download,
  NotebookText,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
} from "lucide-react";
import { StudioHeader } from "./studio-header";
import type { Library } from "./scripts";
import { csv, notebook, type Dataset, type Recording } from "./notebook";
import { languageName } from "./spoken";

const size = 25;
const format = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
function duration(seconds: number) {
  if (seconds < 60) return Number(seconds.toFixed(1)) + "s";
  const total = Math.round(seconds);
  return total >= 3600
    ? Math.floor(total / 3600) + "h " + Math.floor((total % 3600) / 60) + "m"
    : Math.floor(total / 60) + "m " + (total % 60) + "s";
}
function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const filters = {
  locale: "Languages",
  mode: "Formats",
  review: "Reviews",
  training: "Training status",
  speaker: "Speakers",
} as const;
type Filter = keyof typeof filters;
type Sort = "receivedAt" | "speaker" | "seconds" | "title";
const label = (value: string) =>
  value === "ig-NG"
    ? "Igbo"
    : value === "en-NG"
      ? "Nigerian English"
      : value.charAt(0).toUpperCase() + value.slice(1);
function selectRows(
  rows: Recording[],
  query: string,
  choices: Partial<Record<Filter, string>>,
) {
  const term = query.trim().toLowerCase().normalize();
  return rows.filter(
    (row) =>
      Object.entries(choices).every(
        ([key, value]) => !value || row[key as Filter] === value,
      ) &&
      (!term ||
        [
          row.receiptId,
          row.speaker,
          row.packId,
          row.title,
          row.prompt,
          "line " + row.lineId,
        ]
          .join(" ")
          .toLowerCase()
          .normalize()
          .includes(term)),
  );
}
type Props = {
  library: Library;
  openUsers: () => void;
  back: () => void;
  scripts: () => void;
  signOut: () => void;
  busy: boolean;
  error: string;
};
export function DataRoom({
  library,
  openUsers,
  back,
  scripts,
  signOut,
  busy,
  error,
}: Props) {
  const [data, set] = useState<Dataset | null>(null),
    [loading, load] = useState(true),
    [failed, fail] = useState(false);
  const [query, search] = useState(""),
    [choices, filter] = useState<Partial<Record<Filter, string>>>({}),
    [page, move] = useState(0);
  const [sort, order] = useState<Sort>("receivedAt"),
    [ascending, ascend] = useState(false);
  const [expanded, expand] = useState("");
  const request = useRef<AbortController | null>(null);
  async function refresh() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    fail(false);
    load(true);
    try {
      const res = await fetch("/api/v1/tts/dataset", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) throw Error();
      const result: Dataset = await res.json();
      if (controller.signal.aborted) return;
      set(result);
      return result;
    } catch {
      if (!controller.signal.aborted) {
        fail(true);
        set(null);
      }
    } finally {
      if (!controller.signal.aborted) load(false);
    }
  }
  useEffect(() => {
    void refresh();
    const active = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", active);
    return () => {
      request.current?.abort();
      document.removeEventListener("visibilitychange", active);
    };
  }, []);
  const all = data?.rows ?? [];
  function visible(rows: Recording[]) {
    return selectRows(rows, query, choices).sort((a, b) => {
      const x = a[sort],
        y = b[sort];
      return (
        (ascending ? 1 : -1) *
        (typeof x === "number"
          ? x - Number(y)
          : x.localeCompare(String(y), "en", { numeric: true }))
      );
    });
  }
  const rows = visible(all);
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    current = Math.min(page, pages - 1);
  const speakers = new Set(rows.map((r) => r.speaker)).size;
  const ready = rows.filter((r) => r.training === "Ready");
  const seconds = (list: Recording[]) =>
    list.reduce((sum, r) => sum + r.seconds, 0);
  const total = seconds(rows);
  const byLanguage = new Map<string, number>();
  for (const row of rows)
    byLanguage.set(row.locale, (byLanguage.get(row.locale) ?? 0) + row.seconds);
  const durations = Array.from(byLanguage, ([locale, time], i) => ({
    locale,
    time,
    color: ["var(--brand)", "#425882"][i] ?? `hsl(${(i * 137) % 360} 50% 40%)`,
  }));
  async function exportRows(kind: "csv" | "ipynb") {
    // Recheck the session and live eligibility for each export.
    const latest = await refresh();
    if (!latest) return;
    const fresh = visible(latest.rows);
    if (!fresh.length) return;
    download(
      "olu-recordings-" + latest.asOf.slice(0, 10) + "." + kind,
      kind === "csv" ? csv(fresh) : notebook({ ...latest, rows: fresh }),
      kind === "csv" ? "text/csv;charset=utf-8" : "application/x-ipynb+json",
    );
  }
  function column(key: Sort, title: string) {
    const Icon = key !== sort ? ArrowUpDown : ascending ? ArrowUp : ArrowDown;
    return (
      <th
        aria-sort={
          key !== sort ? "none" : ascending ? "ascending" : "descending"
        }
      >
        <button
          onClick={() => {
            order(key);
            ascend(key !== sort || !ascending);
            move(0);
          }}
        >
          {title}
          <Icon />
        </button>
      </th>
    );
  }
  const reset = () => {
    search("");
    filter({});
    move(0);
  };
  const hasFilters = query || Object.values(choices).some(Boolean);
  return (
    <main>
      <StudioHeader
        openUsers={openUsers}
        library={library}
        room="data"
        switchRoom={back}
        openScripts={scripts}
        refresh={refresh}
        busy={busy || loading}
        signOut={signOut}
      />
      <div className="dataset">
        <div className="ds-top">
          <div>
            <h1>Recording data</h1>
            <p>
              {data
                ? "Updated " + new Date(data.asOf).toLocaleTimeString()
                : ""}
              {loading ? " Refreshing…" : ""}
            </p>
          </div>
          <div className="ds-buttons">
            <button
              disabled={!rows.length || loading}
              onClick={() => exportRows("csv")}
            >
              <Download />
              CSV
            </button>
            <button
              className="primary"
              disabled={!rows.length || loading}
              onClick={() => exportRows("ipynb")}
            >
              <NotebookText />
              Download notebook
            </button>
          </div>
        </div>
        {(error || failed) && (
          <p role="alert">
            {error || "Could not load data. Refresh or sign in again."}
          </p>
        )}
        {data && (
          <>
            <div className="ds-metrics">
              <div>
                <small>Recordings</small>
                <strong>{rows.length.toLocaleString()}</strong>
                <p>
                  {speakers} {speakers === 1 ? "speaker" : "speakers"}
                </p>
              </div>
              <div>
                <small>Recorded time</small>
                <strong>{duration(total)}</strong>
                <p>Audio and video</p>
              </div>
              <div>
                <small>Time by language</small>
                <div className="ds-bar">
                  {durations.map(({ locale, time, color }) => (
                    <i
                      key={locale}
                      style={{
                        background: color,
                        width: (total ? (100 * time) / total : 0) + "%",
                      }}
                    />
                  ))}
                </div>
                {durations.map(({ locale, time, color }) => (
                  <p key={locale}>
                    <i style={{ background: color }} />
                    {languageName(locale)} <b>{duration(time)}</b>
                  </p>
                ))}
              </div>
              <div>
                <small>Ready for training</small>
                <strong>{duration(seconds(ready))}</strong>
                <p>{ready.length} licensed, approved and paid</p>
              </div>
            </div>
            <div className="ds-controls">
              <label>
                <Search size={18} />
                <input
                  type="search"
                  aria-label="Search recordings"
                  placeholder="Search script, speaker or ID"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    move(0);
                  }}
                />
              </label>
              {(Object.keys(filters) as Filter[]).map((key) => (
                <select
                  key={key}
                  aria-label={filters[key]}
                  value={choices[key] ?? ""}
                  onChange={(e) => {
                    filter({ ...choices, [key]: e.target.value });
                    move(0);
                  }}
                >
                  <option value="">{filters[key]}</option>
                  {[
                    ...new Set([
                      ...all.map((r) => r[key]),
                      ...(key === "training" ? ["Ready"] : []),
                      ...(choices[key] ? [choices[key]!] : []),
                    ]),
                  ]
                    .sort()
                    .map((v) => (
                      <option key={v} value={v}>
                        {key === "speaker"
                          ? v.slice(0, 10)
                          : key === "locale"
                            ? languageName(v)
                            : label(v)}
                      </option>
                    ))}
                </select>
              ))}
            </div>
            <div className="ds-caption">
              <b aria-live="polite">
                {rows.length.toLocaleString()} of {all.length.toLocaleString()}{" "}
                {all.length === 1 ? "take" : "takes"}
              </b>
              {hasFilters && <button onClick={reset}>Clear filters</button>}
              <span>Downloads include all filtered rows across pages.</span>
            </div>
            <div
              className="ds-scroll"
              tabIndex={0}
              role="region"
              aria-label="Recording inventory"
            >
              <table>
                <thead>
                  <tr>
                    {column("title", "Script")}
                    {column("speaker", "Speaker")}
                    <th>Language</th>
                    {column("seconds", "Duration")}
                    <th>Review</th>
                    <th>Fee</th>
                    <th>Training</th>
                    {column("receivedAt", "Received")}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(current * size, (current + 1) * size).map((r) => {
                    const Icon = r.mode === "audio" ? AudioLines : Video;
                    const open = expanded === r.receiptId;
                    return (
                      <Row
                        key={r.receiptId}
                        row={r}
                        open={open}
                        toggle={() => expand(open ? "" : r.receiptId)}
                        icon={<Icon size={19} />}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <p className="ds-empty">
                {!all.length
                  ? "No recordings submitted yet."
                  : choices.training === "Ready"
                    ? "No matching takes are ready. Audio needs current consent, approval and recorded payment."
                    : "No matching recordings. Try clearing your filters."}
              </p>
            )}
            <div className="ds-bottom">
              <p>
                Open a script to inspect its take. Only ready audio shows prompt
                text. Downloads contain no media or credentials.
              </p>
              <div className="ds-buttons">
                <button
                  aria-label="Previous page"
                  disabled={!current}
                  onClick={() => move(current - 1)}
                >
                  <ChevronLeft />
                </button>
                {current + 1} / {pages}
                <button
                  aria-label="Next page"
                  disabled={current + 1 >= pages}
                  onClick={() => move(current + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
            <p className="ds-guide">
              Open the notebook locally in Jupyter or VS Code with Python and
              pandas. Run all cells to explore speaker hours, bilingual coverage
              and audio formats. Refresh eligibility before training.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
function Row({
  row: r,
  open,
  toggle,
  icon,
}: {
  row: Recording;
  open: boolean;
  toggle: () => void;
  icon: React.ReactNode;
}) {
  return (
    <>
      <tr className="ds-take">
        <td>
          <button aria-expanded={open} onClick={toggle}>
            {icon}
            <span>
              {r.title}
              <small>
                {label(r.mode)} · Line {r.lineId}
              </small>
            </span>
          </button>
        </td>
        <td data-label="Speaker">
          <code title={r.speaker}>{r.speaker.slice(0, 10)}</code>
        </td>
        <td data-label="Language">{languageName(r.locale)}</td>
        <td data-label="Duration">{r.seconds.toFixed(2)} s</td>
        <td data-label="Review">{label(r.review)}</td>
        <td data-label="Fee">{r.payment ?? "N/A"}</td>
        <td data-label="Training">
          <span data-training={r.training}>{r.training}</span>
        </td>
        <td data-label="Received">{format.format(new Date(r.receivedAt))}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={8} className="ds-detail">
            {r.prompt && <p lang={r.locale}>{r.prompt}</p>}
            <p>
              Receipt <code>{r.receiptId}</code> · {r.codec ?? "Unknown codec"}{" "}
              ·{" "}
              {r.sampleRateHz ? r.sampleRateHz + " Hz" : "Unknown sample rate"}{" "}
              · {r.channels ? r.channels + " ch" : "Unknown channels"}
            </p>
          </td>
        </tr>
      )}
    </>
  );
}
