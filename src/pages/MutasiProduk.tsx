import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, History, Printer, Search, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { ComboboxOption, SearchableCombobox } from '../components/SearchableCombobox';
import { StockTraceModal } from '../components/StockTraceModal';
import { TagPrintModal } from '../components/TagPrintModal';
import { pokayokeService } from '../engine/pokayokeService';
import { JenisMutasi } from '../types/domain';
import { formatAngka, formatRupiah, formatTanggalDisplay, todayISO } from '../utils/format';

export const MutasiProduk: React.FC = () => {
  const { snapshot, ledger, addMutasiProdukManual, deleteMutasiProdukAtomic, showToast } = useApp();

  const [produkId, setProdukId] = useState(snapshot.produk[0]?.id || '');
  const [jenis, setJenis] = useState<Exclude<JenisMutasi, 'AWAL'>>('MASUK');
  const [qty, setQty] = useState('1');
  const [tanggal, setTanggal] = useState(todayISO());
  const [keterangan, setKeterangan] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const [traceId, setTraceId] = useState<string | null>(null);
  const [printIds, setPrintIds] = useState<string[] | null>(null);

  const produkMap = useMemo(() => new Map(snapshot.produk.map((p) => [p.id, p])), [snapshot.produk]);

  const produkOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.produk.map((p) => ({
        id: p.id,
        label: `${p.sku} · ${p.nama} (${p.varian})`,
        sublabel: `Stok saat ini: ${ledger.produkStockMap[p.id]?.saldoAkhir ?? 0} pcs`,
      })),
    [ledger.produkStockMap, snapshot.produk]
  );

  const selectedProduk = produkMap.get(produkId);
  const stokSaatIni = selectedProduk ? ledger.produkStockMap[selectedProduk.id]?.saldoAkhir ?? 0 : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedProduk) {
      setError('Pilih produk jadi terlebih dahulu.');
      return;
    }
    const qNum = Number(qty) || 0;
    if (jenis !== 'PENYESUAIAN' && qNum <= 0) {
      setError('Jumlah qty harus lebih dari 0.');
      return;
    }
    if (jenis === 'PENYESUAIAN' && qNum === 0) {
      setError('Jumlah penyesuaian tidak boleh 0 (isi positif untuk tambah, negatif untuk kurang).');
      return;
    }

    if (jenis === 'KELUAR' || (jenis === 'PENYESUAIAN' && qNum < 0)) {
      const keluarQty = Math.abs(qNum);
      const err = pokayokeService.validateStokProdukCukup(selectedProduk, stokSaatIni, keluarQty);
      if (err) {
        setError(err.message);
        return;
      }
    }

    const unitHpp = selectedProduk.hppAwal || Math.round(selectedProduk.hargaNormal * 0.55);
    await addMutasiProdukManual({
      tanggal,
      itemId: selectedProduk.id,
      jenis,
      qty: qNum,
      nilai: Math.round(Math.abs(qNum) * unitHpp),
      refType: 'MUTASI_MANUAL',
      refId: selectedProduk.sku,
      keterangan: keterangan.trim() || `Mutasi ${jenis} (${selectedProduk.sku})`,
    });

    setKeterangan('');
    showToast(`Mutasi ${jenis} ${selectedProduk.sku} tersimpan.`);
  };

  const productMutations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.mutasiStok
      .filter((m) => m.itemType === 'PRODUK')
      .slice()
      .sort((a, b) => (b.tanggal + b.timestamp).localeCompare(a.tanggal + a.timestamp))
      .filter((m) => {
        if (!q) return true;
        const p = produkMap.get(m.itemId);
        return `${p?.sku || ''} ${p?.nama || ''} ${m.jenis} ${m.keterangan}`.toLowerCase().includes(q);
      });
  }, [produkMap, search, snapshot.mutasiStok]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mutasi Stok Produk Jadi</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Catat masuk, keluar, retur, atau penyesuaian produk per SKU dengan pencegah stok minus.
          </p>
        </div>
        {selectedProduk && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTraceId(selectedProduk.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <History className="w-3.5 h-3.5 text-teal-700" />
              <span>Lacak SKU Ini</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintIds([selectedProduk.id])}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5 text-teal-700" />
              <span>Cetak Tag / Kartu</span>
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          <div className="md:col-span-5">
            <SearchableCombobox
              label="Pilih Produk (by SKU / Nama)"
              options={produkOptions}
              value={produkId}
              onChange={(id) => {
                setProdukId(id);
                setError('');
              }}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Jenis Mutasi</label>
            <select
              value={jenis}
              onChange={(e) => setJenis(e.target.value as Exclude<JenisMutasi, 'AWAL'>)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
            >
              <option value="MASUK">MASUK (+)</option>
              <option value="KELUAR">KELUAR (-)</option>
              <option value="RETUR">RETUR (+)</option>
              <option value="PENYESUAIAN">PENYESUAIAN (+/-)</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Qty (pcs)</label>
            <input
              type="number"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono-num font-bold"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-700 mb-1">Keterangan</label>
            <input
              type="text"
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Contoh: Pengiriman sampel / retur pembeli / stok masuk konsinyasi"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <button
            type="submit"
            className="h-11 rounded-xl bg-teal-700 px-5 text-xs font-semibold text-white hover:bg-teal-800 inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Simpan Mutasi</span>
          </button>
        </div>

        {selectedProduk && (
          <div className="text-xs text-slate-600">
            Stok tersedia untuk <strong className="font-mono-num">{selectedProduk.sku}</strong>:{' '}
            <strong className="font-mono-num text-slate-900">{formatAngka(stokSaatIni)} pcs</strong>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </form>

      {/* Riwayat Mutasi Produk */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Riwayat Mutasi Produk</h2>
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari SKU, produk, atau keterangan..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Tanggal</th>
                <th className="py-2 pr-3">SKU & Produk</th>
                <th className="py-2 pr-3">Jenis</th>
                <th className="py-2 pr-3 text-right">Qty</th>
                <th className="py-2 pr-3 text-right">Nilai</th>
                <th className="py-2 pr-3">Keterangan</th>
                <th className="py-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {productMutations.map((m) => {
                const p = produkMap.get(m.itemId);
                return (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                      {formatTanggalDisplay(m.tanggal, snapshot.infoUsaha.formatTanggal)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="font-mono-num font-bold text-teal-800 mr-1.5">
                        {p?.sku || '-'}
                      </span>
                      <span className="font-medium text-slate-900">{p?.nama || m.itemId}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">{m.jenis}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num font-bold">
                      {m.jenis === 'KELUAR' ? `-${formatAngka(m.qty)}` : formatAngka(m.qty)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-num">
                      {formatRupiah(m.nilai)}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{m.keterangan}</td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => setTraceId(m.itemId)}
                        className="p-1.5 text-teal-700 hover:bg-teal-50 rounded-lg"
                        title="Lacak Kartu Stok"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      {m.refType === 'MUTASI_MANUAL' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteMutasiProdukAtomic(m.id);
                            showToast('Mutasi manual dihapus atomik & saldo dikembalikan.');
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                          title="Batalkan mutasi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {traceId && (
        <StockTraceModal
          open={Boolean(traceId)}
          onClose={() => setTraceId(null)}
          itemType="PRODUK"
          itemId={traceId}
        />
      )}
      {printIds && (
        <TagPrintModal
          open={Boolean(printIds)}
          onClose={() => setPrintIds(null)}
          initialProductIds={printIds}
        />
      )}
    </div>
  );
};
