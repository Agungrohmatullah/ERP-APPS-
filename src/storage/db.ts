import { DBSchema, IDBPDatabase, openDB } from 'idb';

export const DB_NAME = 'kanvasbuku';
export const DB_VERSION = 1;
export const DATA_STORE_NAME = 'data';

export interface KanvasBukuDB extends DBSchema {
  data: {
    key: string;
    value: unknown;
  };
}

let dbPromise: Promise<IDBPDatabase<KanvasBukuDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<KanvasBukuDB>> {
  if (!dbPromise) {
    dbPromise = openDB<KanvasBukuDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(DATA_STORE_NAME)) {
          db.createObjectStore(DATA_STORE_NAME);
        }
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}
