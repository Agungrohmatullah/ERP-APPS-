import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, X, CheckSquare, Square } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { Produk } from '../types/domain';
import { formatAngka, formatRupiah } from '../utils/format';

type LabelSize = 'TAG_6X4' | 'STIKER_5X3' | 'KARTU_A6';

interface TagPrintModalProps {
  open: boolean;
  onClose: () => void;
  initialProductIds?: string[];
  initialSize?: LabelSize;
}

export const TagPrintModal: React.FC<TagPrintModalProps> = ({
  open,
  onClose,
  initialProductIds,
  initialSize = 'TAG_6X4',
}) => {
  const { snapshot, ledger } = useApp();
  const [size, setSize] = useState<LabelSize>(initialSize);
  const [kategoriFilter, setKategoriFilter] = useState<string>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  const kategoriList = useMemo(
    () => Array.from(new Set(snapshot.produk.map((p) => p.kategori).filter(Boolean))),
    [snapshot.produk]
  );

  const visibleProducts = useMemo(() => {
    return snapshot.produk.filter(
      (p) => p.status === 'AKTIF' && (kategoriFilter === 'ALL' || p.kategori === kategoriFilter)
    );
  }, [kategoriFilter, snapshot.produk]);

  useEffect(() => {
    if (!open) return;
    setSize(initialSize);
    if (initialProductIds && initialProductIds.length > 0) {
      setSelectedIds(initialProductIds);
    } else {
      setSelectedIds(snapshot.produk.filter((p) => p.status === 'AKTIF').map((p) => p.id));
    }
  }, [initialProductIds, initialSize, open, snapshot.produk]);

  const selectedProducts = useMemo(
    () => snapshot.produk.filter((p) => selectedIds.includes(p.id)),
    [selectedIds, snapshot.produk]
  );

  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      const next: Record<string, string> = {};
      for (const p of selectedProducts) {
        try {
          next[p.id] = await QRCode.toDataURL(p.sku, {
            width: 140,
            margin: 1,
            color: { dark: '#000000', light: '#FFFFFF' },
          });
        } catch {
          // ignore
        }
      }
      if (active) setQrMap(next);
    })();
    return () => {
      active = false;
    };
  }, [open, selectedProducts]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectByCategory = () => {
    setSelectedIds(visibleProducts.map((p) => p.id));
  };

  if (!open) return null;

  const storeTitle = snapshot.infoUsaha.namaCetakTag || snapshot.infoUsaha.nama;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-5 print:static print:bg-white print:p-0">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden print:max-h-none print:border-none print:shadow-none print:rounded-none">
        {/* Controls (hidden when printing) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Cetak Tag Produk & Kartu Stok QR</h2>
            <p className="text-xs text-slate-500">
              QR berisi kode SKU lokal untuk pemindaian kasir/gudang (ramah printer termal & inkjet).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={selectedProducts.length === 0}
              className="flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak ({selectedProducts.length})</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Options Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'TAG_6X4', label: 'Tag Gantung (6×4 cm)' },
                { id: 'STIKER_5X3', label: 'Stiker Rak (5×3 cm)' },
                { id: 'KARTU_A6', label: 'Kartu Stok Gudang (A6)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSize(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  size === opt.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={kategoriFilter}
              onChange={(e) => setKategoriFilter(e.target.value)}
              className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
            >
              <option value="ALL">Semua Kategori</option>
              {kategoriList.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={selectByCategory}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              Pilih Semua Kategori Ini
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto grid grid-cols-1 lg:grid-cols-12 print:block">
          {/* Product Picker */}
          <div className="no-print lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 p-4 space-y-2 max-h-60 lg:max-h-none overflow-y-auto">
            <div className="text-xs font-semibold text-slate-600 mb-2">
              Produk Terpilih ({selectedIds.length})
            </div>
            {visibleProducts.map((p: Produk) => {
              const checked = selectedIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleId(p.id)}
                  className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                    checked
                      ? 'border-teal-600 bg-teal-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-teal-700 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 truncate">{p.nama}</div>
                    <div className="text-[11px] text-slate-500 font-mono-num">
                      {p.sku} · {p.varian}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Print Preview Canvas */}
          <div className="lg:col-span-8 p-5 bg-slate-100 print:bg-white print:p-0 print-area">
            {selectedProducts.length === 0 ? (
              <div className="text-center py-12 text-sm text-slate-500">
                Pilih minimal satu produk di sebelah kiri untuk melihat pratinjau cetak.
              </div>
            ) : (
              <div
                className={`grid gap-3 print:gap-2 ${
                  size === 'KARTU_A6'
                    ? 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
                    : size === 'STIKER_5X3'
                    ? 'grid-cols-2 sm:grid-cols-3 print:grid-cols-3'
                    : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 print:grid-cols-3'
                }`}
              >
                {selectedProducts.map((p) => {
                  const stok = ledger.produkStockMap[p.id]?.saldoAkhir ?? 0;
                  const hasPromo = Boolean(p.hargaPromo && p.hargaPromo > 0 && p.hargaPromo < p.hargaNormal);

                  if (size === 'KARTU_A6') {
                    return (
                      <div
                        key={p.id}
                        className="bg-white border border-slate-800 p-4 rounded-lg break-inside-avoid flex flex-col justify-between min-h-[220px]"
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-slate-300 pb-2">
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-slate-600 font-semibold">
                              {storeTitle} · Kartu Stok Gudang
                            </div>
                            <div className="text-sm font-bold text-black mt-0.5">{p.nama}</div>
                            <div className="text-xs text-slate-700">
                              {p.kategori} · Varian: {p.varian}
                            </div>
                          </div>
                          {qrMap[p.id] && (
                            <img src={qrMap[p.id]} alt={`QR ${p.sku}`} className="w-16 h-16 shrink-0" />
                          )}
                        </div>
                        <div className="my-2 grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-slate-500">SKU:</span>{' '}
                            <strong className="font-mono-num">{p.sku}</strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Stok Kini:</span>{' '}
                            <strong className="font-mono-num">{formatAngka(stok)} pcs</strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Harga:</span>{' '}
                            <strong className="font-mono-num">
                              {formatRupiah(hasPromo ? p.hargaPromo! : p.hargaNormal)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-slate-500">Stok Min:</span>{' '}
                            <strong className="font-mono-num">{p.stokMinimum} pcs</strong>
                          </div>
                        </div>
                        <table className="w-full border-collapse text-[10px] mt-1">
                          <thead>
                            <tr className="border border-slate-400 bg-slate-100">
                              <th className="p-1 text-left border-r border-slate-400">Tgl</th>
                              <th className="p-1 text-right border-r border-slate-400">Masuk</th>
                              <th className="p-1 text-right border-r border-slate-400">Keluar</th>
                              <th className="p-1 text-right">Sisa</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[1, 2, 3].map((row) => (
                              <tr key={row} className="border border-slate-300 h-5">
                                <td className="border-r border-slate-300" />
                                <td className="border-r border-slate-300" />
                                <td className="border-r border-slate-300" />
                                <td />
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={p.id}
                      className={`bg-white border border-dashed border-slate-400 rounded-md break-inside-avoid flex flex-col justify-between ${
                        size === 'STIKER_5X3' ? 'p-2.5 min-h-[115px]' : 'p-3 min-h-[150px]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-semibold text-slate-600 truncate">
                            {storeTitle}
                          </div>
                          <div className="text-xs font-bold text-black leading-tight mt-0.5 line-clamp-2">
                            {p.nama}
                          </div>
                          <div className="text-[10px] text-slate-600 mt-0.5">
                            {p.varian} · <span className="font-mono-num font-semibold text-black">{p.sku}</span>
                          </div>
                        </div>
                        {qrMap[p.id] && (
                          <img
                            src={qrMap[p.id]}
                            alt={`QR ${p.sku}`}
                            className={size === 'STIKER_5X3' ? 'w-12 h-12 shrink-0' : 'w-14 h-14 shrink-0'}
                          />
                        )}
                      </div>
                      <div className="pt-2 border-t border-slate-200 mt-2 flex items-baseline justify-between">
                        {hasPromo ? (
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-sm font-bold font-mono-num text-black">
                              {formatRupiah(p.hargaPromo!)}
                            </span>
                            <span className="text-[10px] line-through font-mono-num text-slate-500">
                              {formatRupiah(p.hargaNormal)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-sm font-bold font-mono-num text-black">
                            {formatRupiah(p.hargaNormal)}
                          </span>
                        )}
                        <span className="text-[9px] font-mono-num text-slate-500">
                          {p.kategori}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
