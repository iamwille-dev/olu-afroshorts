import { languagesFor, progress, voiceName, spokenText } from "./spoken";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import db from "expo-sqlite/kv-store";
import { accountKey, request, SessionExpired } from "./auth";
import { Button, T, I, styles as s, gray, edge, accent } from "./ui";
import { theme } from "./theme";
import type { Pack } from "./Capture";
import { pendingUpload } from "./receipt";
import type { Submission } from "./sync";
import {
  history,
  naira,
  type Entry,
  type Decision,
  type Snapshot,
} from "./history";
import type { Lang } from "./Welcome";
type Translate = (en: string, ig: string) => string;
type Props = {
  id: string;
  focusReceipt?: string;
  lang: Lang;
  online: boolean;
  logout: () => void;
  items: Submission[];
  packs: Pack[];
  queue: () => void;
  retake: (entry: Entry) => void;
  onSnapshot: (entries: Entry[]) => void;
  resume: (p: Pack) => void;
};
const palette = {
  approved: "#70e5b2",
  pending: "#ffcc79",
  rejected: "#ff98a5",
};
const statusIcon = {
  approved: "checkmark-circle",
  pending: "time",
  rejected: "close-circle",
} as const;
const tabs = ["approved", "pending", "rejected"] as const;
const statusText = (key: Decision, t: Translate) =>
  ({
    approved: t("Approved", "Ekwetara"),
    pending: t("Pending", "Na-eche"),
    rejected: t("Rejected", "Ajụrụ"),
  })[key];
function stamp(value: string) {
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    pad(d.getDate()) +
    "/" +
    pad(d.getMonth() + 1) +
    "/" +
    d.getFullYear() +
    " · " +
    pad(d.getHours()) +
    ":" +
    pad(d.getMinutes())
  );
}
function cached(key: string): Snapshot | null {
  try {
    return JSON.parse(db.getItemSync(key) ?? "null");
  } catch {
    return null;
  }
}
export default function Dashboard({
  id,
  focusReceipt,
  lang,
  online,
  logout,
  items,
  packs,
  queue,
  retake,
  resume,
  onSnapshot,
}: Props) {
  const key = accountKey + "-dashboard-v1-" + id;
  const [snapshot, set] = useState<Snapshot | null>(() => cached(key));
  const [failed, fail] = useState(false),
    [loading, load] = useState(false);
  const generation = useRef(0);
  const expired = useRef(logout);
  expired.current = logout;
  const refresh = useCallback(async () => {
    if (!online) return;
    const run = ++generation.current;
    load(true);
    try {
      const result = await request<Omit<Snapshot, "syncedAt">>(
        "dashboard?languages=all",
      );
      if (run !== generation.current) return;
      const next = { ...result, syncedAt: new Date().toISOString() };
      set(next);
      onSnapshot(next.items);
      db.setItemSync(key, JSON.stringify(next));
      fail(false);
    } catch (error) {
      if (run !== generation.current) return;
      if (error instanceof SessionExpired) expired.current();
      else fail(true);
    } finally {
      if (run === generation.current) load(false);
    }
  }, [key, online, onSnapshot]);
  const queued = items.filter(pendingUpload).length;
  useEffect(() => {
    if (!online) {
      load(false);
      return;
    }
    void refresh();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    const poll = setInterval(() => {
      if (AppState.currentState === "active") void refresh();
    }, 60000);
    return () => {
      ++generation.current;
      listener.remove();
      clearInterval(poll);
    };
  }, [refresh, online, queued]);
  const { next } = progress([...items, ...(snapshot?.items ?? [])]);
  const pendingPacks = packs.filter((p) =>
    languagesFor(p).some((language) => next(p, language) >= 0),
  );
  return (
    <HistoryView
      lang={lang}
      focusReceipt={focusReceipt}
      entries={history(snapshot?.items ?? [], items, packs)}
      snapshot={snapshot}
      queued={queued}
      saved={items.filter((i) => i.conflictingReceiptId).length}
      pendingPacks={pendingPacks}
      online={online}
      failed={failed}
      loading={loading}
      refresh={refresh}
      queue={queue}
      retake={retake}
      queuedRetries={items
        .filter((i) => pendingUpload(i) && i.replacesReceiptId)
        .map((i) => i.replacesReceiptId!)}
      resume={resume}
    />
  );
}

type ViewProps = Pick<
  Props,
  "focusReceipt" | "lang" | "queue" | "resume" | "online"
> & {
  retake?: Props["retake"];
  queuedRetries?: string[];
  entries: Entry[];
  snapshot: Snapshot | null;
  queued: number;
  saved?: number;
  pendingPacks: Pack[];
  loading: boolean;
  failed: boolean;
  refresh: () => void;
};
export function HistoryView({
  lang,
  entries,
  focusReceipt,
  retake,
  queuedRetries = [],
  snapshot,
  queued,
  saved = 0,
  pendingPacks,
  online,
  failed,
  loading,
  refresh,
  queue,
  resume,
}: ViewProps) {
  const t: Translate = (en, ig) => (lang === "en" ? en : ig);
  const [filter, select] = useState<Decision | null>(null);
  const [open, expand] = useState(focusReceipt ?? "");
  const fees = entries.flatMap((item) => (item.ttsFee ? [item.ttsFee] : []));
  const outstanding = fees.reduce(
    (sum, f) => sum + (f.paidAt ? 0 : f.amountKobo),
    0,
  );
  const paid = fees.reduce((sum, f) => sum + (f.paidAt ? f.amountKobo : 0), 0);
  const replaced = new Set(entries.map((i) => i.replacesReceiptId));
  const visible = filter
    ? entries.filter((i) => i.status === filter)
    : focusReceipt
      ? [...entries].sort(
          (a, b) =>
            Number(b.receiptId === focusReceipt) -
            Number(a.receiptId === focusReceipt),
        )
      : entries;
  const counts = { approved: 0, pending: 0, rejected: 0 };
  for (const entry of entries) counts[entry.status]++;
  const change = (value: Decision | null) => {
    select(value);
    expand("");
  };
  const syncing = loading && !snapshot;
  const title = t("My tapes", "Ndekọ m");
  return (
    <FlatList
      contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
      refreshControl={
        online ? (
          <RefreshControl
            refreshing={loading}
            onRefresh={refresh}
            tintColor={accent}
            colors={[theme.primary]}
          />
        ) : undefined
      }
      data={visible}
      keyExtractor={(item) => item.receiptId}
      ListHeaderComponent={
        <View style={{ gap: 16 }}>
          <View style={[s.row, css.between]}>
            <T bold size={31}>
              {title}
            </T>
            {online && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Refresh dashboard", "Melite ndekọ m")}
                disabled={loading}
                onPress={refresh}
                style={css.refresh}
              >
                {loading ? (
                  <ActivityIndicator color={accent} />
                ) : (
                  <I name="refresh-outline" size={20} />
                )}
              </Pressable>
            )}
          </View>
          <LinearGradient
            colors={theme.earnings}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[s.box, css.hero]}
          >
            <View style={s.row}>
              <I name="wallet-outline" color={accent} size={19} />
              <T bold size={15}>
                {fees.length
                  ? t("Voice fees due", "Ụgwọ olu fọdụrụ")
                  : t("Estimated earnings", "Atụmatụ ego")}
              </T>
            </View>
            <T bold size={38} adjustsFontSizeToFit numberOfLines={1}>
              {snapshot
                ? naira(fees.length ? outstanding : snapshot.estimatedKobo)
                : syncing
                  ? "…"
                  : t("Unavailable", "Adịghị")}
            </T>
            <T color={theme.mint} size={13}>
              {fees.length
                ? t("Paid", "Akwụla ụgwọ") +
                  " · " +
                  naira(paid) +
                  " · " +
                  t("Paid outside ÓLÚ", "A na-akwụ ụgwọ n’èzí ÓLÚ")
                : t(
                    "Pilot estimate only. Fees apply only to approved licensed audio.",
                    "Atụmatụ nnwale naanị. Ụgwọ bụ maka ndekọ olu e nyere ikike ma kwado.",
                  )}
            </T>
            <View style={[s.row, css.stats]}>
              {tabs.map((k) => (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityState={{ selected: filter === k }}
                  onPress={() => change(k === filter ? null : k)}
                  style={[
                    css.stat,
                    filter === k && {
                      backgroundColor: theme.pill,
                      borderColor: palette[k],
                    },
                  ]}
                >
                  <T bold size={24} color={palette[k]}>
                    {counts[k]}
                  </T>
                  <T size={12} bold>
                    {statusText(k, t)}
                  </T>
                </Pressable>
              ))}
            </View>
          </LinearGradient>
          {(!online || failed) && (
            <T color={gray} size={13} accessibilityLiveRegion="polite">
              {online
                ? t(
                    "Couldn’t refresh. Pull down to retry.",
                    "Mmelite agaghị. Dọrọ ala ka ị nwaa ọzọ.",
                  )
                : t("Offline.", "Enweghị njikọ.")}{" "}
              {snapshot
                ? t("Last sync", "Mmelite ikpeazụ") +
                  " · " +
                  stamp(snapshot.syncedAt)
                : t(
                    "Connect to see review decisions.",
                    "Jikọọ ka ị hụ mkpebi nyocha.",
                  )}
            </T>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={queue}
            style={[s.row, css.queue]}
          >
            <I
              name="cloud-upload-outline"
              size={20}
              color={queued ? accent : gray}
            />
            <T style={{ flex: 1 }} bold size={14}>
              {t("Upload queue", "Ndekọ na-eche mbufe")}
            </T>
            <T color={gray} size={14}>
              {queued}
            </T>
            <I name="chevron-forward" color={gray} size={16} />
          </Pressable>
          {saved > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={queue}
              style={[s.row, css.queue]}
            >
              <I name="phone-portrait-outline" size={20} color={accent} />
              <T style={{ flex: 1 }} bold size={14}>
                {t("Saved on this device", "Echekwara na ekwentị a")}
              </T>
              <T color={gray} size={14}>
                {saved}
              </T>
              <I name="chevron-forward" color={gray} size={16} />
            </Pressable>
          )}
          <View style={[s.row, css.between]}>
            <T bold size={20} style={{ flex: 1 }}>
              {filter
                ? statusText(filter, t)
                : t("Submission history", "Ndekọ ezitere")}{" "}
              · {visible.length}
            </T>
            {filter && (
              <Pressable
                onPress={() => change(null)}
                hitSlop={10}
                accessibilityRole="button"
              >
                <T bold color={accent} size={14}>
                  {t("Show all", "Gosi ha niile")}
                </T>
              </Pressable>
            )}
          </View>
        </View>
      }
      ListEmptyComponent={
        <T style={{ paddingVertical: 22 }} color={gray}>
          {syncing
            ? t("Loading submissions…", "Na-ebudata ndekọ…")
            : filter
              ? t("No takes with this status.", "Enweghị ndekọ dị otu a.")
              : t(
                  "Submitted takes appear here after upload.",
                  "Ndekọ ezitere ga-apụta ebe a.",
                )}
        </T>
      }
      renderItem={({ item }) => (
        <HistoryRow
          item={item}
          retake={retake}
          replacement={
            replaced.has(item.receiptId)
              ? "sent"
              : queuedRetries.includes(item.receiptId)
                ? "queued"
                : undefined
          }
          t={t}
          expanded={open === item.receiptId}
          toggle={() => expand(open === item.receiptId ? "" : item.receiptId)}
        />
      )}
      ListFooterComponent={
        pendingPacks.length ? (
          <View style={{ gap: 10, marginTop: 24 }}>
            <T bold size={19}>
              {t("Continue recording", "Gaa n’ihu na ndekọ")}
            </T>
            {pendingPacks.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => resume(p)}
                style={[s.box, s.row, { padding: 14 }]}
              >
                <I name="play-circle-outline" color={accent} />
                <T bold style={{ flex: 1 }}>
                  {p.title}
                  {p.languageName && " · " + p.languageName}
                </T>
                <I name="chevron-forward" color={gray} size={16} />
              </Pressable>
            ))}
          </View>
        ) : undefined
      }
    />
  );
}

function HistoryRow({
  item,
  retake,
  replacement,
  t,
  expanded,
  toggle,
}: {
  item: Entry;
  retake?: Props["retake"];
  replacement?: "sent" | "queued";
  t: Translate;
  expanded: boolean;
  toggle: () => void;
}) {
  const color = palette[item.status];
  const spoken = item.spokenLanguage ?? "ig-NG";
  const label = t("Line", "Ahịrị") + " " + item.lineId.padStart(2, "0");
  return (
    <View style={[s.divider, { gap: 10 }]}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={{ gap: 8 }}
      >
        <View style={s.row}>
          <View style={css.format}>
            <I
              name={item.mode === "video" ? "videocam-outline" : "mic-outline"}
              color={theme.mint}
              size={20}
            />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <T bold>{item.title}</T>
            <T color={gray} size={12}>
              {label} · {voiceName(item, spoken)} · {item.seconds.toFixed(1)}s
              {item.receivedAt
                ? " · " + stamp(item.receivedAt).split(" · ")[0]
                : ""}
            </T>
          </View>
          <I
            name={expanded ? "chevron-up" : "chevron-down"}
            size={17}
            color={gray}
          />
        </View>
        <T numberOfLines={expanded ? undefined : 2} size={15}>
          {spokenText(item, spoken)}
        </T>
        <View style={s.row}>
          <I name={statusIcon[item.status]} size={16} color={color} />
          <T size={13} bold color={color} style={{ flex: 1 }}>
            {statusText(item.status, t)}
          </T>
          {item.ttsFee && (
            <T bold color={color} size={14}>
              {item.ttsFee.paidAt ? t("Paid", "Akwụla") : t("Due", "Fọdụrụ")} ·{" "}
              {naira(item.ttsFee.amountKobo)}
            </T>
          )}
        </View>
      </Pressable>
      {item.status === "rejected" && item.reason && (
        <View style={css.feedback}>
          <T size={13} color={color} bold>
            {t("Reviewer feedback", "Nzaghachi onye nyocha")}
          </T>
          <T selectable size={15}>
            {item.reason}
          </T>
        </View>
      )}
      {item.status === "rejected" &&
        (replacement ? (
          <View style={s.row}>
            <I
              size={17}
              color={gray}
              name={
                replacement === "sent"
                  ? "checkmark-circle-outline"
                  : "cloud-upload-outline"
              }
            />
            <T size={14} color={gray}>
              {replacement === "sent"
                ? t("New take submitted", "Ezigala ndekọ ọhụrụ")
                : t("New take queued", "Ndekọ ọhụrụ na-eche mbufe")}
            </T>
          </View>
        ) : (
          retake && (
            <Button
              title={t("Re-record", "Dekọọ ọzọ")}
              icon="refresh-outline"
              onPress={() => retake(item)}
            />
          )
        ))}
      {expanded && (
        <View style={[s.box, { gap: 9, padding: 13 }]}>
          <T bold>
            {item.role} ·{" "}
            {item.mode === "video" ? t("Video", "Vidiyo") : t("Audio", "Olu")}
          </T>
          {(item.language ? ["en-NG"] : languagesFor(item))
            .filter((l) => l !== spoken)
            .map((l) => (
              <T key={l} size={14}>
                {voiceName(item, l)} · {spokenText(item, l)}
              </T>
            ))}
          <T size={14} color={gray}>
            {item.direction}
          </T>
          <T size={14}>
            {item.ttsFee || item.ttsPending
              ? t(
                  "Rate per approved audio take",
                  "Ụgwọ maka ndekọ olu a kwadoro",
                )
              : t("Pilot estimate only", "Atụmatụ nnwale naanị")}{" "}
            · {naira(item.rateKobo)}
          </T>
          {item.ttsFee && (
            <T bold>
              {item.ttsFee.paidAt
                ? t("Paid", "Akwụla") + " · " + stamp(item.ttsFee.paidAt)
                : t("Payment due", "Ụgwọ fọdụrụ")}{" "}
              · {naira(item.ttsFee.amountKobo)}
            </T>
          )}
          {item.receivedAt && (
            <T color={gray} size={13}>
              {t("Received", "Anatara")} · {stamp(item.receivedAt)}
            </T>
          )}
          {item.reviewedAt && (
            <T color={gray} size={13}>
              {t("Reviewed", "Enyochara")} · {stamp(item.reviewedAt)}
            </T>
          )}
          <T color={gray} size={12} selectable>
            {t("Receipt", "Risiti")} · {item.receiptId}
          </T>
        </View>
      )}
    </View>
  );
}
const css = StyleSheet.create({
  between: { justifyContent: "space-between" },
  refresh: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: { padding: 17, gap: 6, borderRadius: 20 },
  stats: {
    borderTopWidth: 1,
    borderColor: edge,
    marginTop: 9,
    paddingTop: 10,
    gap: 3,
  },
  stat: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 6,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  queue: { minHeight: 44, paddingHorizontal: 3 },
  format: {
    backgroundColor: theme.pill,
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  feedback: {
    backgroundColor: theme.surface,
    borderRadius: 12,
    padding: 12,
    gap: 5,
  },
});
