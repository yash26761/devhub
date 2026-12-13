import {
  LEGACY_DB_MAPPING,
  openUnifiedDatabase,
  requestToPromise,
  transactionDone,
  type UnifiedStoreName,
} from './unifiedDb.ts';

export interface ImportBatchResult<T> {
  added: T[];
  skippedCount: number;
}

function resolveUnifiedStoreName(
  legacyDbName: string,
  legacyStoreName: string,
): UnifiedStoreName {
  const match = LEGACY_DB_MAPPING.find(
    (m) =>
      m.legacyDbName === legacyDbName && m.legacyStoreName === legacyStoreName,
  );
  if (!match) {
    throw new Error(
      `Unmapped IndexedDB store: ${legacyDbName}/${legacyStoreName}`,
    );
  }
  return match.targetStoreName;
}

export class IndexedDbStore<T extends { id: string }> {
  private readonly storeName: UnifiedStoreName;

  constructor(dbName: string, storeName: string, _dbVersion = 1) {
    this.storeName = resolveUnifiedStoreName(dbName, storeName);
  }

  async getAll(): Promise<T[]> {
    const db = await openUnifiedDatabase();
    try {
      const tx = db.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const records = await requestToPromise<T[]>(store.getAll());
      await transactionDone(tx);
      return records;
    } finally {
      db.close();
    }
  }

  async add(record: T): Promise<T> {
    const db = await openUnifiedDatabase();
    try {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      await requestToPromise(store.add(record));
      await transactionDone(tx);
      return record;
    } finally {
      db.close();
    }
  }

  async updateById(id: string, transform: (existing: T) => T): Promise<T> {
    const db = await openUnifiedDatabase();
    try {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const existing = await requestToPromise<T | undefined>(store.get(id));
      if (!existing) {
        throw new Error(`Record "${id}" was not found.`);
      }
      const updated = transform(existing);
      await requestToPromise(store.put(updated));
      await transactionDone(tx);
      return updated;
    } finally {
      db.close();
    }
  }

  async remove(id: string): Promise<void> {
    const db = await openUnifiedDatabase();
    try {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      await requestToPromise(store.delete(id));
      await transactionDone(tx);
    } finally {
      db.close();
    }
  }

  async importMany(
    incoming: readonly T[],
    reservedIds: ReadonlySet<string> = new Set(),
  ): Promise<ImportBatchResult<T>> {
    const db = await openUnifiedDatabase();
    try {
      const tx = db.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const existing = await requestToPromise<T[]>(store.getAll());
      const seenIds = new Set<string>([
        ...reservedIds,
        ...existing.map((item) => item.id),
      ]);

      const added: T[] = [];
      let skippedCount = 0;

      for (const item of incoming) {
        if (seenIds.has(item.id)) {
          skippedCount += 1;
          continue;
        }
        seenIds.add(item.id);
        await requestToPromise(store.add(item));
        added.push(item);
      }

      await transactionDone(tx);
      return { added, skippedCount };
    } finally {
      db.close();
    }
  }
}
