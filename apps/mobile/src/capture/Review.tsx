import { playbackMode } from "./audioMode";
import { useEffect, useState, useRef } from "react";
import {
  BackHandler,
  Pressable,
  ScrollView,
  Text,
  View,
  StyleSheet,
} from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useVideoPlayer, VideoView, type VideoThumbnail } from "expo-video";
import { Image } from "expo-image";
import { Feather } from "@expo/vector-icons";
import { useEvent } from "expo";
import { theme } from "../theme";
import {
  labels,
  accent,
  styles,
  Bar,
  clock,
  type ScreenProps,
  type ReviewProps,
} from "./shared";

function AudioReview({
  uri,
  play,
  pause,
  failed,
}: {
  uri: string;
  play: string;
  pause: string;
  failed: string;
}) {
  const player = useAudioPlayer(uri, { updateInterval: 150 });
  const [error, setError] = useState(false);
  const starting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const state = useAudioPlayerStatus(player);
  return (
    <View style={{ alignItems: "center", gap: 16 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={state.playing ? pause : play}
        onPress={async () => {
          if (starting.current) return;
          setError(false);
          try {
            if (state.playing) {
              player.pause();
              return;
            }
            starting.current = true;
            // Reapply on every play, including restored drafts and after interruptions.
            await playbackMode();
            if (!mounted.current) return;
            if (
              state.didJustFinish ||
              (state.duration > 0 && state.currentTime >= state.duration)
            )
              await player.seekTo(0);
            if (mounted.current) player.play();
          } catch {
            if (mounted.current) setError(true);
          } finally {
            starting.current = false;
          }
        }}
        style={({ pressed }) => ({
          padding: 18,
          borderRadius: 50,
          backgroundColor: pressed ? theme.actionPressed : theme.action,
        })}
      >
        <Feather
          name={state.playing ? "pause" : "play"}
          color="black"
          size={36}
        />
      </Pressable>
      {(error || state.error) && <Text style={styles.text}>{failed}</Text>}
      <Text style={styles.bold}>
        {clock(state.currentTime)} / {clock(state.duration)}
      </Text>
    </View>
  );
}
function VideoReview({
  uri,
  failed,
  play,
}: {
  uri: string;
  failed: string;
  play: string;
}) {
  const [started, setStarted] = useState(false);
  const player = useVideoPlayer(uri);
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });
  if (status === "error") return <Text style={styles.text}>{failed}</Text>;
  return (
    <>
      <VideoView
        style={StyleSheet.absoluteFill}
        player={player}
        nativeControls={started}
        surfaceType="textureView"
      />
      {!started && (
        <Pressable
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: "black",
              alignItems: "center",
              justifyContent: "center",
            },
          ]}
          accessibilityLabel={play}
          accessibilityRole="button"
          onPress={() => {
            setStarted(true);
            player.play();
          }}
        >
          <Thumb uri={uri} large />
          <View
            style={{
              borderRadius: 40,
              padding: 16,
              backgroundColor: theme.overlay + "99",
              borderColor: "white",
              borderWidth: 2,
            }}
          >
            <Feather name="play" size={31} color="white" />
          </View>
        </Pressable>
      )}
    </>
  );
}

export function Thumb({
  uri,
  large = false,
}: {
  uri: string;
  large?: boolean;
}) {
  const [frame, setFrame] = useState<VideoThumbnail>();
  return frame ? (
    <Image
      source={frame}
      contentFit={large ? "contain" : "cover"}
      style={StyleSheet.absoluteFill}
    />
  ) : (
    <ExtractFrame uri={uri} setFrame={setFrame} large={large} />
  );
}
function ExtractFrame({
  uri,
  setFrame,
  large,
}: {
  large: boolean;
  uri: string;
  setFrame: (frame: VideoThumbnail) => void;
}) {
  const player = useVideoPlayer(uri);
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });
  useEffect(() => {
    if (status !== "readyToPlay") return;
    let current = true;
    player
      .generateThumbnailsAsync(0, { maxWidth: large ? 720 : 220 })
      .then(([f]) => {
        if (current) setFrame(f);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [status, player, setFrame, large]);
  return large ? null : <Feather name="video" color="white" size={25} />;
}

type ReviewOptions =
  | { props: ScreenProps; retake: () => void; savedId?: never }
  | { props: ReviewProps; savedId: string; retake?: never };

export function Review(options: ReviewOptions) {
  const { props, retake, savedId } = options;
  const { t, take } = labels(props);
  const [index, setIndex] = useState(() =>
    savedId
      ? Math.max(
          0,
          props.takes.findIndex((item) => item.id === savedId),
        )
      : props.takes.length - 1,
  );
  const selected = props.takes[index];
  const rail = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      props.onBack();
      return true;
    });
    return () => handler.remove();
  }, [props.onBack]);

  return (
    <View style={styles.root}>
      <Bar props={props} onBack={props.onBack} />
      <View
        style={{ flex: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 12 }}
      >
        <Text style={styles.title}>
          {savedId
            ? t("Saved takes", "Ndekọ echekwara")
            : t("Review takes", "Lelee ndekọ")}
        </Text>
        {savedId && (
          <Text style={styles.muted}>
            {t(
              "Another take was submitted for this line. This recording stays on your device.",
              "E zitela ndekọ ọzọ maka ahịrị a. Ndekọ a ga-adị na ekwentị gị.",
            )}
          </Text>
        )}
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: "black",
            borderRadius: 12,
            overflow: "hidden",
          }}
        >
          {selected.mode === "video" ? (
            <VideoReview
              play={t("Play", "Kpọọ")}
              key={selected.id}
              uri={selected.uri}
              failed={t(
                "Playback failed. Retake this line.",
                "Dekọọ ahịrị a ọzọ.",
              )}
            />
          ) : (
            <AudioReview
              key={selected.id}
              uri={selected.uri}
              play={t("Play", "Kpọọ")}
              pause={t("Pause", "Kwụsịtụ")}
              failed={t("Playback failed. Try again.", "Kpọọ ya ọzọ.")}
            />
          )}
        </View>
        <ScrollView
          horizontal
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 10 }}
          showsHorizontalScrollIndicator={false}
          ref={rail}
          onContentSizeChange={() =>
            savedId
              ? rail.current?.scrollTo({ x: index * 140, animated: false })
              : rail.current?.scrollToEnd({ animated: false })
          }
        >
          {props.takes.map((item, i) => (
            <Pressable
              key={item.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: i === index }}
              accessibilityLabel={take(i + 1)}
              onPress={() => setIndex(i)}
              style={{
                width: 130,
                height: 104,
                backgroundColor: theme.surface,
                borderRadius: 12,
                borderColor: i === index ? accent : "#404040",
                borderWidth: 2,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {item.mode === "video" ? (
                  <Thumb uri={item.uri} />
                ) : (
                  <Feather name="mic" color="white" size={23} />
                )}
                {i === index && (
                  <View
                    style={{
                      position: "absolute",
                      right: 6,
                      top: 6,
                      backgroundColor: theme.primary,
                      padding: 4,
                      borderRadius: 20,
                    }}
                  >
                    <Feather name="check" color="black" size={14} />
                  </View>
                )}
              </View>
              <View style={[styles.row, { paddingVertical: 5 }]}>
                <Text style={styles.bold}>{take(i + 1)}</Text>
                <Text style={styles.muted}>{clock(item.duration)}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
        <View style={[styles.row, { justifyContent: "flex-start" }]}>
          <Feather name="smartphone" size={16} color="white" />
          <Text style={styles.muted}>
            {t("Saved on this device", "Echekwara na ekwentị a")}
          </Text>
        </View>
        {options.retake && (
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                pressed && { backgroundColor: theme.pill },
                { flex: 1 },
              ]}
              onPress={retake}
            >
              <Text style={styles.bold}>{t("Retake", "Dekọọ ọzọ")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                styles.primary,
                pressed && styles.pressed,
                { flex: 1.6 },
              ]}
              onPress={() => options.props.onSelect(selected)}
            >
              <Text style={[styles.bold, { color: theme.ink }]}>
                {t("Use take", "Jiri ndekọ")}{" "}
                {String(index + 1).padStart(2, "0")}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}
