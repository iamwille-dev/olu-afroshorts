export type Recording = {
  receiptId: string;
  speaker: string;
  packId: string;
  title: string;
  lineId: string;
  locale: "ig-NG" | "en-NG";
  mode: "audio" | "video";
  seconds: number;
  codec: string | null;
  sampleRateHz: number | null;
  channels: number | null;
  receivedAt: string;
  review: "pending" | "approved" | "rejected";
  payment: "Due" | "Paid" | null;
  training: string;
  prompt: string | null;
};
export type Dataset = { asOf: string; rows: Recording[] };

// Explicit columns keep exports stable and prevent new API fields leaking into downloads.
const columns = [
  "receiptId",
  "speaker",
  "packId",
  "title",
  "lineId",
  "locale",
  "mode",
  "seconds",
  "codec",
  "sampleRateHz",
  "channels",
  "receivedAt",
  "review",
  "payment",
  "training",
  "prompt",
] as const satisfies readonly (keyof Recording)[];
function values(row: Recording) {
  return columns.map((key) =>
    key === "prompt" && row.training !== "Ready" ? null : row[key],
  );
}
export function csv(rows: Recording[]) {
  function quote(v: unknown) {
    const text = String(v ?? "");
    const safe = /^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  return (
    "\uFEFF" +
    [
      columns.join(","),
      ...rows.map((row) => values(row).map(quote).join(",")),
    ].join("\r\n") +
    "\r\n"
  );
}

export function notebook({ asOf, rows }: Dataset) {
  // Only base64 data enters Python source, never a user-supplied Python expression.
  const bytes = new TextEncoder().encode(
    JSON.stringify([columns, ...rows.map(values)]),
  );
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const encoded = btoa(binary);
  function md(id: string, source: string) {
    return { cell_type: "markdown", id, metadata: {}, source };
  }
  function code(id: string, source: string, hidden = false) {
    return {
      cell_type: "code",
      id,
      source,
      execution_count: null,
      outputs: [],
      metadata: hidden ? { jupyter: { source_hidden: true } } : {},
    };
  }
  return JSON.stringify(
    {
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {
        kernelspec: {
          name: "python3",
          language: "python",
          display_name: "Python 3",
        },
      },
      cells: [
        md(
          "intro",
          `# ÓLÚ · Recording inventory

**${rows.length.toLocaleString("en")} takes** from Studio · ${new Date(asOf).toISOString()}

Run all cells in a trusted local Python 3 notebook with pandas installed. Use **%pip install pandas** in a separate cell if needed. The selected records are embedded. No network access or login is needed.

Keep this file private. It contains pseudonymous operational data, without audio or video. Only rows marked Ready include script prompts. Prompts are expected speech, not verified transcripts. Eligibility can change. Refresh the snapshot in Studio before analysis and always use the live, permission-checked manifest and audio endpoints for training.`,
        ),
        code(
          "snapshot",
          `import base64, json
import pandas as pd

columns, *records = json.loads(base64.b64decode("${encoded}"))
df = pd.DataFrame(records, columns=columns)
df["receivedAt"] = pd.to_datetime(df["receivedAt"], utc=True)
df["seconds"] = pd.to_numeric(df["seconds"])
assert df["receiptId"].is_unique
assert df.loc[df.training != "Ready", "prompt"].isna().all()`,
          true,
        ),
        md(
          "inventory",
          "## Recording table\nEach row represents one submitted take. Retakes have distinct receipts. Filter the table below or use **df** in your own cells.",
        ),
        code(
          "table",
          `df[["speaker", "title", "lineId", "locale", "mode", "seconds", "review", "payment", "training", "prompt"]].head(50)`,
        ),
        md(
          "breakdown",
          "## Review and eligibility\nDurations here include all selected recordings, including video.",
        ),
        code(
          "summary",
          `df.groupby(["locale", "mode", "review", "training"]).agg(
    takes=("receiptId", "size"), speakers=("speaker", "nunique"), seconds=("seconds", "sum")
).round(2)`,
        ),
        md(
          "speaker-progress",
          "## Five hours per speaker\nThe target combines both languages. Only ready audio counts. A filtered export measures the selected subset.",
        ),
        code(
          "speakers",
          `ready = df.loc[df.training == "Ready"].copy()
assert (ready["mode"].eq("audio") & ready["review"].eq("approved") & ready["payment"].eq("Paid")).all()
hours = pd.DataFrame(index=pd.Index(df.speaker.unique(), name="speaker"))
for locale in ["ig-NG", "en-NG"]:
    seconds = ready.loc[ready.locale == locale].groupby("speaker").seconds.sum()
    hours[locale] = seconds.reindex(hours.index, fill_value=0) / 3600
hours["total"] = hours.sum(axis=1)
hours["hours_remaining"] = (5 - hours.total).clip(lower=0)
hours["progress_pct"] = (100 * hours.total / 5).clip(upper=100)
hours.sort_values("total", ascending=False).rename(index=lambda s: s[:10]).round(4)`,
        ),
        md(
          "pairs",
          "## Bilingual coverage\nCount distinct ready languages for the same performer, audition and line. A count of one can also reflect a filter applied in Studio.",
        ),
        code(
          "paired-lines",
          `pairs = ready.groupby(["speaker", "packId", "lineId"]).locale.nunique()
pairs.value_counts().rename(index={1: "One language", 2: "Both languages"}).rename("lines").to_frame()`,
        ),
        md(
          "formats",
          "## Audio formats and prompt length\nCheck the source sample rates and channels before preprocessing. Word counts use whitespace.",
        ),
        code(
          "quality",
          `ready["words"] = ready.prompt.astype("string").str.split().str.len()
ready.groupby(["locale", "codec", "sampleRateHz", "channels"], dropna=False).agg(
    takes=("receiptId", "size"), median_seconds=("seconds", "median"), median_words=("words", "median")
).round(2)`,
        ),
        md(
          "orthography",
          "## Igbo spelling and tone marks\nCount written features in distinct ready Igbo prompts. Missing tone marks indicate where an editor could check annotation. These counts cannot verify spoken tones or phonetic coverage.",
        ),
        code(
          "igbo",
          `import unicodedata

prompts = ready.loc[ready.locale == "ig-NG", "prompt"].dropna().drop_duplicates()
normalized = [unicodedata.normalize("NFD", p.casefold()) for p in prompts]
features = {letter: unicodedata.normalize("NFD", letter) for letter in "ịọụṅ"}
features.update({"acute": chr(0x301), "grave": chr(0x300), "macron": chr(0x304)})
pd.DataFrame([
    {"feature": name, "prompts": sum(token in p for p in normalized),
     "occurrences": sum(p.count(token) for p in normalized)}
    for name, token in features.items()
])`,
        ),
      ],
    },
    null,
    1,
  );
}
