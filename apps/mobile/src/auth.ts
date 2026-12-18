import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";
import * as storage from "expo-secure-store";
export const base = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4100";
const namespace =
  base === "http://localhost:4100"
    ? "olu"
    : "olu_" + new URL(base).host.replace(/[^a-zA-Z0-9.-]/g, "_");
export const accountKey =
  namespace === "olu" ? "current" : namespace + "_current";
export const auth = createAuthClient({
  baseURL: base,
  plugins: [
    expoClient({
      scheme: "olu",
      storagePrefix: namespace,
      cookiePrefix: "olu",
      storage,
    }),
  ],
});
export class SessionExpired extends Error {}
export async function request<T>(path: string, body?: object): Promise<T> {
  const result = await fetch(base + "/api/v1/auditions/" + path, {
    credentials: "omit",
    method: body ? "POST" : "GET",
    headers: {
      Cookie: (await auth.getCookie()) || "",
      Origin: "olu://",
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (result.status === 401) throw new SessionExpired("Please sign in again.");
  if (!result.ok)
    throw Error((await result.json()).message || "Try again later.");
  return result.json();
}
