const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../.agents/skills/playwright-skill/node_modules/playwright');

const appHtml = fs.readFileSync(path.join(__dirname, '..', 'tattoo-manager-v2', 'index.html'));
let server;
let browser;
let baseURL;

before(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/' || req.url.startsWith('/tattoo-manager-v2/')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(appHtml);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseURL = `http://127.0.0.1:${server.address().port}/tattoo-manager-v2/`;
  browser = await chromium.launch({ headless: true });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

test('TATTOO MANAGER opens its master dashboard and core sections', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.goto(baseURL, { waitUntil: 'domcontentloaded' });

    await page.getByRole('heading', { name: 'Добрый день, мастер' }).waitFor();
    assert.equal(await page.title(), 'TATTOO MANAGER');
    assert.equal(await page.locator('#nav button[data-page="home"]').count(), 1);

    await page.locator('#nav button[data-page="calendar"]').click();
    await page.locator('#view').getByText('Сегодня', { exact: true }).waitFor();

    await page.locator('#nav button[data-page="clients"]').click();
    await page.locator('#view input#search').waitFor();
    await page.locator('#view').getByRole('button', { name: /Добавить/ }).waitFor();

    await page.locator('#nav button[data-more-toggle]').click();
    await page.locator('#navExtra button[data-page="tools"]').click();
    await page.locator('#view').getByRole('heading', { name: 'Рабочие инструменты' }).waitFor();

    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth
    }));
    assert.ok(
      dimensions.document <= dimensions.viewport + 1,
      `Mobile layout overflows horizontally: ${JSON.stringify(dimensions)}`
    );
  } finally {
    await page.close();
  }
});
