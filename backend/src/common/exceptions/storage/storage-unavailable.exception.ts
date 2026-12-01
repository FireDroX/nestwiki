export class StorageUnavailableException extends Error {
  constructor() {
    super('Storage unavailable');
    this.name = 'StorageUnavailableException';
  }
}
