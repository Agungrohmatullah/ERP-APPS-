import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { AccountSelector } from '../components/AccountSelector';
import { ComboboxOption, SearchableCombobox } from '../components/SearchableCombobox';
import { getGrupLabel } from '../engine/accountingEngine';
import { ALL_GRUP_COA } from '../engine/coaDefaults';
import { pokayokeService } from '../engine/pokayokeService';
import { resolveSmartCategory } from '../engine/smartCategoryResolver';
import { COA, GrupCOA, TipeCOA } from '../types/domain';
import { formatRupiah, formatTanggalDisplay, parseAngkaInput, todayISO } from '../utils/format';

export const PengeluaranCepat: React.FC = () => {
  const {
    snapshot,
    ledger,
    addTransaksi,
    deleteTransaksiAtomic,
    saveCoa,
    pengeluaranPrefill,
    clearPengeluaranPrefill,
    showToast,
    setRoute,
  } = useApp();

  const defaultRekId =
    snapshot.rekening.find((r) => r.isDefault)?.id || snapshot.rekening[0]?.id || '';

  const [queryText, setQueryText] = useState('');
  const [selectedCoaId, setSelectedCoaId] = useState('6101');
  const [selectedGrup, setSelectedGrup] = useState<GrupCOA>('OPERASIONAL_OVERHEAD');
  const [nominalInput, setNominalInput] = useState('');
  const [tanggal, setTanggal] = useState(todayISO());
  const [rekeningId, setRekeningId] = useState(defaultRekId);
  const [catatan, setCatatan] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [confirmSaldoKurang, setConfirmSaldoKurang] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Quick-add COA modal state
  const [showQuickAddCoa, setShowQuickAddCoa] = useState(false);
  const [newCoaKode, setNewCoaKode] = useState('');
  const [newCoaNama, setNewCoaNama] = useState('');
  const [newCoaGrup, setNewCoaGrup] = useState<GrupCOA>('OPERASIONAL_OVERHEAD');
  const [newCoaError, setNewCoaError] = useState('');

  // Apply prefill from Panduan Pencatatan ("Coba Catat")
  useEffect(() => {
    if (!pengeluaranPrefill) return;
    if (pengeluaranPrefill.query) {
      setQueryText(pengeluaranPrefill.query);
      const res = resolveSmartCategory(
        pengeluaranPrefill.query,
        snapshot.coa,
        snapshot.infoUsaha.chipsPengeluaran
      );
      if (res.matched && res.coa) {
        setSelectedCoaId(res.coa.id);
        setSelectedGrup(res.grup || res.coa.grup);
      }
    }
    if (pengeluaranPrefill.coaId) {
      setSelectedCoaId(pengeluaranPrefill.coaId);
      const c = snapshot.coa.find((x) => x.id === pengeluaranPrefill.coaId);
      if (c) setSelectedGrup(pengeluaranPrefill.grup || c.grup);
    }
    if (pengeluaranPrefill.catatan) setCatatan(pengeluaranPrefill.catatan);
    if (pengeluaranPrefill.nominal) {
      setNominalInput(pengeluaranPrefill.nominal.toLocaleString('id-ID'));
    }
    clearPengeluaranPrefill();
  }, [clearPengeluaranPrefill, pengeluaranPrefill, snapshot.coa, snapshot.infoUsaha.chipsPengeluaran]);

  const resolution = useMemo(
    () =>
      resolveSmartCategory(
        queryText,
        snapshot.coa,
        snapshot.infoUsaha.chipsPengeluaran
      ),
    [queryText, snapshot.coa, snapshot.infoUsaha.chipsPengeluaran]
  );

  // Auto-update COA when typing smart query
  const handleQueryInput = (text: string) => {
    setQueryText(text);
    setErrorMsg('');
    const res = resolveSmartCategory(
      text,
      snapshot.coa,
      snapshot.infoUsaha.chipsPengeluaran
    );
    if (res.matched && res.coa) {
      setSelectedCoaId(res.coa.id);
      setSelectedGrup(res.grup || res.coa.grup);
    }
  };

  const coaOptions: ComboboxOption[] = useMemo(() => {
    return snapshot.coa
      .filter((c) => c.tipe !== 'PENDAPATAN')
      .map((c) => ({
        id: c.id,
        label:
          snapshot.infoUsaha.mode === 'LENGKAP'
            ? `${c.kode} · ${c.nama}`
            : c.nama,
        sublabel: `${getGrupLabel(c.grup, snapshot.infoUsaha.mode)} — ${c.deskripsi || ''}`,
        badge: c.kode,
        keywords: c.aliases,
      }));
  }, [snapshot.coa, snapshot.infoUsaha.mode]);

  const selectedCoa = useMemo(
    () => snapshot.coa.find((c) => c.id === selectedCoaId),
    [selectedCoaId, snapshot.coa]
  );

  const selectedRekening = useMemo(
    () => snapshot.rekening.find((r) => r.id === rekeningId),
    [rekeningId, snapshot.rekening]
  );

  const nominalVal = parseAngkaInput(nominalInput);
  const saldoRek = ledger.rekeningBalances[rekeningId] ?? 0;
  const saldoSesudah = saldoRek - nominalVal;

  const handleCoaSelect = (coaId: string) => {
    setSelectedCoaId(coaId);
    const coa = snapshot.coa.find((c) => c.id === coaId);
    if (coa) {
      setSelectedGrup(coa.grup);
    }
    setErrorMsg('');
  };

  const handleSwitchKuotaToMarketing = () => {
    const mktCoa = snapshot.coa.find((c) => c.id === '6107' || c.kode === '6107');
    if (mktCoa) {
      setSelectedCoaId(mktCoa.id);
      setSelectedGrup('MARKETING');
      showToast('Dialihkan ke Biaya Marketing (6107 Iklan & Promosi).', 'info');
    }
  };

  const handleAmbiguousPick = (target: 'PRODUKSI' | 'MARKETING' | 'OPERASIONAL') => {
    if (target === 'PRODUKSI') {
      setSelectedCoaId('5102');
      setSelectedGrup('HPP_TENAGA_KERJA');
    } else if (target === 'MARKETING') {
      setSelectedCoaId('6107');
      setSelectedGrup('MARKETING');
    } else {
      setSelectedCoaId('6109');
      setSelectedGrup('OPERASIONAL_OVERHEAD');
    }
  };

  const handleNominalChange = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    if (!digits) {
      setNominalInput('');
      return;
    }
    setNominalInput(Number(digits).toLocaleString('id-ID'));
    setConfirmSaldoKurang(false);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedCoa) {
      setErrorMsg('Pilih kategori pengeluaran (COA) terlebih dahulu.');
      return;
    }

    const numErr = pokayokeService.validateNominalAndDate(nominalVal, tanggal);
    if (numErr) {
      setErrorMsg(numErr.message);
      return;
    }

    const saldoWarn = pokayokeService.validateSaldoRekening(
      selectedRekening,
      saldoRek,
      nominalVal
    );
    if (saldoWarn) {
      if (saldoWarn.severity === 'error') {
        setErrorMsg(saldoWarn.message);
        return;
      }
      if (saldoWarn.confirmable && !confirmSaldoKurang) {
        setErrorMsg(`${saldoWarn.title}: ${saldoWarn.message}`);
        return;
      }
    }

    await addTransaksi({
      tanggal,
      coaId: selectedCoa.id,
      rekeningId,
      nominal: nominalVal,
      catatan: catatan.trim() || queryText.trim() || selectedCoa.nama,
      grupAkuntansi: selectedGrup,
      jenis: 'KELUAR',
    });

    setNominalInput('');
    setCatatan('');
    setQueryText('');
    setConfirmSaldoKurang(false);
    showToast(`Pengeluaran ${selectedCoa.nama} (${formatRupiah(nominalVal)}) tersimpan. Neraca tetap Rp 0.`);
  };

  const handleCreateQuickCoa = async () => {
    setNewCoaError('');
    const kode = newCoaKode.trim() || String(6110 + snapshot.coa.length);
    const nama = newCoaNama.trim();
    if (!nama) {
      setNewCoaError('Nama kategori wajib diisi.');
      return;
    }
    const dup = pokayokeService.validateDuplicateCOA(kode, nama, snapshot.coa);
    if (dup) {
      setNewCoaError(dup.message);
      return;
    }
    const tipe: TipeCOA =
      newCoaGrup === 'MARKETING' || newCoaGrup === 'OPERASIONAL_OVERHEAD'
        ? 'BEBAN'
        : newCoaGrup === 'HPP_BAHAN' || newCoaGrup === 'HPP_TENAGA_KERJA'
        ? 'HPP'
        : newCoaGrup === 'ASET_TETAP'
        ? 'ASET'
        : 'BEBAN';
    const created: COA = {
      id: kode,
      kode,
      nama,
      tipe,
      grup: newCoaGrup,
      normalBalance: 'DEBIT',
      aliases: [nama.toLowerCase()],
      deskripsi: `Kategori cepat ditambahkan pengguna (${nama}).`,
    };
    await saveCoa(created);
    setSelectedCoaId(created.id);
    setSelectedGrup(created.grup);
    setShowQuickAddCoa(false);
    setNewCoaKode('');
    setNewCoaNama('');
    showToast(`Kategori "${nama}" ditambahkan.`);
  };

  const coaMap = useMemo(() => new Map(snapshot.coa.map((c) => [c.id, c])), [snapshot.coa]);
  const rekMap = useMemo(() => new Map(snapshot.rekening.map((r) => [r.id, r])), [snapshot.rekening]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Catat Pengeluaran Cepat</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            3 langkah mudah mencatat pengeluaran tanpa perlu hafal kode akuntansi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRoute('panduan-pencatatan')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap self-start"
        >
          <HelpCircle className="w-4 h-4 text-teal-700" />
          <span>Bingung Pilih Kategori? Lihat Panduan</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5">
          {/* LANGKAH 1 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                Langkah 1 · Pilih atau Cari Pengeluaran
              </span>
              <button
                type="button"
                onClick={() => {
                  setNewCoaNama(queryText);
                  setShowQuickAddCoa(true);
                }}
                className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Kategori Baru</span>
              </button>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                Mau catat pengeluaran apa?
              </label>
              <input
                type="text"
                value={queryText}
                onChange={(e) => handleQueryInput(e.target.value)}
                placeholder='Ketik langsung misal: "beli listrik", "beli kuota", "iklan shopee"...'
                className="w-full h-12 rounded-xl border border-slate-300 px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>

            {/* Smart Resolution Feedback + Kuota Tooltip / Switch */}
            {queryText.trim().length > 0 && (
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                  resolution.isAmbiguous
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-teal-200 bg-teal-50/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">{resolution.reason}</div>
                      {resolution.tooltip && (
                        <div className="text-slate-600 mt-0.5">{resolution.tooltip}</div>
                      )}
                    </div>
                  </div>
                  {resolution.canSwitchToMarketing && selectedGrup !== 'MARKETING' && (
                    <button
                      type="button"
                      onClick={handleSwitchKuotaToMarketing}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-teal-300 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 whitespace-nowrap shrink-0"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Ubah ke Biaya Marketing</span>
                    </button>
                  )}
                </div>

                {/* Wizard 3 Pertanyaan jika ambigu */}
                {resolution.isAmbiguous && (
                  <div className="pt-2 border-t border-amber-200/80">
                    <div className="font-semibold text-amber-900 mb-2">
                      Pengeluaran ini paling dekat untuk keperluan apa?
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleAmbiguousPick('PRODUKSI')}
                        className="rounded-lg bg-white border border-amber-200 px-3 py-2 text-left font-medium text-slate-800 hover:border-teal-600"
                      >
                        1. Proses Produksi / Upah
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAmbiguousPick('MARKETING')}
                        className="rounded-lg bg-white border border-amber-200 px-3 py-2 text-left font-medium text-slate-800 hover:border-teal-600"
                      >
                        2. Promosi / Iklan Penjualan
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAmbiguousPick('OPERASIONAL')}
                        className="rounded-lg bg-white border border-amber-200 px-3 py-2 text-left font-medium text-slate-800 hover:border-teal-600"
                      >
                        3. Operasional Harian Toko
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Chip Saran Cepat */}
            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">
                Pintasan Pengeluaran Rutin
              </div>
              <div className="flex flex-wrap gap-2">
                {snapshot.infoUsaha.chipsPengeluaran.map((chip) => {
                  const active = selectedCoaId === chip.coaId && selectedGrup === chip.grup;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => {
                        setSelectedCoaId(chip.coaId);
                        setSelectedGrup(chip.grup);
                        setQueryText(chip.label);
                        setErrorMsg('');
                      }}
                      title={chip.deskripsiSingkat}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SearchableCombobox ke COA */}
            <SearchableCombobox
              label="Atau pilih langsung dari seluruh Kategori / Akun COA"
              options={coaOptions}
              value={selectedCoaId}
              onChange={handleCoaSelect}
              onQuickAdd={(q) => {
                setNewCoaNama(q);
                setShowQuickAddCoa(true);
              }}
              quickAddLabel="Buat kategori baru"
            />
          </div>

          {/* LANGKAH 2 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700 block">
              Langkah 2 · Isi Detail Nominal & Rekening
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nominal Pengeluaran (Rp)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={nominalInput}
                    onChange={(e) => handleNominalChange(e.target.value)}
                    placeholder="0"
                    className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-300 text-lg font-bold font-mono-num text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tanggal Transaksi
                </label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full h-12 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <AccountSelector
              value={rekeningId}
              onChange={(id) => {
                setRekeningId(id);
                setConfirmSaldoKurang(false);
                setErrorMsg('');
              }}
              nominalKeluar={nominalVal}
            />

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Catatan (opsional)
              </label>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Contoh: Token listrik workshop bulan Desember"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-teal-700"
              />
            </div>

            {/* Progressive Disclosure: Field Akuntansi Lanjutan */}
            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span>Pengaturan Akuntansi Lanjutan (Grup Laporan)</span>
              </button>
              {showAdvanced && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Grup Akuntansi Tujuan
                    </label>
                    <select
                      value={selectedGrup}
                      onChange={(e) => setSelectedGrup(e.target.value as GrupCOA)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                    >
                      {ALL_GRUP_COA.map((g) => (
                        <option key={g} value={g}>
                          {getGrupLabel(g, snapshot.infoUsaha.mode)} ({g})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center">
                    Klasifikasi grup memisahkan Operasional & Overhead dari Biaya Marketing di Laba Rugi tanpa mengganggu Neraca.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* LANGKAH 3: Preview Dampak & Simpan */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sticky top-6 space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700 block">
              Langkah 3 · Pratinjau Dampak & Simpan
            </span>

            <div className="space-y-2.5 text-xs border-b border-slate-100 pb-4">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Kategori:</span>
                <span className="font-semibold text-slate-900 text-right">
                  {selectedCoa?.nama || '-'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Kelompok Laba Rugi:</span>
                <span className="font-semibold text-teal-800 text-right">
                  {getGrupLabel(selectedGrup, snapshot.infoUsaha.mode)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Rekening:</span>
                <span className="font-semibold text-slate-900 text-right">
                  {selectedRekening?.nama || '-'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Saldo Saat Ini:</span>
                <span className="font-mono-num text-slate-900">{formatRupiah(saldoRek)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Berkurang:</span>
                <span className="font-mono-num text-rose-700 font-semibold">
                  -{formatRupiah(nominalVal)}
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-2 border-t border-slate-100">
                <span className="font-semibold text-slate-900">Sisa Saldo Setelah Simpan:</span>
                <span
                  className={`font-mono-num font-bold text-sm ${
                    saldoSesudah < 0 ? 'text-red-600' : 'text-slate-900'
                  }`}
                >
                  {formatRupiah(saldoSesudah)}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3 py-2.5 flex items-center gap-2 text-xs text-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Jurnal otomatis seimbang · Neraca Selisih = Rp 0</span>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800 space-y-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {nominalVal > saldoRek && selectedRekening && (
                  <label className="flex items-center gap-2 cursor-pointer pt-1 text-red-900">
                    <input
                      type="checkbox"
                      checked={confirmSaldoKurang}
                      onChange={(e) => setConfirmSaldoKurang(e.target.checked)}
                      className="rounded border-red-400 text-red-600"
                    />
                    <span>Saya paham saldo akan minus & tetap ingin simpan</span>
                  </label>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Konfirmasi Simpan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQueryText('');
                  setNominalInput('');
                  setCatatan('');
                  setErrorMsg('');
                }}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal / Bersihkan Form
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Riwayat Pengeluaran */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900 mb-3">Riwayat Transaksi Kas</h2>
        {snapshot.transaksi.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Belum ada transaksi kas. Contoh: ketik "beli listrik" atau "iklan shopee" di atas lalu simpan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Tanggal</th>
                  <th className="py-2 pr-3">Kategori</th>
                  <th className="py-2 pr-3">Kelompok</th>
                  <th className="py-2 pr-3">Rekening</th>
                  <th className="py-2 pr-3">Catatan</th>
                  <th className="py-2 pr-3 text-right">Nominal</th>
                  <th className="py-2 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.transaksi.map((tx) => {
                  const coa = coaMap.get(tx.coaId);
                  const rek = rekMap.get(tx.rekeningId);
                  return (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                        {formatTanggalDisplay(tx.tanggal, snapshot.infoUsaha.formatTanggal)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">
                        {coa?.nama || tx.coaId}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {getGrupLabel(tx.grupAkuntansi, snapshot.infoUsaha.mode)}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">{rek?.nama || tx.rekeningId}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{tx.catatan}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-num font-bold">
                        {formatRupiah(tx.nominal)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteTransaksiAtomic(tx.id);
                            showToast('Transaksi dihapus atomik.');
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600"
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

      {/* Modal Tambah Kategori Cepat */}
      {showQuickAddCoa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Tambah Kategori Pengeluaran Baru</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Kategori
                </label>
                <input
                  type="text"
                  value={newCoaNama}
                  onChange={(e) => setNewCoaNama(e.target.value)}
                  placeholder="Misal: Beli Kardus Packing"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kode Akun (opsional)
                  </label>
                  <input
                    type="text"
                    value={newCoaKode}
                    onChange={(e) => setNewCoaKode(e.target.value)}
                    placeholder="Otomatis"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Kelompok
                  </label>
                  <select
                    value={newCoaGrup}
                    onChange={(e) => setNewCoaGrup(e.target.value as GrupCOA)}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    <option value="OPERASIONAL_OVERHEAD">Operasional & Overhead</option>
                    <option value="MARKETING">Biaya Marketing</option>
                    <option value="HPP_BAHAN">Bahan / HPP</option>
                    <option value="ASET_TETAP">Peralatan & Mesin</option>
                  </select>
                </div>
              </div>
              {newCoaError && (
                <div className="text-xs font-semibold text-red-600">{newCoaError}</div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowQuickAddCoa(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleCreateQuickCoa}
                className="px-4 py-2 rounded-xl bg-teal-700 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Simpan Kategori
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
