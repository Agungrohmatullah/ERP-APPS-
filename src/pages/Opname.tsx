import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { ComboboxOption, SearchableCombobox } from '../components/SearchableCombobox';
import { ItemType } from '../types/domain';
import { formatAngka, formatRupiah, formatTanggalDisplay, todayISO } from '../utils/format';

export const OpnamePage: React.FC = () => {
  const { snapshot, ledger, addOpname, showToast } = useApp();

  const [itemType, setItemType] = useState<ItemType>('BAHAN');
  const [itemId, setItemId] = useState(snapshot.bahan[0]?.id || '');
  const [qtyFisik, setQtyFisik] = useState('');
  const [tanggal, setTanggal] = useState(todayISO());
  const [alasan, setAlasan] = useState('');
  const [error, setError] = useState('');

  const options: ComboboxOption[] = useMemo(() => {
    if (itemType === 'BAHAN') {
      return snapshot.bahan.map((b) => ({
        id: b.id,
        label: b.nama,
        sublabel: `Stok sistem: ${formatAngka(ledger.bahanStockMap[b.id]?.saldoAkhir ?? 0)} ${b.satuan}`,
      }));
    }
    return snapshot.produk.map((p) => ({
      id: p.id,
      label: `${p.sku} · ${p.nama} (${p.varian})`,
      sublabel: `Stok sistem: ${formatAngka(ledger.produkStockMap[p.id]?.saldoAkhir ?? 0)} pcs`,
    }));
  }, [itemType, ledger.bahanStockMap, ledger.produkStockMap, snapshot.bahan, snapshot.produk]);

  const qtySistem = useMemo(() => {
    if (!itemId) return 0;
    return itemType === 'BAHAN'
      ? ledger.bahanStockMap[itemId]?.saldoAkhir ?? 0
      : ledger.produkStockMap[itemId]?.saldoAkhir ?? 0;
  }, [itemId, itemType, ledger.bahanStockMap, ledger.produkStockMap]);

  const unitCost = useMemo(() => {
    if (!itemId) return 0;
    if (itemType === 'BAHAN') {
      return snapshot.bahan.find((b) => b.id === itemId)?.hargaTerakhir || 0;
    }
    const p = snapshot.produk.find((x) => x.id === itemId);
    return p ? p.hppAwal || Math.round(p.hargaNormal * 0.55) : 0;
  }, [itemId, itemType, snapshot.bahan, snapshot.produk]);

  const qtyFisikNum = qtyFisik === '' ? qtySistem : Number(qtyFisik) || 0;
  const selisih = qtyFisikNum - qtySistem;
  const nilaiSelisih = Math.round(Math.abs(selisih) * unitCost);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!itemId) {
      setError('Pilih bahan atau produk yang akan di-opname.');
      return;
    }
    if (qtyFisik === '' || qtyFisikNum < 0) {
      setError('Masukkan jumlah stok fisik hasil hitung (>= 0).');
      return;
    }
    if (!alasan.trim()) {
      setError('Alasan selisih stok opname wajib diisi untuk jejak audit.');
      return;
    }

    await addOpname({
      tanggal,
      itemType,
      itemId,
      qtySistem,
      qtyFisik: qtyFisikNum,
      selisih,
      nilaiSelisih,
      alasan: alasan.trim(),
    });

    setQtyFisik('');
    setAlasan('');
    showToast(`Opname tersimpan (Selisih ${selisih > 0 ? `+${selisih}` : selisih}). Neraca tetap Rp 0.`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Penyesuaian Stok / Opname</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Bandingkan stok sistem dengan hitung fisik gudang. Selisih otomatis membentuk mutasi & jurnal penyeimbang.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 w-fit">
          <button
            type="button"
            onClick={() => {
              setItemType('BAHAN');
              setItemId(snapshot.bahan[0]?.id || '');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              itemType === 'BAHAN' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Opname Bahan Baku
          </button>
          <button
            type="button"
            onClick={() => {
              setItemType('PRODUK');
              setItemId(snapshot.produk[0]?.id || '');
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              itemType === 'PRODUK' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Opname Produk Jadi
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <SearchableCombobox
              label={itemType === 'BAHAN' ? 'Pilih Bahan Baku' : 'Pilih Produk Jadi'}
              options={options}
              value={itemId}
              onChange={setItemId}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Stok Sistem</label>
            <div className="h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-end font-mono-num text-sm font-bold text-slate-700">
              {formatAngka(qtySistem)}
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Stok Fisik</label>
            <input
              type="number"
              step="0.01"
              value={qtyFisik}
              onChange={(e) => setQtyFisik(e.target.value)}
              placeholder={String(qtySistem)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-mono-num font-bold text-right"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Opname</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-8">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Alasan Penyesuaian (Wajib)
            </label>
            <input
              type="text"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Contoh: Susut potongan kain / barang rusak / bonus supplier"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="md:col-span-4 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Selisih Qty:</span>
              <strong
                className={`font-mono-num ${
                  selisih < 0 ? 'text-rose-700' : selisih > 0 ? 'text-emerald-700' : 'text-slate-900'
                }`}
              >
                {selisih > 0 ? `+${formatAngka(selisih)}` : formatAngka(selisih)}
              </strong>
            </div>
            <div className="flex justify-between mt-0.5">
              <span className="text-slate-500">Nilai Penyesuaian:</span>
              <strong className="font-mono-num text-slate-900">{formatRupiah(nilaiSelisih)}</strong>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Simpan Hasil Opname</span>
          </button>
        </div>
      </form>

      {/* Riwayat Opname */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-teal-700" />
          <h2 className="text-base font-bold text-slate-900">Riwayat Stok Opname</h2>
        </div>
        {snapshot.opname.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">Belum ada riwayat stok opname.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Tanggal</th>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3 text-right">Sistem</th>
                  <th className="py-2 pr-3 text-right">Fisik</th>
                  <th className="py-2 pr-3 text-right">Selisih</th>
                  <th className="py-2 pr-3 text-right">Nilai</th>
                  <th className="py-2">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.opname.map((op) => {
                  const itemName =
                    op.itemType === 'BAHAN'
                      ? snapshot.bahan.find((b) => b.id === op.itemId)?.nama
                      : snapshot.produk.find((p) => p.id === op.itemId)?.nama;
                  return (
                    <tr key={op.id}>
                      <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                        {formatTanggalDisplay(op.tanggal, snapshot.infoUsaha.formatTanggal)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">
                        [{op.itemType}] {itemName || op.itemId}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num">{formatAngka(op.qtySistem)}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num">{formatAngka(op.qtyFisik)}</td>
                      <td
                        className={`py-2.5 pr-3 text-right font-mono-num font-bold ${
                          op.selisih < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {op.selisih > 0 ? `+${formatAngka(op.selisih)}` : formatAngka(op.selisih)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num">
                        {formatRupiah(op.nilaiSelisih)}
                      </td>
                      <td className="py-2.5 text-slate-600">{op.alasan}</td>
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
