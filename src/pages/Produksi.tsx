import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Factory, Search } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { AccountSelector } from '../components/AccountSelector';
import { ComboboxOption, SearchableCombobox } from '../components/SearchableCombobox';
import { pokayokeService } from '../engine/pokayokeService';
import { formatAngka, formatRupiah, formatTanggalDisplay, todayISO } from '../utils/format';

export const ProduksiPage: React.FC = () => {
  const { snapshot, ledger, addProduksi, setRoute, showToast } = useApp();
  const defaultRekId =
    snapshot.rekening.find((r) => r.isDefault)?.id || snapshot.rekening[0]?.id || '';

  const [modelId, setModelId] = useState(snapshot.model[0]?.id || '');
  const [produkId, setProdukId] = useState('');
  const [qty, setQty] = useState('10');
  const [tanggal, setTanggal] = useState(todayISO());
  const [upah, setUpah] = useState('0');
  const [rekeningUpahId, setRekeningUpahId] = useState(defaultRekId);
  const [bayarUpahLangsung, setBayarUpahLangsung] = useState(true);
  const [catatan, setCatatan] = useState('');
  const [searchHistory, setSearchHistory] = useState('');
  const [error, setError] = useState('');

  const modelMap = useMemo(() => new Map(snapshot.model.map((m) => [m.id, m])), [snapshot.model]);
  const bahanMap = useMemo(() => new Map(snapshot.bahan.map((b) => [b.id, b])), [snapshot.bahan]);
  const produkMap = useMemo(() => new Map(snapshot.produk.map((p) => [p.id, p])), [snapshot.produk]);

  const modelOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.model.map((m) => ({
        id: m.id,
        label: m.nama,
        sublabel: `${m.kategori} · ${m.boms.length} bahan BOM`,
      })),
    [snapshot.model]
  );

  const produkOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.produk
        .filter((p) => !modelId || p.modelId === modelId)
        .map((p) => ({
          id: p.id,
          label: `${p.sku} · ${p.nama} (${p.varian})`,
          sublabel: `Stok kini: ${ledger.produkStockMap[p.id]?.saldoAkhir ?? 0} pcs`,
        })),
    [ledger.produkStockMap, modelId, snapshot.produk]
  );

  const selectedModel = modelMap.get(modelId);
  const qtyNum = Math.max(0, Number(qty) || 0);
  const upahNum = Math.max(0, Number(upah) || 0);

  const bomRequirements = useMemo(() => {
    if (!selectedModel) return [];
    return selectedModel.boms.map((bi) => {
      const b = bahanMap.get(bi.bahanId);
      const needed = bi.qty * qtyNum;
      const available = ledger.bahanStockMap[bi.bahanId]?.saldoAkhir ?? 0;
      const estNilai = Math.round(needed * (b?.hargaTerakhir || 0));
      return {
        bahan: b,
        bahanId: bi.bahanId,
        perUnit: bi.qty,
        needed,
        available,
        kurang: needed > available,
        estNilai,
      };
    });
  }, [bahanMap, ledger.bahanStockMap, qtyNum, selectedModel]);

  const totalBahanCost = bomRequirements.reduce((s, r) => s + r.estNilai, 0);
  const hppTotal = totalBahanCost + upahNum;
  const hppPerUnit = qtyNum > 0 ? Math.round(hppTotal / qtyNum) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const bomErr = pokayokeService.validateModelHasBOM(selectedModel);
    if (bomErr) {
      setError(bomErr.message);
      return;
    }
    if (qtyNum <= 0) {
      setError('Jumlah produksi harus lebih dari 0.');
      return;
    }
    for (const req of bomRequirements) {
      if (req.kurang && req.bahan) {
        const stokErr = pokayokeService.validateStokBahanCukup(req.bahan, req.available, req.needed);
        if (stokErr) {
          setError(stokErr.message);
          return;
        }
      }
    }

    await addProduksi({
      tanggal,
      modelId: selectedModel!.id,
      produkId: produkId || undefined,
      qty: qtyNum,
      upahProduksi: upahNum,
      rekeningUpahId: upahNum > 0 && bayarUpahLangsung ? rekeningUpahId : undefined,
      hppTotal,
      catatan: catatan.trim() || undefined,
    });

    setCatatan('');
    showToast(`Produksi ${qtyNum} pcs ${selectedModel!.nama} berhasil dicatat. Bahan baku terpotong & HPP = ${formatRupiah(hppTotal)}.`);
  };

  const filteredHistory = useMemo(() => {
    const q = searchHistory.trim().toLowerCase();
    return snapshot.produksi.filter((pr) => {
      if (!q) return true;
      const mNama = modelMap.get(pr.modelId)?.nama || '';
      const pSku = pr.produkId ? produkMap.get(pr.produkId)?.sku || '' : '';
      return `${mNama} ${pSku} ${pr.catatan || ''} ${pr.tanggal}`.toLowerCase().includes(q);
    });
  }, [modelMap, produkMap, searchHistory, snapshot.produksi]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Produksi (Resep BOM)</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Potong stok bahan baku otomatis sesuai resep BOM, tambah stok produk jadi, dan hitung HPP total.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SearchableCombobox
              label="Pilih Model Produk (BOM)"
              options={modelOptions}
              value={modelId}
              onChange={(id) => {
                setModelId(id);
                setProdukId('');
                setError('');
              }}
            />
            <SearchableCombobox
              label="Masukkan ke Stok Produk SKU (opsional)"
              placeholder="Pilih varian SKU tujuan..."
              options={produkOptions}
              value={produkId}
              onChange={setProdukId}
              allowEmpty
              emptyLabel="Tidak ditautkan ke SKU tertentu"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jumlah Produksi (pcs)</label>
              <input
                type="number"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono-num font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Upah Produksi Total (Rp)</label>
              <input
                type="number"
                value={upah}
                onChange={(e) => setUpah(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono-num"
              />
            </div>
          </div>

          {upahNum > 0 && (
            <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bayarUpahLangsung}
                  onChange={(e) => setBayarUpahLangsung(e.target.checked)}
                />
                <span>Upah produksi dibayar langsung dari rekening (jika tidak, masuk Utang Usaha 2101)</span>
              </label>
              {bayarUpahLangsung && (
                <AccountSelector
                  label="Rekening Pembayar Upah"
                  value={rekeningUpahId}
                  onChange={setRekeningUpahId}
                  nominalKeluar={upahNum}
                />
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Batch</label>
            <input
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Contoh: Batch jahit minggu ke-3"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </div>

        {/* Preview BOM & Pokayoke */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Kebutuhan Bahan Baku ({qtyNum} pcs)</h2>

          {!selectedModel ? (
            <div className="text-xs text-slate-500">Pilih model untuk melihat takaran bahan.</div>
          ) : selectedModel.boms.length === 0 ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 space-y-2">
              <div className="font-bold">Model ini belum memiliki resep BOM!</div>
              <button
                type="button"
                onClick={() => setRoute('master-model')}
                className="font-semibold text-teal-800 underline"
              >
                Atur Resep BOM Sekarang →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {bomRequirements.map((r) => (
                <div key={r.bahanId} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {r.bahan?.nama || r.bahanId}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Stok tersedia: {formatAngka(r.available)} {r.bahan?.satuan || ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono-num font-bold ${
                        r.kurang ? 'text-red-600' : 'text-slate-900'
                      }`}
                    >
                      Butuh {formatAngka(r.needed)} {r.bahan?.satuan || ''}
                    </div>
                    {r.kurang && (
                      <div className="text-[10px] font-semibold text-red-600">
                        Kurang {formatAngka(r.needed - r.available)}!
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Total Biaya Bahan:</span>
              <span className="font-mono-num font-semibold">{formatRupiah(totalBahanCost)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Upah Produksi:</span>
              <span className="font-mono-num font-semibold">{formatRupiah(upahNum)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-900">
              <span>HPP Total ({formatRupiah(hppPerUnit)}/pcs):</span>
              <span className="font-mono-num text-teal-800">{formatRupiah(hppTotal)}</span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">{error}</div>
                <button
                  type="button"
                  onClick={() => setRoute('beli-bahan')}
                  className="text-teal-800 font-semibold underline"
                >
                  Buka Beli Bahan →
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 inline-flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Simpan Produksi</span>
          </button>
        </div>
      </form>

      {/* Riwayat Produksi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Factory className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-bold text-slate-900">Riwayat Produksi</h2>
          </div>
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchHistory}
              onChange={(e) => setSearchHistory(e.target.value)}
              placeholder="Cari model, SKU, atau catatan..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">Belum ada catatan produksi.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Tanggal</th>
                  <th className="py-2 pr-3">Model & Produk SKU</th>
                  <th className="py-2 pr-3 text-right">Qty</th>
                  <th className="py-2 pr-3 text-right">Upah</th>
                  <th className="py-2 pr-3 text-right">HPP Total</th>
                  <th className="py-2">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((pr) => {
                  const mod = modelMap.get(pr.modelId);
                  const prod = pr.produkId ? produkMap.get(pr.produkId) : undefined;
                  return (
                    <tr key={pr.id}>
                      <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                        {formatTanggalDisplay(pr.tanggal, snapshot.infoUsaha.formatTanggal)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{mod?.nama || pr.modelId}</div>
                        {prod && (
                          <div className="text-[11px] font-mono-num text-teal-800">
                            {prod.sku} · {prod.varian}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num font-bold">
                        {formatAngka(pr.qty)} pcs
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num">
                        {formatRupiah(pr.upahProduksi)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num font-bold">
                        {formatRupiah(pr.hppTotal)}
                      </td>
                      <td className="py-2.5 text-slate-600">{pr.catatan || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
