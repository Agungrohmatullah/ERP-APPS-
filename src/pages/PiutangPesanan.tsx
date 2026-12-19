import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Receipt, Trash2, Users } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { AccountSelector } from '../components/AccountSelector';
import { ComboboxOption, SearchableCombobox } from '../components/SearchableCombobox';
import { pokayokeService } from '../engine/pokayokeService';
import { PesananItem, StatusBayar } from '../types/domain';
import { formatAngka, formatRupiah, formatTanggalDisplay, todayISO } from '../utils/format';

interface CartLine {
  key: string;
  produkId: string;
  qty: number;
  hargaSatuan: number;
}

export const PiutangPesanan: React.FC = () => {
  const { snapshot, ledger, addPelanggan, addPesanan, bayarPiutang, showToast } = useApp();
  const [tab, setTab] = useState<'PESANAN' | 'PIUTANG' | 'PELANGGAN'>('PESANAN');

  const defaultRekId =
    snapshot.rekening.find((r) => r.isDefault)?.id || snapshot.rekening[0]?.id || '';

  // Pesanan Form
  const [tanggal, setTanggal] = useState(todayISO());
  const [pelangganId, setPelangganId] = useState(snapshot.pelanggan[0]?.id || '');
  const [metodeBayar, setMetodeBayar] = useState('Tunai');
  const [rekeningId, setRekeningId] = useState(defaultRekId);
  const [statusBayar, setStatusBayar] = useState<StatusBayar>('LUNAS');
  const [dibayarInput, setDibayarInput] = useState('');
  const [catatan, setCatatan] = useState('');
  const [lines, setLines] = useState<CartLine[]>([
    {
      key: 'c1',
      produkId: snapshot.produk[0]?.id || '',
      qty: 1,
      hargaSatuan:
        snapshot.produk[0]?.hargaPromo || snapshot.produk[0]?.hargaNormal || 0,
    },
  ]);
  const [error, setError] = useState('');

  // Pelanggan Form
  const [plgNama, setPlgNama] = useState('');
  const [plgKontak, setPlgKontak] = useState('');
  const [plgAlamat, setPlgAlamat] = useState('');

  // Piutang payment rekening
  const [bayarRekId, setBayarRekId] = useState(defaultRekId);

  const produkMap = useMemo(() => new Map(snapshot.produk.map((p) => [p.id, p])), [snapshot.produk]);
  const pelangganMap = useMemo(
    () => new Map(snapshot.pelanggan.map((p) => [p.id, p])),
    [snapshot.pelanggan]
  );

  const pelangganOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.pelanggan.map((p) => ({
        id: p.id,
        label: p.nama,
        sublabel: `${p.kontak || '-'} · ${p.alamat || '-'}`,
      })),
    [snapshot.pelanggan]
  );

  const produkOptions: ComboboxOption[] = useMemo(
    () =>
      snapshot.produk
        .filter((p) => p.status === 'AKTIF')
        .map((p) => ({
          id: p.id,
          label: `${p.sku} · ${p.nama} (${p.varian})`,
          sublabel: `Harga: ${formatRupiah(p.hargaPromo || p.hargaNormal)} · Stok: ${
            ledger.produkStockMap[p.id]?.saldoAkhir ?? 0
          }`,
        })),
    [ledger.produkStockMap, snapshot.produk]
  );

  const totalPesanan = useMemo(
    () => lines.reduce((s, l) => s + Math.round((l.qty || 0) * (l.hargaSatuan || 0)), 0),
    [lines]
  );

  const jumlahDibayar =
    statusBayar === 'LUNAS'
      ? totalPesanan
      : statusBayar === 'KREDIT'
      ? 0
      : Math.min(totalPesanan, Math.max(0, Number(dibayarInput) || 0));

  const handleSavePesanan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!pelangganId) {
      setError('Pilih atau tambahkan pelanggan terlebih dahulu.');
      return;
    }

    const items: PesananItem[] = [];
    for (const l of lines) {
      const p = produkMap.get(l.produkId);
      if (!p) {
        setError('Pilih produk pada setiap baris.');
        return;
      }
      if (l.qty <= 0) {
        setError('Qty penjualan harus lebih dari 0.');
        return;
      }
      const stok = ledger.produkStockMap[p.id]?.saldoAkhir ?? 0;
      const err = pokayokeService.validateStokProdukCukup(p, stok, l.qty);
      if (err) {
        setError(err.message);
        return;
      }
      const diskonPersen =
        p.hargaNormal > 0 && l.hargaSatuan < p.hargaNormal
          ? Math.round(((p.hargaNormal - l.hargaSatuan) / p.hargaNormal) * 100)
          : 0;
      items.push({
        produkId: p.id,
        sku: p.sku,
        namaProduk: `${p.nama} (${p.varian})`,
        qty: l.qty,
        hargaNormal: p.hargaNormal,
        hargaSatuan: l.hargaSatuan,
        diskonPersen,
        subtotal: Math.round(l.qty * l.hargaSatuan),
      });
    }

    await addPesanan({
      tanggal,
      pelangganId,
      items,
      total: totalPesanan,
      dibayar: jumlahDibayar,
      metodeBayar,
      rekeningId: statusBayar === 'KREDIT' ? undefined : rekeningId,
      statusBayar,
      diskon: 0,
      catatan: catatan.trim() || undefined,
    });

    setLines([
      {
        key: String(Date.now()),
        produkId: snapshot.produk[0]?.id || '',
        qty: 1,
        hargaSatuan:
          snapshot.produk[0]?.hargaPromo || snapshot.produk[0]?.hargaNormal || 0,
      },
    ]);
    setDibayarInput('');
    setCatatan('');
    showToast(`Penjualan ${formatRupiah(totalPesanan)} tersimpan. Stok berkurang & jurnal seimbang.`);
  };

  const handleCreatePelanggan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plgNama.trim()) return;
    const created = await addPelanggan({
      nama: plgNama.trim(),
      kontak: plgKontak.trim(),
      alamat: plgAlamat.trim(),
    });
    setPelangganId(created.id);
    setPlgNama('');
    setPlgKontak('');
    setPlgAlamat('');
    showToast(`Pelanggan "${created.nama}" ditambahkan.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Penjualan, Piutang & Pelanggan</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Catat pesanan tunai maupun tempo, hitung diskon promo otomatis, dan lacak pelunasan piutang.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 self-start">
          {(
            [
              { id: 'PESANAN', label: 'Buat Pesanan' },
              { id: 'PIUTANG', label: `Piutang (${snapshot.piutang.filter((x) => x.status === 'BELUM_LUNAS').length})` },
              { id: 'PELANGGAN', label: `Pelanggan (${snapshot.pelanggan.length})` },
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
      </div>

      {tab === 'PESANAN' && (
        <div className="space-y-6">
          <form onSubmit={handleSavePesanan} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5">
                <SearchableCombobox
                  label="Pelanggan"
                  options={pelangganOptions}
                  value={pelangganId}
                  onChange={setPelangganId}
                  onQuickAdd={async (name) => {
                    const created = await addPelanggan({ nama: name, kontak: '-', alamat: '-' });
                    setPelangganId(created.id);
                    showToast(`Pelanggan "${created.nama}" ditambahkan.`);
                  }}
                  quickAddLabel="Tambah pelanggan baru"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Tanggal</label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Status Bayar</label>
                <select
                  value={statusBayar}
                  onChange={(e) => setStatusBayar(e.target.value as StatusBayar)}
                  className="w-full h-11 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="LUNAS">LUNAS</option>
                  <option value="SEBAGIAN">DP / Sebagian</option>
                  <option value="KREDIT">Kredit / Tempo</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Metode</label>
                <select
                  value={metodeBayar}
                  onChange={(e) => setMetodeBayar(e.target.value)}
                  className="w-full h-11 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  <option value="Tunai">Tunai</option>
                  <option value="Transfer Bank">Transfer Bank</option>
                  <option value="QRIS / E-Wallet">QRIS / E-Wallet</option>
                  <option value="Kredit / Tempo">Kredit / Tempo</option>
                </select>
              </div>
            </div>

            {/* Lines */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Item Produk Terjual</span>
                <button
                  type="button"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      { key: String(Date.now()), produkId: '', qty: 1, hargaSatuan: 0 },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Produk</span>
                </button>
              </div>

              {lines.map((line, idx) => {
                const p = produkMap.get(line.produkId);
                const diskon =
                  p && p.hargaNormal > 0 && line.hargaSatuan < p.hargaNormal
                    ? Math.round(((p.hargaNormal - line.hargaSatuan) / p.hargaNormal) * 100)
                    : 0;
                return (
                  <div
                    key={line.key}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <div className="md:col-span-5">
                      <SearchableCombobox
                        options={produkOptions}
                        value={line.produkId}
                        onChange={(id) => {
                          const pr = produkMap.get(id);
                          setLines((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? { ...x, produkId: id, hargaSatuan: pr?.hargaPromo || pr?.hargaNormal || 0 }
                                : x
                            )
                          );
                        }}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">Qty</label>
                      <input
                        type="number"
                        value={line.qty}
                        onChange={(e) => {
                          const q = Number(e.target.value) || 0;
                          setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, qty: q } : x)));
                        }}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-num text-right"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Harga Jual {diskon > 0 ? `(Diskon ${diskon}%)` : ''}
                      </label>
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
                      <div className="text-sm font-bold font-mono-num py-2">
                        {formatRupiah(Math.round(line.qty * line.hargaSatuan))}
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

            {statusBayar === 'SEBAGIAN' && (
              <div className="max-w-xs">
                <label className="block text-xs font-medium text-slate-700 mb-1">Jumlah DP Diterima (Rp)</label>
                <input
                  type="number"
                  value={dibayarInput}
                  onChange={(e) => setDibayarInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono-num"
                />
              </div>
            )}

            {statusBayar !== 'KREDIT' && (
              <AccountSelector
                label="Masuk ke Rekening Mana?"
                value={rekeningId}
                onChange={setRekeningId}
              />
            )}

            {error && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs text-slate-500">Total Pesanan:</span>{' '}
                <strong className="text-lg font-mono-num text-slate-900">{formatRupiah(totalPesanan)}</strong>
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Simpan Pesanan</span>
              </button>
            </div>
          </form>

          {/* Riwayat Pesanan */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">Riwayat Pesanan</h2>
            </div>
            {snapshot.pesanan.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">Belum ada pesanan tercatat.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Tanggal</th>
                      <th className="py-2 pr-3">Pelanggan</th>
                      <th className="py-2 pr-3">Item SKU</th>
                      <th className="py-2 pr-3 text-right">Total</th>
                      <th className="py-2 pr-3 text-right">Dibayar</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshot.pesanan.map((ps) => (
                      <tr key={ps.id}>
                        <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                          {formatTanggalDisplay(ps.tanggal, snapshot.infoUsaha.formatTanggal)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {pelangganMap.get(ps.pelangganId)?.nama || ps.pelangganId}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">
                          {ps.items.map((it) => `${it.sku} (${formatAngka(it.qty)})`).join(', ')}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-num font-bold">
                          {formatRupiah(ps.total)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-num">
                          {formatRupiah(ps.dibayar)}
                        </td>
                        <td className="py-2.5 font-semibold text-teal-800">{ps.statusBayar}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'PIUTANG' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <AccountSelector
            label="Pilih Rekening Penerima Pelunasan Piutang"
            value={bayarRekId}
            onChange={setBayarRekId}
          />
          {snapshot.piutang.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">Tidak ada piutang pelanggan.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Pelanggan</th>
                    <th className="py-2 pr-3 text-right">Total Tagihan</th>
                    <th className="py-2 pr-3 text-right">Sudah Dibayar</th>
                    <th className="py-2 pr-3 text-right">Sisa Piutang</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snapshot.piutang.map((pt) => {
                    const sisa = Math.max(0, pt.nominal - pt.dibayar);
                    return (
                      <tr key={pt.id}>
                        <td className="py-2.5 pr-3 font-mono-num">
                          {formatTanggalDisplay(pt.tanggal, snapshot.infoUsaha.formatTanggal)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {pelangganMap.get(pt.pelangganId)?.nama || pt.pelangganId}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-num">{formatRupiah(pt.nominal)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono-num">{formatRupiah(pt.dibayar)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono-num font-bold text-amber-800">
                          {formatRupiah(sisa)}
                        </td>
                        <td className="py-2.5 text-right">
                          {sisa > 0 ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await bayarPiutang(pt.id, bayarRekId, sisa);
                                showToast(`Pelunasan piutang ${formatRupiah(sisa)} dicatat.`);
                              }}
                              className="rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-800"
                            >
                              Catat Lunas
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
      )}

      {tab === 'PELANGGAN' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreatePelanggan}
            className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 space-y-3 self-start"
          >
            <h2 className="text-base font-bold text-slate-900">Tambah Pelanggan Baru</h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Pelanggan</label>
              <input
                type="text"
                value={plgNama}
                onChange={(e) => setPlgNama(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kontak / WhatsApp</label>
              <input
                type="text"
                value={plgKontak}
                onChange={(e) => setPlgKontak(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Alamat</label>
              <textarea
                rows={2}
                value={plgAlamat}
                onChange={(e) => setPlgAlamat(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Simpan Pelanggan
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">Data Pelanggan</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Nama</th>
                    <th className="py-2 pr-3">Kontak</th>
                    <th className="py-2">Alamat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snapshot.pelanggan.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{p.nama}</td>
                      <td className="py-2.5 pr-3 font-mono-num text-slate-700">{p.kontak}</td>
                      <td className="py-2.5 text-slate-600">{p.alamat}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
