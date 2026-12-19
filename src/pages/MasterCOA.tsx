import React, { useMemo, useState } from 'react';
import { Download, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { ALL_GRUP_COA } from '../engine/coaDefaults';
import { pokayokeService } from '../engine/pokayokeService';
import { downloadTemplateMasterCOA } from '../excel/templates';
import { COA, GrupCOA, NormalBalance, TipeCOA } from '../types/domain';

export const MasterCOA: React.FC = () => {
  const { snapshot, saveCoa, deleteCoa, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [tipeFilter, setTipeFilter] = useState<string>('ALL');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [kode, setKode] = useState('');
  const [nama, setNama] = useState('');
  const [tipe, setTipe] = useState<TipeCOA>('BEBAN');
  const [grup, setGrup] = useState<GrupCOA>('OPERASIONAL_OVERHEAD');
  const [normalBalance, setNormalBalance] = useState<NormalBalance>('DEBIT');
  const [aliasesText, setAliasesText] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.coa.filter((c) => {
      if (tipeFilter !== 'ALL' && c.tipe !== tipeFilter) return false;
      if (!q) return true;
      return `${c.kode} ${c.nama} ${c.grup} ${c.aliases.join(' ')} ${c.deskripsi}`
        .toLowerCase()
        .includes(q);
    });
  }, [search, snapshot.coa, tipeFilter]);

  const startEdit = (c: COA) => {
    setEditingId(c.id);
    setKode(c.kode);
    setNama(c.nama);
    setTipe(c.tipe);
    setGrup(c.grup);
    setNormalBalance(c.normalBalance);
    setAliasesText(c.aliases.join(', '));
    setDeskripsi(c.deskripsi);
    setError('');
  };

  const resetForm = () => {
    setEditingId(null);
    setKode('');
    setNama('');
    setTipe('BEBAN');
    setGrup('OPERASIONAL_OVERHEAD');
    setNormalBalance('DEBIT');
    setAliasesText('');
    setDeskripsi('');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!kode.trim() || !nama.trim()) {
      setError('Kode dan Nama Akun COA wajib diisi.');
      return;
    }
    const dup = pokayokeService.validateDuplicateCOA(
      kode.trim(),
      nama.trim(),
      snapshot.coa,
      editingId || undefined
    );
    if (dup) {
      setError(dup.message);
      return;
    }
    const item: COA = {
      id: editingId || kode.trim(),
      kode: kode.trim(),
      nama: nama.trim(),
      tipe,
      grup,
      normalBalance,
      aliases: aliasesText
        .split(/[,;]/)
        .map((s) => s.trim())
        .filter(Boolean),
      deskripsi: deskripsi.trim(),
    };
    await saveCoa(item);
    showToast(`Akun COA ${item.kode} (${item.nama}) tersimpan.`);
    resetForm();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Master COA (Kategori & Akun)</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daftar lengkap akun standar termasuk Biaya Marketing (6107/6108) dan kata kunci pencarian.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void downloadTemplateMasterCOA()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap self-start"
        >
          <Download className="w-4 h-4 text-teal-700" />
          <span>Unduh Template Master COA (.xlsx)</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5 self-start"
        >
          <h2 className="text-base font-bold text-slate-900">
            {editingId ? 'Edit Akun COA' : 'Tambah Akun COA'}
          </h2>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kode</label>
              <input
                type="text"
                value={kode}
                onChange={(e) => setKode(e.target.value)}
                placeholder="6110"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono-num"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nama Akun</label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Nama kategori"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipe</label>
              <select
                value={tipe}
                onChange={(e) => setTipe(e.target.value as TipeCOA)}
                className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              >
                {(['ASET', 'KEWAJIBAN', 'EKUITAS', 'PENDAPATAN', 'HPP', 'BEBAN'] as const).map(
                  (t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Normal Balance</label>
              <select
                value={normalBalance}
                onChange={(e) => setNormalBalance(e.target.value as NormalBalance)}
                className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              >
                <option value="DEBIT">DEBIT</option>
                <option value="KREDIT">KREDIT</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Grup Laporan</label>
            <select
              value={grup}
              onChange={(e) => setGrup(e.target.value as GrupCOA)}
              className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
            >
              {ALL_GRUP_COA.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Kata Kunci / Aliases (pisah koma)
            </label>
            <input
              type="text"
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="iklan, ads, promosi"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Deskripsi</label>
            <textarea
              rows={2}
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          {error && <div className="text-xs font-semibold text-red-600">{error}</div>}

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 h-10 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{editingId ? 'Simpan' : 'Tambah Akun'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="h-10 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode, nama akun, grup, atau alias..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <select
              value={tipeFilter}
              onChange={(e) => setTipeFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="ASET">ASET</option>
              <option value="KEWAJIBAN">KEWAJIBAN</option>
              <option value="EKUITAS">EKUITAS</option>
              <option value="PENDAPATAN">PENDAPATAN</option>
              <option value="HPP">HPP</option>
              <option value="BEBAN">BEBAN</option>
            </select>
          </div>

          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3">Kode</th>
                  <th className="py-2.5 px-3">Nama Akun</th>
                  <th className="py-2.5 px-3">Tipe / Grup</th>
                  <th className="py-2.5 px-3">Aliases</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono-num font-bold text-slate-900">{c.kode}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{c.nama}</div>
                      {c.deskripsi && <div className="text-[11px] text-slate-500">{c.deskripsi}</div>}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{c.tipe}</div>
                      <div className="text-[11px] text-teal-800">{c.grup}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 max-w-[180px] truncate">
                      {c.aliases.join(', ') || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(c)}
                        className="p-1.5 text-slate-500 hover:text-slate-900"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {Number(c.kode) > 6109 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCoa(c.id);
                            showToast(`Akun ${c.kode} dihapus.`);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
