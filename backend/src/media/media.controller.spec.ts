import { Readable } from 'node:stream';
import { Logger, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnonymousFallbackJwtAuthGuard } from '../common/guards/anonymous-fallback-jwt-auth.guard.js';
import { PageAccessForbiddenException } from '../common/exceptions/pages/page-access-forbidden.exception.js';
import { AttachmentNotFoundException } from '../common/exceptions/media/attachment-not-found.exception.js';
import { StorageUnavailableException } from '../common/exceptions/storage/storage-unavailable.exception.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { MAX_ATTACHMENT_SIZE_BYTES } from '../common/variables.global.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './services/media.service.js';

type HttpServer = Parameters<typeof request>[0];

describe('MediaController', () => {
  let app: INestApplication;
  const uploadFile = vi.fn();
  const openRaw = vi.fn();
  const openRawStream = vi.fn();

  beforeEach(async () => {
    uploadFile.mockReset();
    openRaw.mockReset();
    openRawStream.mockReset();
    const moduleRef = await Test.createTestingModule({
      controllers: [MediaController],
      providers: [
        {
          provide: MediaService,
          useValue: { uploadFile, openRaw, openRawStream },
        },
        {
          provide: ConfigService,
          useValue: { get: () => 'http://localhost:5173' },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(AnonymousFallbackJwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(PermissionsGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('refuses a file over the size limit before it reaches the service', async () => {
    const response = await request(app.getHttpServer() as HttpServer)
      .post('/media/upload')
      .attach('file', Buffer.alloc(MAX_ATTACHMENT_SIZE_BYTES + 1), 'big.png');

    expect(response.status).toBe(413);
    expect(uploadFile).not.toHaveBeenCalled();
  });

  it('refuses a second file in the same request', async () => {
    const response = await request(app.getHttpServer() as HttpServer)
      .post('/media/upload')
      .attach('file', Buffer.from([1]), 'a.png')
      .attach('file', Buffer.from([2]), 'b.png');

    expect(response.status).toBe(400);
    expect(uploadFile).not.toHaveBeenCalled();
  });

  describe('GET /media/:id/raw', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const attachment = { id, mimeType: 'image/png', filename: 'a.png' };
    const stat = { size: 1000, etag: 'abc', lastModified: new Date(0) };
    const get = (path: string) =>
      request(app.getHttpServer() as HttpServer).get(path);

    beforeEach(() => {
      openRaw.mockResolvedValue({ attachment, stat });
      openRawStream.mockImplementation(
        (_a, range?: { start: number; end: number }) =>
          Promise.resolve(
            Readable.from([
              Buffer.alloc(range ? range.end - range.start + 1 : 1000, 1),
            ]),
          ),
      );
    });

    it('serves the file directly with its headers', async () => {
      const response = await get(`/media/${id}/raw`).buffer(true);

      expect(response.status).toBe(200);
      expect(response.headers.location).toBeUndefined();
      expect(response.headers['x-frame-options']).toBeUndefined();
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['content-type']).toContain('image/png');
      expect(response.body).toHaveLength(1000);
    });

    it('serves the same file under /raw/:filename', async () => {
      const response = await get(`/media/${id}/raw/some-name.png`);
      expect(response.status).toBe(200);
      expect(response.headers['content-length']).toBe('1000');
    });

    it('answers a Range request with 206', async () => {
      const response = await get(`/media/${id}/raw`).set('Range', 'bytes=0-99');
      expect(response.status).toBe(206);
      expect(response.headers['content-length']).toBe('100');
      expect(response.headers['content-range']).toBe('bytes 0-99/1000');
      expect(openRawStream).toHaveBeenCalledWith(attachment, {
        start: 0,
        end: 99,
      });
    });

    it('answers 416 without opening the stream', async () => {
      const response = await get(`/media/${id}/raw`).set(
        'Range',
        'bytes=999999999-',
      );
      expect(response.status).toBe(416);
      expect(response.headers['content-range']).toBe('bytes */1000');
      expect(openRawStream).not.toHaveBeenCalled();
    });

    it('answers 304 with an empty body', async () => {
      const response = await get(`/media/${id}/raw`).set(
        'If-None-Match',
        '"abc"',
      );
      expect(response.status).toBe(304);
      expect(response.text ?? '').toBe('');
      expect(openRawStream).not.toHaveBeenCalled();
    });

    it('checks access before honouring If-None-Match', async () => {
      openRaw.mockRejectedValue(new PageAccessForbiddenException());
      const response = await get(`/media/${id}/raw`).set(
        'If-None-Match',
        '"abc"',
      );
      expect(response.status).toBe(403);
      expect(openRawStream).not.toHaveBeenCalled();
    });

    it('answers 502 when the storage is unavailable', async () => {
      openRaw.mockRejectedValue(new StorageUnavailableException());
      const response = await get(`/media/${id}/raw`);
      expect(response.status).toBe(502);
      expect(response.body).toEqual({ error: 'Storage unavailable' });
    });

    it.each([
      [
        'object missing',
        () => new AttachmentNotFoundException(),
        404,
        undefined,
      ],
      [
        'storage unavailable',
        () => new StorageUnavailableException(),
        502,
        { error: 'Storage unavailable' },
      ],
    ])(
      'sets no file headers when opening the stream fails (%s)',
      async (_n, make, status, body) => {
        openRawStream.mockRejectedValue(make());
        const response = await get(`/media/${id}/raw`);
        expect(response.status).toBe(status);
        if (body) expect(response.body).toEqual(body);
        expect(response.headers['content-disposition']).toBeUndefined();
        expect(response.headers['content-range']).toBeUndefined();
        expect(response.headers.etag ?? '').not.toContain('abc');
        expect(response.headers['cache-control'] ?? '').not.toContain(
          'max-age=300',
        );
        expect(response.headers['content-type']).not.toContain('image/png');
      },
    );

    it('destroys the response and logs without secrets when the pipeline fails', async () => {
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      openRawStream.mockResolvedValue(
        new Readable({
          read() {
            this.destroy(
              Object.assign(new Error('secret-token'), { code: 'EBOOM' }),
            );
          },
        }),
      );
      await get(`/media/${id}/raw`).catch(() => undefined);
      expect(warn).toHaveBeenCalledTimes(1);
      const message = String(warn.mock.calls[0][0]);
      expect(message).toContain('EBOOM');
      expect(message).not.toContain('secret-token');
      warn.mockRestore();
    });

    it('does not log a client abort', async () => {
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      openRawStream.mockResolvedValue(
        new Readable({
          read() {
            this.destroy(
              Object.assign(new Error('closed'), {
                code: 'ERR_STREAM_PREMATURE_CLOSE',
              }),
            );
          },
        }),
      );
      await get(`/media/${id}/raw`).catch(() => undefined);
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it('answers HEAD with headers only', async () => {
      const response = await request(app.getHttpServer() as HttpServer).head(
        `/media/${id}/raw`,
      );
      expect(response.status).toBe(200);
      expect(response.headers['content-length']).toBe('1000');
      expect(openRawStream).not.toHaveBeenCalled();
    });
  });
});
