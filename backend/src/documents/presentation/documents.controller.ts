import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UnsupportedMediaTypeException,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AppConfiguration } from '../../config/app.config';
import type { AuthenticatedRequest } from '../../auth/presentation/authenticated-request';
import { JwtAuthGuard } from '../../auth/infrastructure/passport/jwt-auth.guard';
import { createUploadThrottleOptions } from '../../shared/infrastructure/rate-limiting/throttle.config';
import { DeleteDocumentUseCase } from '../application/use-cases/delete-document.use-case';
import { ExportTextUseCase } from '../application/use-cases/export-text.use-case';
import { GetDocumentUseCase } from '../application/use-cases/get-document.use-case';
import { ListDocumentsUseCase } from '../application/use-cases/list-documents.use-case';
import { UpdateClassificationUseCase } from '../application/use-cases/update-classification.use-case';
import { SynchronousDocumentProcessingWorkflow } from '../application/workflows/synchronous-document-processing.workflow';
import { InvalidDocumentCursorError } from '../application/errors/list-documents.errors';
import { DocumentTextNotProcessedError } from '../domain/errors/export-text.errors';
import { DocumentNotFoundError } from '../domain/errors/process-document.errors';
import { DocumentClassificationNotEditableError } from '../domain/errors/update-classification.errors';
import {
  FileTooLargeError,
  InvalidFileTypeError,
} from '../domain/errors/upload-document.errors';
import { DocumentDetailResponseDto } from './dto/document-detail-response.dto';
import { DocumentResponseDto } from './dto/document-response.dto';
import { ListDocumentsQueryDto } from './dto/list-documents-query.dto';
import { ListDocumentsResponseDto } from './dto/list-documents-response.dto';
import { UpdateClassificationDto } from './dto/update-classification.dto';

interface UploadedMultipartFile {
  originalname: string;
  buffer: Buffer;
  size: number;
}

@Controller('api/v1/documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  private readonly documentListConfig: AppConfiguration['documents']['list'];

  constructor(
    private readonly synchronousDocumentProcessing: SynchronousDocumentProcessingWorkflow,
    private readonly deleteDocumentUseCase: DeleteDocumentUseCase,
    private readonly exportTextUseCase: ExportTextUseCase,
    private readonly getDocumentUseCase: GetDocumentUseCase,
    private readonly listDocumentsUseCase: ListDocumentsUseCase,
    private readonly updateClassificationUseCase: UpdateClassificationUseCase,
    configService: ConfigService<AppConfiguration, true>,
  ) {
    this.documentListConfig = configService.getOrThrow('documents', {
      infer: true,
    }).list;
  }

  @Post('upload')
  @Throttle(createUploadThrottleOptions())
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file?: UploadedMultipartFile,
  ): Promise<DocumentResponseDto> {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    try {
      return await this.synchronousDocumentProcessing.execute({
        userId: req.user.userId,
        originalName: file.originalname,
        buffer: file.buffer,
        sizeBytes: file.size,
      });
    } catch (error) {
      if (error instanceof InvalidFileTypeError) {
        throw new UnsupportedMediaTypeException(error.message);
      }

      if (error instanceof FileTooLargeError) {
        throw new PayloadTooLargeException(error.message);
      }

      throw error;
    }
  }

  @Get()
  @UsePipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  )
  async list(
    @Req() req: AuthenticatedRequest,
    @Query() query: ListDocumentsQueryDto,
  ): Promise<ListDocumentsResponseDto> {
    try {
      return await this.listDocumentsUseCase.execute({
        userId: req.user.userId,
        limit: this.resolveListLimit(query.limit),
        cursor: query.cursor,
        search: query.search,
        classification: query.classification,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
      });
    } catch (error) {
      if (error instanceof InvalidDocumentCursorError) {
        throw new BadRequestException(error.message);
      }

      throw error;
    }
  }

  @Patch(':id/classification')
  @UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
  async updateClassification(
    @Req() req: AuthenticatedRequest,
    @Param('id') documentId: string,
    @Body() dto: UpdateClassificationDto,
  ): Promise<DocumentResponseDto> {
    try {
      return await this.updateClassificationUseCase.execute(
        documentId,
        req.user.userId,
        dto.classification,
      );
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        throw new NotFoundException(error.message);
      }

      if (error instanceof DocumentClassificationNotEditableError) {
        throw new ConflictException(error.message);
      }

      throw error;
    }
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteById(
    @Req() req: AuthenticatedRequest,
    @Param('id') documentId: string,
  ): Promise<void> {
    try {
      await this.deleteDocumentUseCase.execute(documentId, req.user.userId);
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        throw new NotFoundException(error.message);
      }

      throw error;
    }
  }

  @Get(':id/text')
  async exportText(
    @Req() req: AuthenticatedRequest,
    @Param('id') documentId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<string> {
    try {
      const exportedText = await this.exportTextUseCase.execute(
        documentId,
        req.user.userId,
      );

      response.attachment(`${exportedText.originalName}.txt`);
      response.type('text/plain');

      return exportedText.text;
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        throw new NotFoundException(error.message);
      }

      if (error instanceof DocumentTextNotProcessedError) {
        throw new ConflictException(error.message);
      }

      throw error;
    }
  }

  @Get(':id')
  async getById(
    @Req() req: AuthenticatedRequest,
    @Param('id') documentId: string,
  ): Promise<DocumentDetailResponseDto> {
    try {
      return await this.getDocumentUseCase.execute(documentId, req.user.userId);
    } catch (error) {
      if (error instanceof DocumentNotFoundError) {
        throw new NotFoundException(error.message);
      }

      throw error;
    }
  }

  private resolveListLimit(limit: number | undefined): number {
    const effectiveLimit = limit ?? this.documentListConfig.defaultLimit;

    if (effectiveLimit > this.documentListConfig.maxLimit) {
      throw new BadRequestException(
        `limit must be less than or equal to ${this.documentListConfig.maxLimit}`,
      );
    }

    return effectiveLimit;
  }
}
