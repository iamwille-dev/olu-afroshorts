import { pendingUpload, resolveConflict, verifyReceipt } from "./receipt";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { auth, base, request as apiRequest } from "./auth";
import type { Take } from "./CameraScreen";

import type { RecordedLine } from "./spoken";

export type Submission = RecordedLine & {
  take: Take;
  receiptId?: string;
  conflictingReceiptId?: string;
  replacesReceiptId?: string;
};

type Progress = { activeId?: string; percent: number; error?: string };

export function useSync(
  items: Submission[],
  enabled: boolean,
  update: (item: Submission) => void,
) {
  const [foreground, setForeground] = useState(
    AppState.currentState !== "background",
  );
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState<Progress>({ percent: 0 });
  const [blocked, setBlocked] = useState<Record<string, string>>({});
  const current = useRef(update);
  useEffect(() => {
    current.current = update;
  }, [update]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) =>
      setForeground(state === "active"),
    );
    return () => sub.remove();
  }, []);

  const item = items.find((i) => pendingUpload(i) && !blocked[i.take.id]);
  const blockedId = items.find((i) => pendingUpload(i) && blocked[i.take.id])
    ?.take.id;
  const active = enabled && foreground;
  const id = item?.take.id;
  useEffect(() => {
    if (!active || !item) {
      setProgress({ percent: 0 });
      return;
    }
    // Use the immutable selected take as the retry key, independent of list
    // object identity. Re-rendering the queue must not cancel a live upload.
    const { packId, lineId, take } = item;
    const activeId = take.id;
    let cancelled = false;
    let request: XMLHttpRequest | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    function failed(message: string, retryable: boolean) {
      if (cancelled) return;
      if (retryable && failures < 4) {
        setProgress({ activeId, percent: 0, error: message });
        timer = setTimeout(upload, 2000 * 2 ** failures++);
      } else {
        // A rejected take must not starve later items.
        setBlocked((old) => ({ ...old, [activeId]: message }));
      }
    }
    async function upload() {
      setProgress({ activeId, percent: 0 });
      try {
        const cookie = await auth.getCookie();
        if (cancelled) return;
        if (!cookie) return failed("Please sign in again.", false);
        const data = new FormData();
        data.append("packId", packId);
        data.append("lineId", lineId);
        data.append("takeId", take.id);
        data.append("mode", take.mode);
        if (take.mode === "audio" && take.ttsGrant)
          data.append("ttsGrant", take.ttsGrant);
        data.append("spokenLanguage", item!.spokenLanguage ?? "ig-NG");
        if (item!.replacesReceiptId)
          data.append("replacesReceiptId", item!.replacesReceiptId);
        const video = take.mode === "video";
        data.append("file", {
          uri: take.uri,
          name: video ? "take.mp4" : "take.m4a",
          type: video ? "video/mp4" : "audio/mp4",
        } as unknown as Blob);
        const xhr = new XMLHttpRequest();
        request = xhr;
        const path = item!.spokenLanguage ? "spoken-takes" : "takes";
        xhr.open("POST", base + "/api/v1/auditions/" + path);
        xhr.withCredentials = false;
        xhr.timeout = 180000;
        xhr.setRequestHeader("Cookie", cookie);
        xhr.setRequestHeader("Origin", "olu://");
        xhr.setRequestHeader("Idempotency-Key", take.id);
        xhr.upload.onprogress = (event) => {
          if (!cancelled && event.total > 0) {
            setProgress({
              activeId,
              percent: Math.min(
                99,
                Math.floor((100 * event.loaded) / event.total),
              ),
            });
          }
        };
        xhr.onload = async () => {
          if (cancelled) return;
          if (xhr.status >= 200 && xhr.status < 300) {
            const receiptId = verifyReceipt(item!, xhr.responseText);
            if (!receiptId) return failed("Could not verify receipt.", true);
            setProgress({ activeId, percent: 100 });
            current.current({ ...item!, receiptId });
            return;
          }
          if (xhr.status === 401) return failed("Please sign in again.", false);
          if (xhr.status === 409) {
            try {
              const receipts = await apiRequest<unknown>("takes");
              if (cancelled) return;
              const saved = resolveConflict(item!, receipts);
              if (saved) {
                current.current(saved);
                return;
              }
            } catch {
              // Keep the original queue entry if the server cannot confirm the conflict.
            }
            return failed(
              "Couldn’t confirm the submission. Your recording is safe on this device. Refresh My tapes before retrying.",
              false,
            );
          }
          if (xhr.status === 413)
            return failed("Recording is too large.", false);
          if (xhr.status === 422) return failed("Check your recording.", false);
          failed(
            "Upload failed (" + xhr.status + ").",
            xhr.status >= 500 || xhr.status === 429 || xhr.status === 408,
          );
        };
        xhr.onerror = xhr.ontimeout = () =>
          failed("Connection interrupted.", true);
        xhr.send(data);
      } catch {
        failed("Could not start upload.", true);
      }
    }
    void upload();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      request?.abort();
    };
  }, [id, active, attempt]);

  function retry() {
    setBlocked({});
    setAttempt((n) => n + 1);
  }
  if (active && !item && blockedId)
    return {
      activeId: blockedId,
      percent: 0,
      error: blocked[blockedId],
      retry,
    };
  return { ...progress, retry };
}
