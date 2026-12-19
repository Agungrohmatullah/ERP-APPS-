import { DATA_STORE_NAME, getDB } from './db';

export interface ScopedStorage {
  readonly userId: string;
  get<T = unknown>(key: string): Promise<T | undefined>;
  set<T = unknown>(key: string, value: T): Promise<void>;
  del(key: string): Promise<void>;
  list(prefix?: string): Promise<string[]>;
}

export function createScopedStorage(userId: string): ScopedStorage {
  const cleanUserId = (userId || '').trim();
  if (!cleanUserId) {
    throw new Error('createScopedStorage requires a non-empty userId');
  }

  const userPrefix = `${cleanUserId}:`;
  const toFullKey = (key: string) => `${userPrefix}${key}`;

  return {
    userId: cleanUserId,

    async get<T = unknown>(key: string): Promise<T | undefined> {
      const db = await getDB();
      return (await db.get(DATA_STORE_NAME, toFullKey(key))) as T | undefined;
    },

    async set<T = unknown>(key: string, value: T): Promise<void> {
      const db = await getDB();
      await db.put(DATA_STORE_NAME, value, toFullKey(key));
    },

    async del(key: string): Promise<void> {
      const db = await getDB();
      await db.delete(DATA_STORE_NAME, toFullKey(key));
    },

    async list(prefix = ''): Promise<string[]> {
      const db = await getDB();
      const fullPrefix = toFullKey(prefix);
      const range = IDBKeyRange.bound(fullPrefix, `${fullPrefix}\uffff`);
      const allKeys = await db.getAllKeys(DATA_STORE_NAME, range);
      return allKeys
        .filter((k): k is string => typeof k === 'string' && k.startsWith(userPrefix))
        .map((k) => k.slice(userPrefix.length));
    },
  };
}
