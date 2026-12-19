import {
  AppDatabaseSnapshot,
  InfoUsaha,
  UserPreferences,
} from '../types/domain';
import {
  createBlankInfoUsaha,
  DEFAULT_REKENING_LIST,
  STANDARD_COA_LIST,
} from '../engine/coaDefaults';

const DB_NAME = 'kanvasbuku_erp_db';
const DB_VERSION = 1;
const PREF_KEY = 'kanvasbuku_preferences_v1';

export const STORE_NAMES = [
  'infoUsaha',
  'rekening',
  'coa',
  'bahan',
  'model',
  'produk',
  'fotoProduk',
  'transaksi',
  'pembelianBahan',
  'produksi',
  'mutasiStok',
  'piutang',
  'pesanan',
  'pelanggan',
  'saldoAwal',
  'penyesuaianKas',
  'opname',
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      STORE_NAMES.forEach((store) => {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: 'id' });
        }
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });
  return dbPromise;
}

function readAllFromStore<T>(
  tx: IDBTransaction,
  storeName: StoreName
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result || []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

export function createEmptySnapshot(): AppDatabaseSnapshot {
  return {
    infoUsaha: createBlankInfoUsaha('KOSONG'),
    rekening: DEFAULT_REKENING_LIST.map((r) => ({ ...r, saldoAwal: 0 })),
    coa: STANDARD_COA_LIST.map((c) => ({ ...c, aliases: [...c.aliases] })),
    bahan: [],
    model: [],
    produk: [],
    fotoProduk: [],
    transaksi: [],
    pembelianBahan: [],
    produksi: [],
    mutasiStok: [],
    piutang: [],
    pesanan: [],
    pelanggan: [],
    saldoAwal: [],
    penyesuaianKas: [],
    opname: [],
  };
}

export async function loadFullSnapshot(): Promise<AppDatabaseSnapshot> {
  const db = await openDatabase();
  const tx = db.transaction([...STORE_NAMES], 'readonly');

  const [
    infoList,
    rekening,
    coa,
    bahan,
    model,
    produk,
    fotoProduk,
    transaksi,
    pembelianBahan,
    produksi,
    mutasiStok,
    piutang,
    pesanan,
    pelanggan,
    saldoAwal,
    penyesuaianKas,
    opname,
  ] = await Promise.all([
    readAllFromStore<InfoUsaha>(tx, 'infoUsaha'),
    readAllFromStore<AppDatabaseSnapshot['rekening'][number]>(tx, 'rekening'),
    readAllFromStore<AppDatabaseSnapshot['coa'][number]>(tx, 'coa'),
    readAllFromStore<AppDatabaseSnapshot['bahan'][number]>(tx, 'bahan'),
    readAllFromStore<AppDatabaseSnapshot['model'][number]>(tx, 'model'),
    readAllFromStore<AppDatabaseSnapshot['produk'][number]>(tx, 'produk'),
    readAllFromStore<AppDatabaseSnapshot['fotoProduk'][number]>(tx, 'fotoProduk'),
    readAllFromStore<AppDatabaseSnapshot['transaksi'][number]>(tx, 'transaksi'),
    readAllFromStore<AppDatabaseSnapshot['pembelianBahan'][number]>(tx, 'pembelianBahan'),
    readAllFromStore<AppDatabaseSnapshot['produksi'][number]>(tx, 'produksi'),
    readAllFromStore<AppDatabaseSnapshot['mutasiStok'][number]>(tx, 'mutasiStok'),
    readAllFromStore<AppDatabaseSnapshot['piutang'][number]>(tx, 'piutang'),
    readAllFromStore<AppDatabaseSnapshot['pesanan'][number]>(tx, 'pesanan'),
    readAllFromStore<AppDatabaseSnapshot['pelanggan'][number]>(tx, 'pelanggan'),
    readAllFromStore<AppDatabaseSnapshot['saldoAwal'][number]>(tx, 'saldoAwal'),
    readAllFromStore<AppDatabaseSnapshot['penyesuaianKas'][number]>(tx, 'penyesuaianKas'),
    readAllFromStore<AppDatabaseSnapshot['opname'][number]>(tx, 'opname'),
  ]);

  // First-boot check: ensure standard COA & InfoUsaha exist
  const hasInfo = infoList.length > 0;
  const infoUsaha: InfoUsaha = hasInfo
    ? {
        ...createBlankInfoUsaha(infoList[0].preset || 'TAS_KANVAS'),
        ...infoList[0],
        chipsPengeluaran:
          infoList[0].chipsPengeluaran && infoList[0].chipsPengeluaran.length > 0
            ? infoList[0].chipsPengeluaran
            : createBlankInfoUsaha().chipsPengeluaran,
      }
    : createBlankInfoUsaha('TAS_KANVAS');

  // Ensure all standard COA codes are present while keeping custom/edited ones
  const mergedCoa = [...coa];
  if (mergedCoa.length === 0) {
    mergedCoa.push(...STANDARD_COA_LIST.map((c) => ({ ...c, aliases: [...c.aliases] })));
  } else {
    STANDARD_COA_LIST.forEach((std) => {
      if (!mergedCoa.some((c) => c.kode === std.kode || c.id === std.id)) {
        mergedCoa.push({ ...std, aliases: [...std.aliases] });
      }
    });
  }

  const finalRekening =
    rekening.length > 0
      ? rekening.slice().sort((a, b) => a.urutan - b.urutan)
      : DEFAULT_REKENING_LIST.map((r) => ({ ...r }));

  return {
    infoUsaha,
    rekening: finalRekening,
    coa: mergedCoa,
    bahan,
    model,
    produk,
    fotoProduk,
    transaksi,
    pembelianBahan,
    produksi,
    mutasiStok,
    piutang,
    pesanan,
    pelanggan,
    saldoAwal,
    penyesuaianKas,
    opname,
  };
}

export async function replaceFullSnapshot(snapshot: AppDatabaseSnapshot): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...STORE_NAMES], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);

    STORE_NAMES.forEach((name) => {
      tx.objectStore(name).clear();
    });

    tx.objectStore('infoUsaha').put(snapshot.infoUsaha);
    snapshot.rekening.forEach((r) => tx.objectStore('rekening').put(r));
    snapshot.coa.forEach((c) => tx.objectStore('coa').put(c));
    snapshot.bahan.forEach((b) => tx.objectStore('bahan').put(b));
    snapshot.model.forEach((m) => tx.objectStore('model').put(m));
    snapshot.produk.forEach((p) => tx.objectStore('produk').put(p));
    snapshot.fotoProduk.forEach((f) => tx.objectStore('fotoProduk').put(f));
    snapshot.transaksi.forEach((t) => tx.objectStore('transaksi').put(t));
    snapshot.pembelianBahan.forEach((pb) => tx.objectStore('pembelianBahan').put(pb));
    snapshot.produksi.forEach((pr) => tx.objectStore('produksi').put(pr));
    snapshot.mutasiStok.forEach((ms) => tx.objectStore('mutasiStok').put(ms));
    snapshot.piutang.forEach((pt) => tx.objectStore('piutang').put(pt));
    snapshot.pesanan.forEach((ps) => tx.objectStore('pesanan').put(ps));
    snapshot.pelanggan.forEach((pl) => tx.objectStore('pelanggan').put(pl));
    snapshot.saldoAwal.forEach((sa) => tx.objectStore('saldoAwal').put(sa));
    snapshot.penyesuaianKas.forEach((pk) => tx.objectStore('penyesuaianKas').put(pk));
    snapshot.opname.forEach((op) => tx.objectStore('opname').put(op));
  });
}

export async function putInStore<T extends { id: string }>(
  storeName: StoreName,
  items: T | T[]
): Promise<void> {
  const db = await openDatabase();
  const list = Array.isArray(items) ? items : [items];
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    const store = tx.objectStore(storeName);
    list.forEach((item) => store.put(item));
  });
}

export async function deleteFromStore(storeName: StoreName, id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(storeName).delete(id);
  });
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) {
      return JSON.parse(raw) as UserPreferences;
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: 'SEDERHANA',
    rekeningDefaultId: 'rek-kas',
    formatTanggal: 'dd/mm/yyyy',
    satuanUmum: ['pcs', 'meter', 'roll', 'lusin', 'kg', 'lembar'],
    namaCetakTag: '',
  };
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export async function estimateStorageUsage(): Promise<{
  usedBytes: number;
  quotaBytes: number;
  percentUsed: number;
}> {
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const used = est.usage || 0;
      const quota = est.quota || 50 * 1024 * 1024;
      return {
        usedBytes: used,
        quotaBytes: quota,
        percentUsed: quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0,
      };
    } catch {
      // fallback
    }
  }
  return { usedBytes: 0, quotaBytes: 50 * 1024 * 1024, percentUsed: 0 };
}

export function serializeSnapshotToJson(snapshot: AppDatabaseSnapshot): string {
  // Exclude raw Blob objects cleanly by omitting binary foto blobs or converting metadata
  const safe = {
    ...snapshot,
    fotoProduk: snapshot.fotoProduk.map((f) => ({
      ...f,
      blob: undefined,
    })),
  };
  return JSON.stringify(safe, null, 2);
}
