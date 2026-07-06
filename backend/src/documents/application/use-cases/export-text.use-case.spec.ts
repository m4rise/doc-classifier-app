import { DocumentNotFoundError } from '../../domain/errors/process-document.errors';
import { DocumentTextNotProcessedError } from '../../domain/errors/export-text.errors';
import {
  DocumentDetail,
  DocumentRepository,
  DocumentStatus,
} from '../ports/document.repository.port';
import { ExportTextUseCase } from './export-text.use-case';

describe('ExportTextUseCase', () => {
  const documentId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';

  const document: DocumentDetail = {
    id: documentId,
    status: 'DONE',
    originalName: 'invoice.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 24,
    extractedText: 'Invoice #2026-001',
    classification: 'facture',
    summary: 'Invoice summary.',
    confidenceScore: 0.94,
    language: 'en',
    needsReview: false,
    errorMessage: null,
    storageKey: '33333333-3333-4333-8333-333333333333',
    createdAt: new Date('2026-06-25T08:00:00.000Z'),
    updatedAt: new Date('2026-06-25T08:01:00.000Z'),
    processedAt: new Date('2026-06-25T08:01:00.000Z'),
  };

  function createHarness() {
    const findByIdForUser: jest.MockedFunction<
      DocumentRepository['findByIdForUser']
    > = jest.fn(() => Promise.resolve(document));
    const repository: DocumentRepository = {
      beginProcessing: jest.fn(),
      completeProcessing: jest.fn(),
      createPending: jest.fn(),
      failProcessing: jest.fn(),
      findByIdForUser,
      hardDelete: jest.fn(),
      listForUser: jest.fn(),
      softDeleteForUser: jest.fn(),
      updateClassificationForUser: jest.fn(),
    };

    return {
      findByIdForUser,
      useCase: new ExportTextUseCase(repository),
    };
  }

  it('returns extracted text and original filename for an owned DONE document', async () => {
    const { findByIdForUser, useCase } = createHarness();

    await expect(useCase.execute(documentId, userId)).resolves.toEqual({
      text: 'Invoice #2026-001',
      originalName: 'invoice.pdf',
    });

    expect(findByIdForUser).toHaveBeenCalledWith(documentId, userId);
  });

  it('uses the same not-found result for missing and non-owned documents', async () => {
    const { findByIdForUser, useCase } = createHarness();
    findByIdForUser.mockResolvedValueOnce(null);

    await expect(useCase.execute(documentId, userId)).rejects.toBeInstanceOf(
      DocumentNotFoundError,
    );
  });

  it.each<DocumentStatus>(['PENDING', 'PROCESSING', 'FAILED'])(
    'rejects %s documents because text is only exportable once processing is complete',
    async (status) => {
      const { findByIdForUser, useCase } = createHarness();
      findByIdForUser.mockResolvedValueOnce({ ...document, status });

      await expect(useCase.execute(documentId, userId)).rejects.toBeInstanceOf(
        DocumentTextNotProcessedError,
      );
    },
  );
});
