import { InvalidDocumentCursorError } from '../errors/list-documents.errors';
import {
  decodeDocumentListCursor,
  encodeDocumentListCursor,
} from './document-list-cursor.codec';
import { DocumentClassification } from '../../domain/document-classification';

describe('document list cursor codec', () => {
  const cursor = {
    id: '22222222-2222-4222-8222-222222222222',
    createdAt: new Date('2026-06-24T09:00:00.000Z'),
  };

  it('preserves the existing Base64 JSON cursor format', () => {
    const encoded = encodeDocumentListCursor(cursor);

    expect(encoded).toBe(
      Buffer.from(
        JSON.stringify({
          id: cursor.id,
          createdAt: cursor.createdAt.toISOString(),
        }),
        'utf8',
      ).toString('base64'),
    );
    expect(decodeDocumentListCursor(encoded)).toEqual(cursor);
  });

  it('encodes the active non-default sort in the cursor', () => {
    const encoded = encodeDocumentListCursor(
      { ...cursor, classification: 'contrat', confidenceScore: 0.91 },
      {
        sortBy: 'classification',
        sortOrder: 'asc',
        search: 'dupont',
        classification: DocumentClassification.CONTRAT,
      },
    );

    expect(decodeDocumentListCursor(encoded)).toEqual({
      ...cursor,
      sortBy: 'classification',
      sortOrder: 'asc',
      sortValue: 'contrat',
      search: 'dupont',
      classification: DocumentClassification.CONTRAT,
    });
  });

  it('encodes createdAt asc cursors with sort metadata', () => {
    const encoded = encodeDocumentListCursor(cursor, {
      sortBy: 'createdAt',
      sortOrder: 'asc',
    });

    expect(decodeDocumentListCursor(encoded)).toEqual({
      ...cursor,
      sortBy: 'createdAt',
      sortOrder: 'asc',
    });
  });

  it('encodes default createdAt cursors with filter context when filters are active', () => {
    const encoded = encodeDocumentListCursor(cursor, {
      sortBy: 'createdAt',
      sortOrder: 'desc',
      search: 'facture',
      classification: DocumentClassification.FACTURE,
    });

    expect(decodeDocumentListCursor(encoded)).toEqual({
      ...cursor,
      sortBy: 'createdAt',
      sortOrder: 'desc',
      search: 'facture',
      classification: DocumentClassification.FACTURE,
    });
  });

  it.each([
    ['non-canonical Base64', 'not-a-base64-cursor'],
    ['invalid JSON', Buffer.from('{', 'utf8').toString('base64')],
    ['non-object payload', encodePayload(null)],
    [
      'missing field',
      encodePayload({
        id: cursor.id,
      }),
    ],
    [
      'unexpected field',
      encodePayload({
        id: cursor.id,
        createdAt: cursor.createdAt.toISOString(),
        userId: 'attacker-controlled',
      }),
    ],
    [
      'invalid id',
      encodePayload({
        id: 'document-1',
        createdAt: cursor.createdAt.toISOString(),
      }),
    ],
    [
      'invalid date',
      encodePayload({
        id: cursor.id,
        createdAt: 'not-a-date',
      }),
    ],
    [
      'non-canonical date',
      encodePayload({
        id: cursor.id,
        createdAt: '2026-06-24T09:00:00Z',
      }),
    ],
    [
      'sort value with mismatched sort field',
      encodePayload({
        id: cursor.id,
        createdAt: cursor.createdAt.toISOString(),
        sortBy: 'confidenceScore',
        sortOrder: 'desc',
        sortValue: 'contrat',
      }),
    ],
    [
      'unexpected sort value for createdAt cursor',
      encodePayload({
        id: cursor.id,
        createdAt: cursor.createdAt.toISOString(),
        sortBy: 'createdAt',
        sortOrder: 'desc',
        sortValue: cursor.createdAt.toISOString(),
      }),
    ],
  ])('rejects %s with the existing business error', (_label, encoded) => {
    expect(() => decodeDocumentListCursor(encoded)).toThrow(
      InvalidDocumentCursorError,
    );
  });
});

function encodePayload(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
}
