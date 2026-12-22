const { test, expect } = require('@playwright/test');

// Every request that leaves the local server is answered here. Nothing real is sent.
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
async function open(page, path = '/', reply) {
  const posts = [];
  await page.route(url => url.hostname !== '127.0.0.1', async route => {
    const req = route.request();
    if (/\/api\/forms\/[0-9a-f]{32}(\?|$)/.test(req.url())) {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (req.method() === 'POST') {
        posts.push(req.postData() || '');
        if (reply) return reply(route);
        return route.fulfill({ json: { ok: true }, headers: cors });
      }
    }
    return route.abort();
  });
  await page.goto(path);
  return posts;
}
async function fill(page, v = {}) {
  await page.fill('#f-name', v.name ?? 'Test Person');
  await page.fill('#f-phone', v.phone ?? '');
  await page.fill('#f-email', v.email ?? '');
  await page.fill('#f-msg', v.message ?? 'Patio, about 16 ft by 20 ft');
}
const send = page => page.click('#form-submit');

for (const phone of ['call me', '1234567', 'abc417555', '000 call 5550123']) {
  test(`rejects "${phone}" as a phone number`, async ({ page }) => {
    const posts = await open(page);
    await fill(page, { phone });
    await send(page);
    await page.waitForTimeout(400);
    expect(posts).toHaveLength(0);
    await expect(page.locator('#err-contact')).toBeVisible();
  });
}

test('a mistyped phone is caught even when the email is fine', async ({ page }) => {
  const posts = await open(page);
  await fill(page, { phone: '573555', email: 'person@example.com' });
  await send(page);
  await expect(page.locator('#err-contact')).toBeVisible();
  await expect(page.locator('#f-phone')).toHaveAttribute('aria-invalid', 'true');
  expect(posts).toHaveLength(0);
});

test('a mistyped email is caught even when the phone is fine', async ({ page }) => {
  const posts = await open(page);
  await fill(page, { phone: '5735550123', email: 'person@example' });
  await send(page);
  await expect(page.locator('#err-contact')).toBeVisible();
  await expect(page.locator('#f-email')).toBeFocused();
  expect(posts).toHaveLength(0);
});

for (const phone of ['5735550123', '(573) 555-0123', '+1 573.555.0123', '573-555-0123 ext 5']) {
  test(`accepts ${phone}`, async ({ page }) => {
    const posts = await open(page);
    await fill(page, { phone });
    await send(page);
    await expect(page.locator('#form-success')).toBeVisible();
    expect(posts).toHaveLength(1);
    expect(posts[0]).toContain(phone);
  });
}

test('email alone is enough', async ({ page }) => {
  const posts = await open(page);
  await fill(page, { email: 'person@example.com' });
  await send(page);
  await expect(page.locator('#form-success')).toBeVisible();
  expect(posts).toHaveLength(1);
  const sent = JSON.parse(posts[0]);
  expect(sent).toMatchObject({ _form: 'Estimate request', name: 'Test Person', email: 'person@example.com', 'Project details': 'Patio, about 16 ft by 20 ft' });
  expect(sent._page).toContain('127.0.0.1');
});

test('asks for a contact method when both are empty', async ({ page }) => {
  const posts = await open(page);
  await fill(page);
  await send(page);
  await expect(page.locator('#err-contact')).toBeVisible();
  expect(posts).toHaveLength(0);
});

test('fields are locked while sending, then unlocked with entries kept after a failure', async ({ page }) => {
  let release;
  const gate = new Promise(r => { release = r; });
  const posts = await open(page, '/', async route => { await gate; await route.fulfill({ status: 503, json: { ok: false }, headers: cors }); });
  await fill(page, { email: 'person@example.com' });
  await send(page);
  await expect.poll(() => posts.length).toBe(1);
  await expect(page.locator('#f-email')).toBeDisabled({ timeout: 2000 });
  await expect(page.locator('#f-msg')).toBeDisabled();
  release();
  await expect(page.locator('#form-error')).toBeVisible();
  await expect(page.locator('#f-email')).toBeEnabled();
  await expect(page.locator('#f-email')).toHaveValue('person@example.com');
  await expect(page.locator('#form-submit')).toBeEnabled();
  await send(page);
  await expect.poll(() => posts.length).toBe(2);
});

test('a request that never answers does not lock the form forever', async ({ page }) => {
  await page.clock.install();
  const posts = await open(page, '/', () => new Promise(() => {}));
  await fill(page, { email: 'person@example.com' });
  await send(page);
  await expect.poll(() => posts.length).toBe(1);
  await page.clock.fastForward(60000);
  await expect(page.locator('#form-error')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#f-email')).toBeEnabled();
  await expect(page.locator('#f-email')).toHaveValue('person@example.com');
});

test('success only claims the request was received', async ({ page }) => {
  await open(page);
  await fill(page, { email: 'person@example.com' });
  await send(page);
  await expect(page.locator('#form-success')).toContainText(/received/i);
  await expect(page.locator('#form-success')).not.toContainText(/be in touch/i);
  await expect(page.locator('#estimate-form')).toBeHidden();
});

test('opening ?submitted=1 does not hide the form or claim a message was sent', async ({ page }) => {
  await open(page, '/?submitted=1');
  await expect(page.locator('#estimate-form')).toBeVisible();
  await expect(page.locator('#form-success')).toBeHidden();
  await expect(page.locator('#form-return')).toBeVisible();
});

test.describe('scripts off', () => {
  test.use({ javaScriptEnabled: false });
  test('still requires a usable phone number', async ({ page }) => {
    const posts = await open(page);
    await fill(page);
    await send(page);
    await page.waitForTimeout(400);
    expect(posts).toHaveLength(0);
  });
});

for (const width of [320, 340, 390, 768, 1366]) {
  test(`layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 800 ? 780 : 768 });
    await open(page);
    await page.evaluate(async () => {
      for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => {}); }
      await document.fonts.ready;
    });
    await page.screenshot({ path: `shots/${width}-fold.png` });
    await page.locator('.formcard').screenshot({ path: `shots/${width}-form.png` });
    const r = await page.evaluate(() => {
      const c = document.querySelector('.header-cta').getBoundingClientRect(), w = document.querySelector('.site-header a').getBoundingClientRect();
      return { over: document.documentElement.scrollWidth - innerWidth, cta: c.right - innerWidth, tap: c.height, overlap: w.right - c.left,
        broken: [...document.images].filter(i => !i.naturalWidth).map(i => i.src) };
    });
    expect.soft(r.broken).toEqual([]);
    expect.soft(r.over).toBeLessThanOrEqual(0);
    expect.soft(r.cta).toBeLessThanOrEqual(-8);
    expect.soft(r.tap).toBeGreaterThanOrEqual(44);
    expect.soft(r.overlap).toBeLessThanOrEqual(0);
  });
}
