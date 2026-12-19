export type ModeTampilan = 'SEDERHANA' | 'LENGKAP';
export type PresetUsaha = 'TAS_KANVAS' | 'RETAIL' | 'KULINER' | 'KOSONG';

export type TipeCOA =
  | 'ASET'
  | 'KEWAJIBAN'
  | 'EKUITAS'
  | 'PENDAPATAN'
  | 'HPP'
  | 'BEBAN';

export type GrupCOA =
  | 'ASET'
  | 'PIUTANG'
  | 'PERSEDIAAN'
  | 'ASET_TETAP'
  | 'KEWAJIBAN'
  | 'EKUITAS'
  | 'PRIVE'
  | 'PENDAPATAN'
  | 'HPP_BAHAN'
  | 'HPP_TENAGA_KERJA'
  | 'OPERASIONAL_OVERHEAD'
  | 'MARKETING'
  | 'LAIN_LAIN'
  | 'PEMBAYARAN_UTANG_PIUTANG';

export type NormalBalance = 'DEBIT' | 'KREDIT';
export type TipeRekening = 'KAS' | 'BANK' | 'EWALLET';
export type ItemType = 'BAHAN' | 'PRODUK';
export type JenisMutasi = 'AWAL' | 'MASUK' | 'KELUAR' | 'PENYESUAIAN' | 'RETUR';
export type StatusProduk = 'AKTIF' | 'ARSIP';
export type StatusBayar = 'LUNAS' | 'SEBAGIAN' | 'KREDIT';

export interface ChipPengeluaran {
  id: string;
  label: string;
  coaId: string;
  grup: GrupCOA;
  keywords: string[];
  deskripsiSingkat?: string;
}

export interface InfoUsaha {
  id: string;
  nama: string;
  pemilik: string;
  alamat: string;
  kontak: string;
  logoDataUrl?: string;
  mode: ModeTampilan;
  preset: PresetUsaha;
  setupSelesai: boolean;
  isDemo: boolean;
  satuanUmum: string[];
  formatTanggal: 'dd/mm/yyyy' | 'yyyy-mm-dd';
  namaCetakTag?: string;
  chipsPengeluaran: ChipPengeluaran[];
  backupTerakhir?: string;
  updatedAt: string;
}

export interface Rekening {
  id: string;
  nama: string;
  tipe: TipeRekening;
  coaId: string;
  saldoAwal: number;
  urutan: number;
  isDefault: boolean;
  frekuensiPakai?: number;
}

export interface COA {
  id: string;
  kode: string;
  nama: string;
  tipe: TipeCOA;
  grup: GrupCOA;
  normalBalance: NormalBalance;
  aliases: string[];
  deskripsi: string;
}

export interface Bahan {
  id: string;
  nama: string;
  satuan: string;
  kategoriId?: string;
  stokAwalQty: number;
  stokAwalNilai: number;
  hargaTerakhir: number;
}

export interface BomItem {
  bahanId: string;
  qty: number;
}

export interface ModelProduk {
  id: string;
  nama: string;
  kategori: string;
  boms: BomItem[];
}

export interface Produk {
  id: string;
  sku: string;
  nama: string;
  modelId: string;
  kategori: string;
  varian: string;
  hargaNormal: number;
  hargaPromo?: number;
  stokMinimum: number;
  berat?: number;
  deskripsi: string;
  fotoUtamaId?: string;
  galeriIds: string[];
  status: StatusProduk;
  stokAwalQty?: number;
  hppAwal?: number;
}

export interface FotoProduk {
  id: string;
  produkId: string;
  blob: Blob;
  mime: string;
  urutan: number;
  namaFile: string;
}

export interface Transaksi {
  id: string;
  tanggal: string; // YYYY-MM-DD
  coaId: string;
  rekeningId: string;
  nominal: number;
  catatan: string;
  grupAkuntansi: GrupCOA;
  refType: string;
  refId: string;
  jenis?: 'KELUAR' | 'MASUK';
}

export interface PembelianBahanItem {
  bahanId: string;
  qty: number;
  satuan: string;
  hargaSatuan: number;
  subtotal: number;
}

export interface PembelianBahan {
  id: string;
  tanggal: string;
  rekeningId: string;
  items: PembelianBahanItem[];
  total: number;
  dibayar: number;
  statusBayar: StatusBayar;
  pemasok?: string;
  catatan?: string;
  utangId?: string;
}

export interface Produksi {
  id: string;
  tanggal: string;
  modelId: string;
  produkId?: string;
  qty: number;
  upahProduksi: number;
  rekeningUpahId?: string;
  hppTotal: number;
  catatan?: string;
}

export interface MutasiStok {
  id: string;
  tanggal: string;
  timestamp: number;
  itemType: ItemType;
  itemId: string;
  jenis: JenisMutasi;
  qty: number;
  nilai: number;
  refType: string;
  refId: string;
  keterangan: string;
  saldoBerjalan?: number;
}

export interface Piutang {
  id: string;
  pelangganId: string;
  pesananId: string;
  tanggal: string;
  nominal: number;
  dibayar: number;
  status: 'BELUM_LUNAS' | 'LUNAS';
}

export interface PesananItem {
  produkId: string;
  sku: string;
  namaProduk: string;
  qty: number;
  hargaNormal: number;
  hargaSatuan: number;
  diskonPersen: number;
  subtotal: number;
}

export interface Pesanan {
  id: string;
  tanggal: string;
  pelangganId: string;
  items: PesananItem[];
  total: number;
  dibayar: number;
  metodeBayar: string;
  rekeningId?: string;
  statusBayar: StatusBayar;
  diskon: number;
  catatan?: string;
}

export interface Pelanggan {
  id: string;
  nama: string;
  kontak: string;
  alamat: string;
}

export interface SaldoAwal {
  id: string;
  coaId: string;
  rekeningId?: string;
  nilai: number;
  keterangan?: string;
}

export interface PenyesuaianKas {
  id: string;
  tanggal: string;
  rekeningId: string;
  saldoSistem: number;
  saldoFisik: number;
  selisih: number;
  alasan: string;
}

export interface Opname {
  id: string;
  tanggal: string;
  itemType: ItemType;
  itemId: string;
  qtySistem: number;
  qtyFisik: number;
  selisih: number;
  nilaiSelisih: number;
  alasan: string;
}

export interface JurnalBaris {
  id: string;
  jurnalId: string;
  tanggal: string;
  coaId: string;
  debit: number;
  kredit: number;
  keterangan: string;
  refType: string;
  refId: string;
}

export interface AppDatabaseSnapshot {
  infoUsaha: InfoUsaha;
  rekening: Rekening[];
  coa: COA[];
  bahan: Bahan[];
  model: ModelProduk[];
  produk: Produk[];
  fotoProduk: FotoProduk[];
  transaksi: Transaksi[];
  pembelianBahan: PembelianBahan[];
  produksi: Produksi[];
  mutasiStok: MutasiStok[];
  piutang: Piutang[];
  pesanan: Pesanan[];
  pelanggan: Pelanggan[];
  saldoAwal: SaldoAwal[];
  penyesuaianKas: PenyesuaianKas[];
  opname: Opname[];
}

export interface UserPreferences {
  mode: ModeTampilan;
  rekeningDefaultId: string;
  formatTanggal: 'dd/mm/yyyy' | 'yyyy-mm-dd';
  satuanUmum: string[];
  namaCetakTag: string;
}

export type PageRoute =
  | 'dashboard'
  | 'pengeluaran-cepat'
  | 'panduan-pencatatan'
  | 'master-bahan'
  | 'master-coa'
  | 'master-model'
  | 'master-produk'
  | 'upload-excel'
  | 'saldo-awal'
  | 'beli-bahan'
  | 'produksi'
  | 'mutasi-produk'
  | 'opname'
  | 'piutang-pesanan'
  | 'penyelarasan-kas'
  | 'laporan'
  | 'rekening-saya'
  | 'setup-wizard'
  | 'pengaturan';
