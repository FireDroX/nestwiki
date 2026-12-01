import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseFilters,
  Logger,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { pipeline } from 'node:stream/promises';
import type { Request, Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RequirePermission } from '../common/decorators/require-permission.decorator.js';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import {
  planStoredFileResponse,
  resolveFrameAncestors,
} from '../common/http/stored-file.response.js';
import { ResponseDto } from '../common/dto/response.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { AnonymousFallbackJwtAuthGuard } from '../common/guards/anonymous-fallback-jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import type { AuthenticatedUser } from '../common/strategies/jwt.strategy.js';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  INLINE_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_ATTACHMENT_SIZE_MB,
  MEDIA_RAW_CACHE_MAX_AGE_SECONDS,
} from '../common/variables.global.js';
import { ListMediaDto } from './dto/in/list-media.dto.js';
import { UploadMediaDto } from './dto/in/upload-media.dto.js';
import { AttachmentResponseDto } from './dto/out/attachment-response.dto.js';
import { MediaLibraryResponseDto } from './dto/out/media-library-response.dto.js';
import { PresignedUrlResponseDto } from './dto/out/presigned-url-response.dto.js';
import { MediaExceptionFilter } from './filter/media-exception.filter.js';
import { AttachmentMapper } from './mapper/attachment.mapper.js';
import { MediaService, UploadedMediaFile } from './services/media.service.js';

@ApiTags('Media')
@Controller('media')
@UseFilters(MediaExceptionFilter)
export class MediaController {
  private readonly logger = new Logger(MediaController.name);

  constructor(
    private readonly mediaService: MediaService,
    private readonly configService: ConfigService,
  ) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('media.upload')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_ATTACHMENT_SIZE_BYTES, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Uploader un fichier vers Minio' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        pageId: { type: 'string', nullable: true },
      },
    },
  })
  @ApiCreatedResponse({ description: 'Fichier uploadé avec succès.' })
  @ApiBadRequestResponse({
    description: 'Aucun fichier fourni ou pageId invalide.',
    type: ErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Authentification requise.',
    type: ErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Rôle insuffisant (editor ou admin requis).',
    type: ErrorResponseDto,
  })
  @ApiPayloadTooLargeResponse({
    description: `Fichier de plus de ${MAX_ATTACHMENT_SIZE_MB} Mo.`,
    type: ErrorResponseDto,
  })
  @ApiUnsupportedMediaTypeResponse({
    description: 'Type de fichier non autorisé.',
    type: ErrorResponseDto,
  })
  async upload(
    @UploadedFile() file: UploadedMediaFile | undefined,
    @Body() dto: UploadMediaDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ResponseDto<AttachmentResponseDto>> {
    const { attachment, url } = await this.mediaService.uploadFile(
      file,
      dto,
      user.id,
    );
    return AttachmentMapper.toResponse(attachment, url);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      "Lister les médias d'une page, ou parcourir la médiathèque globale",
    description:
      'Avec pageId : médias de cette page (inchangé). Sans pageId : médiathèque globale filtrable (search/type) et paginée (page/limit), visibilité selon le rôle de l’utilisateur.',
  })
  @ApiBody({ type: ListMediaDto })
  @ApiOkResponse({ description: 'Liste des médias.' })
  @ApiUnauthorizedResponse({
    description:
      'Authentification requise pour la médiathèque globale (sans pageId).',
    type: ErrorResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'pageId invalide.',
    type: ErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Page privée, accès non autorisé.',
    type: ErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: "La page n'existe pas.",
    type: ErrorResponseDto,
  })
  async list(
    @Body() dto: ListMediaDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<
    ResponseDto<AttachmentResponseDto[]> | ResponseDto<MediaLibraryResponseDto>
  > {
    if (dto.pageId) {
      const results = await this.mediaService.findAllByPage(dto.pageId, user);
      return AttachmentMapper.toListResponse(results);
    }

    const { items, total } = await this.mediaService.findLibrary(dto, user);
    return AttachmentMapper.toLibraryResponse(items, total);
  }

  @Get(':id/url')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Obtenir une URL présignée pour un média' })
  @ApiOkResponse({ description: 'URL présignée générée.' })
  @ApiBadRequestResponse({
    description: "L'id n'est pas un UUID valide.",
    type: ErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Page privée, accès non autorisé.',
    type: ErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: "Le média n'existe pas.",
    type: ErrorResponseDto,
  })
  async getUrl(
    @Param('id') id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<ResponseDto<PresignedUrlResponseDto>> {
    const { url, expiresIn } = await this.mediaService.getPresignedUrl(
      id,
      user,
    );
    return AttachmentMapper.toPresignedUrlResponse(url, expiresIn);
  }

  @Get([':id/raw', ':id/raw/:filename'])
  @UseGuards(AnonymousFallbackJwtAuthGuard)
  @ApiOperation({
    summary: 'Servir le fichier directement, sans redirection',
    description:
      'URL stable à référencer depuis le contenu Markdown des pages : le backend lit le stockage et renvoie le fichier (Range, ETag, 304). Le segment filename est ignoré, il sert seulement aux clients qui lisent l’extension dans l’URL.',
  })
  @ApiParam({ name: 'id', description: "Identifiant de l'attachment" })
  @ApiOkResponse({ description: 'Le fichier.' })
  @ApiResponse({ status: 206, description: 'Extrait demandé via Range.' })
  @ApiResponse({
    status: 304,
    description: 'Fichier inchangé (If-None-Match).',
  })
  @ApiBadRequestResponse({
    description: "L'id n'est pas un UUID valide.",
    type: ErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Page privée, accès non autorisé.',
    type: ErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: "Le média n'existe pas.",
    type: ErrorResponseDto,
  })
  @ApiResponse({ status: 416, description: 'Plage demandée hors du fichier.' })
  @ApiResponse({
    status: 502,
    description: 'Stockage indisponible.',
    type: ErrorResponseDto,
  })
  async getRaw(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<void> {
    const { attachment, stat } = await this.mediaService.openRaw(id, user);

    const plan = planStoredFileResponse({
      requestHeaders: {
        range: req.get('range'),
        ifNoneMatch: req.get('if-none-match'),
        ifRange: req.get('if-range'),
      },
      file: {
        size: stat.size,
        etag: stat.etag,
        lastModified: stat.lastModified,
        mimeType: attachment.mimeType,
        filename: attachment.filename,
      },
      allowedMimeTypes: ALLOWED_ATTACHMENT_MIME_TYPES,
      inlineMimeTypes: INLINE_ATTACHMENT_MIME_TYPES,
      cacheMaxAgeSeconds: MEDIA_RAW_CACHE_MAX_AGE_SECONDS,
      frameAncestors: resolveFrameAncestors(
        this.configService.get<string>('FRONTEND_URL'),
      ),
    });

    const headOnly =
      plan.status === 304 || plan.status === 416 || req.method === 'HEAD';
    const source = headOnly
      ? null
      : await this.mediaService.openRawStream(attachment, plan.range);

    res.removeHeader('X-Frame-Options');
    res.status(plan.status).set(plan.headers);

    if (!source) {
      res.end();
      return;
    }

    try {
      await pipeline(source, res);
    } catch (error) {
      const { code, name } = error as { code?: string; name?: string };
      if (code !== 'ERR_STREAM_PREMATURE_CLOSE') {
        this.logger.warn(
          `Raw media stream failed for attachment ${attachment.id}: ${code ?? name ?? 'unknown'}`,
        );
      }
      res.destroy();
    }
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('media.delete')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un média' })
  @ApiParam({ name: 'id', description: "Identifiant de l'attachment" })
  @ApiNoContentResponse({ description: 'Média supprimé.' })
  @ApiBadRequestResponse({
    description: "L'id n'est pas un UUID valide.",
    type: ErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Authentification requise.',
    type: ErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Rôle insuffisant (editor ou admin requis).',
    type: ErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: "Le média n'existe pas.",
    type: ErrorResponseDto,
  })
  @ApiConflictResponse({
    description: "Le média est encore référencé par d'autres pages.",
    type: ErrorResponseDto,
  })
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.mediaService.deleteAttachment(id, user);
  }
}
