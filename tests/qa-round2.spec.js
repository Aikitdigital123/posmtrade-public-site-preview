// Regressions found by the independent review (2026-11-23). Each test pins one finding.
import { expect, test } from "@playwright/test";

const contrast = (a, b) => {
  const lum = (rgb) => {
    const c = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);

test("the header stays on top while scrolling", async ({ page }) => {
  await page.goto("");
  await page.evaluate(() => window.scrollTo(0, 1800));
  await page.waitForTimeout(300);
  const top = await page.locator(".site-header").evaluate((h) => h.getBoundingClientRect().top);
  expect(Math.abs(top)).toBeLessThan(2);
  await expect(page.locator(".site-header")).toHaveClass(/is-scrolled/);
});

test("phone: an open menu locks the page and keeps its close button", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await page.goto("");
  await page.locator(".menu-toggle").click();
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => window.scrollY);
  // a real gesture (wheel / finger), not a programmatic scroll – the page must not move under the menu
  await page.mouse.move(200, 600);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await expect(page.locator(".menu-toggle")).toBeInViewport();
});

for (const p of ["privacy.html", "cs/terms.html"]) {
  test(`phone: the menu works on ${p}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "phone only");
    await page.goto(p);
    await page.locator(".menu-toggle").click();
    await page.waitForTimeout(600);
    await expect(page.locator(".main-nav")).toBeVisible();
    await expect(page.locator(".main-nav a").first()).toBeInViewport();
    await page.locator(".main-nav a[href='index.html#contact']").click();
    await expect(page).toHaveURL(/index\.html#contact$/);
  });
}

test("phone: the stand's buttons stay inside the stand's sheet while scrolling", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await page.goto("");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  for (const y of [0, 300, 600, 900]) {
    // instant scroll and one measurement of both boxes: the page scrolls smoothly, two separate reads
    // under load caught two different moments of the scroll (flaky 1 in 3)
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), y);
    await page.waitForTimeout(150);
    const [btn, stage] = await page.evaluate(() =>
      [".stand-toggle", ".stand-stage"].map((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { y: r.y, height: r.height };
      }),
    );
    expect(btn.y + btn.height).toBeLessThanOrEqual(stage.y + stage.height + 1);
  }
});

test.describe("laptop 1280×720", () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test("request buttons and the stand's button are on screen", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop only");
    await page.goto("");
    await page.waitForTimeout(800);
    for (const sel of [".order-link", ".hero3-actions .button.lime", ".stand-toggle"]) {
      const b = await page.locator(sel).boundingBox();
      expect(b.y + b.height).toBeLessThanOrEqual(720);
    }
  });
});

test("headings: a one-letter word never ends a line (it is glued to the next word)", async ({ page }) => {
  for (const dir of ["", "cs/", "en/"]) {
    await page.goto(dir);
    const texts = await page.locator("h1, h2, h3, p").allTextContents();
    for (const t of texts) expect(t, t).not.toMatch(/(^|\s)[взіїйуаоvszkouaiVSZKOUAI] /u);
  }
});

test("brandbook colours meet WCAG AA: captions, graphite on lime buttons, white on navy", async ({ page }) => {
  await page.goto("");
  const color = (sel, prop = "color") => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e)[p], prop);
  // lime is never text on white (brandbook p. 9): small captions are navy
  expect(contrast(rgb(await color("#products .eyebrow")), [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
  for (const sel of [".order-send", ".hero3-actions .button.lime"]) {
    const [fg, bg] = [await color(sel), await color(sel, "backgroundColor")];
    expect(contrast(rgb(fg), rgb(bg)), sel).toBeGreaterThanOrEqual(4.5);
  }
  for (const sel of [".hero3", ".contact-card", ".request3"]) {
    expect(contrast([255, 255, 255], rgb(await color(sel, "backgroundColor"))), sel).toBeGreaterThanOrEqual(4.5);
  }
});

test("legal pages have their own description and every page names its language versions", async ({ page }) => {
  await page.goto("privacy.html");
  const home = await page.request.get("").then((r) => r.text());
  const desc = await page.locator("meta[name=description]").getAttribute("content");
  expect(home).not.toContain(`content="${desc}"`);
  await expect(page.locator("link[rel=alternate][hreflang]")).toHaveCount(4);
  await expect(page.locator("link[rel=canonical]")).toHaveCount(1);
});

test("contacts: each icon sits on the same line as its phone number or e-mail", async ({ page }) => {
  await page.goto("");
  for (const line of await page.locator(".person-line svg").all()) {
    const [icon, text] = await Promise.all([line.boundingBox(), line.locator("xpath=..").boundingBox()]);
    expect(icon.height).toBeGreaterThan(text.height * 0.5); // icon and text share one line
  }
});
