import { expect, test } from '@playwright/test';
import {
  EDGE_CSV, EXPECTED_IDS, EXPECTED_MINUTES, SAMPLE_CSV,
  NOW, openWithClock, rowFor, uploadCsv,
} from './helpers';

test('E2E-1: page is Persian and RTL with the upload control', async ({ page }) => {
  await openWithClock(page);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  await expect(page.getByTestId('upload-input')).toBeVisible();
  await expect(page.locator('h1')).toContainText(/[\u0600-\u06FF]/);
});

test('E2E-2: uploading the sample export fills the dashboard', async ({ page }) => {
  await openWithClock(page);
  await page.getByTestId('upload-input').setInputFiles(SAMPLE_CSV);
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('urgent-count')).toContainText(/\d+/, {
    timeout: 60_000,
  });
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const rowCount = await page.locator('table tbody tr').count();
  expect(rowCount).toBeGreaterThan(0);
});

test('E2E-3: attention rows, order and minutes at frozen clock', async ({ page }) => {
  await openWithClock(page);
  await uploadCsv(page, EDGE_CSV);
  const rows = page.getByTestId('attention-row');
  await expect(rows).toHaveCount(EXPECTED_IDS.length);
  expect(await rows.evaluateAll(
    (els) => els.map((e) => e.getAttribute('data-message-id')),
  )).toEqual(EXPECTED_IDS);
  expect(await rows.evaluateAll(
    (els) => els.map((e) => e.getAttribute('data-business-minutes-left')),
  )).toEqual(EXPECTED_MINUTES);
  await expect(page.getByTestId('urgent-count')).toContainText('4');
});

test('E2E-4: clock ticks live without extra analyze or draft calls', async ({ page }) => {
  await openWithClock(page);
  await uploadCsv(page, EDGE_CSV);
  const extra: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('/api/analyze') || url.includes('/api/draft')) {
      extra.push(url);
    }
  });
  await expect(rowFor(page, 'M-ALMOST')).toHaveAttribute(
    'data-business-minutes-left', '1',
  );
  await page.clock.fastForward(60_000);
  await expect(rowFor(page, 'M-ALMOST')).toHaveAttribute(
    'data-business-minutes-left', '0',
  );
  await expect(page.getByTestId('urgent-count')).toContainText('5');
  expect(extra).toEqual([]);
});

test('E2E-5: draft is editable and approve copies the edited text', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __copied: string[] }).__copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          (window as unknown as { __copied: string[] }).__copied.push(text);
        },
      },
      configurable: true,
    });
  });
  await page.route('**/api/draft', async (route) => {
    const body = route.request().postDataJSON();
    await route.fulfill({
      json: {
        message_id: body.message_id,
        draft: 'Hello, we are checking your request.',
        language: 'en',
        blocked: false,
        warnings: [],
      },
    });
  });
  await openWithClock(page);
  await uploadCsv(page, EDGE_CSV);
  const row = rowFor(page, 'M-EXACT');
  await row.getByTestId('draft-button').click();
  const box = row.getByTestId('draft-text');
  await expect(box).toBeVisible();
  expect(await box.evaluate((el) => el.tagName)).toBe('TEXTAREA');
  await box.fill('Edited reply text');
  await row.getByTestId('draft-approve').click();
  const copied = await page.evaluate(
    () => (window as unknown as { __copied: string[] }).__copied,
  );
  expect(copied).toEqual(['Edited reply text']);
});

test('E2E-6: blocked draft shows warning and no unsafe draft', async ({ page }) => {
  await page.route('**/api/draft', async (route) => {
    const body = route.request().postDataJSON();
    await route.fulfill({
      json: {
        message_id: body.message_id,
        draft: '',
        language: 'en',
        blocked: true,
        warnings: ['unsafe promise'],
      },
    });
  });
  await openWithClock(page);
  await uploadCsv(page, EDGE_CSV);
  const row = rowFor(page, 'M-EXACT');
  await row.getByTestId('draft-button').click();
  await expect(row.getByTestId('draft-warning')).toBeVisible();
  await expect(row).not.toContainText(/refund guaranteed/i);
});

test('E2E-7: /api/draft works through the dashboard origin', async ({ page }) => {
  await openWithClock(page);
  const response = await page.request.post('/api/draft', {
    data: {
      message_id: 'E2E-7', customer_id: 'C1',
      subject: 'Order', body: 'Where is my order?',
    },
  });
  expect(response.status()).toBe(200);
  const payload = await response.json();
  expect(Object.keys(payload).sort()).toEqual(
    ['blocked', 'draft', 'language', 'message_id', 'warnings'],
  );
  if (payload.blocked) {
    expect(payload.draft).toBe('');
    expect(payload.warnings.length).toBeGreaterThan(0);
  } else {
    expect(payload.draft.length).toBeGreaterThan(0);
    expect(payload.warnings).toEqual([]);
  }
});

test('E2E-8: English text computes ltr and Persian computes rtl', async ({ page }) => {
  await openWithClock(page);
  await uploadCsv(page, EDGE_CSV);
  const en = page.getByText(/I cannot log in/).first();
  const fa = page.getByText(/می‌خواهم پرداخت من بررسی شود/).first();
  expect(await en.evaluate((el) => getComputedStyle(el).direction)).toBe('ltr');
  expect(await en.getAttribute('dir')).toBe('auto');
  expect(await fa.evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
});

test('E2E-9: re-upload resets previous drafts', async ({ page }) => {
  await page.route('**/api/draft', async (route) => {
    const body = route.request().postDataJSON();
    await route.fulfill({
      json: {
        message_id: body.message_id,
        draft: 'Hello',
        language: 'en',
        blocked: false,
        warnings: [],
      },
    });
  });
  await openWithClock(page);
  await uploadCsv(page, EDGE_CSV);
  await rowFor(page, 'M-EXACT').getByTestId('draft-button').click();
  await expect(rowFor(page, 'M-EXACT').getByTestId('draft-text')).toHaveValue('Hello');
  await page.getByTestId('upload-input').setInputFiles(EDGE_CSV);
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('attention-row').first()).toBeVisible();
  await expect(page.getByTestId('draft-text')).toHaveCount(0);
  void NOW;
});
