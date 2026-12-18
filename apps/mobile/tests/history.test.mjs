import test from "node:test";
import assert from "node:assert/strict";
import { history, naira } from "../src/history.ts";

test("only received takes supplement the server snapshot, never duplicating earnings", () => {
  const pack = {
    id: "two",
    title: "Two friends",
    role: "Friend",
    rateKobo: 15000,
    lines: [
      { id: "1", ig: "Ndewo" },
      { id: "2", ig: "Ọ dịla anya!" },
    ],
  };
  const local = (lineId, receiptId) => ({
    lineId,
    receiptId,
    packId: pack.id,
    take: { id: lineId, duration: 4, mode: "video" },
  });
  const approved = { receiptId: "abc", status: "approved", earnedKobo: 15000 };
  const rejected = {
    receiptId: "old",
    status: "rejected",
    reason: "Too quiet",
    earnedKobo: 0,
  };
  const fresh = local("2", "new");
  const items = history(
    [approved, rejected],
    [local("1", "abc"), local("1"), fresh, fresh],
    [pack],
  );
  assert.deepEqual(
    items.map((i) => i.status),
    ["pending", "approved", "rejected"],
  );
  assert.equal(items[0].ig, pack.lines[1].ig);
  assert.equal(items[2].reason, rejected.reason);
  assert.equal(
    items.reduce((sum, i) => sum + i.earnedKobo, 0),
    15000,
  );
  assert.deepEqual(history([], [local("1")], [pack]), []);
});
test("format naira without rounding away kobo", () => {
  assert.deepEqual([0, 1, 120, 100000000].map(naira), [
    "₦0",
    "₦0.01",
    "₦1.20",
    "₦1,000,000",
  ]);
});

test("a resubmission keeps its rejected parent and cannot earn twice on sync", () => {
  const pack = {
    id: "call",
    rateKobo: 20000,
    lines: [{ id: "3", ig: "Ndewo" }],
  };
  const rejected = {
    receiptId: "original",
    status: "rejected",
    reason: "Too slow",
    earnedKobo: 0,
  };
  const queued = {
    packId: pack.id,
    lineId: "3",
    replacesReceiptId: "original",
    take: { id: "second", mode: "audio", duration: 3 },
  };
  assert.deepEqual(history([rejected], [queued], [pack]), [rejected]);
  const uploaded = { ...queued, receiptId: "new" };
  const pending = history([rejected], [uploaded], [pack]);
  assert.equal(pending[0].replacesReceiptId, rejected.receiptId);
  assert.equal(pending[0].status, "pending");
  assert.equal(pending[0].earnedKobo, 0);
  assert.equal(pending[1].reason, "Too slow");
  const reviewed = [
    { ...pending[0], status: "approved", earnedKobo: 20000 },
    rejected,
  ];
  assert.deepEqual(history(reviewed, [uploaded], [pack]), reviewed);
});
