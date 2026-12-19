import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { AccountSelector } from '../components/AccountSelector';
import { ComboboxOption, SearchableCombobox } from '../components/SearchableCombobox';
import { pokayokeService } from '../engine/pokayokeService';
import { PembelianBahanItem, StatusBayar } from '../types/domain';
import { formatAngka, formatRupiah, formatTanggalDisplay, todayISO } from '../utils/format';

interface DraftLine {
  key: string;
  bahanId: string;
  qty: number;
  hargaSatuan: number;
}

export const BeliBahan: React.FC = () => {
  const { snapshot, ledger, addPembelianBahan, lunasiPembelianBahan, showToast } = useApp();
  const defaultRekId =
    snapshot.rekening.find((r) => r.isDefault)?.id || snapshot.rekening[0]?.id || '';

  const [tanggal, setTanggal] = useState(todayISO());
  const [rekeningId, setRekeningId] = useState(defaultRekId);
  const [pemasok, setPemasok] = useState('');
  const [catatan, setCatatan] = useState('');
  const [statusBayar, setStatusBayar] = useState<StatusBayar>('LUNAS');
  const [dpDibayar, setDpDibayar] = useState('');
  const [confirmSaldoKurang, setConfirmSaldoKurang] = useState(false);
  const [error, setError] = useState('');

  const [lines, setLines] = useState<DraftLine[]>([
    { key: 'l1', bahanId: snapshot.bahan[0]?.id || '', qty: 1, hargaSatuan: snapshot.bahan[0]?.hargaTerakhir || 0 },
  ]);

  const bahanMap = useMemo(() => new Map(snapshot.bahan.map((b) => [b.id, b])), [snapshot.bahan]);
  const bahanOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.bahan.map((b) => ({
        id: b.id,
        label: b.nama,
        sublabel: `Satuan: ${b.satuan} · Harga terakhir ${formatRupiah(b.hargaTerakhir)}`,
      })),
    [snapshot.bahan]
  );

  const totalNota = useMemo(
    () => lines.reduce((s, l) => s + Math.round((l.qty || 0) * (l.hargaSatuan || 0)), 0),
    [lines]
  );

  const jumlahDibayar =
    statusBayar === 'LUNAS'
      ? totalNota
      : statusBayar === 'KREDIT'
      ? 0
      : Math.min(totalNota, Math.max(0, Number(dpDibayar) || 0));

  const saldoRek = ledger.rekeningBalances[rekeningId] ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const validItems: PembelianBahanItem[] = [];
    for (const l of lines) {
      if (!l.bahanId) {
        setError('Pilih bahan baku pada setiap baris.');
        return;
      }
      if (l.qty <= 0 || l.hargaSatuan <= 0) {
        setError('Qty dan Harga Satuan harus lebih dari 0.');
        return;
      }
      const b = bahanMap.get(l.bahanId);
      validItems.push({
        bahanId: l.bahanId,
        qty: l.qty,
        satuan: b?.satuan || 'pcs',
        hargaSatuan: l.hargaSatuan,
        subtotal: Math.round(l.qty * l.hargaSatuan),
      });
    }

    if (validItems.length === 0) {
      setError('Tambahkan minimal 1 item bahan baku.');
      return;
    }

    if (jumlahDibayar > 0) {
      const rek = snapshot.rekening.find((r) => r.id === rekeningId);
      const warn = pokayokeService.validateSaldoRekening(rek, saldoRek, jumlahDibayar);
      if (warn) {
        if (warn.severity === 'error') {
          setError(warn.message);
          return;
        }
        if (warn.confirmable && !confirmSaldoKurang) {
          setError(`${warn.title}: ${warn.message}`);
          return;
        }
      }
    }

    await addPembelianBahan({
      tanggal,
      rekeningId,
      pemasok: pemasok.trim() || undefined,
      items: validItems,
      total: totalNota,
      dibayar: jumlahDibayar,
      statusBayar,
      catatan: catatan.trim() || undefined,
    });

    setLines([{ key: String(Date.now()), bahanId: snapshot.bahan[0]?.id || '', qty: 1, hargaSatuan: snapshot.bahan[0]?.hargaTerakhir || 0 }]);
    setPemasok('');
    setCatatan('');
    setDpDibayar('');
    setConfirmSaldoKurang(false);
    showToast(`Pembelian ${validItems.length} bahan (${formatRupiah(totalNota)}) tersimpan. Stok & Kartu Stok bertambah.`);
  };

  const rekMap = useMemo(() => new Map(snapshot.rekening.map((r) => [r.id, r])), [snapshot.rekening]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Beli Bahan Baku — Banyak Bahan (1 Struk)</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Catat banyak jenis bahan dalam satu nota belanja. Saldo rekening terpotong sekali, stok & harga beli tiap bahan otomatis terbarui.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Nota</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Toko / Pemasok</label>
            <input
              type="text"
              value={pemasok}
              onChange={(e) => setPemasok(e.target.value)}
              placeholder="Contoh: Toko Kain Textile Jaya"
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Status Pembayaran</label>
            <select
              value={statusBayar}
              onChange={(e) => setStatusBayar(e.target.value as StatusBayar)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm"
            >
              <option value="LUNAS">Bayar Lunas Sekarang</option>
              <option value="SEBAGIAN">Bayar Sebagian (DP) + Utang Usaha</option>
              <option value="KREDIT">Kredit / Tempo Penuh (Utang 2101)</option>
            </select>
          </div>
        </div>

        {/* Multi-row items */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Daftar Barang di Struk Ini</h2>
            <button
              type="button"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  { key: String(Date.now() + prev.length), bahanId: '', qty: 1, hargaSatuan: 0 },
                ])
              }
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Baris Bahan</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {lines.map((line, idx) => {
              const bahan = bahanMap.get(line.bahanId);
              const sub = Math.round((line.qty || 0) * (line.hargaSatuan || 0));
              return (
                <div
                  key={line.key}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                >
                  <div className="md:col-span-5">
                    <SearchableCombobox
                      label={idx === 0 ? 'Pilih Bahan Baku' : undefined}
                      placeholder="Cari bahan..."
                      options={bahanOptions}
                      value={line.bahanId}
                      onChange={(id) => {
                        const b = bahanMap.get(id);
                        setLines((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, bahanId: id, hargaSatuan: b?.hargaTerakhir || x.hargaSatuan }
                              : x
                          )
                        );
                      }}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Qty ({bahan?.satuan || 'unit'})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={line.qty}
                      onChange={(e) => {
                        const q = Number(e.target.value) || 0;
                        setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, qty: q } : x)));
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-num text-right"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Harga Satuan (Rp)</label>
                    <input
                      type="number"
                      value={line.hargaSatuan}
                      onChange={(e) => {
                        const h = Number(e.target.value) || 0;
                        setLines((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, hargaSatuan: h } : x))
                        );
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-num text-right"
                    />
                  </div>
                  <div className="md:col-span-2 text-right">
                    <div className="text-[11px] text-slate-500">Subtotal</div>
                    <div className="text-sm font-bold font-mono-num text-slate-900 py-2">
                      {formatRupiah(sub)}
                    </div>
                  </div>
                  <div className="md:col-span-1 text-right">
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {statusBayar === 'SEBAGIAN' && (
          <div className="max-w-xs">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Jumlah DP Dibayar Sekarang (Rp)
            </label>
            <input
              type="number"
              value={dpDibayar}
              onChange={(e) => setDpDibayar(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono-num"
            />
          </div>
        )}

        {statusBayar !== 'KREDIT' && (
          <AccountSelector
            value={rekeningId}
            onChange={(id) => {
              setRekeningId(id);
              setConfirmSaldoKurang(false);
              setError('');
            }}
            nominalKeluar={jumlahDibayar}
          />
        )}

        {error && (
          <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800 space-y-2">
            <div className="flex items-start gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {jumlahDibayar > saldoRek && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmSaldoKurang}
                  onChange={(e) => setConfirmSaldoKurang(e.target.checked)}
                />
                <span>Tetap simpan pembelian walau saldo rekening minus</span>
              </label>
            )}
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm">
            <span className="text-slate-500">Total Struk:</span>{' '}
            <strong className="font-mono-num text-lg text-slate-900">{formatRupiah(totalNota)}</strong>
            {statusBayar !== 'LUNAS' && (
              <span className="ml-3 text-xs text-amber-800 font-semibold">
                Masuk Utang Usaha: {formatRupiah(totalNota - jumlahDibayar)}
              </span>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Simpan Struk Beli Bahan</span>
          </button>
        </div>
      </form>

      {/* Riwayat Beli Bahan */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Riwayat Pembelian Bahan</h2>
        {snapshot.pembelianBahan.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">Belum ada riwayat pembelian bahan.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Tanggal</th>
                  <th className="py-2 pr-3">Pemasok & Item</th>
                  <th className="py-2 pr-3">Rekening</th>
                  <th className="py-2 pr-3 text-right">Total</th>
                  <th className="py-2 pr-3 text-right">Dibayar</th>
                  <th className="py-2 text-right">Status / Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.pembelianBahan.map((pb) => {
                  const sisa = Math.max(0, pb.total - pb.dibayar);
                  return (
                    <tr key={pb.id}>
                      <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                        {formatTanggalDisplay(pb.tanggal, snapshot.infoUsaha.formatTanggal)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{pb.pemasok || 'Pemasok Umum'}</div>
                        <div className="text-[11px] text-slate-500">
                          {pb.items
                            .map((it) => `${bahanMap.get(it.bahanId)?.nama || it.bahanId} (${formatAngka(it.qty)} ${it.satuan})`)
                            .join(', ')}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">{rekMap.get(pb.rekeningId)?.nama || pb.rekeningId}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num font-bold">
                        {formatRupiah(pb.total)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num">
                        {formatRupiah(pb.dibayar)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {sisa > 0 ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await lunasiPembelianBahan(pb.id, rekeningId, sisa);
                              showToast(`Utang pembelian ${formatRupiah(sisa)} dilunasi.`);
                            }}
                            className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                          >
                            Lunasi ({formatRupiah(sisa)})
                          </button>
                        ) : (
                          <span className="text-emerald-700 font-semibold">LUNAS</span>
                        )}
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
  );
};
