import { test, expect } from "@playwright/test";
const origin = "http://127.0.0.1:3510";
test("Igbo draft to language review, feedback, publication and mobile download", async ({
  page,
  request,
}) => {
  const btn = (name, scope = page) =>
    scope.getByRole("button", { name, exact: true });
  const click = async (name) => btn(name).click();
  const confirm = async (name) => btn(name, page.getByRole("dialog")).click();
  const fill = (label, value) => page.getByLabel(label).fill(value);
  const login = async (name) => {
    await page.goto(origin + "/studio");
    await fill("Email address", name + "@olu.test");
    await fill("Password", "OluDemo2026!");
    await click("Sign in");
  };
  const logout = async () => {
    await click("Scripts");
    await expect(btn("Sign out")).toHaveText("Sign out");
    await click("Sign out");
    await expect(btn("Sign in")).toBeVisible();
  };
  const open = async () =>
    page.locator(".script-row").filter({ hasText: "Coming home" }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await login("editor");
  await click("New audition");
  await fill("Audition title", "Coming home");
  await fill("Character", "Mother");
  await fill(
    "Scene context",
    "Your daughter is home late. You’re worried she hasn’t eaten.",
  );
  await fill("English lines", "You’re home?\nHave you eaten today?");
  await click("Create audition");
  await expect(btn("Send for review")).toBeDisabled();
  await click("Add line");
  await fill("Nigerian English", "Temporary");
  await click("Move up");
  await expect(page.getByLabel("Nigerian English")).toHaveValue("Temporary");
  await click("Delete line");
  await confirm("Delete line");
  await click("Previous line");
  await fill("Conversational Igbo", "Ị lọtala?");
  await fill("Performance direction", "Start with relief.");
  await click("Next line");
  await click("Ị");
  await expect(page.getByLabel("Conversational Igbo")).toHaveValue("Ị");
  await click("Add high tone");
  await expect(page.getByLabel("Conversational Igbo")).toHaveValue("Ị\u0301");
  await fill("Conversational Igbo", "Ị riela nri taa?");
  await fill(
    "Performance direction",
    "Ask gently, as if you already suspect the answer.",
  );
  await expect(btn("Draft saved")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("dialogue.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({
    width: 390,
    height: await page.evaluate(() => document.documentElement.scrollHeight),
  });
  await page.screenshot({ path: test.info().outputPath("narrow.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("Performer preview");
  await page.getByLabel("Recording language").selectOption("en-NG");
  await expect(page.locator(".phone h2")).toHaveText("Have you eaten today?");
  await expect(page.getByRole("dialog")).toContainText("Ị riela nri taa?");
  await click("Close");
  await page.reload();
  await open();
  await click("Next line");
  await expect(page.getByLabel("Conversational Igbo")).toHaveValue(
    "Ị riela nri taa?",
  );
  async function submit() {
    await click("Send for review");
    await confirm("Send for review");
    await expect(page.getByText("Sent for language review")).toBeVisible();
    await logout();
  }
  await submit();
  await login("reviewer");
  await page.locator(".switch-room").click();
  await open();
  await expect(btn("Request changes")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("script-review.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(btn("Approve script")).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("review-mobile.png") });
  await click("Request changes");
  await fill("Feedback", "Line 1 needs a softer expression.");
  await confirm("Request changes");
  await expect(page.getByText("Changes requested")).toBeVisible();
  await logout();
  await page.setViewportSize({ width: 1440, height: 900 });
  await login("editor");
  await open();
  await expect(
    page.getByText("Line 1 needs a softer expression."),
  ).toBeVisible();
  await fill(
    "Performance direction",
    "Soften your eyes and smile with relief.",
  );
  await submit();
  await login("reviewer");
  await page.locator(".switch-room").click();
  await open();
  await click("Approve script");
  await confirm("Approve script");
  await expect(page.locator(".badge")).toHaveText("Approved");
  await logout();
  await page.setViewportSize({ width: 1440, height: 900 });
  await login("editor");
  await open();
  await click("Publish audition");
  await confirm("Publish audition");
  await expect(page.getByText("Published to the mobile app")).toBeVisible();
  const mobile = origin + "/api/v1/auditions";
  const send = (path, data) =>
    request.post(path, { data, headers: { origin } });
  expect(
    (
      await send(origin + "/api/auth/sign-in/email", {
        email: "actor2@olu.test",
        password: "OluDemo2026!",
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await send(mobile + "/profile", {
        language: "ig",
        termsVersion: "1",
        adult: true,
        accepted: true,
      })
    ).ok(),
  ).toBeTruthy();
  const [first] = await (await request.get(mobile + "/packs")).json();
  expect(first.title).toBe("Coming home");
  const pack = await (
    await send(mobile + "/packs/" + first.id + "/claim", {})
  ).json();
  expect(pack.lines[0].direction).toBe(
    "Soften your eyes and smile with relief.",
  );
  expect(pack.lines[1].ig).toBe("Ị riela nri taa?");
});

test("admin edits and reviews a script in one session", async ({ page }) => {
  const click = (name, scope = page) =>
    scope.getByRole("button", { name, exact: true }).click();
  await page.goto(origin + "/studio");
  await page.getByLabel("Email address").fill("admin@olu.test");
  await page.getByLabel("Password").fill("OluDemo2026!");
  await click("Sign in");
  await page.locator(".switch-room").click();
  await click("New audition");
  await page.getByLabel("Audition title").fill("The visit");
  await page.getByLabel("Character").fill("Friend");
  await page.getByLabel("Scene context").fill("A friend comes home.");
  await page.getByLabel("English lines").fill("Welcome.");
  await click("Create audition");
  await page.getByLabel("Conversational Igbo").fill("Nnọọ.");
  await page.getByLabel("Performance direction").fill("Smile warmly.");
  const dialog = page.getByRole("dialog");
  await click("Send for review");
  await click("Send for review", dialog);
  await click("Approve script");
  await click("Approve script", dialog);
  await expect(
    page.getByRole("button", { name: "Publish audition" }),
  ).toBeVisible();
  await click("Scripts");
  await click("Add language");
  await page.getByLabel("Target language").selectOption("other");
  await page.getByLabel("Language code").fill("ha");
  await click("Create drafts");
  await page.locator(".script-row").filter({ hasText: "The visit" }).click();
  await page.getByLabel("Conversational Hausa").fill("Barka da zuwa.");
  await click("Send for review");
  await click("Send for review", dialog);
  await click("Approve script");
  await click("Approve script", dialog);
  await click("Publish audition");
  await expect(dialog).toContainText("Only Hausa will be recorded");
  await click("Publish audition", dialog);
  await expect(page.getByText("Published to the mobile app")).toBeVisible();
});

test("clone the audition library and edit a new language independently", async ({
  page,
}) => {
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto(origin + "/studio");
  await page.getByLabel("Email address").fill("editor@olu.test");
  await page.getByLabel("Password").fill("OluDemo2026!");
  await click("Sign in");
  await click("New audition");
  await page.getByLabel("Audition title").fill("Morning greeting");
  await page.getByLabel("Character").fill("Neighbor");
  await page.getByLabel("Scene context").fill("At the gate.");
  await page.getByLabel("English lines").fill("Good morning.");
  await click("Create audition");
  await page.getByLabel("Conversational Igbo").fill("Ụtụtụ ọma.");
  await page.getByLabel("Performance direction").fill("Wave.");
  await click("Scripts");
  await click("Add language");
  await page.getByLabel("Target language").selectOption("yo");
  await click("Create drafts");
  await expect(page.getByLabel("Filter by language")).toHaveValue("yo");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath("language.png") });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const open = () =>
    page.locator(".script-row").filter({ hasText: "Morning greeting" }).click();
  await open();
  await expect(page.getByLabel("Nigerian English")).toHaveValue(
    "Good morning.",
  );
  await expect(page.getByLabel("Performance direction")).toHaveValue("Wave.");
  const translation = page.getByLabel("Conversational Yoruba");
  await expect(translation).toHaveValue("");
  await translation.fill("Ẹ káàárọ̀.");
  await click("Scripts");
  await page.reload();
  await page.getByLabel("Filter by language").selectOption("yo");
  await open();
  await expect(translation).toHaveValue("Ẹ káàárọ̀.");
  await click("Performer preview");
  await expect(page.locator(".phone h2")).toHaveText("Ẹ káàárọ̀.");
  await click("Close");
  await click("Scripts");
  await page.getByLabel("Filter by language").selectOption("ig");
  await open();
  await expect(page.getByLabel("Conversational Igbo")).toHaveValue(
    "Ụtụtụ ọma.",
  );
});
