import { test, expect } from "@playwright/test";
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
  for (const [i, mode] of ["video", "audio", "video"].entries()) {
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
    const r = await request.post(api + "/takes", {
      headers: { origin },
      multipart: {
        packId: "mother",
        lineId: String(i + 1),
        takeId: "test" + i,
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
  await play("video");
  await btn("Approve take").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Approve take" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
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
  await btn("Takes").click();
  await expect(btn("Rejected")).toBeVisible();
});
