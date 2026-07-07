import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import type {
  DocumentListSortBy,
  DocumentListSortOrder,
} from '../../application/ports/document.repository.port';
import { DocumentClassification } from '../../domain/document-classification';

const documentListSortByValues = [
  'createdAt',
  'classification',
  'confidenceScore',
] as const;

const documentListSortOrderValues = ['asc', 'desc'] as const;

export class ListDocumentsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  cursor?: string;

  @IsOptional()
  @Transform(({ value }) => trimStringQueryValue(value))
  @IsString()
  @IsNotEmpty()
  search?: string;

  @IsOptional()
  @Transform(({ value }) => normalizeClassificationQueryValue(value))
  @IsEnum(DocumentClassification)
  classification?: DocumentClassification;

  @IsOptional()
  @IsIn(documentListSortByValues)
  sortBy?: DocumentListSortBy;

  @IsOptional()
  @IsIn(documentListSortOrderValues)
  sortOrder?: DocumentListSortOrder;
}

function normalizeClassificationQueryValue(value: unknown): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

function trimStringQueryValue(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}
