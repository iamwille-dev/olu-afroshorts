import { VoicePermissions } from "./VoicePermissions";
import { eligibleGrant, type VoiceState } from "./voice";
import { useNotifications } from "./notifications";
import type { Entry } from "./history";
import {
  draftKey,
  languagesFor,
  type LanguageInfo,
  type Prompt,
  progress,
  voiceName,
  spokenText,
  type SpokenLanguage,
  type RecordedLine,
} from "./spoken";
import Dashboard from "./Dashboard";
import { File, Paths } from "expo-file-system";
import { Discovery } from "./Discovery";
import { theme } from "./theme";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  BackHandler,
  Pressable,
  View,
  Switch,
  ActivityIndicator,
} from "react-native";
import { useNetInfo } from "@react-native-community/netinfo";
import db from "expo-sqlite/kv-store";
import { auth, request, SessionExpired } from "./auth";
import { useSync, type Submission } from "./sync";
import CameraScreen, { type Take } from "./CameraScreen";
import { Terms, type Lang } from "./Welcome";
import {
  Brand,
  Button,
  Page,
  T,
  I,
  styles as s,
  accent,
  gray,
  edge,
  Cover,
} from "./ui";

import { pendingUpload, sameAttempt } from "./receipt";
import { Review, Thumb } from "./capture/Review";
function Preview({ take }: { take: Take }) {
  return (
    <View
      style={[
        s.box,
        {
          width: 76,
          height: 80,
          alignItems: "center",
          justifyContent: "center",
        },
      ]}
    >
      {take.mode === "video" ? (
        <Thumb key={take.id} uri={take.uri} />
      ) : (
        <I name="mic-outline" size={30} color={accent} />
      )}
    </View>
  );
}
export type Pack = LanguageInfo & {
  id: string;
  title: string;
  role: string;
  description: string;
  rateKobo: number;
  lines: (Prompt & { id: string; direction: string })[];
};
type Data = {
  packs: Pack[];
  drafts: Record<string, Take[]>;
  items: Submission[];
  wifi: boolean;
  remote?: RecordedLine[];
};
type Screen =
  | "home"
  | "detail"
  | "script"
  | "camera"
  | "confirm"
  | "status"
  | "tapes"
  | "account"
  | "voice"
  | "terms"
  | "queue";
const pad = (v: number) => String(v).padStart(2, "0");
export default function Capture({
  id,
  lang,
  logout,
}: {
  id: string;
  lang: Lang;
  logout: () => void;
}) {
  const t = (en: string, ig: string) => (lang === "en" ? en : ig);
  const key = "library-" + id;
  const [data, set] = useState<Data>(
    () =>
      JSON.parse(db.getItemSync(key) ?? "null", (field, value) => {
        // iOS can relocate the sandbox on app update.
        if (
          field === "uri" &&
          typeof value === "string" &&
          /[/]take-[0-9]+[.](mp4|mov|m4a)$/i.test(value)
        ) {
          return new File(Paths.document, value.split("/").pop()!).uri;
        }
        return value;
      }) ?? {
        packs: [],
        drafts: {},
        items: [],
        wifi: true,
      },
  );
  const latest = useRef(data);
  function save(changes: Partial<Data>) {
    const next = { ...latest.current, ...changes };
    db.setItemSync(key, JSON.stringify(next));
    latest.current = next;
    set(next);
  }
  const rememberProgress = React.useCallback((entries: RecordedLine[]) => {
    const remote = entries.map(({ packId, lineId, spokenLanguage }) => ({
      packId,
      lineId,
      spokenLanguage,
    }));
    save({ remote });
  }, []);
  const [catalog, list] = useState<Pack[]>([]);
  const [screen, go] = useState<Screen>("home"),
    [downloaded, filter] = useState(false);
  const [packId, choose] = useState(""),
    [index, lineAt] = useState(0),
    [selected, select] = useState<Take>();
  const [spoken, speak] = useState<SpokenLanguage>("ig-NG");
  const { next, recorded, preferred } = React.useMemo(
    () => progress([...data.items, ...(data.remote ?? [])]),
    [data.items, data.remote],
  );
  const [retryEntry, retry] = useState<Entry>();
  const [busy, wait] = useState(false),
    [failure, fail] = useState(false);
  const [previous, remember] = useState<Screen>("detail");
  const network = useNetInfo(),
    online = network.isConnected === true;
  const sync = useSync(
    data.items,
    online && (!data.wifi || network.type === "wifi"),
    (receipt) => {
      save({
        items: latest.current.items.map((v) =>
          v.take.id === receipt.take.id ? receipt : v,
        ),
      });
    },
  );
  const [voice, setVoice] = useState<VoiceState | null>(null);
  const voiceRequest = useRef(0);
  async function loadVoice() {
    const generation = ++voiceRequest.current;
    try {
      const result = await request<VoiceState>("voice-permissions");
      if (generation === voiceRequest.current) setVoice(result);
    } catch {
      if (generation === voiceRequest.current) setVoice(null);
    }
  }
  useEffect(() => {
    if (
      !online ||
      !(screen === "home" || screen === "account" || screen === "voice")
    )
      return;
    void loadVoice();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void loadVoice();
    });
    return () => {
      sub.remove();
      ++voiceRequest.current;
    };
  }, [online, screen, id]);
  const showVoice = () => {
    remember(screen);
    go("voice");
  };
  const pending = data.items.filter(pendingUpload);
  const saved = data.items.filter((i) => i.conflictingReceiptId);
  function handle(error: unknown) {
    if (error instanceof SessionExpired) {
      logout();
      return;
    }
    Alert.alert(t("Could not connect", "Njikọ adịghị"), String(error));
  }
  const [focusReceipt, focus] = useState("");
  const [alertId, bump] = useState(0);
  const incoming = useRef("");
  const alerts = useNotifications(id, lang, online, (target) => {
    if (screen === "camera" || screen === "confirm") return;
    if (target.kind === "review") {
      focus(target.receiptId);
      bump((i) => i + 1);
      go("tapes");
    } else {
      incoming.current = target.packId;
      filter(false);
      bump((i) => i + 1);
      go("home");
    }
  });
  const catalogRequest = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    const generation = ++catalogRequest.current;
    setRefreshing(true);
    fail(false);
    try {
      const [next, received] = await Promise.all([
        request<Pack[]>("packs?languages=all"),
        request<RecordedLine[]>("takes?view=progress"),
      ]);
      if (catalogRequest.current === generation) {
        save({ remote: received });
        list(next);
        const target = next.find((p) => p.id === incoming.current);
        incoming.current = "";
        if (target) open(target);
      }
    } catch (error) {
      if (catalogRequest.current !== generation) return;
      fail(true);
      if (error instanceof SessionExpired) logout();
    } finally {
      if (catalogRequest.current === generation) setRefreshing(false);
    }
  }
  useEffect(() => {
    if (!online || screen !== "home" || downloaded) return;
    void refresh();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      ++catalogRequest.current;
      listener.remove();
    };
  }, [online, screen, downloaded, alertId]);
  useEffect(() => {
    if (screen !== "tapes") focus("");
    if (screen !== "home") incoming.current = "";
  }, [screen]);
  const available =
    downloaded || !online ? data.packs : catalog.length ? catalog : data.packs;
  const pack =
    data.packs.find((p) => p.id === packId) ??
    catalog.find((p) => p.id === packId);
  const current = pack?.lines[index];
  const receipt =
    screen === "status"
      ? data.items.find((v) => v.take.id === selected?.id)
      : undefined;
  const replacement = receipt?.replacesReceiptId ?? retryEntry?.receiptId;
  const lineKey = draftKey(
    { packId, lineId: current?.id ?? "", spokenLanguage: spoken },
    replacement,
  );
  const takes = data.drafts[lineKey] ?? [];
  const stored = (p: Pack) => data.packs.some((v) => v.id === p.id);
  const nextLine = (p: Pack) => next(p, spoken);
  const languages = pack ? languagesFor(pack) : [];
  const otherLanguages = languages.filter((l) => l !== spoken);
  function switchLine(language: SpokenLanguage) {
    retry(undefined);
    select(undefined);
    speak(language);
    go("script");
  }
  const rate = (p: Pack) =>
    p.language
      ? t("Private review only", "Nnyocha nzuzo naanị")
      : "₦" +
        p.rateKobo / 100 +
        (voice?.grantId
          ? t(
              " per approved licensed audio take",
              " maka ndekọ olu enyere ikike ma kwado",
            )
          : t(" pilot estimate", " atụmatụ nnwale"));
  const line = t("Line ", "Ahịrị ") + pad(index + 1);
  async function retake(entry: Entry) {
    if (busy || entry.status !== "rejected") return;
    let source = latest.current.packs.find((p) => p.id === entry.packId);
    if (!source) {
      if (!online)
        return Alert.alert(
          t(
            "Connect to download this script",
            "Jikọọ na ịntanetị ka ibudata edemede a",
          ),
        );
      wait(true);
      try {
        source = await request<Pack>("packs/" + entry.packId + "/claim", {});
        save({
          packs: [
            ...latest.current.packs.filter((p) => p.id !== entry.packId),
            source,
          ],
        });
      } catch (error) {
        handle(error);
        return;
      } finally {
        wait(false);
      }
    }
    const at = source.lines.findIndex((l) => l.id === entry.lineId);
    if (at < 0) return Alert.alert(t("Line unavailable", "Ahịrị a adịghị"));
    speak(entry.spokenLanguage ?? "ig-NG");
    retry(entry);
    select(undefined);
    choose(source.id);
    lineAt(at);
    go("camera");
  }
  function open(p: Pack) {
    lineAt(0);
    speak(preferred(p, spoken));
    retry(undefined);
    choose(p.id);
    go("detail");
  }
  function resume(p: Pack) {
    retry(undefined);
    const i = nextLine(p);
    if (i < 0) {
      go("tapes");
      return;
    }
    lineAt(i);
    go("script");
  }
  async function download(p: Pack) {
    wait(true);
    try {
      const result = await request<Pack>("packs/" + p.id + "/claim", {});
      save({
        packs: [...latest.current.packs.filter((v) => v.id !== p.id), result],
      });
      resume(result);
    } catch (e) {
      handle(e);
    } finally {
      wait(false);
    }
  }
  function back() {
    if (screen === "home") return false;
    go(
      screen === "terms" || screen === "voice"
        ? previous
        : screen === "script"
          ? "detail"
          : screen === "camera"
            ? retryEntry
              ? "tapes"
              : "script"
            : screen === "confirm"
              ? "camera"
              : screen === "status"
                ? "tapes"
                : "home",
    );
    return true;
  }
  useEffect(() => {
    if (screen === "camera" || receipt?.conflictingReceiptId) return;
    const h = BackHandler.addEventListener("hardwareBackPress", back);
    return () => h.remove();
  });
  function terms() {
    remember(screen);
    go("terms");
  }
  function submit(take: Take) {
    if (!current) return;
    const attempt = {
      packId,
      lineId: current.id,
      spokenLanguage: spoken,
      replacesReceiptId: replacement,
    };
    const existing = latest.current.items.find((i) => sameAttempt(i, attempt));
    if (existing) {
      if (existing.take.id !== take.id) {
        Alert.alert(
          t("Take already selected", "Ahọrọla ndekọ"),
          t(
            "Your other takes are still saved on this device.",
            "Ndekọ ndị ọzọ ka dị na ekwentị a.",
          ),
        );
      }
      select(existing.take);
      go("status");
      return;
    }
    save({
      items: [
        ...latest.current.items,
        {
          ...attempt,
          take: {
            ...take,
            ttsGrant:
              take.ttsGrant === voice?.grantId ? take.ttsGrant : undefined,
          },
        },
      ],
    });
    go("status");
  }
  const queueLabel = t("Upload queue", "Ndekọ na-eche mbufe");
  const home = t("Auditions", "Nnwale"),
    tapes = t("My tapes", "Ndekọ m");
  const link = (text: string, action: () => void) => (
    <Pressable onPress={action} hitSlop={8}>
      <T color={accent} bold style={{ textDecorationLine: "underline" }}>
        {text}
      </T>
    </Pressable>
  );
  const nav = screen === "home" || screen === "tapes" || screen === "account";
  if (receipt?.conflictingReceiptId && pack && current) {
    const local = takes.some((take) => take.id === receipt.take.id)
      ? takes
      : [...takes, receipt.take];
    return (
      <Review
        savedId={receipt.take.id}
        props={{
          number: index + 1,
          total: pack.lines.length,
          offline: !online,
          lang,
          recordingLanguage: voiceName(pack, spoken),
          line: spokenText(current, spoken),
          takes: local,
          onBack: () => go("queue"),
        }}
      />
    );
  }
  if (screen === "camera" && pack && current)
    return (
      <CameraScreen
        number={index + 1}
        total={pack.lines.length}
        offline={!online}
        lang={lang}
        feedback={retryEntry?.reason}
        initialMode={retryEntry?.mode}
        recordingLanguage={voiceName(pack, spoken)}
        line={spokenText(current, spoken)}
        takes={takes}
        onBack={back}
        onTake={(take) =>
          save({
            drafts: {
              ...latest.current.drafts,
              [lineKey]: [
                ...takes,
                {
                  ...take,
                  ttsGrant: pack.language
                    ? undefined
                    : eligibleGrant(voice, take.mode, pack.rateKobo),
                },
              ],
            },
          })
        }
        onSelect={(take) => {
          select(take);
          go("confirm");
        }}
      />
    );
  function content() {
    if (screen === "voice")
      return (
        <VoicePermissions
          key={(voice?.revision ?? "new") + (voice?.snapshot ?? "")}
          lang={lang}
          state={voice}
          refresh={loadVoice}
          close={back}
          done={(v) => {
            ++voiceRequest.current;
            setVoice(v);
            go(previous);
          }}
        />
      );
    if (screen === "home")
      return (
        <Page>
          <View style={s.row}>
            {[t("Available", "Dị ugbu a"), t("Downloaded", "Ebudatara")].map(
              (label, i) => {
                const active = !!i === (downloaded || !online);
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    disabled={!online && !i}
                    hitSlop={4}
                    onPress={() => filter(!!i)}
                    style={{
                      paddingHorizontal: 18,
                      paddingVertical: 9,
                      borderRadius: 20,
                      backgroundColor: active ? theme.action : theme.pill,
                    }}
                  >
                    <T
                      bold
                      size={12}
                      style={{ letterSpacing: 0.5, textTransform: "uppercase" }}
                      color={active ? theme.ink : gray}
                    >
                      {label}
                    </T>
                  </Pressable>
                );
              },
            )}
          </View>
          {voice?.enabled && !voice.action && (
            <View style={[s.box, { padding: 16, gap: 10 }]}>
              <T bold>
                {t(
                  "Optional paid voice training",
                  "Ọzụzụ olu maka ụgwọ ma ị chọọ",
                )}
              </T>
              <T>
                {t(
                  "Choose whether your audio can train commercial Igbo and Nigerian English speech models. Private review is the default. Recruitment and payment happen outside ÓLÚ.",
                  "Họrọ ma a ga-eji olu gị zụọ teknụzụ Igbo na Bekee Naịjirịa maka azụmahịa. Nnyocha nzuzo bụ nhọrọ mbụ. A na-ahọrọ ndị ọrụ ma na-akwụ ha ụgwọ n’èzí ÓLÚ.",
                )}
              </T>
              {link(t("Review voice license", "Gụọ ikikere olu"), showVoice)}
            </View>
          )}
          {pending.length > 0 &&
            link(queueLabel + " · " + pending.length, () => go("queue"))}
          {failure &&
            online &&
            link(t("Retry connection", "Nwaa njikọ ọzọ"), refresh)}
          {!available.length &&
            (online && !downloaded && !failure ? (
              <ActivityIndicator color={accent} />
            ) : (
              <T color={gray}>
                {t(
                  "Download an audition while online to record offline.",
                  "Budata nnwale mgbe ị nọ n’ịntanetị.",
                )}
              </T>
            ))}
          {!!available.length && (
            <Discovery
              key={available.map((p) => p.id).join(",")}
              packs={available}
              open={open}
              stored={stored}
              rate={rate}
              t={t}
            />
          )}
        </Page>
      );
    if (screen === "terms")
      return (
        <Page>
          <Terms lang={lang} />
          <T color={gray}>
            {t(
              "A separate voice license can allow paid training for covered audio. Check Voice permissions in Account.",
              "Ikikere olu pụrụ iche nwere ike ikwe ka e jiri ndekọ olu zụọ AI maka ụgwọ. Lelee Ikike olu n’Akaụntụ.",
            )}
          </T>
          <T>
            {t(
              "Read the exact line clearly. Keep your face in frame for video and follow the direction.",
              "Gụọ ahịrị ahụ nke ọma. Gosi ihu gị na vidio, sorokwa ntuziaka.",
            )}
          </T>
          <Button title={t("Go back", "Laghachi")} onPress={back} />
        </Page>
      );
    if (screen === "account")
      return (
        <Page>
          <T size={31} bold>
            {t("Account", "Akaụntụ")}
          </T>
          <T>
            {lang === "en" ? "English" : "Igbo"} ·{" "}
            {t("Test account", "Akaụntụ nnwale")}
          </T>
          {alerts.control}
          {link(t("Voice permissions", "Ikike olu"), showVoice)}
          {voice && (
            <T color={gray}>
              {voice.grantId
                ? t(
                    "Commercial speech license active",
                    "Ikikere olu azụmahịa dị ire",
                  )
                : t("Private review only", "Nnyocha nzuzo naanị")}
            </T>
          )}
          {link(t("Pilot terms", "Iwu nnwale"), terms)}
          <Button
            secondary
            title={t("Sign out", "Pụọ")}
            onPress={async () => {
              try {
                await alerts.disconnect();
                const res = await auth.signOut();
                if (res.error) throw Error(res.error.message);
                logout();
              } catch (e) {
                handle(e);
              }
            }}
          />
          <T size={14} color={gray}>
            {t(
              "Private drafts stay on this device for your next sign-in.",
              "Ndekọ gị ga-anọ na ekwentị a ruo mgbe ị lọtara.",
            )}
          </T>
        </Page>
      );
    if (screen === "tapes")
      return (
        <Dashboard
          key={id + alertId}
          focusReceipt={focusReceipt}
          id={id}
          lang={lang}
          logout={logout}
          online={online}
          items={data.items}
          packs={data.packs}
          retake={retake}
          queue={() => go("queue")}
          resume={open}
          onSnapshot={rememberProgress}
        />
      );
    if (screen === "queue") {
      return (
        <Page>
          <T size={32} bold>
            {queueLabel}
          </T>
          <View style={s.row}>
            <T style={{ flex: 1 }}>{t("Wi-Fi only", "Naanị Wi-Fi")}</T>
            <Switch
              value={data.wifi}
              onValueChange={(wifi) => save({ wifi })}
              trackColor={{ true: theme.primary }}
            />
          </View>
          {sync.error && (
            <>
              <T>{sync.error}</T>
              {link(t("Retry", "Nwaa ọzọ"), sync.retry)}
            </>
          )}
          {!pending.length && (
            <T color={gray}>{t("No pending uploads", "Ọ dịghị nke fọdụrụ")}</T>
          )}
          {pending.map(renderUpload)}
          {saved.length > 0 && (
            <>
              <T bold size={21}>
                {t("Saved on this device", "Echekwara na ekwentị a")}
              </T>
              <T color={gray}>
                {t(
                  "Another take was submitted for each of these lines. You can play your local takes here.",
                  "E zitela ndekọ ọzọ maka ahịrị ndị a. Ị nwere ike ịkpọ ndekọ gị ebe a.",
                )}
              </T>
              {saved.map(renderUpload)}
            </>
          )}
        </Page>
      );
      function renderUpload(item: Submission) {
        const p = data.packs.find((p) => p.id === item.packId)!;
        return (
          <Pressable
            key={item.take.id}
            style={[s.row, s.divider]}
            onPress={() => {
              retry(undefined);
              speak(item.spokenLanguage ?? "ig-NG");
              select(item.take);
              choose(p.id);
              lineAt(p.lines.findIndex((l) => l.id === item.lineId));
              go("status");
            }}
          >
            <Preview take={item.take} />
            <View style={{ flex: 1 }}>
              <T bold>{p.title}</T>
              <T color={gray}>
                {t("Line", "Ahịrị")} {pad(Number(item.lineId))} ·{" "}
                {voiceName(p, item.spokenLanguage ?? "ig-NG")}
              </T>
              <T color={accent}>
                {item.conflictingReceiptId
                  ? t("Review saved takes", "Lelee ndekọ echekwara")
                  : item.take.id === sync.activeId
                    ? sync.error
                      ? t("Retry needed", "Nwaa ọzọ")
                      : sync.percent + "%"
                    : t("Queued", "Na-eche")}
              </T>
            </View>
            <I name="chevron-forward" />
          </Pressable>
        );
      }
    }
    if (!pack || !current) return null;
    if (screen === "detail")
      return (
        <Page
          pinned
          foot={
            <Button
              icon={stored(pack) ? "play-outline" : "download-outline"}
              disabled={busy}
              title={
                stored(pack)
                  ? nextLine(pack) < 0
                    ? tapes
                    : t("Continue audition", "Gaa n’ihu")
                  : t("Download audition", "Budata nnwale")
              }
              onPress={() => (stored(pack) ? resume(pack) : download(pack))}
            />
          }
        >
          <View style={s.box}>
            <Cover id={pack.id} />
          </View>
          <T size={29} bold>
            {pack.title}
          </T>
          <T bold>{t("Recording language", "Asụsụ ndekọ")}</T>
          <View style={s.box}>
            {languages.map((language, i) => {
              const count = pack.lines.filter((l) =>
                recorded(pack.id, l.id, language),
              ).length;
              const active = language === spoken;
              return (
                <Pressable
                  key={language}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  disabled={busy}
                  onPress={() => speak(language)}
                  style={[
                    s.row,
                    {
                      padding: 14,
                      borderTopWidth: i ? 1 : 0,
                      borderColor: edge,
                    },
                  ]}
                >
                  <I
                    name={active ? "radio-button-on" : "radio-button-off"}
                    color={active ? accent : gray}
                  />
                  <T bold style={{ flex: 1 }} color={active ? accent : "white"}>
                    {voiceName(pack, language)}
                  </T>
                  <T size={14} color={gray}>
                    {count}/{pack.lines.length}
                  </T>
                </Pressable>
              );
            })}
          </View>
          <T size={14} color={gray}>
            {pack.language
              ? t(
                  "English is provided for reference only.",
                  "Bekee bụ naanị maka ntụaka.",
                )
              : t(
                  "Record one language or both. Each recording is reviewed separately.",
                  "Dekọọ otu asụsụ ma ọ bụ ha abụọ. A ga-enyocha ndekọ ọ bụla iche.",
                )}
          </T>
          <T size={20} bold>
            {t("Your role", "Ọrụ gị")} · {pack.role}
          </T>
          <T>{pack.description}</T>
          <View style={[s.box, { paddingHorizontal: 14 }]}>
            {[
              pack.lines.length +
                " " +
                t(
                  pack.lines.length === 1
                    ? "line · Video or audio"
                    : "lines · Video or audio",
                  "ahịrị · Vidio ma ọ bụ olu",
                ),
              rate(pack),
              t(
                "Script under 1 MB · Up to 30s per take",
                "Edemede erughị 1 MB · Sekọnd 30",
              ),
            ].map((v) => (
              <T key={v} style={s.divider}>
                {v}
              </T>
            ))}
          </View>
          {link(t("Review criteria & usage terms", "Ụkpụrụ na iwu"), terms)}
        </Page>
      );
    if (screen === "script")
      return (
        <Page
          foot={
            <>
              <T color={gray}>
                ✓ {t("Saved for offline use", "Echekwara na ekwentị")}
              </T>
              <Button
                icon="videocam-outline"
                title={
                  takes.length
                    ? t("Review takes", "Lelee ndekọ")
                    : t("Open camera", "Mepee igwefoto")
                }
                onPress={() => go("camera")}
              />
            </>
          }
        >
          <T size={21} bold>
            {line} {t("of", "n’ime")} {pad(pack.lines.length)}
          </T>
          <View style={[s.row, { gap: Math.min(10, 120 / pack.lines.length) }]}>
            {pack.lines.map((l, i) => (
              <View
                key={l.id}
                style={{
                  height: 6,
                  flex: 1,
                  borderRadius: 3,
                  backgroundColor:
                    i === index || recorded(pack.id, l.id, spoken)
                      ? accent
                      : edge,
                }}
              />
            ))}
          </View>
          <T color={gray}>
            {pack.title} · {pack.role}
          </T>
          <T>{pack.description}</T>
          <T bold style={{ marginTop: 16 }}>
            {t("Record in", "Dekọọ na")} {voiceName(pack, spoken)}
          </T>
          <T bold color={accent} size={35}>
            {spokenText(current, spoken)}
          </T>
          {pack.language && (
            <View style={{ gap: 6 }}>
              <T size={14} bold color={gray}>
                Nigerian English
              </T>
              <T size={19}>{current.en}</T>
            </View>
          )}
          {otherLanguages.map((l) => (
            <View key={l} style={{ gap: 6 }}>
              <T size={14} bold color={gray}>
                {voiceName(pack, l)}
              </T>
              <T size={19}>{spokenText(current, l)}</T>
              {recorded(pack.id, current.id, l) ? (
                <T color={gray} size={14}>
                  ✓ {t("Already recorded", "Edekọọla ya")}
                </T>
              ) : (
                link(
                  t("Switch to ", "Gbanwee gaa na ") + voiceName(pack, l),
                  () => switchLine(l),
                )
              )}
            </View>
          ))}
          <View style={[s.row, s.box, { padding: 16 }]}>
            <I name="film-outline" />
            <T style={{ flex: 1 }}>{current.direction}</T>
          </View>
        </Page>
      );
    const take = receipt?.take ?? selected;
    if (!take) return null;
    const uploadError = sync.activeId === take.id && sync.error;
    const uploading = !uploadError && sync.activeId === take.id;
    const meta = (
      <View style={[s.row, s.box, { padding: 12 }]}>
        <Preview take={take} />
        <View style={{ flex: 1 }}>
          <T bold>{pack.title}</T>
          <T color={accent}>{voiceName(pack, spoken)}</T>
          <T>
            {line} · {t("Take", "Ndekọ")}{" "}
            {pad(takes.findIndex((v) => v.id === take.id) + 1)}
          </T>
          <T color={gray} size={14}>
            {take.mode} · {Math.floor(take.duration)}s ·{" "}
            {take.bytes < 1e6
              ? Math.ceil(take.bytes / 1000) + " KB"
              : (take.bytes / 1e6).toFixed(1) + " MB"}
          </T>
        </View>
      </View>
    );
    if (screen === "confirm")
      return (
        <Page
          foot={
            <>
              <Button
                title={
                  online
                    ? retryEntry
                      ? t("Resubmit for review", "Zipu ọzọ maka nyocha")
                      : t("Submit take", "Zipu ndekọ")
                    : t("Queue submission", "Debe maka mbufe")
                }
                onPress={() => submit(take)}
              />
              <Button
                secondary
                title={t("Back to takes", "Laghachi na ndekọ")}
                onPress={back}
              />
            </>
          }
        >
          <T size={32} bold>
            {retryEntry
              ? t("Submit new take?", "Zipu ndekọ ọhụrụ?")
              : t("Submit take?", "Zipu ndekọ?")}
          </T>
          {meta}
          {retryEntry && (
            <T color={gray}>
              {t(
                "Your original take and feedback will stay in My tapes. This recording will be reviewed separately.",
                "Ndekọ mbụ na nzaghachi ga-adị na Ndekọ m. A ga-enyocha nke ọhụrụ iche.",
              )}
            </T>
          )}
          <T>
            {t(
              "Only this take will upload. Other takes stay private on this device.",
              "Naanị ndekọ a ka a ga-eziga. Ndị ọzọ ga-anọ na ekwentị a.",
            )}
          </T>
          {link(t("Usage terms", "Iwu ojiji"), terms)}
          <T>
            {take.ttsGrant && take.ttsGrant === voice?.grantId
              ? rate(pack) +
                " · " +
                t(
                  "Commercial TTS, one payment, no royalties",
                  "Ọzụzụ olu azụmahịa, otu ụgwọ naanị",
                )
              : t(
                  "Private review only · No payment",
                  "Nnyocha nzuzo naanị · Enweghị ụgwọ",
                )}
          </T>
          {!online && (
            <T color={gray}>
              {t(
                "You’re offline. Uploads resume when connected.",
                "Ị nọghị n’ịntanetị. A ga-eziga ya ma ị laghachi.",
              )}
            </T>
          )}
        </Page>
      );
    return (
      <Page
        foot={
          <Button
            title={
              receipt?.replacesReceiptId || nextLine(pack) < 0
                ? tapes
                : t("Next line", "Ahịrị ọzọ")
            }
            icon="arrow-forward"
            onPress={() =>
              receipt?.replacesReceiptId ? go("tapes") : resume(pack)
            }
          />
        }
      >
        <View style={{ alignItems: "center", gap: 13, paddingVertical: 22 }}>
          <I
            size={82}
            color={accent}
            name={
              receipt?.receiptId ? "checkmark-circle-outline" : "time-outline"
            }
          />
          <T size={28} bold>
            {receipt?.receiptId
              ? t("Received by ÓLÚ", "ÓLÚ anatala ya")
              : uploading
                ? sync.percent + "%"
                : t("Queued on device", "Na-eche na ekwentị")}
          </T>
          <T color={gray}>
            {receipt?.receiptId
              ? t("Waiting for review", "Na-eche nyocha")
              : uploading
                ? t("Uploading", "Na-eziga")
                : uploadError ||
                  (data.wifi
                    ? t("Waiting for Wi-Fi", "Na-eche Wi-Fi")
                    : t("Waiting for connection", "Na-eche njikọ"))}
          </T>
        </View>
        {meta}
        {otherLanguages
          .filter((l) => !recorded(pack.id, current.id, l))
          .map((l) => (
            <Button
              key={l}
              secondary
              title={
                t("Record this line in ", "Dekọọ ahịrị a na ") +
                voiceName(pack, l)
              }
              onPress={() => switchLine(l)}
            />
          ))}
        {receipt?.receiptId ? (
          <T selectable>Receipt ID · {receipt.receiptId}</T>
        ) : (
          link(queueLabel, () => go("queue"))
        )}
      </Page>
    );
  }
  return (
    <>
      <View
        style={[
          s.row,
          {
            paddingHorizontal: 18,
            height: 58,
            borderBottomWidth: nav ? 0 : 1,
            borderColor: edge,
            justifyContent: "space-between",
          },
        ]}
      >
        {nav ? (
          <Brand />
        ) : (
          <Pressable hitSlop={12} accessibilityLabel="Back" onPress={back}>
            <I name="arrow-back" />
          </Pressable>
        )}
        <View style={s.row}>
          {screen === "home" && online && !downloaded && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("Refresh auditions", "Melite nnwale")}
              accessibilityState={{ busy: refreshing, disabled: refreshing }}
              disabled={refreshing}
              onPress={refresh}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: pressed ? theme.border : theme.pill,
              })}
            >
              {refreshing ? (
                <ActivityIndicator color={accent} />
              ) : (
                <I name="refresh-outline" />
              )}
            </Pressable>
          )}
          {!online && (
            <T size={14} color={gray}>
              {t("Offline", "Enweghị njikọ")}
            </T>
          )}
          <Pressable
            hitSlop={10}
            onPress={() => go("queue")}
            accessibilityLabel="Upload queue"
            style={{
              backgroundColor: theme.pill,
              borderRadius: 22,
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <I
              color={pending.length ? accent : "white"}
              name="cloud-upload-outline"
            />
          </Pressable>
        </View>
      </View>
      <React.Fragment key={screen}>{content()}</React.Fragment>
      {nav && (
        <View
          style={[
            s.row,
            { borderTopWidth: 1, borderColor: edge, paddingVertical: 10 },
          ]}
        >
          {(["home", "tapes", "account"] as const).map((v, i) => (
            <Pressable
              key={v}
              onPress={() => go(v)}
              style={{ flex: 1, alignItems: "center", gap: 4 }}
            >
              <I
                name={
                  i === 0
                    ? v === screen
                      ? "film"
                      : "film-outline"
                    : i === 1
                      ? v === screen
                        ? "albums"
                        : "albums-outline"
                      : v === screen
                        ? "person"
                        : "person-outline"
                }
                color={screen === v ? accent : gray}
              />
              <T size={13} bold color={screen === v ? accent : gray}>
                {[home, tapes, t("Account", "Akaụntụ")][i]}
              </T>
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}
