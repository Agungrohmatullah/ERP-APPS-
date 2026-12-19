import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import {
  AccountingLedgerResult,
  buildAccountingLedger,
} from '../engine/accountingEngine';
import { pokayokeService, SystemHealthReport } from '../engine/pokayokeService';
import { exportBackup17Excel } from '../excel/generator17';
import {
  createEmptySnapshot,
  estimateStorageUsage,
  serializeSnapshotToJson,
} from '../storage/indexeddb';
import { migrateLegacyDataForUser } from '../storage/migration';
import { createScopedStorage, ScopedStorage } from '../storage/scopedStorage';
import { buildPresetSnapshot, createDemoUMKMSnapshot } from '../storage/seedDemo';
import { createKanvasSyncEngine, SyncStatus } from '../storage/syncEngine';
import {
  AppDatabaseSnapshot,
  Bahan,
  ChipPengeluaran,
  COA,
  FotoProduk,
  GrupCOA,
  InfoUsaha,
  ModelProduk,
  MutasiStok,
  Opname,
  PageRoute,
  Pelanggan,
  PembelianBahan,
  PenyesuaianKas,
  Pesanan,
  Piutang,
  PresetUsaha,
  Produk,
  Produksi,
  Rekening,
  SaldoAwal,
  Transaksi,
  UserPreferences,
} from '../types/domain';
import { todayISO } from '../utils/format';
import { generateId } from '../utils/id';

export interface PengeluaranPrefill {
  query?: string;
  coaId?: string;
  grup?: GrupCOA;
  catatan?: string;
  nominal?: number;
}

interface AppContextValue {
  snapshot: AppDatabaseSnapshot;
  ledger: AccountingLedgerResult;
  health: SystemHealthReport;
  loading: boolean;
  userId: string;
  storage: ScopedStorage;
  syncStatus: SyncStatus;
  triggerSync: () => Promise<void>;
  estimateStorage: () => Promise<{ usedBytes: number; quotaBytes: number; percentUsed: number }>;
  serializeSnapshot: (snap: AppDatabaseSnapshot) => string;
  route: PageRoute;
  setRoute: (r: PageRoute) => void;
  pengeluaranPrefill: PengeluaranPrefill | null;
  clearPengeluaranPrefill: () => void;
  openPengeluaranWithPrefill: (prefill: PengeluaranPrefill) => void;
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;

  // Actions
  commitSnapshot: (updater: (prev: AppDatabaseSnapshot) => AppDatabaseSnapshot) => Promise<void>;
  restoreSnapshot: (next: AppDatabaseSnapshot) => Promise<void>;
  updateInfoUsaha: (patch: Partial<InfoUsaha>) => Promise<void>;
  toggleMode: () => Promise<void>;
  saveRekening: (rek: Rekening) => Promise<void>;
  deleteRekening: (id: string) => Promise<void>;
  saveChipPengeluaran: (chip: ChipPengeluaran) => Promise<void>;
  deleteChipPengeluaran: (id: string) => Promise<void>;
  saveCoa: (coa: COA) => Promise<void>;
  deleteCoa: (id: string) => Promise<void>;
  saveBahanBatch: (items: Bahan[], withStokAwal?: boolean) => Promise<void>;
  deleteBahan: (id: string) => Promise<void>;
  saveModel: (model: ModelProduk) => Promise<void>;
  deleteModel: (id: string) => Promise<void>;
  saveProdukWithPhotos: (
    produk: Produk,
    newPhotos: FotoProduk[],
    removedPhotoIds: string[],
    stokAwalQty?: number,
    hppAwal?: number
  ) => Promise<void>;
  deleteProduk: (id: string) => Promise<void>;
  addTransaksi: (tx: Omit<Transaksi, 'id' | 'refType' | 'refId'>) => Promise<void>;
  deleteTransaksiAtomic: (id: string) => Promise<void>;
  addPembelianBahan: (pb: Omit<PembelianBahan, 'id'>) => Promise<void>;
  lunasiPembelianBahan: (id: string, rekeningId: string, jumlah: number) => Promise<void>;
  addProduksi: (prod: Omit<Produksi, 'id'>) => Promise<void>;
  addMutasiProdukManual: (mut: Omit<MutasiStok, 'id' | 'timestamp' | 'itemType'>) => Promise<void>;
  deleteMutasiProdukAtomic: (id: string) => Promise<void>;
  addOpname: (op: Omit<Opname, 'id'>) => Promise<void>;
  addPelanggan: (plg: Omit<Pelanggan, 'id'> & { id?: string }) => Promise<Pelanggan>;
  addPesanan: (pes: Omit<Pesanan, 'id'>) => Promise<void>;
  bayarPiutang: (piutangId: string, rekeningId: string, jumlah: number) => Promise<void>;
  addPenyesuaianKas: (pk: Omit<PenyesuaianKas, 'id'>) => Promise<void>;
  saveSaldoAwalAll: (params: {
    rekeningList: Rekening[];
    bahanUpdates: { bahanId: string; qty: number; nilai: number }[];
    produkUpdates: { produkId: string; qty: number; hpp: number }[];
    saldoAwalCoa: SaldoAwal[];
  }) => Promise<void>;
  completeWizard: (params: {
    preset: PresetUsaha;
    nama: string;
    pemilik: string;
    alamat: string;
    kontak: string;
    logoDataUrl?: string;
    rekening: Rekening[];
    mode: 'SEDERHANA' | 'LENGKAP';
    starterBahan?: Bahan[];
  }) => Promise<void>;
  resetToCleanBusiness: () => Promise<void>;
  loadDemoData: () => Promise<void>;
  exportBackupNow: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth();
  const userId = user?.sub || '';

  const tokenRef = useRef<string | null>(token);
  tokenRef.current = token;

  const storage = useMemo(() => createScopedStorage(userId), [userId]);
  const syncManager = useMemo(
    () =>
      createKanvasSyncEngine({
        userId,
        getAccessToken: () => tokenRef.current,
        storeName: 'kanvasbuku',
        debounceMs: 1000,
      }),
    [userId]
  );

  const [snapshot, setSnapshot] = useState<AppDatabaseSnapshot>(() => createEmptySnapshot());
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => syncManager.getStatus());
  const [route, setRoute] = useState<PageRoute>('dashboard');
  const [pengeluaranPrefill, setPengeluaranPrefill] = useState<PengeluaranPrefill | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((cur) => (cur?.message === message ? null : cur));
      }, 3600);
    },
    []
  );

  // Subscribe to drivestash sync status and clean up manager on unmount / user change.
  useEffect(() => {
    const unsubscribe = syncManager.onStatusChange(setSyncStatus);
    return () => {
      unsubscribe();
      syncManager.destroy();
    };
  }, [syncManager]);

  const hydrateFromStorage = useCallback(async (): Promise<AppDatabaseSnapshot> => {
    const storedSnap = await syncManager.getRecord<AppDatabaseSnapshot>('snapshot');
    const storedPhotos = (await storage.get<FotoProduk[]>('fotoProduk_blobs')) || [];
    const storedPrefs = await syncManager.getRecord<UserPreferences>('preferences');

    const base = createEmptySnapshot();
    const merged: AppDatabaseSnapshot = storedSnap
      ? {
          ...base,
          ...storedSnap,
          infoUsaha: { ...base.infoUsaha, ...storedSnap.infoUsaha },
          rekening: storedSnap.rekening?.length ? storedSnap.rekening : base.rekening,
          coa: storedSnap.coa?.length ? storedSnap.coa : base.coa,
          fotoProduk: storedPhotos,
        }
      : { ...base, fotoProduk: storedPhotos };

    if (storedPrefs) {
      merged.infoUsaha.mode = storedPrefs.mode || merged.infoUsaha.mode;
      merged.infoUsaha.formatTanggal =
        storedPrefs.formatTanggal || merged.infoUsaha.formatTanggal;
      if (storedPrefs.namaCetakTag) {
        merged.infoUsaha.namaCetakTag = storedPrefs.namaCetakTag;
      }
    }
    return merged;
  }, [storage, syncManager]);

  const persistSnapshotToScoped = useCallback(
    async (next: AppDatabaseSnapshot) => {
      const snapshotWithoutBlobs: AppDatabaseSnapshot = {
        ...next,
        fotoProduk: [],
      };
      const prefs: UserPreferences = {
        mode: next.infoUsaha.mode,
        rekeningDefaultId:
          next.rekening.find((r) => r.isDefault)?.id || next.rekening[0]?.id || 'rek-kas',
        formatTanggal: next.infoUsaha.formatTanggal,
        satuanUmum: next.infoUsaha.satuanUmum,
        namaCetakTag: next.infoUsaha.namaCetakTag || next.infoUsaha.nama,
      };
      await Promise.all([
        storage.set('fotoProduk_blobs', next.fotoProduk),
        syncManager.putRecord('snapshot', snapshotWithoutBlobs),
        syncManager.putRecord('products', next.produk),
        syncManager.putRecord('preferences', prefs),
      ]);
    },
    [storage, syncManager]
  );

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    (async () => {
      try {
        await migrateLegacyDataForUser(userId, syncManager, storage);
        const loaded = await hydrateFromStorage();
        if (!mounted) return;
        setSnapshot(loaded);
        if (
          !loaded.infoUsaha.setupSelesai &&
          loaded.transaksi.length === 0 &&
          loaded.produk.length === 0
        ) {
          setRoute('setup-wizard');
        }
        // Pull any newer remote state from Google Drive appDataFolder on startup.
        if (navigator.onLine && tokenRef.current) {
          await syncManager.syncNow();
          const afterSync = await hydrateFromStorage();
          if (!mounted) return;
          setSnapshot(afterSync);
          if (
            afterSync.infoUsaha.setupSelesai ||
            afterSync.transaksi.length > 0 ||
            afterSync.produk.length > 0
          ) {
            setRoute((cur) => (cur === 'setup-wizard' ? 'dashboard' : cur));
          }
        }
      } catch (err) {
        console.error('Gagal memuat database lokal per-akun:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [userId, storage, syncManager, hydrateFromStorage]);

  const triggerSync = useCallback(async () => {
    await syncManager.syncNow();
    const afterSync = await hydrateFromStorage();
    setSnapshot(afterSync);
  }, [syncManager, hydrateFromStorage]);

  const ledger = useMemo(() => buildAccountingLedger(snapshot), [snapshot]);
  const health = useMemo(
    () => pokayokeService.evaluateSystemHealth(snapshot, ledger),
    [snapshot, ledger]
  );

  const commitSnapshot = useCallback(
    async (updater: (prev: AppDatabaseSnapshot) => AppDatabaseSnapshot) => {
      let nextSnap!: AppDatabaseSnapshot;
      setSnapshot((prev) => {
        nextSnap = updater(prev);
        return nextSnap;
      });
      await persistSnapshotToScoped(nextSnap);
    },
    [persistSnapshotToScoped]
  );

  const restoreSnapshot = useCallback(
    async (next: AppDatabaseSnapshot) => {
      setSnapshot(next);
      await persistSnapshotToScoped(next);
    },
    [persistSnapshotToScoped]
  );

  const updateInfoUsaha = useCallback(
    async (patch: Partial<InfoUsaha>) => {
      await commitSnapshot((prev) => ({
        ...prev,
        infoUsaha: { ...prev.infoUsaha, ...patch, updatedAt: todayISO() },
      }));
    },
    [commitSnapshot]
  );

  const toggleMode = useCallback(async () => {
    await commitSnapshot((prev) => ({
      ...prev,
      infoUsaha: {
        ...prev.infoUsaha,
        mode: prev.infoUsaha.mode === 'SEDERHANA' ? 'LENGKAP' : 'SEDERHANA',
      },
    }));
  }, [commitSnapshot]);

  const saveRekening = useCallback(
    async (rek: Rekening) => {
      await commitSnapshot((prev) => {
        let list = prev.rekening.slice();
        if (rek.isDefault) {
          list = list.map((r) => ({ ...r, isDefault: false }));
        }
        const idx = list.findIndex((r) => r.id === rek.id);
        if (idx >= 0) list[idx] = rek;
        else list.push(rek);
        return { ...prev, rekening: list.sort((a, b) => a.urutan - b.urutan) };
      });
    },
    [commitSnapshot]
  );

  const deleteRekening = useCallback(
    async (id: string) => {
      await commitSnapshot((prev) => ({
        ...prev,
        rekening: prev.rekening.filter((r) => r.id !== id),
      }));
    },
    [commitSnapshot]
  );

  const saveChipPengeluaran = useCallback(
    async (chip: ChipPengeluaran) => {
      await commitSnapshot((prev) => {
        const list = prev.infoUsaha.chipsPengeluaran.slice();
        const idx = list.findIndex((c) => c.id === chip.id);
        if (idx >= 0) list[idx] = chip;
        else list.push(chip);
        return {
          ...prev,
          infoUsaha: { ...prev.infoUsaha, chipsPengeluaran: list },
        };
      });
    },
    [commitSnapshot]
  );

  const deleteChipPengeluaran = useCallback(
    async (id: string) => {
      await commitSnapshot((prev) => ({
        ...prev,
        infoUsaha: {
          ...prev.infoUsaha,
          chipsPengeluaran: prev.infoUsaha.chipsPengeluaran.filter((c) => c.id !== id),
        },
      }));
    },
    [commitSnapshot]
  );

  const saveCoa = useCallback(
    async (coa: COA) => {
      await commitSnapshot((prev) => {
        const list = prev.coa.slice();
        const idx = list.findIndex((c) => c.id === coa.id);
        if (idx >= 0) list[idx] = coa;
        else list.push(coa);
        return { ...prev, coa: list.sort((a, b) => a.kode.localeCompare(b.kode)) };
      });
    },
    [commitSnapshot]
  );

  const deleteCoa = useCallback(
    async (id: string) => {
      await commitSnapshot((prev) => ({
        ...prev,
        coa: prev.coa.filter((c) => c.id !== id),
      }));
    },
    [commitSnapshot]
  );

  const saveBahanBatch = useCallback(
    async (items: Bahan[], withStokAwal = true) => {
      await commitSnapshot((prev) => {
        const bahanMap = new Map(prev.bahan.map((b) => [b.id, b]));
        let mutasi = prev.mutasiStok.slice();
        const now = Date.now();
        items.forEach((b, idx) => {
          bahanMap.set(b.id, b);
          if (withStokAwal && b.stokAwalQty > 0) {
            mutasi = mutasi.filter(
              (m) => !(m.itemType === 'BAHAN' && m.itemId === b.id && m.jenis === 'AWAL')
            );
            mutasi.push({
              id: `mut-awal-bhn-${b.id}`,
              tanggal: todayISO(),
              timestamp: now + idx,
              itemType: 'BAHAN',
              itemId: b.id,
              jenis: 'AWAL',
              qty: b.stokAwalQty,
              nilai: b.stokAwalNilai,
              refType: 'STOK_AWAL',
              refId: b.id,
              keterangan: `Stok awal ${b.nama}`,
            });
          }
        });
        return {
          ...prev,
          bahan: Array.from(bahanMap.values()),
          mutasiStok: mutasi,
        };
      });
    },
    [commitSnapshot]
  );

  const deleteBahan = useCallback(
    async (id: string) => {
      await commitSnapshot((prev) => ({
        ...prev,
        bahan: prev.bahan.filter((b) => b.id !== id),
        mutasiStok: prev.mutasiStok.filter(
          (m) => !(m.itemType === 'BAHAN' && m.itemId === id)
        ),
      }));
    },
    [commitSnapshot]
  );

  const saveModel = useCallback(
    async (model: ModelProduk) => {
      await commitSnapshot((prev) => {
        const list = prev.model.slice();
        const idx = list.findIndex((m) => m.id === model.id);
        if (idx >= 0) list[idx] = model;
        else list.push(model);
        return { ...prev, model: list };
      });
    },
    [commitSnapshot]
  );

  const deleteModel = useCallback(
    async (id: string) => {
      await commitSnapshot((prev) => ({
        ...prev,
        model: prev.model.filter((m) => m.id !== id),
      }));
    },
    [commitSnapshot]
  );

  const saveProdukWithPhotos = useCallback(
    async (
      produk: Produk,
      newPhotos: FotoProduk[],
      removedPhotoIds: string[],
      stokAwalQty?: number,
      hppAwal?: number
    ) => {
      await commitSnapshot((prev) => {
        const produkList = prev.produk.slice();
        const idx = produkList.findIndex((p) => p.id === produk.id);
        if (idx >= 0) produkList[idx] = produk;
        else produkList.push(produk);

        let fotos = prev.fotoProduk.filter((f) => !removedPhotoIds.includes(f.id));
        newPhotos.forEach((nf) => {
          const fIdx = fotos.findIndex((f) => f.id === nf.id);
          if (fIdx >= 0) fotos[fIdx] = nf;
          else fotos.push(nf);
        });
        // Update urutan & namaFile foto
        fotos = fotos.map((f) => {
          if (f.produkId !== produk.id) return f;
          const galIdx = produk.galeriIds.indexOf(f.id);
          const seq = galIdx >= 0 ? galIdx + 1 : f.urutan;
          return {
            ...f,
            urutan: seq,
            namaFile: `${produk.sku}_${String(seq).padStart(2, '0')}.jpg`,
          };
        });

        let mutasi = prev.mutasiStok.slice();
        if (stokAwalQty !== undefined) {
          mutasi = mutasi.filter(
            (m) => !(m.itemType === 'PRODUK' && m.itemId === produk.id && m.jenis === 'AWAL')
          );
          if (stokAwalQty > 0) {
            mutasi.push({
              id: `mut-awal-prd-${produk.id}`,
              tanggal: todayISO(),
              timestamp: Date.now(),
              itemType: 'PRODUK',
              itemId: produk.id,
              jenis: 'AWAL',
              qty: stokAwalQty,
              nilai: Math.round(stokAwalQty * (hppAwal || 0)),
              refType: 'STOK_AWAL',
              refId: produk.id,
              keterangan: `Stok awal ${produk.nama} (${produk.varian})`,
            });
          }
        }

        return {
          ...prev,
          produk: produkList,
          fotoProduk: fotos,
          mutasiStok: mutasi,
        };
      });
    },
    [commitSnapshot]
  );

  const deleteProduk = useCallback(
    async (id: string) => {
      await commitSnapshot((prev) => ({
        ...prev,
        produk: prev.produk.filter((p) => p.id !== id),
        fotoProduk: prev.fotoProduk.filter((f) => f.produkId !== id),
        mutasiStok: prev.mutasiStok.filter(
          (m) => !(m.itemType === 'PRODUK' && m.itemId === id)
        ),
      }));
    },
    [commitSnapshot]
  );

  const addTransaksi = useCallback(
    async (tx: Omit<Transaksi, 'id' | 'refType' | 'refId'>) => {
      const id = generateId('tx');
      await commitSnapshot((prev) => ({
        ...prev,
        rekening: prev.rekening.map((r) =>
          r.id === tx.rekeningId
            ? { ...r, frekuensiPakai: (r.frekuensiPakai || 0) + 1 }
            : r
        ),
        transaksi: [
          {
            ...tx,
            id,
            refType: 'TRANSAKSI',
            refId: id,
          },
          ...prev.transaksi,
        ],
      }));
    },
    [commitSnapshot]
  );

  const deleteTransaksiAtomic = useCallback(
    async (id: string) => {
      await commitSnapshot((prev) => ({
        ...prev,
        transaksi: prev.transaksi.filter((t) => t.id !== id),
      }));
    },
    [commitSnapshot]
  );

  const addPembelianBahan = useCallback(
    async (pb: Omit<PembelianBahan, 'id'>) => {
      const id = generateId('pb');
      const now = Date.now();
      await commitSnapshot((prev) => {
        const mutasiBaru: MutasiStok[] = pb.items.map((it, idx) => ({
          id: generateId(`mut-pb-${idx}`),
          tanggal: pb.tanggal,
          timestamp: now + idx,
          itemType: 'BAHAN',
          itemId: it.bahanId,
          jenis: 'MASUK',
          qty: it.qty,
          nilai: it.subtotal,
          refType: 'PEMBELIAN_BAHAN',
          refId: id,
          keterangan: `Beli bahan${pb.pemasok ? `: ${pb.pemasok}` : ''}`,
        }));

        const updatedBahan = prev.bahan.map((b) => {
          const item = pb.items.find((x) => x.bahanId === b.id);
          return item ? { ...b, hargaTerakhir: item.hargaSatuan } : b;
        });

        return {
          ...prev,
          bahan: updatedBahan,
          pembelianBahan: [{ ...pb, id }, ...prev.pembelianBahan],
          mutasiStok: [...prev.mutasiStok, ...mutasiBaru],
        };
      });
    },
    [commitSnapshot]
  );

  const lunasiPembelianBahan = useCallback(
    async (id: string, rekeningId: string, jumlah: number) => {
      await commitSnapshot((prev) => {
        const pb = prev.pembelianBahan.find((x) => x.id === id);
        if (!pb) return prev;
        const sisa = Math.max(0, pb.total - pb.dibayar);
        const bayar = Math.min(sisa, Math.max(0, jumlah));
        if (bayar <= 0) return prev;
        const newDibayar = pb.dibayar + bayar;
        const statusBayar = newDibayar >= pb.total ? 'LUNAS' : 'SEBAGIAN';
        const txId = generateId('tx-utang');
        return {
          ...prev,
          pembelianBahan: prev.pembelianBahan.map((x) =>
            x.id === id ? { ...x, dibayar: newDibayar, statusBayar } : x
          ),
          transaksi: [
            {
              id: txId,
              tanggal: todayISO(),
              coaId: '2101',
              rekeningId,
              nominal: bayar,
              catatan: `Bayar utang pembelian bahan${pb.pemasok ? ` (${pb.pemasok})` : ''}`,
              grupAkuntansi: 'PEMBAYARAN_UTANG_PIUTANG',
              refType: 'PELUNASAN_UTANG',
              refId: id,
              jenis: 'KELUAR',
            },
            ...prev.transaksi,
          ],
        };
      });
    },
    [commitSnapshot]
  );

  const addProduksi = useCallback(
    async (prod: Omit<Produksi, 'id'>) => {
      const id = generateId('prod');
      const now = Date.now();
      await commitSnapshot((prev) => {
        const model = prev.model.find((m) => m.id === prod.modelId);
        const bahanMap = new Map(prev.bahan.map((b) => [b.id, b]));
        const mutasiBaru: MutasiStok[] = [];

        if (model) {
          model.boms.forEach((bi, idx) => {
            const b = bahanMap.get(bi.bahanId);
            const qtyUsed = bi.qty * prod.qty;
            const nilai = Math.round(qtyUsed * (b?.hargaTerakhir || 0));
            mutasiBaru.push({
              id: generateId(`mut-prb-${idx}`),
              tanggal: prod.tanggal,
              timestamp: now + idx,
              itemType: 'BAHAN',
              itemId: bi.bahanId,
              jenis: 'KELUAR',
              qty: qtyUsed,
              nilai,
              refType: 'PRODUKSI',
              refId: id,
              keterangan: `Produksi ${model.nama} (${prod.qty} pcs)`,
            });
          });
        }

        if (prod.produkId) {
          mutasiBaru.push({
            id: generateId('mut-prp'),
            tanggal: prod.tanggal,
            timestamp: now + 50,
            itemType: 'PRODUK',
            itemId: prod.produkId,
            jenis: 'MASUK',
            qty: prod.qty,
            nilai: prod.hppTotal,
            refType: 'PRODUKSI',
            refId: id,
            keterangan: `Hasil produksi ${model?.nama || ''} (${prod.qty} pcs)`,
          });
        }

        return {
          ...prev,
          produksi: [{ ...prod, id }, ...prev.produksi],
          mutasiStok: [...prev.mutasiStok, ...mutasiBaru],
        };
      });
    },
    [commitSnapshot]
  );

  const addMutasiProdukManual = useCallback(
    async (mut: Omit<MutasiStok, 'id' | 'timestamp' | 'itemType'>) => {
      const id = generateId('mut-prd');
      await commitSnapshot((prev) => ({
        ...prev,
        mutasiStok: [
          ...prev.mutasiStok,
          {
            ...mut,
            id,
            timestamp: Date.now(),
            itemType: 'PRODUK',
          },
        ],
      }));
    },
    [commitSnapshot]
  );

  const deleteMutasiProdukAtomic = useCallback(
    async (id: string) => {
      await commitSnapshot((prev) => ({
        ...prev,
        mutasiStok: prev.mutasiStok.filter((m) => m.id !== id),
      }));
    },
    [commitSnapshot]
  );

  const addOpname = useCallback(
    async (op: Omit<Opname, 'id'>) => {
      const id = generateId('opn');
      await commitSnapshot((prev) => {
        const mutasiBaru: MutasiStok | null =
          op.selisih !== 0
            ? {
                id: generateId('mut-opn'),
                tanggal: op.tanggal,
                timestamp: Date.now(),
                itemType: op.itemType,
                itemId: op.itemId,
                jenis: 'PENYESUAIAN',
                qty: op.selisih,
                nilai: Math.abs(op.nilaiSelisih),
                refType: 'OPNAME',
                refId: id,
                keterangan: `Opname (${op.selisih > 0 ? '+' : ''}${op.selisih}): ${op.alasan}`,
              }
            : null;
        return {
          ...prev,
          opname: [{ ...op, id }, ...prev.opname],
          mutasiStok: mutasiBaru ? [...prev.mutasiStok, mutasiBaru] : prev.mutasiStok,
        };
      });
    },
    [commitSnapshot]
  );

  const addPelanggan = useCallback(
    async (plg: Omit<Pelanggan, 'id'> & { id?: string }): Promise<Pelanggan> => {
      const item: Pelanggan = {
        id: plg.id || generateId('plg'),
        nama: plg.nama,
        kontak: plg.kontak,
        alamat: plg.alamat,
      };
      await commitSnapshot((prev) => {
        const list = prev.pelanggan.slice();
        const idx = list.findIndex((p) => p.id === item.id);
        if (idx >= 0) list[idx] = item;
        else list.push(item);
        return { ...prev, pelanggan: list };
      });
      return item;
    },
    [commitSnapshot]
  );

  const addPesanan = useCallback(
    async (pes: Omit<Pesanan, 'id'>) => {
      const id = generateId('pes');
      const now = Date.now();
      await commitSnapshot((prev) => {
        const plg = prev.pelanggan.find((p) => p.id === pes.pelangganId);
        const produkMap = new Map(prev.produk.map((p) => [p.id, p]));
        const mutasiBaru: MutasiStok[] = pes.items.map((it, idx) => {
          const p = produkMap.get(it.produkId);
          const unitHpp = p?.hppAwal || Math.round(it.hargaNormal * 0.55);
          return {
            id: generateId(`mut-pes-${idx}`),
            tanggal: pes.tanggal,
            timestamp: now + idx,
            itemType: 'PRODUK',
            itemId: it.produkId,
            jenis: 'KELUAR',
            qty: it.qty,
            nilai: unitHpp * it.qty,
            refType: 'PESANAN',
            refId: id,
            keterangan: `Terjual ke ${plg?.nama || 'Pelanggan'}`,
          };
        });

        const piutangBaru: Piutang | null =
          pes.total > pes.dibayar
            ? {
                id: generateId('ptg'),
                pelangganId: pes.pelangganId,
                pesananId: id,
                tanggal: pes.tanggal,
                nominal: pes.total,
                dibayar: pes.dibayar,
                status: 'BELUM_LUNAS',
              }
            : null;

        return {
          ...prev,
          pesanan: [{ ...pes, id }, ...prev.pesanan],
          mutasiStok: [...prev.mutasiStok, ...mutasiBaru],
          piutang: piutangBaru ? [piutangBaru, ...prev.piutang] : prev.piutang,
        };
      });
    },
    [commitSnapshot]
  );

  const bayarPiutang = useCallback(
    async (piutangId: string, rekeningId: string, jumlah: number) => {
      await commitSnapshot((prev) => {
        const pt = prev.piutang.find((x) => x.id === piutangId);
        if (!pt) return prev;
        const sisa = Math.max(0, pt.nominal - pt.dibayar);
        const bayar = Math.min(sisa, Math.max(0, jumlah));
        if (bayar <= 0) return prev;
        const newDibayar = pt.dibayar + bayar;
        const status = newDibayar >= pt.nominal ? 'LUNAS' : 'BELUM_LUNAS';
        const plg = prev.pelanggan.find((p) => p.id === pt.pelangganId);
        const txId = generateId('tx-piutang');
        return {
          ...prev,
          piutang: prev.piutang.map((x) =>
            x.id === piutangId ? { ...x, dibayar: newDibayar, status } : x
          ),
          transaksi: [
            {
              id: txId,
              tanggal: todayISO(),
              coaId: '1201',
              rekeningId,
              nominal: bayar,
              catatan: `Terima cicilan/pelunasan piutang ${plg?.nama || ''}`.trim(),
              grupAkuntansi: 'PEMBAYARAN_UTANG_PIUTANG',
              refType: 'PELUNASAN_PIUTANG',
              refId: piutangId,
              jenis: 'MASUK',
            },
            ...prev.transaksi,
          ],
        };
      });
    },
    [commitSnapshot]
  );

  const addPenyesuaianKas = useCallback(
    async (pk: Omit<PenyesuaianKas, 'id'>) => {
      const id = generateId('pk');
      await commitSnapshot((prev) => ({
        ...prev,
        penyesuaianKas: [{ ...pk, id }, ...prev.penyesuaianKas],
      }));
    },
    [commitSnapshot]
  );

  const saveSaldoAwalAll = useCallback(
    async (params: {
      rekeningList: Rekening[];
      bahanUpdates: { bahanId: string; qty: number; nilai: number }[];
      produkUpdates: { produkId: string; qty: number; hpp: number }[];
      saldoAwalCoa: SaldoAwal[];
    }) => {
      await commitSnapshot((prev) => {
        let mutasi = prev.mutasiStok.filter((m) => m.jenis !== 'AWAL');
        const now = Date.now();

        const updatedBahan = prev.bahan.map((b, idx) => {
          const upd = params.bahanUpdates.find((u) => u.bahanId === b.id);
          if (!upd) return b;
          if (upd.qty > 0) {
            mutasi.push({
              id: `mut-awal-bhn-${b.id}`,
              tanggal: todayISO(),
              timestamp: now + idx,
              itemType: 'BAHAN',
              itemId: b.id,
              jenis: 'AWAL',
              qty: upd.qty,
              nilai: upd.nilai,
              refType: 'STOK_AWAL',
              refId: b.id,
              keterangan: `Stok awal ${b.nama}`,
            });
          }
          return { ...b, stokAwalQty: upd.qty, stokAwalNilai: upd.nilai };
        });

        const updatedProduk = prev.produk.map((p, idx) => {
          const upd = params.produkUpdates.find((u) => u.produkId === p.id);
          if (!upd) return p;
          if (upd.qty > 0) {
            mutasi.push({
              id: `mut-awal-prd-${p.id}`,
              tanggal: todayISO(),
              timestamp: now + 500 + idx,
              itemType: 'PRODUK',
              itemId: p.id,
              jenis: 'AWAL',
              qty: upd.qty,
              nilai: Math.round(upd.qty * upd.hpp),
              refType: 'STOK_AWAL',
              refId: p.id,
              keterangan: `Stok awal ${p.nama} (${p.varian})`,
            });
          }
          return { ...p, stokAwalQty: upd.qty, hppAwal: upd.hpp };
        });

        return {
          ...prev,
          rekening: params.rekeningList,
          bahan: updatedBahan,
          produk: updatedProduk,
          mutasiStok: mutasi,
          saldoAwal: params.saldoAwalCoa,
        };
      });
    },
    [commitSnapshot]
  );

  const completeWizard = useCallback(
    async (params: {
      preset: PresetUsaha;
      nama: string;
      pemilik: string;
      alamat: string;
      kontak: string;
      logoDataUrl?: string;
      rekening: Rekening[];
      mode: 'SEDERHANA' | 'LENGKAP';
      starterBahan?: Bahan[];
    }) => {
      const next = buildPresetSnapshot(params.preset, {
        namaUsaha: params.nama,
        pemilik: params.pemilik,
        alamat: params.alamat,
        kontak: params.kontak,
        logoDataUrl: params.logoDataUrl,
        rekening: params.rekening,
        mode: params.mode,
      });
      if (params.starterBahan && params.starterBahan.length > 0) {
        next.bahan = params.starterBahan;
        params.starterBahan.forEach((b, idx) => {
          if (b.stokAwalQty > 0) {
            next.mutasiStok.push({
              id: `mut-awal-bhn-${b.id}`,
              tanggal: todayISO(),
              timestamp: 1000 + idx,
              itemType: 'BAHAN',
              itemId: b.id,
              jenis: 'AWAL',
              qty: b.stokAwalQty,
              nilai: b.stokAwalNilai,
              refType: 'STOK_AWAL',
              refId: b.id,
              keterangan: `Stok awal ${b.nama}`,
            });
          }
        });
      }
      await syncManager.putRecord('setup', params);
      await restoreSnapshot(next);
      setRoute('dashboard');
      showToast('Usaha Anda siap digunakan. Neraca Selisih = Rp 0.');
    },
    [restoreSnapshot, showToast, syncManager]
  );

  const resetToCleanBusiness = useCallback(async () => {
    const clean = createEmptySnapshot();
    clean.infoUsaha.nama = snapshot.infoUsaha.isDemo ? 'Usaha Saya' : snapshot.infoUsaha.nama;
    clean.infoUsaha.setupSelesai = true;
    clean.infoUsaha.isDemo = false;
    await restoreSnapshot(clean);
    showToast('Data dikosongkan ke kondisi bersih. Saldo & Neraca Selisih = Rp 0.');
  }, [restoreSnapshot, showToast, snapshot.infoUsaha.isDemo, snapshot.infoUsaha.nama]);

  const loadDemoData = useCallback(async () => {
    const demo = createDemoUMKMSnapshot();
    await restoreSnapshot(demo);
    setRoute('dashboard');
    showToast('Data contoh Studio Kanvas Nusantara berhasil dimuat.');
  }, [restoreSnapshot, showToast]);

  const exportBackupNow = useCallback(async () => {
    await exportBackup17Excel(snapshot);
    await updateInfoUsaha({ backupTerakhir: todayISO() });
    showToast('Cadangan 17 sheet (.xlsx) berhasil diunduh.');
  }, [showToast, snapshot, updateInfoUsaha]);

  const openPengeluaranWithPrefill = useCallback((prefill: PengeluaranPrefill) => {
    setPengeluaranPrefill(prefill);
    setRoute('pengeluaran-cepat');
  }, []);

  const clearPengeluaranPrefill = useCallback(() => {
    setPengeluaranPrefill(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        snapshot,
        ledger,
        health,
        loading,
        userId,
        storage,
        syncStatus,
        triggerSync,
        estimateStorage: estimateStorageUsage,
        serializeSnapshot: serializeSnapshotToJson,
        route,
        setRoute,
        pengeluaranPrefill,
        clearPengeluaranPrefill,
        openPengeluaranWithPrefill,
        toast,
        showToast,
        commitSnapshot,
        restoreSnapshot,
        updateInfoUsaha,
        toggleMode,
        saveRekening,
        deleteRekening,
        saveChipPengeluaran,
        deleteChipPengeluaran,
        saveCoa,
        deleteCoa,
        saveBahanBatch,
        deleteBahan,
        saveModel,
        deleteModel,
        saveProdukWithPhotos,
        deleteProduk,
        addTransaksi,
        deleteTransaksiAtomic,
        addPembelianBahan,
        lunasiPembelianBahan,
        addProduksi,
        addMutasiProdukManual,
        deleteMutasiProdukAtomic,
        addOpname,
        addPelanggan,
        addPesanan,
        bayarPiutang,
        addPenyesuaianKas,
        saveSaldoAwalAll,
        completeWizard,
        resetToCleanBusiness,
        loadDemoData,
        exportBackupNow,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
