import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FolderArchive,
  History,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { CatalogExportModal } from '../components/CatalogExportModal';
import { StockTraceModal } from '../components/StockTraceModal';
import { TagPrintModal } from '../components/TagPrintModal';
import { buildAccountingLedger } from '../engine/accountingEngine';
import { formatAngka, formatRupiah, formatTanggalDisplay } from '../utils/format';

type ReportTab = 'STOK_PRODUK' | 'LABA_RUGI' | 'NERACA' | 'ARUS_KAS' | 'RINGKASAN_JURNAL';

export const LaporanPage: React.FC = () => {
  const { snapshot, exportBackupNow } = useApp();
  const [tab, setTab] = useState<ReportTab>('STOK_PRODUK');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [traceId, setTraceId] = useState<string | null>(null);
  const [printIds, setPrintIds] = useState<string[] | null>(null);
  const [showCatalogModal, setShowCatalogModal] = useState(false);

  const periodLedger = useMemo(
    () =>
      buildAccountingLedger(
        snapshot,
        startDate || endDate ? { startDate: startDate || undefined, endDate: endDate || undefined } : undefined
      ),
    [endDate, snapshot, startDate]
  );

  const productReportRows = useMemo(() => {
    return snapshot.produk.map((p) => {
      const card = periodLedger.produkStockMap[p.id];
      const stokAwal = card?.stokAwal ?? 0;
      const masukProd =
        card?.rows
          .filter((r) => r.mutasi.jenis === 'MASUK' && r.mutasi.refType === 'PRODUKSI')
          .reduce((s, r) => s + r.qtyMasuk, 0) ?? 0;
      const masukLain =
        card?.rows
          .filter((r) => r.qtyMasuk > 0 && r.mutasi.jenis !== 'AWAL' && r.mutasi.refType !== 'PRODUKSI')
          .reduce((s, r) => s + r.qtyMasuk, 0) ?? 0;
      const keluarJual =
        card?.rows
          .filter((r) => r.mutasi.jenis === 'KELUAR' && r.mutasi.refType === 'PESANAN')
          .reduce((s, r) => s + r.qtyKeluar, 0) ?? 0;
      const keluarLain =
        card?.rows
          .filter((r) => r.qtyKeluar > 0 && r.mutasi.refType !== 'PESANAN')
          .reduce((s, r) => s + r.qtyKeluar, 0) ?? 0;
      const saldoAkhir = card?.saldoAkhir ?? 0;
      const unitHpp = p.hppAwal || Math.round(p.hargaNormal * 0.55);
      const nilaiHpp = Math.max(0, saldoAkhir * unitHpp);
      const potensiOmzet = Math.max(0, saldoAkhir * (p.hargaPromo || p.hargaNormal));
      return {
        produk: p,
        stokAwal,
        masukProd,
        masukLain,
        keluarJual,
        keluarLain,
        saldoAkhir,
        nilaiHpp,
        potensiOmzet,
        lowStock: saldoAkhir <= p.stokMinimum,
      };
    });
  }, [periodLedger.produkStockMap, snapshot.produk]);

  const coaMap = useMemo(() => new Map(snapshot.coa.map((c) => [c.id, c])), [snapshot.coa]);

  return (
    <div className="space-y-6">
      {/* Toolbar Laporan */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Laporan Keuangan & Pelacakan Stok</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Stok produk, Neraca seimbang, Laba Rugi, Arus Kas, dan Jurnal Double-Entry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCatalogModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <FolderArchive className="w-4 h-4 text-teal-700" />
            <span>Ekspor Katalog Marketplace</span>
          </button>
          <button
            type="button"
            onClick={() => void exportBackupNow()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Cadangkan Semua Data (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Tabs + Date Filter + Indikator Selisih = 0 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100">
          {(
            [
              { id: 'STOK_PRODUK', label: 'Stok & Pelacakan Produk' },
              { id: 'LABA_RUGI', label: 'Laba Rugi' },
              { id: 'NERACA', label: 'Neraca' },
              { id: 'ARUS_KAS', label: 'Arus Kas' },
              { id: 'RINGKASAN_JURNAL', label: 'Ringkasan & Jurnal' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
            aria-label="Dari tanggal"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
            aria-label="Sampai tanggal"
          />
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold font-mono-num ${
              periodLedger.neraca.selisih === 0
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Selisih = {formatRupiah(periodLedger.neraca.selisih)}</span>
          </div>
        </div>
      </div>

      {/* TAB 1: Stok & Pelacakan Produk */}
      {tab === 'STOK_PRODUK' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-3 border-b border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Total Unit Tersedia</div>
              <div className="text-lg font-bold font-mono-num text-slate-900">
                {formatAngka(productReportRows.reduce((s, r) => s + r.saldoAkhir, 0))} pcs
              </div>
            </div>
            <div>
              <div className="text-slate-500">Estimasi Nilai HPP Stok</div>
              <div className="text-lg font-bold font-mono-num text-slate-900">
                {formatRupiah(productReportRows.reduce((s, r) => s + r.nilaiHpp, 0))}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Potensi Omzet Jual</div>
              <div className="text-lg font-bold font-mono-num text-teal-800">
                {formatRupiah(productReportRows.reduce((s, r) => s + r.potensiOmzet, 0))}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Peringatan Stok Minimum</div>
              <div className="text-lg font-bold font-mono-num text-amber-700">
                {productReportRows.filter((r) => r.lowStock).length} SKU
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">SKU & Produk</th>
                  <th className="py-2 pr-3 text-right">Awal</th>
                  <th className="py-2 pr-3 text-right">Masuk Prod.</th>
                  <th className="py-2 pr-3 text-right">Retur/Lain</th>
                  <th className="py-2 pr-3 text-right">Keluar Jual</th>
                  <th className="py-2 pr-3 text-right">Keluar Lain</th>
                  <th className="py-2 pr-3 text-right">Saldo Akhir</th>
                  <th className="py-2 pr-3 text-right">Est. HPP</th>
                  <th className="py-2 pr-3 text-right">Potensi Omzet</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productReportRows.map((r) => (
                  <tr key={r.produk.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3">
                      <div className="font-mono-num font-bold text-teal-800">{r.produk.sku}</div>
                      <div className="font-semibold text-slate-900">
                        {r.produk.nama} ({r.produk.varian})
                      </div>
                      {r.lowStock && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                          <AlertTriangle className="w-3 h-3" /> Di bawah min ({r.produk.stokMinimum})
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-num">{formatAngka(r.stokAwal)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-emerald-700">
                      +{formatAngka(r.masukProd)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-emerald-700">
                      +{formatAngka(r.masukLain)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-rose-700">
                      -{formatAngka(r.keluarJual)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-rose-700">
                      -{formatAngka(r.keluarLain)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-num font-bold text-slate-900">
                      {formatAngka(r.saldoAkhir)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-num">{formatRupiah(r.nilaiHpp)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num font-semibold text-teal-800">
                      {formatRupiah(r.potensiOmzet)}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => setTraceId(r.produk.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-50"
                      >
                        <History className="w-3 h-3" />
                        <span>Lacak</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintIds([r.produk.id])}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Tag</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Laba Rugi */}
      {tab === 'LABA_RUGI' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 max-w-3xl space-y-5 text-sm">
          <h2 className="text-lg font-bold text-slate-900">Laporan Laba Rugi</h2>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Pendapatan</div>
            {periodLedger.labaRugi.pendapatan.map((x) => (
              <div key={x.coa.id} className="flex justify-between text-xs">
                <span>{x.coa.nama}</span>
                <span className="font-mono-num">{formatRupiah(x.nilai)}</span>
              </div>
            ))}
            <div className="flex justify-between font-bold border-t border-slate-200 pt-2">
              <span>Total Pendapatan</span>
              <span className="font-mono-num">{formatRupiah(periodLedger.labaRugi.totalPendapatan)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Harga Pokok Penjualan (HPP)</div>
            {periodLedger.labaRugi.hpp.map((x) => (
              <div key={x.coa.id} className="flex justify-between text-xs">
                <span>{x.coa.nama}</span>
                <span className="font-mono-num">{formatRupiah(x.nilai)}</span>
              </div>
            ))}
            <div className="flex justify-between font-bold border-t border-slate-200 pt-2">
              <span>Laba Kotor</span>
              <span className="font-mono-num">{formatRupiah(periodLedger.labaRugi.labaKotor)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Beban Operasional & Overhead
            </div>
            {periodLedger.labaRugi.bebanOperasional.map((x) => (
              <div key={x.coa.id} className="flex justify-between text-xs">
                <span>{x.coa.nama}</span>
                <span className="font-mono-num">{formatRupiah(x.nilai)}</span>
              </div>
            ))}
            <div className="flex justify-between text-xs font-semibold border-t border-slate-100 pt-1">
              <span>Subtotal Operasional & Overhead</span>
              <span className="font-mono-num">{formatRupiah(periodLedger.labaRugi.totalBebanOperasional)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Biaya Marketing & Iklan
            </div>
            {periodLedger.labaRugi.bebanMarketing.map((x) => (
              <div key={x.coa.id} className="flex justify-between text-xs">
                <span>{x.coa.nama}</span>
                <span className="font-mono-num">{formatRupiah(x.nilai)}</span>
              </div>
            ))}
            <div className="flex justify-between text-xs font-semibold border-t border-slate-100 pt-1">
              <span>Subtotal Biaya Marketing</span>
              <span className="font-mono-num text-teal-800">{formatRupiah(periodLedger.labaRugi.totalBebanMarketing)}</span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 text-white p-4 flex justify-between items-center">
            <span className="font-bold">Laba Bersih Usaha</span>
            <span className="text-xl font-bold font-mono-num">
              {formatRupiah(periodLedger.labaRugi.labaBersih)}
            </span>
          </div>
        </div>
      )}

      {/* TAB 3: Neraca */}
      {tab === 'NERACA' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Aset (Harta Usaha)</h2>
            <div className="divide-y divide-slate-100 text-xs">
              {[...periodLedger.neraca.asetLancar, ...periodLedger.neraca.asetTetap].map((a) => (
                <div key={a.coa.id} className="py-2 flex justify-between">
                  <span>
                    {snapshot.infoUsaha.mode === 'LENGKAP' ? `${a.coa.kode} · ` : ''}
                    {a.coa.nama}
                  </span>
                  <span className="font-mono-num font-semibold">{formatRupiah(a.saldo)}</span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-between font-bold text-sm">
              <span>Total Aset</span>
              <span className="font-mono-num">{formatRupiah(periodLedger.neraca.totalAset)}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Kewajiban & Ekuitas (Modal)</h2>
            <div className="divide-y divide-slate-100 text-xs">
              {periodLedger.neraca.kewajiban.map((k) => (
                <div key={k.coa.id} className="py-2 flex justify-between">
                  <span>{k.coa.nama}</span>
                  <span className="font-mono-num font-semibold">{formatRupiah(k.saldo)}</span>
                </div>
              ))}
              {periodLedger.neraca.ekuitas.map((eq) => (
                <div key={eq.coa.id} className="py-2 flex justify-between">
                  <span>{eq.coa.nama}</span>
                  <span className="font-mono-num font-semibold">{formatRupiah(eq.saldo)}</span>
                </div>
              ))}
              <div className="py-2 flex justify-between">
                <span>Laba Tahun Berjalan</span>
                <span className="font-mono-num font-semibold">
                  {formatRupiah(periodLedger.neraca.labaBerjalan)}
                </span>
              </div>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-between font-bold text-sm">
              <span>Total Kewajiban & Ekuitas</span>
              <span className="font-mono-num">{formatRupiah(periodLedger.neraca.totalPasiva)}</span>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-900 flex justify-between">
              <span>Invarian Neraca Selisih (Aset - Pasiva):</span>
              <span className="font-mono-num">{formatRupiah(periodLedger.neraca.selisih)}</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Arus Kas */}
      {tab === 'ARUS_KAS' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 max-w-2xl space-y-3 text-xs">
          <h2 className="text-lg font-bold text-slate-900 mb-2">Ringkasan Arus Kas</h2>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span>Saldo Kas Awal</span>
            <span className="font-mono-num font-semibold">{formatRupiah(periodLedger.arusKas.kasAwal)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100 text-emerald-700">
            <span>Arus Kas Masuk (Penjualan & Piutang)</span>
            <span className="font-mono-num font-semibold">+{formatRupiah(periodLedger.arusKas.arusMasukOperasional)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100 text-rose-700">
            <span>Belanja Bahan Baku & Upah Produksi</span>
            <span className="font-mono-num font-semibold">-{formatRupiah(periodLedger.arusKas.arusKeluarBahan)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100 text-rose-700">
            <span>Pengeluaran Operasional & Overhead</span>
            <span className="font-mono-num font-semibold">-{formatRupiah(periodLedger.arusKas.arusKeluarOperasional)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100 text-rose-700">
            <span>Pengeluaran Biaya Marketing</span>
            <span className="font-mono-num font-semibold">-{formatRupiah(periodLedger.arusKas.arusKeluarMarketing)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span>Investasi Peralatan & Mesin</span>
            <span className="font-mono-num font-semibold">-{formatRupiah(periodLedger.arusKas.arusInvestasiAset)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span>Pendanaan (Setoran Modal / Prive)</span>
            <span className="font-mono-num font-semibold">{formatRupiah(periodLedger.arusKas.arusPendanaanModalPrive)}</span>
          </div>
          <div className="flex justify-between pt-3 text-sm font-bold text-slate-900">
            <span>Saldo Kas Akhir Aktual (Semua Rekening)</span>
            <span className="font-mono-num text-teal-800">{formatRupiah(periodLedger.arusKas.kasAkhir)}</span>
          </div>
        </div>
      )}

      {/* TAB 5: Ringkasan Operasional & Jurnal Double Entry */}
      {tab === 'RINGKASAN_JURNAL' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
            <div className="font-bold text-base text-slate-900">
              Buku Jurnal Umum Double-Entry ({periodLedger.jurnal.length} baris)
            </div>
            <div className="font-mono-num text-slate-700">
              Total Debit: <strong>{formatRupiah(periodLedger.totalDebit)}</strong> · Total Kredit:{' '}
              <strong>{formatRupiah(periodLedger.totalKredit)}</strong>
            </div>
          </div>
          <div className="overflow-x-auto max-h-[500px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 px-3">Tanggal</th>
                  <th className="py-2 px-3">Akun COA</th>
                  <th className="py-2 px-3">Keterangan</th>
                  <th className="py-2 px-3 text-right">Debit</th>
                  <th className="py-2 px-3 text-right">Kredit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periodLedger.jurnal.map((j) => {
                  const c = coaMap.get(j.coaId);
                  return (
                    <tr key={j.id}>
                      <td className="py-2 px-3 font-mono-num whitespace-nowrap">
                        {j.tanggal === '1970-01-01'
                          ? 'Saldo Awal'
                          : formatTanggalDisplay(j.tanggal, snapshot.infoUsaha.formatTanggal)}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">
                        <span className="font-mono-num text-slate-500 mr-1.5">{c?.kode || j.coaId}</span>
                        {c?.nama || j.coaId}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{j.keterangan}</td>
                      <td className="py-2 px-3 text-right font-mono-num">
                        {j.debit > 0 ? formatRupiah(j.debit) : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num">
                        {j.kredit > 0 ? formatRupiah(j.kredit) : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
      <CatalogExportModal
        open={showCatalogModal}
        onClose={() => setShowCatalogModal(false)}
      />
    </div>
  );
};
