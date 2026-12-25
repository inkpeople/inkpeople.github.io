import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync("tattoo-manager-v2/student.html", "utf8");
const apiPattern = "**/functions/v1/tattoo-student-portal*";
const testOrigin = "http://student-portal.test";
const corsHeaders = {
  "access-control-allow-origin": testOrigin,
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-telegram-init-data, x-student-session",
};
const browser = await chromium.launch({ headless: true });
try {
  async function openPortal(page) {
    await page.route(`${testOrigin}/**`, route =>
      route.fulfill({ status: 200, contentType: "text/html", body: html })
    );
    await page.route("https://telegram.org/js/telegram-web-app.js", route => route.abort());
    await page.goto(`${testOrigin}/student.html`, { waitUntil: "domcontentloaded" });
  }

  const page = await browser.newPage();
  await page.route(apiPattern, async route => {
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: corsHeaders });
    }
    if (route.request().url().includes("public_masters")) {
      return route.fulfill({
        status: 200,
        headers: { ...corsHeaders, "content-type": "application/json" },
        body: JSON.stringify({ masters: [{ id: "studio-test", artist_name: "Тестовый мастер", city: "Новосибирск" }] }),
      });
    }
    return route.fulfill({
      status: 404,
      headers: { ...corsHeaders, "content-type": "application/json" },
      body: JSON.stringify({ error: "UNEXPECTED_REQUEST" }),
    });
  });
  await openPortal(page);
  await page.waitForSelector("#registerInviteCode", { state: "visible" });
  assert.equal(await page.locator("#registerBtn").isDisabled(), true, "register must be disabled outside Telegram");
  assert.equal(await page.locator("#loginBtn").isDisabled(), true, "login must be disabled outside Telegram");
  assert.match(await page.locator('[role="status"]').last().innerText(), /через Telegram-бота/i);

  const tgPage = await browser.newPage();
  await tgPage.addInitScript(() => {
    Object.defineProperty(window, "Telegram", { configurable: true, value: { WebApp: { initData: "test-init-data", ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {} } } });
  });
  let sentInitData = null;
  await tgPage.route(apiPattern, async route => {
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: corsHeaders });
    }
    if (route.request().url().includes("public_masters")) {
      return route.fulfill({
        status: 200,
        headers: { ...corsHeaders, "content-type": "application/json" },
        body: JSON.stringify({ masters: [{ id: "studio-test", artist_name: "Тестовый мастер", city: "Новосибирск" }] }),
      });
    }
    sentInitData = route.request().headers()["x-telegram-init-data"] || null;
    return route.fulfill({
      status: 400,
      headers: { ...corsHeaders, "content-type": "application/json" },
      body: JSON.stringify({ error: "INVITE_CODE_REQUIRED" }),
    });
  });
  await openPortal(tgPage);
  await tgPage.waitForSelector("#registerInviteCode", { state: "visible" });
  assert.equal(await tgPage.locator("#registerBtn").isDisabled(), false, "register must be enabled inside Telegram");
  await tgPage.locator("#registerName").fill("Тест Ученик");
  await tgPage.locator("#registerPhone").fill("+79990000000");
  await tgPage.locator("#registerBirth").fill("2000-01-01");
  await tgPage.locator("#registerMaster").selectOption("studio-test");
  await tgPage.locator("#studentRegisterForm button[type=submit]").click();
  await tgPage.waitForFunction(() => document.querySelector("#registerError")?.textContent.includes("одноразовый код"));
  assert.equal(sentInitData, "test-init-data", "Telegram initData must be sent to the API");
} finally {
  await browser.close();
}
console.log("Student portal browser smoke tests passed.");
