import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { auth, base } from "./auth";
import type { Take } from "./CameraScreen";

export type Submission = {
  packId: string;
  lineId: string;
  take: Take;
  receiptId?: string;
  replacesReceiptId?: string;
};

type Progress = { activeId?: string; percent: number; error?: string };

function verifyReceipt(item: Submission, text: string): string | undefined {
  try {
    const receipt = JSON.parse(text);
    if (
      receipt.status === "received" &&
      receipt.packId === item.packId &&
      receipt.lineId === item.lineId &&
      receipt.takeId === item.take.id &&
      (receipt.replacesReceiptId ?? undefined) === item.replacesReceiptId &&
      receipt.mode === item.take.mode &&
      receipt.bytes === item.take.bytes &&
      typeof receipt.sha256 === "string" &&
      /^[0-9a-f]{64}$/.test(receipt.sha256) &&
      typeof receipt.receiptId === "string" &&
      receipt.receiptId
    )
      return receipt.receiptId;
  } catch {
    // A 2xx status alone is insufficient to mark a queued take received.
  }
}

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

  const item = items.find((i) => !i.receiptId && !blocked[i.take.id]);
  const blockedId = items.find((i) => !i.receiptId && blocked[i.take.id])?.take
    .id;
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
        xhr.open("POST", base + "/api/v1/auditions/takes");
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
        xhr.onload = () => {
          if (cancelled) return;
          if (xhr.status >= 200 && xhr.status < 300) {
            const receiptId = verifyReceipt(item!, xhr.responseText);
            if (!receiptId) return failed("Could not verify receipt.", true);
            setProgress({ activeId, percent: 100 });
            current.current({ ...item!, receiptId });
            return;
          }
          if (xhr.status === 401) return failed("Please sign in again.", false);
          if (xhr.status === 409 && item!.replacesReceiptId)
            return failed("This review has changed. Refresh My tapes.", false);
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
