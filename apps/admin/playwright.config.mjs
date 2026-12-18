import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 45000,
  use: { channel: "chrome" },
  webServer: [
    {
      command: "node tests/server.mjs",
      url: "http://127.0.0.1:4510/api/v1/health",
    },
    {
      command: "npm run dev -- --hostname 127.0.0.1 --port 3510",
      url: "http://127.0.0.1:3510/studio",
      env: { STUDIO_DEV_API: "http://127.0.0.1:4510" },
    },
  ],
});
