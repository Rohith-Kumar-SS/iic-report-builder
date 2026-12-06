// Builds the example report as a Word file in Node. Set EXPORT_OUT to a .docx path to keep the file
// (handy for opening it in Word after layout changes).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

const ROOT = 'D:/IIC-Report-Builder';
const OUT = process.env.EXPORT_OUT ?? '';

it('builds the example report as a Word file', async () => {
  (globalThis as unknown as { indexedDB: unknown }).indexedDB = { open: () => ({}) };
  vi.stubGlobal('fetch', async (url: string) => {
    const bytes = readFileSync(join(ROOT, String(url).split('?')[0]));
    return new Response(bytes);
  });
  const { sampleReport } = await import('../src/model/factory');
  const { exportDocx } = await import('../src/export/docx');
  const { DEFAULT_SETTINGS } = await import('../src/model/types');
  const blob = await exportDocx(sampleReport(), DEFAULT_SETTINGS);
  expect(blob.size).toBeGreaterThan(10000);
  if (OUT) writeFileSync(OUT, new Uint8Array(await blob.arrayBuffer()));
});
