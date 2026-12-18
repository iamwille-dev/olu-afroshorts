import { theme } from "./src/theme";
import { accountKey } from "./src/auth";
import { Feather, Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { StatusBar } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  useFonts,
  Manrope_500Medium,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";
import * as Secure from "expo-secure-store";
import { Login, Welcome, type Lang } from "./src/Welcome";
import Capture from "./src/Capture";
type Account = { id: string; lang: Lang | null };
export default function App() {
  const [ready, error] = useFonts({
    ...Feather.font,
    Righteous: require("./assets/Righteous-Regular.ttf"),
    ...Ionicons.font,
    Manrope_500Medium,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const [user, set] = useState<Account | null>(() =>
    JSON.parse(Secure.getItem(accountKey) || "null"),
  );
  function save(id: string, lang: Lang | null) {
    Secure.setItem(accountKey, JSON.stringify({ id, lang }));
    set({ id, lang });
  }
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <SafeAreaView
        edges={user ? undefined : ["bottom", "left", "right"]}
        style={{ flex: 1, backgroundColor: theme.background }}
      >
        {(ready || error) &&
          (!user ? (
            <Login done={save} />
          ) : !user.lang ? (
            <Welcome done={(lang) => save(user.id, lang)} />
          ) : (
            <Capture
              id={user.id}
              lang={user.lang}
              logout={() => {
                Secure.setItem(accountKey, "null");
                set(null);
              }}
            />
          ))}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
