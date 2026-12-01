import type { Readable } from 'node:stream';

export interface StoredObjectStat {
  size: number;
  etag: string;
  lastModified: Date;
}

export interface StorageService {
  upload(
    bucket: string,
    key: string,
    file: Buffer,
    contentType: string,
  ): Promise<void>;
  download(bucket: string, key: string): Promise<Buffer>;
  stat(bucket: string, key: string): Promise<StoredObjectStat>;
  openStream(
    bucket: string,
    key: string,
    range?: { start: number; end: number },
  ): Promise<Readable>;
  getPresignedUrl(
    bucket: string,
    key: string,
    expiresInSeconds: number,
  ): Promise<string>;
  delete(bucket: string, key: string): Promise<void>;
  exists(bucket: string, key: string): Promise<boolean>;
}
