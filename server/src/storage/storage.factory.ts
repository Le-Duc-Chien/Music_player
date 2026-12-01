import { env } from '../config/env.js';
import { FilesystemStorage } from './filesystem.storage.js';
import type { IStorageProvider } from './storage.interface.js';

let currentStorage: IStorageProvider = new FilesystemStorage(env.STORAGE_ROOT);

export function getStorage(): IStorageProvider {
  return currentStorage;
}

export function setStorage(provider: IStorageProvider): void {
  currentStorage = provider;
}

export function createFilesystemStorage(rootDir: string): IStorageProvider {
  return new FilesystemStorage(rootDir);
}
