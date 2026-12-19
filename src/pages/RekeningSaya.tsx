import React, { useState } from 'react';
import { Banknote, Building2, Plus, Smartphone, Star, Trash2, Edit3 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { Rekening, TipeRekening } from '../types/domain';
import { formatRupiah, parseAngkaInput } from '../utils/format';
import { generateId } from '../utils/id';

export const RekeningSaya: React.FC = () => {
  const { snapshot, ledger, saveRekening, deleteRekening, showToast } = useApp();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nama, setNama] = useState('');
  const [tipe, setTipe] = useState<TipeRekening>('KAS');
  const [saldoAwalStr, setSaldoAwalStr] = useState('0');
  const [urutan, setUrutan] = useState(snapshot.rekening.length + 1);
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState('');

  const coaForTipe = (t: TipeRekening) =>
    t === 'BANK' ? '1102' : t === 'EWALLET' ? '1103' : '1101';

  const startEdit = (r: Rekening) => {
    setEditingId(r.id);
    setNama(r.nama);
    setTipe(r.tipe);
    setSaldoAwalStr(String(r.saldoAwal || 0));
    setUrutan(r.urutan);
    setIsDefault(r.isDefault);
    setError('');
  };

  const resetForm = () => {
    setEditingId(null);
    setNama('');
    setTipe('KAS');
    setSaldoAwalStr('0');
    setUrutan(snapshot.rekening.length + 1);
    setIsDefault(false);
    setError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!nama.trim()) {
      setError('Nama rekening wajib diisi.');
      return;
    }
    const dup = snapshot.rekening.find(
      (r) => r.id !== editingId && r.nama.toLowerCase() === nama.trim().toLowerCase()
    );
    if (dup) {
      setError(`Rekening "${dup.nama}" sudah terdaftar.`);
      return;
    }
    const rek: Rekening = {
      id: editingId || generateId('rek'),
      nama: nama.trim(),
      tipe,
      coaId: coaForTipe(tipe),
      saldoAwal: Math.max(0, parseAngkaInput(saldoAwalStr)),
      urutan: Number(urutan) || snapshot.rekening.length + 1,
      isDefault,
      frekuensiPakai: editingId
        ? snapshot.rekening.find((r) => r.id === editingId)?.frekuensiPakai || 1
        : 1,
    };
    await saveRekening(rek);
    showToast(`Rekening "${rek.nama}" tersimpan. Neraca Selisih = Rp 0.`);
    resetForm();
  };

  const iconFor = (t: TipeRekening) => {
    if (t === 'BANK') return <Building2 className="w-4 h-4 text-teal-700" />;
    if (t === 'EWALLET') return <Smartphone className="w-4 h-4 text-teal-700" />;
    return <Banknote className="w-4 h-4 text-teal-700" />;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Rekening Saya</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Kelola Kas Tunai, Bank, dan E-Wallet/QRIS. Otomatis tampil sebagai chip pilihan di semua transaksi.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Tambah / Edit */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 self-start"
        >
          <h2 className="text-base font-bold text-slate-900">
            {editingId ? 'Ubah Rekening' : 'Tambah Rekening Baru'}
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Rekening</label>
            <input
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Bank Mandiri Usaha / ShopeePay"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipe</label>
              <select
                value={tipe}
                onChange={(e) => setTipe(e.target.value as TipeRekening)}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="KAS">Kas Tunai (1101)</option>
                <option value="BANK">Bank (1102)</option>
                <option value="EWALLET">E-Wallet / QRIS (1103)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Urutan Tampil</label>
              <input
                type="number"
                value={urutan}
                onChange={(e) => setUrutan(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Saldo Awal (Rp)</label>
            <input
              type="text"
              inputMode="numeric"
              value={saldoAwalStr}
              onChange={(e) => setSaldoAwalStr(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono-num font-semibold"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            <span>Jadikan rekening utama (default) di form pengeluaran</span>
          </label>

          {error && <div className="text-xs font-semibold text-red-600">{error}</div>}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{editingId ? 'Simpan Perubahan' : 'Tambah Rekening'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[42px] rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
            )}
          </div>
        </form>

        {/* Daftar Rekening */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Daftar Rekening Terdaftar</h2>
          <div className="divide-y divide-slate-100">
            {snapshot.rekening.map((rek) => {
              const saldoBerjalan = ledger.rekeningBalances[rek.id] ?? 0;
              return (
                <div
                  key={rek.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                      {iconFor(rek.tipe)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{rek.nama}</span>
                        {rek.isDefault && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
                            <Star className="w-3 h-3 fill-teal-700" /> Default
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {rek.tipe} · COA {rek.coaId} · Saldo Awal {formatRupiah(rek.saldoAwal)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">Saldo Berjalan</div>
                      <div
                        className={`text-base font-bold font-mono-num ${
                          saldoBerjalan < 0 ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {formatRupiah(saldoBerjalan)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(rek)}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        title="Edit rekening"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {snapshot.rekening.length > 1 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteRekening(rek.id);
                            showToast(`Rekening "${rek.nama}" dihapus.`);
                          }}
                          className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Hapus rekening"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
