import {
  AppDatabaseSnapshot,
  Bahan,
  COA,
  ModelProduk,
  Produk,
  Rekening,
} from '../types/domain';
import { formatRupiah, normalizeDateISO } from '../utils/format';
import { AccountingLedgerResult } from './accountingEngine';

export interface PokayokeIssue {
  code: string;
  severity: 'error' | 'warning';
  title: string;
  message: string;
  actionLabel?: string;
  actionRoute?: string;
  confirmable?: boolean;
}

export interface SystemHealthReport {
  neracaSelisih: number;
  stokBahanMinus: { bahan: Bahan; stok: number }[];
  stokProdukMinus: { produk: Produk; stok: number }[];
  stokProdukMinimum: { produk: Produk; stok: number }[];
  modelTanpaBom: ModelProduk[];
  piutangBelumLunas: number;
  utangBelumLunas: number;
  transaksiPerluDicek: number;
  issues: PokayokeIssue[];
}

export const pokayokeService = {
  validateNominalAndDate(nominal: number, tanggal: string): PokayokeIssue | null {
    if (!Number.isFinite(nominal) || nominal <= 0) {
      return {
        code: 'INVALID_NOMINAL',
        severity: 'error',
        title: 'Nominal tidak valid',
        message: 'Jumlah rupiah harus lebih besar dari Rp 0.',
      };
    }
    const iso = normalizeDateISO(tanggal);
    if (!iso) {
      return {
        code: 'INVALID_DATE',
        severity: 'error',
        title: 'Tanggal tidak valid',
        message: 'Pilih tanggal transaksi yang benar.',
      };
    }
    return null;
  },

  validateQtyPositive(qty: number, label = 'Jumlah'): PokayokeIssue | null {
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        code: 'INVALID_QTY',
        severity: 'error',
        title: `${label} harus lebih dari 0`,
        message: `Masukkan ${label.toLowerCase()} minimal lebih dari 0.`,
      };
    }
    return null;
  },

  validateSaldoRekening(
    rekening: Rekening | undefined,
    saldoSaatIni: number,
    nominalKeluar: number
  ): PokayokeIssue | null {
    if (!rekening) {
      return {
        code: 'MISSING_REKENING',
        severity: 'error',
        title: 'Sumber rekening wajib dipilih',
        message: 'Pilih dari rekening mana uang keluar (Kas, Bank, atau E-Wallet).',
      };
    }
    if (nominalKeluar > saldoSaatIni) {
      return {
        code: 'SALDO_KURANG',
        severity: 'warning',
        title: `Saldo ${rekening.nama} tidak mencukupi`,
        message: `Saldo saat ini ${formatRupiah(saldoSaatIni)}, sedangkan pengeluaran ${formatRupiah(nominalKeluar)}. Jika dilanjutkan, saldo akan minus ${formatRupiah(saldoSaatIni - nominalKeluar)}.`,
        confirmable: true,
      };
    }
    return null;
  },

  validateStokBahanCukup(
    bahan: Bahan,
    stokSaatIni: number,
    qtyKeluar: number
  ): PokayokeIssue | null {
    if (qtyKeluar > stokSaatIni) {
      return {
        code: 'STOK_BAHAN_MINUS',
        severity: 'error',
        title: `Stok ${bahan.nama} tidak cukup`,
        message: `Stok tersedia ${stokSaatIni} ${bahan.satuan}, dibutuhkan ${qtyKeluar} ${bahan.satuan}. Beli bahan atau lakukan stok opname dulu.`,
        actionLabel: 'Beli Bahan',
        actionRoute: 'beli-bahan',
      };
    }
    return null;
  },

  validateStokProdukCukup(
    produk: Produk,
    stokSaatIni: number,
    qtyKeluar: number
  ): PokayokeIssue | null {
    if (qtyKeluar > stokSaatIni) {
      return {
        code: 'STOK_PRODUK_MINUS',
        severity: 'error',
        title: `Stok ${produk.nama} (${produk.sku}) tidak cukup`,
        message: `Stok tersedia ${stokSaatIni} pcs, permintaan keluar ${qtyKeluar} pcs. Sistem mencegah stok produk jadi minus.`,
        actionLabel: 'Produksi / Tambah Stok',
        actionRoute: 'produksi',
      };
    }
    return null;
  },

  validateDuplicateCOA(
    kode: string,
    nama: string,
    existing: COA[],
    excludeId?: string
  ): PokayokeIssue | null {
    const k = kode.trim().toLowerCase();
    const n = nama.trim().toLowerCase();
    const dupKode = existing.find((c) => c.id !== excludeId && c.kode.toLowerCase() === k);
    if (dupKode) {
      return {
        code: 'DUP_COA_KODE',
        severity: 'error',
        title: 'Kode COA sudah terdaftar',
        message: `Kode "${kode}" sudah dipakai oleh "${dupKode.nama}". Gunakan kode lain.`,
      };
    }
    const dupNama = existing.find((c) => c.id !== excludeId && c.nama.toLowerCase() === n);
    if (dupNama) {
      return {
        code: 'DUP_COA_NAMA',
        severity: 'error',
        title: 'Nama kategori/COA sudah ada',
        message: `"${nama}" sudah ada di daftar COA (${dupNama.kode}). Gunakan yang sudah ada agar laporan tidak terpecah.`,
      };
    }
    return null;
  },

  validateDuplicateSKU(
    sku: string,
    existing: Produk[],
    excludeId?: string
  ): PokayokeIssue | null {
    const s = sku.trim().toUpperCase();
    if (!s) {
      return {
        code: 'EMPTY_SKU',
        severity: 'error',
        title: 'SKU produk wajib diisi',
        message: 'Isi kode SKU unik atau gunakan tombol Auto-SKU.',
      };
    }
    const dup = existing.find((p) => p.id !== excludeId && p.sku.toUpperCase() === s);
    if (dup) {
      return {
        code: 'DUP_SKU',
        severity: 'error',
        title: `SKU "${s}" sudah dipakai`,
        message: `SKU ini sudah digunakan oleh produk "${dup.nama}". Setiap varian produk wajib punya SKU unik.`,
      };
    }
    return null;
  },

  validateDuplicateNamaBahan(
    nama: string,
    existing: Bahan[],
    excludeId?: string
  ): PokayokeIssue | null {
    const n = nama.trim().toLowerCase();
    const dup = existing.find((b) => b.id !== excludeId && b.nama.trim().toLowerCase() === n);
    if (dup) {
      return {
        code: 'DUP_BAHAN',
        severity: 'error',
        title: 'Nama bahan sudah ada',
        message: `Bahan "${dup.nama}" sudah terdaftar. Pilih bahan tersebut jika ingin menambah stoknya.`,
      };
    }
    return null;
  },

  validateDuplicateNamaModel(
    nama: string,
    existing: ModelProduk[],
    excludeId?: string
  ): PokayokeIssue | null {
    const n = nama.trim().toLowerCase();
    const dup = existing.find((m) => m.id !== excludeId && m.nama.trim().toLowerCase() === n);
    if (dup) {
      return {
        code: 'DUP_MODEL',
        severity: 'error',
        title: 'Nama model sudah terdaftar',
        message: `Model "${dup.nama}" sudah ada. Edit model tersebut untuk mengubah resep BOM.`,
      };
    }
    return null;
  },

  validateModelHasBOM(model: ModelProduk | undefined): PokayokeIssue | null {
    if (!model) {
      return {
        code: 'MISSING_MODEL',
        severity: 'error',
        title: 'Model belum dipilih',
        message: 'Pilih model produk yang akan diproduksi.',
      };
    }
    if (!model.boms || model.boms.length === 0) {
      return {
        code: 'NO_BOM',
        severity: 'error',
        title: `Model "${model.nama}" belum punya resep (BOM)`,
        message: 'Isi komposisi bahan di Master Model & Resep BOM terlebih dahulu sebelum produksi.',
        actionLabel: 'Atur Resep BOM',
        actionRoute: 'master-model',
      };
    }
    return null;
  },

  evaluateSystemHealth(
    snapshot: AppDatabaseSnapshot,
    ledger: AccountingLedgerResult
  ): SystemHealthReport {
    const stokBahanMinus: { bahan: Bahan; stok: number }[] = [];
    snapshot.bahan.forEach((b) => {
      const s = ledger.bahanStockMap[b.id]?.saldoAkhir ?? 0;
      if (s < 0) stokBahanMinus.push({ bahan: b, stok: s });
    });

    const stokProdukMinus: { produk: Produk; stok: number }[] = [];
    const stokProdukMinimum: { produk: Produk; stok: number }[] = [];
    snapshot.produk.forEach((p) => {
      if (p.status === 'ARSIP') return;
      const s = ledger.produkStockMap[p.id]?.saldoAkhir ?? 0;
      if (s < 0) stokProdukMinus.push({ produk: p, stok: s });
      else if (p.stokMinimum > 0 && s <= p.stokMinimum) {
        stokProdukMinimum.push({ produk: p, stok: s });
      }
    });

    const modelTanpaBom = snapshot.model.filter((m) => !m.boms || m.boms.length === 0);
    const piutangBelumLunas = snapshot.piutang
      .filter((pt) => pt.status === 'BELUM_LUNAS' && pt.nominal > pt.dibayar)
      .reduce((sum, pt) => sum + (pt.nominal - pt.dibayar), 0);

    const utangBelumLunas = snapshot.pembelianBahan
      .filter((pb) => pb.statusBayar !== 'LUNAS' && pb.total > pb.dibayar)
      .reduce((sum, pb) => sum + (pb.total - pb.dibayar), 0);

    const transaksiPerluDicek = snapshot.transaksi.filter(
      (t) => !t.coaId || !t.rekeningId || t.nominal <= 0
    ).length;

    const issues: PokayokeIssue[] = [];

    if (Math.abs(ledger.neraca.selisih) > 0) {
      issues.push({
        code: 'NERACA_TIDAK_NOL',
        severity: 'error',
        title: `Neraca Selisih ${formatRupiah(ledger.neraca.selisih)}`,
        message: 'Pembukuan perlu diperiksa di Saldo Awal atau Jurnal.',
        actionLabel: 'Buka Laporan Neraca',
        actionRoute: 'laporan',
      });
    }

    if (stokBahanMinus.length > 0) {
      issues.push({
        code: 'BAHAN_MINUS',
        severity: 'error',
        title: `${stokBahanMinus.length} bahan baku stok minus`,
        message: `Periksa: ${stokBahanMinus.map((x) => `${x.bahan.nama} (${x.stok})`).join(', ')}`,
        actionLabel: 'Cek Opname Bahan',
        actionRoute: 'opname',
      });
    }

    if (stokProdukMinus.length > 0) {
      issues.push({
        code: 'PRODUK_MINUS',
        severity: 'error',
        title: `${stokProdukMinus.length} produk jadi stok minus`,
        message: `Periksa: ${stokProdukMinus.map((x) => `${x.produk.sku} (${x.stok})`).join(', ')}`,
        actionLabel: 'Cek Mutasi Produk',
        actionRoute: 'mutasi-produk',
      });
    }

    if (stokProdukMinimum.length > 0) {
      issues.push({
        code: 'PRODUK_MIN_ALERT',
        severity: 'warning',
        title: `${stokProdukMinimum.length} produk mendekati habis`,
        message: stokProdukMinimum.map((x) => `${x.produk.nama} (sisa ${x.stok})`).slice(0, 3).join(', '),
        actionLabel: 'Jadwalkan Produksi',
        actionRoute: 'produksi',
      });
    }

    if (modelTanpaBom.length > 0) {
      issues.push({
        code: 'MODEL_TANPA_BOM',
        severity: 'warning',
        title: `${modelTanpaBom.length} model belum punya resep BOM`,
        message: `Lengkapi resep agar HPP otomatis terhitung saat produksi.`,
        actionLabel: 'Isi Resep BOM',
        actionRoute: 'master-model',
      });
    }

    if (piutangBelumLunas > 0) {
      issues.push({
        code: 'PIUTANG_AKTIF',
        severity: 'warning',
        title: `Piutang pelanggan belum lunas: ${formatRupiah(piutangBelumLunas)}`,
        message: 'Segera tagih atau catat pelunasan agar arus kas tetap sehat.',
        actionLabel: 'Lihat Piutang',
        actionRoute: 'piutang-pesanan',
      });
    }

    if (utangBelumLunas > 0) {
      issues.push({
        code: 'UTANG_PEMASOK',
        severity: 'warning',
        title: `Tagihan beli bahan belum lunas: ${formatRupiah(utangBelumLunas)}`,
        message: 'Ada pembelian bahan berstatus kredit/sebagian.',
        actionLabel: 'Buka Beli Bahan',
        actionRoute: 'beli-bahan',
      });
    }

    if (transaksiPerluDicek > 0) {
      issues.push({
        code: 'TX_INCOMPLETE',
        severity: 'error',
        title: `${transaksiPerluDicek} transaksi perlu dicek`,
        message: 'Ada transaksi kas yang nominal atau akunnya kosong.',
        actionLabel: 'Buka Pengeluaran Cepat',
        actionRoute: 'pengeluaran-cepat',
      });
    }

    return {
      neracaSelisih: ledger.neraca.selisih,
      stokBahanMinus,
      stokProdukMinus,
      stokProdukMinimum,
      modelTanpaBom,
      piutangBelumLunas,
      utangBelumLunas,
      transaksiPerluDicek,
      issues,
    };
  },
};
