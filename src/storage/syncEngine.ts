import {
  createSyncEngine,
  LocalStorePort,
  SyncEngine,
  SyncRecord,
  SyncStatus,
  SyncStatusListener,
} from 'drivestash';
import { createScopedStorage } from './scopedStorage';

export type { SyncStatus, SyncStatusListener };

export interface SyncedKVRecord extends SyncRecord {
  id: string;
  value: unknown;
  updatedAt: string;
  deleted?: boolean;
}

function isSyncedKVRecord(input: unknown, expectedId: string): input is SyncedKVRecord {
  return (
    Boolean(input) &&
    typeof input === 'object' &&
    !Array.isArray(input) &&
    (input as SyncedKVRecord).id === expectedId &&
    typeof (input as SyncedKVRecord).updatedAt === 'string' &&
    'value' in (input as Record<string, unknown>)
  );
}

function wrapRecord(id: string, raw: unknown): SyncedKVRecord {
  if (isSyncedKVRecord(raw, id)) {
    return raw;
  }
  const maybeUpdated =
    raw &&
    typeof raw === 'object' &&
    typeof (raw as { updatedAt?: unknown }).updatedAt === 'string'
      ? (raw as { updatedAt: string }).updatedAt
      : new Date(0).toISOString();
  return {
    id,
    value: raw,
    updatedAt: maybeUpdated,
  };
}

/**
 * LocalStorePort backed by createScopedStorage(userId), sharing the exact same
 * IndexedDB database ("kanvasbuku") and object store ("data") with strict
 * per-user `${userId}:${key}` isolation.
 */
export function createScopedLocalStore(userId: string): LocalStorePort<SyncedKVRecord> {
  const scoped = createScopedStorage(userId);

  return {
    async get(id: string): Promise<SyncedKVRecord | undefined> {
      const raw = await scoped.get(id);
      if (raw === undefined) return undefined;
      return wrapRecord(id, raw);
    },

    async put(record: SyncedKVRecord): Promise<void> {
      await scoped.set(record.id, record);
    },

    async delete(id: string): Promise<void> {
      await scoped.del(id);
    },

    async list(): Promise<SyncedKVRecord[]> {
      const keys = (await scoped.list()).filter(
        (k) => !k.endsWith('_blobs') && k !== 'migration_v2_done'
      );
      const entries = await Promise.all(
        keys.map(async (key) => {
          const raw = await scoped.get(key);
          if (raw === undefined) return null;
          return wrapRecord(key, raw);
        })
      );
      return entries.filter((item): item is SyncedKVRecord => item !== null);
    },

    async bulkPut(records: SyncedKVRecord[]): Promise<void> {
      await Promise.all(records.map((record) => scoped.set(record.id, record)));
    },

    async clear(): Promise<void> {
      // Only remove keys belonging to this userId — never touch other users' data.
      const keys = await scoped.list();
      await Promise.all(keys.map((key) => scoped.del(key)));
    },
  };
}

export interface KanvasSyncEngineConfig {
  userId: string;
  getAccessToken: () => string | null;
  storeName?: string;
  debounceMs?: number;
}

export interface KanvasSyncManager {
  readonly engine: SyncEngine<SyncedKVRecord>;
  readonly storeName: string;
  getStatus: () => SyncStatus;
  onStatusChange: (listener: SyncStatusListener) => () => void;
  syncNow: () => Promise<void>;
  scheduleSync: () => void;
  putRecord: (id: string, value: unknown) => Promise<void>;
  getRecord: <T = unknown>(id: string) => Promise<T | undefined>;
  deleteRecord: (id: string) => Promise<void>;
  destroy: () => void;
}

const DEFAULT_STORE_NAME = 'kanvasbuku';
const DEFAULT_DEBOUNCE_MS = 1000;

export function createKanvasSyncEngine(
  config: KanvasSyncEngineConfig
): KanvasSyncManager {
  const storeName = config.storeName || DEFAULT_STORE_NAME;
  const debounceMs = config.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const { userId, getAccessToken } = config;

  const localStore = createScopedLocalStore(userId);
  const engine = createSyncEngine<SyncedKVRecord>(
    {
      storeName,
      getAccessToken,
    },
    {
      store: localStore,
    }
  );

  const isBrowserOnline = () =>
    typeof navigator === 'undefined' ? true : navigator.onLine;

  let status: SyncStatus = isBrowserOnline() ? 'idle' : 'offline';
  let destroyed = false;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<SyncStatusListener>();

  const emitStatus = (next: SyncStatus) => {
    if (destroyed || next === status) return;
    status = next;
    listeners.forEach((listener) => listener(status));
  };

  const unsubscribeEngine = engine.onStatusChange((engineStatus) => {
    if (!isBrowserOnline()) {
      emitStatus('offline');
      return;
    }
    if (!getAccessToken()) {
      emitStatus('idle');
      return;
    }
    emitStatus(engineStatus);
  });

  const clearDebounce = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  const syncNow = async (): Promise<void> => {
    if (destroyed) return;
    clearDebounce();
    if (!isBrowserOnline()) {
      emitStatus('offline');
      return;
    }
    if (!getAccessToken()) {
      emitStatus('idle');
      return;
    }
    await engine.sync();
  };

  const scheduleSync = () => {
    if (destroyed) return;
    clearDebounce();
    if (!isBrowserOnline()) {
      emitStatus('offline');
      return;
    }
    if (!getAccessToken()) {
      emitStatus('idle');
      return;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void syncNow();
    }, debounceMs);
  };

  const handleOnline = () => {
    if (destroyed) return;
    if (getAccessToken()) {
      void syncNow();
    } else {
      emitStatus('idle');
    }
  };

  const handleOffline = () => {
    clearDebounce();
    emitStatus('offline');
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  }

  // Trigger initial sync on creation if online and authenticated.
  if (isBrowserOnline() && getAccessToken()) {
    void syncNow();
  }

  return {
    engine,
    storeName,

    getStatus() {
      return status;
    },

    onStatusChange(listener: SyncStatusListener) {
      listeners.add(listener);
      listener(status);
      return () => {
        listeners.delete(listener);
      };
    },

    syncNow,
    scheduleSync,

    async putRecord(id: string, value: unknown): Promise<void> {
      const record: SyncedKVRecord = {
        id,
        value,
        updatedAt: new Date().toISOString(),
        deleted: false,
      };
      await localStore.put(record);
      scheduleSync();
    },

    async getRecord<T = unknown>(id: string): Promise<T | undefined> {
      const rec = await localStore.get(id);
      if (!rec || rec.deleted) return undefined;
      return rec.value as T;
    },

    async deleteRecord(id: string): Promise<void> {
      // Soft tombstone with updatedAt so LWW sync propagates deletions across devices.
      const tombstone: SyncedKVRecord = {
        id,
        value: null,
        updatedAt: new Date().toISOString(),
        deleted: true,
      };
      await localStore.put(tombstone);
      scheduleSync();
    },

    destroy() {
      destroyed = true;
      clearDebounce();
      unsubscribeEngine();
      listeners.clear();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      engine.destroy();
    },
  };
}
