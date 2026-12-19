import { DATA_STORE_NAME, getDB } from './db';
import { loadFullSnapshot, openDatabase, STORE_NAMES } from './indexeddb';
import { ScopedStorage } from './scopedStorage';
import { KanvasSyncManager } from './syncEngine';

const MIGRATION_FLAG_KEY = 'migration_v2_done';
const LEGACY_DB_NAME = 'kanvasbuku_erp_db';

export interface MigrationResult {
  migratedCount: number;
  migratedUnprefixedKeys: number;
  migratedLegacyDb: boolean;
}

async function legacyDatabaseExists(): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  if (typeof indexedDB.databases === 'function') {
    try {
      const dbs = await indexedDB.databases();
      return dbs.some((d) => d.name === LEGACY_DB_NAME);
    } catch {
      return false;
    }
  }
  return false;
}

async function clearLegacyDatabaseStores(): Promise<void> {
  const legacyDb = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = legacyDb.transaction([...STORE_NAMES], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    STORE_NAMES.forEach((store) => {
      tx.objectStore(store).clear();
    });
  });
}

/**
 * One-time migration on first login for a user:
 * 1. Moves any un-prefixed keys in the `kanvasbuku` / `data` store to `${userId}:${key}` and deletes the old keys.
 * 2. If the legacy v1 database (`kanvasbuku_erp_db`) exists with business records, migrates them into the user's scoped store and clears old records.
 */
export async function migrateLegacyDataForUser(
  userId: string,
  syncManager: KanvasSyncManager,
  scopedStorage: ScopedStorage
): Promise<MigrationResult> {
  const alreadyDone = await scopedStorage.get<boolean>(MIGRATION_FLAG_KEY);
  if (alreadyDone) {
    return { migratedCount: 0, migratedUnprefixedKeys: 0, migratedLegacyDb: false };
  }

  let migratedUnprefixedKeys = 0;
  let migratedLegacyDb = false;

  // 1. Migrate un-prefixed keys in the new `kanvasbuku` / `data` store.
  try {
    const db = await getDB();
    const allKeys = await db.getAllKeys(DATA_STORE_NAME);
    const unprefixed = allKeys.filter(
      (k): k is string => typeof k === 'string' && !k.includes(':')
    );

    for (const oldKey of unprefixed) {
      const existingForUser = await scopedStorage.get(oldKey);
      if (existingForUser === undefined) {
        const rawValue = await db.get(DATA_STORE_NAME, oldKey);
        if (rawValue !== undefined) {
          await scopedStorage.set(oldKey, rawValue);
          migratedUnprefixedKeys += 1;
        }
      }
      await db.delete(DATA_STORE_NAME, oldKey);
    }
  } catch (err) {
    console.warn('[KanvasBuku Migration] Gagal memeriksa key tanpa prefiks:', err);
  }

  // 2. Migrate legacy v1 `kanvasbuku_erp_db` if present and containing real data.
  let legacyRecordCount = 0;
  try {
    const hasLegacyDb = await legacyDatabaseExists();
    if (hasLegacyDb) {
      const existingSnapshot = await syncManager.getRecord('snapshot');
      const legacy = await loadFullSnapshot();
      const totalItems =
        legacy.bahan.length +
        legacy.model.length +
        legacy.produk.length +
        legacy.transaksi.length +
        legacy.pembelianBahan.length +
        legacy.produksi.length +
        legacy.mutasiStok.length +
        legacy.piutang.length +
        legacy.pesanan.length +
        legacy.pelanggan.length +
        legacy.saldoAwal.length +
        legacy.penyesuaianKas.length +
        legacy.opname.length;

      const hasLegacyData = legacy.infoUsaha.setupSelesai || totalItems > 0;

      if (hasLegacyData && !existingSnapshot) {
        const snapshotWithoutBlobs = { ...legacy, fotoProduk: [] };
        await syncManager.putRecord('snapshot', snapshotWithoutBlobs);
        await syncManager.putRecord('products', legacy.produk);
        if (legacy.fotoProduk.length > 0) {
          await scopedStorage.set('fotoProduk_blobs', legacy.fotoProduk);
        }
        legacyRecordCount = totalItems + 1;
        migratedLegacyDb = true;
      }

      if (hasLegacyData) {
        await clearLegacyDatabaseStores();
      }
    }
  } catch (err) {
    console.warn('[KanvasBuku Migration] Gagal memigrasi database v1 lama:', err);
  }

  // Mark migration complete for this userId so subsequent logins skip re-scanning.
  await scopedStorage.set(MIGRATION_FLAG_KEY, true);

  const migratedCount = migratedUnprefixedKeys + legacyRecordCount;
  if (migratedCount > 0) {
    console.info(
      `[KanvasBuku Migration] Berhasil memigrasi ${migratedCount} record ke akun ${userId} (unprefixedKeys=${migratedUnprefixedKeys}, legacyDb=${migratedLegacyDb}).`
    );
  } else {
    console.info(`[KanvasBuku Migration] Tidak ada record lama untuk dimigrasi (${userId}).`);
  }

  return { migratedCount, migratedUnprefixedKeys, migratedLegacyDb };
}
