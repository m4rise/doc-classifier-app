export class DocumentTextNotProcessedError extends Error {
  constructor() {
    super('Document not yet processed');
    this.name = 'DocumentTextNotProcessedError';
  }
}
