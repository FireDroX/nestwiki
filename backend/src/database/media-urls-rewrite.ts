import { randomUUID } from 'node:crypto';
import type { RunInTransaction, RunQuery } from './page-links-index.js';

export const MEDIA_URLS_REWRITE_SUMMARY =
  'Réécriture des liens médias vers /api/media/:id/raw';

export interface LegacyMediaUrl {
  url: string;
  key: string;
}

export interface MediaUrlReplacement {
  key: string;
  attachmentId: string;
}

export interface ContentRewrite {
  content: string;
  replacements: MediaUrlReplacement[];
  unknownKeys: string[];
}

export interface RewrittenPageReport {
  pageId: string;
  title: string;
  replacements: MediaUrlReplacement[];
  unknownKeys: string[];
  attachedAttachmentIds: string[];
}

export interface MediaUrlsRewriteReport {
  pages: RewrittenPageReport[];
}

export interface MediaUrlsRewriteOptions {
  runQuery: RunQuery;
  runInTransaction: RunInTransaction;
  bucket: string;
  baseUrl: string;
  dryRun: boolean;
}

interface AttachmentRow {
  id: string;
  minio_key: string;
  page_id: string | null;
}

export function parseRewriteArgs(argv: string[]): {
  baseUrl: string;
  dryRun: boolean;
} {
  let rawBaseUrl = '';
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--base-url') {
      rawBaseUrl = argv[index + 1] ?? '';
    } else if (argument.startsWith('--base-url=')) {
      rawBaseUrl = argument.slice('--base-url='.length);
    }
  }
  if (rawBaseUrl.trim() === '') {
    throw new Error(
      'Missing --base-url (e.g. --base-url https://wiki.example.com)',
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new Error(`Invalid --base-url: ${rawBaseUrl}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Invalid --base-url (http or https expected): ${rawBaseUrl}`,
    );
  }
  return {
    baseUrl: rawBaseUrl.trim().replace(/\/+$/, ''),
    dryRun: argv.includes('--dry-run'),
  };
}

function decodeKey(rawKey: string): string {
  try {
    return decodeURIComponent(rawKey);
  } catch {
    return rawKey;
  }
}

export function findLegacyMediaUrls(
  content: string,
  bucket: string,
): LegacyMediaUrl[] {
  const escapedBucket = bucket.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `https?://[^\\s/"'()<>]+/${escapedBucket}/([^\\s?#"'()<>]+)\\?([^\\s"'()<>]*)`,
    'g',
  );
  const found: LegacyMediaUrl[] = [];
  for (const match of content.matchAll(pattern)) {
    if (match[2].includes('X-Amz-')) {
      found.push({ url: match[0], key: decodeKey(match[1]) });
    }
  }
  return found;
}

export function rewriteContent(
  content: string,
  bucket: string,
  baseUrl: string,
  attachmentIdByKey: Map<string, string>,
): ContentRewrite {
  let rewritten = content;
  const replacements: MediaUrlReplacement[] = [];
  const unknownKeys = new Set<string>();
  const handledUrls = new Set<string>();
  for (const { url, key } of findLegacyMediaUrls(content, bucket)) {
    if (handledUrls.has(url)) continue;
    handledUrls.add(url);
    const attachmentId = attachmentIdByKey.get(key);
    if (!attachmentId) {
      unknownKeys.add(key);
      continue;
    }
    rewritten = rewritten
      .split(url)
      .join(`${baseUrl}/api/media/${attachmentId}/raw`);
    replacements.push({ key, attachmentId });
  }
  return { content: rewritten, replacements, unknownKeys: [...unknownKeys] };
}

async function resolveOldestUserId(runQuery: RunQuery): Promise<string> {
  const [oldest] = (await runQuery(
    'SELECT `id` FROM `users` ORDER BY `created_at` ASC LIMIT 1',
  )) as { id: string }[];
  if (!oldest) {
    throw new Error('No user found in database — cannot attribute versions.');
  }
  return oldest.id;
}

async function writeRewrittenPage(
  runInTransaction: RunInTransaction,
  authorId: string,
  page: RewrittenPageReport,
  content: string,
): Promise<void> {
  const versionId = randomUUID();
  await runInTransaction(async (transactionQuery) => {
    await transactionQuery(
      'INSERT INTO `page_versions` (`id`, `page_id`, `title`, `content`, `author_id`, `change_summary`) VALUES (?, ?, ?, ?, ?, ?)',
      [
        versionId,
        page.pageId,
        page.title,
        content,
        authorId,
        MEDIA_URLS_REWRITE_SUMMARY,
      ],
    );
    await transactionQuery(
      'UPDATE `pages` SET `current_version_id` = ? WHERE `id` = ?',
      [versionId, page.pageId],
    );
    if (page.attachedAttachmentIds.length > 0) {
      await transactionQuery(
        `UPDATE \`attachments\` SET \`page_id\` = ? WHERE \`id\` IN (${page.attachedAttachmentIds.map(() => '?').join(', ')}) AND \`page_id\` IS NULL`,
        [page.pageId, ...page.attachedAttachmentIds],
      );
    }
  });
}

export async function rewriteLegacyMediaUrls(
  options: MediaUrlsRewriteOptions,
): Promise<MediaUrlsRewriteReport> {
  const { runQuery, runInTransaction, bucket, baseUrl, dryRun } = options;
  const pages = (await runQuery(
    'SELECT p.`id`, v.`title`, v.`content` FROM `pages` p INNER JOIN `page_versions` v ON v.`id` = p.`current_version_id` WHERE p.`deleted_at` IS NULL AND v.`content` LIKE ?',
    ['%X-Amz-%'],
  )) as { id: string; title: string; content: string }[];

  const keys = [
    ...new Set(
      pages.flatMap((page) =>
        findLegacyMediaUrls(page.content, bucket).map(({ key }) => key),
      ),
    ),
  ];
  const attachments =
    keys.length === 0
      ? []
      : ((await runQuery(
          `SELECT \`id\`, \`minio_key\`, \`page_id\` FROM \`attachments\` WHERE \`minio_key\` IN (${keys.map(() => '?').join(', ')})`,
          keys,
        )) as AttachmentRow[]);
  const attachmentIdByKey = new Map(
    attachments.map((row) => [row.minio_key, row.id]),
  );
  const orphanIds = new Set(
    attachments.filter((row) => row.page_id === null).map((row) => row.id),
  );

  const report: MediaUrlsRewriteReport = { pages: [] };
  const contentByPageId = new Map<string, string>();
  for (const page of pages) {
    const rewrite = rewriteContent(
      page.content,
      bucket,
      baseUrl,
      attachmentIdByKey,
    );
    if (rewrite.replacements.length === 0 && rewrite.unknownKeys.length === 0) {
      continue;
    }
    const attachedAttachmentIds = [
      ...new Set(rewrite.replacements.map(({ attachmentId }) => attachmentId)),
    ].filter((id) => orphanIds.delete(id));
    report.pages.push({
      pageId: page.id,
      title: page.title,
      replacements: rewrite.replacements,
      unknownKeys: rewrite.unknownKeys,
      attachedAttachmentIds,
    });
    contentByPageId.set(page.id, rewrite.content);
  }

  const pagesToWrite = report.pages.filter(
    (page) => page.replacements.length > 0,
  );
  if (!dryRun && pagesToWrite.length > 0) {
    const authorId = await resolveOldestUserId(runQuery);
    for (const page of pagesToWrite) {
      await writeRewrittenPage(
        runInTransaction,
        authorId,
        page,
        contentByPageId.get(page.pageId) ?? '',
      );
    }
  }
  return report;
}

export function formatMediaUrlsRewriteReport(
  report: MediaUrlsRewriteReport,
  dryRun: boolean,
): string[] {
  const lines = [
    dryRun ? 'Dry run: nothing was written.' : 'Media URLs rewrite applied.',
  ];
  let urlCount = 0;
  let unknownCount = 0;
  let pageCount = 0;
  for (const page of report.pages) {
    lines.push(`Page ${page.title} (${page.pageId})`);
    for (const { key, attachmentId } of page.replacements) {
      lines.push(`  ${key} -> ${attachmentId}`);
    }
    for (const attachmentId of page.attachedAttachmentIds) {
      lines.push(`  attached to page: ${attachmentId}`);
    }
    for (const key of page.unknownKeys) {
      lines.push(`  unknown key (left unchanged): ${key}`);
    }
    urlCount += page.replacements.length;
    unknownCount += page.unknownKeys.length;
    if (page.replacements.length > 0) pageCount += 1;
  }
  lines.push(
    `${pageCount} page(s) ${dryRun ? 'would be rewritten' : 'rewritten'}, ${urlCount} URL(s), ${unknownCount} unknown key(s).`,
  );
  return lines;
}
