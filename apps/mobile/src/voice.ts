type Copy = {
  title: string;
  paragraphs: string[];
  future: string;
  earlier: string;
};
export type VoiceState = {
  enabled: boolean;
  version: string;
  hash: string;
  language: "en" | "ig";
  license: Copy;
  acceptedTerms: Copy | null;
  revision: string | null;
  action: "grant" | "decline" | "withdraw" | null;
  grantedAt: string | null;
  grantId: string | null;
  earlier: boolean;
  snapshot: string;
  previous: {
    receiptId: string;
    title: string;
    lineId: string;
    locale: "en-NG" | "ig-NG";
    rateKobo: number;
    earnedAt: string | null;
    paidAt: string | null;
  }[];
};
export function eligibleGrant(
  state: VoiceState | null,
  mode: string,
  rate: number,
) {
  return state?.version === "tts-1" &&
    state.enabled &&
    state.action === "grant" &&
    mode === "audio" &&
    rate > 0
    ? (state.grantId ?? undefined)
    : undefined;
}
export function voiceDecision(
  state: VoiceState,
  action: "grant" | "withdraw" | "decline",
  checked: boolean,
  previous: boolean,
) {
  const { version, hash, revision, language, snapshot } = state;
  if (action === "grant" && (!checked || !state.enabled || version !== "tts-1"))
    throw Error("Review the agreement first.");
  return {
    version,
    hash,
    revision,
    language,
    action,
    ...(action === "grant"
      ? { accepted: true, adult: true, earlier: previous, snapshot }
      : {}),
  };
}
