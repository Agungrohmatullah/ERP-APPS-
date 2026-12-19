import React, { useMemo, useState } from 'react';
import { BookOpen, Search, Zap, ArrowRight } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { GrupCOA } from '../types/domain';

interface GuideExample {
  id: string;
  transaksi: string;
  kelompok: 'OPERASIONAL' | 'MARKETING' | 'HPP' | 'ASET';
  grup: GrupCOA;
  coaId: string;
  akun: string;
  alasan: string;
}

const EXAMPLES: GuideExample[] = [
  { id: '1', transaksi: 'Token listrik PLN / tagihan air PDAM', kelompok: 'OPERASIONAL', grup: 'OPERASIONAL_OVERHEAD', coaId: '6101', akun: '6101 Listrik & Air', alasan: 'Utilitas rutin tempat usaha.' },
  { id: '2', transaksi: 'Kuota internet admin / chat WhatsApp pembeli', kelompok: 'OPERASIONAL', grup: 'OPERASIONAL_OVERHEAD', coaId: '6102', akun: '6102 Internet & Komunikasi', alasan: 'Dipakai untuk operasional harian CS & kasir.' },
  { id: '3', transaksi: 'Kuota khusus live selling TikTok / Shopee', kelompok: 'MARKETING', grup: 'MARKETING', coaId: '6107', akun: '6107 Iklan & Promosi', alasan: 'Tujuan utamanya promosi dan jualan live.' },
  { id: '4', transaksi: 'WiFi IndiHome / Biznet kantor & workshop', kelompok: 'OPERASIONAL', grup: 'OPERASIONAL_OVERHEAD', coaId: '6102', akun: '6102 Internet & Komunikasi', alasan: 'Internet tetap fasilitas kerja harian.' },
  { id: '5', transaksi: 'Sewa ruko / tempat workshop', kelompok: 'OPERASIONAL', grup: 'OPERASIONAL_OVERHEAD', coaId: '6103', akun: '6103 Sewa Tempat', alasan: 'Beban tempat operasional usaha.' },
  { id: '6', transaksi: 'Gaji admin, kasir, atau staf gudang', kelompok: 'OPERASIONAL', grup: 'OPERASIONAL_OVERHEAD', coaId: '6104', akun: '6104 Gaji Karyawan', alasan: 'Bukan tenaga jahit/produksi langsung.' },
  { id: '7', transaksi: 'Upah penjahit / tenaga produksi borongan', kelompok: 'HPP', grup: 'HPP_TENAGA_KERJA', coaId: '5102', akun: '5102 Upah Produksi', alasan: 'Langsung membentuk harga pokok produk (HPP).' },
  { id: '8', transaksi: 'Gaji tim konten / admin iklan khusus promosi', kelompok: 'MARKETING', grup: 'MARKETING', coaId: '6108', akun: '6108 Endorse & Konten Marketing', alasan: 'Langsung berkaitan dengan akuisisi pelanggan.' },
  { id: '9', transaksi: 'Beli kain kanvas, resleting, benang', kelompok: 'HPP', grup: 'PERSEDIAAN', coaId: '1301', akun: '1301 Persediaan Bahan Baku', alasan: 'Masuk lewat menu Beli Bahan agar stok bertambah.' },
  { id: '10', transaksi: 'Kemasan polymailer, kardus, lakban & ATK', kelompok: 'OPERASIONAL', grup: 'OPERASIONAL_OVERHEAD', coaId: '6105', akun: '6105 ATK & Perlengkapan', alasan: 'Perlengkapan packing dan alat tulis harian.' },
  { id: '11', transaksi: 'Bensin belanja bahan / kirim paket ke ekspedisi', kelompok: 'OPERASIONAL', grup: 'OPERASIONAL_OVERHEAD', coaId: '6106', akun: '6106 Transportasi', alasan: 'Biaya mobilitas operasional.' },
  { id: '12', transaksi: 'Shopee Ads, TikTok Ads, Meta Ads', kelompok: 'MARKETING', grup: 'MARKETING', coaId: '6107', akun: '6107 Iklan & Promosi', alasan: 'Belanja iklan berbayar untuk mendatangkan trafik.' },
  { id: '13', transaksi: 'Endorse influencer / KOL / sponsor acara', kelompok: 'MARKETING', grup: 'MARKETING', coaId: '6108', akun: '6108 Endorse & Konten Marketing', alasan: 'Promosi merek dan produk lewat kreator.' },
  { id: '14', transaksi: 'Beli mesin jahit baru / meja potong / laptop', kelompok: 'ASET', grup: 'ASET_TETAP', coaId: '1501', akun: '1501 Peralatan & Mesin', alasan: 'Dipakai lebih dari 1 tahun; bernilai aset usaha.' },
  { id: '15', transaksi: 'Ambil uang usaha untuk keperluan pribadi (Prive)', kelompok: 'OPERASIONAL', grup: 'PRIVE', coaId: '3201', akun: '3201 Prive / Tarik Pribadi', alasan: 'Bukan biaya usaha, melainkan penarikan pemilik.' },
  { id: '16', transaksi: 'Bayar cicilan utang ke toko kain', kelompok: 'OPERASIONAL', grup: 'PEMBAYARAN_UTANG_PIUTANG', coaId: '2101', akun: '2101 Utang Usaha', alasan: 'Mengurangi saldo utang pemasok.' },
];

export const PanduanPencatatan: React.FC = () => {
  const { openPengeluaranWithPrefill, setRoute } = useApp();
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'OPERASIONAL' | 'MARKETING' | 'HPP' | 'ASET'>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXAMPLES.filter((ex) => {
      if (groupFilter !== 'ALL' && ex.kelompok !== groupFilter) return false;
      if (!q) return true;
      return `${ex.transaksi} ${ex.akun} ${ex.alasan}`.toLowerCase().includes(q);
    });
  }, [groupFilter, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Panduan Pencatatan UMKM</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Aturan sederhana menentukan kategori tanpa perlu gelar akuntansi. Bisa dicari & langsung dicoba.
        </p>
      </div>

      {/* Prinsip 4 Pertanyaan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { num: '1', title: 'Apakah alat tahan lama (>1 tahun)?', desc: 'Mesin jahit, rak, laptop -> masuk Peralatan & Mesin (Aset).' },
          { num: '2', title: 'Apakah jadi bagian fisik produk?', desc: 'Kain, resleting, upah jahit -> masuk Bahan Baku / HPP.' },
          { num: '3', title: 'Apakah tujuannya cari pembeli?', desc: 'Iklan ads, endorse, kuota live -> masuk Biaya Marketing.' },
          { num: '4', title: 'Apakah biaya jalan tempat harian?', desc: 'Listrik, sewa, WiFi admin, bensin -> Operasional & Overhead.' },
        ].map((q) => (
          <div key={q.num} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-bold text-teal-700">Pertanyaan {q.num}</div>
            <div className="text-sm font-bold text-slate-900 mt-1">{q.title}</div>
            <p className="text-xs text-slate-600 mt-1">{q.desc}</p>
          </div>
        ))}
      </div>

      {/* Decision Tree Kuota / Internet */}
      <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-5">
        <div className="flex items-center gap-2 text-sm font-bold text-teal-900">
          <BookOpen className="w-4 h-4 text-teal-700" />
          <span>Decision Tree: Beli Kuota & Internet Masuk Mana?</span>
        </div>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <div className="font-bold text-slate-900">A. Untuk Chat Pembeli / Admin / Kasir / WiFi Toko</div>
            <p className="text-slate-600 mt-1">
              Masuk ke <strong>6102 Internet & Komunikasi (Operasional & Overhead)</strong>. Ini adalah pilihan default saat mengetik "beli kuota".
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3.5">
            <div className="font-bold text-slate-900">B. Khusus Live Selling / Boost Iklan Shopee & TikTok</div>
            <p className="text-slate-600 mt-1">
              Masuk ke <strong>6107 Iklan & Promosi (Biaya Marketing)</strong>. Di form Pengeluaran Cepat tersedia tombol 1-klik untuk mengalihkan ke Marketing.
            </p>
          </div>
        </div>
      </div>

      {/* Tabel Contoh + Search + Filter */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari contoh transaksi (misal: kuota, listrik, jahit, mesin)..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-teal-700"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'OPERASIONAL', label: 'Operasional' },
                { id: 'MARKETING', label: 'Marketing' },
                { id: 'HPP', label: 'Bahan / HPP' },
                { id: 'ASET', label: 'Aset' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  groupFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3">Contoh Transaksi</th>
                <th className="py-2.5 pr-3">Masuk Kategori</th>
                <th className="py-2.5 pr-3">Alasan Praktis</th>
                <th className="py-2.5 text-right">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ex) => (
                <tr key={ex.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-3 font-semibold text-slate-900">{ex.transaksi}</td>
                  <td className="py-3 pr-3 text-teal-800 font-medium whitespace-nowrap">{ex.akun}</td>
                  <td className="py-3 pr-3 text-slate-600">{ex.alasan}</td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {ex.coaId === '1301' ? (
                      <button
                        type="button"
                        onClick={() => setRoute('beli-bahan')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <span>Buka Beli Bahan</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openPengeluaranWithPrefill({
                            query: ex.transaksi,
                            coaId: ex.coaId,
                            grup: ex.grup,
                            catatan: ex.transaksi,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-800"
                      >
                        <Zap className="w-3 h-3" />
                        <span>Coba Catat</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* FAQ Singkat */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Pertanyaan Umum (FAQ)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600">
          <div>
            <div className="font-bold text-slate-900">Kenapa ongkos kirim paket pelanggan dan ongkos beli kain dibedakan?</div>
            <p className="mt-1">Ongkos beli bahan menambah harga pokok produksi, sedangkan ongkos kirim operasional masuk beban pengiriman.</p>
          </div>
          <div>
            <div className="font-bold text-slate-900">Apakah salah pilih Operasional vs Marketing membuat Neraca selisih?</div>
            <p className="mt-1">Tidak. Keduanya tetap menjaga Neraca Selisih = Rp 0; perbedaannya hanya membantu Anda melihat seberapa efektif biaya iklan dibanding biaya rutin.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
