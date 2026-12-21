import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  InternalServerErrorException,
  Param,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  BPMAuthenticated,
  BPMCurrentMemberId,
} from '../bpm-auth/bpm-auth.decorators';
import {
  BPM_ATTACHMENT_OPTIONS,
  type BPMResolvedAttachmentOptions,
} from './attachment-options';
import {
  ATTACHMENT_UPLOAD_METADATA_HEADER,
  isAttachmentUploadContentType,
  parseAttachmentUploadMetadata,
  type AttachmentUploadMetadataResult,
} from './attachment-upload-metadata';
import {
  toAttachmentUploadResponse,
  type AttachmentUploadResponse,
} from './attachment-upload-response';
import { AttachmentService } from './attachment.service';

/**
 * Paths of the two streaming upload routes under the controller path. The
 * module binds the discard middleware to the same two constants, so a route
 * renamed here cannot silently lose its body cap.
 */
export const ATTACHMENT_UPLOAD_ROUTE = 'upload';
export const ATTACHMENT_SUPPLEMENT_ROUTE = 'supplement';

@Controller('attachments')
export class AttachmentController {
  constructor(
    private readonly attachmentService: AttachmentService,
    @Inject(BPM_ATTACHMENT_OPTIONS)
    private readonly attachmentOptions: BPMResolvedAttachmentOptions,
  ) {}

  @Get(':id/download')
  async downloadAttachment(
    @Param('id') id: string,
    @Query('token') token: string,
    @Query('disposition') disposition: 'attachment' | 'inline' = 'attachment',
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { attachment, buffer } =
      await this.attachmentService.readSignedAttachment({
        disposition,
        id,
        token,
      });

    response.setHeader('Content-Type', attachment.mimeType);
    response.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(attachment.filename)}"`,
    );
    response.setHeader('Content-Length', String(buffer.length));

    return new StreamableFile(buffer);
  }

  /**
   * Streaming twin of the `uploadAttachment` mutation (ADR 31 §1.4). The
   * request itself is handed to the service as the file: nothing here reads
   * the body, and no `@Body()` or pipe may be added to this method.
   *
   * `@BPMAuthenticated()` sits on the method, never on the class — a class
   * level guard would put the signed-URL download behind a login (ADR 31 §4.1).
   */
  @Post(ATTACHMENT_UPLOAD_ROUTE)
  @HttpCode(HttpStatus.CREATED)
  @BPMAuthenticated()
  async uploadAttachmentFile(
    @Req() request: Request,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<AttachmentUploadResponse> {
    this.assertContentType(request);

    const metadata = unwrapMetadata(
      parseAttachmentUploadMetadata(readMetadataHeader(request), 'upload'),
    );

    this.assertBodyUnread(request);
    this.assertDeclaredSize(request, metadata.sizeBytes);

    return toAttachmentUploadResponse(
      await this.attachmentService.uploadAttachmentFromStream(
        metadata,
        request,
        memberId,
      ),
    );
  }

  /** Streaming twin of the `supplementInstanceAttachment` mutation (ADR 31 §1.4). */
  @Post(ATTACHMENT_SUPPLEMENT_ROUTE)
  @HttpCode(HttpStatus.CREATED)
  @BPMAuthenticated()
  async supplementAttachmentFile(
    @Req() request: Request,
    @BPMCurrentMemberId() memberId: string,
  ): Promise<AttachmentUploadResponse> {
    this.assertContentType(request);

    const metadata = unwrapMetadata(
      parseAttachmentUploadMetadata(readMetadataHeader(request), 'supplement'),
    );

    this.assertBodyUnread(request);
    this.assertDeclaredSize(request, metadata.sizeBytes);

    return toAttachmentUploadResponse(
      await this.attachmentService.supplementInstanceAttachmentFromStream(
        metadata,
        request,
        memberId,
      ),
    );
  }

  /** ADR 31 §1.3: anything but `application/octet-stream` is a 415. */
  private assertContentType(request: Request): void {
    if (!isAttachmentUploadContentType(request.headers['content-type'])) {
      throw new UnsupportedMediaTypeException(
        'Content-Type must be application/octet-stream',
      );
    }
  }

  /**
   * ADR 31 §1.4 step 3. A body parser mounted on this path has already taken
   * the file; streaming it from there is impossible, and answering 400 would
   * blame the client for the host's wiring.
   */
  private assertBodyUnread(request: Request): void {
    if (request.readableEnded || hasParsedBody(request.body)) {
      throw new InternalServerErrorException(
        'The request body was already read: no body parser may be mounted on the attachment upload routes',
      );
    }
  }

  /**
   * ADR 31 §1.4 step 4. The service refuses an over-limit `sizeBytes` too;
   * doing it here keeps the 413-before-400 order against `Content-Length`.
   */
  private assertDeclaredSize(request: Request, sizeBytes: number): void {
    if (sizeBytes > this.attachmentOptions.uploadMaxBytes) {
      throw new PayloadTooLargeException(
        `Attachment is larger than the upload limit of ${this.attachmentOptions.uploadMaxBytes} bytes`,
      );
    }

    const contentLength = request.headers['content-length'];

    if (contentLength !== undefined && Number(contentLength) !== sizeBytes) {
      throw new BadRequestException(
        'Content-Length does not match the declared sizeBytes',
      );
    }
  }
}

function readMetadataHeader(
  request: Request,
): string | readonly string[] | undefined {
  return request.headers[ATTACHMENT_UPLOAD_METADATA_HEADER.toLowerCase()];
}

function unwrapMetadata<TMetadata>(
  result: AttachmentUploadMetadataResult<TMetadata>,
): TMetadata {
  if (!result.ok) {
    throw new BadRequestException(result.message);
  }

  return result.metadata;
}

function hasParsedBody(body: unknown): boolean {
  if (Buffer.isBuffer(body)) {
    return true;
  }

  if (typeof body === 'string') {
    return body.length > 0;
  }

  return (
    typeof body === 'object' && body !== null && Object.keys(body).length > 0
  );
}
