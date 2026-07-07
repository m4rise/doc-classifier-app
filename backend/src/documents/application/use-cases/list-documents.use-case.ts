import { InvalidDocumentCursorError } from '../errors/list-documents.errors';
import {
  decodeDocumentListCursor,
  encodeDocumentListCursor,
} from '../pagination/document-list-cursor.codec';
import {
  DocumentListItem,
  DocumentListSortBy,
  DocumentListSortOrder,
  DocumentRepository,
} from '../ports/document.repository.port';
import type { DocumentClassification } from '../../domain/document-classification';

interface ListDocumentsInput {
  userId: string;
  limit: number;
  cursor?: string;
  search?: string;
  classification?: DocumentClassification;
  sortBy?: DocumentListSortBy;
  sortOrder?: DocumentListSortOrder;
}

interface ListDocumentsResult {
  data: DocumentListItem[];
  nextCursor: string | null;
  total: number;
}

export class ListDocumentsUseCase {
  constructor(private readonly documentRepository: DocumentRepository) {}

  async execute(input: ListDocumentsInput): Promise<ListDocumentsResult> {
    const sortBy = input.sortBy ?? 'createdAt';
    const sortOrder = input.sortOrder ?? 'desc';
    const cursor = input.cursor
      ? decodeDocumentListCursor(input.cursor)
      : undefined;

    this.assertCursorMatchesRequest(cursor, {
      sortBy,
      sortOrder,
      search: input.search,
      classification: input.classification,
    });

    const result = await this.documentRepository.listForUser({
      userId: input.userId,
      limit: input.limit,
      cursor,
      search: input.search,
      classification: input.classification,
      sortBy,
      sortOrder,
    });

    if (!result) {
      throw new InvalidDocumentCursorError();
    }

    const hasNextPage = result.documents.length > input.limit;
    const data = result.documents.slice(0, input.limit);
    const lastDocument = data.at(-1);

    return {
      data,
      nextCursor:
        hasNextPage && lastDocument
          ? encodeDocumentListCursor(lastDocument, {
              sortBy,
              sortOrder,
              search: input.search,
              classification: input.classification,
            })
          : null,
      total: result.total,
    };
  }

  private assertCursorMatchesRequest(
    cursor: ReturnType<typeof decodeDocumentListCursor> | undefined,
    request: {
      sortBy: DocumentListSortBy;
      sortOrder: DocumentListSortOrder;
      search?: string;
      classification?: DocumentClassification;
    },
  ): void {
    if (!cursor) {
      return;
    }

    const cursorSortBy = 'sortBy' in cursor ? cursor.sortBy : 'createdAt';
    const cursorSortOrder = 'sortOrder' in cursor ? cursor.sortOrder : 'desc';

    if (
      cursorSortBy !== request.sortBy ||
      cursorSortOrder !== request.sortOrder
    ) {
      throw new InvalidDocumentCursorError();
    }

    const cursorSearch = 'search' in cursor ? cursor.search : undefined;
    const cursorClassification =
      'classification' in cursor ? cursor.classification : undefined;

    if (
      cursorSearch !== request.search ||
      cursorClassification !== request.classification
    ) {
      throw new InvalidDocumentCursorError();
    }
  }
}
