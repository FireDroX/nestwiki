import { describe, expect, it } from 'vitest';
import { mediaRawUrl } from './media-raw-url.util.js';

const BASE = 'https://wiki.example.com';

describe('mediaRawUrl', () => {
  it('returns the bare raw URL for an image', () => {
    expect(
      mediaRawUrl(BASE, { id: 'a1', filename: 'x.png', mimeType: 'image/png' }),
    ).toBe(`${BASE}/api/media/a1/raw`);
  });

  it('appends the encoded filename for a PDF', () => {
    expect(
      mediaRawUrl(BASE, {
        id: 'a1',
        filename: 'my doc.pdf',
        mimeType: 'application/pdf',
      }),
    ).toBe(`${BASE}/api/media/a1/raw/my%20doc.pdf`);
  });

  it('detects a PDF from its extension', () => {
    expect(
      mediaRawUrl(BASE, {
        id: 'a1',
        filename: 'REPORT.PDF',
        mimeType: 'application/octet-stream',
      }),
    ).toBe(`${BASE}/api/media/a1/raw/REPORT.PDF`);
  });
});
