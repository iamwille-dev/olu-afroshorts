// Simulator-only entry point with synthetic receipts. Production uses index.ts.
import React from "react";
import { registerRootComponent } from "expo";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  useFonts,
  Manrope_500Medium,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";
import { Ionicons } from "@expo/vector-icons";
import { View, StatusBar } from "react-native";
import { HistoryView } from "../src/Dashboard";
import { Brand, I, styles } from "../src/ui";
import { theme } from "../src/theme";
import type { Entry } from "../src/history";
const rows: Entry[] = (
  ["rejected", "approved", "pending", "approved"] as const
).map((status, i) => ({
  status,
  receiptId: "sample-" + i,
  packId: "sample",
  takeId: String(i),
  lineId: String(4 - i),
  mode: i === 1 ? "audio" : "video",
  seconds: 3.67,
  role: "Mother",
  title: "A mother’s concern",
  ig: [
    "Bịa nọdụ ala.",
    "Ị riela nri taa?",
    "Gịnị mere i ji lọta n’abalị?",
    "Ị lọtala?",
  ][i],
  en: "",
  direction: "",
  receivedAt: "2026-12-18T01:42:30Z",
  reviewedAt: null,
  rateKobo: 20000,
  earnedKobo: status === "approved" ? 20000 : 0,
  reason:
    status === "rejected"
      ? "Background music covers the last word. Please record in a quieter room."
      : null,
}));
const noop = () => {};
function Preview() {
  const [ready] = useFonts({
    ...Ionicons.font,
    Manrope_500Medium,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    Righteous: require("../assets/Righteous-Regular.ttf"),
  });
  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
        <StatusBar barStyle="light-content" />
        <View
          style={[
            styles.row,
            {
              height: 58,
              paddingHorizontal: 18,
              justifyContent: "space-between",
            },
          ]}
        >
          <Brand />
          <I name="cloud-upload-outline" />
        </View>
        <HistoryView
          entries={rows}
          snapshot={{
            items: rows,
            estimatedKobo: 40000,
            syncedAt: new Date().toISOString(),
          }}
          online
          lang="en"
          loading={false}
          failed={false}
          queued={0}
          pendingPacks={[]}
          queue={noop}
          resume={noop}
          retake={noop}
          refresh={noop}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);
