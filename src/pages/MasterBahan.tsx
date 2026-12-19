import React, { useMemo, useState } from 'react';
import { Download, History, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { StockTraceModal } from '../components/StockTraceModal';
import { pokayokeService } from '../engine/pokayokeService';
import { downloadTemplateBahanBaku } from '../excel/templates';
import { Bahan } from '../types/domain';
import { formatAngka, formatRupiah } from '../utils/format';
import { deterministicId, generateId } from '../utils/id';

interface DraftBahanRow {
  tempId: string;
  nama: string;
  satuan: string;
  hargaTerakhir: number;
  stokAwalQty: number;
  stokAwalNilai: number;
}

export const MasterBahan: React.FC = () => {
  const { snapshot, ledger, saveBahanBatch, deleteBahan, setRoute, showToast } = useApp();
  const [inputMode, setInputMode] = useState<'SINGLE' | 'MULTI'>('SINGLE');
  const [search, setSearch] = useState('');
  const [traceId, setTraceId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Single mode state
  const [nama, setNama] = useState('');
  const [satuan, setSatuan] = useState('meter');
  const [harga, setHarga] = useState('');
  const [stokQty, setStokQty] = useState('');
  const [stokNilai, setStokNilai] = useState('');

  // Multi-row mode state
  const [multiRows, setMultiRows] = useState<DraftBahanRow[]>([
    { tempId: 'r1', nama: '', satuan: 'meter', hargaTerakhir: 0, stokAwalQty: 0, stokAwalNilai: 0 },
    { tempId: 'r2', nama: '', satuan: 'pcs', hargaTerakhir: 0, stokAwalQty: 0, stokAwalNilai: 0 },
    { tempId: 'r3', nama: '', satuan: 'roll', hargaTerakhir: 0, stokAwalQty: 0, stokAwalNilai: 0 },
  ]);

  const filteredBahan = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.bahan.filter((b) =>
      !q ? true : `${b.nama} ${b.satuan}`.toLowerCase().includes(q)
    );
  }, [search, snapshot.bahan]);

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!nama.trim()) {
      setError('Nama bahan wajib diisi.');
      return;
    }
    const dup = pokayokeService.validateDuplicateNamaBahan(nama, snapshot.bahan);
    if (dup) {
      setError(dup.message);
      return;
    }
    const h = Number(harga) || 0;
    const q = Number(stokQty) || 0;
    const n = stokNilai ? Number(stokNilai) || 0 : Math.round(q * h);
    const item: Bahan = {
      id: deterministicId('bhn', nama),
      nama: nama.trim(),
      satuan: satuan.trim() || 'pcs',
      hargaTerakhir: h,
      stokAwalQty: q,
      stokAwalNilai: n,
    };
    await saveBahanBatch([item], true);
    setNama('');
    setHarga('');
    setStokQty('');
    setStokNilai('');
    showToast(`Bahan "${item.nama}" tersimpan.`);
  };

  const handleSaveMulti = async () => {
    setError('');
    const valid = multiRows.filter((r) => r.nama.trim().length > 0);
    if (valid.length === 0) {
      setError('Isi minimal satu baris nama bahan.');
      return;
    }
    const seen = new Set<string>();
    for (const r of valid) {
      const low = r.nama.trim().toLowerCase();
      if (seen.has(low)) {
        setError(`Ada duplikat nama "${r.nama}" di daftar input.`);
        return;
      }
      seen.add(low);
      const dup = pokayokeService.validateDuplicateNamaBahan(r.nama, snapshot.bahan);
      if (dup) {
        setError(dup.message);
        return;
      }
    }
    const items: Bahan[] = valid.map((r) => ({
      id: deterministicId('bhn', r.nama),
      nama: r.nama.trim(),
      satuan: r.satuan.trim() || 'pcs',
      hargaTerakhir: r.hargaTerakhir || 0,
      stokAwalQty: r.stokAwalQty || 0,
      stokAwalNilai:
        r.stokAwalNilai > 0
          ? r.stokAwalNilai
          : Math.round((r.stokAwalQty || 0) * (r.hargaTerakhir || 0)),
    }));
    await saveBahanBatch(items, true);
    setMultiRows([
      { tempId: generateId('r'), nama: '', satuan: 'meter', hargaTerakhir: 0, stokAwalQty: 0, stokAwalNilai: 0 },
      { tempId: generateId('r'), nama: '', satuan: 'pcs', hargaTerakhir: 0, stokAwalQty: 0, stokAwalNilai: 0 },
    ]);
    showToast(`${items.length} bahan baku & kartu stok awalnya tersimpan.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master Bahan Baku</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tambah bahan satu per satu, sekaligus banyak baris, atau unggah lewat templat Excel.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadTemplateBahanBaku()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            <span>Template Bahan Baku (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => setRoute('upload-excel')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-teal-700" />
            <span>Unggah Bahan (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Mode Switch + Input Panel */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setInputMode('SINGLE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                inputMode === 'SINGLE' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Input 1 Bahan
            </button>
            <button
              type="button"
              onClick={() => setInputMode('MULTI')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                inputMode === 'MULTI' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Input Banyak Sekaligus (Multi-Baris)
            </button>
          </div>
        </div>

        {inputMode === 'SINGLE' ? (
          <form onSubmit={handleSaveSingle} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Bahan</label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Contoh: Kain Kanvas Marsoto"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Satuan</label>
              <select
                value={satuan}
                onChange={(e) => setSatuan(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              >
                {snapshot.infoUsaha.satuanUmum.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Harga/Satuan (Rp)</label>
              <input
                type="number"
                value={harga}
                onChange={(e) => setHarga(e.target.value)}
                placeholder="0"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Stok Awal Qty</label>
              <input
                type="number"
                value={stokQty}
                onChange={(e) => setStokQty(e.target.value)}
                placeholder="0"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Bahan</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-2">Nama Bahan</th>
                    <th className="py-2 pr-2">Satuan</th>
                    <th className="py-2 pr-2">Harga Satuan (Rp)</th>
                    <th className="py-2 pr-2">Stok Awal Qty</th>
                    <th className="py-2 pr-2">Stok Awal Nilai (Rp)</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {multiRows.map((r, idx) => (
                    <tr key={r.tempId}>
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          value={r.nama}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMultiRows((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, nama: val } : x))
                            );
                          }}
                          placeholder={`Bahan #${idx + 1}`}
                          className="w-full min-w-[160px] h-9 px-2.5 rounded-lg border border-slate-200"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          value={r.satuan}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMultiRows((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, satuan: val } : x))
                            );
                          }}
                          className="w-20 h-9 px-2.5 rounded-lg border border-slate-200"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          value={r.hargaTerakhir || ''}
                          onChange={(e) => {
                            const h = Number(e.target.value) || 0;
                            setMultiRows((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, hargaTerakhir: h, stokAwalNilai: Math.round(x.stokAwalQty * h) }
                                  : x
                              )
                            );
                          }}
                          className="w-28 h-9 px-2.5 rounded-lg border border-slate-200 font-mono-num text-right"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          value={r.stokAwalQty || ''}
                          onChange={(e) => {
                            const q = Number(e.target.value) || 0;
                            setMultiRows((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, stokAwalQty: q, stokAwalNilai: Math.round(q * x.hargaTerakhir) }
                                  : x
                              )
                            );
                          }}
                          className="w-24 h-9 px-2.5 rounded-lg border border-slate-200 font-mono-num text-right"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          value={r.stokAwalNilai || ''}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0;
                            setMultiRows((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, stokAwalNilai: v } : x))
                            );
                          }}
                          className="w-32 h-9 px-2.5 rounded-lg border border-slate-200 font-mono-num text-right"
                        />
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setMultiRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setMultiRows((prev) => [
                    ...prev,
                    { tempId: generateId('r'), nama: '', satuan: 'pcs', hargaTerakhir: 0, stokAwalQty: 0, stokAwalNilai: 0 },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Baris</span>
              </button>
              <button
                type="button"
                onClick={handleSaveMulti}
                className="rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Simpan Semua Baris
              </button>
            </div>
          </div>
        )}

        {error && <div className="text-xs font-semibold text-red-600">{error}</div>}
      </div>

      {/* Tabel Daftar Bahan & Kartu Stok */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Daftar Bahan Baku & Stok Saat Ini ({filteredBahan.length})
          </h2>
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari bahan..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </div>

        {filteredBahan.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Belum ada bahan baku. Tambahkan menggunakan form di atas atau unggah templat Excel.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3">Nama Bahan</th>
                  <th className="py-2.5 pr-3">Satuan</th>
                  <th className="py-2.5 pr-3 text-right">Harga Terakhir</th>
                  <th className="py-2.5 pr-3 text-right">Stok Tersedia</th>
                  <th className="py-2.5 pr-3 text-right">Nilai Stok</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBahan.map((b) => {
                  const card = ledger.bahanStockMap[b.id];
                  const stok = card?.saldoAkhir ?? 0;
                  const nilai = card?.nilaiAkhir ?? 0;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{b.nama}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{b.satuan}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num">
                        {formatRupiah(b.hargaTerakhir)}
                      </td>
                      <td
                        className={`py-2.5 pr-3 text-right font-mono-num font-bold ${
                          stok < 0 ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {formatAngka(stok)} {b.satuan}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num text-slate-700">
                        {formatRupiah(nilai)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => setTraceId(b.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-50"
                        >
                          <History className="w-3 h-3" />
                          <span>Lacak</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteBahan(b.id);
                            showToast(`Bahan "${b.nama}" dihapus.`);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {traceId && (
        <StockTraceModal
          open={Boolean(traceId)}
          onClose={() => setTraceId(null)}
          itemType="BAHAN"
          itemId={traceId}
        />
      )}
    </div>
  );
};
