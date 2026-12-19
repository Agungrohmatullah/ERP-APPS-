import {
  AppDatabaseSnapshot,
  Bahan,
  ModelProduk,
  MutasiStok,
  Pelanggan,
  Pesanan,
  Piutang,
  Produk,
  Produksi,
  PembelianBahan,
  PresetUsaha,
  Rekening,
  Transaksi,
} from '../types/domain';
import {
  createBlankInfoUsaha,
  DEFAULT_CHIPS_TAS_KANVAS,
  DEFAULT_REKENING_LIST,
  STANDARD_COA_LIST,
} from '../engine/coaDefaults';
import { todayISO } from '../utils/format';

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildPresetSnapshot(
  preset: PresetUsaha,
  options?: {
    namaUsaha?: string;
    pemilik?: string;
    alamat?: string;
    kontak?: string;
    logoDataUrl?: string;
    rekening?: Rekening[];
    mode?: 'SEDERHANA' | 'LENGKAP';
  }
): AppDatabaseSnapshot {
  const coa = STANDARD_COA_LIST.map((c) => ({ ...c, aliases: [...c.aliases] }));
  const infoUsaha = createBlankInfoUsaha(preset);
  infoUsaha.nama = options?.namaUsaha || (preset === 'TAS_KANVAS' ? 'Studio Kanvas Nusantara' : 'Usaha Saya');
  infoUsaha.pemilik = options?.pemilik || '';
  infoUsaha.alamat = options?.alamat || '';
  infoUsaha.kontak = options?.kontak || '';
  infoUsaha.logoDataUrl = options?.logoDataUrl;
  infoUsaha.mode = options?.mode || 'SEDERHANA';
  infoUsaha.setupSelesai = true;
  infoUsaha.isDemo = false;

  const rekening =
    options?.rekening && options.rekening.length > 0
      ? options.rekening
      : DEFAULT_REKENING_LIST.map((r) => ({ ...r }));

  let bahan: Bahan[] = [];
  let model: ModelProduk[] = [];

  if (preset === 'TAS_KANVAS') {
    bahan = [
      { id: 'bhn-kanvas-12oz', nama: 'Kain Kanvas Marsoto 12oz', satuan: 'meter', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 42000 },
      { id: 'bhn-furing', nama: 'Kain Furing Drill', satuan: 'meter', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 18000 },
      { id: 'bhn-benang', nama: 'Benang Jahit Nylon', satuan: 'roll', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 15000 },
      { id: 'bhn-tali-kur', nama: 'Tali Webbing Katun 3cm', satuan: 'meter', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 6500 },
      { id: 'bhn-resleting', nama: 'Resleting YKK 25cm', satuan: 'pcs', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 4500 },
      { id: 'bhn-label', nama: 'Label Woven Brand', satuan: 'pcs', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 1200 },
      { id: 'bhn-kemasan', nama: 'Plastik Polymailer & Hangtag', satuan: 'pcs', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 1500 },
    ];
    model = [
      {
        id: 'mod-tote-kanvas',
        nama: 'Tote Bag Kanvas Harian',
        kategori: 'Tas Kanvas',
        boms: [
          { bahanId: 'bhn-kanvas-12oz', qty: 0.75 },
          { bahanId: 'bhn-furing', qty: 0.6 },
          { bahanId: 'bhn-tali-kur', qty: 1.2 },
          { bahanId: 'bhn-resleting', qty: 1 },
          { bahanId: 'bhn-label', qty: 1 },
          { bahanId: 'bhn-kemasan', qty: 1 },
        ],
      },
      {
        id: 'mod-pouch-zipper',
        nama: 'Pouch Kanvas Serbaguna',
        kategori: 'Pouch',
        boms: [
          { bahanId: 'bhn-kanvas-12oz', qty: 0.3 },
          { bahanId: 'bhn-furing', qty: 0.3 },
          { bahanId: 'bhn-resleting', qty: 1 },
          { bahanId: 'bhn-label', qty: 1 },
          { bahanId: 'bhn-kemasan', qty: 1 },
        ],
      },
      {
        id: 'mod-apron-barista',
        nama: 'Apron Kanvas Barista',
        kategori: 'Apron',
        boms: [
          { bahanId: 'bhn-kanvas-12oz', qty: 1.1 },
          { bahanId: 'bhn-tali-kur', qty: 2 },
          { bahanId: 'bhn-label', qty: 1 },
          { bahanId: 'bhn-kemasan', qty: 1 },
        ],
      },
    ];
    infoUsaha.chipsPengeluaran = DEFAULT_CHIPS_TAS_KANVAS.map((c) => ({ ...c }));
  } else if (preset === 'RETAIL') {
    bahan = [
      { id: 'bhn-kemasan-box', nama: 'Dus Kemasan Pengiriman', satuan: 'pcs', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 3500 },
      { id: 'bhn-bubble', nama: 'Bubble Wrap', satuan: 'meter', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 2500 },
    ];
  } else if (preset === 'KULINER') {
    bahan = [
      { id: 'bhn-tepung', nama: 'Bahan Utama / Tepung', satuan: 'kg', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 14000 },
      { id: 'bhn-kemasan-food', nama: 'Kemasan Food Grade', satuan: 'pcs', stokAwalQty: 0, stokAwalNilai: 0, hargaTerakhir: 1800 },
    ];
  }

  return {
    infoUsaha,
    rekening,
    coa,
    bahan,
    model,
    produk: [],
    fotoProduk: [],
    transaksi: [],
    pembelianBahan: [],
    produksi: [],
    mutasiStok: [],
    piutang: [],
    pesanan: [],
    pelanggan: [],
    saldoAwal: [],
    penyesuaianKas: [],
    opname: [],
  };
}

export function createDemoUMKMSnapshot(): AppDatabaseSnapshot {
  const base = buildPresetSnapshot('TAS_KANVAS', {
    namaUsaha: 'Kanvas Karya Studio (Demo)',
    pemilik: 'Rani Wijaya',
    alamat: 'Jl. Cempaka No. 18, Bandung',
    kontak: '0812-3456-7890',
    mode: 'SEDERHANA',
  });
  base.infoUsaha.isDemo = true;
  base.infoUsaha.namaCetakTag = 'Kanvas Karya Studio';

  base.rekening = [
    { id: 'rek-kas', nama: 'Kas Tunai', tipe: 'KAS', coaId: '1101', saldoAwal: 2500000, urutan: 1, isDefault: true, frekuensiPakai: 12 },
    { id: 'rek-bca', nama: 'Bank BCA Usaha', tipe: 'BANK', coaId: '1102', saldoAwal: 12500000, urutan: 2, isDefault: false, frekuensiPakai: 10 },
    { id: 'rek-qris', nama: 'QRIS / GoPay Toko', tipe: 'EWALLET', coaId: '1103', saldoAwal: 1850000, urutan: 3, isDefault: false, frekuensiPakai: 6 },
  ];

  // Stok awal bahan baku realistis
  base.bahan = [
    { id: 'bhn-kanvas-12oz', nama: 'Kain Kanvas Marsoto 12oz', satuan: 'meter', stokAwalQty: 60, stokAwalNilai: 2520000, hargaTerakhir: 42000 },
    { id: 'bhn-furing', nama: 'Kain Furing Drill', satuan: 'meter', stokAwalQty: 50, stokAwalNilai: 900000, hargaTerakhir: 18000 },
    { id: 'bhn-benang', nama: 'Benang Jahit Nylon', satuan: 'roll', stokAwalQty: 20, stokAwalNilai: 300000, hargaTerakhir: 15000 },
    { id: 'bhn-tali-kur', nama: 'Tali Webbing Katun 3cm', satuan: 'meter', stokAwalQty: 100, stokAwalNilai: 650000, hargaTerakhir: 6500 },
    { id: 'bhn-resleting', nama: 'Resleting YKK 25cm', satuan: 'pcs', stokAwalQty: 80, stokAwalNilai: 360000, hargaTerakhir: 4500 },
    { id: 'bhn-label', nama: 'Label Woven Brand', satuan: 'pcs', stokAwalQty: 150, stokAwalNilai: 180000, hargaTerakhir: 1200 },
    { id: 'bhn-kemasan', nama: 'Plastik Polymailer & Hangtag', satuan: 'pcs', stokAwalQty: 150, stokAwalNilai: 225000, hargaTerakhir: 1500 },
  ];

  const t14 = daysAgoISO(14);
  const t10 = daysAgoISO(10);
  const t7 = daysAgoISO(7);
  const t5 = daysAgoISO(5);
  const t3 = daysAgoISO(3);
  const t1 = daysAgoISO(1);
  const t0 = todayISO();

  const mutasiStok: MutasiStok[] = base.bahan.map((b, idx) => ({
    id: `mut-awal-bhn-${idx + 1}`,
    tanggal: t14,
    timestamp: 1000 + idx,
    itemType: 'BAHAN',
    itemId: b.id,
    jenis: 'AWAL',
    qty: b.stokAwalQty,
    nilai: b.stokAwalNilai,
    refType: 'STOK_AWAL',
    refId: b.id,
    keterangan: `Stok awal ${b.nama}`,
  }));

  const produk: Produk[] = [
    {
      id: 'prd-tote-brokenwhite',
      sku: 'TAS-KNV-001',
      nama: 'Tote Bag Kanvas Daily',
      modelId: 'mod-tote-kanvas',
      kategori: 'Tas Kanvas',
      varian: 'Broken White',
      hargaNormal: 129000,
      hargaPromo: 109000,
      stokMinimum: 5,
      berat: 350,
      deskripsi: 'Tote bag kanvas tebal 12oz dengan resleting YKK dan furing dalam.',
      galeriIds: [],
      status: 'AKTIF',
      stokAwalQty: 15,
      hppAwal: 57300,
    },
    {
      id: 'prd-tote-olive',
      sku: 'TAS-KNV-002',
      nama: 'Tote Bag Kanvas Daily',
      modelId: 'mod-tote-kanvas',
      kategori: 'Tas Kanvas',
      varian: 'Army Olive',
      hargaNormal: 129000,
      stokMinimum: 5,
      berat: 350,
      deskripsi: 'Tote bag kanvas warna olive elegan, muat laptop 14 inci.',
      galeriIds: [],
      status: 'AKTIF',
      stokAwalQty: 12,
      hppAwal: 57300,
    },
    {
      id: 'prd-pouch-navy',
      sku: 'PCH-001',
      nama: 'Pouch Kanvas Serbaguna',
      modelId: 'mod-pouch-zipper',
      kategori: 'Pouch',
      varian: 'Midnight Navy',
      hargaNormal: 49000,
      hargaPromo: 39000,
      stokMinimum: 8,
      berat: 120,
      deskripsi: 'Pouch organizer untuk kabel, kosmetik, dan perlengkapan harian.',
      galeriIds: [],
      status: 'AKTIF',
      stokAwalQty: 20,
      hppAwal: 25200,
    },
    {
      id: 'prd-apron-charcoal',
      sku: 'APR-001',
      nama: 'Apron Kanvas Barista Pro',
      modelId: 'mod-apron-barista',
      kategori: 'Apron',
      varian: 'Charcoal',
      hargaNormal: 165000,
      stokMinimum: 4,
      berat: 420,
      deskripsi: 'Apron barista kanvas anti-percik dengan tali silang nyaman.',
      galeriIds: [],
      status: 'AKTIF',
      stokAwalQty: 8,
      hppAwal: 61900,
    },
  ];

  produk.forEach((p, idx) => {
    mutasiStok.push({
      id: `mut-awal-prd-${idx + 1}`,
      tanggal: t14,
      timestamp: 2000 + idx,
      itemType: 'PRODUK',
      itemId: p.id,
      jenis: 'AWAL',
      qty: p.stokAwalQty || 0,
      nilai: (p.stokAwalQty || 0) * (p.hppAwal || 0),
      refType: 'STOK_AWAL',
      refId: p.id,
      keterangan: `Stok awal ${p.nama} (${p.varian})`,
    });
  });

  // Pembelian Bahan 1 Struk
  const pembelianBahan: PembelianBahan[] = [
    {
      id: 'pb-demo-1',
      tanggal: t10,
      rekeningId: 'rek-bca',
      pemasok: 'Toko Kain Textile Bandung',
      items: [
        { bahanId: 'bhn-kanvas-12oz', qty: 20, satuan: 'meter', hargaSatuan: 42000, subtotal: 840000 },
        { bahanId: 'bhn-resleting', qty: 40, satuan: 'pcs', hargaSatuan: 4500, subtotal: 180000 },
      ],
      total: 1020000,
      dibayar: 1020000,
      statusBayar: 'LUNAS',
      catatan: 'Restok kain kanvas & resleting mingguan',
    },
  ];
  mutasiStok.push(
    {
      id: 'mut-pb-1',
      tanggal: t10,
      timestamp: 3001,
      itemType: 'BAHAN',
      itemId: 'bhn-kanvas-12oz',
      jenis: 'MASUK',
      qty: 20,
      nilai: 840000,
      refType: 'PEMBELIAN_BAHAN',
      refId: 'pb-demo-1',
      keterangan: 'Beli bahan: Toko Kain Textile Bandung',
    },
    {
      id: 'mut-pb-2',
      tanggal: t10,
      timestamp: 3002,
      itemType: 'BAHAN',
      itemId: 'bhn-resleting',
      jenis: 'MASUK',
      qty: 40,
      nilai: 180000,
      refType: 'PEMBELIAN_BAHAN',
      refId: 'pb-demo-1',
      keterangan: 'Beli bahan: Toko Kain Textile Bandung',
    }
  );

  // Produksi BOM 10 pcs Tote Bag Broken White
  const produksi: Produksi[] = [
    {
      id: 'prod-demo-1',
      tanggal: t7,
      modelId: 'mod-tote-kanvas',
      produkId: 'prd-tote-brokenwhite',
      qty: 10,
      upahProduksi: 120000,
      rekeningUpahId: 'rek-kas',
      hppTotal: 693000,
      catatan: 'Batch produksi reguler #01',
    },
  ];
  const toteBom = base.model[0].boms;
  toteBom.forEach((bi, idx) => {
    const b = base.bahan.find((x) => x.id === bi.bahanId)!;
    const qtyUsed = bi.qty * 10;
    mutasiStok.push({
      id: `mut-prod-bhn-${idx + 1}`,
      tanggal: t7,
      timestamp: 4000 + idx,
      itemType: 'BAHAN',
      itemId: bi.bahanId,
      jenis: 'KELUAR',
      qty: qtyUsed,
      nilai: Math.round(qtyUsed * b.hargaTerakhir),
      refType: 'PRODUKSI',
      refId: 'prod-demo-1',
      keterangan: 'Pemakaian produksi Tote Bag Kanvas Daily (10 pcs)',
    });
  });
  mutasiStok.push({
    id: 'mut-prod-prd-1',
    tanggal: t7,
    timestamp: 4100,
    itemType: 'PRODUK',
    itemId: 'prd-tote-brokenwhite',
    jenis: 'MASUK',
    qty: 10,
    nilai: 693000,
    refType: 'PRODUKSI',
    refId: 'prod-demo-1',
    keterangan: 'Hasil produksi Batch #01',
  });

  // Pelanggan & Pesanan
  const pelanggan: Pelanggan[] = [
    { id: 'plg-1', nama: 'Kopi Senja Roastery', kontak: '0813-9900-1122', alamat: 'Jl. Dago No. 45, Bandung' },
    { id: 'plg-2', nama: 'Butik Nirmala', kontak: '0856-7788-3344', alamat: 'Jl. Kemang Raya, Jakarta Selatan' },
    { id: 'plg-3', nama: 'Pelanggan Marketplace', kontak: '-', alamat: 'Online Store' },
  ];

  const pesanan: Pesanan[] = [
    {
      id: 'pes-demo-1',
      tanggal: t5,
      pelangganId: 'plg-3',
      items: [
        {
          produkId: 'prd-tote-brokenwhite',
          sku: 'TAS-KNV-001',
          namaProduk: 'Tote Bag Kanvas Daily (Broken White)',
          qty: 6,
          hargaNormal: 129000,
          hargaSatuan: 109000,
          diskonPersen: 16,
          subtotal: 654000,
        },
        {
          produkId: 'prd-pouch-navy',
          sku: 'PCH-001',
          namaProduk: 'Pouch Kanvas Serbaguna (Midnight Navy)',
          qty: 5,
          hargaNormal: 49000,
          hargaSatuan: 39000,
          diskonPersen: 20,
          subtotal: 195000,
        },
      ],
      total: 849000,
      dibayar: 849000,
      metodeBayar: 'QRIS / E-Wallet',
      rekeningId: 'rek-qris',
      statusBayar: 'LUNAS',
      diskon: 0,
      catatan: 'Order Shopee & Tokopedia',
    },
    {
      id: 'pes-demo-2',
      tanggal: t3,
      pelangganId: 'plg-1',
      items: [
        {
          produkId: 'prd-apron-charcoal',
          sku: 'APR-001',
          namaProduk: 'Apron Kanvas Barista Pro (Charcoal)',
          qty: 4,
          hargaNormal: 165000,
          hargaSatuan: 165000,
          diskonPersen: 0,
          subtotal: 660000,
        },
      ],
      total: 660000,
      dibayar: 300000,
      metodeBayar: 'Transfer Bank',
      rekeningId: 'rek-bca',
      statusBayar: 'SEBAGIAN',
      diskon: 0,
      catatan: 'DP Apron custom logo cafe',
    },
  ];

  mutasiStok.push(
    {
      id: 'mut-pes-1',
      tanggal: t5,
      timestamp: 5001,
      itemType: 'PRODUK',
      itemId: 'prd-tote-brokenwhite',
      jenis: 'KELUAR',
      qty: 6,
      nilai: 6 * 57300,
      refType: 'PESANAN',
      refId: 'pes-demo-1',
      keterangan: 'Terjual ke Pelanggan Marketplace',
    },
    {
      id: 'mut-pes-2',
      tanggal: t5,
      timestamp: 5002,
      itemType: 'PRODUK',
      itemId: 'prd-pouch-navy',
      jenis: 'KELUAR',
      qty: 5,
      nilai: 5 * 25200,
      refType: 'PESANAN',
      refId: 'pes-demo-1',
      keterangan: 'Terjual ke Pelanggan Marketplace',
    },
    {
      id: 'mut-pes-3',
      tanggal: t3,
      timestamp: 5003,
      itemType: 'PRODUK',
      itemId: 'prd-apron-charcoal',
      jenis: 'KELUAR',
      qty: 4,
      nilai: 4 * 61900,
      refType: 'PESANAN',
      refId: 'pes-demo-2',
      keterangan: 'Terjual ke Kopi Senja Roastery',
    }
  );

  const piutang: Piutang[] = [
    {
      id: 'ptg-demo-1',
      pelangganId: 'plg-1',
      pesananId: 'pes-demo-2',
      tanggal: t3,
      nominal: 660000,
      dibayar: 300000,
      status: 'BELUM_LUNAS',
    },
  ];

  // Transaksi Pengeluaran Operasional & Marketing
  const transaksi: Transaksi[] = [
    {
      id: 'tx-demo-1',
      tanggal: t5,
      coaId: '6101',
      rekeningId: 'rek-kas',
      nominal: 250000,
      catatan: 'Beli token listrik workshop',
      grupAkuntansi: 'OPERASIONAL_OVERHEAD',
      refType: 'TRANSAKSI',
      refId: 'tx-demo-1',
      jenis: 'KELUAR',
    },
    {
      id: 'tx-demo-2',
      tanggal: t3,
      coaId: '6102',
      rekeningId: 'rek-qris',
      nominal: 150000,
      catatan: 'WiFi & kuota admin CS',
      grupAkuntansi: 'OPERASIONAL_OVERHEAD',
      refType: 'TRANSAKSI',
      refId: 'tx-demo-2',
      jenis: 'KELUAR',
    },
    {
      id: 'tx-demo-3',
      tanggal: t1,
      coaId: '6107',
      rekeningId: 'rek-bca',
      nominal: 350000,
      catatan: 'Shopee Ads & TikTok Ads Tote Bag',
      grupAkuntansi: 'MARKETING',
      refType: 'TRANSAKSI',
      refId: 'tx-demo-3',
      jenis: 'KELUAR',
    },
    {
      id: 'tx-demo-4',
      tanggal: t0,
      coaId: '6105',
      rekeningId: 'rek-kas',
      nominal: 75000,
      catatan: 'Lakban bening & kertas resi termal',
      grupAkuntansi: 'OPERASIONAL_OVERHEAD',
      refType: 'TRANSAKSI',
      refId: 'tx-demo-4',
      jenis: 'KELUAR',
    },
  ];

  return {
    ...base,
    produk,
    pembelianBahan,
    produksi,
    mutasiStok,
    pelanggan,
    pesanan,
    piutang,
    transaksi,
  };
}
