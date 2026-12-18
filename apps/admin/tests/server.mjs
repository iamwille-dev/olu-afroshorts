import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fork } from "node:child_process";
const dir = mkdtempSync(join(tmpdir(), "olu-studio-"));
const api = fork("../api/dist/main.js", {
  env: {
    PATH: process.env.PATH,
    OLU_TTS_LICENSE: "tts-1",
    OLU_DEMO: "1",
    DATA_DIR: dir,
    PORT: "4510",
    BETTER_AUTH_URL: "http://127.0.0.1:3510",
  },
});
process.on("SIGTERM", () => api.kill());
process.on("SIGINT", () => api.kill());
api.once("exit", (code) => {
  rmSync(dir, { recursive: true, force: true });
  process.exitCode = code ?? 0;
});
