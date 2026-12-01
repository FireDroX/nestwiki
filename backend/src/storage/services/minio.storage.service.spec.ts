import type { Client } from 'minio';
import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageUnavailableException } from '../../common/exceptions/storage/storage-unavailable.exception.js';
import { StorageObjectNotFoundException } from '../../common/exceptions/storage/storage-object-not-found.exception.js';
import { MinioStorageService } from './minio.storage.service.js';

function storageError(code: string): Error {
  return Object.assign(new Error('https://secret-host/bucket/key'), { code });
}

describe('MinioStorageService raw reads', () => {
  let client: {
    statObject: ReturnType<typeof vi.fn>;
    getObject: ReturnType<typeof vi.fn>;
    getPartialObject: ReturnType<typeof vi.fn>;
  };
  let service: MinioStorageService;
  let logError: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    client = {
      statObject: vi.fn(),
      getObject: vi.fn(),
      getPartialObject: vi.fn(),
    };
    service = new MinioStorageService(
      client as unknown as Client,
      {} as Client,
      ['bucket'],
    );
    logError = vi.fn();
    Object.assign(service, { logger: { error: logError } });
  });

  it('returns size, etag and last modification', async () => {
    const lastModified = new Date(0);
    client.statObject.mockResolvedValue({
      size: 3,
      etag: 'e',
      lastModified,
      metaData: {},
    });
    await expect(service.stat('b', 'k')).resolves.toEqual({
      size: 3,
      etag: 'e',
      lastModified,
    });
  });

  it.each(['NotFound', 'NoSuchKey'])('maps %s to not found', async (code) => {
    client.statObject.mockRejectedValue(storageError(code));
    client.getObject.mockRejectedValue(storageError(code));
    await expect(service.stat('b', 'k')).rejects.toBeInstanceOf(
      StorageObjectNotFoundException,
    );
    await expect(service.openStream('b', 'k')).rejects.toBeInstanceOf(
      StorageObjectNotFoundException,
    );
  });

  it('maps other failures to StorageUnavailable without leaking the message', async () => {
    client.statObject.mockRejectedValue(storageError('AccessDenied'));
    const error = await service.stat('b', 'k').catch((e: Error) => e);
    expect(error).toBeInstanceOf(StorageUnavailableException);
    expect((error as Error).message).toBe('Storage unavailable');
    expect(logError).toHaveBeenCalledWith(
      expect.not.stringContaining('secret-host'),
    );
  });

  it('requests a partial object with start and length', async () => {
    const stream = Readable.from([]);
    client.getPartialObject.mockResolvedValue(stream);
    await expect(
      service.openStream('b', 'k', { start: 10, end: 19 }),
    ).resolves.toBe(stream);
    expect(client.getPartialObject).toHaveBeenCalledWith('b', 'k', 10, 10);
  });
});
