import { DocumentTextNotProcessedError } from '../../domain/errors/export-text.errors';
import { DocumentNotFoundError } from '../../domain/errors/process-document.errors';
import { DocumentRepository } from '../ports/document.repository.port';

export interface ExportedDocumentText {
  text: string;
  originalName: string;
}

export class ExportTextUseCase {
  constructor(private readonly documentRepository: DocumentRepository) {}

  async execute(
    documentId: string,
    userId: string,
  ): Promise<ExportedDocumentText> {
    const document = await this.documentRepository.findByIdForUser(
      documentId,
      userId,
    );

    if (!document) {
      throw new DocumentNotFoundError(documentId);
    }

    if (document.status !== 'DONE' || document.extractedText === null) {
      throw new DocumentTextNotProcessedError();
    }

    return {
      text: document.extractedText,
      originalName: document.originalName,
    };
  }
}
