import { StyleSheet, Text, View, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";

export type Take = {
  id: string;
  uri: string;
  duration: number;
  bytes: number;
  mode: "video" | "audio";
};
export type ScreenProps = {
  line: string;
  feedback?: string | null;
  initialMode?: Take["mode"];
  number: number;
  total: number;
  offline: boolean;
  takes: Take[];
  lang: "en" | "ig";
  onTake: (take: Take) => void;
  onSelect: (take: Take) => void;
  onBack: () => void;
};
import { theme } from "../theme";
export const accent = theme.accent;
export const pad = (n: number) => String(n).padStart(2, "0");
export const clock = (n: number) =>
  pad(Math.floor(n / 60)) + ":" + pad(Math.floor(n % 60));
export function labels({ lang, number, total }: ScreenProps) {
  const t = (en: string, ig: string) => (lang === "ig" ? ig : en);
  return {
    t,
    line:
      t("Line", "Ahịrị") +
      " " +
      pad(number) +
      " " +
      t("of", "n’ime") +
      " " +
      pad(total),
    take: (i: number) => t("Take", "Ndekọ") + " " + pad(i),
  };
}

export function Bar({
  props,
  onBack,
  locked = false,
}: {
  props: ScreenProps;
  onBack: () => void;
  locked?: boolean;
}) {
  const { t, line } = labels(props);
  return (
    <View
      style={[
        styles.row,
        {
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderColor: theme.border,
          paddingHorizontal: 12,
        },
      ]}
    >
      <Pressable
        disabled={locked}
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t("Back", "Laghachi")}
        style={styles.icon}
      >
        <Feather
          name="chevron-left"
          color={locked ? "#525252" : "white"}
          size={27}
        />
      </Pressable>
      <Text style={[styles.bold, { color: accent }]}>{line}</Text>
      <View style={styles.row}>
        <Feather
          color="#ccc"
          name={props.offline ? "wifi-off" : "wifi"}
          size={16}
        />
        <Text style={styles.muted}>
          {props.offline
            ? t("Offline", "Enweghị netwọk")
            : t("Online", "Ọ dị n’ịntanetị")}
        </Text>
      </View>
    </View>
  );
}
export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.background },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  text: { color: "white", fontSize: 16 },
  bold: { color: "white", fontSize: 15, fontFamily: "Manrope_700Bold" },
  title: { color: "white", fontSize: 29, fontFamily: "Manrope_800ExtraBold" },
  muted: { color: theme.secondary, fontSize: 13 },
  icon: {
    alignItems: "center",
    justifyContent: "center",
    width: 46,
    height: 48,
  },
  button: {
    paddingHorizontal: 12,
    minHeight: 54,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#939393",
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: theme.action, borderColor: "transparent" },
  pressed: { backgroundColor: theme.actionPressed },
});
