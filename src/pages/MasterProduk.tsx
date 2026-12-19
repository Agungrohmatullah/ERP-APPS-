import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Edit3,
  FolderArchive,
  History,
  ImagePlus,
  Package,
  Plus,
  Printer,
  Star,
  Trash2,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { CatalogExportModal } from '../components/CatalogExportModal';
import { ComboboxOption, SearchableCombobox } from '../components/SearchableCombobox';
import { StockTraceModal } from '../components/StockTraceModal';
import { TagPrintModal } from '../components/TagPrintModal';
import { pokayokeService } from '../engine/pokayokeService';
import { estimateStorageUsage } from '../storage/indexeddb';
import { FotoProduk, Produk, StatusProduk } from '../types/domain';
import { formatAngka, formatRupiah } from '../utils/format';
import { buildAutoSKU, generateId } from '../utils/id';

interface TempPhoto {
  id: string;
  blob: Blob;
  previewUrl: string;
  mime: string;
  namaFile: string;
}

async function compressImageFile(file: File, maxDim = 1200): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          resolve(blob || file);
        },
        'image/jpeg',
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal memproses gambar'));
    };
    img.src = url;
  });
}

export const MasterProduk: React.FC = () => {
  const { snapshot, ledger, saveProdukWithPhotos, deleteProduk, showToast } = useApp();

  // Filter states via SearchableCombobox
  const [filterKategori, setFilterKategori] = useState('');
  const [filterModel, setFilterModel] = useState('');
  const [filterProdukId, setFilterProdukId] = useState('');

  // Form states
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sku, setSku] = useState('');
  const [nama, setNama] = useState('');
  const [modelId, setModelId] = useState('');
  const [kategori, setKategori] = useState('Tas Kanvas');
  const [varian, setVarian] = useState('');
  const [hargaNormal, setHargaNormal] = useState('');
  const [hargaPromo, setHargaPromo] = useState('');
  const [stokMinimum, setStokMinimum] = useState('5');
  const [berat, setBerat] = useState('350');
  const [deskripsi, setDeskripsi] = useState('');
  const [status, setStatus] = useState<StatusProduk>('AKTIF');
  const [stokAwalQty, setStokAwalQty] = useState('0');
  const [hppAwal, setHppAwal] = useState('0');
  const [photos, setPhotos] = useState<TempPhoto[]>([]);
  const [fotoUtamaId, setFotoUtamaId] = useState<string>('');
  const [removedPhotoIds, setRemovedPhotoIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  // Modals & Storage Indicator
  const [traceProdukId, setTraceProdukId] = useState<string | null>(null);
  const [printTagProductIds, setPrintTagProductIds] = useState<string[] | null>(null);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [storageInfo, setStorageInfo] = useState({ usedBytes: 0, quotaBytes: 50 * 1024 * 1024, percentUsed: 0 });

  useEffect(() => {
    void estimateStorageUsage().then(setStorageInfo);
  }, [snapshot.fotoProduk.length, snapshot.produk.length]);

  // Blob URL cache for grid display
  const photoUrlMap = useMemo(() => {
    const map: Record<string, string> = {};
    snapshot.fotoProduk.forEach((f) => {
      try {
        map[f.id] = URL.createObjectURL(f.blob);
      } catch {
        // ignore
      }
    });
    return map;
  }, [snapshot.fotoProduk]);

  useEffect(() => {
    return () => {
      Object.values(photoUrlMap).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [photoUrlMap]);

  const kategoriOptions: ComboboxOption[] = useMemo(() => {
    const cats = Array.from(
      new Set([
        'Tas Kanvas',
        'Pouch',
        'Apron',
        'Tote Bag',
        ...snapshot.produk.map((p) => p.kategori),
        ...snapshot.model.map((m) => m.kategori),
      ].filter(Boolean))
    );
    return cats.map((c) => ({ id: c, label: c }));
  }, [snapshot.model, snapshot.produk]);

  const modelOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.model.map((m) => ({
        id: m.id,
        label: m.nama,
        sublabel: `Kategori: ${m.kategori} · ${m.boms.length} bahan BOM`,
      })),
    [snapshot.model]
  );

  const produkSearchOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.produk.map((p) => ({
        id: p.id,
        label: `${p.sku} · ${p.nama}`,
        sublabel: `${p.kategori} · ${p.varian}`,
        badge: formatRupiah(p.hargaNormal),
      })),
    [snapshot.produk]
  );

  const filteredProducts = useMemo(() => {
    return snapshot.produk.filter((p) => {
      if (filterProdukId && p.id !== filterProdukId) return false;
      if (filterKategori && p.kategori !== filterKategori) return false;
      if (filterModel && p.modelId !== filterModel) return false;
      return true;
    });
  }, [filterKategori, filterModel, filterProdukId, snapshot.produk]);

  const openNewForm = () => {
    setEditingId(null);
    const defaultModel = snapshot.model[0];
    const defaultCat = defaultModel?.kategori || 'Tas Kanvas';
    const autoSku = buildAutoSKU(
      defaultCat,
      defaultModel?.nama || '',
      snapshot.produk.map((p) => p.sku)
    );
    setSku(autoSku);
    setNama('');
    setModelId(defaultModel?.id || '');
    setKategori(defaultCat);
    setVarian('');
    setHargaNormal('');
    setHargaPromo('');
    setStokMinimum('5');
    setBerat('350');
    setDeskripsi('');
    setStatus('AKTIF');
    setStokAwalQty('0');
    setHppAwal('0');
    setPhotos([]);
    setFotoUtamaId('');
    setRemovedPhotoIds([]);
    setError('');
    setShowForm(true);
  };

  const openEditForm = (p: Produk) => {
    setEditingId(p.id);
    setSku(p.sku);
    setNama(p.nama);
    setModelId(p.modelId);
    setKategori(p.kategori);
    setVarian(p.varian);
    setHargaNormal(String(p.hargaNormal || 0));
    setHargaPromo(p.hargaPromo ? String(p.hargaPromo) : '');
    setStokMinimum(String(p.stokMinimum || 0));
    setBerat(p.berat ? String(p.berat) : '');
    setDeskripsi(p.deskripsi);
    setStatus(p.status);
    setStokAwalQty(String(p.stokAwalQty || 0));
    setHppAwal(String(p.hppAwal || 0));
    const existingFotos = snapshot.fotoProduk
      .filter((f) => f.produkId === p.id)
      .sort((a, b) => a.urutan - b.urutan)
      .map((f) => ({
        id: f.id,
        blob: f.blob,
        previewUrl: URL.createObjectURL(f.blob),
        mime: f.mime,
        namaFile: f.namaFile,
      }));
    setPhotos(existingFotos);
    setFotoUtamaId(p.fotoUtamaId || existingFotos[0]?.id || '');
    setRemovedPhotoIds([]);
    setError('');
    setShowForm(true);
  };

  const handlePhotoDrop = async (files: FileList | null) => {
    if (!files) return;
    const added: TempPhoto[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const compressed = await compressImageFile(file, 1200);
      const id = generateId('foto');
      added.push({
        id,
        blob: compressed,
        previewUrl: URL.createObjectURL(compressed),
        mime: 'image/jpeg',
        namaFile: `${sku || 'PRD'}_${String(photos.length + added.length + 1).padStart(2, '0')}.jpg`,
      });
    }
    setPhotos((prev) => {
      const merged = [...prev, ...added];
      if (!fotoUtamaId && merged[0]) setFotoUtamaId(merged[0].id);
      return merged;
    });
  };

  const movePhoto = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= photos.length) return;
    setPhotos((prev) => {
      const copy = prev.slice();
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    setRemovedPhotoIds((prev) => [...prev, id]);
    if (fotoUtamaId === id) {
      const rest = photos.filter((p) => p.id !== id);
      setFotoUtamaId(rest[0]?.id || '');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanSku = sku.trim().toUpperCase();
    const dupErr = pokayokeService.validateDuplicateSKU(
      cleanSku,
      snapshot.produk,
      editingId || undefined
    );
    if (dupErr) {
      setError(dupErr.message);
      return;
    }
    if (!nama.trim()) {
      setError('Nama produk wajib diisi.');
      return;
    }

    const produkId = editingId || generateId('prd');
    const galeriIds = photos.map((p) => p.id);
    const primaryId = fotoUtamaId && galeriIds.includes(fotoUtamaId) ? fotoUtamaId : galeriIds[0];

    const produkObj: Produk = {
      id: produkId,
      sku: cleanSku,
      nama: nama.trim(),
      modelId,
      kategori: kategori.trim() || 'Umum',
      varian: varian.trim() || 'Standar',
      hargaNormal: Number(hargaNormal) || 0,
      hargaPromo: Number(hargaPromo) > 0 ? Number(hargaPromo) : undefined,
      stokMinimum: Number(stokMinimum) || 0,
      berat: Number(berat) > 0 ? Number(berat) : undefined,
      deskripsi: deskripsi.trim(),
      fotoUtamaId: primaryId,
      galeriIds,
      status,
      stokAwalQty: Number(stokAwalQty) || 0,
      hppAwal: Number(hppAwal) || 0,
    };

    const fotoEntities: FotoProduk[] = photos.map((ph, idx) => ({
      id: ph.id,
      produkId,
      blob: ph.blob,
      mime: ph.mime,
      urutan: idx + 1,
      namaFile: `${cleanSku}_${String(idx + 1).padStart(2, '0')}.jpg`,
    }));

    await saveProdukWithPhotos(
      produkObj,
      fotoEntities,
      removedPhotoIds,
      editingId ? undefined : Number(stokAwalQty) || 0,
      editingId ? undefined : Number(hppAwal) || 0
    );

    setShowForm(false);
    showToast(`Produk ${cleanSku} (${produkObj.nama}) tersimpan.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Produk Jadi & Katalog</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola SKU unik, foto terkompresi lokal, cetak tag QR, dan ekspor katalog marketplace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrintTagProductIds(filteredProducts.map((p) => p.id))}
            disabled={filteredProducts.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-teal-700" />
            <span>Cetak Tag Batch</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCatalogModal(true)}
            disabled={snapshot.produk.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <FolderArchive className="w-3.5 h-3.5 text-teal-700" />
            <span>Ekspor Katalog & ZIP</span>
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Produk</span>
          </button>
        </div>
      </div>

      {/* Filter & Storage Quota Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4">
          <SearchableCombobox
            label="Cari Produk / SKU"
            placeholder="Ketik SKU atau nama produk..."
            options={produkSearchOptions}
            value={filterProdukId}
            onChange={setFilterProdukId}
            allowEmpty
            emptyLabel="Semua Produk"
          />
        </div>
        <div className="md:col-span-3">
          <SearchableCombobox
            label="Filter Kategori"
            placeholder="Semua Kategori"
            options={kategoriOptions}
            value={filterKategori}
            onChange={setFilterKategori}
            allowEmpty
            emptyLabel="Semua Kategori"
          />
        </div>
        <div className="md:col-span-3">
          <SearchableCombobox
            label="Filter Model"
            placeholder="Semua Model"
            options={modelOptions}
            value={filterModel}
            onChange={setFilterModel}
            allowEmpty
            emptyLabel="Semua Model"
          />
        </div>
        <div className="md:col-span-2 text-right text-[11px] text-slate-500">
          <div>Memori Lokal (IndexedDB)</div>
          <div className="font-mono-num font-semibold text-slate-800 mt-0.5">
            {(storageInfo.usedBytes / (1024 * 1024)).toFixed(1)} MB ({storageInfo.percentUsed}%)
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
            <div className="h-full bg-teal-700" style={{ width: `${Math.max(3, storageInfo.percentUsed)}%` }} />
          </div>
        </div>
      </div>

      {/* Form Tambah / Edit Produk */}
      {showForm && (
        <form onSubmit={handleSave} className="rounded-2xl border border-teal-200 bg-white p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">
              {editingId ? 'Edit Produk & Galeri Foto' : 'Tambah Produk Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900"
            >
              Tutup
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">SKU Unik</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-num font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const mod = snapshot.model.find((m) => m.id === modelId);
                    setSku(
                      buildAutoSKU(
                        kategori,
                        mod?.nama || '',
                        snapshot.produk.filter((p) => p.id !== editingId).map((p) => p.sku)
                      )
                    );
                  }}
                  className="px-2.5 rounded-xl border border-slate-200 text-[11px] font-semibold text-teal-800 hover:bg-teal-50"
                >
                  Auto
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Produk</label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Tote Bag Kanvas Daily"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <SearchableCombobox
                label="Model (Resep BOM)"
                options={modelOptions}
                value={modelId}
                onChange={(id) => {
                  setModelId(id);
                  const m = snapshot.model.find((x) => x.id === id);
                  if (m) {
                    setKategori(m.kategori);
                    if (!editingId) {
                      setSku(
                        buildAutoSKU(
                          m.kategori,
                          m.nama,
                          snapshot.produk.map((p) => p.sku)
                        )
                      );
                    }
                  }
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
              <input
                type="text"
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Varian / Warna</label>
              <input
                type="text"
                value={varian}
                onChange={(e) => setVarian(e.target.value)}
                placeholder="Broken White / Hitam"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Harga Normal (Rp)</label>
              <input
                type="number"
                value={hargaNormal}
                onChange={(e) => setHargaNormal(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Harga Promo (opsional)</label>
              <input
                type="number"
                value={hargaPromo}
                onChange={(e) => setHargaPromo(e.target.value)}
                placeholder="Kosongkan jika tidak promo"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-num"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stok Min</label>
                <input
                  type="number"
                  value={stokMinimum}
                  onChange={(e) => setStokMinimum(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Berat (gr)</label>
                <input
                  type="number"
                  value={berat}
                  onChange={(e) => setBerat(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-200 text-xs font-mono-num"
                />
              </div>
            </div>
          </div>

          {!editingId && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stok Awal Qty (opsional)</label>
                <input
                  type="number"
                  value={stokAwalQty}
                  onChange={(e) => setStokAwalQty(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">HPP per Unit (Rp)</label>
                <input
                  type="number"
                  value={hppAwal}
                  onChange={(e) => setHppAwal(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono-num"
                />
              </div>
              <div className="text-[11px] text-slate-600 flex items-center">
                Stok awal langsung tercatat di Kartu Stok Produk & diseimbangkan ke Modal Awal (Neraca = 0).
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi Marketplace</label>
              <textarea
                rows={2}
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                placeholder="Bahan kanvas tebal, jahitan rapi..."
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status Produk</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusProduk)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
              >
                <option value="AKTIF">AKTIF (Tampil di katalog & kasir)</option>
                <option value="ARSIP">ARSIP (Disembunyikan)</option>
              </select>
            </div>
          </div>

          {/* Photo Multi-Upload Drag & Drop */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-800">
              Galeri Foto Produk (Kompresi otomatis maks 1200px ke IndexedDB lokal)
            </label>
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handlePhotoDrop(e.dataTransfer.files);
              }}
              className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 cursor-pointer hover:border-teal-600"
            >
              <ImagePlus className="w-6 h-6 text-teal-700 mb-1.5" />
              <span className="text-xs font-semibold text-slate-800">
                Klik atau seret banyak foto produk ke sini
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5">
                Otomatis dinamai {sku || 'SKU'}_01.jpg, {sku || 'SKU'}_02.jpg saat ekspor ZIP.
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void handlePhotoDrop(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>

            {photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                {photos.map((ph, idx) => {
                  const isMain = fotoUtamaId === ph.id || (!fotoUtamaId && idx === 0);
                  return (
                    <div
                      key={ph.id}
                      className={`rounded-xl border p-1.5 bg-white space-y-1.5 ${
                        isMain ? 'border-teal-700 ring-2 ring-teal-700/15' : 'border-slate-200'
                      }`}
                    >
                      <img
                        src={ph.previewUrl}
                        alt={ph.namaFile}
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <div className="text-[10px] font-mono-num text-slate-600 truncate">
                        {sku || 'SKU'}_{String(idx + 1).padStart(2, '0')}.jpg
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => setFotoUtamaId(ph.id)}
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold inline-flex items-center gap-0.5 ${
                            isMain ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <Star className="w-2.5 h-2.5" />
                          <span>{isMain ? 'Utama' : 'Set'}</span>
                        </button>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, -1)}
                            className="p-1 text-slate-500 hover:text-slate-900"
                          >
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, 1)}
                            className="p-1 text-slate-500 hover:text-slate-900"
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePhoto(ph.id)}
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {error && <div className="text-xs font-semibold text-red-600">{error}</div>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Simpan Produk
            </button>
          </div>
        </form>
      )}

      {/* Grid Produk Modern */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-800">
            Belum ada produk. Tambah produk atau unggah template.
          </div>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Produk Pertama</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredProducts.map((p) => {
            const stok = ledger.produkStockMap[p.id]?.saldoAkhir ?? 0;
            const lowStock = stok <= p.stokMinimum;
            const fotos = snapshot.fotoProduk
              .filter((f) => f.produkId === p.id)
              .sort((a, b) => a.urutan - b.urutan);
            const primary = fotos.find((f) => f.id === p.fotoUtamaId) || fotos[0];
            const imgUrl = primary ? photoUrlMap[primary.id] : undefined;
            const hasPromo = Boolean(p.hargaPromo && p.hargaPromo > 0 && p.hargaPromo < p.hargaNormal);

            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-44 bg-slate-100 flex items-center justify-center overflow-hidden">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={p.nama}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                        <Package className="w-8 h-8 mb-1" />
                        <span className="text-[11px] font-mono-num">{p.sku}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-mono-num font-bold text-teal-800">{p.sku}</span>
                      <span>{p.kategori} · {fotos.length} foto</span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {p.nama}
                    </h3>
                    <div className="text-xs text-slate-500">Varian: {p.varian}</div>

                    <div className="pt-1 flex items-baseline justify-between gap-2">
                      <div>
                        {hasPromo ? (
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-base font-bold font-mono-num text-teal-800">
                              {formatRupiah(p.hargaPromo!)}
                            </span>
                            <span className="text-[11px] line-through font-mono-num text-slate-400">
                              {formatRupiah(p.hargaNormal)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-base font-bold font-mono-num text-slate-900">
                            {formatRupiah(p.hargaNormal)}
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-xs font-mono-num font-bold flex items-center gap-1 ${
                          stok < 0
                            ? 'text-red-600'
                            : lowStock
                            ? 'text-amber-700'
                            : 'text-slate-800'
                        }`}
                      >
                        {lowStock && <AlertTriangle className="w-3.5 h-3.5" />}
                        <span>Stok: {formatAngka(stok)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTraceProdukId(p.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <History className="w-3 h-3 text-teal-700" />
                    <span>Lacak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintTagProductIds([p.id])}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Printer className="w-3 h-3 text-teal-700" />
                    <span>Tag</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(p)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70"
                    title="Edit produk"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteProduk(p.id);
                      showToast(`Produk ${p.sku} dihapus.`);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                    title="Hapus produk"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {traceProdukId && (
        <StockTraceModal
          open={Boolean(traceProdukId)}
          onClose={() => setTraceProdukId(null)}
          itemType="PRODUK"
          itemId={traceProdukId}
          onOpenPrintTag={(id) => {
            setTraceProdukId(null);
            setPrintTagProductIds([id]);
          }}
        />
      )}

      {printTagProductIds && (
        <TagPrintModal
          open={Boolean(printTagProductIds)}
          onClose={() => setPrintTagProductIds(null)}
          initialProductIds={printTagProductIds}
        />
      )}

      <CatalogExportModal
        open={showCatalogModal}
        onClose={() => setShowCatalogModal(false)}
      />
    </div>
  );
};
