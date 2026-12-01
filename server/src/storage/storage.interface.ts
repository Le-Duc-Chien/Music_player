export type StorageBucket =
  | 'music'
  | 'covers/embedded'
  | 'covers/manual'
  | 'temp'
  | 'quarantine'
  | 'trash';

export interface IStorageProvider {
  getRootDir(): string;
  getTempDir(): string;
  ensureDirectories(): Promise<void>;
  resolveSafePath(relativeKey: string): string;
  moveTempToBucket(
    tempFilePath: string,
    bucket: 'music' | 'quarantine',
    ext: string
  ): Promise<string>;
  saveBufferToBucket(
    buffer: Buffer,
    bucket: 'covers/embedded' | 'covers/manual',
    ext: string
  ): Promise<string>;
  moveKeyToTrash(relativeKey: string): Promise<string>;
  restoreKeyFromTrash(relativeKey: string): Promise<string>;
  deleteKey(relativeKey: string): Promise<boolean>;
  deleteTempFile(tempFilePath: string): Promise<void>;
  exists(relativeKey: string): Promise<boolean>;
  readBuffer(relativeKey: string): Promise<Buffer>;
}
