import type { DocumentClassification } from '../../domain/document-classification';
import { DocumentClassificationNotEditableError } from '../../domain/errors/update-classification.errors';
import { DocumentNotFoundError } from '../../domain/errors/process-document.errors';
import {
  DocumentDetails,
  DocumentRepository,
} from '../ports/document.repository.port';

export class UpdateClassificationUseCase {
  constructor(private readonly documentRepository: DocumentRepository) {}

  async execute(
    documentId: string,
    userId: string,
    classification: DocumentClassification,
  ): Promise<DocumentDetails> {
    const document = await this.documentRepository.findByIdForUser(
      documentId,
      userId,
    );

    if (!document) {
      throw new DocumentNotFoundError(documentId);
    }

    if (document.status !== 'DONE') {
      throw new DocumentClassificationNotEditableError(documentId);
    }

    const updatedDocument =
      await this.documentRepository.updateClassificationForUser(
        documentId,
        userId,
        classification,
      );

    if (!updatedDocument) {
      throw new DocumentClassificationNotEditableError(documentId);
    }

    return updatedDocument;
  }
}
