import { setAudioModeAsync } from "expo-audio";

// Partial mode updates can reset silent-mode playback when leaving the mic.
export function playbackMode() {
  return setAudioModeAsync({
    allowsRecording: false,
    playsInSilentMode: true,
    shouldRouteThroughEarpiece: false,
    interruptionMode: "doNotMix",
  });
}
