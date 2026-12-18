import { useRef, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { theme } from "./theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ScrollView,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  TextInput,
  Pressable,
  Alert,
} from "react-native";
import { auth, request } from "./auth";
import { Brand, Button, Page, T, I, styles as s, accent, gray } from "./ui";
export type Lang = "en" | "ig";
type Profile = { language: Lang | null; termsVersion: string | null };
export function PrivacyLink({ lang }: { lang: Lang }) {
  const url = "https://olu.afroshorts.tv/studio/privacy.html";
  const label = lang === "ig" ? "Iwu nzuzo" : "Privacy policy";
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => Linking.openURL(url).catch(() => Alert.alert(label, url))}
      style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}
    >
      <T size={14} bold>
        {label}
      </T>
    </Pressable>
  );
}
export function Login({
  done,
}: {
  done: (id: string, lang: Lang | null) => void;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false);
  async function login(provider?: "google" | "apple") {
    setBusy(true);
    try {
      const result = provider
        ? await auth.signIn.social({ provider, callbackURL: "/" })
        : await auth.signIn.email({ email: email.trim(), password });
      if (result.error) throw Error(result.error.message);
      const session = await auth.getSession();
      if (!session.data) throw Error("Sign in again to continue.");
      const profile = await request<Profile>("profile");
      done(
        session.data.user.id,
        profile.termsVersion === "1" ? profile.language : null,
      );
    } catch (e) {
      Alert.alert(
        "Could not sign in",
        e instanceof Error ? e.message : "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const [visible, reveal] = useState(false);
  const [focus, setFocus] = useState("");
  const [invalid, showError] = useState(false);
  const passwordInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { height, width } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const field = (name: string) => [
    s.row,
    {
      paddingHorizontal: 15,
      borderRadius: 10,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: focus === name ? accent : theme.border,
    },
  ];
  function submit() {
    if (!email.trim() || !password) {
      showError(true);
      return;
    }
    if (!busy) void login();
  }
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Image
        accessible={false}
        source={require("../assets/logo_stamp.svg")}
        style={{
          position: "absolute",
          bottom: -100,
          right: -86,
          width: 330,
          height: 330,
          opacity: 0.16,
          transform: [{ rotate: "20deg" }],
        }}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View
          style={{
            height: Math.min(width * 1.15, Math.max(height * 0.51, 260)),
            justifyContent: "flex-end",
          }}
        >
          <Image
            source={require("../assets/studio.png")}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition="top"
          />
          <LinearGradient
            style={StyleSheet.absoluteFill}
            colors={[
              theme.background + "66",
              "transparent",
              theme.background + "08",
              theme.background,
            ]}
            locations={[0, 0.22, 0.51, 1]}
          />
          <Text
            style={{
              position: "absolute",
              top: inset.top + 14,
              left: 22,
              color: "white",
              fontFamily: theme.wordmark,
              fontSize: 21,
            }}
          >
            Afro Shorts
          </Text>
          <View style={{ paddingHorizontal: 24 }}>
            <Brand large />
          </View>
        </View>
        <View
          style={{
            paddingHorizontal: 24,
            paddingTop: 8,
            gap: 14,
            width: "100%",
            maxWidth: 540,
            alignSelf: "center",
            paddingBottom: 24,
          }}
        >
          <T color={gray} size={16} style={{ marginBottom: 12 }}>
            Sign in with your invitation email to audition.
          </T>
          <View style={field("email")}>
            <I name="mail-outline" color={gray} size={20} />
            <TextInput
              selectionColor={accent}
              style={s.input}
              value={email}
              accessibilityLabel="Email"
              placeholder="Email address"
              placeholderTextColor={gray}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              returnKeyType="next"
              onSubmitEditing={() => passwordInput.current?.focus()}
              onFocus={() => setFocus("email")}
              onBlur={() => setFocus("")}
              onChangeText={setEmail}
            />
          </View>
          <View style={field("password")}>
            <I name="lock-closed-outline" color={gray} size={20} />
            <TextInput
              selectionColor={accent}
              ref={passwordInput}
              style={s.input}
              value={password}
              accessibilityLabel="Password"
              placeholder="Password"
              placeholderTextColor={gray}
              secureTextEntry={!visible}
              autoCapitalize="none"
              autoComplete="current-password"
              returnKeyType="go"
              onSubmitEditing={submit}
              onFocus={() => setFocus("password")}
              onBlur={() => setFocus("")}
              onChangeText={setPassword}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={visible ? "Hide password" : "Show password"}
              onPress={() => reveal(!visible)}
              hitSlop={12}
            >
              <I
                name={visible ? "eye-off-outline" : "eye-outline"}
                color={gray}
                size={21}
              />
            </Pressable>
          </View>
          {invalid && (!email.trim() || !password) && (
            <T color="#ffb4c2" size={14}>
              Enter your email and password.
            </T>
          )}
          <View style={{ height: 1 }} />
          <Button
            disabled={busy}
            title={busy ? "Signing in…" : "Sign in"}
            onPress={submit}
          />
          {process.env.EXPO_PUBLIC_GOOGLE_AUTH === "true" && (
            <Button
              secondary
              icon="logo-google"
              title="Continue with Google"
              onPress={() => login("google")}
            />
          )}
          {process.env.EXPO_PUBLIC_APPLE_AUTH === "true" && (
            <Button
              secondary
              icon="logo-apple"
              title="Continue with Apple"
              onPress={() => login("apple")}
            />
          )}
          <PrivacyLink lang="en" />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function Terms({ lang }: { lang: Lang }) {
  const t = (en: string, ig: string) => (lang === "ig" ? ig : en);
  return (
    <View style={[s.box, { padding: 18, gap: 14 }]}>
      <T size={20} bold>
        {t("Pilot terms", "Iwu nnwale")} · 01
      </T>
      <T>
        {t(
          "This is a private test for adults. Record only yourself. Rates are examples. No payments or casting decisions are made.",
          "Nke a bụ nnwale nzuzo maka ndị okenye. Jiri naanị ndekọ nnwale. Ego e gosiri bụ ihe atụ. Agaghị akwụ ụgwọ ma ọ bụ họrọ ndị nkiri.",
        )}
      </T>
      <T>
        {t(
          "Only the take you choose goes to the private test server for review. Other takes stay on this device.",
          "Naanị ndekọ ị họọrọ ga-aga na sava nnwale ka e nyochaa ya. Ndị ọzọ ga-anọ na ekwentị a.",
        )}
      </T>
      <T>
        {t(
          "No AI training, voice cloning, likeness reuse or public sharing. Contact your pilot organizer to withdraw or request deletion.",
          "A gaghị eji ya kụziere AI ihe, ṅomie olu ma ọ bụ ihu gị, ma ọ bụ bipụta ya. Kpọtụrụ onye haziri nnwale maka ihichapụ ndekọ gị.",
        )}
      </T>
      <PrivacyLink lang={lang} />
    </View>
  );
}
export function Welcome({ done }: { done: (lang: Lang) => void }) {
  const [lang, pick] = useState<Lang>("en"),
    [accepted, change] = useState(false),
    [busy, setBusy] = useState(false);
  const t = (en: string, ig: string) => (lang === "ig" ? ig : en);
  async function submit() {
    setBusy(true);
    try {
      await request("profile", {
        language: lang,
        termsVersion: "1",
        adult: true,
        accepted: true,
      });
      done(lang);
    } catch (e) {
      Alert.alert(t("Try again", "Nwaa ọzọ"), String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page>
      <Brand />
      <T size={32} bold>
        {t("Choose your app language", "Họrọ asụsụ ngwa a")}
      </T>
      <View style={s.row}>
        {(["en", "ig"] as const).map((v) => (
          <View key={v} style={{ flex: 1 }}>
            <Button
              secondary={lang !== v}
              icon={lang === v ? "checkmark" : undefined}
              onPress={() => {
                pick(v);
                change(false);
              }}
              title={v === "en" ? "English" : "Igbo"}
            />
          </View>
        ))}
      </View>
      <Terms lang={lang} />
      <T color={gray}>
        {t(
          "The pilot alone gives no training rights. After joining, you can separately choose paid commercial speech training in Account, if offered.",
          "Nnwale naanị anaghị enye ikike ịzụ AI. Ị banye, ị nwere ike ịhọrọ ọzụzụ olu maka ụgwọ n’Akaụntụ ma ọ bụrụ na e nyere gị ohere.",
        )}
      </T>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: accepted }}
        onPress={() => change(!accepted)}
        style={s.row}
      >
        <I
          name={accepted ? "checkbox" : "square-outline"}
          color={accent}
          size={27}
        />
        <T style={{ flex: 1 }}>
          {t(
            "I am 18 or older and agree to the pilot terms.",
            "Adị m afọ 18 ma ọ bụ karịa, ekwetara m iwu nnwale.",
          )}
        </T>
      </Pressable>
      <Button
        disabled={!accepted || busy}
        title={t("Continue", "Gaa n’ihu")}
        onPress={submit}
      />
    </Page>
  );
}
