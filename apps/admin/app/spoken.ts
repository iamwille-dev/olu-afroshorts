const names = new Intl.DisplayNames("en", { type: "language" });
export function languageName(code: string) {
  if (code === "en-NG") return "Nigerian English";
  if (code === "ig-NG") return "Igbo";
  return names.of(code) ?? code;
}
export function spokenPrompt(code: string) {
  const field =
    code === "ig-NG" ? "ig" : code === "en-NG" ? "en" : "translation";
  return { label: languageName(code), field } as const;
}
