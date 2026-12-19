import { saveAs } from 'file-saver';
import { ALL_GRUP_COA } from '../engine/coaDefaults';
import { AppDatabaseSnapshot } from '../types/domain';
import { formatTanggalDisplay, todayISO } from '../utils/format';
import {
  applySheetStyling,
  ColumnDef,
  createStyledWorkbook,
  workbookToUint8Array,
} from './excelStyleHelper';

export const SHEET_NAMES_17 = [
  'Info Usaha',
  'Saldo Awal',
  'Master COA',
  'Master Harga Bahan',
  'Master Model',
  'Master Resep',
  'Stok Opname Awal',
  'Stok Awal Produk',
  'Input Kas',
  'Input Beli Bahan',
  'Produksi',
  'Penyesuaian Stok Bahan',
  'Mutasi Stok Produk',
  'Piutang Pelanggan',
  'Data Pelanggan',
  'Riwayat Pesanan',
  'Penyelarasan Kas',
] as const;

export const MASTER_COA_COLUMNS: ColumnDef[] = [
  { header: 'ID', key: 'ID', width: 12 },
  { header: 'Kode', key: 'Kode', width: 10 },
  { header: 'Nama', key: 'Nama', width: 30, wrapText: true },
  { header: 'Tipe', key: 'Tipe', width: 14 },
  { header: 'Grup', key: 'Grup', width: 24 },
  { header: 'NormalBalance', key: 'NormalBalance', width: 16 },
  { header: 'Aliases', key: 'Aliases', width: 32, wrapText: true },
  { header: 'Deskripsi', key: 'Deskripsi', width: 60, wrapText: true },
];

export async function generate17SheetWorkbook(
  snapshot: AppDatabaseSnapshot
): Promise<Uint8Array> {
  const wb = createStyledWorkbook();
  const fmtDate = (iso: string) => formatTanggalDisplay(iso, 'dd/mm/yyyy');

  const coaMap = new Map(snapshot.coa.map((c) => [c.id, c]));
  const rekMap = new Map(snapshot.rekening.map((r) => [r.id, r]));
  const bahanMap = new Map(snapshot.bahan.map((b) => [b.id, b]));
  const modelMap = new Map(snapshot.model.map((m) => [m.id, m]));
  const produkMap = new Map(snapshot.produk.map((p) => [p.id, p]));
  const pelangganMap = new Map(snapshot.pelanggan.map((p) => [p.id, p]));

  // 1. Info Usaha (simpan metadata ekstra JSON di kolom MetadataJSON agar tidak perlu sheet ke-18)
  const ws1 = wb.addWorksheet('Info Usaha');
  const metadataJson = JSON.stringify({
    mode: snapshot.infoUsaha.mode,
    preset: snapshot.infoUsaha.preset,
    setupSelesai: snapshot.infoUsaha.setupSelesai,
    isDemo: snapshot.infoUsaha.isDemo,
    satuanUmum: snapshot.infoUsaha.satuanUmum,
    formatTanggal: snapshot.infoUsaha.formatTanggal,
    namaCetakTag: snapshot.infoUsaha.namaCetakTag,
    chipsPengeluaran: snapshot.infoUsaha.chipsPengeluaran,
    rekening: snapshot.rekening,
  });
  applySheetStyling(
    ws1,
    [
      { header: 'ID', key: 'ID', width: 16 },
      { header: 'NamaUsaha', key: 'NamaUsaha', width: 30 },
      { header: 'Pemilik', key: 'Pemilik', width: 22 },
      { header: 'Alamat', key: 'Alamat', width: 36, wrapText: true },
      { header: 'Kontak', key: 'Kontak', width: 18 },
      { header: 'Mode', key: 'Mode', width: 14 },
      { header: 'Preset', key: 'Preset', width: 16 },
      { header: 'MetadataJSON', key: 'MetadataJSON', width: 60, wrapText: true },
    ],
    [
      {
        ID: snapshot.infoUsaha.id,
        NamaUsaha: snapshot.infoUsaha.nama,
        Pemilik: snapshot.infoUsaha.pemilik,
        Alamat: snapshot.infoUsaha.alamat,
        Kontak: snapshot.infoUsaha.kontak,
        Mode: snapshot.infoUsaha.mode,
        Preset: snapshot.infoUsaha.preset,
        MetadataJSON: metadataJson,
      },
    ],
    { category: 'BACKUP' }
  );

  // 2. Saldo Awal
  const ws2 = wb.addWorksheet('Saldo Awal');
  const saldoAwalRows: Record<string, unknown>[] = [];
  snapshot.rekening.forEach((r) => {
    const c = coaMap.get(r.coaId);
    saldoAwalRows.push({
      ID: `sa-rek-${r.id}`,
      KodeCOA: c?.kode || r.coaId,
      NamaAkun: `${c?.nama || r.coaId} - ${r.nama}`,
      RekeningID: r.id,
      NamaRekening: r.nama,
      TipeRekening: r.tipe,
      Nilai: r.saldoAwal || 0,
      Keterangan: r.isDefault ? 'Rekening Default' : '',
    });
  });
  snapshot.saldoAwal.forEach((sa) => {
    if (sa.rekeningId && rekMap.has(sa.rekeningId)) return;
    const c = coaMap.get(sa.coaId);
    saldoAwalRows.push({
      ID: sa.id,
      KodeCOA: c?.kode || sa.coaId,
      NamaAkun: c?.nama || sa.coaId,
      RekeningID: sa.rekeningId || '',
      NamaRekening: '',
      TipeRekening: '',
      Nilai: sa.nilai || 0,
      Keterangan: sa.keterangan || '',
    });
  });
  applySheetStyling(
    ws2,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'KodeCOA', key: 'KodeCOA', width: 12 },
      { header: 'NamaAkun', key: 'NamaAkun', width: 28 },
      { header: 'RekeningID', key: 'RekeningID', width: 16 },
      { header: 'NamaRekening', key: 'NamaRekening', width: 22 },
      { header: 'TipeRekening', key: 'TipeRekening', width: 14 },
      { header: 'Nilai', key: 'Nilai', width: 18, numFmt: 'CURRENCY' },
      { header: 'Keterangan', key: 'Keterangan', width: 32, wrapText: true },
    ],
    saldoAwalRows,
    { category: 'BACKUP' }
  );

  // 3. Master COA
  const ws3 = wb.addWorksheet('Master COA');
  applySheetStyling(
    ws3,
    MASTER_COA_COLUMNS,
    snapshot.coa.map((c) => ({
      ID: c.id,
      Kode: c.kode,
      Nama: c.nama,
      Tipe: c.tipe,
      Grup: c.grup,
      NormalBalance: c.normalBalance,
      Aliases: c.aliases.join(', '),
      Deskripsi: c.deskripsi,
    })),
    {
      category: 'MASTER',
      dropdowns: [
        { colIndex1Based: 4, values: ['ASET', 'KEWAJIBAN', 'EKUITAS', 'PENDAPATAN', 'HPP', 'BEBAN'] },
        { colIndex1Based: 5, values: ALL_GRUP_COA },
        { colIndex1Based: 6, values: ['DEBIT', 'KREDIT'] },
      ],
    }
  );

  // 4. Master Harga Bahan
  const ws4 = wb.addWorksheet('Master Harga Bahan');
  applySheetStyling(
    ws4,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'NamaBahan', key: 'NamaBahan', width: 30, wrapText: true },
      { header: 'Satuan', key: 'Satuan', width: 12 },
      { header: 'HargaTerakhir', key: 'HargaTerakhir', width: 18, numFmt: 'CURRENCY' },
      { header: 'StokAwalQty', key: 'StokAwalQty', width: 14, numFmt: 'NUMBER' },
      { header: 'StokAwalNilai', key: 'StokAwalNilai', width: 18, numFmt: 'CURRENCY' },
    ],
    snapshot.bahan.map((b) => ({
      ID: b.id,
      NamaBahan: b.nama,
      Satuan: b.satuan,
      HargaTerakhir: b.hargaTerakhir,
      StokAwalQty: b.stokAwalQty,
      StokAwalNilai: b.stokAwalNilai,
    })),
    { category: 'MASTER' }
  );

  // 5. Master Model
  const ws5 = wb.addWorksheet('Master Model');
  applySheetStyling(
    ws5,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'NamaModel', key: 'NamaModel', width: 32, wrapText: true },
      { header: 'Kategori', key: 'Kategori', width: 20 },
      { header: 'JumlahBahanBOM', key: 'JumlahBahanBOM', width: 16, numFmt: 'NUMBER' },
    ],
    snapshot.model.map((m) => ({
      ID: m.id,
      NamaModel: m.nama,
      Kategori: m.kategori,
      JumlahBahanBOM: m.boms.length,
    })),
    { category: 'MASTER' }
  );

  // 6. Master Resep
  const ws6 = wb.addWorksheet('Master Resep');
  const resepRows: Record<string, unknown>[] = [];
  snapshot.model.forEach((m) => {
    m.boms.forEach((bi) => {
      const b = bahanMap.get(bi.bahanId);
      resepRows.push({
        ModelID: m.id,
        NamaModel: m.nama,
        BahanID: bi.bahanId,
        NamaBahan: b?.nama || bi.bahanId,
        Satuan: b?.satuan || '',
        QtyPerUnit: bi.qty,
      });
    });
  });
  applySheetStyling(
    ws6,
    [
      { header: 'ModelID', key: 'ModelID', width: 18 },
      { header: 'NamaModel', key: 'NamaModel', width: 28 },
      { header: 'BahanID', key: 'BahanID', width: 18 },
      { header: 'NamaBahan', key: 'NamaBahan', width: 28 },
      { header: 'Satuan', key: 'Satuan', width: 12 },
      { header: 'QtyPerUnit', key: 'QtyPerUnit', width: 14, numFmt: 'NUMBER' },
    ],
    resepRows,
    { category: 'MASTER' }
  );

  // 7. Stok Opname Awal (Bahan Baku Awal)
  const ws7 = wb.addWorksheet('Stok Opname Awal');
  const bahanAwalMut = snapshot.mutasiStok.filter(
    (m) => m.itemType === 'BAHAN' && m.jenis === 'AWAL'
  );
  applySheetStyling(
    ws7,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'BahanID', key: 'BahanID', width: 18 },
      { header: 'NamaBahan', key: 'NamaBahan', width: 28 },
      { header: 'Qty', key: 'Qty', width: 12, numFmt: 'NUMBER' },
      { header: 'Nilai', key: 'Nilai', width: 18, numFmt: 'CURRENCY' },
      { header: 'Keterangan', key: 'Keterangan', width: 32, wrapText: true },
    ],
    bahanAwalMut.map((m) => ({
      ID: m.id,
      Tanggal: fmtDate(m.tanggal),
      BahanID: m.itemId,
      NamaBahan: bahanMap.get(m.itemId)?.nama || m.itemId,
      Qty: m.qty,
      Nilai: m.nilai,
      Keterangan: m.keterangan,
    })),
    { category: 'MASTER' }
  );

  // 8. Stok Awal Produk
  const ws8 = wb.addWorksheet('Stok Awal Produk');
  const produkAwalRows = snapshot.produk.map((p) => {
    const mutAwal = snapshot.mutasiStok.find(
      (m) => m.itemType === 'PRODUK' && m.itemId === p.id && m.jenis === 'AWAL'
    );
    return {
      ID: p.id,
      SKU: p.sku,
      NamaProduk: p.nama,
      ModelID: p.modelId,
      NamaModel: modelMap.get(p.modelId)?.nama || '',
      Kategori: p.kategori,
      Varian: p.varian,
      HargaNormal: p.hargaNormal,
      HargaPromo: p.hargaPromo || 0,
      StokMinimum: p.stokMinimum,
      BeratGram: p.berat || 0,
      StokAwalQty: mutAwal?.qty ?? p.stokAwalQty ?? 0,
      HPPPerUnit: p.hppAwal || (mutAwal && mutAwal.qty > 0 ? Math.round(mutAwal.nilai / mutAwal.qty) : 0),
      NilaiTotal: mutAwal?.nilai ?? (p.stokAwalQty || 0) * (p.hppAwal || 0),
      Deskripsi: p.deskripsi,
      Status: p.status,
    };
  });
  applySheetStyling(
    ws8,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'SKU', key: 'SKU', width: 16 },
      { header: 'NamaProduk', key: 'NamaProduk', width: 28, wrapText: true },
      { header: 'ModelID', key: 'ModelID', width: 18 },
      { header: 'NamaModel', key: 'NamaModel', width: 24 },
      { header: 'Kategori', key: 'Kategori', width: 16 },
      { header: 'Varian', key: 'Varian', width: 16 },
      { header: 'HargaNormal', key: 'HargaNormal', width: 16, numFmt: 'CURRENCY' },
      { header: 'HargaPromo', key: 'HargaPromo', width: 16, numFmt: 'CURRENCY' },
      { header: 'StokMinimum', key: 'StokMinimum', width: 14, numFmt: 'NUMBER' },
      { header: 'BeratGram', key: 'BeratGram', width: 12, numFmt: 'NUMBER' },
      { header: 'StokAwalQty', key: 'StokAwalQty', width: 14, numFmt: 'NUMBER' },
      { header: 'HPPPerUnit', key: 'HPPPerUnit', width: 16, numFmt: 'CURRENCY' },
      { header: 'NilaiTotal', key: 'NilaiTotal', width: 16, numFmt: 'CURRENCY' },
      { header: 'Deskripsi', key: 'Deskripsi', width: 38, wrapText: true },
      { header: 'Status', key: 'Status', width: 12 },
    ],
    produkAwalRows,
    {
      category: 'MASTER',
      dropdowns: [{ colIndex1Based: 16, values: ['AKTIF', 'ARSIP'] }],
    }
  );

  // 9. Input Kas
  const ws9 = wb.addWorksheet('Input Kas');
  applySheetStyling(
    ws9,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'COAID', key: 'COAID', width: 10 },
      { header: 'NamaAkun', key: 'NamaAkun', width: 24 },
      { header: 'GrupAkuntansi', key: 'GrupAkuntansi', width: 24 },
      { header: 'RekeningID', key: 'RekeningID', width: 14 },
      { header: 'NamaRekening', key: 'NamaRekening', width: 20 },
      { header: 'Jenis', key: 'Jenis', width: 12 },
      { header: 'Nominal', key: 'Nominal', width: 18, numFmt: 'CURRENCY' },
      { header: 'Catatan', key: 'Catatan', width: 36, wrapText: true },
    ],
    snapshot.transaksi.map((tx) => ({
      ID: tx.id,
      Tanggal: fmtDate(tx.tanggal),
      COAID: tx.coaId,
      NamaAkun: coaMap.get(tx.coaId)?.nama || tx.coaId,
      GrupAkuntansi: tx.grupAkuntansi,
      RekeningID: tx.rekeningId,
      NamaRekening: rekMap.get(tx.rekeningId)?.nama || tx.rekeningId,
      Jenis: tx.jenis || 'KELUAR',
      Nominal: tx.nominal,
      Catatan: tx.catatan,
    })),
    {
      category: 'TRANSAKSI',
      dropdowns: [
        { colIndex1Based: 5, values: ALL_GRUP_COA },
        { colIndex1Based: 8, values: ['KELUAR', 'MASUK'] },
      ],
    }
  );

  // 10. Input Beli Bahan
  const ws10 = wb.addWorksheet('Input Beli Bahan');
  const beliRows: Record<string, unknown>[] = [];
  snapshot.pembelianBahan.forEach((pb) => {
    pb.items.forEach((item, idx) => {
      beliRows.push({
        PembelianID: pb.id,
        Tanggal: fmtDate(pb.tanggal),
        RekeningID: pb.rekeningId,
        NamaRekening: rekMap.get(pb.rekeningId)?.nama || pb.rekeningId,
        Pemasok: pb.pemasok || '',
        BahanID: item.bahanId,
        NamaBahan: bahanMap.get(item.bahanId)?.nama || item.bahanId,
        Qty: item.qty,
        Satuan: item.satuan,
        HargaSatuan: item.hargaSatuan,
        Subtotal: item.subtotal,
        TotalNota: idx === 0 ? pb.total : 0,
        Dibayar: idx === 0 ? pb.dibayar : 0,
        StatusBayar: pb.statusBayar,
        Catatan: pb.catatan || '',
      });
    });
  });
  applySheetStyling(
    ws10,
    [
      { header: 'PembelianID', key: 'PembelianID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'RekeningID', key: 'RekeningID', width: 14 },
      { header: 'NamaRekening', key: 'NamaRekening', width: 20 },
      { header: 'Pemasok', key: 'Pemasok', width: 24 },
      { header: 'BahanID', key: 'BahanID', width: 18 },
      { header: 'NamaBahan', key: 'NamaBahan', width: 26 },
      { header: 'Qty', key: 'Qty', width: 10, numFmt: 'NUMBER' },
      { header: 'Satuan', key: 'Satuan', width: 10 },
      { header: 'HargaSatuan', key: 'HargaSatuan', width: 16, numFmt: 'CURRENCY' },
      { header: 'Subtotal', key: 'Subtotal', width: 16, numFmt: 'CURRENCY' },
      { header: 'TotalNota', key: 'TotalNota', width: 16, numFmt: 'CURRENCY' },
      { header: 'Dibayar', key: 'Dibayar', width: 16, numFmt: 'CURRENCY' },
      { header: 'StatusBayar', key: 'StatusBayar', width: 14 },
      { header: 'Catatan', key: 'Catatan', width: 28, wrapText: true },
    ],
    beliRows,
    {
      category: 'TRANSAKSI',
      dropdowns: [{ colIndex1Based: 14, values: ['LUNAS', 'SEBAGIAN', 'KREDIT'] }],
    }
  );

  // 11. Produksi
  const ws11 = wb.addWorksheet('Produksi');
  applySheetStyling(
    ws11,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'ModelID', key: 'ModelID', width: 18 },
      { header: 'NamaModel', key: 'NamaModel', width: 26 },
      { header: 'ProdukID', key: 'ProdukID', width: 18 },
      { header: 'SKU', key: 'SKU', width: 16 },
      { header: 'Qty', key: 'Qty', width: 10, numFmt: 'NUMBER' },
      { header: 'UpahProduksi', key: 'UpahProduksi', width: 16, numFmt: 'CURRENCY' },
      { header: 'RekeningUpahID', key: 'RekeningUpahID', width: 16 },
      { header: 'HPPTotal', key: 'HPPTotal', width: 18, numFmt: 'CURRENCY' },
      { header: 'Catatan', key: 'Catatan', width: 32, wrapText: true },
    ],
    snapshot.produksi.map((p) => ({
      ID: p.id,
      Tanggal: fmtDate(p.tanggal),
      ModelID: p.modelId,
      NamaModel: modelMap.get(p.modelId)?.nama || '',
      ProdukID: p.produkId || '',
      SKU: p.produkId ? produkMap.get(p.produkId)?.sku || '' : '',
      Qty: p.qty,
      UpahProduksi: p.upahProduksi,
      RekeningUpahID: p.rekeningUpahId || '',
      HPPTotal: p.hppTotal,
      Catatan: p.catatan || '',
    })),
    { category: 'TRANSAKSI' }
  );

  // 12. Penyesuaian Stok Bahan
  const ws12 = wb.addWorksheet('Penyesuaian Stok Bahan');
  const mutasiBahan = snapshot.mutasiStok.filter(
    (m) => m.itemType === 'BAHAN' && m.jenis !== 'AWAL'
  );
  applySheetStyling(
    ws12,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'Timestamp', key: 'Timestamp', width: 14, numFmt: 'NUMBER' },
      { header: 'BahanID', key: 'BahanID', width: 18 },
      { header: 'NamaBahan', key: 'NamaBahan', width: 26 },
      { header: 'Jenis', key: 'Jenis', width: 14 },
      { header: 'Qty', key: 'Qty', width: 12, numFmt: 'NUMBER' },
      { header: 'Nilai', key: 'Nilai', width: 16, numFmt: 'CURRENCY' },
      { header: 'RefType', key: 'RefType', width: 18 },
      { header: 'RefID', key: 'RefID', width: 18 },
      { header: 'Keterangan', key: 'Keterangan', width: 34, wrapText: true },
    ],
    mutasiBahan.map((m) => ({
      ID: m.id,
      Tanggal: fmtDate(m.tanggal),
      Timestamp: m.timestamp,
      BahanID: m.itemId,
      NamaBahan: bahanMap.get(m.itemId)?.nama || m.itemId,
      Jenis: m.jenis,
      Qty: m.qty,
      Nilai: m.nilai,
      RefType: m.refType,
      RefID: m.refId,
      Keterangan: m.keterangan,
    })),
    {
      category: 'TRANSAKSI',
      dropdowns: [{ colIndex1Based: 6, values: ['MASUK', 'KELUAR', 'PENYESUAIAN', 'RETUR'] }],
    }
  );

  // 13. Mutasi Stok Produk
  const ws13 = wb.addWorksheet('Mutasi Stok Produk');
  const mutasiProduk = snapshot.mutasiStok.filter(
    (m) => m.itemType === 'PRODUK' && m.jenis !== 'AWAL'
  );
  applySheetStyling(
    ws13,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'Timestamp', key: 'Timestamp', width: 14, numFmt: 'NUMBER' },
      { header: 'ProdukID', key: 'ProdukID', width: 18 },
      { header: 'SKU', key: 'SKU', width: 16 },
      { header: 'NamaProduk', key: 'NamaProduk', width: 26 },
      { header: 'Jenis', key: 'Jenis', width: 14 },
      { header: 'Qty', key: 'Qty', width: 12, numFmt: 'NUMBER' },
      { header: 'Nilai', key: 'Nilai', width: 16, numFmt: 'CURRENCY' },
      { header: 'RefType', key: 'RefType', width: 18 },
      { header: 'RefID', key: 'RefID', width: 18 },
      { header: 'Keterangan', key: 'Keterangan', width: 34, wrapText: true },
    ],
    mutasiProduk.map((m) => ({
      ID: m.id,
      Tanggal: fmtDate(m.tanggal),
      Timestamp: m.timestamp,
      ProdukID: m.itemId,
      SKU: produkMap.get(m.itemId)?.sku || '',
      NamaProduk: produkMap.get(m.itemId)?.nama || m.itemId,
      Jenis: m.jenis,
      Qty: m.qty,
      Nilai: m.nilai,
      RefType: m.refType,
      RefID: m.refId,
      Keterangan: m.keterangan,
    })),
    {
      category: 'TRANSAKSI',
      dropdowns: [{ colIndex1Based: 7, values: ['MASUK', 'KELUAR', 'PENYESUAIAN', 'RETUR'] }],
    }
  );

  // 14. Piutang Pelanggan
  const ws14 = wb.addWorksheet('Piutang Pelanggan');
  applySheetStyling(
    ws14,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'PelangganID', key: 'PelangganID', width: 18 },
      { header: 'NamaPelanggan', key: 'NamaPelanggan', width: 24 },
      { header: 'PesananID', key: 'PesananID', width: 18 },
      { header: 'Nominal', key: 'Nominal', width: 18, numFmt: 'CURRENCY' },
      { header: 'Dibayar', key: 'Dibayar', width: 18, numFmt: 'CURRENCY' },
      { header: 'Status', key: 'Status', width: 16 },
    ],
    snapshot.piutang.map((pt) => ({
      ID: pt.id,
      Tanggal: fmtDate(pt.tanggal),
      PelangganID: pt.pelangganId,
      NamaPelanggan: pelangganMap.get(pt.pelangganId)?.nama || pt.pelangganId,
      PesananID: pt.pesananId,
      Nominal: pt.nominal,
      Dibayar: pt.dibayar,
      Status: pt.status,
    })),
    {
      category: 'TRANSAKSI',
      dropdowns: [{ colIndex1Based: 8, values: ['BELUM_LUNAS', 'LUNAS'] }],
    }
  );

  // 15. Data Pelanggan
  const ws15 = wb.addWorksheet('Data Pelanggan');
  applySheetStyling(
    ws15,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'Nama', key: 'Nama', width: 28 },
      { header: 'Kontak', key: 'Kontak', width: 18 },
      { header: 'Alamat', key: 'Alamat', width: 42, wrapText: true },
    ],
    snapshot.pelanggan.map((pl) => ({
      ID: pl.id,
      Nama: pl.nama,
      Kontak: pl.kontak,
      Alamat: pl.alamat,
    })),
    { category: 'MASTER' }
  );

  // 16. Riwayat Pesanan
  const ws16 = wb.addWorksheet('Riwayat Pesanan');
  const pesananRows: Record<string, unknown>[] = [];
  snapshot.pesanan.forEach((ps) => {
    ps.items.forEach((it, idx) => {
      pesananRows.push({
        PesananID: ps.id,
        Tanggal: fmtDate(ps.tanggal),
        PelangganID: ps.pelangganId,
        NamaPelanggan: pelangganMap.get(ps.pelangganId)?.nama || ps.pelangganId,
        ProdukID: it.produkId,
        SKU: it.sku,
        NamaProduk: it.namaProduk,
        Qty: it.qty,
        HargaNormal: it.hargaNormal,
        HargaSatuan: it.hargaSatuan,
        DiskonPersen: (it.diskonPersen || 0) / 100,
        Subtotal: it.subtotal,
        TotalPesanan: idx === 0 ? ps.total : 0,
        Dibayar: idx === 0 ? ps.dibayar : 0,
        MetodeBayar: ps.metodeBayar,
        RekeningID: ps.rekeningId || '',
        StatusBayar: ps.statusBayar,
        DiskonNota: idx === 0 ? ps.diskon : 0,
        Catatan: ps.catatan || '',
      });
    });
  });
  applySheetStyling(
    ws16,
    [
      { header: 'PesananID', key: 'PesananID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'PelangganID', key: 'PelangganID', width: 16 },
      { header: 'NamaPelanggan', key: 'NamaPelanggan', width: 22 },
      { header: 'ProdukID', key: 'ProdukID', width: 16 },
      { header: 'SKU', key: 'SKU', width: 14 },
      { header: 'NamaProduk', key: 'NamaProduk', width: 26 },
      { header: 'Qty', key: 'Qty', width: 10, numFmt: 'NUMBER' },
      { header: 'HargaNormal', key: 'HargaNormal', width: 15, numFmt: 'CURRENCY' },
      { header: 'HargaSatuan', key: 'HargaSatuan', width: 15, numFmt: 'CURRENCY' },
      { header: 'DiskonPersen', key: 'DiskonPersen', width: 13, numFmt: 'PERCENT' },
      { header: 'Subtotal', key: 'Subtotal', width: 16, numFmt: 'CURRENCY' },
      { header: 'TotalPesanan', key: 'TotalPesanan', width: 16, numFmt: 'CURRENCY' },
      { header: 'Dibayar', key: 'Dibayar', width: 16, numFmt: 'CURRENCY' },
      { header: 'MetodeBayar', key: 'MetodeBayar', width: 16 },
      { header: 'RekeningID', key: 'RekeningID', width: 14 },
      { header: 'StatusBayar', key: 'StatusBayar', width: 14 },
      { header: 'DiskonNota', key: 'DiskonNota', width: 14, numFmt: 'CURRENCY' },
      { header: 'Catatan', key: 'Catatan', width: 28, wrapText: true },
    ],
    pesananRows,
    {
      category: 'TRANSAKSI',
      dropdowns: [
        { colIndex1Based: 15, values: ['Tunai', 'Transfer Bank', 'QRIS / E-Wallet', 'Kredit / Tempo'] },
        { colIndex1Based: 17, values: ['LUNAS', 'SEBAGIAN', 'KREDIT'] },
      ],
    }
  );

  // 17. Penyelarasan Kas
  const ws17 = wb.addWorksheet('Penyelarasan Kas');
  applySheetStyling(
    ws17,
    [
      { header: 'ID', key: 'ID', width: 18 },
      { header: 'Tanggal', key: 'Tanggal', width: 14, numFmt: 'DATE' },
      { header: 'RekeningID', key: 'RekeningID', width: 16 },
      { header: 'NamaRekening', key: 'NamaRekening', width: 22 },
      { header: 'SaldoSistem', key: 'SaldoSistem', width: 18, numFmt: 'CURRENCY' },
      { header: 'SaldoFisik', key: 'SaldoFisik', width: 18, numFmt: 'CURRENCY' },
      { header: 'Selisih', key: 'Selisih', width: 18, numFmt: 'CURRENCY' },
      { header: 'Alasan', key: 'Alasan', width: 38, wrapText: true },
    ],
    snapshot.penyesuaianKas.map((pk) => ({
      ID: pk.id,
      Tanggal: fmtDate(pk.tanggal),
      RekeningID: pk.rekeningId,
      NamaRekening: rekMap.get(pk.rekeningId)?.nama || pk.rekeningId,
      SaldoSistem: pk.saldoSistem,
      SaldoFisik: pk.saldoFisik,
      Selisih: pk.selisih,
      Alasan: pk.alasan,
    })),
    { category: 'BACKUP' }
  );

  return workbookToUint8Array(wb);
}

export async function exportBackup17Excel(snapshot: AppDatabaseSnapshot): Promise<void> {
  const bytes = await generate17SheetWorkbook(snapshot);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const slug = (snapshot.infoUsaha.nama || 'KanvasBuku')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  saveAs(blob, `Backup-17-Sheet-${slug}-${todayISO()}.xlsx`);
}
