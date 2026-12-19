import React, { useMemo, useState } from 'react';
import { History, Printer, Search, X } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { computeStockCard } from '../engine/accountingEngine';
import { ItemType, JenisMutasi } from '../types/domain';
import { formatAngka, formatTanggalDisplay } from '../utils/format';

interface StockTraceModalProps {
  open: boolean;
  onClose: () => void;
  itemType: ItemType;
  itemId: string;
  onOpenPrintTag?: (produkId: string) => void;
}

const JENIS_LABELS: Record<JenisMutasi, string> = {
  AWAL: 'Stok Awal',
  MASUK: 'Masuk',
  KELUAR: 'Keluar',
  PENYESUAIAN: 'Penyesuaian',
  RETUR: 'Retur',
};

export const StockTraceModal: React.FC<StockTraceModalProps> = ({
  open,
  onClose,
  itemType,
  itemId,
  onOpenPrintTag,
}) => {
  const { snapshot } = useApp();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [jenisFilter, setJenisFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const itemInfo = useMemo(() => {
    if (itemType === 'BAHAN') {
      const b = snapshot.bahan.find((x) => x.id === itemId);
      return {
        nama: b?.nama || itemId,
        sub: b ? `Satuan: ${b.satuan}` : '',
        sku: '',
        satuan: b?.satuan || 'pcs',
      };
    }
    const p = snapshot.produk.find((x) => x.id === itemId);
    return {
      nama: p ? `${p.nama}${p.varian ? ` (${p.varian})` : ''}` : itemId,
      sub: p ? `${p.kategori} · SKU: ${p.sku}` : '',
      sku: p?.sku || '',
      satuan: 'pcs',
    };
  }, [itemId, itemType, snapshot.bahan, snapshot.produk]);

  const card = useMemo(
    () => computeStockCard(itemType, itemId, snapshot.mutasiStok),
    [itemId, itemType, snapshot.mutasiStok]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return card.rows.filter((r) => {
      if (startDate && r.mutasi.tanggal < startDate) return false;
      if (endDate && r.mutasi.tanggal > endDate) return false;
      if (jenisFilter !== 'ALL' && r.mutasi.jenis !== jenisFilter) return false;
      if (q) {
        const hay = `${r.mutasi.keterangan} ${r.mutasi.refType} ${r.mutasi.refId} ${itemInfo.sku}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [card.rows, endDate, itemInfo.sku, jenisFilter, search, startDate]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
              <History className="w-4 h-4" />
              <span>Kartu Stok & Lacak Mutasi ({itemType === 'BAHAN' ? 'Bahan Baku' : 'Produk Jadi'})</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 truncate mt-0.5">{itemInfo.nama}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{itemInfo.sub}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {itemType === 'PRODUK' && onOpenPrintTag && (
              <button
                type="button"
                onClick={() => onOpenPrintTag(itemId)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Kartu / Tag</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary KPI Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 bg-slate-50 border-b border-slate-200">
          <div>
            <div className="text-xs text-slate-500">Stok Awal</div>
            <div className="text-base font-bold font-mono-num text-slate-900">
              {formatAngka(card.stokAwal)} {itemInfo.satuan}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Total Masuk</div>
            <div className="text-base font-bold font-mono-num text-emerald-700">
              +{formatAngka(card.totalMasuk)} {itemInfo.satuan}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Total Keluar</div>
            <div className="text-base font-bold font-mono-num text-rose-700">
              -{formatAngka(card.totalKeluar)} {itemInfo.satuan}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Saldo Akhir</div>
            <div
              className={`text-base font-bold font-mono-num ${
                card.saldoAkhir < 0 ? 'text-red-700' : 'text-teal-800'
              }`}
            >
              {formatAngka(card.saldoAkhir)} {itemInfo.satuan}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5 px-5 py-3 border-b border-slate-200 bg-white">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari keterangan atau referensi..."
              className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-teal-600"
            />
          </div>
          <select
            value={jenisFilter}
            onChange={(e) => setJenisFilter(e.target.value)}
            className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="ALL">Semua Mutasi</option>
            <option value="AWAL">Stok Awal</option>
            <option value="MASUK">Masuk</option>
            <option value="KELUAR">Keluar</option>
            <option value="PENYESUAIAN">Penyesuaian</option>
            <option value="RETUR">Retur</option>
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 text-slate-700"
            aria-label="Dari tanggal"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 text-slate-700"
            aria-label="Sampai tanggal"
          />
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto">
          {filteredRows.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Belum ada riwayat mutasi stok yang cocok dengan filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Tanggal</th>
                  <th className="py-2.5 px-3">Jenis Mutasi</th>
                  <th className="py-2.5 px-3">Referensi</th>
                  {itemType === 'PRODUK' && <th className="py-2.5 px-3">SKU</th>}
                  <th className="py-2.5 px-3 text-right">Qty Masuk</th>
                  <th className="py-2.5 px-3 text-right">Qty Keluar</th>
                  <th className="py-2.5 px-3 text-right">Saldo Berjalan</th>
                  <th className="py-2.5 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRows.map(({ mutasi, qtyMasuk, qtyKeluar, saldoBerjalan }) => (
                  <tr key={mutasi.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 whitespace-nowrap font-mono-num text-slate-700">
                      {formatTanggalDisplay(mutasi.tanggal, snapshot.infoUsaha.formatTanggal)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-900">
                      {JENIS_LABELS[mutasi.jenis]}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-500">
                      {mutasi.refType}
                    </td>
                    {itemType === 'PRODUK' && (
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono-num text-slate-700">
                        {itemInfo.sku}
                      </td>
                    )}
                    <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700">
                      {qtyMasuk > 0 ? `+${formatAngka(qtyMasuk)}` : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-rose-700">
                      {qtyKeluar > 0 ? `-${formatAngka(qtyKeluar)}` : '-'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono-num font-bold ${
                        saldoBerjalan < 0 ? 'text-red-700' : 'text-slate-900'
                      }`}
                    >
                      {formatAngka(saldoBerjalan)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 min-w-[180px]">
                      {mutasi.keterangan}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
