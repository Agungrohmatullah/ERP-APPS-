import React, { useMemo, useState } from 'react';
import { CheckCircle2, Scale } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { AccountSelector } from '../components/AccountSelector';
import { formatRupiah, formatTanggalDisplay, todayISO } from '../utils/format';

export const PenyelarasanKas: React.FC = () => {
  const { snapshot, ledger, addPenyesuaianKas, showToast } = useApp();
  const defaultRekId =
    snapshot.rekening.find((r) => r.isDefault)?.id || snapshot.rekening[0]?.id || '';

  const [rekeningId, setRekeningId] = useState(defaultRekId);
  const [saldoFisik, setSaldoFisik] = useState('');
  const [tanggal, setTanggal] = useState(todayISO());
  const [alasan, setAlasan] = useState('');
  const [error, setError] = useState('');

  const saldoSistem = ledger.rekeningBalances[rekeningId] ?? 0;
  const fisikNum = saldoFisik === '' ? saldoSistem : Number(saldoFisik) || 0;
  const selisih = fisikNum - saldoSistem;

  const rekMap = useMemo(() => new Map(snapshot.rekening.map((r) => [r.id, r])), [snapshot.rekening]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!rekeningId) {
      setError('Pilih rekening yang akan diselaraskan.');
      return;
    }
    if (!alasan.trim()) {
      setError('Alasan penyelarasan kas wajib diisi.');
      return;
    }
    if (selisih === 0) {
      setError('Saldo fisik sudah sama dengan saldo sistem (selisih = Rp 0).');
      return;
    }

    await addPenyesuaianKas({
      tanggal,
      rekeningId,
      saldoSistem,
      saldoFisik: fisikNum,
      selisih,
      alasan: alasan.trim(),
    });

    setSaldoFisik('');
    setAlasan('');
    showToast(`Penyelarasan kas tersimpan (${formatRupiah(selisih)}). Neraca tetap Rp 0.`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Penyelarasan Kas (Rekonsiliasi Rekening)</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Cocokkan saldo kas/bank tercatat dengan uang fisik di laci atau mutasi rekening bank.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <AccountSelector
          label="Pilih Rekening yang Diselaraskan"
          value={rekeningId}
          onChange={(id) => {
            setRekeningId(id);
            setError('');
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Saldo Tercatat Sistem</label>
            <div className="h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-end font-mono-num font-bold text-slate-800">
              {formatRupiah(saldoSistem)}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Saldo Fisik / Mutasi Bank (Rp)</label>
            <input
              type="number"
              value={saldoFisik}
              onChange={(e) => setSaldoFisik(e.target.value)}
              placeholder={String(saldoSistem)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-mono-num font-bold text-right"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-8">
            <label className="block text-xs font-medium text-slate-700 mb-1">Alasan Selisih (Wajib)</label>
            <input
              type="text"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Contoh: Biaya admin bank bulanan / kembalian kurang / bunga bank"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="sm:col-span-4 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="text-slate-600">Selisih:</span>
            <strong
              className={`font-mono-num text-sm ${
                selisih < 0 ? 'text-rose-700' : selisih > 0 ? 'text-emerald-700' : 'text-slate-900'
              }`}
            >
              {formatRupiah(selisih)}
            </strong>
          </div>
        </div>

        {error && <div className="text-xs font-semibold text-red-600">{error}</div>}

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Simpan Penyelarasan Kas</span>
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-teal-700" />
          <h2 className="text-base font-bold text-slate-900">Riwayat Penyelarasan Kas</h2>
        </div>
        {snapshot.penyesuaianKas.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">Belum ada riwayat penyelarasan kas.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Tanggal</th>
                  <th className="py-2 pr-3">Rekening</th>
                  <th className="py-2 pr-3 text-right">Saldo Sistem</th>
                  <th className="py-2 pr-3 text-right">Saldo Fisik</th>
                  <th className="py-2 pr-3 text-right">Selisih</th>
                  <th className="py-2">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.penyesuaianKas.map((pk) => (
                  <tr key={pk.id}>
                    <td className="py-2.5 pr-3 font-mono-num">
                      {formatTanggalDisplay(pk.tanggal, snapshot.infoUsaha.formatTanggal)}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {rekMap.get(pk.rekeningId)?.nama || pk.rekeningId}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-num">{formatRupiah(pk.saldoSistem)}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num">{formatRupiah(pk.saldoFisik)}</td>
                    <td
                      className={`py-2.5 pr-3 text-right font-mono-num font-bold ${
                        pk.selisih < 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatRupiah(pk.selisih)}
                    </td>
                    <td className="py-2.5 text-slate-600">{pk.alasan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
