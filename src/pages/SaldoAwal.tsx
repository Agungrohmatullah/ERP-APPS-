import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { Rekening, SaldoAwal as SaldoAwalType } from '../types/domain';
import { formatRupiah } from '../utils/format';
import { generateId } from '../utils/id';

export const SaldoAwal: React.FC = () => {
  const { snapshot, ledger, saveSaldoAwalAll, showToast } = useApp();

  const [rekDraft, setRekDraft] = useState<Rekening[]>([]);
  const [bahanDraft, setBahanDraft] = useState<Record<string, { qty: number; nilai: number }>>({});
  const [produkDraft, setProdukDraft] = useState<Record<string, { qty: number; hpp: number }>>({});
  const [coaDraft, setCoaDraft] = useState<SaldoAwalType[]>([]);

  useEffect(() => {
    setRekDraft(snapshot.rekening.map((r) => ({ ...r })));
    const bMap: Record<string, { qty: number; nilai: number }> = {};
    snapshot.bahan.forEach((b) => {
      bMap[b.id] = { qty: b.stokAwalQty || 0, nilai: b.stokAwalNilai || 0 };
    });
    setBahanDraft(bMap);

    const pMap: Record<string, { qty: number; hpp: number }> = {};
    snapshot.produk.forEach((p) => {
      pMap[p.id] = { qty: p.stokAwalQty || 0, hpp: p.hppAwal || 0 };
    });
    setProdukDraft(pMap);

    setCoaDraft(snapshot.saldoAwal.map((s) => ({ ...s })));
  }, [snapshot]);

  const totalRek = rekDraft.reduce((s, r) => s + (r.saldoAwal || 0), 0);
  const totalBahan = Object.values(bahanDraft).reduce((s, b) => s + (b.nilai || 0), 0);
  const totalProduk = Object.values(produkDraft).reduce((s, p) => s + p.qty * p.hpp, 0);
  const totalCoaNet = coaDraft.reduce((s, sa) => {
    const coa = snapshot.coa.find((c) => c.id === sa.coaId);
    const sign = coa?.normalBalance === 'KREDIT' ? -1 : 1;
    return s + sign * (sa.nilai || 0);
  }, 0);
  const modalPenyeimbang = totalRek + totalBahan + totalProduk + totalCoaNet;

  const handleSave = async () => {
    await saveSaldoAwalAll({
      rekeningList: rekDraft,
      bahanUpdates: snapshot.bahan.map((b) => ({
        bahanId: b.id,
        qty: bahanDraft[b.id]?.qty || 0,
        nilai: bahanDraft[b.id]?.nilai || 0,
      })),
      produkUpdates: snapshot.produk.map((p) => ({
        produkId: p.id,
        qty: produkDraft[p.id]?.qty || 0,
        hpp: produkDraft[p.id]?.hpp || 0,
      })),
      saldoAwalCoa: coaDraft.filter((x) => x.nilai > 0),
    });
    showToast('Seluruh Saldo Awal & Kartu Stok Awal tersimpan. Neraca Selisih = Rp 0.');
  };

  const otherCoas = snapshot.coa.filter(
    (c) => !['1101', '1102', '1103', '1301', '1302', '3101'].includes(c.id) &&
      (c.tipe === 'ASET' || c.tipe === 'KEWAJIBAN')
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Saldo Awal & Modal Awal</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Atur saldo kas awal, stok awal bahan baku, stok awal produk jadi (HPP), dan aset/utang awal.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap self-start"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Simpan Semua Saldo Awal</span>
        </button>
      </div>

      {/* Ringkasan Penyeimbang Modal */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-emerald-900">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
          <div>
            <div className="font-bold">Penyeimbang Otomatis ke Modal Pemilik (3101): {formatRupiah(modalPenyeimbang)}</div>
            <div className="text-emerald-800">
              Neraca Selisih sistem saat ini: <strong className="font-mono-num">{formatRupiah(ledger.neraca.selisih)}</strong>
            </div>
          </div>
        </div>
        <div className="text-xs font-mono-num text-emerald-900">
          Kas {formatRupiah(totalRek)} · Bahan {formatRupiah(totalBahan)} · Produk {formatRupiah(totalProduk)}
        </div>
      </div>

      {/* 1. Saldo Awal Rekening */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">1. Saldo Awal Kas, Bank & E-Wallet</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {rekDraft.map((r, idx) => (
            <div key={r.id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
              <div className="text-xs font-bold text-slate-900">{r.nama}</div>
              <div className="text-[11px] text-slate-500">{r.tipe} · COA {r.coaId}</div>
              <input
                type="number"
                value={r.saldoAwal}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  setRekDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, saldoAwal: val } : x)));
                }}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-mono-num font-bold text-right"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 2. Stok Awal Bahan */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">2. Stok Awal Bahan Baku</h2>
        {snapshot.bahan.length === 0 ? (
          <div className="text-xs text-slate-500">Belum ada bahan baku terdaftar.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Nama Bahan</th>
                  <th className="py-2 pr-3">Satuan</th>
                  <th className="py-2 pr-3 text-right">Stok Awal Qty</th>
                  <th className="py-2 text-right">Total Nilai (Rp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.bahan.map((b) => {
                  const d = bahanDraft[b.id] || { qty: 0, nilai: 0 };
                  return (
                    <tr key={b.id}>
                      <td className="py-2 pr-3 font-semibold text-slate-900">{b.nama}</td>
                      <td className="py-2 pr-3 text-slate-600">{b.satuan}</td>
                      <td className="py-2 pr-3 text-right">
                        <input
                          type="number"
                          value={d.qty}
                          onChange={(e) => {
                            const q = Math.max(0, Number(e.target.value) || 0);
                            setBahanDraft((prev) => ({
                              ...prev,
                              [b.id]: {
                                qty: q,
                                nilai: b.hargaTerakhir > 0 ? Math.round(q * b.hargaTerakhir) : d.nilai,
                              },
                            }));
                          }}
                          className="w-24 h-9 px-2.5 rounded-lg border border-slate-200 font-mono-num text-right"
                        />
                      </td>
                      <td className="py-2 text-right">
                        <input
                          type="number"
                          value={d.nilai}
                          onChange={(e) => {
                            const v = Math.max(0, Number(e.target.value) || 0);
                            setBahanDraft((prev) => ({
                              ...prev,
                              [b.id]: { ...d, nilai: v },
                            }));
                          }}
                          className="w-36 h-9 px-2.5 rounded-lg border border-slate-200 font-mono-num text-right"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Stok Awal Produk Jadi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">3. Stok Awal Produk Jadi (Qty × HPP)</h2>
        <p className="text-xs text-slate-500">
          Otomatis tercatat sebagai "Stok Awal" di Kartu Stok Produk tanpa merusak keseimbangan Neraca.
        </p>
        {snapshot.produk.length === 0 ? (
          <div className="text-xs text-slate-500">Belum ada produk jadi terdaftar.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">SKU & Produk</th>
                  <th className="py-2 pr-3 text-right">Stok Awal Qty</th>
                  <th className="py-2 pr-3 text-right">HPP / Unit (Rp)</th>
                  <th className="py-2 text-right">Nilai Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.produk.map((p) => {
                  const d = produkDraft[p.id] || { qty: 0, hpp: 0 };
                  return (
                    <tr key={p.id}>
                      <td className="py-2 pr-3">
                        <span className="font-mono-num font-bold text-teal-800 mr-2">{p.sku}</span>
                        <span className="font-semibold text-slate-900">{p.nama} ({p.varian})</span>
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <input
                          type="number"
                          value={d.qty}
                          onChange={(e) => {
                            const q = Math.max(0, Number(e.target.value) || 0);
                            setProdukDraft((prev) => ({ ...prev, [p.id]: { ...d, qty: q } }));
                          }}
                          className="w-24 h-9 px-2.5 rounded-lg border border-slate-200 font-mono-num text-right"
                        />
                      </td>
                      <td className="py-2 pr-3 text-right">
                        <input
                          type="number"
                          value={d.hpp}
                          onChange={(e) => {
                            const h = Math.max(0, Number(e.target.value) || 0);
                            setProdukDraft((prev) => ({ ...prev, [p.id]: { ...d, hpp: h } }));
                          }}
                          className="w-32 h-9 px-2.5 rounded-lg border border-slate-200 font-mono-num text-right"
                        />
                      </td>
                      <td className="py-2 text-right font-mono-num font-bold text-slate-900">
                        {formatRupiah(d.qty * d.hpp)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Saldo Awal COA Lain (Aset Tetap / Utang) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">4. Saldo Awal Aset Tetap & Kewajiban Lain</h2>
          <button
            type="button"
            onClick={() =>
              setCoaDraft((prev) => [
                ...prev,
                { id: generateId('sa'), coaId: otherCoas[0]?.id || '1501', nilai: 0, keterangan: '' },
              ])
            }
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Baris COA</span>
          </button>
        </div>
        {coaDraft.length === 0 ? (
          <div className="text-xs text-slate-500">
            Opsional: tambahkan jika memiliki nilai Mesin Jahit awal atau Utang Usaha awal.
          </div>
        ) : (
          <div className="space-y-2">
            {coaDraft.map((sa, idx) => (
              <div key={sa.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-5">
                  <select
                    value={sa.coaId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCoaDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, coaId: val } : x)));
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                  >
                    {otherCoas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.kode} · {c.nama} ({c.tipe})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="number"
                    value={sa.nilai}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      setCoaDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, nilai: v } : x)));
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono-num text-right"
                  />
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    value={sa.keterangan || ''}
                    placeholder="Keterangan"
                    onChange={(e) => {
                      const k = e.target.value;
                      setCoaDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, keterangan: k } : x)));
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div className="sm:col-span-1 text-right">
                  <button
                    type="button"
                    onClick={() => setCoaDraft((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
