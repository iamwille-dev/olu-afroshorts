import React, { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { request } from "./auth";
import { Button, T, I, Page, accent, gray, styles as s } from "./ui";
import { PrivacyLink, type Lang } from "./Welcome";
import { voices } from "./spoken";
import { naira } from "./history";
import { voiceDecision, type VoiceState } from "./voice";

export function VoicePermissions({
  state,
  lang,
  done,
  close,
  refresh,
}: {
  state: VoiceState | null;
  lang: Lang;
  done: (v: VoiceState) => void;
  close: () => void;
  refresh: () => void;
}) {
  const [accepted, setAccepted] = useState(false),
    [earlier, setEarlier] = useState(false),
    [busy, setBusy] = useState(false);
  const t = (en: string, ig: string) => (lang === "ig" ? ig : en);
  const back = (
    <Button
      secondary
      disabled={busy}
      title={t("Go back", "Laghachi")}
      onPress={close}
    />
  );
  if (!state)
    return (
      <Page>
        <T bold size={26}>
          {t("Voice permissions", "Ikike olu")}
        </T>
        <T>
          {t(
            "Connect to check your current permission or email olu@afroshorts.tv to withdraw.",
            "Jikọọ n’ịntanetị iji lelee ikike gị ma ọ bụ zigara olu@afroshorts.tv ozi iji kagbuo ya.",
          )}
        </T>
        <Button title={t("Refresh", "Nwaa ọzọ")} onPress={refresh} />
        {back}
      </Page>
    );
  const active = state.action === "grant";
  if (!active && !state.enabled)
    return (
      <Page>
        <T bold size={26}>
          {t("Private review only", "Nnyocha nzuzo naanị")}
        </T>
        <T>
          {t(
            "Commercial training is currently disabled.",
            "Akwụsịtụrụ ọzụzụ maka azụmahịa.",
          )}
        </T>
        <PrivacyLink lang={lang} />
        {back}
      </Page>
    );
  const copy = state.acceptedTerms ?? state.license;
  async function decide(action: "grant" | "decline" | "withdraw") {
    if (!state || busy) return;
    setBusy(true);
    try {
      const response = await request<VoiceState>(
        "voice-permissions",
        voiceDecision(state, action, accepted, earlier),
      );
      done(response);
      Alert.alert(
        action === "grant"
          ? t("Voice license saved", "Edebere ikike olu")
          : action === "withdraw"
            ? t("License withdrawn", "Akagbuola ikike")
            : t("Private review only", "Nnyocha nzuzo naanị"),
      );
    } catch {
      setAccepted(false);
      setEarlier(false);
      refresh();
      Alert.alert(
        t("Could not confirm your choice", "Enweghị ike ikwenye nhọrọ gị"),
        t(
          "Reconnect and check Voice permissions. To withdraw by email, contact olu@afroshorts.tv.",
          "Jikọọ ọzọ ma lelee Ikike olu. Iji kagbuo ya, zigara olu@afroshorts.tv ozi.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  function check(label: string, value: boolean, set: (v: boolean) => void) {
    return (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: value }}
        disabled={busy}
        onPress={() => set(!value)}
        style={[s.row, { alignItems: "flex-start", paddingVertical: 8 }]}
      >
        <I
          name={value ? "checkbox" : "square-outline"}
          size={26}
          color={accent}
        />
        <T style={{ flex: 1 }}>{label}</T>
      </Pressable>
    );
  }
  return (
    <Page>
      <T bold size={28}>
        {copy.title}
      </T>
      <T color={accent} bold>
        {active
          ? state.grantId
            ? t("Licensed", "Enyere ikike")
            : t("Suspended", "Akwụsịtụrụ")
          : t("Private review only", "Nnyocha nzuzo naanị")}{" "}
        · {state.version}
      </T>
      {active && (
        <>
          <T>
            {state.grantedAt?.slice(0, 10)} ·{" "}
            {state.earlier
              ? t("Includes earlier selected audio", "Ndekọ mbụ esonyere")
              : t("New audio only", "Naanị ndekọ ọhụrụ")}
          </T>
          <Button
            secondary
            disabled={busy}
            title={t("Withdraw license", "Kagbuo ikike")}
            onPress={() =>
              Alert.alert(
                t("Stop new training use?", "Kwụsị ọzụzụ ọhụrụ?"),
                t(
                  "Your approved fees stay due. This will not delete your recordings.",
                  "A ka ga-akwụ gị ụgwọ i rụtara. Nke a agaghị ehichapụ ndekọ gị.",
                ),
                [
                  { text: t("Cancel", "Hapụ"), style: "cancel" },
                  {
                    text: t("Withdraw", "Kagbuo"),
                    style: "destructive",
                    onPress: () => decide("withdraw"),
                  },
                ],
              )
            }
          />
        </>
      )}
      {copy.paragraphs.map((p) => (
        <T key={p}>{p}</T>
      ))}
      <PrivacyLink lang={lang} />
      {!active && state.enabled && state.version === "tts-1" && (
        <>
          {check(copy.future, accepted, setAccepted)}
          {state.previous.length > 0 && (
            <View style={[s.box, { padding: 14, gap: 10 }]}>
              {check(copy.earlier, earlier, setEarlier)}
              {state.previous.map((r) => (
                <T size={14} color={gray} key={r.receiptId}>
                  {r.title} · {r.lineId} · {voices[r.locale].name} ·{" "}
                  {naira(r.rateKobo)}
                  {r.earnedAt ? t(" (already earned)", " (eritarala ya)") : ""}
                </T>
              ))}
            </View>
          )}
          <Button
            disabled={!accepted || busy}
            title={t("Agree and license audio", "Kwenye ma nye ikike")}
            onPress={() => decide("grant")}
          />
          <Button
            secondary
            disabled={busy}
            title={t("Keep private review only", "Họrọ naanị nyocha nzuzo")}
            onPress={() => decide("decline")}
          />
        </>
      )}
      {back}
    </Page>
  );
}
