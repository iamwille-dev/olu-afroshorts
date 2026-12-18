import { useState } from "react";
import {
  View,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "./theme";
import { T, I, Cover, styles as s, gray } from "./ui";
import { languageLabel } from "./spoken";
import type { Pack } from "./Capture";

type Props = {
  packs: Pack[];
  stored: (pack: Pack) => boolean;
  open: (pack: Pack) => void;
  rate: (pack: Pack) => string;
  t: (en: string, ig: string) => string;
};

export function Discovery({ packs: catalog, stored, open, rate, t }: Props) {
  const [language, setLanguage] = useState("");
  const groups = new Map(
    catalog.map((p) => [p.language ?? "ig", languageLabel(p)]),
  );
  const packs = language
    ? catalog.filter((p) => (p.language ?? "ig") === language)
    : catalog;
  const { width, height } = useWindowDimensions();
  const [active, setActive] = useState(0);
  const itemWidth = width - 32;
  const heroHeight = Math.min(itemWidth * 1.05, height * 0.56, 480);
  const others = packs.filter((_, i) => i !== active);
  return (
    <View style={{ gap: 14 }}>
      {groups.size > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {Array.from(
            new Map([["", t("All languages", "Asụsụ niile")], ...groups]),
          ).map(([code, label]) => (
            <Pressable
              key={code}
              accessibilityRole="button"
              accessibilityState={{ selected: code === language }}
              onPress={() => {
                if (code !== language) {
                  setLanguage(code);
                  setActive(0);
                }
              }}
              style={{
                borderRadius: 22,
                paddingHorizontal: 14,
                paddingVertical: 11,
                backgroundColor:
                  code === language ? theme.action : theme.overlay,
              }}
            >
              <T bold size={14} color={code === language ? theme.ink : "white"}>
                {label}
              </T>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        key={width + ":" + language}
        onMomentumScrollEnd={(e) =>
          setActive(Math.round(e.nativeEvent.contentOffset.x / itemWidth))
        }
      >
        {packs.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            onPress={() => open(p)}
            style={({ pressed }) => ({
              opacity: pressed ? 0.82 : 1,
              width: itemWidth,
              minHeight: heroHeight,
              overflow: "hidden",
              justifyContent: "flex-end",
              borderRadius: 12,
              padding: 20,
              gap: 8,
            })}
          >
            <Cover id={p.id} fill />
            <LinearGradient
              colors={[
                theme.overlay + "12",
                theme.overlay + "00",
                theme.overlay + "D9",
                theme.overlay + "FC",
              ]}
              locations={[0, 0.35, 0.75, 1]}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                s.row,
                {
                  marginBottom: "auto",
                  alignSelf: "flex-start",
                  backgroundColor: theme.overlay + "99",
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 16,
                  gap: 5,
                },
              ]}
            >
              <I name={stored(p) ? "checkmark-circle" : "videocam"} size={14} />
              <T bold size={12}>
                {stored(p)
                  ? t("Downloaded", "Ebudatara") + " · " + languageLabel(p)
                  : languageLabel(p)}
              </T>
            </View>
            <T bold size={27}>
              {p.title}
            </T>
            <T size={14} color={theme.onPhoto}>
              {p.lines.length}{" "}
              {t(p.lines.length === 1 ? "line" : "lines", "ahịrị")} • {rate(p)}
            </T>
            <View
              style={[
                s.row,
                {
                  marginTop: 6,
                  backgroundColor: theme.action,
                  alignSelf: "flex-start",
                  paddingHorizontal: 18,
                  minHeight: 44,
                  borderRadius: 8,
                  gap: 7,
                },
              ]}
            >
              <I name="play" size={16} color={theme.ink} />
              <T color={theme.ink} size={15} bold>
                {stored(p)
                  ? t("Continue audition", "Gaa n’ihu")
                  : t("View audition", "Hụ nnwale")}
              </T>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {packs.length > 1 && (
        <>
          <View style={[s.row, { justifyContent: "center", gap: 6 }]}>
            {packs.length > 12 ? (
              <T size={13} color={gray}>
                {active + 1} / {packs.length}
              </T>
            ) : (
              packs.map((p, i) => (
                <View
                  key={p.id}
                  style={{
                    height: 7,
                    width: active === i ? 22 : 7,
                    borderRadius: 4,
                    backgroundColor: active === i ? theme.primary : "#ffffff44",
                  }}
                />
              ))
            )}
          </View>
          <T bold size={21}>
            {t("More auditions", "Nnwale ndị ọzọ")}
          </T>
          <View
            style={[
              s.row,
              { alignItems: "flex-start", gap: 12, flexWrap: "wrap" },
            ]}
          >
            {others.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => open(p)}
                style={{ width: (itemWidth - 12) / 2, gap: 4 }}
              >
                <View
                  style={{
                    aspectRatio: 0.88,
                    borderRadius: 10,
                    overflow: "hidden",
                    marginBottom: 4,
                  }}
                >
                  <Cover fill id={p.id} />
                  <LinearGradient
                    style={StyleSheet.absoluteFill}
                    colors={["transparent", theme.overlay + "B0"]}
                    locations={[0.65, 1]}
                  />
                  <View style={{ position: "absolute", bottom: 9, left: 10 }}>
                    <T size={13} bold>
                      {p.lines.length}{" "}
                      {t(p.lines.length === 1 ? "line" : "lines", "ahịrị")}
                    </T>
                  </View>
                </View>
                <T bold size={16}>
                  {p.title}
                </T>
                <T color={gray} size={13}>
                  {languageLabel(p)}
                </T>
                <T color={gray} size={13}>
                  {rate(p)}
                </T>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}
