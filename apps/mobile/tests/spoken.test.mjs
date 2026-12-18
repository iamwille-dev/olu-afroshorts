import test from "node:test";
import assert from "node:assert/strict";
import {
  draftKey,
  progress,
  voices,
  languagesFor,
  spokenText,
  languageLabel,
} from "../src/spoken.ts";
import { verifyReceipt } from "../src/receipt.ts";
import { history } from "../src/history.ts";

const pack = {
  id: "mother",
  lines: [{ id: "1", ig: "Ị lọtala?", en: "You’re home?" }, { id: "2" }],
};
const legacy = { packId: pack.id, lineId: "1" };
const english = { ...legacy, spokenLanguage: "en-NG" };
test("old Igbo drafts and queued retries remain isolated from English", () => {
  assert.equal(draftKey(legacy), "mother/1");
  assert.equal(
    draftKey({ ...legacy, spokenLanguage: "ig-NG" }, "prior"),
    "mother/1/retry/prior",
  );
  assert.notEqual(draftKey(english), draftKey(legacy));
  const first = progress([legacy]);
  assert.equal(first.next(pack, "ig-NG"), 1);
  assert.equal(first.next(pack, "en-NG"), 0);
  const both = progress([
    legacy,
    english,
    english,
    { ...english, lineId: "2" },
  ]);
  assert.equal(both.next(pack, "en-NG"), -1);
  assert.equal(both.next(pack, "ig-NG"), 1);
  assert.equal(both.recorded("another", "1", "en-NG"), false);
});
test("upload receipts must match the spoken language and history shows the selected prompt", () => {
  const take = { id: "t", mode: "audio", bytes: 321, duration: 2 };
  const item = { ...english, take };
  const receipt = {
    ...legacy,
    receiptId: "received-1",
    status: "received",
    takeId: take.id,
    mode: take.mode,
    bytes: take.bytes,
    sha256: "a".repeat(64),
  };
  assert.equal(verifyReceipt(item, JSON.stringify(receipt)), undefined);
  assert.equal(
    verifyReceipt({ ...legacy, take }, JSON.stringify(receipt)),
    receipt.receiptId,
  );
  const text = JSON.stringify({ ...receipt, ...english });
  assert.equal(verifyReceipt({ ...legacy, take }, text), undefined);
  const receiptId = verifyReceipt(item, text);
  assert.equal(receiptId, receipt.receiptId);
  const [entry] = history([], [{ ...item, receiptId }], [pack]);
  assert.equal(entry[voices[entry.spokenLanguage].field], pack.lines[0].en);
});

test("published translations drive language selection, offline progress and history", () => {
  const translated = {
    id: "new-audition",
    language: "yo",
    languageName: "Yoruba",
    lines: [{ id: "1", en: "Good morning.", translation: "Ẹ káàárọ̀." }],
  };
  const record = { packId: translated.id, lineId: "1", spokenLanguage: "yo" };
  assert.deepEqual(languagesFor(translated), ["yo"]);
  assert.equal(languageLabel(translated), "Yoruba");
  assert.equal(progress([]).preferred(translated, "en-NG"), "yo");
  assert.equal(progress([]).next(translated, "en-NG"), -1);
  assert.equal(progress([]).next(translated, "yo"), 0);
  assert.equal(progress([record]).next(translated, "yo"), -1);
  assert.equal(progress([record]).preferred(pack, "yo"), "ig-NG");
  assert.equal(draftKey(record), "new-audition/1/yo");
  const [entry] = history(
    [],
    [
      {
        ...record,
        receiptId: "r",
        take: { id: "t", duration: 1, mode: "audio" },
      },
    ],
    [translated],
  );
  assert.equal(spokenText(entry, entry.spokenLanguage), "Ẹ káàárọ̀.");
  assert.equal(languageLabel(entry), "Yoruba");
  assert.equal(entry.en, "Good morning.");
});
