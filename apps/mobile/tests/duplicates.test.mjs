import test from "node:test";
import assert from "node:assert/strict";
import { history } from "../src/history.ts";
import {
  pendingUpload,
  resolveConflict,
  sameAttempt,
  verifyReceipt,
} from "../src/receipt.ts";

const item = {
  packId: "market",
  lineId: "1",
  take: {
    id: "local",
    mode: "video",
    uri: "file:///draft.mp4",
    duration: 3,
    bytes: 8821,
  },
};
const receipt = {
  packId: "market",
  lineId: "1",
  spokenLanguage: "ig-NG",
  status: "received",
  receiptId: "server",
  takeId: "other",
  mode: "audio",
  bytes: 128,
  sha256: "1".repeat(64),
};

test("a confirmed duplicate stays on disk across restart and never becomes a submission", () => {
  const next = {
    ...item,
    spokenLanguage: "en-NG",
    take: { ...item.take, id: "next" },
  };
  const saved = resolveConflict(item, [receipt]);
  assert.equal(saved.conflictingReceiptId, receipt.receiptId);
  assert.equal(saved.receiptId, undefined);
  assert.equal(saved.take, item.take);
  assert.equal(pendingUpload(item), true);
  const queue = JSON.parse(JSON.stringify([saved, next]));
  assert.deepEqual(queue.filter(pendingUpload), [next]);
  assert.deepEqual(queue[0].take, item.take);
  assert.deepEqual(
    history([receipt], queue, [{ id: item.packId, lines: [{ id: "1" }] }]),
    [receipt],
  );
  assert.equal(resolveConflict(queue[0], [receipt]), undefined);
});

test("a replay must have its own verified receipt", () => {
  const replay = {
    ...receipt,
    takeId: item.take.id,
    mode: item.take.mode,
    bytes: item.take.bytes,
  };
  assert.equal(verifyReceipt(item, JSON.stringify(receipt)), undefined);
  assert.equal(verifyReceipt(item, JSON.stringify(replay)), receipt.receiptId);
  const received = { ...item, receiptId: receipt.receiptId };
  assert.equal(pendingUpload(received), false);
  assert.equal(resolveConflict(received, [receipt]), undefined);
});

test("unconfirmed conflicts, other languages, and unrelated attempts stay queued", () => {
  for (const data of [
    null,
    {},
    [],
    [null],
    ...[
      { packId: "another" },
      { lineId: "2" },
      { spokenLanguage: "yo" },
      { spokenLanguage: "en-NG" },
      { replacesReceiptId: "prior" },
      { status: "pending" },
      { receiptId: "" },
      { takeId: null },
    ].map((patch) => [{ ...receipt, ...patch }]),
  ]) {
    assert.equal(resolveConflict(item, data), undefined);
    assert.equal(pendingUpload(item), true);
  }
});

test("replacement conflicts require the same parent and recording language", () => {
  const retry = {
    ...item,
    spokenLanguage: "yo",
    replacesReceiptId: "rejected",
  };
  const other = {
    ...receipt,
    spokenLanguage: "yo",
    replacesReceiptId: "rejected",
  };
  assert.equal(sameAttempt(retry, other), true);
  assert.equal(
    resolveConflict(retry, [
      { ...other, replacesReceiptId: "older" },
      receipt,
      { ...other, spokenLanguage: "en-NG" },
    ]),
    undefined,
  );
  assert.equal(
    resolveConflict(retry, [receipt, other]).conflictingReceiptId,
    other.receiptId,
  );
  assert.equal(
    verifyReceipt(
      retry,
      JSON.stringify({
        ...other,
        takeId: item.take.id,
        mode: item.take.mode,
        bytes: item.take.bytes,
        replacesReceiptId: "older",
      }),
    ),
    undefined,
  );
});
