import { playbackMode } from "./capture/audioMode";
import { useEffect, useRef, useState } from "react";
import {
  AppState,
  BackHandler,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
} from "expo-camera";
import {
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { File, Paths } from "expo-file-system";
import { Feather } from "@expo/vector-icons";
import {
  Bar,
  clock,
  labels,
  accent,
  styles,
  type ScreenProps,
  type Take,
} from "./capture/shared";
import { theme } from "./theme";
import { Review } from "./capture/Review";
export type { Take } from "./capture/shared";

const LIMIT = 30;
type Stage = "ready" | "countdown" | "starting" | "recording" | "saving";
export default function CameraScreen(props: ScreenProps) {
  const [review, setReview] = useState(props.takes.length > 0);
  const [mode, setMode] = useState<Take["mode"]>(
    props.takes.at(-1)?.mode ?? props.initialMode ?? "video",
  );
  return review && props.takes.length ? (
    <Review props={props} retake={() => setReview(false)} />
  ) : (
    <Recorder
      props={props}
      mode={mode}
      setMode={setMode}
      review={() => setReview(true)}
    />
  );
}

function Recorder({
  props,
  mode,
  setMode,
  review,
}: {
  props: ScreenProps;
  mode: Take["mode"];
  setMode: (mode: Take["mode"]) => void;
  review: () => void;
}) {
  const { t, take } = labels(props);
  const [stage, setStage] = useState<Stage>("ready");
  const [count, setCount] = useState(3);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(true);
  const [cameraPermission, requestCamera, getCamera] = useCameraPermissions();
  const [micPermission, requestMic, getMic] = useMicrophonePermissions();
  const [ready, setReady] = useState(false);
  const [retry, setRetry] = useState(0);
  const camera = useRef<CameraView>(null);
  const video = mode === "video";
  const granted =
    micPermission?.granted && (!video || cameraPermission?.granted);
  const active = stage === "recording";
  const locked = stage !== "ready";
  const [duration, setDuration] = useState(0);
  const interrupted = useRef(false);
  const stopped = useRef(false);
  const mounted = useRef(true);
  const latest = useRef(0);
  const recorder = useAudioRecorder(
    {
      ...RecordingPresets.HIGH_QUALITY,
      numberOfChannels: 1,
      sampleRate: 48000,
      isMeteringEnabled: true,
    },
    (event) => {
      if (event.hasError || event.mediaServicesDidReset) {
        interrupted.current = true;
        fail();
      }
    },
  );
  const audio = useAudioRecorderState(recorder, 150);
  const elapsed = video ? duration : audio.durationMillis / 1000;
  const message = t(
    "Recording interrupted. Please try again.",
    "A kwụsịrị ndekọ. Biko nwaa ọzọ.",
  );
  function fail() {
    if (!mounted.current) return;
    setStage("ready");
    setError(message);
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      interrupted.current = true;
    };
  }, []);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!locked) props.onBack();
      if (stage === "countdown") setStage("ready");
      return true;
    });
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void getMic();
        void getCamera();
        return;
      }
      if (!locked || stage === "saving") return;
      interrupted.current = true;
      if (active) void stop();
      if (stage === "countdown") fail();
    });
    return () => {
      listener.remove();
      back.remove();
    };
  });
  async function permissions() {
    try {
      if (!micPermission?.granted && !(await requestMic()).granted) return;
      if (video && !cameraPermission?.granted) await requestCamera();
    } catch {
      setError(t("Allow access in Settings", "Nye ikike na Ntọala"));
    }
  }
  function countdown() {
    setError("");
    if (Paths.availableDiskSpace < (video ? 48 : 4) * 1024 ** 2) {
      setError(
        t(
          "Free up storage before recording.",
          "Hichapụ ụfọdụ faịlụ tupu ịdekọ.",
        ),
      );
      return;
    }
    interrupted.current = false;
    stopped.current = false;
    latest.current = 0;
    setCount(3);
    setDuration(0);
    setStage("countdown");
  }
  useEffect(() => {
    if (stage !== "countdown") return;
    const timer = setTimeout(() => {
      if (count > 1) setCount(count - 1);
      else void start();
    }, 1000);
    return () => clearTimeout(timer);
  }, [stage, count]);
  useEffect(() => {
    if (active && elapsed >= LIMIT) void stop();
  }, [active, elapsed]);
  async function start() {
    setStage("starting");
    try {
      if (video) {
        if (!camera.current) throw Error();
        const result = camera.current.recordAsync({
          codec: "avc1",
          maxDuration: LIMIT + 2,
          progressUpdateInterval: 0.2,
        });
        setStage("recording");
        const recording = await result;
        // A capture that ended without Stop or our timer reaching its limit is incomplete.
        if (!recording || !stopped.current) throw Error();
        await save(recording.uri, latest.current);
      } else {
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
        });
        await recorder.prepareToRecordAsync();
        if (interrupted.current) {
          await recorder.stop();
          throw Error();
        }
        recorder.record();
        setStage("recording");
      }
    } catch {
      if (!video) await playbackMode().catch(() => {});
      fail();
    }
  }
  async function stop() {
    if (stopped.current) return;
    stopped.current = true;
    setStage("saving");
    try {
      if (video) {
        camera.current?.stopRecording();
        return;
      }
      const seconds = recorder.getStatus().durationMillis / 1000;
      await recorder.stop();
      // Keep a good take even if the audio session is temporarily unavailable.
      await playbackMode().catch(() => {});
      if (!recorder.uri) throw Error();
      await save(recorder.uri, seconds);
    } catch {
      fail();
    }
  }
  async function save(uri: string, seconds: number) {
    if (interrupted.current || !mounted.current || seconds <= 0) throw Error();
    const file = new File(uri);
    if (!file.size) throw Error();
    const id = String(Date.now());
    const target = new File(Paths.document, "take-" + id + file.extension);
    await file.move(target);
    if (!target.size || !mounted.current) throw Error();
    props.onTake({
      id,
      mode,
      uri: target.uri,
      duration: seconds,
      bytes: target.size,
    });
    review();
  }
  const settings =
    (!micPermission?.granted && micPermission?.canAskAgain === false) ||
    (video &&
      !cameraPermission?.granted &&
      cameraPermission?.canAskAgain === false);
  const canRecord = granted && (!video || ready);
  return (
    <View style={styles.root}>
      <Bar props={props} locked={locked} onBack={props.onBack} />
      {props.feedback && (
        <View
          style={{
            marginHorizontal: 16,
            marginTop: 6,
            backgroundColor: theme.surface,
            borderRadius: 14,
            paddingHorizontal: 14,
            paddingVertical: 9,
            gap: 3,
          }}
        >
          <View style={[styles.row, { gap: 6 }]}>
            <Feather name="message-circle" size={14} color="#ff98a5" />
            <Text style={[styles.bold, { color: "#ff98a5", fontSize: 13 }]}>
              {t("Reviewer feedback", "Nzaghachi onye nyocha")}
            </Text>
          </View>
          <ScrollView style={{ maxHeight: 64 }} persistentScrollbar>
            <Text style={[styles.text, { fontSize: 16, lineHeight: 21 }]}>
              {props.feedback}
            </Text>
          </ScrollView>
        </View>
      )}
      <View style={[styles.row, { paddingRight: 42, paddingVertical: 10 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Toggle script", "Gosi ma ọ bụ zoo ahịrị")}
          style={styles.icon}
          onPress={() => setVisible(!visible)}
        >
          <Feather name={visible ? "eye" : "eye-off"} size={21} color="white" />
        </Pressable>
        <Text
          style={[styles.title, { flex: 1, textAlign: "center", fontSize: 32 }]}
          adjustsFontSizeToFit
          numberOfLines={4}
        >
          {visible ? props.line : " "}
        </Text>
      </View>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: theme.ink,
        }}
      >
        {!granted ? (
          <View style={{ padding: 20, gap: 16, alignItems: "center" }}>
            <Feather name={video ? "video" : "mic"} color={accent} size={42} />
            <Text style={[styles.text, { textAlign: "center" }]}>
              {video
                ? t(
                    "Allow microphone and camera access to record your take.",
                    "Nye igwe okwu na kamera ikike ka ị dekọọ.",
                  )
                : t(
                    "Allow microphone access to record audio.",
                    "Nye igwe okwu ikike ka ị dekọọ olu.",
                  )}
            </Text>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                styles.primary,
                pressed && styles.pressed,
              ]}
              onPress={settings ? () => Linking.openSettings() : permissions}
            >
              <Text style={[styles.bold, { color: theme.ink }]}>
                {settings
                  ? t("Open settings", "Mepee ntọala")
                  : t("Allow access", "Nye ikike")}
              </Text>
            </Pressable>
          </View>
        ) : video ? (
          <>
            <CameraView
              ref={camera}
              key={retry}
              facing="front"
              mode="video"
              videoQuality="1080p"
              videoBitrate={5000000}
              style={StyleSheet.absoluteFill}
              onCameraReady={() => setReady(true)}
              onMountError={() => {
                setReady(false);
                setError(
                  t(
                    "Camera unavailable. Tap to retry.",
                    "Kamera adịghị. Pịa ka ị nwaa ọzọ.",
                  ),
                );
              }}
              onRecordingProgress={(e) => {
                latest.current = e.duration;
                setDuration(e.duration);
              }}
            />
            {[0, 1, 2, 3].map((i) => (
              <View
                pointerEvents="none"
                key={i}
                style={{
                  position: "absolute",
                  width: 28,
                  height: 28,
                  borderColor: "white",
                  ...(i % 2
                    ? { right: 16, borderRightWidth: 3 }
                    : { left: 16, borderLeftWidth: 3 }),
                  ...(i < 2
                    ? { top: 16, borderTopWidth: 3 }
                    : { bottom: 16, borderBottomWidth: 3 }),
                }}
              />
            ))}
          </>
        ) : (
          <View style={{ alignItems: "center", gap: 24 }}>
            <Feather name="mic" size={76} color={active ? accent : "#ddd"} />
            {active && (
              <View style={[styles.row, { gap: 5 }]}>
                {Array.from({ length: 18 }, (_, i) => (
                  <View
                    key={i}
                    style={{
                      backgroundColor:
                        (audio.metering ?? -100) > -60 + i * 3
                          ? accent
                          : "#444",
                      height: 24,
                      width: 8,
                      borderRadius: 4,
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        )}
        {stage === "countdown" && (
          <View
            style={{
              position: "absolute",
              bottom: 16,
              alignItems: "center",
              backgroundColor: "#0009",
              paddingHorizontal: 22,
              borderRadius: 16,
              paddingBottom: 8,
            }}
          >
            <Text style={[styles.title, { color: accent, fontSize: 60 }]}>
              {count}
            </Text>
            <Text style={styles.bold}>{t("Get ready", "Jikere")}</Text>
          </View>
        )}
      </View>
      <View
        style={[styles.row, { padding: 16, justifyContent: "space-between" }]}
      >
        <Text style={styles.bold}>{take(props.takes.length + 1)}</Text>
        <Text
          style={[
            styles.muted,
            active && { color: "#ff6868", fontWeight: "700" },
          ]}
        >
          {active
            ? "● REC  " + clock(elapsed) + " / 00:30"
            : stage === "saving"
              ? t("Saving…", "Na-echekwa…")
              : t("Saves on device", "A ga-echekwa ya na ekwentị")}
        </Text>
        <Feather
          name={micPermission?.granted ? "mic" : "mic-off"}
          color={micPermission?.granted ? accent : "white"}
          size={18}
        />
      </View>
      {error ? (
        <Pressable
          onPress={() => {
            setRetry(retry + 1);
            setError("");
          }}
        >
          <Text
            style={[styles.bold, { color: "#ff9090", textAlign: "center" }]}
          >
            {error}
          </Text>
        </Pressable>
      ) : null}
      <View style={[styles.row, { paddingVertical: 14 }]}>
        <View style={{ flex: 1, alignItems: "center" }}>
          <Pressable
            accessibilityRole="button"
            disabled={locked || !props.takes.length}
            onPress={review}
            style={{
              opacity: locked || !props.takes.length ? 0.4 : 1,
              alignItems: "center",
              padding: 8,
              gap: 4,
            }}
          >
            <Feather name="film" color="white" size={24} />
            <Text style={styles.bold}>{t("Takes", "Ndekọ")}</Text>
          </Pressable>
        </View>
        {stage === "countdown" ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setStage("ready")}
            style={styles.button}
          >
            <Text style={styles.bold}>{t("Cancel", "Kagbuo")}</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              active ? t("Stop", "Kwụsị") : t("Record", "Dekọọ")
            }
            disabled={!active && (locked || !canRecord)}
            onPress={active ? stop : countdown}
            style={{
              borderWidth: 4,
              borderColor: "white",
              borderRadius: 44,
              alignItems: "center",
              justifyContent: "center",
              width: 80,
              height: 80,
              opacity: canRecord || active ? 1 : 0.35,
            }}
          >
            <View
              style={{
                width: active ? 32 : 62,
                height: active ? 32 : 62,
                borderRadius: active ? 6 : 36,
                backgroundColor: "#fa3035",
              }}
            />
          </Pressable>
        )}
        <View
          style={[styles.row, { flex: 1, gap: 0, opacity: locked ? 0.4 : 1 }]}
        >
          {(["video", "audio"] as const).map((m) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: m === mode }}
              key={m}
              disabled={locked || mode === m}
              onPress={() => {
                setMode(m);
                setReady(false);
                setError("");
              }}
              style={{
                paddingVertical: 6,
                minWidth: 49,
                alignItems: "center",
                gap: 4,
              }}
            >
              <Feather
                name={m === "video" ? "video" : "mic"}
                color={m === mode ? accent : "white"}
                size={21}
              />
              <Text style={[styles.muted, m === mode && { color: accent }]}>
                {m === "video" ? t("Video", "Vidiyo") : t("Audio", "Olu")}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
