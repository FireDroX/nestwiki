import { ResponseDto } from '../../common/dto/response.dto.js';
import { mediaRawUrl } from '../../common/utils/media-raw-url.util.js';
import { AttachmentResponseDto } from '../dto/out/attachment-response.dto.js';
import { MediaLibraryResponseDto } from '../dto/out/media-library-response.dto.js';
import { MediaUrlResponseDto } from '../dto/out/media-url-response.dto.js';
import { Attachment } from '../entities/attachment.entity.js';

export class AttachmentMapper {
  static toAttachmentResponseDto(
    attachment: Attachment,
    baseUrl: string,
  ): AttachmentResponseDto {
    return {
      id: attachment.id,
      url: mediaRawUrl(baseUrl, attachment),
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      size: attachment.size,
      pageId: attachment.pageId,
    };
  }

  static toResponse(
    attachment: Attachment,
    baseUrl: string,
  ): ResponseDto<AttachmentResponseDto> {
    return new ResponseDto(
      AttachmentMapper.toAttachmentResponseDto(attachment, baseUrl),
    );
  }

  static toListResponse(
    attachments: Attachment[],
    baseUrl: string,
  ): ResponseDto<AttachmentResponseDto[]> {
    return new ResponseDto(
      attachments.map((attachment) =>
        AttachmentMapper.toAttachmentResponseDto(attachment, baseUrl),
      ),
    );
  }

  static toLibraryResponse(
    attachments: Attachment[],
    total: number,
    baseUrl: string,
  ): ResponseDto<MediaLibraryResponseDto> {
    return new ResponseDto({
      items: attachments.map((attachment) =>
        AttachmentMapper.toAttachmentResponseDto(attachment, baseUrl),
      ),
      total,
    });
  }

  static toUrlResponse(
    attachment: Attachment,
    baseUrl: string,
  ): ResponseDto<MediaUrlResponseDto> {
    return new ResponseDto({
      url: mediaRawUrl(baseUrl, attachment),
      expiresIn: null,
    });
  }
}
