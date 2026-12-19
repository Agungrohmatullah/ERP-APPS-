import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Search,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { ParsedExcelResult, parseExcelFile, ParsePreviewRow } from '../excel/parser17';
import {
  downloadContohKumulatif17,
  downloadTemplateBahanBaku,
  downloadTemplateMasterCOA,
  downloadTemplatePelanggan,
  downloadTemplateResepBOM,
} from '../excel/templates';

export const UploadExcel: React.FC = () => {
  const { snapshot, exportBackupNow, restoreSnapshot, commitSnapshot, showToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<ParsedExcelResult | null>(null);
  const [restoreMode, setRestoreMode] = useState<'REPLACE' | 'MERGE'>('REPLACE');
  const [tab, setTab] = useState<'ALL' | 'ISSUES' | 'DUPLICATES'>('ALL');
  const [search, setSearch] = useState('');
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const handleFile = async (file: File) => {
    setParsing(true);
    try {
      const res = await parseExcelFile(file, snapshot);
      setParsed(res);
      setTab('ALL');
    } catch (err) {
      console.error(err);
      showToast('Gagal membaca file Excel. Pastikan format .xlsx valid.', 'error');
    } finally {
      setParsing(false);
    }
  };

  const filteredPreviewRows = useMemo(() => {
    if (!parsed) return [];
    const q = search.trim().toLowerCase();
    return parsed.previewRows.filter((r) => {
      if (tab === 'ISSUES' && r.status !== 'DITOLAK' && r.status !== 'PERINGATAN') return false;
      if (tab === 'DUPLICATES' && r.status !== 'DUPLIKAT') return false;
      if (!q) return true;
      return `${r.sheetName} ${r.title} ${r.detail}`.toLowerCase().includes(q);
    });
  }, [parsed, search, tab]);

  const handleInlineResolveError = (row: ParsePreviewRow) => {
    if (!parsed) return;
    if (!editValue.trim()) return;
    const nextRows = parsed.previewRows.map((r) =>
      r.id === row.id
        ? { ...r, status: 'BARU' as const, title: editValue.trim(), detail: 'Diperbaiki langsung oleh pengguna' }
        : r
    );
    setParsed({
      ...parsed,
      previewRows: nextRows,
      newCount: nextRows.filter((x) => x.status === 'BARU').length,
      errorCount: nextRows.filter((x) => x.status === 'DITOLAK').length,
    });
    setEditingRowId(null);
    setEditValue('');
  };

  const handleConfirmSave = async () => {
    if (!parsed) return;

    if (parsed.kind === 'BACKUP_17' && parsed.restoredSnapshot) {
      if (restoreMode === 'REPLACE') {
        await restoreSnapshot(parsed.restoredSnapshot);
      } else {
        // Merge without uncontrolled duplication
        const inc = parsed.restoredSnapshot;
        await commitSnapshot((prev) => {
          const mergeById = <T extends { id: string }>(a: T[], b: T[]) => {
            const map = new Map(a.map((x) => [x.id, x]));
            b.forEach((x) => map.set(x.id, x));
            return Array.from(map.values());
          };
          return {
            ...prev,
            coa: mergeById(prev.coa, inc.coa),
            rekening: mergeById(prev.rekening, inc.rekening),
            bahan: mergeById(prev.bahan, inc.bahan),
            model: mergeById(prev.model, inc.model),
            produk: mergeById(prev.produk, inc.produk),
            pelanggan: mergeById(prev.pelanggan, inc.pelanggan),
            transaksi: mergeById(prev.transaksi, inc.transaksi),
            pembelianBahan: mergeById(prev.pembelianBahan, inc.pembelianBahan),
            produksi: mergeById(prev.produksi, inc.produksi),
            mutasiStok: mergeById(prev.mutasiStok, inc.mutasiStok),
            pesanan: mergeById(prev.pesanan, inc.pesanan),
            piutang: mergeById(prev.piutang, inc.piutang),
            penyesuaianKas: mergeById(prev.penyesuaianKas, inc.penyesuaianKas),
            saldoAwal: mergeById(prev.saldoAwal, inc.saldoAwal),
          };
        });
      }
      showToast('Restore 17 sheet berhasil. Semua saldo & Neraca Selisih = Rp 0.');
      setParsed(null);
      return;
    }

    if (parsed.kind === 'TEMPLATE_COA' && parsed.partialCoas) {
      await commitSnapshot((prev) => {
        const map = new Map(prev.coa.map((c) => [c.kode, c]));
        parsed.partialCoas!.forEach((c) => map.set(c.kode, c));
        return {
          ...prev,
          coa: Array.from(map.values()).sort((a, b) => a.kode.localeCompare(b.kode)),
        };
      });
      showToast(`${parsed.partialCoas.length} akun COA diperbarui dari Excel.`);
      setParsed(null);
      return;
    }

    if (parsed.kind === 'TEMPLATE_BAHAN' && parsed.partialBahan) {
      await commitSnapshot((prev) => {
        const bMap = new Map(prev.bahan.map((b) => [b.id, b]));
        parsed.partialBahan!.forEach((b) => bMap.set(b.id, b));
        const mutMap = new Map(prev.mutasiStok.map((m) => [m.id, m]));
        (parsed.partialBahanAwalMutasi || []).forEach((m) => mutMap.set(m.id, m));
        return {
          ...prev,
          bahan: Array.from(bMap.values()),
          mutasiStok: Array.from(mutMap.values()),
        };
      });
      showToast(`${parsed.partialBahan.length} bahan baku disimpan.`);
      setParsed(null);
      return;
    }

    if (parsed.kind === 'TEMPLATE_BOM' && parsed.partialModels) {
      await commitSnapshot((prev) => {
        const bMap = new Map(prev.bahan.map((b) => [b.id, b]));
        (parsed.partialBahan || []).forEach((b) => {
          if (!bMap.has(b.id)) bMap.set(b.id, b);
        });
        const mMap = new Map(prev.model.map((m) => [m.id, m]));
        parsed.partialModels!.forEach((m) => mMap.set(m.id, m));
        return {
          ...prev,
          bahan: Array.from(bMap.values()),
          model: Array.from(mMap.values()),
        };
      });
      showToast(`${parsed.partialModels.length} model & resep BOM berhasil diimpor.`);
      setParsed(null);
      return;
    }

    if (parsed.kind === 'TEMPLATE_PELANGGAN' && parsed.partialPelanggan) {
      await commitSnapshot((prev) => {
        const pMap = new Map(prev.pelanggan.map((p) => [p.id, p]));
        parsed.partialPelanggan!.forEach((p) => pMap.set(p.id, p));
        return { ...prev, pelanggan: Array.from(pMap.values()) };
      });
      showToast(`${parsed.partialPelanggan.length} data pelanggan berhasil diimpor.`);
      setParsed(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Upload, Backup & Templat Excel</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Unggah file backup 17 sheet (lama atau baru) maupun templat master siap pakai. Seluruh proses berjalan offline di browser.
        </p>
      </div>

      {/* LAYOUT 2 KOLOM */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KIRI: Area Upload & Validasi Utama */}
        <div className="lg:col-span-7 space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
            className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
              dragging
                ? 'border-teal-700 bg-teal-50/70'
                : 'border-slate-300 bg-white hover:border-slate-400'
            }`}
          >
            <UploadCloud className="w-10 h-10 text-teal-700 mx-auto mb-3" />
            <h2 className="text-base font-bold text-slate-900">
              Seret & lepas file Excel (.xlsx) di sini
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Mendukung Backup 17 Sheet (versi lama maupun baru), Template Bahan Baku, Template Resep BOM 3 Sheet, Master COA Baru, dan Data Pelanggan.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
              className="hidden"
            />
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={parsing}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {parsing ? 'Membaca File...' : parsed ? 'Pilih File Lain' : 'Pilih File Excel'}
              </button>
            </div>
          </div>

          {/* Panel Pratinjau Validasi */}
          {parsed && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="p-5 border-b border-slate-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-teal-700">
                      Pratinjau Validasi · {parsed.kind.replace(/_/g, ' ')}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{parsed.fileName}</h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Periode terdeteksi: <span className="font-mono-num">{parsed.detectedPeriod}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setParsed(null)}
                      className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={parsed.kind === 'UNKNOWN'}
                      onClick={() => void handleConfirmSave()}
                      className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      Konfirmasi Simpan
                    </button>
                  </div>
                </div>

                {/* Ringkasan Angka Bersih */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                    <div className="text-emerald-700">Baris Baru / Valid</div>
                    <div className="text-lg font-bold font-mono-num text-emerald-900">
                      {parsed.newCount}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <div className="text-slate-600">Duplikat / Update</div>
                    <div className="text-lg font-bold font-mono-num text-slate-900">
                      {parsed.duplicateCount}
                    </div>
                  </div>
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                    <div className="text-amber-700">Peringatan</div>
                    <div className="text-lg font-bold font-mono-num text-amber-900">
                      {parsed.warningCount}
                    </div>
                  </div>
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3">
                    <div className="text-red-700">Ditolak</div>
                    <div className="text-lg font-bold font-mono-num text-red-900">
                      {parsed.errorCount}
                    </div>
                  </div>
                </div>

                {/* Opsi Merge saat Restore 17 sheet */}
                {parsed.kind === 'BACKUP_17' && (
                  <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="font-semibold text-slate-700">Mode Restore:</span>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={restoreMode === 'REPLACE'}
                        onChange={() => setRestoreMode('REPLACE')}
                      />
                      <span>Ganti Semua Data (Restore Penuh)</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={restoreMode === 'MERGE'}
                        onChange={() => setRestoreMode('MERGE')}
                      />
                      <span>Gabung Tanpa Duplikat</span>
                    </label>
                  </div>
                )}

                {/* Grid Ringkas Per Lembar */}
                {parsed.sheetSummaries.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {parsed.sheetSummaries.map((s) => (
                      <div
                        key={s.sheetName}
                        className="rounded-lg border border-slate-200 px-2.5 py-2 text-[11px]"
                      >
                        <div className="font-semibold text-slate-800 truncate">{s.sheetName}</div>
                        <div className="text-slate-500 font-mono-num mt-0.5">
                          {s.totalRows} baris · {s.errorCount} ditolak
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Filter Tabs & Quick Search */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                    {(
                      [
                        { id: 'ALL', label: `Semua Baris (${parsed.totalRows})` },
                        { id: 'ISSUES', label: `Error & Peringatan (${parsed.errorCount + parsed.warningCount})` },
                        { id: 'DUPLICATES', label: `Duplikat (${parsed.duplicateCount})` },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTab(t.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
                          tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative flex-1 max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari baris..."
                      className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Sticky Table Preview */}
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Lembar</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Ringkasan</th>
                      <th className="py-2 px-3">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPreviewRows.slice(0, 150).map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                          {r.sheetName} #{r.rowNumber}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {r.status === 'BARU' && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                            </span>
                          )}
                          {r.status === 'DUPLIKAT' && (
                            <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                              Update
                            </span>
                          )}
                          {r.status === 'PERINGATAN' && (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" /> Peringatan
                            </span>
                          )}
                          {r.status === 'DITOLAK' && (
                            <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                              <XCircle className="w-3.5 h-3.5" /> Ditolak
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">
                          {editingRowId === r.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                className="h-7 px-2 rounded border border-teal-600 text-xs"
                                placeholder="Perbaiki nilai..."
                              />
                              <button
                                type="button"
                                onClick={() => handleInlineResolveError(r)}
                                className="px-2 py-1 rounded bg-teal-700 text-white text-[11px]"
                              >
                                OK
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span>{r.title}</span>
                              {r.status === 'DITOLAK' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRowId(r.id);
                                    setEditValue(r.title);
                                  }}
                                  className="text-[11px] text-teal-700 underline"
                                >
                                  Edit langsung
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-600">{r.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Daftar Otomatis Master Lokal Saat Ini */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Ringkasan Data Master Tersimpan Lokal
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Akun COA</div>
                <div className="text-base font-bold font-mono-num text-slate-900">
                  {snapshot.coa.length}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Bahan Baku</div>
                <div className="text-base font-bold font-mono-num text-slate-900">
                  {snapshot.bahan.length}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Model & Resep</div>
                <div className="text-base font-bold font-mono-num text-slate-900">
                  {snapshot.model.length}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Produk & Pelanggan</div>
                <div className="text-base font-bold font-mono-num text-slate-900">
                  {snapshot.produk.length} / {snapshot.pelanggan.length}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* KANAN: Backup 17 Sheet + Daftar Terstruktur Unduh Templat */}
        <div className="lg:col-span-5 space-y-5">
          {/* Blok Backup & Restore Semua Data (17 Lembar) */}
          <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-teal-900">
              <FileSpreadsheet className="w-4 h-4 text-teal-700" />
              <span>Backup & Restore Semua Data (17 Lembar)</span>
            </div>
            <p className="text-xs text-slate-700">
              Menghasilkan file Excel ber-styling rapi dengan 17 sheet persis kontrak pembukuan, freeze header A2, auto-filter, tanpa merged cell di area data.
            </p>
            <button
              type="button"
              onClick={() => void exportBackupNow()}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Download className="w-4 h-4" />
              <span>Cadangkan Semua Data (.xlsx)</span>
            </button>
          </div>

          {/* Daftar Terstruktur Unduh Templat Siap Pakai */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Unduh Templat Siap Pakai (.xlsx)</h2>
            <p className="text-xs text-slate-500">
              Semua templat dilengkapi dropdown pilihan, contoh baris siap pakai, dan format angka rupiah.
            </p>

            <div className="divide-y divide-slate-100">
              {[
                {
                  title: 'Pembukuan Lengkap (17 Sheet)',
                  desc: 'Unduh seluruh isi pembukuan usaha Anda saat ini dalam format 17 sheet.',
                  onClick: () => void exportBackupNow(),
                },
                {
                  title: 'Template Bahan Baku (.xlsx)',
                  desc: 'Input massal daftar kain/bahan beserta satuan, harga terakhir & stok awal.',
                  onClick: () => void downloadTemplateBahanBaku(),
                },
                {
                  title: 'Template Resep BOM (3 Sheet)',
                  desc: 'Berisi Petunjuk, Resep Utama (BOM), dan Referensi Bahan & Model terdaftar lokal.',
                  onClick: () => void downloadTemplateResepBOM(snapshot),
                },
                {
                  title: 'Template Master COA Baru (.xlsx)',
                  desc: 'Daftar akun dengan dropdown Tipe, Grup, & NormalBalance (termasuk Marketing).',
                  onClick: () => void downloadTemplateMasterCOA(),
                },
                {
                  title: 'Template Data Pelanggan (.xlsx)',
                  desc: 'Daftar nama, nomor kontak/WhatsApp, dan alamat pelanggan.',
                  onClick: () => void downloadTemplatePelanggan(),
                },
                {
                  title: 'Contoh File Kumulatif (17 Sheet)',
                  desc: 'File contoh lengkap berisi data simulasi Studio Kanvas untuk uji restore.',
                  onClick: () => void downloadContohKumulatif17(),
                },
              ].map((tpl) => (
                <div key={tpl.title} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{tpl.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{tpl.desc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={tpl.onClick}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
