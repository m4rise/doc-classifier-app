import type { DocumentAnalysisResult } from './document-analyzer.port';
import type { DocumentClassification } from '../../domain/document-classification';

export interface CreatePendingDocumentInput {
  userId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

export interface UploadedDocument {
  id: string;
  status: 'PENDING';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export type DocumentStatus = 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';

export interface ProcessingDocument {
  id: string;
  storageKey: string;
  mimeType: string;
}

export interface SoftDeletedDocument {
  id: string;
  storageKey: string;
}

export interface CompletedProcessingResult extends DocumentAnalysisResult {
  needsReview: boolean;
}

export interface DocumentDetails {
  id: string;
  status: DocumentStatus;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string | null;
  classification: string | null;
  summary: string | null;
  confidenceScore: number | null;
  language: string | null;
  needsReview: boolean;
  errorMessage: string | null;
}

export interface DocumentDetail extends DocumentDetails {
  storageKey: string;
  createdAt: Date;
  updatedAt: Date;
  processedAt: Date | null;
}

export interface DocumentDetailResult extends Omit<
  DocumentDetail,
  'storageKey'
> {
  downloadUrl: string;
}

export interface LegacyDocumentListCursor {
  id: string;
  createdAt: Date;
}

export type DocumentListSortBy =
  | 'createdAt'
  | 'classification'
  | 'confidenceScore';

export type DocumentListSortOrder = 'asc' | 'desc';

export interface DocumentListSort {
  sortBy: DocumentListSortBy;
  sortOrder: DocumentListSortOrder;
}

export interface DocumentListCursorContext {
  search?: string;
  classification?: DocumentClassification;
}

export interface CreatedAtDocumentListCursor
  extends LegacyDocumentListCursor, DocumentListCursorContext {
  sortBy: 'createdAt';
  sortOrder: DocumentListSortOrder;
}

export interface SortedDocumentListCursor
  extends LegacyDocumentListCursor, DocumentListCursorContext {
  sortBy: Exclude<DocumentListSortBy, 'createdAt'>;
  sortOrder: DocumentListSortOrder;
  sortValue: string | number | null;
}

export type DocumentListCursor =
  | LegacyDocumentListCursor
  | CreatedAtDocumentListCursor
  | SortedDocumentListCursor;

export interface DocumentListItem {
  id: string;
  status: DocumentStatus;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  classification: string | null;
  confidenceScore: number | null;
  needsReview: boolean;
  createdAt: Date;
}

export interface ListDocumentsRepositoryInput {
  userId: string;
  limit: number;
  cursor?: DocumentListCursor;
  search?: string;
  classification?: DocumentClassification;
  sortBy: DocumentListSortBy;
  sortOrder: DocumentListSortOrder;
}

export interface ListDocumentsRepositoryResult {
  documents: DocumentListItem[];
  total: number;
}

export abstract class DocumentRepository {
  abstract createPending(
    input: CreatePendingDocumentInput,
  ): Promise<UploadedDocument>;

  abstract beginProcessing(
    documentId: string,
  ): Promise<ProcessingDocument | null>;

  abstract completeProcessing(
    documentId: string,
    result: CompletedProcessingResult,
  ): Promise<DocumentDetails>;

  abstract failProcessing(
    documentId: string,
    errorMessage: string,
  ): Promise<DocumentDetails>;

  abstract findByIdForUser(
    documentId: string,
    userId: string,
  ): Promise<DocumentDetail | null>;

  abstract updateClassificationForUser(
    documentId: string,
    userId: string,
    classification: DocumentClassification,
  ): Promise<DocumentDetails | null>;

  abstract softDeleteForUser(
    documentId: string,
    userId: string,
  ): Promise<SoftDeletedDocument | null>;

  abstract hardDelete(documentId: string, userId: string): Promise<void>;

  /**
   * Returns at most `limit + 1` owner-scoped, filter-scoped documents for
   * lookahead.
   * A null result means that the supplied cursor does not belong to the user
   * or no longer identifies an existing document in the active filter/sort set.
   */
  abstract listForUser(
    input: ListDocumentsRepositoryInput,
  ): Promise<ListDocumentsRepositoryResult | null>;
}
