import React, { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Download,
  Factory,
  Package,
  ShieldCheck,
  ShoppingCart,
  AlertTriangle,
  Zap,
  Trash2,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { getGrupLabel } from '../engine/accountingEngine';
import { PageRoute } from '../types/domain';
import { formatAngka, formatRupiah, formatTanggalDisplay } from '../utils/format';

export const Dashboard: React.FC = () => {
  const {
    snapshot,
    ledger,
    health,
    setRoute,
    exportBackupNow,
    deleteTransaksiAtomic,
    showToast,
  } = useApp();

  const totalSaldoKas = useMemo(
    () => Object.values(ledger.rekeningBalances).reduce((s, v) => s + v, 0),
    [ledger.rekeningBalances]
  );

  const nilaiPersediaanBahan = useMemo(
    () =>
      Object.values(ledger.bahanStockMap).reduce((s, card) => s + card.nilaiAkhir, 0),
    [ledger.bahanStockMap]
  );

  const setupChecklist = useMemo(() => {
    const hasProfil = Boolean(snapshot.infoUsaha.nama && snapshot.infoUsaha.setupSelesai);
    const hasRekening =
      snapshot.rekening.length > 0 &&
      snapshot.rekening.some((r) => r.saldoAwal > 0 || (ledger.rekeningBalances[r.id] ?? 0) !== 0);
    const hasBahan = snapshot.bahan.length > 0;
    const hasProduk = snapshot.produk.length > 0;
    const hasBom = snapshot.model.some((m) => m.boms.length > 0);
    const hasStokAwal = snapshot.mutasiStok.some((m) => m.jenis === 'AWAL');
    const hasBackup = Boolean(snapshot.infoUsaha.backupTerakhir);

    return [
      { id: 'profil', label: 'Profil Usaha & Logo', done: hasProfil, route: 'pengaturan' as PageRoute },
      { id: 'rek', label: 'Rekening & Saldo Awal', done: hasRekening, route: 'rekening-saya' as PageRoute },
      { id: 'bahan', label: 'Daftar Bahan Baku', done: hasBahan, route: 'master-bahan' as PageRoute },
      { id: 'produk', label: 'Produk & Kode SKU', done: hasProduk, route: 'master-produk' as PageRoute },
      { id: 'bom', label: 'Resep BOM Model', done: hasBom, route: 'master-model' as PageRoute },
      { id: 'stok', label: 'Stok Awal Tercatat', done: hasStokAwal, route: 'saldo-awal' as PageRoute },
      { id: 'backup', label: 'Cadangan Excel Pertama', done: hasBackup, route: 'upload-excel' as PageRoute },
    ];
  }, [ledger.rekeningBalances, snapshot]);

  const completedCount = setupChecklist.filter((x) => x.done).length;
  const coaMap = useMemo(() => new Map(snapshot.coa.map((c) => [c.id, c])), [snapshot.coa]);
  const rekMap = useMemo(() => new Map(snapshot.rekening.map((r) => [r.id, r])), [snapshot.rekening]);

  const recentTx = snapshot.transaksi.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Ringkasan {snapshot.infoUsaha.nama}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pantau kas, stok, laba bersih, dan kesehatan pembukuan secara real-time di perangkat Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRoute('pengeluaran-cepat')}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Zap className="w-4 h-4" />
          <span>Catat Pengeluaran Cepat</span>
        </button>
      </div>

      {/* Demo Banner if Demo Mode */}
      {snapshot.infoUsaha.isDemo && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-900">
            <strong>Mode Data Contoh:</strong> Anda sedang melihat simulasi usaha <em>Kanvas Karya Studio</em>. Anda dapat langsung mencoba transaksi atau mengosongkannya di Pengaturan.
          </div>
          <button
            type="button"
            onClick={() => setRoute('pengaturan')}
            className="text-xs font-semibold text-amber-900 underline whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            Kosongkan & Mulai Usaha Saya
          </button>
        </div>
      )}

      {/* 4 Primary KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Saldo Kas & Bank</div>
          <div className="text-2xl font-bold font-mono-num text-slate-900 mt-1">
            {formatRupiah(totalSaldoKas)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {snapshot.rekening.length} rekening aktif
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Laba Bersih Periode</div>
          <div
            className={`text-2xl font-bold font-mono-num mt-1 ${
              ledger.labaRugi.labaBersih < 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {formatRupiah(ledger.labaRugi.labaBersih)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Omzet {formatRupiah(ledger.labaRugi.totalPendapatan)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Aset Usaha</div>
          <div className="text-2xl font-bold font-mono-num text-slate-900 mt-1">
            {formatRupiah(ledger.neraca.totalAset)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Neraca Selisih:{' '}
            <span className={ledger.neraca.selisih === 0 ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
              {formatRupiah(ledger.neraca.selisih)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Nilai Persediaan Bahan</div>
          <div className="text-2xl font-bold font-mono-num text-slate-900 mt-1">
            {formatRupiah(nilaiPersediaanBahan)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {snapshot.bahan.length} jenis bahan · {snapshot.produk.length} produk SKU
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setRoute('pengeluaran-cepat')}
          className="rounded-xl border border-slate-200 bg-white hover:border-teal-600 p-3 text-left transition-colors"
        >
          <Zap className="w-4 h-4 text-teal-700 mb-1.5" />
          <div className="text-xs font-semibold text-slate-900">Pengeluaran Cepat</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Listrik, kuota, iklan</div>
        </button>
        <button
          type="button"
          onClick={() => setRoute('beli-bahan')}
          className="rounded-xl border border-slate-200 bg-white hover:border-teal-600 p-3 text-left transition-colors"
        >
          <ShoppingCart className="w-4 h-4 text-teal-700 mb-1.5" />
          <div className="text-xs font-semibold text-slate-900">Beli Bahan (1 Struk)</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Multi-item sekaligus</div>
        </button>
        <button
          type="button"
          onClick={() => setRoute('produksi')}
          className="rounded-xl border border-slate-200 bg-white hover:border-teal-600 p-3 text-left transition-colors"
        >
          <Factory className="w-4 h-4 text-teal-700 mb-1.5" />
          <div className="text-xs font-semibold text-slate-900">Catat Produksi</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Potong bahan BOM</div>
        </button>
        <button
          type="button"
          onClick={() => setRoute('master-produk')}
          className="rounded-xl border border-slate-200 bg-white hover:border-teal-600 p-3 text-left transition-colors"
        >
          <Package className="w-4 h-4 text-teal-700 mb-1.5" />
          <div className="text-xs font-semibold text-slate-900">Stok Produk Jadi</div>
          <div className="text-[11px] text-slate-500 mt-0.5">SKU, foto & tag QR</div>
        </button>
        <button
          type="button"
          onClick={() => void exportBackupNow()}
          className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-white hover:border-teal-600 p-3 text-left transition-colors"
        >
          <Download className="w-4 h-4 text-teal-700 mb-1.5" />
          <div className="text-xs font-semibold text-slate-900">Backup 17 Sheet</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Unduh file .xlsx utuh</div>
        </button>
      </div>

      {/* Evaluasi Sistem + Checklist Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Evaluasi Sistem / Pokayoke */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Evaluasi Sistem & Pokayoke</h2>
              <p className="text-xs text-slate-500">
                Pemeriksaan otomatis keseimbangan Neraca, stok, dan tagihan.
              </p>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold font-mono-num ${
                health.neracaSelisih === 0
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Neraca Selisih = {formatRupiah(health.neracaSelisih)}</span>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {health.issues.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-4 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-emerald-900">
                    Semua pembukuan dan stok dalam kondisi sehat
                  </div>
                  <div className="text-xs text-emerald-700 mt-0.5">
                    Tidak ada stok minus, transaksi invalid, atau selisih Neraca.
                  </div>
                </div>
              </div>
            ) : (
              health.issues.map((issue) => (
                <div
                  key={issue.code}
                  className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    issue.severity === 'error'
                      ? 'border-red-200 bg-red-50/60'
                      : 'border-amber-200 bg-amber-50/60'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        issue.severity === 'error' ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{issue.title}</div>
                      <div className="text-xs text-slate-600 mt-0.5">{issue.message}</div>
                    </div>
                  </div>
                  {issue.actionRoute && (
                    <button
                      type="button"
                      onClick={() => setRoute(issue.actionRoute as PageRoute)}
                      className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0 self-end sm:self-center"
                    >
                      {issue.actionLabel || 'Periksa'} →
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Setup Progress Checklist */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Kelengkapan Setup Usaha</h2>
              <p className="text-xs text-slate-500">Klik langkah untuk melengkapi langsung.</p>
            </div>
            <span className="text-xs font-mono-num font-bold text-teal-700">
              {completedCount}/{setupChecklist.length}
            </span>
          </div>

          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-3">
            <div
              className="h-full bg-teal-700 transition-all"
              style={{ width: `${Math.round((completedCount / setupChecklist.length) * 100)}%` }}
            />
          </div>

          <div className="mt-3 divide-y divide-slate-100">
            {setupChecklist.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => setRoute(step.route)}
                className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 px-2 rounded-lg transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {step.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                  )}
                  <span
                    className={`text-xs truncate ${
                      step.done ? 'text-slate-600 line-through' : 'font-semibold text-slate-900'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Saldo Rekening & Transaksi Terbaru */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">Saldo Per Rekening</h2>
            <button
              type="button"
              onClick={() => setRoute('rekening-saya')}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Kelola
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {snapshot.rekening.map((rek) => {
              const bal = ledger.rekeningBalances[rek.id] ?? 0;
              return (
                <div key={rek.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{rek.nama}</div>
                    <div className="text-xs text-slate-500">
                      {rek.tipe} {rek.isDefault ? '· Default' : ''}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-bold font-mono-num ${
                      bal < 0 ? 'text-red-600' : 'text-slate-900'
                    }`}
                  >
                    {formatRupiah(bal)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">Transaksi Kas Terbaru</h2>
            <button
              type="button"
              onClick={() => setRoute('pengeluaran-cepat')}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              + Catat Baru
            </button>
          </div>
          {recentTx.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Belum ada transaksi kas tercatat. Contoh: klik "Pengeluaran Cepat" untuk mencatat beli listrik atau kuota.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Kategori / Keterangan</th>
                    <th className="py-2 pr-3">Rekening</th>
                    <th className="py-2 pr-3 text-right">Nominal</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentTx.map((tx) => {
                    const coa = coaMap.get(tx.coaId);
                    const rek = rekMap.get(tx.rekeningId);
                    const isMasuk = tx.jenis === 'MASUK';
                    return (
                      <tr key={tx.id}>
                        <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap text-slate-600">
                          {formatTanggalDisplay(tx.tanggal, snapshot.infoUsaha.formatTanggal)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900">
                            {coa?.nama || tx.coaId}
                            {snapshot.infoUsaha.mode === 'LENGKAP' && (
                              <span className="ml-1.5 font-mono-num text-slate-400">({coa?.kode})</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {tx.catatan || '-'} · {getGrupLabel(tx.grupAkuntansi, snapshot.infoUsaha.mode)}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap text-slate-700">
                          {rek?.nama || tx.rekeningId}
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right font-mono-num font-bold whitespace-nowrap ${
                            isMasuk ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {isMasuk ? '+' : '-'}
                          {formatRupiah(tx.nominal)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteTransaksiAtomic(tx.id);
                              showToast('Transaksi dihapus & Neraca diseimbangkan.');
                            }}
                            title="Hapus transaksi"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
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
      </div>

      {/* Ringkasan Laba Rugi Singkat */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">Komposisi Biaya: Operasional vs Marketing</h2>
          <button
            type="button"
            onClick={() => setRoute('laporan')}
            className="text-xs font-semibold text-teal-700 hover:underline self-start sm:self-center"
          >
            Lihat Laporan Lengkap →
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 text-xs">
          <div>
            <div className="text-slate-500">Total Penjualan</div>
            <div className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
              {formatRupiah(ledger.labaRugi.totalPendapatan)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">HPP Produk Terjual</div>
            <div className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
              {formatRupiah(ledger.labaRugi.totalHpp)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Operasional & Overhead</div>
            <div className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
              {formatRupiah(ledger.labaRugi.totalBebanOperasional)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Biaya Marketing & Iklan</div>
            <div className="text-base font-bold font-mono-num text-teal-800 mt-0.5">
              {formatRupiah(ledger.labaRugi.totalBebanMarketing)}
            </div>
          </div>
        </div>
        <div className="mt-3 text-[11px] text-slate-500">
          Total {formatAngka(ledger.jurnal.length)} baris jurnal berpasangan · Debit = Kredit ({formatRupiah(ledger.totalDebit)}).
        </div>
      </div>
    </div>
  );
};
