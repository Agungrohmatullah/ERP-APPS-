import { ChipPengeluaran, COA, GrupCOA } from '../types/domain';
import { normalizeText } from '../utils/format';

export interface SmartResolution {
  matched: boolean;
  coa?: COA;
  grup?: GrupCOA;
  reason: string;
  tooltip?: string;
  canSwitchToMarketing?: boolean;
  marketingCoaId?: string;
  isAmbiguous: boolean;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
}

const MARKETING_KEYWORDS = [
  'iklan',
  'ads',
  'endorse',
  'promosi',
  'promo',
  'tiktok ads',
  'shopee ads',
  'tokopedia ads',
  'meta ads',
  'fb ads',
  'ig ads',
  'live selling',
  'live',
  'campaign',
  'sponsor',
  'kol',
  'influencer',
  'konten',
];

const INTERNET_KEYWORDS = [
  'kuota',
  'internet',
  'wifi',
  'pulsa',
  'paket data',
  'indihome',
  'biznet',
  'telkomsel',
  'xl',
  'indosat',
];

const LISTRIK_KEYWORDS = ['listrik', 'pln', 'token', 'air', 'pdam'];
const SEWA_KEYWORDS = ['sewa', 'kontrak', 'ruko', 'lapak', 'kontrakan', 'booth'];
const GAJI_ADMIN_KEYWORDS = ['gaji', 'admin', 'staf', 'karyawan', 'kasir', 'tunjangan'];
const UPAH_PRODUKSI_KEYWORDS = ['upah jahit', 'ongkos jahit', 'jahit', 'borongan', 'produksi'];
const ATK_KEYWORDS = ['atk', 'kertas', 'pulpen', 'lakban', 'plastik', 'kardus', 'packing', 'resi', 'perlengkapan'];
const TRANSPORT_KEYWORDS = ['transport', 'bensin', 'pertalite', 'pertamax', 'parkir', 'ongkir', 'kurir', 'ojek', 'grab', 'gojek'];
const PRIVE_KEYWORDS = ['prive', 'pribadi', 'ambil pribadi', 'tarik pribadi'];
const ASET_KEYWORDS = ['mesin', 'peralatan', 'laptop', 'printer', 'rak', 'meja'];
const UTANG_KEYWORDS = ['bayar utang', 'cicil utang', 'lunasi utang', 'hutang'];

function hasAnyKeyword(norm: string, keywords: string[]): boolean {
  return keywords.some((kw) => {
    const cleanKw = normalizeText(kw);
    return cleanKw.length > 0 && norm.includes(cleanKw);
  });
}

export function resolveSmartCategory(
  rawQuery: string,
  coas: COA[],
  userChips: ChipPengeluaran[] = []
): SmartResolution {
  const norm = normalizeText(rawQuery);
  if (!norm) {
    return {
      matched: false,
      reason: 'Ketik kebutuhan pengeluaran Anda, misal "beli listrik" atau "kuota iklan".',
      isAmbiguous: false,
      confidence: 'LOW',
    };
  }

  const findCoa = (idOrKode: string) =>
    coas.find((c) => c.id === idOrKode || c.kode === idOrKode);

  // 1. Prioritas Marketing (termasuk kombinasi "kuota untuk iklan shopee")
  if (hasAnyKeyword(norm, MARKETING_KEYWORDS)) {
    const isEndorse = hasAnyKeyword(norm, ['endorse', 'konten', 'live', 'sponsor', 'kol', 'influencer']);
    const coa = findCoa(isEndorse ? '6108' : '6107') || findCoa('6107');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'MARKETING',
      reason: 'Terkait promosi, iklan, atau konten penjualan -> masuk Biaya Marketing.',
      tooltip: 'Biaya yang bertujuan mendatangkan pembeli atau menaikkan penjualan dicatat sebagai Biaya Marketing agar terpisah dari biaya rutin tempat/admin.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  // 2. Prioritas Internet/Kuota (default OPERASIONAL_OVERHEAD, bisa switch ke MARKETING)
  if (hasAnyKeyword(norm, INTERNET_KEYWORDS)) {
    const coa = findCoa('6102');
    const isWifiKantor = hasAnyKeyword(norm, ['wifi', 'indihome', 'biznet', 'kantor', 'toko']);
    return {
      matched: Boolean(coa),
      coa,
      grup: 'OPERASIONAL_OVERHEAD',
      reason: isWifiKantor
        ? 'WiFi / internet kantor rutin masuk Operasional & Overhead.'
        : 'Kuota internet default masuk Operasional & Overhead (bisa diubah ke Marketing jika khusus iklan/live).',
      tooltip:
        'Aturan praktis: Jika dipakai operasional chat/admin -> Operasional & Overhead. Jika dipakai khusus iklan atau live selling -> ubah ke Biaya Marketing.',
      canSwitchToMarketing: !isWifiKantor,
      marketingCoaId: '6107',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  // 3. Prioritas Listrik & Air
  if (hasAnyKeyword(norm, LISTRIK_KEYWORDS)) {
    const coa = findCoa('6101');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'OPERASIONAL_OVERHEAD',
      reason: 'Token listrik PLN / tagihan air masuk Operasional & Overhead.',
      tooltip: 'Tagihan utilitas tempat usaha dicatat pada Operasional & Overhead.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  // 4. Upah Produksi vs Gaji Karyawan
  if (hasAnyKeyword(norm, UPAH_PRODUKSI_KEYWORDS)) {
    const coa = findCoa('5102');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'HPP_TENAGA_KERJA',
      reason: 'Upah tenaga jahit / produksi langsung masuk HPP Tenaga Kerja.',
      tooltip: 'Upah yang langsung melekat pada proses pembuatan produk dihitung sebagai HPP.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  if (hasAnyKeyword(norm, SEWA_KEYWORDS)) {
    const coa = findCoa('6103');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'OPERASIONAL_OVERHEAD',
      reason: 'Sewa ruko/workshop masuk Operasional & Overhead.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  if (hasAnyKeyword(norm, GAJI_ADMIN_KEYWORDS)) {
    const coa = findCoa('6104');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'OPERASIONAL_OVERHEAD',
      reason: 'Gaji admin/kasir/staf toko masuk Operasional & Overhead.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  if (hasAnyKeyword(norm, ATK_KEYWORDS)) {
    const coa = findCoa('6105');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'OPERASIONAL_OVERHEAD',
      reason: 'ATK, lakban, kardus & perlengkapan harian masuk Operasional & Overhead.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  if (hasAnyKeyword(norm, TRANSPORT_KEYWORDS)) {
    const coa = findCoa('6106');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'OPERASIONAL_OVERHEAD',
      reason: 'Bensin, parkir, & ongkir operasional masuk Operasional & Overhead.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  if (hasAnyKeyword(norm, PRIVE_KEYWORDS)) {
    const coa = findCoa('3201');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'PRIVE',
      reason: 'Pengambilan uang pribadi pemilik dicatat sebagai Prive (bukan biaya usaha).',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  if (hasAnyKeyword(norm, ASET_KEYWORDS)) {
    const coa = findCoa('1501');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'ASET_TETAP',
      reason: 'Pembelian alat/mesin bernilai jangka panjang dicatat sebagai Aset Peralatan.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  if (hasAnyKeyword(norm, UTANG_KEYWORDS)) {
    const coa = findCoa('2101');
    return {
      matched: Boolean(coa),
      coa,
      grup: 'PEMBAYARAN_UTANG_PIUTANG',
      reason: 'Pelunasan tagihan pemasok mengurangi saldo Utang Usaha.',
      isAmbiguous: false,
      confidence: 'HIGH',
    };
  }

  // 5. Cek User-defined ChipPengeluaran keywords
  for (const chip of userChips) {
    if (hasAnyKeyword(norm, [chip.label, ...chip.keywords])) {
      const coa = findCoa(chip.coaId);
      if (coa) {
        return {
          matched: true,
          coa,
          grup: chip.grup,
          reason: `Cocok dengan pintasan "${chip.label}".`,
          isAmbiguous: false,
          confidence: 'HIGH',
        };
      }
    }
  }

  // 6. Cek alias & nama COA langsung
  for (const coa of coas) {
    const allTerms = [coa.nama, coa.kode, ...coa.aliases];
    if (hasAnyKeyword(norm, allTerms)) {
      return {
        matched: true,
        coa,
        grup: coa.grup,
        reason: `Cocok dengan kategori "${coa.nama}".`,
        isAmbiguous: false,
        confidence: 'MEDIUM',
      };
    }
  }

  // 7. Ambigu jika teks >= 3 huruf namun tidak cocok rule manapun
  return {
    matched: false,
    reason: 'Deskripsi belum spesifik. Gunakan panduan 3 pertanyaan singkat di bawah sebelum menyimpan.',
    isAmbiguous: norm.length >= 3,
    confidence: 'LOW',
  };
}
