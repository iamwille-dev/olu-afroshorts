import React, { useEffect, useRef, useState } from "react";
import { Alert, AppState, Linking, Platform, View } from "react-native";
import * as Notifications from "expo-notifications";
import {
  ApplicationReleaseType,
  getIosApplicationReleaseTypeAsync,
  getIosPushNotificationServiceEnvironmentAsync,
} from "expo-application";
import * as Secure from "expo-secure-store";
import { accountKey, request } from "./auth";
import { T, I, Button, styles as s, gray, accent } from "./ui";
import type { Lang } from "./Welcome";

const ios = Platform.OS === "ios";
const android = Platform.OS === "android";
const supported = ios || android;
const registration = accountKey + (android ? "_fcm" : "_apns");
type Device = { token: string; environment: "sandbox" | "production" | "fcm" };
type State = "off" | "denied" | "on" | "waiting" | "retry" | "working";
type Target =
  { kind: "published"; packId: string } | { kind: "review"; receiptId: string };
if (supported)
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: android,
      shouldSetBadge: false,
    }),
  });

export function useNotifications(
  id: string,
  lang: Lang,
  online: boolean,
  navigate: (target: Target) => void,
) {
  const t = (en: string, ig: string) => (lang === "ig" ? ig : en);
  const [status, set] = useState<State>("off");
  const enabled = accountKey + "_alerts_" + id;
  const connected = useRef(online);
  connected.current = online;
  const route = useRef(navigate);
  route.current = navigate;
  const allowed = useRef(true);
  const task = useRef(Promise.resolve());
  const explanation = t(
    "Get new auditions and take decisions. Reviewer feedback may appear on your lock screen.",
    "Nweta ozi maka nnwale ọhụrụ na mkpebi onye nyocha. Nzaghachi ya nwere ike ịpụta na ihuenyo akpọchiri.",
  );
  async function remove() {
    const saved = Secure.getItem(registration);
    if (saved) {
      await request("push/unregister", JSON.parse(saved));
      await Secure.deleteItemAsync(registration);
    }
    await Notifications.dismissAllNotificationsAsync();
    Notifications.clearLastNotificationResponse();
  }
  function sync(ask = false, rotated?: string) {
    task.current = task.current
      .then(async () => {
        if (!allowed.current) return;
        if (Secure.getItem(enabled) !== "yes") {
          set("off");
          return;
        }
        set("working");
        // Android 13+ requires a channel before asking for notification permission.
        if (android) {
          await Notifications.setNotificationChannelAsync("auditions", {
            name: t("Auditions and reviews", "Nnwale na nyocha"),
            importance: Notifications.AndroidImportance.HIGH,
            lockscreenVisibility:
              Notifications.AndroidNotificationVisibility.PRIVATE,
            sound: "default",
          });
        }
        const permission = ask
          ? await Notifications.requestPermissionsAsync({
              ios: { allowAlert: true, allowSound: true, allowBadge: false },
            })
          : await Notifications.getPermissionsAsync();
        const muted =
          android &&
          permission.granted &&
          (await Notifications.getNotificationChannelAsync("auditions"))
            ?.importance === Notifications.AndroidImportance.NONE;
        if (!permission.granted || muted) {
          if (connected.current) await remove();
          set(!muted && permission.canAskAgain ? "off" : "denied");
          return;
        }
        if (!connected.current) {
          set("retry");
          return;
        }
        const env = ios
          ? await getIosPushNotificationServiceEnvironmentAsync()
          : null;
        // TestFlight can strip embedded.mobileprovision during distribution.
        // Only fall back to production when the OS reports a store install.
        if (
          ios &&
          !env &&
          (await getIosApplicationReleaseTypeAsync()) !==
            ApplicationReleaseType.APP_STORE
        )
          throw Error("Push unavailable");
        const token =
          rotated ?? (await Notifications.getDevicePushTokenAsync()).data;
        if (!allowed.current) return;
        const device: Device = {
          token,
          environment: android
            ? "fcm"
            : env === "development"
              ? "sandbox"
              : "production",
        };
        const saved = Secure.getItem(registration);
        if (saved && saved !== JSON.stringify(device)) await remove();
        Secure.setItem(registration, JSON.stringify(device));
        const result = await request<{
          registered: boolean;
          configured: boolean;
        }>("push/register", { ...device, locale: lang, languages: "all" });
        set(
          result.registered ? (result.configured ? "on" : "waiting") : "retry",
        );
      })
      .catch(() => set("retry"));
    return task.current;
  }
  function enable() {
    Secure.setItem(enabled, "yes");
    void sync(true);
  }
  async function disconnect() {
    if (!supported) return;
    allowed.current = false;
    try {
      await task.current;
      await remove();
    } finally {
      allowed.current = true;
    }
  }
  useEffect(() => {
    if (!supported) return;
    allowed.current = true;
    if (!Secure.getItem(enabled)) {
      Secure.setItem(enabled, "later");
      Alert.alert(t("Stay up to date", "Nweta ozi ọhụrụ"), explanation, [
        { text: t("Not now", "Ọ bụghị ugbu a"), style: "cancel" },
        { text: t("Enable alerts", "Gbanye ọkwa"), onPress: enable },
      ]);
    }
    let last = "";
    function tapped(response: Notifications.NotificationResponse | null) {
      if (!response) return;
      const req = response.notification.request;
      if (last === req.identifier) return;
      last = req.identifier;
      Notifications.clearLastNotificationResponse();
      const data =
        ios && req.trigger && "payload" in req.trigger
          ? req.trigger.payload
          : req.content.data;
      if (data?.kind === "published" && typeof data.packId === "string")
        route.current({ kind: "published", packId: data.packId });
      if (
        (data?.kind === "approved" || data?.kind === "rejected") &&
        typeof data.receiptId === "string"
      )
        route.current({ kind: "review", receiptId: data.receiptId });
    }
    const response =
      Notifications.addNotificationResponseReceivedListener(tapped);
    tapped(Notifications.getLastNotificationResponse());
    return () => {
      allowed.current = false;
      response.remove();
    };
  }, [enabled]);
  useEffect(() => {
    if (!supported) return;
    void sync();
    const active = AppState.addEventListener("change", (v) => {
      if (v === "active") void sync();
    });
    const change = Notifications.addPushTokenListener((token) => {
      if (token.type === Platform.OS) void sync(false, token.data);
    });
    return () => {
      active.remove();
      change.remove();
    };
  }, [online, enabled, lang]);
  const labels = {
    working: t("Connecting…", "Na-ejikọ…"),
    waiting: t("Waiting for server setup", "Na-eche nhazi nkesa"),
    retry: online
      ? t("Retry connection", "Nwaa njikọ ọzọ")
      : t("Waiting for connection", "Na-eche njikọ"),
    off: t("Enable notifications", "Gbanye ọkwa"),
    on: t("On · Manage in Settings", "Ọ na-arụ ọrụ · Hazie"),
    denied: t("Off · Open Settings", "Agbanyụghị · Mepee ntọala"),
  };
  const control = supported && (
    <View style={[s.box, { padding: 16, gap: 12 }]}>
      <View style={s.row}>
        <I name="notifications-outline" color={accent} />
        <T bold>{t("Notifications", "Ọkwa")}</T>
      </View>
      <T size={14} color={gray}>
        {explanation}
      </T>
      <Button
        secondary
        title={labels[status]}
        disabled={status === "working" || (!online && status === "retry")}
        onPress={() => {
          if (status === "denied" || status === "on")
            void Linking.openSettings();
          else if (status === "off") enable();
          else void sync();
        }}
      />
    </View>
  );
  return { control, disconnect };
}
