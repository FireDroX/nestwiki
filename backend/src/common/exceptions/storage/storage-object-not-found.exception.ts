export class StorageObjectNotFoundException extends Error {
  constructor() {
    super('Storage object not found');
    this.name = 'StorageObjectNotFoundException';
  }
}
