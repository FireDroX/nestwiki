export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 8;
export const MIN_JWT_SECRET_LENGTH = 32;
export const LATEST_RELEASE_URL =
  'https://api.github.com/repos/FireDroX/nestwiki/releases/latest';
export const LATEST_RELEASE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
export const LATEST_RELEASE_FAILURE_CACHE_TTL_MS = 30 * 60 * 1000;
export const LATEST_RELEASE_TIMEOUT_MS = 5000;
export const KNOWN_DEFAULT_SECRETS: readonly string[] = [
  'changeme',
  'change-me',
  'minioadmin',
  'password',
  'password123',
  'secret',
  'admin',
  'root',
  'ci-access-secret',
  'ci-refresh-secret',
  'ci-mysql-root-password',
  'ci-storage-secret-key',
  'ci-jwt-access-secret-not-for-production',
  'ci-jwt-refresh-secret-not-for-production',
  'ci-admin-password-1!',
];
export const PASSWORD_COMPLEXITY_REGEX =
  /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/;
export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 100;
export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;
export const ACCESS_TOKEN_COOKIE = 'accessToken';
export const REFRESH_TOKEN_COOKIE = 'refreshToken';
export const SESSION_ACCESS_TOKEN_TYPE = 'access';
export const SESSION_REFRESH_TOKEN_TYPE = 'refresh';
export const PASSWORD_CHANGE_CLOCK_TOLERANCE_MS = 1000;
export const DEFAULT_TRUSTED_PROXY_HOPS = 1;
export const SLUG_REGEX = /^[a-z0-9-]+$/;
export const SLUG_MAX_LENGTH = 255;
export const RESERVED_ROOT_PAGE_SLUGS: readonly string[] = ['tree', 'trash'];
export const RESERVED_CHILD_OF_ROOT_PAGE_SLUGS: readonly string[] = [
  'versions',
  'comments',
  'tags',
  'access-rules',
  'stats',
  'backlinks',
];
export const PAGE_LINK_TARGET_MAX_LENGTH = 700;
export const TITLE_MAX_LENGTH = 255;
export const CHANGE_SUMMARY_MAX_LENGTH = 255;
export const PAGE_CONTENT_MAX_LENGTH = 1_000_000;
export const MERGE_MAX_EDIT_LENGTH = 2000;
export const MERGE_DIFF_TIMEOUT_MS = 150;
export const VERSION_DIFF_MAX_EDIT_LENGTH = 5000;
export const VERSION_DIFF_TIMEOUT_MS = 300;
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MEDIA_RAW_URL_PATTERN =
  /\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/raw/gi;
export const MAX_ATTACHMENT_SIZE_MB = 20;
export const MAX_ATTACHMENT_SIZE_BYTES = MAX_ATTACHMENT_SIZE_MB * 1024 * 1024;
export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
];
// 7 days: the max SigV4 allows (AWS-compatible signing, enforced the
// same way by Minio) — as long as this is the value embedded directly
// in page markdown (no refresh-on-render mechanism yet), longer is
// better; still not permanent, a URL embedded and left untouched past
// this window will break and need re-uploading.
export const MEDIA_PRESIGNED_URL_EXPIRY_SECONDS = 604800;
export const SUPPORTED_LOCALES = ['fr', 'en'];
export const TAG_NAME_MAX_LENGTH = 50;
export const TAG_COLOR_REGEX = /^#[0-9a-f]{6}$/i;
export const DEFAULT_TAG_COLOR = '#6b7280';
export const MCP_AUDIT_LOG_DEFAULT_LIMIT = 50;
export const MCP_AUDIT_LOG_MAX_LIMIT = 200;
export const MCP_AUDIT_LOG_STRING_MAX_LENGTH = 500;
export const AVATAR_MAX_SIZE_MB = 2;
export const AVATAR_MAX_SIZE_BYTES = AVATAR_MAX_SIZE_MB * 1024 * 1024;
export const AVATAR_MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_DURATION_MINUTES = 15;
export const COMMENT_CONTENT_MAX_LENGTH = 2000;
export const POPULAR_PAGES_DEFAULT_LIMIT = 5;
export const POPULAR_PAGES_MAX_LIMIT = 20;
export const MCP_SCOPES = [
  'pages:read',
  'pages:write',
  'tags:read',
  'tags:write',
  'users:read',
  'users:write',
  'media:read',
  'media:write',
  'search:read',
];

export const OAUTH_CLIENT_ID_PREFIX = 'oauth_client_';
export const OAUTH_CLIENT_SECRET_PREFIX = 'oauth_secret_';
export const OAUTH_REFRESH_TOKEN_PREFIX = 'oauth_rt_';
export const OAUTH_AUTHORIZATION_CODE_PREFIX = 'oauth_code_';
export const OAUTH_AUTHORIZATION_CODE_EXPIRY_SECONDS = 60;
export const OAUTH_ACCESS_TOKEN_EXPIRY_SECONDS = 3600;
export const OAUTH_REFRESH_TOKEN_EXPIRY_DAYS = 30;
export const OAUTH_PKCE_CODE_CHALLENGE_METHOD = 'S256';
export const OAUTH_MAX_REDIRECT_URIS = 10;
export const OAUTH_REDIRECT_URI_MAX_LENGTH = 2048;
export const OAUTH_CLIENT_NAME_MAX_LENGTH = 255;
export const OAUTH_REGISTER_THROTTLE_LIMIT = 5;
export const OAUTH_REGISTER_THROTTLE_TTL_MS = 60_000;
export const OAUTH_UNUSED_CLIENT_RETENTION_HOURS = 24;
export const OAUTH_LOOPBACK_HOSTS: readonly string[] = [
  'localhost',
  '127.0.0.1',
  '[::1]',
];
export const EXPORT_MAX_PAGES = 500;
export const EXPORT_MAX_MEDIA = 200;
export const WEBHOOK_NAME_MAX_LENGTH = 100;
export const WEBHOOK_URL_MAX_LENGTH = 2048;
export const WEBHOOK_SECRET_PREFIX = 'whsec_';
export const WEBHOOK_TIMEOUT_MS = 10_000;
export const WEBHOOK_RETRY_DELAYS_MS = [
  60_000,
  5 * 60_000,
  30 * 60_000,
  2 * 3_600_000,
  6 * 3_600_000,
];
export const WEBHOOK_MAX_ATTEMPTS = WEBHOOK_RETRY_DELAYS_MS.length + 1;
export const WEBHOOK_AUTO_DISABLE_THRESHOLD = 20;
export const WEBHOOK_DELIVERY_RETENTION_DAYS = 30;
export const WEBHOOK_POLL_INTERVAL_MS = 30_000;
export const WEBHOOK_PURGE_INTERVAL_MS = 3_600_000;
export const WEBHOOK_DUE_BATCH_SIZE = 50;
export const WEBHOOK_ERROR_MAX_LENGTH = 500;
export const IMPORT_MAX_ARCHIVE_SIZE_MB = 100;
export const IMPORT_MAX_ARCHIVE_SIZE_BYTES =
  IMPORT_MAX_ARCHIVE_SIZE_MB * 1024 * 1024;
export const IMPORT_MAX_UNCOMPRESSED_SIZE_MB = 500;
export const IMPORT_MAX_UNCOMPRESSED_SIZE_BYTES =
  IMPORT_MAX_UNCOMPRESSED_SIZE_MB * 1024 * 1024;
export const IMPORT_MAX_PAGES = 1000;
export const IMPORT_MAX_NOTE_SIZE_BYTES = PAGE_CONTENT_MAX_LENGTH;
export const IMPORT_MAX_PATH_LENGTH = 1024;
export const IMPORT_MAX_PATH_DEPTH = 32;
export const ATTACHMENT_MIME_TYPES_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  txt: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
};
export const INLINE_ATTACHMENT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
];
export const MEDIA_RAW_CACHE_MAX_AGE_SECONDS = 300;
