import { describe, expect, it, vi } from 'vitest';
import {
  MEDIA_URLS_REWRITE_SUMMARY,
  findLegacyMediaUrls,
  formatMediaUrlsRewriteReport,
  parseRewriteArgs,
  rewriteContent,
  rewriteLegacyMediaUrls,
} from './media-urls-rewrite.js';
import type { RunInTransaction, RunQuery } from './page-links-index.js';

const BUCKET = 'wiki';
const BASE_URL = 'https://wiki.example';
const SIGNED = 'X-Amz-Signature=abc&amp;X-Amz-Date=1';
const HTML_URL = `https://cdn.example/wiki/pages/p1/u1-mon%20image.png?${SIGNED}`;
const KEY = 'pages/p1/u1-mon image.png';

describe('parseRewriteArgs', () => {
  it('reads both base-url forms and the dry-run flag', () => {
    expect(
      parseRewriteArgs(['--base-url', 'https://wiki.example/', '--dry-run']),
    ).toEqual({ baseUrl: 'https://wiki.example', dryRun: true });
    expect(parseRewriteArgs(['--base-url=https://wiki.example//'])).toEqual({
      baseUrl: 'https://wiki.example',
      dryRun: false,
    });
  });

  it('throws without a usable base url', () => {
    expect(() => parseRewriteArgs([])).toThrow('Missing --base-url');
    expect(() => parseRewriteArgs(['--base-url='])).toThrow('Missing');
    expect(() => parseRewriteArgs(['--base-url', 'nope'])).toThrow('Invalid');
    expect(() => parseRewriteArgs(['--base-url', 'ftp://x.y'])).toThrow(
      'Invalid',
    );
  });
});

describe('findLegacyMediaUrls', () => {
  it('finds presigned URLs in HTML with a decoded key', () => {
    expect(findLegacyMediaUrls(`<img src="${HTML_URL}">`, BUCKET)).toEqual([
      { url: HTML_URL, key: KEY },
    ]);
  });

  it('ignores URLs without X-Amz- and other buckets', () => {
    const content = `![a](https://cdn.example/wiki/pages/p/u-a.png) ![b](https://cdn.example/other/pages/p/u-b.png?X-Amz-Date=1)`;
    expect(findLegacyMediaUrls(content, BUCKET)).toEqual([]);
  });
});

describe('rewriteContent', () => {
  const ids = new Map([[KEY, 'att-1']]);

  it('rewrites an HTML image', () => {
    const result = rewriteContent(
      `<img src="${HTML_URL}">`,
      BUCKET,
      BASE_URL,
      ids,
    );
    expect(result.content).toBe(
      '<img src="https://wiki.example/api/media/att-1/raw">',
    );
    expect(result.replacements).toEqual([{ key: KEY, attachmentId: 'att-1' }]);
  });

  it('rewrites Markdown images and links', () => {
    const url =
      'https://cdn.example/wiki/pages/p1/u1-mon%20image.png?X-Amz-Signature=z';
    const result = rewriteContent(
      `![a](${url} "t") and [file](${url})`,
      BUCKET,
      BASE_URL,
      ids,
    );
    expect(result.content).toBe(
      '![a](https://wiki.example/api/media/att-1/raw "t") and [file](https://wiki.example/api/media/att-1/raw)',
    );
  });

  it('handles several URLs in one page', () => {
    const other = 'https://cdn.example/wiki/pages/p1/u2-b.png?X-Amz-Date=2';
    const result = rewriteContent(
      `${HTML_URL} ${other}`,
      BUCKET,
      BASE_URL,
      new Map([
        [KEY, 'att-1'],
        ['pages/p1/u2-b.png', 'att-2'],
      ]),
    );
    expect(result.content).toBe(
      'https://wiki.example/api/media/att-1/raw https://wiki.example/api/media/att-2/raw',
    );
    expect(result.replacements).toHaveLength(2);
  });

  it('leaves unknown keys untouched and reports them', () => {
    const content = `<img src="${HTML_URL}">`;
    const result = rewriteContent(content, BUCKET, BASE_URL, new Map());
    expect(result.content).toBe(content);
    expect(result.unknownKeys).toEqual([KEY]);
    expect(result.replacements).toEqual([]);
  });

  it('is idempotent', () => {
    const first = rewriteContent(
      `<img src="${HTML_URL}">`,
      BUCKET,
      BASE_URL,
      ids,
    );
    const second = rewriteContent(first.content, BUCKET, BASE_URL, ids);
    expect(second.content).toBe(first.content);
    expect(second.replacements).toEqual([]);
    expect(second.unknownKeys).toEqual([]);
  });
});

describe('rewriteLegacyMediaUrls', () => {
  function setup(
    pages: { id: string; title: string; content: string }[],
    attachments: { id: string; minio_key: string; page_id: string | null }[],
  ) {
    const writes: [string, unknown[] | undefined][] = [];
    const runQuery = vi.fn<RunQuery>((query) => {
      if (query.startsWith('SELECT p.`id`')) return Promise.resolve(pages);
      if (query.includes('FROM `attachments`'))
        return Promise.resolve(attachments);
      if (query.includes('FROM `users`'))
        return Promise.resolve([{ id: 'oldest' }]);
      return Promise.resolve([]);
    });
    const runInTransaction = vi.fn<RunInTransaction>((work) =>
      work((query, parameters) => {
        writes.push([query, parameters]);
        return Promise.resolve([]);
      }),
    );
    return { runQuery, runInTransaction, writes };
  }

  const page = { id: 'page-1', title: 'T', content: `<img src="${HTML_URL}">` };
  const orphan = { id: 'att-1', minio_key: KEY, page_id: null };

  it('writes nothing in dry-run and reports the replacement', async () => {
    const { runQuery, runInTransaction, writes } = setup([page], [orphan]);
    const report = await rewriteLegacyMediaUrls({
      runQuery,
      runInTransaction,
      bucket: BUCKET,
      baseUrl: BASE_URL,
      dryRun: true,
    });
    expect(runInTransaction).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
    expect(report.pages[0].replacements).toEqual([
      { key: KEY, attachmentId: 'att-1' },
    ]);
    expect(report.pages[0].attachedAttachmentIds).toEqual(['att-1']);
    expect(formatMediaUrlsRewriteReport(report, true).join('\n')).toContain(
      `${KEY} -> att-1`,
    );
  });

  it('inserts a version, repoints the page and attaches the orphan', async () => {
    const { runQuery, runInTransaction, writes } = setup([page], [orphan]);
    await rewriteLegacyMediaUrls({
      runQuery,
      runInTransaction,
      bucket: BUCKET,
      baseUrl: BASE_URL,
      dryRun: false,
    });
    const [insert, repoint, attach] = writes;
    expect(insert[0]).toContain('INSERT INTO `page_versions`');
    expect(insert[1]).toEqual([
      expect.any(String),
      'page-1',
      'T',
      '<img src="https://wiki.example/api/media/att-1/raw">',
      'oldest',
      MEDIA_URLS_REWRITE_SUMMARY,
    ]);
    expect(repoint[0]).toContain('UPDATE `pages` SET `current_version_id`');
    expect(repoint[1]).toEqual([insert[1]?.[0], 'page-1']);
    expect(attach[1]).toEqual(['page-1', 'att-1']);
    expect(writes.some(([q]) => q.startsWith('UPDATE `page_versions`'))).toBe(
      false,
    );
  });

  it('does not reattach an attachment already on another page', async () => {
    const { runQuery, runInTransaction, writes } = setup(
      [page],
      [{ ...orphan, page_id: 'other' }],
    );
    await rewriteLegacyMediaUrls({
      runQuery,
      runInTransaction,
      bucket: BUCKET,
      baseUrl: BASE_URL,
      dryRun: false,
    });
    expect(writes).toHaveLength(2);
  });

  it('writes nothing for a page with only unknown keys', async () => {
    const { runQuery, runInTransaction } = setup([page], []);
    const report = await rewriteLegacyMediaUrls({
      runQuery,
      runInTransaction,
      bucket: BUCKET,
      baseUrl: BASE_URL,
      dryRun: false,
    });
    expect(runInTransaction).not.toHaveBeenCalled();
    expect(report.pages[0].unknownKeys).toEqual([KEY]);
  });

  it('finds nothing on a second run', async () => {
    const { runQuery, runInTransaction } = setup([], []);
    const report = await rewriteLegacyMediaUrls({
      runQuery,
      runInTransaction,
      bucket: BUCKET,
      baseUrl: BASE_URL,
      dryRun: false,
    });
    expect(report.pages).toEqual([]);
    expect(runInTransaction).not.toHaveBeenCalled();
  });
});
