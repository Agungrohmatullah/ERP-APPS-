import React, { useMemo, useState } from 'react';
import { Download, Edit3, Plus, Trash2, Upload } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { ComboboxOption, SearchableCombobox } from '../components/SearchableCombobox';
import { pokayokeService } from '../engine/pokayokeService';
import { downloadTemplateResepBOM } from '../excel/templates';
import { BomItem, ModelProduk } from '../types/domain';
import { formatAngka, formatRupiah } from '../utils/format';
import { deterministicId } from '../utils/id';

export const MasterModelBOM: React.FC = () => {
  const { snapshot, saveModel, deleteModel, setRoute, showToast } = useApp();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nama, setNama] = useState('');
  const [kategori, setKategori] = useState('Tas Kanvas');
  const [boms, setBoms] = useState<BomItem[]>([]);
  const [pickBahanId, setPickBahanId] = useState('');
  const [pickQty, setPickQty] = useState('1');
  const [error, setError] = useState('');

  const bahanMap = useMemo(() => new Map(snapshot.bahan.map((b) => [b.id, b])), [snapshot.bahan]);

  const bahanOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.bahan.map((b) => ({
        id: b.id,
        label: b.nama,
        sublabel: `Satuan: ${b.satuan} · Harga terakhir ${formatRupiah(b.hargaTerakhir)}`,
      })),
    [snapshot.bahan]
  );

  const startEdit = (m: ModelProduk) => {
    setEditingId(m.id);
    setNama(m.nama);
    setKategori(m.kategori);
    setBoms(m.boms.map((x) => ({ ...x })));
    setError('');
  };

  const resetForm = () => {
    setEditingId(null);
    setNama('');
    setKategori('Tas Kanvas');
    setBoms([]);
    setPickBahanId('');
    setPickQty('1');
    setError('');
  };

  const handleAddBomLine = () => {
    const qty = Number(pickQty) || 0;
    if (!pickBahanId || qty <= 0) return;
    setBoms((prev) => {
      const idx = prev.findIndex((x) => x.bahanId === pickBahanId);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, qty } : x));
      }
      return [...prev, { bahanId: pickBahanId, qty }];
    });
    setPickBahanId('');
    setPickQty('1');
  };

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!nama.trim()) {
      setError('Nama model wajib diisi.');
      return;
    }
    const dup = pokayokeService.validateDuplicateNamaModel(
      nama,
      snapshot.model,
      editingId || undefined
    );
    if (dup) {
      setError(dup.message);
      return;
    }
    const model: ModelProduk = {
      id: editingId || deterministicId('mod', nama),
      nama: nama.trim(),
      kategori: kategori.trim() || 'Umum',
      boms,
    };
    await saveModel(model);
    showToast(`Model "${model.nama}" & resep BOM tersimpan.`);
    resetForm();
  };

  const estimateBomHpp = (items: BomItem[]) =>
    items.reduce((s, bi) => {
      const b = bahanMap.get(bi.bahanId);
      return s + bi.qty * (b?.hargaTerakhir || 0);
    }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Model & Resep BOM</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tentukan takaran bahan baku per 1 pcs produk. Digunakan otomatis untuk hitung HPP & potong stok saat produksi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadTemplateResepBOM(snapshot)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            <span>Template Resep BOM (3 Sheet)</span>
          </button>
          <button
            type="button"
            onClick={() => setRoute('upload-excel')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-teal-700" />
            <span>Unggah Resep (.xlsx)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveModel}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 self-start"
        >
          <h2 className="text-base font-bold text-slate-900">
            {editingId ? 'Edit Model & Resep' : 'Tambah Model Baru'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Model</label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Misal: Tote Bag Kanvas Daily"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
              <input
                type="text"
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                placeholder="Tas Kanvas / Pouch / Apron"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2.5">
            <div className="text-xs font-semibold text-slate-800">Tambah Bahan ke Resep (per 1 pcs)</div>
            <SearchableCombobox
              placeholder="Cari bahan baku..."
              options={bahanOptions}
              value={pickBahanId}
              onChange={setPickBahanId}
            />
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.01"
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
                placeholder="Qty"
                className="w-28 h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={handleAddBomLine}
                className="flex-1 h-10 rounded-xl border border-teal-700 text-xs font-semibold text-teal-800 hover:bg-teal-50 inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Masukkan ke Resep</span>
              </button>
            </div>
          </div>

          {/* BOM lines */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Komposisi Resep ({boms.length} bahan)</span>
              <span className="font-mono-num font-bold text-teal-800">
                Est. HPP Bahan: {formatRupiah(estimateBomHpp(boms))}
              </span>
            </div>
            {boms.length === 0 ? (
              <div className="text-[11px] text-slate-500">Belum ada bahan ditambahkan ke resep.</div>
            ) : (
              <div className="divide-y divide-slate-200">
                {boms.map((bi, idx) => {
                  const b = bahanMap.get(bi.bahanId);
                  return (
                    <div key={bi.bahanId} className="py-1.5 flex items-center justify-between text-xs">
                      <span>{b?.nama || bi.bahanId}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-semibold">
                          {formatAngka(bi.qty)} {b?.satuan || ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => setBoms((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {error && <div className="text-xs font-semibold text-red-600">{error}</div>}

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 h-10 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
            >
              {editingId ? 'Simpan Perubahan Model' : 'Simpan Model & Resep'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
            )}
          </div>
        </form>

        {/* List Models */}
        <div className="lg:col-span-7 space-y-3">
          {snapshot.model.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Belum ada Model & Resep BOM. Buat di sebelah kiri atau unggah Template Resep BOM 3 Sheet.
            </div>
          ) : (
            snapshot.model.map((m) => {
              const estCost = estimateBomHpp(m.boms);
              return (
                <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-teal-700 font-semibold">{m.kategori}</div>
                      <h3 className="text-base font-bold text-slate-900">{m.nama}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono-num font-bold text-slate-800">
                        Est. HPP Bahan: {formatRupiah(estCost)}/pcs
                      </span>
                      <button
                        type="button"
                        onClick={() => startEdit(m)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteModel(m.id);
                          showToast(`Model "${m.nama}" dihapus.`);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {m.boms.length === 0 ? (
                    <div className="text-xs text-amber-700 font-medium">
                      Belum ada komposisi bahan BOM (Pokayoke akan mengingatkan sebelum produksi).
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-600 pt-1 border-t border-slate-100">
                      {m.boms.map((bi) => {
                        const b = bahanMap.get(bi.bahanId);
                        return (
                          <div key={bi.bahanId} className="flex justify-between pr-2">
                            <span className="truncate">{b?.nama || bi.bahanId}</span>
                            <span className="font-mono-num font-semibold text-slate-900">
                              {formatAngka(bi.qty)} {b?.satuan || ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
