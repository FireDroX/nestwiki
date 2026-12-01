import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { ErrorResponseDto } from '../../common/dto/error-response.dto.js';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter.js';

@Catch()
export class MediaExceptionFilter implements ExceptionFilter {
  catch(exception: Error, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    const resolved = MediaExceptionFilter.resolve(exception);
    if (!resolved) {
      HttpExceptionFilter.respond(exception, response);
      return;
    }
    const body: ErrorResponseDto = { error: resolved.error };
    response.status(resolved.statusCode).json(body);
  }

  private static resolve(
    exception: Error,
  ): { statusCode: number; error: string } | null {
    switch (exception.name) {
      case 'FileTooLargeException':
        return {
          statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
          error: exception.message,
        };
      case 'UnsupportedFileTypeException':
        return {
          statusCode: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
          error: exception.message,
        };
      case 'PageNotFoundException':
      case 'AttachmentNotFoundException':
        return { statusCode: HttpStatus.NOT_FOUND, error: exception.message };
      case 'PageAccessForbiddenException':
      case 'InsufficientPagePermissionException':
      case 'InsufficientPermissionException':
        return { statusCode: HttpStatus.FORBIDDEN, error: exception.message };
      case 'AttachmentInUseException':
        return { statusCode: HttpStatus.CONFLICT, error: exception.message };
      case 'ValidationException':
        return { statusCode: HttpStatus.BAD_REQUEST, error: exception.message };
      case 'StorageUnavailableException':
        return {
          statusCode: HttpStatus.BAD_GATEWAY,
          error: exception.message,
        };
      case 'StorageDeleteFailedException':
        return {
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          error: exception.message,
        };
      default:
        return null;
    }
  }
}
