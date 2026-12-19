import { saveAs } from 'file-saver';
import { ALL_GRUP_COA } from '../engine/coaDefaults';
import { createDemoUMKMSnapshot } from '../storage/seedDemo';
import { AppDatabaseSnapshot } from '../types/domain';
import {
  applySheetStyling,
  createStyledWorkbook,
  workbookToUint8Array,
} from './excelStyleHelper';
import { generate17SheetWorkbook, MASTER_COA_COLUMNS } from './generator17';

async function saveWorkbook(bytes: Uint8Array, filename: string): Promise<void> {
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, filename);
}

export async function downloadTemplateBahanBaku(): Promise<void> {
  const wb = createStyledWorkbook();
  const ws = wb.addWorksheet('Bahan Baku');
  applySheetStyling(
    ws,
    [
      { header: 'ID', key: 'ID', width: 16 },
      { header: 'NamaBahan', key: 'NamaBahan', width: 32, wrapText: true },
      { header: 'Satuan', key: 'Satuan', width: 14 },
      { header: 'HargaTerakhir', key: 'HargaTerakhir', width: 18, numFmt: 'CURRENCY' },
      { header: 'StokAwalQty', key: 'StokAwalQty', width: 16, numFmt: 'NUMBER' },
      { header: 'StokAwalNilai', key: 'StokAwalNilai', width: 20, numFmt: 'CURRENCY' },
    ],
    [
      {
        ID: '',
        NamaBahan: 'Kain Kanvas Twill 10oz (Contoh)',
        Satuan: 'meter',
        HargaTerakhir: 38000,
        StokAwalQty: 25,
        StokAwalNilai: 950000,
      },
      {
        ID: '',
        NamaBahan: 'Benang Jahit Extra Strong (Contoh)',
        Satuan: 'roll',
        HargaTerakhir: 16000,
        StokAwalQty: 10,
        StokAwalNilai: 160000,
      },
    ],
    {
      category: 'MASTER',
      dropdowns: [{ colIndex1Based: 3, values: ['pcs', 'meter', 'roll', 'lusin', 'kg', 'lembar', 'pack'] }],
      minRowsForValidation: 25,
    }
  );
  const bytes = await workbookToUint8Array(wb);
  await saveWorkbook(bytes, 'Template-Bahan-Baku-KanvasBuku.xlsx');
}

export async function downloadTemplateMasterCOA(): Promise<void> {
  const wb = createStyledWorkbook();
  const ws = wb.addWorksheet('Master COA');
  applySheetStyling(
    ws,
    MASTER_COA_COLUMNS,
    [
      {
        ID: '',
        Kode: '6110',
        Nama: 'Biaya Kemasan Khusus (Contoh)',
        Tipe: 'BEBAN',
        Grup: 'OPERASIONAL_OVERHEAD',
        NormalBalance: 'DEBIT',
        Aliases: 'kardus, box custom, pita',
        Deskripsi: 'Biaya perlengkapan pengemasan tambahan untuk pesanan khusus.',
      },
      {
        ID: '',
        Kode: '6111',
        Nama: 'Biaya Komisi Marketplace (Contoh)',
        Tipe: 'BEBAN',
        Grup: 'MARKETING',
        NormalBalance: 'DEBIT',
        Aliases: 'admin shopee, komisi tiktok, biaya layanan',
        Deskripsi: 'Potongan biaya admin dan komisi penjualan di marketplace.',
      },
    ],
    {
      category: 'MASTER',
      dropdowns: [
        { colIndex1Based: 4, values: ['ASET', 'KEWAJIBAN', 'EKUITAS', 'PENDAPATAN', 'HPP', 'BEBAN'] },
        { colIndex1Based: 5, values: ALL_GRUP_COA },
        { colIndex1Based: 6, values: ['DEBIT', 'KREDIT'] },
      ],
      minRowsForValidation: 25,
    }
  );
  const bytes = await workbookToUint8Array(wb);
  await saveWorkbook(bytes, 'Template-Master-COA-Baru-KanvasBuku.xlsx');
}

export async function downloadTemplatePelanggan(): Promise<void> {
  const wb = createStyledWorkbook();
  const ws = wb.addWorksheet('Data Pelanggan');
  applySheetStyling(
    ws,
    [
      { header: 'ID', key: 'ID', width: 16 },
      { header: 'Nama', key: 'Nama', width: 28 },
      { header: 'Kontak', key: 'Kontak', width: 18 },
      { header: 'Alamat', key: 'Alamat', width: 44, wrapText: true },
    ],
    [
      {
        ID: '',
        Nama: 'Toko Kopi Pelangi (Contoh)',
        Kontak: '0812-2233-4455',
        Alamat: 'Jl. Braga No. 12, Bandung',
      },
      {
        ID: '',
        Nama: 'Komunitas Lari Pagi (Contoh)',
        Kontak: '0813-5566-7788',
        Alamat: 'Jl. Sudirman Kav 5, Jakarta',
      },
    ],
    { category: 'MASTER', minRowsForValidation: 25 }
  );
  const bytes = await workbookToUint8Array(wb);
  await saveWorkbook(bytes, 'Template-Data-Pelanggan-KanvasBuku.xlsx');
}

export async function downloadTemplateResepBOM(
  snapshot: AppDatabaseSnapshot
): Promise<void> {
  const wb = createStyledWorkbook();

  // Sheet 1: Petunjuk (tabel instruksi ber-border)
  const wsPetunjuk = wb.addWorksheet('Petunjuk');
  applySheetStyling(
    wsPetunjuk,
    [
      { header: 'Langkah', key: 'Langkah', width: 12, align: 'center' },
      { header: 'Bagian', key: 'Bagian', width: 24 },
      { header: 'Instruksi Pengisian', key: 'Instruksi', width: 72, wrapText: true },
    ],
    [
      {
        Langkah: 1,
        Bagian: 'Sheet Resep Utama (BOM)',
        Instruksi:
          'Isi kolom NamaModel, Kategori, NamaBahan, dan QtyPerUnit (pemakaian bahan untuk membuat 1 pcs produk).',
      },
      {
        Langkah: 2,
        Bagian: 'Sheet Referensi Bahan & Model',
        Instruksi:
          'Gunakan daftar bahan dan model yang sudah terdaftar di aplikasi pada sheet ke-3 agar nama sama persis dan tidak duplikat.',
      },
      {
        Langkah: 3,
        Bagian: 'Model & Bahan Baru',
        Instruksi:
          'Jika NamaModel atau NamaBahan belum ada di Referensi, unggahan tetap dapat membuatkan model baru secara otomatis.',
      },
      {
        Langkah: 4,
        Bagian: 'Simpan & Unggah Balik',
        Instruksi:
          'Jangan ubah nama kolom di baris 1. Simpan file .xlsx lalu unggah melalui halaman Upload Excel di KanvasBuku.',
      },
    ],
    { category: 'MASTER' }
  );

  // Sheet 2: Resep Utama (BOM)
  const wsBom = wb.addWorksheet('Resep Utama (BOM)');
  const sampleBahan1 = snapshot.bahan[0]?.nama || 'Kain Kanvas Marsoto 12oz';
  const sampleBahan2 = snapshot.bahan[1]?.nama || 'Resleting YKK 25cm';
  const sampleModel = snapshot.model[0]?.nama || 'Tote Bag Kanvas Baru';
  const sampleKat = snapshot.model[0]?.kategori || 'Tas Kanvas';

  const existingBomRows: Record<string, unknown>[] = [];
  if (snapshot.model.length > 0) {
    snapshot.model.slice(0, 3).forEach((m) => {
      m.boms.forEach((bi) => {
        const b = snapshot.bahan.find((x) => x.id === bi.bahanId);
        existingBomRows.push({
          ModelID: m.id,
          NamaModel: m.nama,
          Kategori: m.kategori,
          BahanID: bi.bahanId,
          NamaBahan: b?.nama || bi.bahanId,
          Satuan: b?.satuan || 'pcs',
          QtyPerUnit: bi.qty,
        });
      });
    });
  }
  if (existingBomRows.length === 0) {
    existingBomRows.push(
      {
        ModelID: '',
        NamaModel: sampleModel,
        Kategori: sampleKat,
        BahanID: '',
        NamaBahan: sampleBahan1,
        Satuan: 'meter',
        QtyPerUnit: 0.75,
      },
      {
        ModelID: '',
        NamaModel: sampleModel,
        Kategori: sampleKat,
        BahanID: '',
        NamaBahan: sampleBahan2,
        Satuan: 'pcs',
        QtyPerUnit: 1,
      }
    );
  }

  const bahanNames = snapshot.bahan.slice(0, 20).map((b) => b.nama);
  applySheetStyling(
    wsBom,
    [
      { header: 'ModelID', key: 'ModelID', width: 16 },
      { header: 'NamaModel', key: 'NamaModel', width: 28, wrapText: true },
      { header: 'Kategori', key: 'Kategori', width: 18 },
      { header: 'BahanID', key: 'BahanID', width: 16 },
      { header: 'NamaBahan', key: 'NamaBahan', width: 30, wrapText: true },
      { header: 'Satuan', key: 'Satuan', width: 12 },
      { header: 'QtyPerUnit', key: 'QtyPerUnit', width: 14, numFmt: 'NUMBER' },
    ],
    existingBomRows,
    {
      category: 'MASTER',
      dropdowns:
        bahanNames.length > 0 && bahanNames.join(',').length < 240
          ? [{ colIndex1Based: 5, values: bahanNames }]
          : undefined,
      minRowsForValidation: 30,
    }
  );

  // Sheet 3: Referensi Bahan & Model (diisi dari data lokal aplikasi)
  const wsRef = wb.addWorksheet('Referensi Bahan & Model');
  const maxLen = Math.max(snapshot.bahan.length, snapshot.model.length, 1);
  const refRows: Record<string, unknown>[] = [];
  for (let i = 0; i < maxLen; i++) {
    const b = snapshot.bahan[i];
    const m = snapshot.model[i];
    refRows.push({
      BahanID: b?.id || '',
      NamaBahanTerdaftar: b?.nama || '',
      Satuan: b?.satuan || '',
      HargaTerakhir: b?.hargaTerakhir ?? '',
      ModelID: m?.id || '',
      NamaModelTerdaftar: m?.nama || '',
      KategoriModel: m?.kategori || '',
    });
  }
  applySheetStyling(
    wsRef,
    [
      { header: 'BahanID', key: 'BahanID', width: 18 },
      { header: 'NamaBahanTerdaftar', key: 'NamaBahanTerdaftar', width: 30 },
      { header: 'Satuan', key: 'Satuan', width: 12 },
      { header: 'HargaTerakhir', key: 'HargaTerakhir', width: 16, numFmt: 'CURRENCY' },
      { header: 'ModelID', key: 'ModelID', width: 18 },
      { header: 'NamaModelTerdaftar', key: 'NamaModelTerdaftar', width: 28 },
      { header: 'KategoriModel', key: 'KategoriModel', width: 18 },
    ],
    refRows,
    { category: 'BACKUP' }
  );

  const bytes = await workbookToUint8Array(wb);
  await saveWorkbook(bytes, 'Template-Resep-BOM-3-Sheet-KanvasBuku.xlsx');
}

export async function downloadContohKumulatif17(): Promise<void> {
  const demo = createDemoUMKMSnapshot();
  const bytes = await generate17SheetWorkbook(demo);
  await saveWorkbook(bytes, 'Contoh-File-Kumulatif-17-Sheet-KanvasBuku.xlsx');
}
