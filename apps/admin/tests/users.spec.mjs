import { test, expect } from "@playwright/test";

test("Studio invites, searches and confirms password resets", async ({
  page,
}) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("http://127.0.0.1:3510/studio");
  await page.getByLabel("Email address").fill("admin@olu.test");
  await page.getByLabel("Password").fill("OluDemo2026!");
  await button("Sign in").click();
  await button("Users").click();
  await page.getByLabel("Full name").fill("Ada Obi");
  await page.getByLabel("Email address").fill("ada@example.org");
  await button("Send invitation").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Email delivery is disabled",
  );
  const user = { name: "Ada Obi", email: "ada@example.org", id: "ada" };
  await page.route("**/api/v1/users", (route) =>
    route.fulfill({
      json: route.request().method() === "POST" ? user : [user],
    }),
  );
  await button("Send invitation").click();
  await expect(page.getByRole("status")).toContainText(
    "Invitation sent to ada@example.org",
  );
  await page.reload();
  await expect(button("Reset password")).toBeVisible();
  for (const width of [1280, 940, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await page.getByLabel("Search users").fill("tom");
  await expect(button("Reset password")).toHaveCount(0);
  await page.getByLabel("Search users").fill("ada");
  await button("Reset password").click();
  await button("Cancel").click();
  await button("Reset password").click();
  await page.route("**/api/v1/users/ada/reset-password", (route) =>
    route.fulfill({ json: user }),
  );
  await button("Send new password").click();
  await expect(page.getByRole("status")).toContainText(
    "New password sent to ada@example.org",
  );
});
