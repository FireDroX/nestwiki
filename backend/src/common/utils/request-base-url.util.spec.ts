import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { resolveRequestBaseUrl } from './request-base-url.util.js';

function buildRequest(headers: Record<string, string>, protocol: string) {
  return {
    headers,
    protocol,
    get: (name: string) => (name === 'host' ? 'wiki.example.com' : undefined),
  } as unknown as Request;
}

describe('resolveRequestBaseUrl', () => {
  it('uses the first X-Forwarded-Proto value', () => {
    expect(
      resolveRequestBaseUrl(
        buildRequest({ 'x-forwarded-proto': 'https, http' }, 'http'),
      ),
    ).toBe('https://wiki.example.com');
  });

  it('falls back to the request protocol', () => {
    expect(resolveRequestBaseUrl(buildRequest({}, 'http'))).toBe(
      'http://wiki.example.com',
    );
  });
});
