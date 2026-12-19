import * as XLSX from 'xlsx';
import {
  ALL_GRUP_COA,
  createBlankInfoUsaha,
  DEFAULT_REKENING_LIST,
  STANDARD_COA_LIST,
} from '../engine/coaDefaults';
import {
  AppDatabaseSnapshot,
  Bahan,
  COA,
  GrupCOA,
  ModelProduk,
  MutasiStok,
  NormalBalance,
  Opname,
  Pelanggan,
  PembelianBahan,
  PenyesuaianKas,
  Pesanan,
  Piutang,
  Produk,
  Produksi,
  Rekening,
  SaldoAwal,
  StatusBayar,
  TipeCOA,
  Transaksi,
} from '../types/domain';
import { normalizeDateISO, parseAngkaInput, todayISO } from '../utils/format';
import { deterministicId } from '../utils/id';
import { SHEET_NAMES_17 } from './generator17';

export type ImportFileKind =
  | 'BACKUP_17'
  | 'TEMPLATE_COA'
  | 'TEMPLATE_BAHAN'
  | 'TEMPLATE_BOM'
  | 'TEMPLATE_PELANGGAN'
  | 'UNKNOWN';

export interface ParsePreviewRow {
  id: string;
  sheetName: string;
  rowNumber: number;
  status: 'BARU' | 'DUPLIKAT' | 'PERINGATAN' | 'DITOLAK';
  title: string;
  detail: string;
  raw: Record<string, unknown>;
}

export interface SheetSummaryInfo {
  sheetName: string;
  totalRows: number;
  newCount: number;
  dupCount: number;
  warnCount: number;
  errorCount: number;
}

export interface ParsedExcelResult {
  fileName: string;
  kind: ImportFileKind;
  sheetsFound: string[];
  sheetSummaries: SheetSummaryInfo[];
  previewRows: ParsePreviewRow[];
  totalRows: number;
  newCount: number;
  duplicateCount: number;
  warningCount: number;
  errorCount: number;
  detectedPeriod: string;
  restoredSnapshot?: AppDatabaseSnapshot;
  partialCoas?: COA[];
  partialBahan?: Bahan[];
  partialBahanAwalMutasi?: MutasiStok[];
  partialModels?: ModelProduk[];
  partialPelanggan?: Pelanggan[];
}

function normKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getField(row: Record<string, unknown>, ...aliases: string[]): unknown {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const target = normKey(alias);
    const found = entries.find(([k]) => normKey(k) === target);
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== '') {
      return found[1];
    }
  }
  return '';
}

function strField(row: Record<string, unknown>, ...aliases: string[]): string {
  const v = getField(row, ...aliases);
  return v === undefined || v === null ? '' : String(v).trim();
}

function numField(row: Record<string, unknown>, ...aliases: string[]): number {
  const v = getField(row, ...aliases);
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  return parseAngkaInput(String(v || '0'));
}

function sheetToObjects(wb: XLSX.WorkBook, sheetName: string): Record<string, unknown>[] {
  const ws = wb.Sheets[sheetName];
  if (!ws) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
    raw: true,
  });
  return rows.filter((row) =>
    Object.values(row).some((val) => val !== '' && val !== null && val !== undefined)
  );
}

function findSheetByNameInsensitive(wb: XLSX.WorkBook, target: string): string | undefined {
  const t = target.toLowerCase().trim();
  return wb.SheetNames.find((s) => s.toLowerCase().trim() === t);
}

function validTipe(v: string): TipeCOA {
  const up = v.toUpperCase().trim();
  if (['ASET', 'KEWAJIBAN', 'EKUITAS', 'PENDAPATAN', 'HPP', 'BEBAN'].includes(up)) {
    return up as TipeCOA;
  }
  return 'BEBAN';
}

function validGrup(v: string, tipe: TipeCOA): GrupCOA {
  const up = v.toUpperCase().trim().replace(/\s+/g, '_');
  if ((ALL_GRUP_COA as string[]).includes(up)) return up as GrupCOA;
  if (tipe === 'ASET') return 'ASET';
  if (tipe === 'KEWAJIBAN') return 'KEWAJIBAN';
  if (tipe === 'EKUITAS') return 'EKUITAS';
  if (tipe === 'PENDAPATAN') return 'PENDAPATAN';
  if (tipe === 'HPP') return 'HPP_BAHAN';
  return 'OPERASIONAL_OVERHEAD';
}

function validNormalBalance(v: string, tipe: TipeCOA): NormalBalance {
  const up = v.toUpperCase().trim();
  if (up === 'DEBIT' || up === 'D') return 'DEBIT';
  if (up === 'KREDIT' || up === 'CREDIT' || up === 'K' || up === 'C') return 'KREDIT';
  return tipe === 'KEWAJIBAN' || tipe === 'EKUITAS' || tipe === 'PENDAPATAN' ? 'KREDIT' : 'DEBIT';
}

export async function parseExcelFile(
  file: File,
  currentDb: AppDatabaseSnapshot
): Promise<ParsedExcelResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const sheetsFound = wb.SheetNames;

  // Detect file kind
  const matching17 = SHEET_NAMES_17.filter((s) =>
    Boolean(findSheetByNameInsensitive(wb, s))
  );

  let kind: ImportFileKind = 'UNKNOWN';
  if (matching17.length >= 6) {
    kind = 'BACKUP_17';
  } else if (
    findSheetByNameInsensitive(wb, 'Resep Utama (BOM)') ||
    findSheetByNameInsensitive(wb, 'Master Resep')
  ) {
    kind = 'TEMPLATE_BOM';
  } else if (findSheetByNameInsensitive(wb, 'Master COA')) {
    kind = 'TEMPLATE_COA';
  } else if (
    findSheetByNameInsensitive(wb, 'Bahan Baku') ||
    findSheetByNameInsensitive(wb, 'Master Harga Bahan')
  ) {
    kind = 'TEMPLATE_BAHAN';
  } else if (findSheetByNameInsensitive(wb, 'Data Pelanggan')) {
    kind = 'TEMPLATE_PELANGGAN';
  } else if (sheetsFound.length > 0) {
    // Sniff columns on first sheet
    const firstRows = sheetToObjects(wb, sheetsFound[0]);
    const sample = firstRows[0] || {};
    const keys = Object.keys(sample).map(normKey);
    if (keys.includes('kode') && keys.includes('tipe')) kind = 'TEMPLATE_COA';
    else if (keys.includes('namabahan') || keys.includes('satuan')) kind = 'TEMPLATE_BAHAN';
    else if (keys.includes('namamodel') && keys.includes('qtyperunit')) kind = 'TEMPLATE_BOM';
    else if (keys.includes('nama') && keys.includes('kontak')) kind = 'TEMPLATE_PELANGGAN';
  }

  if (kind === 'BACKUP_17') {
    return parseFull17Backup(file.name, wb, currentDb);
  }
  if (kind === 'TEMPLATE_COA') {
    return parseTemplateCOA(file.name, wb, currentDb);
  }
  if (kind === 'TEMPLATE_BAHAN') {
    return parseTemplateBahan(file.name, wb, currentDb);
  }
  if (kind === 'TEMPLATE_BOM') {
    return parseTemplateBOM(file.name, wb, currentDb);
  }
  if (kind === 'TEMPLATE_PELANGGAN') {
    return parseTemplatePelanggan(file.name, wb, currentDb);
  }

  return {
    fileName: file.name,
    kind: 'UNKNOWN',
    sheetsFound,
    sheetSummaries: [],
    previewRows: [
      {
        id: 'err-unknown',
        sheetName: sheetsFound[0] || '-',
        rowNumber: 1,
        status: 'DITOLAK',
        title: 'Format file tidak dikenali',
        detail:
          'Gunakan Backup 17 Sheet atau salah satu Templat Siap Pakai (Bahan Baku, Resep BOM, Master COA, Data Pelanggan).',
        raw: {},
      },
    ],
    totalRows: 0,
    newCount: 0,
    duplicateCount: 0,
    warningCount: 0,
    errorCount: 1,
    detectedPeriod: '-',
  };
}

function summarizeRows(
  fileName: string,
  kind: ImportFileKind,
  sheetsFound: string[],
  previewRows: ParsePreviewRow[],
  dates: string[],
  extra: Partial<ParsedExcelResult>
): ParsedExcelResult {
  const bySheet = new Map<string, SheetSummaryInfo>();
  previewRows.forEach((r) => {
    const cur = bySheet.get(r.sheetName) || {
      sheetName: r.sheetName,
      totalRows: 0,
      newCount: 0,
      dupCount: 0,
      warnCount: 0,
      errorCount: 0,
    };
    cur.totalRows += 1;
    if (r.status === 'BARU') cur.newCount += 1;
    if (r.status === 'DUPLIKAT') cur.dupCount += 1;
    if (r.status === 'PERINGATAN') cur.warnCount += 1;
    if (r.status === 'DITOLAK') cur.errorCount += 1;
    bySheet.set(r.sheetName, cur);
  });

  const cleanDates = dates.filter(Boolean).sort();
  const detectedPeriod =
    cleanDates.length > 0
      ? cleanDates[0] === cleanDates[cleanDates.length - 1]
        ? cleanDates[0]
        : `${cleanDates[0]} s/d ${cleanDates[cleanDates.length - 1]}`
      : 'Master / Saldo Awal';

  return {
    fileName,
    kind,
    sheetsFound,
    sheetSummaries: Array.from(bySheet.values()),
    previewRows,
    totalRows: previewRows.length,
    newCount: previewRows.filter((r) => r.status === 'BARU').length,
    duplicateCount: previewRows.filter((r) => r.status === 'DUPLIKAT').length,
    warningCount: previewRows.filter((r) => r.status === 'PERINGATAN').length,
    errorCount: previewRows.filter((r) => r.status === 'DITOLAK').length,
    detectedPeriod,
    ...extra,
  };
}

function parseTemplateCOA(
  fileName: string,
  wb: XLSX.WorkBook,
  currentDb: AppDatabaseSnapshot
): ParsedExcelResult {
  const sheetName =
    findSheetByNameInsensitive(wb, 'Master COA') || wb.SheetNames[0];
  const rows = sheetToObjects(wb, sheetName);
  const previewRows: ParsePreviewRow[] = [];
  const partialCoas: COA[] = [];

  rows.forEach((row, idx) => {
    const kode = strField(row, 'Kode', 'Code', 'KodeCOA');
    const nama = strField(row, 'Nama', 'NamaAkun', 'Name');
    const tipeRaw = strField(row, 'Tipe', 'Type');
    const grupRaw = strField(row, 'Grup', 'Group', 'Kelompok');
    const nbRaw = strField(row, 'NormalBalance', 'NormalBal', 'SaldoNormal');
    const aliasRaw = strField(row, 'Aliases', 'Alias', 'KataKunci');
    const deskripsi = strField(row, 'Deskripsi', 'Keterangan', 'Description');
    const idRaw = strField(row, 'ID');

    if (!kode || !nama) {
      previewRows.push({
        id: `coa-row-${idx}`,
        sheetName,
        rowNumber: idx + 2,
        status: 'DITOLAK',
        title: 'Kode atau Nama COA kosong',
        detail: 'Kolom Kode dan Nama wajib diisi.',
        raw: row,
      });
      return;
    }

    const tipe = validTipe(tipeRaw);
    const grup = validGrup(grupRaw, tipe);
    const normalBalance = validNormalBalance(nbRaw, tipe);
    const existing = currentDb.coa.find(
      (c) => c.kode.toLowerCase() === kode.toLowerCase() || c.id === idRaw
    );
    const id = idRaw || existing?.id || kode;

    const coa: COA = {
      id,
      kode,
      nama,
      tipe,
      grup,
      normalBalance,
      aliases: aliasRaw
        ? aliasRaw
            .split(/[,;|]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : existing?.aliases || [],
      deskripsi: deskripsi || existing?.deskripsi || '',
    };
    partialCoas.push(coa);

    previewRows.push({
      id: `coa-row-${idx}`,
      sheetName,
      rowNumber: idx + 2,
      status: existing ? 'DUPLIKAT' : 'BARU',
      title: `${kode} · ${nama}`,
      detail: `${tipe} / ${grup} (${normalBalance})${existing ? ' — akan memperbarui akun yang ada' : ''}`,
      raw: row,
    });
  });

  return summarizeRows(fileName, 'TEMPLATE_COA', wb.SheetNames, previewRows, [], {
    partialCoas,
  });
}

function parseTemplateBahan(
  fileName: string,
  wb: XLSX.WorkBook,
  currentDb: AppDatabaseSnapshot
): ParsedExcelResult {
  const sheetName =
    findSheetByNameInsensitive(wb, 'Bahan Baku') ||
    findSheetByNameInsensitive(wb, 'Master Harga Bahan') ||
    wb.SheetNames[0];
  const rows = sheetToObjects(wb, sheetName);
  const previewRows: ParsePreviewRow[] = [];
  const partialBahan: Bahan[] = [];
  const partialBahanAwalMutasi: MutasiStok[] = [];

  rows.forEach((row, idx) => {
    const nama = strField(row, 'NamaBahan', 'Nama', 'Bahan');
    const satuan = strField(row, 'Satuan', 'Unit') || 'pcs';
    const harga = numField(row, 'HargaTerakhir', 'Harga', 'HargaSatuan');
    const stokQty = numField(row, 'StokAwalQty', 'QtyAwal', 'StokAwal', 'Qty');
    let stokNilai = numField(row, 'StokAwalNilai', 'NilaiAwal', 'Nilai');
    if (stokQty > 0 && stokNilai === 0 && harga > 0) {
      stokNilai = Math.round(stokQty * harga);
    }
    const idRaw = strField(row, 'ID');

    if (!nama) {
      previewRows.push({
        id: `bhn-row-${idx}`,
        sheetName,
        rowNumber: idx + 2,
        status: 'DITOLAK',
        title: 'NamaBahan kosong',
        detail: 'Isi kolom NamaBahan.',
        raw: row,
      });
      return;
    }

    const existing = currentDb.bahan.find(
      (b) => b.id === idRaw || b.nama.toLowerCase() === nama.toLowerCase()
    );
    const id = idRaw || existing?.id || deterministicId('bhn', nama);

    const bahan: Bahan = {
      id,
      nama,
      satuan,
      stokAwalQty: stokQty,
      stokAwalNilai: stokNilai,
      hargaTerakhir: harga || existing?.hargaTerakhir || 0,
    };
    partialBahan.push(bahan);

    if (stokQty > 0) {
      partialBahanAwalMutasi.push({
        id: deterministicId('mut-awal-bhn', id),
        tanggal: todayISO(),
        timestamp: 1000 + idx,
        itemType: 'BAHAN',
        itemId: id,
        jenis: 'AWAL',
        qty: stokQty,
        nilai: stokNilai,
        refType: 'STOK_AWAL',
        refId: id,
        keterangan: `Stok awal ${nama} (dari Excel)`,
      });
    }

    previewRows.push({
      id: `bhn-row-${idx}`,
      sheetName,
      rowNumber: idx + 2,
      status: existing ? 'DUPLIKAT' : 'BARU',
      title: `${nama} (${satuan})`,
      detail: `Harga Rp ${harga.toLocaleString('id-ID')} · Stok Awal ${stokQty} ${satuan}`,
      raw: row,
    });
  });

  return summarizeRows(fileName, 'TEMPLATE_BAHAN', wb.SheetNames, previewRows, [], {
    partialBahan,
    partialBahanAwalMutasi,
  });
}

function parseTemplateBOM(
  fileName: string,
  wb: XLSX.WorkBook,
  currentDb: AppDatabaseSnapshot
): ParsedExcelResult {
  const sheetName =
    findSheetByNameInsensitive(wb, 'Resep Utama (BOM)') ||
    findSheetByNameInsensitive(wb, 'Master Resep') ||
    wb.SheetNames[0];
  const rows = sheetToObjects(wb, sheetName);
  const previewRows: ParsePreviewRow[] = [];

  const modelAccumulator = new Map<string, ModelProduk>();
  const newBahanMap = new Map<string, Bahan>();

  rows.forEach((row, idx) => {
    const namaModel = strField(row, 'NamaModel', 'Model', 'NamaProdukModel');
    const modelIdRaw = strField(row, 'ModelID');
    const kategori = strField(row, 'Kategori', 'KategoriModel') || 'Umum';
    const namaBahan = strField(row, 'NamaBahan', 'Bahan');
    const bahanIdRaw = strField(row, 'BahanID');
    const satuan = strField(row, 'Satuan') || 'pcs';
    const qty = numField(row, 'QtyPerUnit', 'Qty', 'Jumlah');

    if (!namaModel || !namaBahan || qty <= 0) {
      previewRows.push({
        id: `bom-row-${idx}`,
        sheetName,
        rowNumber: idx + 2,
        status: 'DITOLAK',
        title: `Baris ${idx + 2} tidak lengkap`,
        detail: 'NamaModel, NamaBahan, dan QtyPerUnit (> 0) wajib diisi.',
        raw: row,
      });
      return;
    }

    const existingBahan =
      currentDb.bahan.find(
        (b) => b.id === bahanIdRaw || b.nama.toLowerCase() === namaBahan.toLowerCase()
      ) || newBahanMap.get(namaBahan.toLowerCase());

    const bahanId = existingBahan?.id || bahanIdRaw || deterministicId('bhn', namaBahan);
    if (!existingBahan) {
      newBahanMap.set(namaBahan.toLowerCase(), {
        id: bahanId,
        nama: namaBahan,
        satuan,
        stokAwalQty: 0,
        stokAwalNilai: 0,
        hargaTerakhir: 0,
      });
    }

    const existingModel = currentDb.model.find(
      (m) => m.id === modelIdRaw || m.nama.toLowerCase() === namaModel.toLowerCase()
    );
    const modelId = existingModel?.id || modelIdRaw || deterministicId('mod', namaModel);

    const acc = modelAccumulator.get(modelId) || {
      id: modelId,
      nama: namaModel,
      kategori: existingModel?.kategori || kategori,
      boms: [],
    };
    const existingBomIdx = acc.boms.findIndex((b) => b.bahanId === bahanId);
    if (existingBomIdx >= 0) {
      acc.boms[existingBomIdx].qty = qty;
    } else {
      acc.boms.push({ bahanId, qty });
    }
    modelAccumulator.set(modelId, acc);

    previewRows.push({
      id: `bom-row-${idx}`,
      sheetName,
      rowNumber: idx + 2,
      status: existingModel ? 'DUPLIKAT' : 'BARU',
      title: `${namaModel} -> ${namaBahan}`,
      detail: `Kebutuhan ${qty} ${existingBahan?.satuan || satuan} / pcs${!existingBahan ? ' (bahan baru akan dibuat)' : ''}`,
      raw: row,
    });
  });

  return summarizeRows(fileName, 'TEMPLATE_BOM', wb.SheetNames, previewRows, [], {
    partialModels: Array.from(modelAccumulator.values()),
    partialBahan: Array.from(newBahanMap.values()),
  });
}

function parseTemplatePelanggan(
  fileName: string,
  wb: XLSX.WorkBook,
  currentDb: AppDatabaseSnapshot
): ParsedExcelResult {
  const sheetName =
    findSheetByNameInsensitive(wb, 'Data Pelanggan') || wb.SheetNames[0];
  const rows = sheetToObjects(wb, sheetName);
  const previewRows: ParsePreviewRow[] = [];
  const partialPelanggan: Pelanggan[] = [];

  rows.forEach((row, idx) => {
    const nama = strField(row, 'Nama', 'NamaPelanggan');
    const kontak = strField(row, 'Kontak', 'HP', 'Telepon', 'WA');
    const alamat = strField(row, 'Alamat', 'Address');
    const idRaw = strField(row, 'ID');

    if (!nama) {
      previewRows.push({
        id: `plg-row-${idx}`,
        sheetName,
        rowNumber: idx + 2,
        status: 'DITOLAK',
        title: 'Nama pelanggan kosong',
        detail: 'Kolom Nama wajib diisi.',
        raw: row,
      });
      return;
    }

    const existing = currentDb.pelanggan.find(
      (p) => p.id === idRaw || p.nama.toLowerCase() === nama.toLowerCase()
    );
    const id = idRaw || existing?.id || deterministicId('plg', nama);

    partialPelanggan.push({ id, nama, kontak, alamat });
    previewRows.push({
      id: `plg-row-${idx}`,
      sheetName,
      rowNumber: idx + 2,
      status: existing ? 'DUPLIKAT' : 'BARU',
      title: nama,
      detail: `${kontak || '-'} · ${alamat || '-'}`,
      raw: row,
    });
  });

  return summarizeRows(fileName, 'TEMPLATE_PELANGGAN', wb.SheetNames, previewRows, [], {
    partialPelanggan,
  });
}

function parseFull17Backup(
  fileName: string,
  wb: XLSX.WorkBook,
  currentDb: AppDatabaseSnapshot
): ParsedExcelResult {
  const previewRows: ParsePreviewRow[] = [];
  const allDates: string[] = [];

  const getRows = (sheetTarget: string) => {
    const real = findSheetByNameInsensitive(wb, sheetTarget);
    return real ? { name: real, rows: sheetToObjects(wb, real) } : { name: sheetTarget, rows: [] };
  };

  // 1. Info Usaha
  const sInfo = getRows('Info Usaha');
  let infoUsaha = createBlankInfoUsaha('TAS_KANVAS');
  infoUsaha.setupSelesai = true;
  let restoredRekeningFromMeta: Rekening[] = [];

  if (sInfo.rows.length > 0) {
    const r = sInfo.rows[0];
    const metaStr = strField(r, 'MetadataJSON', 'Metadata', 'PreferensiJSON');
    let meta: Record<string, unknown> = {};
    if (metaStr) {
      try {
        meta = JSON.parse(metaStr) as Record<string, unknown>;
      } catch {
        // tolerate legacy non-json
      }
    }
    infoUsaha = {
      ...infoUsaha,
      id: strField(r, 'ID') || 'usaha-utama',
      nama: strField(r, 'NamaUsaha', 'Nama') || 'Usaha Saya',
      pemilik: strField(r, 'Pemilik', 'Owner'),
      alamat: strField(r, 'Alamat'),
      kontak: strField(r, 'Kontak', 'Telepon', 'HP'),
      mode: strField(r, 'Mode') === 'LENGKAP' ? 'LENGKAP' : 'SEDERHANA',
      preset: (strField(r, 'Preset') as AppDatabaseSnapshot['infoUsaha']['preset']) || 'TAS_KANVAS',
      setupSelesai: meta.setupSelesai !== undefined ? Boolean(meta.setupSelesai) : true,
      isDemo: Boolean(meta.isDemo),
      satuanUmum: Array.isArray(meta.satuanUmum) ? (meta.satuanUmum as string[]) : infoUsaha.satuanUmum,
      formatTanggal: meta.formatTanggal === 'yyyy-mm-dd' ? 'yyyy-mm-dd' : 'dd/mm/yyyy',
      namaCetakTag: typeof meta.namaCetakTag === 'string' ? meta.namaCetakTag : '',
      chipsPengeluaran: Array.isArray(meta.chipsPengeluaran)
        ? (meta.chipsPengeluaran as AppDatabaseSnapshot['infoUsaha']['chipsPengeluaran'])
        : infoUsaha.chipsPengeluaran,
      updatedAt: todayISO(),
    };
    if (Array.isArray(meta.rekening)) {
      restoredRekeningFromMeta = meta.rekening as Rekening[];
    }
    previewRows.push({
      id: 'info-0',
      sheetName: sInfo.name,
      rowNumber: 2,
      status: 'BARU',
      title: infoUsaha.nama,
      detail: `Pemilik: ${infoUsaha.pemilik || '-'} · Mode ${infoUsaha.mode}`,
      raw: r,
    });
  }

  // 3. Master COA (tolerate legacy NormalBal & missing columns)
  const sCoa = getRows('Master COA');
  const coaList: COA[] = STANDARD_COA_LIST.map((c) => ({ ...c, aliases: [...c.aliases] }));
  sCoa.rows.forEach((r, idx) => {
    const kode = strField(r, 'Kode', 'KodeCOA', 'Code');
    const nama = strField(r, 'Nama', 'NamaAkun', 'Name');
    if (!kode && !nama) return;
    const id = strField(r, 'ID') || kode || deterministicId('coa', nama);
    const tipe = validTipe(strField(r, 'Tipe', 'Type'));
    const grup = validGrup(strField(r, 'Grup', 'Group'), tipe);
    const normalBalance = validNormalBalance(
      strField(r, 'NormalBalance', 'NormalBal', 'SaldoNormal'),
      tipe
    );
    const aliasStr = strField(r, 'Aliases', 'Alias');
    const deskripsi = strField(r, 'Deskripsi', 'Keterangan');
    const item: COA = {
      id,
      kode: kode || id,
      nama: nama || kode,
      tipe,
      grup,
      normalBalance,
      aliases: aliasStr
        ? aliasStr.split(/[,;|]/).map((s) => s.trim()).filter(Boolean)
        : [],
      deskripsi,
    };
    const existingIdx = coaList.findIndex((c) => c.kode === item.kode || c.id === item.id);
    if (existingIdx >= 0) {
      coaList[existingIdx] = {
        ...coaList[existingIdx],
        ...item,
        aliases: item.aliases.length > 0 ? item.aliases : coaList[existingIdx].aliases,
      };
    } else {
      coaList.push(item);
    }
    previewRows.push({
      id: `17-coa-${idx}`,
      sheetName: sCoa.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `${item.kode} · ${item.nama}`,
      detail: `${item.tipe} / ${item.grup}`,
      raw: r,
    });
  });

  // 2. Saldo Awal & Rekening
  const sSaldo = getRows('Saldo Awal');
  const rekeningMap = new Map<string, Rekening>();
  (restoredRekeningFromMeta.length > 0 ? restoredRekeningFromMeta : DEFAULT_REKENING_LIST).forEach(
    (rk) => {
      rekeningMap.set(rk.id, { ...rk, saldoAwal: 0 });
    }
  );
  const saldoAwalList: SaldoAwal[] = [];

  sSaldo.rows.forEach((r, idx) => {
    const coaKode = strField(r, 'KodeCOA', 'COAID', 'Kode', 'Akun');
    const coaMatch = coaList.find((c) => c.kode === coaKode || c.id === coaKode);
    const coaId = coaMatch?.id || coaKode || '1101';
    const rekId = strField(r, 'RekeningID', 'Rekening');
    const rekNama = strField(r, 'NamaRekening', 'NamaAkun');
    const rekTipeRaw = strField(r, 'TipeRekening').toUpperCase();
    const nilai = numField(r, 'Nilai', 'SaldoAwal', 'Nominal');
    const ket = strField(r, 'Keterangan');

    if (rekId || ['1101', '1102', '1103'].includes(coaId)) {
      const targetRekId =
        rekId ||
        (coaId === '1102' ? 'rek-bca' : coaId === '1103' ? 'rek-qris' : 'rek-kas');
      const existingRek = rekeningMap.get(targetRekId);
      const tipe =
        rekTipeRaw === 'BANK' || rekTipeRaw === 'EWALLET' || rekTipeRaw === 'KAS'
          ? (rekTipeRaw as Rekening['tipe'])
          : coaId === '1102'
          ? 'BANK'
          : coaId === '1103'
          ? 'EWALLET'
          : 'KAS';
      rekeningMap.set(targetRekId, {
        id: targetRekId,
        nama: rekNama || existingRek?.nama || coaMatch?.nama || targetRekId,
        tipe,
        coaId,
        saldoAwal: nilai,
        urutan: existingRek?.urutan || rekeningMap.size + 1,
        isDefault: existingRek?.isDefault ?? (ket.toLowerCase().includes('default') || targetRekId === 'rek-kas'),
        frekuensiPakai: existingRek?.frekuensiPakai || 5,
      });
    } else if (nilai !== 0) {
      saldoAwalList.push({
        id: strField(r, 'ID') || `sa-${idx + 1}`,
        coaId,
        nilai,
        keterangan: ket,
      });
    }

    previewRows.push({
      id: `17-sa-${idx}`,
      sheetName: sSaldo.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `${rekNama || coaKode}`,
      detail: `Saldo awal Rp ${nilai.toLocaleString('id-ID')}`,
      raw: r,
    });
  });

  const rekeningList = Array.from(rekeningMap.values()).sort((a, b) => a.urutan - b.urutan);
  const resolveRekId = (idOrName: string): string => {
    if (!idOrName) return rekeningList[0]?.id || 'rek-kas';
    const byId = rekeningList.find((r) => r.id === idOrName);
    if (byId) return byId.id;
    const byName = rekeningList.find(
      (r) => r.nama.toLowerCase() === idOrName.toLowerCase()
    );
    if (byName) return byName.id;
    return rekeningList[0]?.id || 'rek-kas';
  };

  // 4. Master Harga Bahan
  const sBahan = getRows('Master Harga Bahan');
  const bahanList: Bahan[] = [];
  sBahan.rows.forEach((r, idx) => {
    const nama = strField(r, 'NamaBahan', 'Nama');
    if (!nama) return;
    const id = strField(r, 'ID') || deterministicId('bhn', nama);
    const satuan = strField(r, 'Satuan', 'Unit') || 'pcs';
    const hargaTerakhir = numField(r, 'HargaTerakhir', 'Harga');
    const stokAwalQty = numField(r, 'StokAwalQty', 'QtyAwal');
    const stokAwalNilai = numField(r, 'StokAwalNilai', 'NilaiAwal');
    bahanList.push({
      id,
      nama,
      satuan,
      hargaTerakhir,
      stokAwalQty,
      stokAwalNilai,
    });
    previewRows.push({
      id: `17-bhn-${idx}`,
      sheetName: sBahan.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: nama,
      detail: `${satuan} · Harga Rp ${hargaTerakhir.toLocaleString('id-ID')}`,
      raw: r,
    });
  });

  const resolveBahanId = (idOrName: string, fallbackName?: string): string => {
    const byId = bahanList.find((b) => b.id === idOrName);
    if (byId) return byId.id;
    const name = fallbackName || idOrName;
    const byName = bahanList.find(
      (b) => b.nama.toLowerCase() === name.toLowerCase()
    );
    if (byName) return byName.id;
    return idOrName || deterministicId('bhn', name);
  };

  // 5. Master Model
  const sModel = getRows('Master Model');
  const modelList: ModelProduk[] = [];
  sModel.rows.forEach((r, idx) => {
    const nama = strField(r, 'NamaModel', 'Nama');
    if (!nama) return;
    const id = strField(r, 'ID') || deterministicId('mod', nama);
    const kategori = strField(r, 'Kategori') || 'Umum';
    modelList.push({ id, nama, kategori, boms: [] });
    previewRows.push({
      id: `17-mod-${idx}`,
      sheetName: sModel.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: nama,
      detail: `Kategori: ${kategori}`,
      raw: r,
    });
  });

  // 6. Master Resep
  const sResep = getRows('Master Resep');
  sResep.rows.forEach((r, idx) => {
    const modIdRaw = strField(r, 'ModelID');
    const modNama = strField(r, 'NamaModel');
    const bhnIdRaw = strField(r, 'BahanID');
    const bhnNama = strField(r, 'NamaBahan');
    const qty = numField(r, 'QtyPerUnit', 'Qty');
    if ((!modIdRaw && !modNama) || (!bhnIdRaw && !bhnNama) || qty <= 0) return;

    let model = modelList.find(
      (m) => m.id === modIdRaw || m.nama.toLowerCase() === modNama.toLowerCase()
    );
    if (!model) {
      model = {
        id: modIdRaw || deterministicId('mod', modNama),
        nama: modNama || modIdRaw,
        kategori: 'Umum',
        boms: [],
      };
      modelList.push(model);
    }
    const bahanId = resolveBahanId(bhnIdRaw, bhnNama);
    if (!model.boms.some((b) => b.bahanId === bahanId)) {
      model.boms.push({ bahanId, qty });
    }
    previewRows.push({
      id: `17-rsp-${idx}`,
      sheetName: sResep.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `${model.nama} <- ${bhnNama || bahanId}`,
      detail: `Qty ${qty}`,
      raw: r,
    });
  });

  const mutasiStok: MutasiStok[] = [];

  // 7. Stok Opname Awal (Bahan Baku Awal)
  const sOpAwal = getRows('Stok Opname Awal');
  sOpAwal.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    allDates.push(tgl);
    const bahanId = resolveBahanId(strField(r, 'BahanID'), strField(r, 'NamaBahan'));
    const qty = numField(r, 'Qty', 'StokAwalQty');
    const nilai = numField(r, 'Nilai', 'StokAwalNilai');
    if (qty <= 0 && nilai <= 0) return;
    mutasiStok.push({
      id: strField(r, 'ID') || `mut-awal-bhn-${idx + 1}`,
      tanggal: tgl,
      timestamp: 1000 + idx,
      itemType: 'BAHAN',
      itemId: bahanId,
      jenis: 'AWAL',
      qty,
      nilai,
      refType: 'STOK_AWAL',
      refId: bahanId,
      keterangan: strField(r, 'Keterangan') || 'Stok awal bahan',
    });
    previewRows.push({
      id: `17-opawal-${idx}`,
      sheetName: sOpAwal.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: strField(r, 'NamaBahan') || bahanId,
      detail: `Stok awal ${qty} · Rp ${nilai.toLocaleString('id-ID')}`,
      raw: r,
    });
  });

  // 8. Stok Awal Produk (dan Master Produk)
  const sPrdAwal = getRows('Stok Awal Produk');
  const produkList: Produk[] = [];
  sPrdAwal.rows.forEach((r, idx) => {
    const sku = strField(r, 'SKU', 'KodeProduk');
    const nama = strField(r, 'NamaProduk', 'Nama');
    if (!sku && !nama) return;
    const id = strField(r, 'ID') || deterministicId('prd', sku || nama);
    const modelNama = strField(r, 'NamaModel');
    const modelIdRaw = strField(r, 'ModelID');
    const model = modelList.find(
      (m) => m.id === modelIdRaw || (modelNama && m.nama.toLowerCase() === modelNama.toLowerCase())
    );
    const stokAwalQty = numField(r, 'StokAwalQty', 'Qty');
    const hppPerUnit = numField(r, 'HPPPerUnit', 'HPP');
    let nilaiTotal = numField(r, 'NilaiTotal', 'Nilai');
    if (nilaiTotal === 0 && stokAwalQty > 0 && hppPerUnit > 0) {
      nilaiTotal = stokAwalQty * hppPerUnit;
    }

    const p: Produk = {
      id,
      sku: sku || `PRD-${String(idx + 1).padStart(3, '0')}`,
      nama: nama || sku,
      modelId: model?.id || modelIdRaw || '',
      kategori: strField(r, 'Kategori') || model?.kategori || 'Umum',
      varian: strField(r, 'Varian') || 'Standar',
      hargaNormal: numField(r, 'HargaNormal', 'Harga'),
      hargaPromo: numField(r, 'HargaPromo') || undefined,
      stokMinimum: numField(r, 'StokMinimum') || 3,
      berat: numField(r, 'BeratGram', 'Berat') || undefined,
      deskripsi: strField(r, 'Deskripsi'),
      galeriIds: [],
      status: strField(r, 'Status') === 'ARSIP' ? 'ARSIP' : 'AKTIF',
      stokAwalQty,
      hppAwal: hppPerUnit,
    };
    produkList.push(p);

    if (stokAwalQty > 0) {
      mutasiStok.push({
        id: `mut-awal-prd-${idx + 1}`,
        tanggal: todayISO(),
        timestamp: 2000 + idx,
        itemType: 'PRODUK',
        itemId: id,
        jenis: 'AWAL',
        qty: stokAwalQty,
        nilai: nilaiTotal,
        refType: 'STOK_AWAL',
        refId: id,
        keterangan: `Stok awal ${p.nama} (${p.varian})`,
      });
    }

    previewRows.push({
      id: `17-prd-${idx}`,
      sheetName: sPrdAwal.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `${p.sku} · ${p.nama}`,
      detail: `Harga Rp ${p.hargaNormal.toLocaleString('id-ID')} · Stok awal ${stokAwalQty}`,
      raw: r,
    });
  });

  // 9. Input Kas
  const sKas = getRows('Input Kas');
  const transaksiList: Transaksi[] = [];
  sKas.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    allDates.push(tgl);
    const nominal = numField(r, 'Nominal', 'Jumlah', 'Nilai');
    if (nominal <= 0) return;
    const coaKodeOrId = strField(r, 'COAID', 'KodeCOA', 'Akun');
    const coaNama = strField(r, 'NamaAkun');
    const coa =
      coaList.find((c) => c.id === coaKodeOrId || c.kode === coaKodeOrId) ||
      coaList.find((c) => coaNama && c.nama.toLowerCase() === coaNama.toLowerCase()) ||
      coaList.find((c) => c.id === '6109')!;
    const rekId = resolveRekId(strField(r, 'RekeningID') || strField(r, 'NamaRekening'));
    const grupRaw = strField(r, 'GrupAkuntansi', 'Grup');
    const jenisRaw = strField(r, 'Jenis').toUpperCase();
    const id = strField(r, 'ID') || `tx-imp-${idx + 1}`;

    transaksiList.push({
      id,
      tanggal: tgl,
      coaId: coa.id,
      rekeningId: rekId,
      nominal,
      catatan: strField(r, 'Catatan', 'Keterangan'),
      grupAkuntansi: grupRaw ? validGrup(grupRaw, coa.tipe) : coa.grup,
      refType: 'TRANSAKSI',
      refId: id,
      jenis: jenisRaw === 'MASUK' ? 'MASUK' : 'KELUAR',
    });

    previewRows.push({
      id: `17-kas-${idx}`,
      sheetName: sKas.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `${coa.nama} · Rp ${nominal.toLocaleString('id-ID')}`,
      detail: `${tgl} · ${strField(r, 'Catatan') || '-'}`,
      raw: r,
    });
  });

  // 10. Input Beli Bahan
  const sBeli = getRows('Input Beli Bahan');
  const beliMap = new Map<string, PembelianBahan & { headerTotalNota: number }>();
  sBeli.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    allDates.push(tgl);
    const pbId = strField(r, 'PembelianID', 'ID') || `pb-imp-${tgl}-${idx + 1}`;
    const rekId = resolveRekId(strField(r, 'RekeningID') || strField(r, 'NamaRekening'));
    const bahanId = resolveBahanId(strField(r, 'BahanID'), strField(r, 'NamaBahan'));
    const qty = numField(r, 'Qty');
    const hargaSatuan = numField(r, 'HargaSatuan', 'Harga');
    const subtotal = numField(r, 'Subtotal') || Math.round(qty * hargaSatuan);
    const totalNota = numField(r, 'TotalNota', 'Total');
    const dibayar = numField(r, 'Dibayar');
    const statusRaw = strField(r, 'StatusBayar').toUpperCase();
    const statusBayar: StatusBayar =
      statusRaw === 'KREDIT' || statusRaw === 'SEBAGIAN' ? (statusRaw as StatusBayar) : 'LUNAS';

    const existing = beliMap.get(pbId) || {
      id: pbId,
      tanggal: tgl,
      rekeningId: rekId,
      pemasok: strField(r, 'Pemasok'),
      items: [],
      total: 0,
      headerTotalNota: 0,
      dibayar: 0,
      statusBayar,
      catatan: strField(r, 'Catatan'),
    };
    existing.items.push({
      bahanId,
      qty,
      satuan: strField(r, 'Satuan') || 'pcs',
      hargaSatuan,
      subtotal,
    });
    existing.total += subtotal;
    if (totalNota > 0 && existing.headerTotalNota === 0) {
      existing.headerTotalNota = totalNota;
    }
    if (dibayar > 0 && existing.dibayar === 0) {
      existing.dibayar = dibayar;
    }
    beliMap.set(pbId, existing);

    previewRows.push({
      id: `17-beli-${idx}`,
      sheetName: sBeli.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `Beli ${strField(r, 'NamaBahan') || bahanId} (${qty})`,
      detail: `${tgl} · Rp ${subtotal.toLocaleString('id-ID')}`,
      raw: r,
    });
  });
  const pembelianBahanList: PembelianBahan[] = Array.from(beliMap.values()).map(
    ({ headerTotalNota, ...pb }) => {
      const finalTotal = headerTotalNota > 0 ? headerTotalNota : pb.total;
      const finalDibayar =
        pb.statusBayar === 'LUNAS' && pb.dibayar === 0 ? finalTotal : pb.dibayar;
      return {
        ...pb,
        total: finalTotal,
        dibayar: finalDibayar,
      };
    }
  );

  // 11. Produksi
  const sProd = getRows('Produksi');
  const produksiList: Produksi[] = [];
  sProd.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    allDates.push(tgl);
    const modIdRaw = strField(r, 'ModelID');
    const modNama = strField(r, 'NamaModel');
    const model = modelList.find(
      (m) => m.id === modIdRaw || (modNama && m.nama.toLowerCase() === modNama.toLowerCase())
    );
    const prdIdRaw = strField(r, 'ProdukID');
    const sku = strField(r, 'SKU');
    const produk = produkList.find((p) => p.id === prdIdRaw || (sku && p.sku === sku));
    const qty = numField(r, 'Qty');
    if (qty <= 0) return;

    const item: Produksi = {
      id: strField(r, 'ID') || `prod-imp-${idx + 1}`,
      tanggal: tgl,
      modelId: model?.id || modIdRaw,
      produkId: produk?.id || prdIdRaw || undefined,
      qty,
      upahProduksi: numField(r, 'UpahProduksi', 'Upah'),
      rekeningUpahId: strField(r, 'RekeningUpahID') || undefined,
      hppTotal: numField(r, 'HPPTotal', 'HPP'),
      catatan: strField(r, 'Catatan'),
    };
    produksiList.push(item);
    previewRows.push({
      id: `17-prod-${idx}`,
      sheetName: sProd.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `Produksi ${model?.nama || item.modelId} (${qty} pcs)`,
      detail: `${tgl} · HPP Rp ${item.hppTotal.toLocaleString('id-ID')}`,
      raw: r,
    });
  });

  // 12. Penyesuaian Stok Bahan
  const sMutBahan = getRows('Penyesuaian Stok Bahan');
  sMutBahan.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    allDates.push(tgl);
    const bahanId = resolveBahanId(strField(r, 'BahanID'), strField(r, 'NamaBahan'));
    const jenisRaw = strField(r, 'Jenis').toUpperCase();
    const jenis: MutasiStok['jenis'] = ['MASUK', 'KELUAR', 'PENYESUAIAN', 'RETUR'].includes(jenisRaw)
      ? (jenisRaw as MutasiStok['jenis'])
      : 'PENYESUAIAN';
    mutasiStok.push({
      id: strField(r, 'ID') || `mut-bhn-${idx + 1}`,
      tanggal: tgl,
      timestamp: numField(r, 'Timestamp') || 3000 + idx,
      itemType: 'BAHAN',
      itemId: bahanId,
      jenis,
      qty: numField(r, 'Qty'),
      nilai: numField(r, 'Nilai'),
      refType: strField(r, 'RefType') || 'PENYESUAIAN',
      refId: strField(r, 'RefID') || '',
      keterangan: strField(r, 'Keterangan'),
    });
    previewRows.push({
      id: `17-mbhn-${idx}`,
      sheetName: sMutBahan.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `${jenis} Bahan: ${strField(r, 'NamaBahan') || bahanId}`,
      detail: `${tgl} · Qty ${numField(r, 'Qty')}`,
      raw: r,
    });
  });

  // 13. Mutasi Stok Produk
  const sMutPrd = getRows('Mutasi Stok Produk');
  sMutPrd.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    allDates.push(tgl);
    const prdIdRaw = strField(r, 'ProdukID');
    const sku = strField(r, 'SKU');
    const produk = produkList.find((p) => p.id === prdIdRaw || (sku && p.sku === sku));
    const produkId = produk?.id || prdIdRaw || deterministicId('prd', sku || strField(r, 'NamaProduk'));
    const jenisRaw = strField(r, 'Jenis').toUpperCase();
    const jenis: MutasiStok['jenis'] = ['MASUK', 'KELUAR', 'PENYESUAIAN', 'RETUR'].includes(jenisRaw)
      ? (jenisRaw as MutasiStok['jenis'])
      : 'PENYESUAIAN';
    mutasiStok.push({
      id: strField(r, 'ID') || `mut-prd-${idx + 1}`,
      tanggal: tgl,
      timestamp: numField(r, 'Timestamp') || 4000 + idx,
      itemType: 'PRODUK',
      itemId: produkId,
      jenis,
      qty: numField(r, 'Qty'),
      nilai: numField(r, 'Nilai'),
      refType: strField(r, 'RefType') || 'MUTASI_PRODUK',
      refId: strField(r, 'RefID') || '',
      keterangan: strField(r, 'Keterangan'),
    });
    previewRows.push({
      id: `17-mprd-${idx}`,
      sheetName: sMutPrd.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `${jenis} Produk: ${sku || produkId}`,
      detail: `${tgl} · Qty ${numField(r, 'Qty')}`,
      raw: r,
    });
  });

  // 15. Data Pelanggan
  const sPel = getRows('Data Pelanggan');
  const pelangganList: Pelanggan[] = [];
  sPel.rows.forEach((r, idx) => {
    const nama = strField(r, 'Nama', 'NamaPelanggan');
    if (!nama) return;
    const id = strField(r, 'ID') || deterministicId('plg', nama);
    pelangganList.push({
      id,
      nama,
      kontak: strField(r, 'Kontak', 'HP'),
      alamat: strField(r, 'Alamat'),
    });
    previewRows.push({
      id: `17-plg-${idx}`,
      sheetName: sPel.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: nama,
      detail: strField(r, 'Kontak') || '-',
      raw: r,
    });
  });

  // 14. Piutang Pelanggan
  const sPiut = getRows('Piutang Pelanggan');
  const piutangList: Piutang[] = [];
  sPiut.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    const plgIdRaw = strField(r, 'PelangganID');
    const plgNama = strField(r, 'NamaPelanggan');
    const plg = pelangganList.find(
      (p) => p.id === plgIdRaw || (plgNama && p.nama.toLowerCase() === plgNama.toLowerCase())
    );
    const nominal = numField(r, 'Nominal');
    if (nominal <= 0) return;
    piutangList.push({
      id: strField(r, 'ID') || `ptg-imp-${idx + 1}`,
      tanggal: tgl,
      pelangganId: plg?.id || plgIdRaw,
      pesananId: strField(r, 'PesananID'),
      nominal,
      dibayar: numField(r, 'Dibayar'),
      status: strField(r, 'Status') === 'LUNAS' ? 'LUNAS' : 'BELUM_LUNAS',
    });
    previewRows.push({
      id: `17-piut-${idx}`,
      sheetName: sPiut.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `Piutang ${plg?.nama || plgNama || plgIdRaw}`,
      detail: `Rp ${nominal.toLocaleString('id-ID')}`,
      raw: r,
    });
  });

  // 16. Riwayat Pesanan
  const sPes = getRows('Riwayat Pesanan');
  const pesMap = new Map<string, Pesanan & { headerTotalNota: number }>();
  sPes.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    allDates.push(tgl);
    const pesId = strField(r, 'PesananID', 'ID') || `pes-imp-${tgl}-${idx + 1}`;
    const plgIdRaw = strField(r, 'PelangganID');
    const plgNama = strField(r, 'NamaPelanggan');
    const plg = pelangganList.find(
      (p) => p.id === plgIdRaw || (plgNama && p.nama.toLowerCase() === plgNama.toLowerCase())
    );
    const sku = strField(r, 'SKU');
    const prdIdRaw = strField(r, 'ProdukID');
    const prd = produkList.find((p) => p.id === prdIdRaw || (sku && p.sku === sku));
    const qty = numField(r, 'Qty');
    const hargaNormal = numField(r, 'HargaNormal', 'Harga');
    const hargaSatuan = numField(r, 'HargaSatuan') || hargaNormal;
    const diskonRaw = numField(r, 'DiskonPersen');
    const diskonPersen = diskonRaw > 0 && diskonRaw <= 1 ? Math.round(diskonRaw * 100) : Math.round(diskonRaw);
    const subtotal = numField(r, 'Subtotal') || Math.round(qty * hargaSatuan);
    const totalNota = numField(r, 'TotalPesanan', 'Total');
    const dibayar = numField(r, 'Dibayar');
    const statusRaw = strField(r, 'StatusBayar').toUpperCase();
    const statusBayar: StatusBayar =
      statusRaw === 'KREDIT' || statusRaw === 'SEBAGIAN' ? (statusRaw as StatusBayar) : 'LUNAS';

    const existing = pesMap.get(pesId) || {
      id: pesId,
      tanggal: tgl,
      pelangganId: plg?.id || plgIdRaw || '',
      items: [],
      total: 0,
      headerTotalNota: 0,
      dibayar: 0,
      metodeBayar: strField(r, 'MetodeBayar') || 'Tunai',
      rekeningId: resolveRekId(strField(r, 'RekeningID') || strField(r, 'MetodeBayar')),
      statusBayar,
      diskon: numField(r, 'DiskonNota'),
      catatan: strField(r, 'Catatan'),
    };
    existing.items.push({
      produkId: prd?.id || prdIdRaw,
      sku: sku || prd?.sku || '',
      namaProduk: strField(r, 'NamaProduk') || prd?.nama || '',
      qty,
      hargaNormal,
      hargaSatuan,
      diskonPersen,
      subtotal,
    });
    existing.total += subtotal;
    if (totalNota > 0 && existing.headerTotalNota === 0) {
      existing.headerTotalNota = totalNota;
    }
    if (dibayar > 0 && existing.dibayar === 0) {
      existing.dibayar = dibayar;
    }
    pesMap.set(pesId, existing);

    previewRows.push({
      id: `17-pes-${idx}`,
      sheetName: sPes.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `Pesanan ${sku || prdIdRaw} (${qty})`,
      detail: `${tgl} · Rp ${subtotal.toLocaleString('id-ID')}`,
      raw: r,
    });
  });
  const pesananList: Pesanan[] = Array.from(pesMap.values()).map(
    ({ headerTotalNota, ...ps }) => {
      const finalTotal =
        headerTotalNota > 0 ? headerTotalNota : Math.max(0, ps.total - (ps.diskon || 0));
      const finalDibayar =
        ps.statusBayar === 'LUNAS' && ps.dibayar === 0 ? finalTotal : ps.dibayar;
      return {
        ...ps,
        total: finalTotal,
        dibayar: finalDibayar,
      };
    }
  );

  // 17. Penyelarasan Kas
  const sPk = getRows('Penyelarasan Kas');
  const pkList: PenyesuaianKas[] = [];
  sPk.rows.forEach((r, idx) => {
    const tgl = normalizeDateISO(getField(r, 'Tanggal')) || todayISO();
    allDates.push(tgl);
    const rekId = resolveRekId(strField(r, 'RekeningID') || strField(r, 'NamaRekening'));
    pkList.push({
      id: strField(r, 'ID') || `pk-imp-${idx + 1}`,
      tanggal: tgl,
      rekeningId: rekId,
      saldoSistem: numField(r, 'SaldoSistem'),
      saldoFisik: numField(r, 'SaldoFisik'),
      selisih: numField(r, 'Selisih'),
      alasan: strField(r, 'Alasan') || 'Penyelarasan kas',
    });
    previewRows.push({
      id: `17-pk-${idx}`,
      sheetName: sPk.name,
      rowNumber: idx + 2,
      status: 'BARU',
      title: `Selaras Kas ${strField(r, 'NamaRekening') || rekId}`,
      detail: `Selisih Rp ${numField(r, 'Selisih').toLocaleString('id-ID')}`,
      raw: r,
    });
  });

  const opnameList: Opname[] = [];

  const restoredSnapshot: AppDatabaseSnapshot = {
    infoUsaha,
    rekening: rekeningList,
    coa: coaList,
    bahan: bahanList,
    model: modelList,
    produk: produkList,
    fotoProduk: currentDb.fotoProduk.filter((f) =>
      produkList.some((p) => p.id === f.produkId)
    ),
    transaksi: transaksiList,
    pembelianBahan: pembelianBahanList,
    produksi: produksiList,
    mutasiStok,
    piutang: piutangList,
    pesanan: pesananList,
    pelanggan: pelangganList,
    saldoAwal: saldoAwalList,
    penyesuaianKas: pkList,
    opname: opnameList,
  };

  return summarizeRows(fileName, 'BACKUP_17', wb.SheetNames, previewRows, allDates, {
    restoredSnapshot,
  });
}
