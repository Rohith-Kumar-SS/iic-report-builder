import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

// tests/fixtures holds two 1600×1200 JPEGs made with Pillow: one carries GPS EXIF tags, one does not.
const fixture = (name: string) => new Blob([readFileSync(join(__dirname, 'fixtures', name))], { type: 'image/jpeg' });

let hasGps: (b: Blob) => Promise<boolean>;
beforeAll(async () => {
  // files.ts opens IndexedDB stores on import; a stub is enough because nothing is stored here
  (globalThis as unknown as { indexedDB: unknown }).indexedDB = { open: () => ({}) };
  ({ hasGps } = await import('../src/store/files'));
});

describe('geotag detection', () => {
  it('finds GPS data in a geotagged photo', async () => {
    expect(await hasGps(fixture('photo-geo.jpg'))).toBe(true);
  });
  it('reports none for a photo without it', async () => {
    expect(await hasGps(fixture('photo-plain.jpg'))).toBe(false);
  });
  it('ignores files that are not JPEG', async () => {
    expect(await hasGps(new Blob(['x'], { type: 'image/png' }))).toBe(false);
  });
});
