import React, { useState } from 'react';
import { saveAs } from 'file-saver';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { ALL_GRUP_COA } from '../engine/coaDefaults';
import { serializeSnapshotToJson } from '../storage/indexeddb';
import { AppDatabaseSnapshot, ChipPengeluaran, GrupCOA, ModeTampilan } from '../types/domain';
import { todayISO } from '../utils/format';
import { generateId } from '../utils/id';

export const PengaturanPage: React.FC = () => {
  const {
    snapshot,
    updateInfoUsaha,
    saveChipPengeluaran,
    deleteChipPengeluaran,
    resetToCleanBusiness,
    loadDemoData,
    exportBackupNow,
    restoreSnapshot,
    showToast,
  } = useApp();

  const [nama, setNama] = useState(snapshot.infoUsaha.nama);
  const [pemilik, setPemilik] = useState(snapshot.infoUsaha.pemilik);
  const [alamat, setAlamat] = useState(snapshot.infoUsaha.alamat);
  const [kontak, setKontak] = useState(snapshot.infoUsaha.kontak);
  const [namaCetakTag, setNamaCetakTag] = useState(
    snapshot.infoUsaha.namaCetakTag || snapshot.infoUsaha.nama
  );
  const [mode, setMode] = useState<ModeTampilan>(snapshot.infoUsaha.mode);
  const [formatTanggal, setFormatTanggal] = useState<'dd/mm/yyyy' | 'yyyy-mm-dd'>(
    snapshot.infoUsaha.formatTanggal
  );
  const [satuanText, setSatuanText] = useState(snapshot.infoUsaha.satuanUmum.join(', '));

  // Custom ChipPengeluaran
  const [chipLabel, setChipLabel] = useState('');
  const [chipCoaId, setChipCoaId] = useState('6105');
  const [chipGrup, setChipGrup] = useState<GrupCOA>('OPERASIONAL_OVERHEAD');
  const [chipKeywords, setChipKeywords] = useState('');

  // Reset confirmation modal
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateInfoUsaha({
      nama: nama.trim() || 'Usaha Saya',
      pemilik: pemilik.trim(),
      alamat: alamat.trim(),
      kontak: kontak.trim(),
      namaCetakTag: namaCetakTag.trim(),
      mode,
      formatTanggal,
      satuanUmum: satuanText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    showToast('Pengaturan usaha & preferensi tersimpan.');
  };

  const handleAddChip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chipLabel.trim()) return;
    const chip: ChipPengeluaran = {
      id: generateId('chip'),
      label: chipLabel.trim(),
      coaId: chipCoaId,
      grup: chipGrup,
      keywords: chipKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      deskripsiSingkat: `Pintasan khusus: ${chipLabel.trim()}`,
    };
    await saveChipPengeluaran(chip);
    setChipLabel('');
    setChipKeywords('');
    showToast(`Chip "${chip.label}" ditambahkan ke Pengeluaran Cepat.`);
  };

  const handleExportJson = () => {
    const json = serializeSnapshotToJson(snapshot);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    saveAs(blob, `KanvasBuku-JSON-${todayISO()}.json`);
    showToast('Backup JSON lokal berhasil diunduh.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AppDatabaseSnapshot;
      if (!parsed.infoUsaha || !Array.isArray(parsed.coa)) {
        showToast('File JSON tidak valid.', 'error');
        return;
      }
      await restoreSnapshot({
        ...parsed,
        fotoProduk: snapshot.fotoProduk,
      });
      showToast('Database dipulihkan dari JSON.');
    } catch {
      showToast('Gagal membaca file JSON.', 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengaturan, Pintasan & Mode Data</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Atur identitas usaha, preferensi tampilan, kustomisasi chip pengeluaran cepat, dan kelola data demo/nyata.
        </p>
      </div>

      {/* Profil & Preferensi */}
      <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Identitas Usaha & Preferensi Aplikasi</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Usaha</label>
            <input
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Pemilik</label>
            <input
              type="text"
              value={pemilik}
              onChange={(e) => setPemilik(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Kontak</label>
            <input
              type="text"
              value={kontak}
              onChange={(e) => setKontak(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nama Cetak Tag Produk</label>
            <input
              type="text"
              value={namaCetakTag}
              onChange={(e) => setNamaCetakTag(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mode Tampilan</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ModeTampilan)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <option value="SEDERHANA">Mode Sederhana (Pemilik UMKM)</option>
              <option value="LENGKAP">Mode Lengkap / Akuntan (Kode COA & Jurnal)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Format Tanggal</label>
            <select
              value={formatTanggal}
              onChange={(e) => setFormatTanggal(e.target.value as 'dd/mm/yyyy' | 'yyyy-mm-dd')}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <option value="dd/mm/yyyy">DD/MM/YYYY (Indonesia)</option>
              <option value="yyyy-mm-dd">YYYY-MM-DD (ISO)</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Usaha</label>
            <input
              type="text"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Satuan Umum (pisah koma)</label>
            <input
              type="text"
              value={satuanText}
              onChange={(e) => setSatuanText(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Simpan Preferensi</span>
          </button>
        </div>
      </form>

      {/* Kustomisasi Chip Pengeluaran Cepat */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Kustomisasi Tombol Pintasan (Chip) Pengeluaran Cepat
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tambahkan pengeluaran rutin usaha Anda (misal: "Beli Kardus") beserta kata kunci agar otomatis dikenali. Disimpan lokal di metadata Info Usaha.
          </p>
        </div>

        <form onSubmit={handleAddChip} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Label Tombol</label>
            <input
              type="text"
              value={chipLabel}
              onChange={(e) => setChipLabel(e.target.value)}
              placeholder="Misal: Beli Kardus"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Akun COA</label>
            <select
              value={chipCoaId}
              onChange={(e) => {
                setChipCoaId(e.target.value);
                const c = snapshot.coa.find((x) => x.id === e.target.value);
                if (c) setChipGrup(c.grup);
              }}
              className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
            >
              {snapshot.coa.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.kode} · {c.nama}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Kelompok</label>
            <select
              value={chipGrup}
              onChange={(e) => setChipGrup(e.target.value as GrupCOA)}
              className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
            >
              {ALL_GRUP_COA.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Kata Kunci</label>
            <input
              type="text"
              value={chipKeywords}
              onChange={(e) => setChipKeywords(e.target.value)}
              placeholder="kardus, box"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs"
            />
          </div>
          <div className="sm:col-span-1">
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center hover:bg-teal-800"
              title="Tambah Chip"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2 pt-2">
          {snapshot.infoUsaha.chipsPengeluaran.map((chip) => (
            <div
              key={chip.id}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
            >
              <span className="font-semibold text-slate-900">{chip.label}</span>
              <span className="text-slate-500">({chip.coaId} · {chip.grup})</span>
              <button
                type="button"
                onClick={() => void deleteChipPengeluaran(chip.id)}
                className="text-slate-400 hover:text-red-600"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Mode Demo vs Nyata & Cadangan JSON Opsional */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Mode Demo vs Usaha Nyata</h2>
          <p className="text-xs text-slate-600">
            Kosongkan data contoh untuk mulai mencatat usaha asli Anda (saldo awal 0, Neraca Selisih = Rp 0), atau muat data contoh kapan saja.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Kosongkan Data Demo & Mulai Usaha Saya</span>
            </button>
            <button
              type="button"
              onClick={() => void loadDemoData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Muat Data Contoh</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Cadangan JSON Tambahan (Opsional)</h2>
          <p className="text-xs text-slate-600">
            Selain Backup Excel 17 Sheet, Anda juga dapat menyimpan atau memulihkan snapshot JSON lokal.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor JSON</span>
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Impor JSON</span>
              <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
            </label>
          </div>
        </div>
      </div>

      {/* Modal Konfirmasi Reset dengan Tawaran Backup 17 Sheet */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Kosongkan Semua Data Saat Ini?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Semua transaksi, stok, dan produk saat ini akan dihapus agar Anda bisa memulai pembukuan bersih (Saldo 0, Neraca Selisih = Rp 0). Sebaiknya cadangkan dulu ke Excel 17 Sheet.
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void exportBackupNow()}
                className="w-full rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Cadangkan 17 Sheet Dulu (.xlsx)</span>
              </button>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await resetToCleanBusiness();
                    setConfirmResetOpen(false);
                  }}
                  className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Ya, Kosongkan Data
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
