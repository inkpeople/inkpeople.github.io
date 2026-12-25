import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const origin = "http://student-portal-functional.test";
const html = readFileSync("tattoo-manager-v2/student.html", "utf8");
const api = "**/functions/v1/**";
const cors = { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type, x-telegram-init-data, x-student-session, x-tm-role" };
const today = new Date();
const date = (offset) => {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
};
const fixture = {
  student: { id: "synthetic-student-1", full_name: "Тестовый Ученик" },
  lessons: [
    { id: "synthetic-lesson-1", title: "Тестовое занятие", lesson_date: date(2), start_time: "12:00", duration_minutes: 60, notes: "Синтетическое занятие", status: "scheduled" },
    { id: "synthetic-lesson-2", title: "Завершённое занятие", lesson_date: date(-2), start_time: "13:00", duration_minutes: 45, status: "completed" }
  ],
  assignments: [
    { id: "synthetic-assignment-1", title: "Тестовое домашнее задание", due_date: date(3), description: "Синтетическое задание для проверки интерфейса.", status: "assigned" },
    { id: "synthetic-assignment-2", title: "Проверенное задание", due_date: date(-1), description: "Уже проверено.", status: "reviewed" }
  ],
  submissions: [
    { id: "synthetic-submission-1", assignment_id: "synthetic-assignment-2", grade: "5", teacher_feedback: "Синтетический комментарий преподавателя." }
  ],
  moduleAccess: [{ module_key: "machines" }, { module_key: "skin" }, { module_key: "hygiene" }, { module_key: "stencil" }, { module_key: "technique" }],
  certificate: null
};

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const apiCalls = [];
  await page.addInitScript(() => localStorage.setItem("tm_student_session_v1", "synthetic-session-only"));
  await page.route(origin + "/**", route => route.fulfill({ status: 200, contentType: "text/html", body: html }));
  await page.route("https://telegram.org/js/telegram-web-app.js", route => route.abort());
  await page.route(api, async route => {
    const req = route.request();
    const url = req.url();
    const method = req.method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.includes("tattoo-student-portal")) {
      if (method === "GET") {
        apiCalls.push("GET:student");
        return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(fixture) });
      }
      const body = req.postDataJSON();
      apiCalls.push("POST:" + body.action);
      if (body.action === "complete_lesson" || body.action === "submit_assignment") {
        return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ ok: true, synthetic: true }) });
      }
      return route.fulfill({ status: 400, headers: cors, contentType: "application/json", body: JSON.stringify({ error: "UNEXPECTED_SYNTHETIC_ACTION" }) });
    }
    if (url.includes("tattoo-manager-ai")) {
      apiCalls.push("AI:student");
      return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ answer: "Синтетический ответ ИИ-преподавателя." }) });
    }
    return route.fulfill({ status: 404, headers: cors, contentType: "application/json", body: JSON.stringify({ error: "UNEXPECTED_REQUEST" }) });
  });
  await page.goto(origin + "/student.html", { waitUntil: "domcontentloaded" });
  await page.getByText("Привет, Тестовый!", { exact: false }).waitFor();

  // Main dashboard and derived progress.
  assert.ok(await page.locator("#student-home").isVisible());
  assert.ok((await page.locator("#student-home").innerText()).includes("50%"));

  // Calendar: navigation, synthetic lesson/task markers, selecting a date.
  await page.locator('[data-tab="calendar"]').click();
  assert.ok(await page.locator(".student-calendar").isVisible());
  await page.locator('[data-calendar-date="' + date(2) + '"]').click();
  assert.ok((await page.locator(".student-cal-selected").innerText()).includes("Тестовое занятие"));

  // Learning: open a module and return to the course list.
  await page.locator('[data-tab="learning"]').click();
  await page.locator('[data-open-course]').first().click();
  assert.ok(await page.locator(".student-course-back").isVisible());
  await page.locator("[data-back-learning]").click();
  assert.ok((await page.locator("#student-learning-hub").innerText()).includes("Мои курсы"));

  // Practice: open assignment and submit only to the intercepted synthetic endpoint.
  await page.locator('[data-tab="practice"]').click();
  await page.locator('[data-practice-view="assignments"]').first().click();
  await page.locator("#msg-synthetic-assignment-1").fill("Тестовая отправка, не реальная работа.");
  await page.locator('[data-submit="synthetic-assignment-1"]').click();
  await page.waitForFunction(() => document.querySelector("#student-home") !== null || document.querySelector("#app")?.innerText.includes("Привет"));
  assert.ok(apiCalls.includes("POST:submit_assignment"));

  // Local practice diary: save a synthetic note into this isolated browser profile only.
  await page.locator('[data-tab="practice"]').click();
  await page.locator('[data-practice-view="diary"]').click();
  await page.locator("#diary-title").fill("Локальная тестовая запись");
  await page.locator("#diary-note").fill("Не отправляется на сервер.");
  await page.locator("#save-diary").click();
  await page.getByText("Локальная тестовая запись").waitFor();

  // Progress / grades views.
  await page.locator('[data-tab="more"]').click();
  await page.locator('[data-more-action="progress"]').click();
  assert.ok((await page.locator("#app").innerText()).includes("Завершено занятий"));
  await page.locator('[data-tab="more"]').click();
  await page.locator('[data-more-action="grades"]').click();
  assert.ok((await page.locator("#app").innerText()).includes("Синтетический комментарий преподавателя"));

  // AI tutor request is also intercepted; no external AI endpoint is contacted.
  await page.locator('[data-tab="learning"]').click();
  await page.locator('[data-open-ai]').click();
  await page.locator("#question").fill("Проверь тестовую тему.");
  await page.locator("#ask").click();
  await page.getByText("Синтетический ответ ИИ-преподавателя.").waitFor();
  assert.ok(apiCalls.includes("AI:student"));

  // Every request was served by Playwright mocks; no live service or real data was used.
  assert.ok(apiCalls.includes("GET:student"));
  assert.ok(apiCalls.includes("POST:submit_assignment"));
  assert.ok(apiCalls.includes("AI:student"));
  console.log("Student portal functional UI tests passed using synthetic fixtures and intercepted API calls.");
} finally {
  await browser.close();
}
