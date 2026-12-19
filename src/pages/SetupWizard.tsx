import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { DEFAULT_REKENING_LIST } from '../engine/coaDefaults';
import { useFormDraft } from '../hooks/useFormDraft';
import { buildPresetSnapshot } from '../storage/seedDemo';
import { Bahan, ModeTampilan, PresetUsaha, Rekening, TipeRekening } from '../types/domain';
import { formatRupiah, parseAngkaInput } from '../utils/format';
import { generateId } from '../utils/id';

const SETUP_DRAFT_KEY = 'kanvasbuku:setup_draft';

interface SetupDraftValues {
  step: number;
  nama: string;
  pemilik: string;
  alamat: string;
  kontak: string;
  logoDataUrl?: string;
  preset: PresetUsaha;
  rekeningList: Rekening[];
  starterBahan: Bahan[];
  mode: ModeTampilan;
}

function createInitialSetupValues(): SetupDraftValues {
  return {
    step: 1,
    nama: '',
    pemilik: '',
    alamat: '',
    kontak: '',
    logoDataUrl: undefined,
    preset: 'TAS_KANVAS',
    rekeningList: DEFAULT_REKENING_LIST.map((r) => ({ ...r })),
    starterBahan: buildPresetSnapshot('TAS_KANVAS').bahan,
    mode: 'SEDERHANA',
  };
}

export const SetupWizard: React.FC = () => {
  const { completeWizard, loadDemoData, setRoute } = useApp();
  const [initialValues] = useState<SetupDraftValues>(createInitialSetupValues);
  const { values, setValues, clearDraft, isRestored } = useFormDraft<SetupDraftValues>(
    SETUP_DRAFT_KEY,
    initialValues,
    { exclude: ['password'] }
  );
  const [showRestoredNotice, setShowRestoredNotice] = useState<boolean>(isRestored);
  const [saving, setSaving] = useState(false);

  const step = Math.min(5, Math.max(1, Number(values.step) || 1));
  const {
    nama,
    pemilik,
    alamat,
    kontak,
    logoDataUrl,
    preset,
    rekeningList,
    starterBahan,
    mode,
  } = values;

  const setStep = (updater: number | ((prev: number) => number)) => {
    setValues((prev) => {
      const current = Math.min(5, Math.max(1, Number(prev.step) || 1));
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { ...prev, step: Math.min(5, Math.max(1, next)) };
    });
  };

  const setRekeningList = (updater: (prev: Rekening[]) => Rekening[]) => {
    setValues((prev) => ({
      ...prev,
      rekeningList: updater(Array.isArray(prev.rekeningList) ? prev.rekeningList : []),
    }));
  };

  const setStarterBahan = (updater: (prev: Bahan[]) => Bahan[]) => {
    setValues((prev) => ({
      ...prev,
      starterBahan: updater(Array.isArray(prev.starterBahan) ? prev.starterBahan : []),
    }));
  };

  const handlePresetPick = (p: PresetUsaha) => {
    setValues((prev) => ({
      ...prev,
      preset: p,
      starterBahan: buildPresetSnapshot(p).bahan,
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const result = reader.result;
        setValues((prev) => ({ ...prev, logoDataUrl: result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFinish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await completeWizard({
        preset,
        nama: nama.trim() || 'Usaha Kanvas Saya',
        pemilik: pemilik.trim(),
        alamat: alamat.trim(),
        kontak: kontak.trim(),
        logoDataUrl,
        rekening: rekeningList,
        mode,
        starterBahan,
      });
      clearDraft();
    } finally {
      setSaving(false);
    }
  };

  const handleLoadDemo = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await loadDemoData();
      clearDraft();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Panduan Setup KanvasBuku</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Siapkan pembukuan usaha Anda dalam 5 langkah cepat. 100% tersimpan lokal di browser.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleLoadDemo()}
          className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50 whitespace-nowrap self-start"
        >
          <Sparkles className="w-4 h-4" />
          <span>Muat Data Contoh (Demo)</span>
        </button>
      </div>

      {showRestoredNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-teal-900">
          <span>Draft setup sebelumnya dipulihkan otomatis. Anda dapat melanjutkan dari langkah {step}.</span>
          <button
            type="button"
            onClick={() => setShowRestoredNotice(false)}
            className="font-semibold text-teal-700 hover:underline whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Stepper */}
      <div className="grid grid-cols-5 gap-1.5">
        {[
          '1. Identitas',
          '2. Jenis Usaha',
          '3. Rekening',
          '4. Master Dasar',
          '5. Mode Tampil',
        ].map((lbl, idx) => {
          const n = idx + 1;
          const active = step === n;
          const passed = step > n;
          return (
            <button
              key={lbl}
              type="button"
              onClick={() => setStep(n)}
              className={`py-2 px-2 rounded-xl text-[11px] font-semibold border text-center truncate transition-colors ${
                active
                  ? 'bg-teal-700 text-white border-teal-700'
                  : passed
                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                  : 'bg-white text-slate-500 border-slate-200'
              }`}
            >
              {lbl}
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Identitas Usaha</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Usaha</label>
                <input
                  type="text"
                  value={nama}
                  onChange={(e) => setValues((prev) => ({ ...prev, nama: e.target.value }))}
                  placeholder="Contoh: Kanvas Karya Studio"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Pemilik</label>
                <input
                  type="text"
                  value={pemilik}
                  onChange={(e) => setValues((prev) => ({ ...prev, pemilik: e.target.value }))}
                  placeholder="Contoh: Rani Wijaya"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kontak / WhatsApp</label>
                <input
                  type="text"
                  value={kontak}
                  onChange={(e) => setValues((prev) => ({ ...prev, kontak: e.target.value }))}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Logo Usaha (opsional)</label>
                <label className="h-11 px-3.5 rounded-xl border border-dashed border-slate-300 flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer hover:bg-slate-50">
                  <Upload className="w-4 h-4 text-teal-700" />
                  <span>{logoDataUrl ? 'Ganti Logo' : 'Pilih Gambar Logo Lokal'}</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Workshop / Toko</label>
              <input
                type="text"
                value={alamat}
                onChange={(e) => setValues((prev) => ({ ...prev, alamat: e.target.value }))}
                placeholder="Alamat usaha untuk cetak struk & tag"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Pilih Preset Usaha</h2>
            <p className="text-xs text-slate-500">
              Preset mengisi akun COA, kategori produk, bahan umum, dan tombol pengeluaran cepat secara otomatis (semua bisa diubah nanti).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'TAS_KANVAS',
                    title: 'Produksi Tas / Konveksi Kanvas',
                    desc: 'Lengkap dengan kategori Tas Kanvas, Pouch, Apron, kain kanvas, resleting, resep BOM, & chip iklan/upah jahit.',
                  },
                  {
                    id: 'RETAIL',
                    title: 'Retail / Toko Online',
                    desc: 'Fokus stok produk jadi, packing, harga promo marketplace, dan pelacakan piutang.',
                  },
                  {
                    id: 'KULINER',
                    title: 'Kuliner & Makanan Kemasan',
                    desc: 'Resep bahan baku makanan/minuman, produksi harian, dan biaya operasional dapur.',
                  },
                  {
                    id: 'KOSONG',
                    title: 'Mulai dari Kosong',
                    desc: 'Hanya akun COA standar (termasuk Marketing 6107/6108) dan rekening dasar.',
                  },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePresetPick(p.id)}
                  className={`text-left rounded-xl border p-4 transition-colors ${
                    preset === p.id
                      ? 'border-teal-700 bg-teal-50/60 ring-2 ring-teal-700/15'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-900">{p.title}</div>
                  <p className="text-xs text-slate-600 mt-1">{p.desc}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Rekening & Saldo Awal</h2>
                <p className="text-xs text-slate-500">
                  Otomatis diseimbangkan ke Modal Pemilik (3101) sehingga Neraca Selisih = Rp 0.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setRekeningList((prev) => [
                    ...prev,
                    {
                      id: generateId('rek'),
                      nama: 'Rekening Baru',
                      tipe: 'BANK',
                      coaId: '1102',
                      saldoAwal: 0,
                      urutan: prev.length + 1,
                      isDefault: false,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Rekening</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {rekeningList.map((rek, idx) => (
                <div
                  key={rek.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-xl border border-slate-200 p-3"
                >
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      value={rek.nama}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRekeningList((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, nama: val } : x))
                        );
                      }}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      value={rek.tipe}
                      onChange={(e) => {
                        const t = e.target.value as TipeRekening;
                        const coaId = t === 'BANK' ? '1102' : t === 'EWALLET' ? '1103' : '1101';
                        setRekeningList((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, tipe: t, coaId } : x))
                        );
                      }}
                      className="w-full h-10 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="KAS">Kas Tunai</option>
                      <option value="BANK">Bank</option>
                      <option value="EWALLET">E-Wallet / QRIS</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={rek.saldoAwal || ''}
                      placeholder="Saldo awal Rp 0"
                      onChange={(e) => {
                        const val = Math.max(0, parseAngkaInput(e.target.value));
                        setRekeningList((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, saldoAwal: val } : x))
                        );
                      }}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs font-mono-num text-right font-semibold"
                    />
                  </div>
                  <div className="sm:col-span-1 text-right">
                    {rekeningList.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setRekeningList((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-2 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="text-xs text-slate-600 font-mono-num">
              Total Modal Awal Kas & Bank:{' '}
              <strong>
                {formatRupiah(rekeningList.reduce((s, r) => s + (r.saldoAwal || 0), 0))}
              </strong>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Master Dasar Bahan (Opsional)</h2>
                <p className="text-xs text-slate-500">
                  Isi stok awal bahan jika sudah ada, atau klik Lanjut untuk langsung ke langkah terakhir / unggah Excel nanti.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoute('upload-excel')}
                className="text-xs font-semibold text-teal-700 hover:underline self-start"
              >
                Atau Unggah File Excel →
              </button>
            </div>

            {starterBahan.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
                Preset Kosong dipilih. Anda dapat menambah bahan kapan saja di menu Master Bahan Baku.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Nama Bahan</th>
                      <th className="py-2 pr-3">Satuan</th>
                      <th className="py-2 pr-3 text-right">Harga/Satuan (Rp)</th>
                      <th className="py-2 text-right">Stok Awal Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {starterBahan.map((b, idx) => (
                      <tr key={b.id}>
                        <td className="py-2 pr-3 font-medium text-slate-900">{b.nama}</td>
                        <td className="py-2 pr-3 text-slate-600">{b.satuan}</td>
                        <td className="py-2 pr-3 text-right">
                          <input
                            type="number"
                            value={b.hargaTerakhir}
                            onChange={(e) => {
                              const h = Number(e.target.value) || 0;
                              setStarterBahan((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        hargaTerakhir: h,
                                        stokAwalNilai: Math.round(x.stokAwalQty * h),
                                      }
                                    : x
                                )
                              );
                            }}
                            className="w-28 h-8 px-2 rounded-lg border border-slate-200 text-right font-mono-num"
                          />
                        </td>
                        <td className="py-2 text-right">
                          <input
                            type="number"
                            value={b.stokAwalQty}
                            onChange={(e) => {
                              const q = Number(e.target.value) || 0;
                              setStarterBahan((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        stokAwalQty: q,
                                        stokAwalNilai: Math.round(q * x.hargaTerakhir),
                                      }
                                    : x
                                )
                              );
                            }}
                            className="w-24 h-8 px-2 rounded-lg border border-slate-200 text-right font-mono-num"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Pilih Mode Tampilan</h2>
            <p className="text-xs text-slate-500">
              Bisa diganti kapan saja lewat tombol di sidebar kiri.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setValues((prev) => ({ ...prev, mode: 'SEDERHANA' }))}
                className={`text-left rounded-xl border p-4 ${
                  mode === 'SEDERHANA'
                    ? 'border-teal-700 bg-teal-50/60 ring-2 ring-teal-700/15'
                    : 'border-slate-200'
                }`}
              >
                <div className="text-sm font-bold text-slate-900">Mode Sederhana (Direkomendasikan)</div>
                <p className="text-xs text-slate-600 mt-1">
                  Bahasa sehari-hari pemilik UMKM ("Beli Listrik", "Operasional & Overhead", "Stok Habis"). Kode akuntansi dilipat rapi.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setValues((prev) => ({ ...prev, mode: 'LENGKAP' }))}
                className={`text-left rounded-xl border p-4 ${
                  mode === 'LENGKAP'
                    ? 'border-teal-700 bg-teal-50/60 ring-2 ring-teal-700/15'
                    : 'border-slate-200'
                }`}
              >
                <div className="text-sm font-bold text-slate-900">Mode Lengkap / Akuntan</div>
                <p className="text-xs text-slate-600 mt-1">
                  Menampilkan kode akun COA (1101, 6107), posisi Debit/Kredit jurnal, dan rincian akun Neraca.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* Footer Controls */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Sebelumnya</span>
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <span>Lanjut</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Selesai & Buka Dasbor'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
