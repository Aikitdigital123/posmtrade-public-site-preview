// Order form: since the brandbook 3.0 layout (Pankevych 2026-12-10) in the «Надіслати запит» section, reached from the
// header button, the hero button and «Потрібен прорахунок?»; the chips are the nine products of «Що ми виготовляємо».
import { expect, test } from "@playwright/test";

// Tests never reach the real form service: every call is answered here or blocked.
test.beforeEach(async ({ page }) => {
  await page.route("https://api.web3forms.com/**", (route) => route.abort());
});

test("the hero button opens the request form and the form builds the e-mail", async ({ page }) => {
  for (const dir of ["", "cs/", "en/"]) {
    await page.goto(dir);
    await page.locator(".hero3-actions a[href='#request']").click();
    await expect(page.locator("#order .order-title")).toBeInViewport();
  }
  await page.goto("#request");
  const form = page.locator("#order");
  await form.evaluate((f) => delete f.dataset.key); // the e-mail-app path
  await form.locator(".order-send").click();
  await expect(form.locator(".order-error")).toBeVisible();
  await expect(form.locator('[name="name"]')).toBeFocused();
  await form.locator('[name="name"]').fill("Тест");
  await form.locator('[name="contact"]').fill("+380 00 000 00 00");
  // what is needed: one tap on a chip; quantity and comment are behind "add quantity and comment"
  await form.locator(".order-chip", { hasText: "Баркети" }).click();
  await expect(form.locator('[name="type"]:checked')).toHaveValue("Баркети");
  await expect(form.locator('[name="qty"]')).toBeHidden();
  await form.locator(".order-more summary").click();
  await form.locator('[name="qty"]').fill("50");
  await form.locator(".order-send").click();
  await expect(form.locator(".order-error")).toBeHidden();
  const href = await form.getAttribute("data-mailto");
  expect(href).toMatch(/^mailto:posmtrade\.office@gmail\.com\?subject=/);
  const body = decodeURIComponent(href.split("body=")[1]);
  expect(body).toContain("Ім’я: Тест");
  expect(body).toContain("Що потрібно: Баркети");
  expect(body).toContain("Кількість, шт.: 50");
  // confirmation with the address and the copy fallback; "fill in again" brings the fields back
  await expect(form.locator(".order-done")).toBeVisible();
  await expect(form.locator(".order-done a")).toHaveText("posmtrade.office@gmail.com");
  await expect(form.locator('[name="name"]')).toBeHidden();
  await form.locator(".order-done [data-order-again]").click();
  await expect(form.locator('[name="name"]')).toBeVisible();
  await expect(form.locator(".order-done")).toBeHidden();
});

test("order form: chips fit the phone without a sideways page scroll, nothing chosen = no type in the e-mail", async ({ page }) => {
  await page.goto("");
  const form = page.locator("#order");
  await expect(form.locator(".order-chip")).toHaveCount(10);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const box = await form.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
  await form.evaluate((f) => delete f.dataset.key);
  await form.locator('[name="name"]').fill("Тест");
  await form.locator('[name="contact"]').fill("test@example.com");
  await form.locator(".order-send").click();
  const body = decodeURIComponent((await form.getAttribute("data-mailto")).split("body=")[1]);
  expect(body).toBe("Ім’я: Тест\nТелефон або e-mail: test@example.com");
});

test("with a Web3Forms key the request is sent to the service; when it fails the e-mail app opens", async ({ page }) => {
  await page.goto("");
  const form = page.locator("#order");
  await form.evaluate((f) => (f.dataset.key = "test-key"));
  let payload = null;
  let fail = false;
  await page.route("https://api.web3forms.com/submit", async (route) => {
    const req = route.request();
    expect(req.headers()["content-type"]).toMatch(/^multipart\/form-data/); // no CORS preflight
    payload = Object.fromEntries(
      [...req.postData().matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)/g)].map((m) => [m[1], m[2]]),
    );
    await route.fulfill({ status: fail ? 500 : 200, contentType: "application/json", body: JSON.stringify({ success: !fail }) });
  });
  await form.locator('[name="name"]').fill("Тест");
  await form.locator('[name="contact"]').fill("test@example.com");
  await form.locator(".order-send").click();
  await expect(form.locator(".order-ok")).toBeVisible();
  expect(payload).toMatchObject({ access_key: "test-key", replyto: "test@example.com", "Ім’я": "Тест" });
  expect(payload.subject).toContain("POSMTRADE");
  expect(await form.getAttribute("data-mailto")).toBeNull();
  await form.locator(".order-ok [data-order-again]").click();
  await expect(form.locator('[name="name"]')).toHaveValue("");
  fail = true;
  await form.locator('[name="name"]').fill("Тест 2");
  await form.locator('[name="contact"]').fill("+380 00 000 00 00");
  await form.locator(".order-send").click();
  await expect(form.locator(".order-done")).toBeVisible();
  await expect(form.locator(".order-ok")).toBeHidden();
  expect(await form.getAttribute("data-mailto")).toMatch(/^mailto:posmtrade\.office@gmail\.com/);
  expect(payload.replyto).toBeUndefined();
});

test("«need a quote?» and the header button lead to the request form", async ({ page, isMobile }) => {
  await page.goto("");
  await page.locator(".agents-cta .button").click();
  await expect(page.locator("#order .order-title")).toBeInViewport();
  const border = await page.locator(".order-send").evaluate((b) => getComputedStyle(b).borderTopWidth);
  expect(border).toBe("0px");
  if (!isMobile) {
    await page.goto("");
    await page.locator(".order-link").click();
    await expect(page.locator("#order .order-title")).toBeInViewport();
  }
});
