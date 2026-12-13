export const UNIFIED_DB_NAME = 'devhub-workspace-v1';
export const UNIFIED_DB_VERSION = 1;

export const UNIFIED_STORES = {
  snippets: 'snippets',
  commands: 'commands',
  projects: 'projects',
  tasks: 'tasks',
  focusTasks: 'focusTasks',
  focusSessions: 'focusSessions',
  focusGoals: 'focusGoals',
  notes: 'notes',
  learningPaths: 'learningPaths',
  learningCourses: 'learningCourses',
  learningLessons: 'learningLessons',
  learningStudyLogs: 'learningStudyLogs',
  learningGoals: 'learningGoals',
  learningBookmarks: 'learningBookmarks',
  aiPrompts: 'aiPrompts',
  aiNotes: 'aiNotes',
  meta: 'meta',
} as const;

export type UnifiedStoreName =
  (typeof UNIFIED_STORES)[keyof typeof UNIFIED_STORES];

export const DATA_STORE_NAMES: readonly UnifiedStoreName[] = [
  UNIFIED_STORES.snippets,
  UNIFIED_STORES.commands,
  UNIFIED_STORES.projects,
  UNIFIED_STORES.tasks,
  UNIFIED_STORES.focusTasks,
  UNIFIED_STORES.focusSessions,
  UNIFIED_STORES.focusGoals,
  UNIFIED_STORES.notes,
  UNIFIED_STORES.learningPaths,
  UNIFIED_STORES.learningCourses,
  UNIFIED_STORES.learningLessons,
  UNIFIED_STORES.learningStudyLogs,
  UNIFIED_STORES.learningGoals,
  UNIFIED_STORES.learningBookmarks,
  UNIFIED_STORES.aiPrompts,
  UNIFIED_STORES.aiNotes,
];

export const LEGACY_DB_MAPPING: ReadonlyArray<{
  legacyDbName: string;
  legacyStoreName: string;
  targetStoreName: UnifiedStoreName;
}> = [
  {
    legacyDbName: 'devhub-code-vault',
    legacyStoreName: 'snippets',
    targetStoreName: UNIFIED_STORES.snippets,
  },
  {
    legacyDbName: 'devhub-command-center',
    legacyStoreName: 'commands',
    targetStoreName: UNIFIED_STORES.commands,
  },
  {
    legacyDbName: 'devhub-projects',
    legacyStoreName: 'projects',
    targetStoreName: UNIFIED_STORES.projects,
  },
  {
    legacyDbName: 'devhub-tasks',
    legacyStoreName: 'tasks',
    targetStoreName: UNIFIED_STORES.tasks,
  },
  {
    legacyDbName: 'devhub-focus-tasks',
    legacyStoreName: 'tasks',
    targetStoreName: UNIFIED_STORES.focusTasks,
  },
  {
    legacyDbName: 'devhub-focus-sessions',
    legacyStoreName: 'sessions',
    targetStoreName: UNIFIED_STORES.focusSessions,
  },
  {
    legacyDbName: 'devhub-focus-goals',
    legacyStoreName: 'goals',
    targetStoreName: UNIFIED_STORES.focusGoals,
  },
  {
    legacyDbName: 'devhub-developer-notes',
    legacyStoreName: 'notes',
    targetStoreName: UNIFIED_STORES.notes,
  },
  {
    legacyDbName: 'devhub-learning-paths',
    legacyStoreName: 'paths',
    targetStoreName: UNIFIED_STORES.learningPaths,
  },
  {
    legacyDbName: 'devhub-learning-courses',
    legacyStoreName: 'courses',
    targetStoreName: UNIFIED_STORES.learningCourses,
  },
  {
    legacyDbName: 'devhub-learning-lessons',
    legacyStoreName: 'lessons',
    targetStoreName: UNIFIED_STORES.learningLessons,
  },
  {
    legacyDbName: 'devhub-learning-logs',
    legacyStoreName: 'logs',
    targetStoreName: UNIFIED_STORES.learningStudyLogs,
  },
  {
    legacyDbName: 'devhub-learning-goals',
    legacyStoreName: 'goals',
    targetStoreName: UNIFIED_STORES.learningGoals,
  },
  {
    legacyDbName: 'devhub-learning-bookmarks',
    legacyStoreName: 'bookmarks',
    targetStoreName: UNIFIED_STORES.learningBookmarks,
  },
  {
    legacyDbName: 'devhub-ai-prompts',
    legacyStoreName: 'prompts',
    targetStoreName: UNIFIED_STORES.aiPrompts,
  },
  {
    legacyDbName: 'devhub-ai-notes',
    legacyStoreName: 'notes',
    targetStoreName: UNIFIED_STORES.aiNotes,
  },
];

const MIGRATION_MARKER_ID = 'legacy-migration-v1';

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB operation failed.'));
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

function openRawUnifiedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }

    const request = indexedDB.open(UNIFIED_DB_NAME, UNIFIED_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const storeName of Object.values(UNIFIED_STORES)) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        request.error ?? new Error(`Failed to open ${UNIFIED_DB_NAME}.`),
      );
    request.onblocked = () =>
      reject(new Error(`${UNIFIED_DB_NAME} database upgrade was blocked.`));
  });
}

async function readLegacyRecordsIfPresent(
  legacyDbName: string,
  legacyStoreName: string,
): Promise<Array<{ id: string }>> {
  if (typeof indexedDB === 'undefined') {
    return [];
  }

  if (typeof indexedDB.databases === 'function') {
    const existingDbs = await indexedDB.databases();
    if (!existingDbs.some((d) => d.name === legacyDbName)) {
      return [];
    }
  }

  const db = await new Promise<IDBDatabase | null>((resolve, reject) => {
    const req = indexedDB.open(legacyDbName);
    req.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        req.transaction?.abort();
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      if (req.error?.name === 'AbortError') {
        resolve(null);
      } else {
        reject(req.error ?? new Error(`Failed to open ${legacyDbName}`));
      }
    };
  });

  if (!db) {
    return [];
  }

  try {
    if (!db.objectStoreNames.contains(legacyStoreName)) {
      return [];
    }
    const tx = db.transaction(legacyStoreName, 'readonly');
    const store = tx.objectStore(legacyStoreName);
    const records = await requestToPromise<Array<{ id: string }>>(
      store.getAll(),
    );
    await transactionDone(tx);
    return records;
  } finally {
    db.close();
  }
}

let migrationPromise: Promise<void> | null = null;

export async function openUnifiedDatabase(): Promise<IDBDatabase> {
  const db = await openRawUnifiedDb();

  if (!migrationPromise) {
    migrationPromise = (async () => {
      try {
        const checkTx = db.transaction(UNIFIED_STORES.meta, 'readonly');
        const marker = await requestToPromise<unknown>(
          checkTx.objectStore(UNIFIED_STORES.meta).get(MIGRATION_MARKER_ID),
        );
        await transactionDone(checkTx);
        if (marker) {
          return;
        }

        const staged = await Promise.all(
          LEGACY_DB_MAPPING.map(async (entry) => ({
            targetStoreName: entry.targetStoreName,
            records: await readLegacyRecordsIfPresent(
              entry.legacyDbName,
              entry.legacyStoreName,
            ),
          })),
        );

        const scopeStores: UnifiedStoreName[] = [
          ...DATA_STORE_NAMES,
          UNIFIED_STORES.meta,
        ];
        const writeTx = db.transaction(scopeStores, 'readwrite');

        for (const item of staged) {
          if (item.records.length === 0) continue;
          const store = writeTx.objectStore(item.targetStoreName);
          const existing = await requestToPromise<Array<{ id: string }>>(
            store.getAll(),
          );
          const existingIds = new Set(existing.map((r) => r.id));
          for (const rec of item.records) {
            if (rec && typeof rec.id === 'string' && !existingIds.has(rec.id)) {
              existingIds.add(rec.id);
              await requestToPromise(store.add(rec));
            }
          }
        }

        await requestToPromise(
          writeTx.objectStore(UNIFIED_STORES.meta).put({
            id: MIGRATION_MARKER_ID,
            migratedAt: new Date().toISOString(),
          }),
        );
        await transactionDone(writeTx);
      } catch (err) {
        migrationPromise = null;
        throw err;
      }
    })();
  }

  await migrationPromise;
  return db;
}

export interface AtomicRestoreBatch {
  storeName: UnifiedStoreName;
  records: ReadonlyArray<{ id: string }>;
  reservedIds?: ReadonlySet<string>;
  parentRefs?: ReadonlyArray<{
    field: string;
    parentStore: UnifiedStoreName;
    optional?: boolean;
  }>;
}

export async function runAtomicUnifiedRestore(
  batches: ReadonlyArray<AtomicRestoreBatch>,
): Promise<Map<UnifiedStoreName, { added: number; skipped: number }>> {
  const db = await openUnifiedDatabase();
  try {
    const storeSet = new Set<UnifiedStoreName>();
    for (const b of batches) {
      storeSet.add(b.storeName);
      for (const ref of b.parentRefs ?? []) {
        storeSet.add(ref.parentStore);
      }
    }
    const storeNames = Array.from(storeSet);
    const tx = db.transaction(storeNames, 'readwrite');
    const summary = new Map<
      UnifiedStoreName,
      { added: number; skipped: number }
    >();
    const knownIdsByStore = new Map<UnifiedStoreName, Set<string>>();

    for (const storeName of storeNames) {
      const store = tx.objectStore(storeName);
      const existing = await requestToPromise<Array<{ id: string }>>(
        store.getAll(),
      );
      knownIdsByStore.set(
        storeName,
        new Set(existing.map((r) => r.id)),
      );
    }

    for (const batch of batches) {
      const store = tx.objectStore(batch.storeName);
      const knownIds = knownIdsByStore.get(batch.storeName) ?? new Set<string>();
      const seenIds = new Set<string>([
        ...(batch.reservedIds ?? []),
        ...knownIds,
      ]);

      let added = 0;
      let skipped = 0;

      for (const record of batch.records) {
        if (seenIds.has(record.id)) {
          skipped += 1;
          continue;
        }

        let refsValid = true;
        for (const ref of batch.parentRefs ?? []) {
          const refVal = (record as Record<string, unknown>)[ref.field];
          if (refVal === undefined || refVal === null || refVal === '') {
            if (!ref.optional) {
              refsValid = false;
              break;
            }
            continue;
          }
          const parentIds = knownIdsByStore.get(ref.parentStore);
          if (typeof refVal !== 'string' || !parentIds?.has(refVal)) {
            refsValid = false;
            break;
          }
        }

        if (!refsValid) {
          skipped += 1;
          continue;
        }

        seenIds.add(record.id);
        knownIds.add(record.id);
        await requestToPromise(store.add(record));
        added += 1;
      }

      const prev = summary.get(batch.storeName) ?? { added: 0, skipped: 0 };
      summary.set(batch.storeName, {
        added: prev.added + added,
        skipped: prev.skipped + skipped,
      });
    }

    await transactionDone(tx);
    return summary;
  } finally {
    db.close();
  }
}
