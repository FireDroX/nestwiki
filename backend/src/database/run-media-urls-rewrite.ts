import 'dotenv/config';
import { DataSource } from 'typeorm';
import {
  formatMediaUrlsRewriteReport,
  parseRewriteArgs,
  rewriteLegacyMediaUrls,
} from './media-urls-rewrite.js';
import {
  reindexStalePageLinks,
  type RunInTransaction,
} from './page-links-index.js';

async function run(): Promise<void> {
  const { baseUrl, dryRun } = parseRewriteArgs(process.argv.slice(2));
  const bucket = process.env.MINIO_BUCKET;
  if (!bucket) {
    throw new Error('Missing MINIO_BUCKET in the environment');
  }

  const dataSource = new DataSource({
    type: 'mysql',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    timezone: 'Z',
    synchronize: false,
  });
  const runQuery = (query: string, parameters?: unknown[]) =>
    dataSource.query(query, parameters);
  const runInTransaction: RunInTransaction = (work) =>
    dataSource.transaction((manager) =>
      work((query, parameters) => manager.query(query, parameters)),
    );

  await dataSource.initialize();
  try {
    const report = await rewriteLegacyMediaUrls({
      runQuery,
      runInTransaction,
      bucket,
      baseUrl,
      dryRun,
    });
    for (const line of formatMediaUrlsRewriteReport(report, dryRun)) {
      console.log(line);
    }
    const hasRewrite = report.pages.some(
      (page) => page.replacements.length > 0,
    );
    if (!dryRun && hasRewrite) {
      const { indexed, failedPageIds } = await reindexStalePageLinks(
        runQuery,
        runInTransaction,
        (process.env.FRONTEND_URL ?? '').replace(/\/+$/, ''),
      );
      console.log(`Page links reindexed: ${indexed} page(s).`);
      if (failedPageIds.length > 0) {
        console.error(
          `Links not indexed for page(s): ${failedPageIds.join(', ')}`,
        );
        process.exitCode = 1;
      }
    }
  } finally {
    await dataSource.destroy();
  }
}

run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
