import { DocumentClassification } from '../../domain/document-classification';
import { DocumentNotFoundError } from '../../domain/errors/process-document.errors';
import { DocumentClassificationNotEditableError } from '../../domain/errors/update-classification.errors';
import {
  DocumentDetail,
  DocumentDetails,
  DocumentRepository,
  DocumentStatus,
} from '../ports/document.repository.port';
import { UpdateClassificationUseCase } from './update-classification.use-case';

describe('UpdateClassificationUseCase', () => {
  const documentId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';

  const document: DocumentDetail = {
    id: documentId,
    status: 'DONE',
    originalName: 'contract.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 24,
    extractedText: 'Contract text',
    classification: 'facture',
    summary: 'Contract summary.',
    confidenceScore: 0.58,
    language: 'fr',
    needsReview: true,
    errorMessage: null,
    storageKey: '33333333-3333-4333-8333-333333333333',
    createdAt: new Date('2026-06-25T08:00:00.000Z'),
    updatedAt: new Date('2026-06-25T08:01:00.000Z'),
    processedAt: new Date('2026-06-25T08:01:00.000Z'),
  };

  const updatedDocument: DocumentDetails = {
    id: document.id,
    status: 'DONE',
    originalName: document.originalName,
    mimeType: document.mimeType,
    sizeBytes: document.sizeBytes,
    extractedText: document.extractedText,
    classification: DocumentClassification.CONTRAT,
    summary: document.summary,
    confidenceScore: document.confidenceScore,
    language: document.language,
    needsReview: document.needsReview,
    errorMessage: document.errorMessage,
  };

  function createHarness() {
    const findByIdForUser: jest.MockedFunction<
      DocumentRepository['findByIdForUser']
    > = jest.fn(() => Promise.resolve(document));
    const updateClassificationForUser: jest.MockedFunction<
      DocumentRepository['updateClassificationForUser']
    > = jest.fn(() => Promise.resolve(updatedDocument));
    const repository: DocumentRepository = {
      beginProcessing: jest.fn(),
      completeProcessing: jest.fn(),
      createPending: jest.fn(),
      failProcessing: jest.fn(),
      findByIdForUser,
      hardDelete: jest.fn(),
      listForUser: jest.fn(),
      softDeleteForUser: jest.fn(),
      updateClassificationForUser,
    };

    return {
      findByIdForUser,
      updateClassificationForUser,
      useCase: new UpdateClassificationUseCase(repository),
    };
  }

  it('updates the classification for an owned DONE document', async () => {
    const { findByIdForUser, updateClassificationForUser, useCase } =
      createHarness();

    await expect(
      useCase.execute(documentId, userId, DocumentClassification.CONTRAT),
    ).resolves.toEqual(updatedDocument);

    expect(findByIdForUser).toHaveBeenCalledWith(documentId, userId);
    expect(updateClassificationForUser).toHaveBeenCalledWith(
      documentId,
      userId,
      DocumentClassification.CONTRAT,
    );
  });

  it('uses the same not-found result for missing and non-owned documents', async () => {
    const { findByIdForUser, updateClassificationForUser, useCase } =
      createHarness();
    findByIdForUser.mockResolvedValueOnce(null);

    await expect(
      useCase.execute(documentId, userId, DocumentClassification.CONTRAT),
    ).rejects.toBeInstanceOf(DocumentNotFoundError);
    expect(updateClassificationForUser).not.toHaveBeenCalled();
  });

  it.each<DocumentStatus>(['PENDING', 'PROCESSING', 'FAILED'])(
    'rejects %s documents because only DONE documents can be corrected',
    async (status) => {
      const { findByIdForUser, updateClassificationForUser, useCase } =
        createHarness();
      findByIdForUser.mockResolvedValueOnce({ ...document, status });

      await expect(
        useCase.execute(documentId, userId, DocumentClassification.CONTRAT),
      ).rejects.toBeInstanceOf(DocumentClassificationNotEditableError);
      expect(updateClassificationForUser).not.toHaveBeenCalled();
    },
  );

  it('rejects a stale status change before persistence completes', async () => {
    const { updateClassificationForUser, useCase } = createHarness();
    updateClassificationForUser.mockResolvedValueOnce(null);

    await expect(
      useCase.execute(documentId, userId, DocumentClassification.CONTRAT),
    ).rejects.toBeInstanceOf(DocumentClassificationNotEditableError);
  });
});
