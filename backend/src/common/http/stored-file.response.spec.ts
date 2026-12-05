import { describe, expect, it } from 'vitest';
import {
  etagMatches,
  parseByteRange,
  planStoredFileResponse,
  resolveFrameAncestors,
  type StoredFileRequestHeaders,
} from './stored-file.response.js';

const LAST_MODIFIED = new Date('2026-01-01T00:00:00Z');

function plan(
  requestHeaders: StoredFileRequestHeaders = {},
  file: { mimeType?: string; filename?: string } = {},
  frameAncestors: string[] = [],
) {
  return planStoredFileResponse({
    requestHeaders,
    file: {
      size: 1000,
      etag: 'abc',
      lastModified: LAST_MODIFIED,
      mimeType: 'image/png',
      filename: 'pic.png',
      ...file,
    },
    allowedMimeTypes: ['image/png', 'application/pdf', 'text/plain'],
    inlineMimeTypes: ['image/png', 'application/pdf'],
    cacheMaxAgeSeconds: 300,
    frameAncestors,
  });
}

describe('parseByteRange', () => {
  it('parses a-b, a- and -n', () => {
    expect(parseByteRange('bytes=0-99', 1000)).toEqual({
      type: 'partial',
      start: 0,
      end: 99,
    });
    expect(parseByteRange('bytes=900-', 1000)).toEqual({
      type: 'partial',
      start: 900,
      end: 999,
    });
    expect(parseByteRange('bytes=-100', 1000)).toEqual({
      type: 'partial',
      start: 900,
      end: 999,
    });
    expect(parseByteRange('bytes=-5000', 1000)).toEqual({
      type: 'partial',
      start: 0,
      end: 999,
    });
    expect(parseByteRange('bytes=0-5000', 1000)).toEqual({
      type: 'partial',
      start: 0,
      end: 999,
    });
  });

  it('ignores a missing header, other units and multiple ranges', () => {
    expect(parseByteRange(undefined, 10)).toEqual({ type: 'none' });
    expect(parseByteRange('items=0-1', 10)).toEqual({ type: 'none' });
    expect(parseByteRange('bytes=0-1,3-4', 10)).toEqual({ type: 'none' });
  });

  it.each([
    'bytes=999999999-',
    'bytes=5-2',
    'bytes=-0',
    'bytes=a-b',
    'bytes=-',
  ])('flags %s as unsatisfiable', (header) => {
    expect(parseByteRange(header, 1000)).toEqual({ type: 'unsatisfiable' });
  });

  it('flags any range on an empty file as unsatisfiable', () => {
    expect(parseByteRange('bytes=0-', 0)).toEqual({ type: 'unsatisfiable' });
  });
});

describe('etagMatches', () => {
  it('matches exact, weak, list and wildcard forms', () => {
    expect(etagMatches('"abc"', '"abc"')).toBe(true);
    expect(etagMatches('W/"abc"', '"abc"')).toBe(true);
    expect(etagMatches('"x", "abc"', '"abc"')).toBe(true);
    expect(etagMatches('*', '"abc"')).toBe(true);
    expect(etagMatches('"x"', '"abc"')).toBe(false);
    expect(etagMatches(undefined, '"abc"')).toBe(false);
  });
});

describe('planStoredFileResponse', () => {
  it('serves the full file with content headers', () => {
    const result = plan();
    expect(result.status).toBe(200);
    expect(result.headers).toMatchObject({
      'Content-Type': 'image/png',
      'Content-Length': '1000',
      ETag: '"abc"',
      'Last-Modified': LAST_MODIFIED.toUTCString(),
      'Accept-Ranges': 'bytes',
      'Content-Disposition': 'inline; filename=pic.png',
    });
  });

  it('serves a partial response', () => {
    const result = plan({ range: 'bytes=0-99' });
    expect(result.status).toBe(206);
    expect(result.range).toEqual({ start: 0, end: 99 });
    expect(result.headers['Content-Length']).toBe('100');
    expect(result.headers['Content-Range']).toBe('bytes 0-99/1000');
  });

  it('answers 416 with the file size', () => {
    const result = plan({ range: 'bytes=999999999-' });
    expect(result.status).toBe(416);
    expect(result.headers['Content-Range']).toBe('bytes */1000');
    expect(result.headers['Content-Length']).toBeUndefined();
  });

  it('serves the full file for multiple ranges', () => {
    expect(plan({ range: 'bytes=0-1,5-6' }).status).toBe(200);
  });

  it('honours If-Range only when it matches', () => {
    expect(plan({ range: 'bytes=0-9', ifRange: '"other"' }).status).toBe(200);
    expect(plan({ range: 'bytes=0-9', ifRange: '"abc"' }).status).toBe(206);
    expect(
      plan({ range: 'bytes=0-9', ifRange: LAST_MODIFIED.toUTCString() }).status,
    ).toBe(206);
  });

  it.each(['"abc"', 'W/"abc"', '"x", "abc"', '*'])(
    'answers 304 for If-None-Match %s',
    (ifNoneMatch) => {
      const result = plan({ ifNoneMatch, range: 'bytes=0-9' });
      expect(result.status).toBe(304);
      expect(result.headers.ETag).toBe('"abc"');
      expect(result.headers['Cache-Control']).toBe('private, max-age=300');
      expect(result.headers['Content-Length']).toBeUndefined();
      expect(result.headers['Content-Type']).toBeUndefined();
    },
  );

  it('forces download of a text file, with a safe filename', () => {
    const result = plan({}, { mimeType: 'text/plain', filename: '<b>é.html' });
    expect(result.headers['Content-Disposition']).toMatch(/^attachment;/);
    expect(result.headers['Content-Disposition']).toContain(
      "filename*=UTF-8''",
    );
    expect(result.headers['Content-Type']).toBe('text/plain');
  });

  it('serves a disallowed type as an octet-stream download', () => {
    const result = plan({}, { mimeType: 'text/html', filename: 'x.html' });
    expect(result.headers['Content-Type']).toBe('application/octet-stream');
    expect(result.headers['Content-Disposition']).toMatch(/^attachment;/);
    expect(result.headers['Content-Security-Policy']).toContain('sandbox');
  });

  it('sandboxes everything but the PDF viewer', () => {
    expect(
      plan({}, { mimeType: 'text/plain' }).headers['Content-Security-Policy'],
    ).toContain('; sandbox');
    expect(plan().headers['Content-Security-Policy']).toContain('; sandbox');
    expect(
      plan({}, { mimeType: 'application/pdf' }).headers[
        'Content-Security-Policy'
      ],
    ).not.toContain('sandbox');
  });

  it('allows framing by the wiki and the frontend origin', () => {
    const csp = plan({}, {}, resolveFrameAncestors('http://localhost:5173/app'))
      .headers['Content-Security-Policy'];
    expect(csp).toContain("frame-ancestors 'self' http://localhost:5173");
    expect(resolveFrameAncestors('nonsense')).toEqual([]);
    expect(resolveFrameAncestors(undefined)).toEqual([]);
  });

  it.each([
    [{}],
    [{ range: 'bytes=0-9' }],
    [{ ifNoneMatch: '*' }],
    [{ range: 'bytes=9999-' }],
  ])('carries the security headers on every status %j', (headers) => {
    const result = plan(headers);
    expect(result.headers).toMatchObject({
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-site',
      'Cache-Control': 'private, max-age=300',
    });
    expect(result.headers['Content-Security-Policy']).toContain(
      "default-src 'none'",
    );
  });
});
