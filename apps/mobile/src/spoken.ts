import type { Pack } from "./Capture";

// Recording locales are independent of the app's display language.
export const voices = {
  "ig-NG": { name: "Igbo", field: "ig" },
  "en-NG": { name: "Nigerian English", field: "en" },
} as const;
export type SpokenLanguage = string;
export type LanguageInfo = { language?: string; languageName?: string };
export type Prompt = { en: string; ig?: string; translation?: string };

export function languagesFor(pack: LanguageInfo) {
  return pack.language ? [pack.language] : Object.keys(voices);
}
export function voiceName(pack: LanguageInfo, code: string) {
  if (code === "ig-NG" || code === "en-NG") return voices[code].name;
  return pack.languageName ?? code;
}
export function spokenText(line: Prompt, code: string) {
  if (code === "en-NG") return line.en;
  return (code === "ig-NG" ? line.ig : line.translation) ?? "";
}
export function languageLabel(pack: LanguageInfo) {
  return languagesFor(pack)
    .map((code) => voiceName(pack, code))
    .join(" · ");
}

export type RecordedLine = {
  packId: string;
  lineId: string;
  spokenLanguage?: SpokenLanguage;
};

export function draftKey(
  { packId, lineId, spokenLanguage = "ig-NG" }: RecordedLine,
  replacement?: string,
) {
  // Preserve offline drafts and rejected retries from Igbo-only releases.
  const base = packId + "/" + lineId;
  return (
    base +
    (spokenLanguage === "ig-NG" ? "" : "/" + spokenLanguage) +
    (replacement ? "/retry/" + replacement : "")
  );
}

export function progress(records: RecordedLine[]) {
  const done = new Set(records.map((record) => draftKey(record)));
  function recorded(
    packId: string,
    lineId: string,
    spokenLanguage: SpokenLanguage,
  ) {
    return done.has(draftKey({ packId, lineId, spokenLanguage }));
  }
  function next(pack: Pack, language: SpokenLanguage) {
    if (!languagesFor(pack).includes(language)) return -1;
    return pack.lines.findIndex((l) => !recorded(pack.id, l.id, language));
  }
  function preferred(pack: Pack, current: string) {
    const choices = languagesFor(pack);
    if (next(pack, current) >= 0) return current;
    return choices.find((code) => next(pack, code) >= 0) ?? choices[0];
  }
  return { recorded, next, preferred };
}
