import type { LanguageInfo, Prompt } from "./spoken";
import type { Pack } from "./Capture";
import type { Submission } from "./sync";

export type Decision = "approved" | "pending" | "rejected";
export type Entry = LanguageInfo &
  Prompt &
  import("./spoken").RecordedLine & {
    receiptId: string;
    replacesReceiptId?: string | null;
    takeId: string;
    title: string;
    role: string;
    direction: string;
    mode: "audio" | "video";
    seconds: number;
    receivedAt: string | null;
    reviewedAt: string | null;
    status: Decision;
    reason: string | null;
    rateKobo: number;
    earnedKobo: number;
    ttsPending?: boolean;
    ttsFee?: { amountKobo: number; paidAt: string | null };
  };
export type Snapshot = {
  estimatedKobo: number;
  items: Entry[];
  syncedAt: string;
};

// A verified upload receipt may arrive before the next dashboard refresh.
// Queued files have no receipt and never count as submitted or earned.
export function history(
  remote: Entry[],
  local: Submission[],
  packs: Pack[],
): Entry[] {
  const seen = new Set(remote.map((r) => r.receiptId));
  const recent: Entry[] = [];
  for (const item of [...local].reverse()) {
    const { receiptId, packId, lineId, take } = item;
    if (!receiptId || seen.has(receiptId)) continue;
    const pack = packs.find((p) => p.id === packId);
    const line = pack?.lines.find((l) => l.id === lineId);
    if (!pack || !line) continue;
    seen.add(receiptId);
    recent.push({
      receiptId,
      replacesReceiptId: item.replacesReceiptId,
      packId,
      lineId,
      spokenLanguage: item.spokenLanguage ?? "ig-NG",
      takeId: take.id,
      mode: take.mode,
      seconds: take.duration,
      title: pack.title,
      role: pack.role,
      ...(pack.language
        ? {
            language: pack.language,
            languageName: pack.languageName,
            translation: line.translation,
          }
        : { ig: line.ig }),
      en: line.en,
      direction: line.direction,
      rateKobo: pack.rateKobo,
      receivedAt: null,
      reviewedAt: null,
      reason: null,
      status: "pending",
      earnedKobo: 0,
    });
  }
  return [...recent, ...remote];
}

export function naira(kobo: number) {
  const whole = Math.floor(kobo / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (
    "₦" + whole + (kobo % 100 ? "." + String(kobo % 100).padStart(2, "0") : "")
  );
}
