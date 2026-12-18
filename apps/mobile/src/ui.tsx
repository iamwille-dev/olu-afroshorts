import { Image } from "expo-image";
import React from "react";
import {
  Pressable,
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { theme } from "./theme";
export const { accent, secondary: gray, surface: panel, border: edge } = theme;
export const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  box: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: edge,
    overflow: "hidden",
    backgroundColor: panel,
  },
  input: {
    backgroundColor: panel,
    color: "white",
    fontSize: 17,
    flex: 1,
    fontFamily: "Manrope_500Medium",
    borderWidth: 0,
    paddingHorizontal: 0,
    height: 52,
  },
  divider: { borderBottomWidth: 1, borderColor: edge, paddingVertical: 14 },
});
export function T({
  children,
  size = 16,
  color = "white",
  bold = false,
  style,
  ...props
}: React.ComponentProps<typeof Text> & {
  size?: number;
  color?: string;
  bold?: boolean;
}) {
  return (
    <Text
      {...props}
      style={[
        {
          fontSize: size,
          color,
          lineHeight: Math.round(size * 1.36),
          fontFamily: bold
            ? size >= 24
              ? "Manrope_800ExtraBold"
              : "Manrope_700Bold"
            : "Manrope_500Medium",
          letterSpacing: size > 24 ? -1 : 0,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
type Icon = React.ComponentProps<typeof Ionicons>["name"];
export function I({
  name,
  color = "white",
  size = 22,
}: {
  name: Icon;
  color?: string;
  size?: number;
}) {
  return <Ionicons name={name} size={size} color={color} />;
}
export function Button({
  title,
  onPress,
  secondary,
  icon,
  disabled,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  icon?: Icon;
  disabled?: boolean;
}) {
  const label = disabled ? theme.secondary : secondary ? "white" : theme.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          justifyContent: "center",
          borderRadius: 9,
          padding: 14,
          minHeight: 51,
          backgroundColor: disabled
            ? theme.actionDisabled
            : secondary
              ? pressed
                ? theme.border
                : theme.pill
              : pressed
                ? theme.actionPressed
                : theme.action,
          borderColor: secondary ? edge : "transparent",
          borderWidth: 1,
        },
      ]}
    >
      {icon && <I name={icon} color={label} />}
      <T
        size={17}
        bold
        color={label}
        style={{ flexShrink: 1, textAlign: "center" }}
      >
        {title}
      </T>
    </Pressable>
  );
}
export function Page({
  children,
  foot,
  pinned = false,
}: {
  pinned?: boolean;
  children: React.ReactNode;
  foot?: React.ReactNode;
}) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, flexGrow: 1 }}
      >
        {children}
        {foot && !pinned && (
          <View style={{ marginTop: "auto", gap: 12, paddingTop: 10 }}>
            {foot}
          </View>
        )}
      </ScrollView>
      {pinned && foot && (
        <View style={{ padding: 16, borderTopWidth: 1, borderColor: edge }}>
          {foot}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
export function Brand({ large = false }: { large?: boolean }) {
  return (
    <Text
      allowFontScaling={false}
      style={{
        fontFamily: theme.wordmark,
        fontSize: large ? 43 : 25,
        color: "white",
        includeFontPadding: false,
      }}
    >
      ÓLÚ
    </Text>
  );
}
const images: Record<string, number> = {
  mother: require("../assets/scene0.jpg"),
  friend: require("../assets/scene1.jpg"),
  bus: require("../assets/scene2.jpg"),
};
export function Cover({
  id,
  small = false,
  fill = false,
}: {
  id: string;
  small?: boolean;
  fill?: boolean;
}) {
  return (
    <Image
      source={images[id] ?? require("../assets/studio.png")}
      style={
        fill
          ? StyleSheet.absoluteFill
          : small
            ? { width: 85, height: 76, borderRadius: 10 }
            : { width: "100%", aspectRatio: 1.9 }
      }
      contentFit="cover"
      contentPosition={id === "mother" ? { left: "76%" } : "center"}
    />
  );
}
