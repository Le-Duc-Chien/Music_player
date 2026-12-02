import { env } from '../config/env.js';
import { FilesystemStorage } from './filesystem.storage.js';
import { S3StorageProvider } from './s3.storage.js';
import type { IStorageProvider } from './storage.interface.js';

function createDefaultStorage(): IStorageProvider {
  if (env.storageDriver === 's3') {
    if (!env.S3_ENDPOINT || !env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
      throw new Error(
        'STORAGE_DRIVER=s3 requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.'
      );
    }
    return new S3StorageProvider({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      forcePathStyle: env.s3ForcePathStyle,
    });
  }
  return new FilesystemStorage(env.STORAGE_ROOT);
}

let currentStorage: IStorageProvider = createDefaultStorage();

export function getStorage(): IStorageProvider {
  return currentStorage;
}

export function setStorage(provider: IStorageProvider): void {
  currentStorage = provider;
}

export function createFilesystemStorage(rootDir: string): IStorageProvider {
  return new FilesystemStorage(rootDir);
}
