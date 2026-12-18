import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '..', '..');
export const EDGE_CSV = path.join(
  REPO, 'backend', 'tests', 'fixtures', 'edge_messages.csv',
);
export const SAMPLE_CSV = path.join(REPO, 'data', 'messages_sample.csv');
export const NOW = new Date('2026-08-22T08:00:00Z');

export const EXPECTED_IDS = [
  'M-OLD', 'M-DUP-1', 'M-THURSDAY', 'M-EXACT', 'M-ALMOST',
];
export const EXPECTED_MINUTES = ['-1470', '-1455', '-30', '0', '1'];

export async function openWithClock(page: Page, now: Date = NOW): Promise<void> {
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now);
  await page.goto('/');
}

export async function uploadCsv(page: Page, file: string): Promise<void> {
  await page.getByTestId('upload-input').setInputFiles(file);
  await page.getByTestId('analyze-button').click();
  await page.getByTestId('urgent-count').waitFor();
  await page.getByTestId('attention-row').first().waitFor();
}

export function rowFor(page: Page, id: string) {
  return page.locator(`[data-testid="attention-row"][data-message-id="${id}"]`);
}
