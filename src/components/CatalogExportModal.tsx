import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { Copy, FileSpreadsheet, FolderArchive, Link2, X, Check } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { applySheetStyling, createStyledWorkbook, workbookToUint8Array } from '../excel/excelStyleHelper';
import { escapeCsvCell, formatRupiah, todayISO } from '../utils/format';

interface CatalogExportModalProps {
  open: boolean;
  onClose: () => void;
}

export const CatalogExportModal: React.FC<CatalogExportModalProps> = ({ open, onClose }) => {
  const { snapshot, ledger, showToast } = useApp();
  const [kategoriFilter, setKategoriFilter] = useState('ALL');
  const [modelFilter, setModelFilter] = useState('ALL');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyWithPhoto, setOnlyWithPhoto] = useState(false);
  const [copiedSid, setCopiedSid] = useState(false);
  const [busy, setBusy] = useState(false);

  const kategoriList = useMemo(
    () => Array.from(new Set(snapshot.produk.map((p) => p.kategori).filter(Boolean))),
    [snapshot.produk]
  );

  const filteredProducts = useMemo(() => {
    return snapshot.produk.filter((p) => {
      if (p.status === 'ARSIP') return false;
      if (kategoriFilter !== 'ALL' && p.kategori !== kategoriFilter) return false;
      if (modelFilter !== 'ALL' && p.modelId !== modelFilter) return false;
      const stok = ledger.produkStockMap[p.id]?.saldoAkhir ?? 0;
      if (onlyInStock && stok <= 0) return false;
      const hasPhoto = snapshot.fotoProduk.some((f) => f.produkId === p.id);
      if (onlyWithPhoto && !hasPhoto) return false;
      return true;
    });
  }, [kategoriFilter, ledger.produkStockMap, modelFilter, onlyInStock, onlyWithPhoto, snapshot.fotoProduk, snapshot.produk]);

  const rowsData = useMemo(() => {
    const modelMap = new Map(snapshot.model.map((m) => [m.id, m.nama]));
    return filteredProducts.map((p) => {
      const stok = ledger.produkStockMap[p.id]?.saldoAkhir ?? 0;
      const fotos = snapshot.fotoProduk
        .filter((f) => f.produkId === p.id)
        .sort((a, b) => a.urutan - b.urutan);
      const fotoUtama =
        fotos.find((f) => f.id === p.fotoUtamaId) || fotos[0];
      const hargaPromo = p.hargaPromo && p.hargaPromo > 0 ? p.hargaPromo : 0;
      const persenDiskon =
        hargaPromo > 0 && p.hargaNormal > 0 && hargaPromo < p.hargaNormal
          ? Math.round(((p.hargaNormal - hargaPromo) / p.hargaNormal) * 100)
          : 0;
      return {
        SKU: p.sku,
        'Nama Produk': p.nama,
        Model: modelMap.get(p.modelId) || '-',
        Kategori: p.kategori,
        Varian: p.varian,
        'Harga Normal': p.hargaNormal,
        'Harga Promo/Diskon': hargaPromo,
        'Persen Diskon': persenDiskon,
        Stok: stok,
        'Stok Minimum': p.stokMinimum,
        Berat: p.berat || 0,
        Deskripsi: p.deskripsi,
        NamaFileFotoUtama: fotoUtama ? fotoUtama.namaFile : '',
        NamaFileFotoGaleri: fotos.map((f) => f.namaFile).join('; '),
        Status: p.status,
      };
    });
  }, [filteredProducts, ledger.produkStockMap, snapshot.fotoProduk, snapshot.model]);

  const sidTextBlock = useMemo(() => {
    return rowsData
      .map((r) => {
        const promoText =
          r['Harga Promo/Diskon'] > 0
            ? ` (Promo ${formatRupiah(r['Harga Promo/Diskon'])})`
            : '';
        return `${r.SKU} | ${r['Nama Produk']} - ${r.Varian} | ${formatRupiah(r['Harga Normal'])}${promoText} | Stok ${r.Stok} | ${r.NamaFileFotoUtama || '-'}`;
      })
      .join('\n');
  }, [rowsData]);

  const buildCsvContent = () => {
    const headers = [
      'SKU',
      'Nama Produk',
      'Model',
      'Kategori',
      'Varian',
      'Harga Normal',
      'Harga Promo/Diskon',
      'Persen Diskon',
      'Stok',
      'Stok Minimum',
      'Berat',
      'Deskripsi',
      'NamaFileFotoUtama',
      'NamaFileFotoGaleri',
      'Status',
    ];
    const lines = [headers.map(escapeCsvCell).join(',')];
    rowsData.forEach((r) => {
      lines.push(headers.map((h) => escapeCsvCell((r as Record<string, unknown>)[h])).join(','));
    });
    return lines.join('\n');
  };

  const handleExportCSV = () => {
    const csv = buildCsvContent();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, `Katalog-Marketplace-${todayISO()}.csv`);
    showToast('Katalog CSV berhasil diunduh.');
  };

  const handleExportXLSX = async () => {
    setBusy(true);
    try {
      const wb = createStyledWorkbook();
      const ws = wb.addWorksheet('Katalog Marketplace');
      applySheetStyling(
        ws,
        [
          { header: 'SKU', key: 'SKU', width: 16 },
          { header: 'Nama Produk', key: 'Nama Produk', width: 28, wrapText: true },
          { header: 'Model', key: 'Model', width: 22 },
          { header: 'Kategori', key: 'Kategori', width: 16 },
          { header: 'Varian', key: 'Varian', width: 16 },
          { header: 'Harga Normal', key: 'Harga Normal', width: 16, numFmt: 'CURRENCY' },
          { header: 'Harga Promo/Diskon', key: 'Harga Promo/Diskon', width: 18, numFmt: 'CURRENCY' },
          { header: 'Persen Diskon', key: 'Persen Diskon', width: 14, numFmt: 'PERCENT' },
          { header: 'Stok', key: 'Stok', width: 10, numFmt: 'NUMBER' },
          { header: 'Stok Minimum', key: 'Stok Minimum', width: 14, numFmt: 'NUMBER' },
          { header: 'Berat', key: 'Berat', width: 10, numFmt: 'NUMBER' },
          { header: 'Deskripsi', key: 'Deskripsi', width: 40, wrapText: true },
          { header: 'NamaFileFotoUtama', key: 'NamaFileFotoUtama', width: 22 },
          { header: 'NamaFileFotoGaleri', key: 'NamaFileFotoGaleri', width: 30, wrapText: true },
          { header: 'Status', key: 'Status', width: 12 },
        ],
        rowsData.map((r) => ({
          ...r,
          'Persen Diskon': r['Persen Diskon'] / 100,
        })),
        { category: 'MASTER' }
      );
      const bytes = await workbookToUint8Array(wb);
      saveAs(
        new Blob([bytes.buffer as ArrayBuffer], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        `Katalog-Marketplace-${todayISO()}.xlsx`
      );
      showToast('Katalog XLSX berhasil diunduh.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportZip = async () => {
    setBusy(true);
    try {
      const zip = new JSZip();
      zip.file('katalog.csv', buildCsvContent());
      zip.file('manifest.json', JSON.stringify({ exportedAt: new Date().toISOString(), items: rowsData }, null, 2));

      filteredProducts.forEach((p) => {
        const folderName = `${(p.kategori || 'Umum').replace(/[^\w\s-]/g, '')}/${p.sku}`;
        const fotos = snapshot.fotoProduk
          .filter((f) => f.produkId === p.id)
          .sort((a, b) => a.urutan - b.urutan);
        fotos.forEach((f, idx) => {
          const fileName = f.namaFile || `${p.sku}_${String(idx + 1).padStart(2, '0')}.jpg`;
          zip.file(`${folderName}/${fileName}`, f.blob);
        });
      });

      const content = await zip.generateAsync({ type: 'blob' });
      saveAs(content, `Paket-Foto-Produk-${todayISO()}.zip`);
      showToast('Paket Foto (.zip) + katalog.csv + manifest.json berhasil diunduh.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportSidCsv = () => {
    const headers = ['SKU', 'Nama', 'Harga', 'Harga Promo', 'Deskripsi', 'Nama File Foto'];
    const lines = [headers.map(escapeCsvCell).join(',')];
    rowsData.forEach((r) => {
      lines.push(
        [
          r.SKU,
          `${r['Nama Produk']} (${r.Varian})`,
          r['Harga Normal'],
          r['Harga Promo/Diskon'],
          r.Deskripsi,
          r.NamaFileFotoUtama,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });
    saveAs(
      new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' }),
      `Katalog-Ringkas-sid-${todayISO()}.csv`
    );
    showToast('CSV ringkas s.id berhasil diunduh.');
  };

  const handleCopySid = async () => {
    try {
      await navigator.clipboard.writeText(sidTextBlock);
      setCopiedSid(true);
      setTimeout(() => setCopiedSid(false), 2000);
      showToast('Teks katalog s.id disalin ke clipboard.');
    } catch {
      showToast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Ekspor Katalog Marketplace & Paket Foto</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Angka stok tersinkron otomatis dengan Kartu Stok Produk saat ini ({filteredProducts.length} produk siap ekspor).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <select
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
            className="h-9 px-3 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="ALL">Semua Kategori</option>
            {kategoriList.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="h-9 px-3 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
          >
            <option value="ALL">Semua Model</option>
            {snapshot.model.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nama}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyInStock}
              onChange={(e) => setOnlyInStock(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>Hanya stok &gt; 0</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyWithPhoto}
              onChange={(e) => setOnlyWithPhoto(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>Hanya yang punya foto</span>
          </label>
        </div>

        {/* Export Options */}
        <div className="p-5 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                  <FileSpreadsheet className="w-4 h-4 text-teal-700" />
                  <span>(a) Katalog Marketplace</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  15 kolom lengkap termasuk Harga Promo, Persen Diskon, Stok, dan NamaFileFoto.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy || filteredProducts.length === 0}
                  onClick={handleExportXLSX}
                  className="flex-1 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  Unduh .XLSX
                </button>
                <button
                  type="button"
                  disabled={busy || filteredProducts.length === 0}
                  onClick={handleExportCSV}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  .CSV
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                  <FolderArchive className="w-4 h-4 text-teal-700" />
                  <span>(b) Paket Foto .ZIP</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Folder per Kategori/SKU berisi file foto {'{SKU}_01.jpg'}, manifest.json, dan katalog.csv.
                </p>
              </div>
              <button
                type="button"
                disabled={busy || filteredProducts.length === 0}
                onClick={handleExportZip}
                className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Unduh Paket Foto (.zip)
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                  <Link2 className="w-4 h-4 text-teal-700" />
                  <span>(c) Ringkas s.id / Link Bio</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Format ringkas SKU, Nama, Harga, Harga Promo, Deskripsi & Foto untuk tempel cepat.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={filteredProducts.length === 0}
                  onClick={handleExportSidCsv}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  CSV s.id
                </button>
                <button
                  type="button"
                  disabled={filteredProducts.length === 0}
                  onClick={handleCopySid}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {copiedSid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Salin</span>
                </button>
              </div>
            </div>
          </div>

          {/* Preview table */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Pratinjau Data Katalog ({rowsData.length} baris)
            </div>
            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-white border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">SKU</th>
                    <th className="py-2 px-3">Nama Produk</th>
                    <th className="py-2 px-3">Varian</th>
                    <th className="py-2 px-3 text-right">Harga Normal</th>
                    <th className="py-2 px-3 text-right">Promo</th>
                    <th className="py-2 px-3 text-right">Stok</th>
                    <th className="py-2 px-3">Foto Utama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rowsData.map((r) => (
                    <tr key={r.SKU}>
                      <td className="py-2 px-3 font-mono-num font-semibold text-slate-900">{r.SKU}</td>
                      <td className="py-2 px-3 text-slate-800">{r['Nama Produk']}</td>
                      <td className="py-2 px-3 text-slate-600">{r.Varian}</td>
                      <td className="py-2 px-3 text-right font-mono-num">{formatRupiah(r['Harga Normal'])}</td>
                      <td className="py-2 px-3 text-right font-mono-num text-teal-700">
                        {r['Harga Promo/Diskon'] > 0 ? formatRupiah(r['Harga Promo/Diskon']) : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num font-semibold">{r.Stok}</td>
                      <td className="py-2 px-3 font-mono-num text-slate-500">{r.NamaFileFotoUtama || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
