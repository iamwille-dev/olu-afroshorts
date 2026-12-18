import type { Submission } from "./sync";

export function verifyReceipt(
  item: Submission,
  text: string,
): string | undefined {
  try {
    const receipt = JSON.parse(text);
    if (
      receipt.status === "received" &&
      sameAttempt(receipt, item) &&
      receipt.takeId === item.take.id &&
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

// A submission slot has one original and at most one successor per rejected receipt.
// Old recordings without a locale were always Igbo.
type Attempt = Pick<
  Submission,
  "packId" | "lineId" | "spokenLanguage" | "replacesReceiptId"
>;
export function sameAttempt(a: Attempt, b: Attempt) {
  return (
    a.packId === b.packId &&
    a.lineId === b.lineId &&
    (a.spokenLanguage ?? "ig-NG") === (b.spokenLanguage ?? "ig-NG") &&
    (a.replacesReceiptId ?? undefined) === (b.replacesReceiptId ?? undefined)
  );
}

export function pendingUpload(item: Submission) {
  return !item.receiptId && !item.conflictingReceiptId;
}

// An idempotent replay returns 202 and is checked by verifyReceipt. On 409,
// never attach the other recording's receipt to our local file as proof of delivery.
export function resolveConflict(
  item: Submission,
  receipts: unknown,
): Submission | undefined {
  if (!pendingUpload(item) || !Array.isArray(receipts)) return;
  const match = receipts.find(
    (r) =>
      r?.status === "received" &&
      typeof r.receiptId === "string" &&
      r.receiptId &&
      typeof r.takeId === "string" &&
      r.takeId &&
      sameAttempt(r, item),
  );
  if (match) return { ...item, conflictingReceiptId: match.receiptId };
}
