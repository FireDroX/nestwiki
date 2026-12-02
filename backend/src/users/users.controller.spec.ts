import { Readable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvatarNotFoundException } from '../common/exceptions/users/avatar-not-found.exception.js';
import { StorageUnavailableException } from '../common/exceptions/storage/storage-unavailable.exception.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { AVATAR_MAX_SIZE_BYTES } from '../common/variables.global.js';
import { UsersService } from './services/users.service.js';
import { UsersController } from './users.controller.js';

type HttpServer = Parameters<typeof request>[0];

describe('UsersController', () => {
  let app: INestApplication;
  const uploadAvatar = vi.fn();
  const openAvatar = vi.fn();
  const openAvatarStream = vi.fn();

  beforeEach(async () => {
    uploadAvatar.mockReset();
    openAvatar.mockReset();
    openAvatarStream.mockReset();
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
    })
      .useMocker((token) => {
        if (token === UsersService) {
          return { uploadAvatar, openAvatar, openAvatarStream };
        }
        if (token === ConfigService) {
          return { get: () => 'http://localhost:5173' };
        }
        return {};
      })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('refuses an avatar over the size limit before it reaches the service', async () => {
    const response = await request(app.getHttpServer() as HttpServer)
      .post('/users/me/avatar')
      .attach('file', Buffer.alloc(AVATAR_MAX_SIZE_BYTES + 1), 'big.png');

    expect(response.status).toBe(413);
    expect(uploadAvatar).not.toHaveBeenCalled();
  });

  describe('GET /users/:id/avatar', () => {
    const get = () =>
      request(app.getHttpServer() as HttpServer).get('/users/user-1/avatar');

    beforeEach(() => {
      openAvatar.mockResolvedValue({
        stat: { size: 4, etag: 'abc', lastModified: new Date(0) },
        mimeType: 'image/png',
        filename: 'avatar.png',
        extension: 'png',
      });
      openAvatarStream.mockImplementation(() =>
        Promise.resolve(Readable.from([Buffer.from([1, 2, 3, 4])])),
      );
    });

    it('streams the image with security headers and no redirect', async () => {
      const response = await get().buffer(true);

      expect(response.status).toBe(200);
      expect(response.headers.location).toBeUndefined();
      expect(response.headers['content-type']).toContain('image/png');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['content-security-policy']).toContain(
        "default-src 'none'",
      );
      expect(response.headers['cross-origin-resource-policy']).toBe(
        'same-site',
      );
      expect(response.headers.etag).toBe('"abc"');
      expect(response.body).toHaveLength(4);
      expect(JSON.stringify(response.headers)).not.toContain('X-Amz-');
    });

    it('answers 304 without opening the stream when the ETag matches', async () => {
      const response = await get().set('If-None-Match', '"abc"');

      expect(response.status).toBe(304);
      expect(openAvatarStream).not.toHaveBeenCalled();
    });

    it('answers 404 when the user has no avatar', async () => {
      openAvatar.mockRejectedValue(new AvatarNotFoundException());

      const response = await get();

      expect(response.status).toBe(404);
    });

    it('answers 502 when the storage is unavailable on openAvatar', async () => {
      openAvatar.mockRejectedValue(new StorageUnavailableException());

      const response = await get();

      expect(response.status).toBe(502);
      expect(response.body).toHaveProperty('error');
    });

    it('answers 502 when the storage is unavailable on openAvatarStream', async () => {
      openAvatarStream.mockRejectedValue(new StorageUnavailableException());

      const response = await get();

      expect(response.status).toBe(502);
      expect(response.body).toHaveProperty('error');
    });

    it('answers 404 when the avatar object disappears before it is streamed', async () => {
      openAvatarStream.mockRejectedValue(new AvatarNotFoundException());

      const response = await get();

      expect(response.status).toBe(404);
    });
  });
});
