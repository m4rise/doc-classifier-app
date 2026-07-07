import { z } from 'zod';
import { isUuid } from '../../domain/validation/uuid';
import { InvalidDocumentCursorError } from '../errors/list-documents.errors';
import type {
  DocumentListCursor,
  DocumentListCursorContext,
  DocumentListItem,
  DocumentListSort,
} from '../ports/document.repository.port';
import { DocumentClassification } from '../../domain/document-classification';

type DocumentListCursorSource = Pick<DocumentListItem, 'id' | 'createdAt'> &
  Partial<Pick<DocumentListItem, 'classification' | 'confidenceScore'>>;

type DocumentListCursorOptions = DocumentListSort & DocumentListCursorContext;

const baseSerializedDocumentCursorSchema = z
  .object({
    id: z.string().refine(isUuid),
    createdAt: z.string().refine(isCanonicalIsoDate),
  })
  .strict();

const cursorContextSchema = {
  search: z.string().min(1).optional(),
  classification: z.nativeEnum(DocumentClassification).optional(),
};

const createdAtSerializedDocumentCursorSchema =
  baseSerializedDocumentCursorSchema
    .extend({
      sortBy: z.literal('createdAt'),
      sortOrder: z.enum(['asc', 'desc']),
      ...cursorContextSchema,
    })
    .strict();

const classificationSerializedDocumentCursorSchema =
  baseSerializedDocumentCursorSchema
    .extend({
      sortBy: z.literal('classification'),
      sortOrder: z.enum(['asc', 'desc']),
      sortValue: z.union([z.string(), z.null()]),
      ...cursorContextSchema,
    })
    .strict();

const confidenceScoreSerializedDocumentCursorSchema =
  baseSerializedDocumentCursorSchema
    .extend({
      sortBy: z.literal('confidenceScore'),
      sortOrder: z.enum(['asc', 'desc']),
      sortValue: z.union([z.number(), z.null()]),
      ...cursorContextSchema,
    })
    .strict();

const serializedDocumentCursorSchema = z.union([
  baseSerializedDocumentCursorSchema,
  createdAtSerializedDocumentCursorSchema,
  classificationSerializedDocumentCursorSchema,
  confidenceScoreSerializedDocumentCursorSchema,
]);

export function encodeDocumentListCursor(
  cursor: DocumentListCursorSource,
  options?: DocumentListCursorOptions,
): string {
  const payload = {
    id: cursor.id,
    createdAt: cursor.createdAt.toISOString(),
    ...(options && hasExplicitCursorContext(options)
      ? buildExplicitCursorPayload(cursor, options)
      : {}),
  };

  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
}

export function decodeDocumentListCursor(cursor: string): DocumentListCursor {
  try {
    const decoded = Buffer.from(cursor, 'base64');

    if (decoded.toString('base64') !== cursor) {
      throw new InvalidDocumentCursorError();
    }

    const payload: unknown = JSON.parse(decoded.toString('utf8'));
    const parsed = serializedDocumentCursorSchema.parse(payload);

    return {
      id: parsed.id,
      createdAt: new Date(parsed.createdAt),
      ...('sortBy' in parsed
        ? {
            sortBy: parsed.sortBy,
            sortOrder: parsed.sortOrder,
            ...('sortValue' in parsed ? { sortValue: parsed.sortValue } : {}),
            ...('search' in parsed ? { search: parsed.search } : {}),
            ...('classification' in parsed
              ? { classification: parsed.classification }
              : {}),
          }
        : {}),
    };
  } catch {
    throw new InvalidDocumentCursorError();
  }
}

function isCanonicalIsoDate(value: string): boolean {
  const date = new Date(value);

  return !Number.isNaN(date.getTime()) && date.toISOString() === value;
}

function hasExplicitCursorContext(options: DocumentListCursorOptions): boolean {
  return (
    options.sortBy !== 'createdAt' ||
    options.sortOrder !== 'desc' ||
    options.search !== undefined ||
    options.classification !== undefined
  );
}

function buildExplicitCursorPayload(
  cursor: DocumentListCursorSource,
  options: DocumentListCursorOptions,
) {
  const base = {
    sortBy: options.sortBy,
    sortOrder: options.sortOrder,
    ...(options.search !== undefined ? { search: options.search } : {}),
    ...(options.classification !== undefined
      ? { classification: options.classification }
      : {}),
  };

  if (options.sortBy === 'createdAt') {
    return base;
  }

  if (!Object.prototype.hasOwnProperty.call(cursor, options.sortBy)) {
    throw new Error('Cannot encode a document list cursor without sort value');
  }

  return {
    ...base,
    sortValue: cursor[options.sortBy] ?? null,
  };
}
