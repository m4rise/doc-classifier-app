export class DocumentClassificationNotEditableError extends Error {
  constructor(documentId: string) {
    super(
      `Document ${documentId} classification can only be corrected when processing is complete`,
    );
    this.name = 'DocumentClassificationNotEditableError';
  }
}
