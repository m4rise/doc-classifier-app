import { Injectable } from '@nestjs/common';
import { DocumentStatus, Prisma } from '../../../generated/prisma';
import { PrismaService } from '../../../shared/infrastructure/database/prisma.service';
import type { DocumentClassification } from '../../domain/document-classification';
import {
  CompletedProcessingResult,
  DocumentDetail,
  CreatePendingDocumentInput,
  DocumentDetails,
  DocumentRepository,
  ListDocumentsRepositoryInput,
  ListDocumentsRepositoryResult,
  ProcessingDocument,
  SoftDeletedDocument,
  UploadedDocument,
} from '../../application/ports/document.repository.port';
import {
  documentDetailSelection,
  documentDetailsSelection,
  documentListItemSelection,
  mapDocumentDetail,
  mapDocumentDetails,
  mapDocumentListItem,
} from './prisma-document.mapper';

@Injectable()
export class PrismaDocumentRepository extends DocumentRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async createPending(
    input: CreatePendingDocumentInput,
  ): Promise<UploadedDocument> {
    const document = await this.prisma.document.create({
      data: {
        userId: input.userId,
        originalName: input.originalName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storageKey: input.storageKey,
        status: DocumentStatus.PENDING,
      },
      select: {
        id: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
      },
    });

    return {
      id: document.id,
      status: 'PENDING',
      originalName: document.originalName,
      mimeType: document.mimeType,
      sizeBytes: document.sizeBytes,
    };
  }

  beginProcessing(documentId: string): Promise<ProcessingDocument | null> {
    return this.prisma.$transaction(async (transaction) => {
      const transition = await transaction.document.updateMany({
        where: {
          id: documentId,
          status: DocumentStatus.PENDING,
          deletedAt: null,
        },
        data: { status: DocumentStatus.PROCESSING },
      });

      if (transition.count !== 1) {
        return null;
      }

      return transaction.document.findUniqueOrThrow({
        where: { id: documentId },
        select: {
          id: true,
          storageKey: true,
          mimeType: true,
        },
      });
    });
  }

  completeProcessing(
    documentId: string,
    result: CompletedProcessingResult,
  ): Promise<DocumentDetails> {
    return this.prisma.$transaction(async (transaction) => {
      const transition = await transaction.document.updateMany({
        where: {
          id: documentId,
          status: DocumentStatus.PROCESSING,
          deletedAt: null,
        },
        data: { status: DocumentStatus.DONE },
      });

      if (transition.count !== 1) {
        throw new Error('Document is not in PROCESSING status');
      }

      await transaction.processingResult.create({
        data: {
          documentId,
          ...result,
          errorMessage: null,
        },
      });

      const document = await transaction.document.findUniqueOrThrow({
        where: { id: documentId },
        select: documentDetailsSelection,
      });

      return mapDocumentDetails(document);
    });
  }

  failProcessing(
    documentId: string,
    errorMessage: string,
  ): Promise<DocumentDetails> {
    return this.prisma.$transaction(async (transaction) => {
      const transition = await transaction.document.updateMany({
        where: {
          id: documentId,
          status: DocumentStatus.PROCESSING,
          deletedAt: null,
        },
        data: { status: DocumentStatus.FAILED },
      });

      if (transition.count !== 1) {
        throw new Error('Document is not in PROCESSING status');
      }

      await transaction.processingResult.create({
        data: {
          documentId,
          extractedText: null,
          classification: null,
          summary: null,
          confidenceScore: null,
          language: null,
          needsReview: false,
          errorMessage,
        },
      });

      const document = await transaction.document.findUniqueOrThrow({
        where: { id: documentId },
        select: documentDetailsSelection,
      });

      return mapDocumentDetails(document);
    });
  }

  async findByIdForUser(
    documentId: string,
    userId: string,
  ): Promise<DocumentDetail | null> {
    const document = await this.prisma.document.findFirst({
      where: {
        id: documentId,
        userId,
        deletedAt: null,
      },
      select: documentDetailSelection,
    });

    return document ? mapDocumentDetail(document) : null;
  }

  updateClassificationForUser(
    documentId: string,
    userId: string,
    classification: DocumentClassification,
  ): Promise<DocumentDetails | null> {
    return this.prisma.$transaction(async (transaction) => {
      const update = await transaction.processingResult.updateMany({
        where: {
          documentId,
          document: {
            userId,
            status: DocumentStatus.DONE,
            deletedAt: null,
          },
        },
        data: { classification },
      });

      if (update.count !== 1) {
        return null;
      }

      const document = await transaction.document.findFirstOrThrow({
        where: {
          id: documentId,
          userId,
          status: DocumentStatus.DONE,
          deletedAt: null,
        },
        select: documentDetailsSelection,
      });

      return mapDocumentDetails(document);
    });
  }

  softDeleteForUser(
    documentId: string,
    userId: string,
  ): Promise<SoftDeletedDocument | null> {
    return this.prisma.$transaction(async (transaction) => {
      const transition = await transaction.document.updateMany({
        where: {
          id: documentId,
          userId,
          deletedAt: null,
        },
        data: { deletedAt: new Date() },
      });

      if (transition.count !== 1) {
        return null;
      }

      return transaction.document.findUniqueOrThrow({
        where: { id: documentId },
        select: {
          id: true,
          storageKey: true,
        },
      });
    });
  }

  async hardDelete(documentId: string, userId: string): Promise<void> {
    const deletion = await this.prisma.document.deleteMany({
      where: {
        id: documentId,
        userId,
        deletedAt: { not: null },
      },
    });

    if (deletion.count !== 1) {
      throw new Error(
        'Owned soft-deleted document could not be physically deleted',
      );
    }
  }

  listForUser(
    input: ListDocumentsRepositoryInput,
  ): Promise<ListDocumentsRepositoryResult | null> {
    return this.prisma.$transaction(
      async (transaction) => {
        const where = buildListWhere(input);
        const activeCursor = input.cursor;

        if (activeCursor && !cursorMatchesListInput(activeCursor, input)) {
          return null;
        }

        const cursor = activeCursor
          ? buildListCursor(input, activeCursor)
          : undefined;

        if (activeCursor) {
          const cursorDocument = await transaction.document.findFirst({
            where: {
              AND: [
                where,
                {
                  id: activeCursor.id,
                  createdAt: activeCursor.createdAt,
                },
              ],
            },
            select: {
              id: true,
              createdAt: true,
              processingResult: {
                select: {
                  classification: true,
                  confidenceScore: true,
                },
              },
            },
          });

          if (
            !cursorDocument ||
            !cursorMatchesActiveSort(activeCursor, cursorDocument)
          ) {
            return null;
          }
        }

        const documents = await transaction.document.findMany({
          where,
          orderBy: buildListOrderBy(input.sortBy, input.sortOrder),
          take: input.limit + 1,
          cursor,
          skip: cursor ? 1 : undefined,
          select: documentListItemSelection,
        });
        const total = await transaction.document.count({
          where,
        });

        return {
          documents: documents.map(mapDocumentListItem),
          total,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}

function buildListWhere(
  input: ListDocumentsRepositoryInput,
): Prisma.DocumentWhereInput {
  const and: Prisma.DocumentWhereInput[] = [
    { userId: input.userId, deletedAt: null },
  ];

  if (input.search) {
    and.push({
      OR: [
        {
          originalName: {
            contains: input.search,
            mode: 'insensitive',
          },
        },
        {
          processingResult: {
            is: {
              extractedText: {
                contains: input.search,
                mode: 'insensitive',
              },
            },
          },
        },
      ],
    });
  }

  if (input.classification) {
    and.push({
      processingResult: {
        is: {
          classification: input.classification,
        },
      },
    });
  }

  return { AND: and };
}

function buildListOrderBy(
  sortBy: ListDocumentsRepositoryInput['sortBy'],
  sortOrder: ListDocumentsRepositoryInput['sortOrder'],
): Prisma.DocumentOrderByWithRelationInput[] {
  if (sortBy === 'classification') {
    return [
      {
        processingResult: {
          classification: { sort: sortOrder, nulls: 'last' },
        },
      },
      { id: sortOrder },
    ];
  }

  if (sortBy === 'confidenceScore') {
    return [
      {
        processingResult: {
          confidenceScore: { sort: sortOrder, nulls: 'last' },
        },
      },
      { id: sortOrder },
    ];
  }

  return [{ createdAt: sortOrder }, { id: sortOrder }];
}

function buildListCursor(
  input: ListDocumentsRepositoryInput,
  cursor: NonNullable<ListDocumentsRepositoryInput['cursor']>,
): Prisma.DocumentWhereUniqueInput {
  if (input.sortBy === 'createdAt') {
    return {
      userId_createdAt_id: {
        userId: input.userId,
        createdAt: cursor.createdAt,
        id: cursor.id,
      },
    };
  }

  return { id: cursor.id };
}

function cursorMatchesActiveSort(
  cursor: NonNullable<ListDocumentsRepositoryInput['cursor']>,
  document: {
    createdAt: Date;
    processingResult: {
      classification: string | null;
      confidenceScore: number | null;
    } | null;
  },
): boolean {
  if (document.createdAt.getTime() !== cursor.createdAt.getTime()) {
    return false;
  }

  if (!('sortBy' in cursor) || cursor.sortBy === 'createdAt') {
    return true;
  }

  const sortValue = document.processingResult?.[cursor.sortBy] ?? null;

  return sortValue === cursor.sortValue;
}

function cursorMatchesListInput(
  cursor: NonNullable<ListDocumentsRepositoryInput['cursor']>,
  input: ListDocumentsRepositoryInput,
): boolean {
  const cursorSortBy = 'sortBy' in cursor ? cursor.sortBy : 'createdAt';
  const cursorSortOrder = 'sortOrder' in cursor ? cursor.sortOrder : 'desc';
  const cursorSearch = 'search' in cursor ? cursor.search : undefined;
  const cursorClassification =
    'classification' in cursor ? cursor.classification : undefined;

  return (
    cursorSortBy === input.sortBy &&
    cursorSortOrder === input.sortOrder &&
    cursorSearch === input.search &&
    cursorClassification === input.classification
  );
}
