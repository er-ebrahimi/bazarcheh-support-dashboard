import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { REPO, SAMPLE_CSV } from './helpers';

test('S-1: dashboard returns 200 and mounts without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page.getByTestId('upload-input')).toBeVisible();
  expect(errors).toEqual([]);
});

test('S-2: health endpoint responds ok', async ({ page }) => {
  const response = await page.request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('S-3: draft contract through the dashboard origin', async ({ page }) => {
  const response = await page.request.post('/api/draft', {
    data: {
      message_id: 'S-3', customer_id: 'C1',
      subject: 'Hello', body: 'Hello there',
    },
  });
  expect(response.status()).toBe(200);
  const payload = await response.json();
  expect(Object.keys(payload).sort()).toEqual(
    ['blocked', 'draft', 'language', 'message_id', 'warnings'],
  );
});

test('S-4: sample upload reaches the results view', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('upload-input').setInputFiles(SAMPLE_CSV);
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('urgent-count')).toContainText(/\d+/, {
    timeout: 60_000,
  });
  const rows = await page.getByTestId('attention-row').count();
  expect(rows).toBeGreaterThanOrEqual(0);
});

test('S-5: every QA test id appears at the right moment', async ({ page }) => {
  let call = 0;
  await page.route('**/api/draft', async (route) => {
    call += 1;
    const body = route.request().postDataJSON();
    if (call === 1) {
      await route.fulfill({
        json: {
          message_id: body.message_id, draft: 'Safe draft', language: 'en',
          blocked: false, warnings: [],
        },
      });
    } else {
      await route.fulfill({
        json: {
          message_id: body.message_id, draft: '', language: 'en',
          blocked: true, warnings: ['blocked by policy'],
        },
      });
    }
  });
  await page.goto('/');
  await expect(page.getByTestId('upload-input')).toBeVisible();
  await expect(page.getByTestId('analyze-button')).toBeVisible();
  await page.getByTestId('upload-input').setInputFiles(SAMPLE_CSV);
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('urgent-count')).toContainText(/\d+/, {
    timeout: 60_000,
  });
  const row = page.getByTestId('attention-row').first();
  await row.waitFor();
  await row.getByTestId('draft-button').click();
  await expect(row.getByTestId('draft-text')).toBeVisible();
  await expect(row.getByTestId('draft-approve')).toBeVisible();
  const second = page.getByTestId('attention-row').nth(1);
  await second.getByTestId('draft-button').click();
  await expect(second.getByTestId('draft-warning')).toBeVisible();
});

test('S-6: CLI analyze writes the contract JSON', async () => {
  const out = path.join(os.tmpdir(), `bazarcheh-smoke-${Date.now()}.json`);
  const backend = path.join(REPO, 'backend');
  const env = { ...process.env, URGENT_SLA_BUSINESS_HOURS: '2' };
  delete env.LLM_BASE_URL;
  const result = spawnSync(
    'python',
    [
      '-m', 'app.cli', 'analyze',
      '--input', SAMPLE_CSV,
      '--output', out,
      '--now', '2026-08-24T07:00:00Z',
    ],
    { cwd: backend, env, encoding: 'utf-8', timeout: 60_000 },
  );
  expect(result.status, result.stderr).toBe(0);
  const report = JSON.parse(fs.readFileSync(out, 'utf-8'));
  expect(Object.keys(report).sort()).toEqual(
    ['category_counts', 'messages', 'total_unique_messages', 'urgent_message_ids'],
  );
  fs.rmSync(out, { force: true });
});
