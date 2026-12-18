import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const origin = "http://127.0.0.1:3510";
test("reviewer plays, approves, rejects and revisits private takes", async ({
  page,
  request,
}) => {
  const api = origin + "/api/v1/auditions";
  const login = await request.post(origin + "/api/auth/sign-in/email", {
    headers: { origin },
    data: { email: "actor@olu.test", password: "OluDemo2026!" },
  });
  expect(login.status()).toBe(200);
  const send = (path, data) =>
    request.post(api + path, { data, headers: { origin } });
  expect(
    (
      await send("/profile", {
        adult: true,
        accepted: true,
        language: "ig",
        termsVersion: "1",
      })
    ).ok(),
  ).toBeTruthy();
  expect((await send("/packs/mother/claim", {})).ok()).toBeTruthy();
  const offer = await (await request.get(api + "/voice-permissions")).json();
  const { version, hash, language, revision } = offer;
  const { grantId } = await (
    await send("/voice-permissions", {
      version,
      hash,
      language,
      revision,
      adult: true,
      accepted: true,
      earlier: false,
      action: "grant",
    })
  ).json();
  expect(grantId).toBeTruthy();
  for (const [i, mode] of ["video", "audio", "audio"].entries()) {
    const video = mode === "video";
    const buffer = execFileSync(
      "ffmpeg",
      [
        "-loglevel",
        "error",
        ...(video ? ["-loop", "1", "-i", "public/studio.png"] : []),
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=400",
        "-t",
        "3",
        ...(video
          ? [
              "-vf",
              "scale=360:640:force_original_aspect_ratio=increase,crop=360:640",
              "-c:v",
              "libx264",
              "-pix_fmt",
              "yuv420p",
              "-movflags",
              "frag_keyframe+empty_moov",
              "-f",
              "mp4",
            ]
          : ["-f", "wav"]),
        "pipe:1",
      ],
      { maxBuffer: 3000000 },
    );
    const r = await request.post(api + (i === 1 ? "/spoken-takes" : "/takes"), {
      headers: { origin },
      multipart: {
        packId: "mother",
        lineId: i === 1 ? "3" : String(i + 1),
        ...(i === 1 ? { spokenLanguage: "en-NG" } : {}),
        takeId: "test" + i,
        ...(!video ? { ttsGrant: grantId } : {}),
        mode,
        file: {
          name: video ? "fixture.mp4" : "fixture.wav",
          mimeType: video ? "video/mp4" : "audio/wav",
          buffer,
        },
      },
    });
    expect(r.status(), await r.text()).toBe(202);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin + "/studio");
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Email address").fill("reviewer@olu.test");
  await page.getByLabel("Password").fill("OluDemo2026!");
  await page.screenshot({ path: test.info().outputPath("login.png") });
  await btn("Sign in").click();
  const play = async (tag) => {
    const media = page.locator(tag);
    await media.waitFor({ timeout: 6000 });
    await media.evaluate((el) => el.play());
    await expect
      .poll(() => media.evaluate((el) => el.currentTime))
      .toBeGreaterThan(0.15);
    await media.evaluate((el) => el.pause());
  };
  await play("video");
  await expect(btn("Data")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("queue.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(btn("Sign out")).toHaveText("Sign out");
  await expect(btn("Sign out")).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("queue-mobile.png") });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1440, height: 900 });
  await btn("Approve take").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Approve take" })
    .click();
  await play("audio");
  await expect(
    page.getByRole("heading", { name: "Nigerian English script" }),
  ).toBeVisible();
  await expect(page.locator(".script")).toHaveText("Have you eaten today?");
  await btn("Reject").click();
  await expect(btn("Reject take")).toBeDisabled();
  await page.getByLabel("Reason for rejection").fill("Recording clipped");
  await btn("Reject take").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await btn("Rejected").click();
  await expect(page.getByText("Recording clipped")).toBeVisible();
  await btn("Approved").click();
  await expect(page.locator("video")).toHaveCount(1);
  await btn("Sign out").click();
  await expect(btn("Sign in")).toBeVisible();

  await page.getByLabel("Email address").fill("admin@olu.test");
  await page.getByLabel("Password").fill("OluDemo2026!");
  await btn("Sign in").click();
  await play("audio");
  await btn("Approve take").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Approve take" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await btn("Approved").click();
  if (!(await page.locator("audio").count())) await btn("Next take").click();
  await page.getByLabel("Unique transfer reference").fill("test-123");
  page.once("dialog", (d) => d.accept());
  await btn("Record completed payment").click();
  await expect(
    page.getByLabel("Voice license payment").getByText(/^Paid /),
  ).toBeVisible();
  await btn("Rejected").click();
  await btn("Edit feedback").click();
  await page
    .getByLabel("Reason for rejection")
    .fill("Move farther from the microphone.");
  await btn("Save feedback").click();
  await expect(page.getByText("Feedback saved")).toBeVisible();
  await page.reload();
  await btn("Rejected").click();
  await expect(
    page.getByText("Move farther from the microphone."),
  ).toBeVisible();
  await page.locator(".switch-room").click();
  await expect(btn("New audition")).toBeVisible();
  await btn("Data").click();
  await expect(page.getByText("3 of 3 takes")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("data.png") });
  await page.getByLabel("Training status").selectOption("Ready");
  await expect(page.getByText("1 of 3 takes")).toBeVisible();
  await page.locator("tbody button").click();
  await expect(page.getByText("Ị riela nri taa?")).toBeVisible();
  const download = page.waitForEvent("download");
  await btn("Download notebook").click();
  await (await download).saveAs(test.info().outputPath("ready.ipynb"));
  const file = JSON.parse(
    readFileSync(test.info().outputPath("ready.ipynb"), "utf8"),
  );
  const payload = file.cells
    .find((cell) => cell.id === "snapshot")
    .source.match(/b64decode\("([^"]+)"\)/)[1];
  const [columns, ...records] = JSON.parse(
    Buffer.from(payload, "base64").toString("utf8"),
  );
  expect(records).toHaveLength(1);
  expect(records[0][columns.indexOf("prompt")]).toEqual("Ị riela nri taa?");
  expect(records[0][columns.indexOf("training")]).toEqual("Ready");
  await btn("Clear filters").click();
  await page.getByLabel("Languages", { exact: true }).selectOption("en-NG");
  await expect(page.getByText("1 of 3 takes")).toBeVisible();
  await expect(page.locator("tbody")).toContainText("Rejected");
  const csv = page.waitForEvent("download");
  await btn("CSV").click();
  await (await csv).saveAs(test.info().outputPath("rejected.csv"));
  const exported = readFileSync(test.info().outputPath("rejected.csv"), "utf8")
    .trim()
    .split(/\r?\n/);
  expect(exported).toHaveLength(2);
  expect(exported[1]).toContain('"en-NG"');
  expect(exported[1]).toMatch(/"Rejected",""$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(btn("Sign out")).toBeInViewport();
  await expect(page.getByText("1 of 3 takes")).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: test.info().outputPath("mobile-data.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 900 });

  await btn("Takes").click();
  await expect(btn("Rejected")).toBeVisible();
});
