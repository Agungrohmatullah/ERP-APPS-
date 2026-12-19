import {
  AppDatabaseSnapshot,
  COA,
  GrupCOA,
  ItemType,
  JurnalBaris,
  MutasiStok,
  Rekening,
} from '../types/domain';
import { STANDARD_COA_LIST } from './coaDefaults';

export interface StockCardRow {
  mutasi: MutasiStok;
  qtyMasuk: number;
  qtyKeluar: number;
  saldoBerjalan: number;
}

export interface StockCardSummary {
  rows: StockCardRow[];
  stokAwal: number;
  totalMasuk: number;
  totalKeluar: number;
  saldoAkhir: number;
  nilaiAkhir: number;
}

export interface BalanceSheetSummary {
  asetLancar: { coa: COA; saldo: number }[];
  asetTetap: { coa: COA; saldo: number }[];
  totalAset: number;
  kewajiban: { coa: COA; saldo: number }[];
  totalKewajiban: number;
  ekuitas: { coa: COA; saldo: number }[];
  labaBerjalan: number;
  totalEkuitas: number;
  totalPasiva: number;
  selisih: number;
}

export interface IncomeStatementSummary {
  pendapatan: { coa: COA; nilai: number }[];
  totalPendapatan: number;
  hpp: { coa: COA; nilai: number }[];
  totalHpp: number;
  labaKotor: number;
  bebanOperasional: { coa: COA; nilai: number }[];
  totalBebanOperasional: number;
  bebanMarketing: { coa: COA; nilai: number }[];
  totalBebanMarketing: number;
  bebanLain: { coa: COA; nilai: number }[];
  totalBebanLain: number;
  totalBeban: number;
  labaBersih: number;
}

export interface CashFlowSummary {
  kasAwal: number;
  arusMasukOperasional: number;
  arusKeluarOperasional: number;
  arusKeluarMarketing: number;
  arusKeluarBahan: number;
  arusInvestasiAset: number;
  arusPendanaanModalPrive: number;
  kasAkhir: number;
}

export interface AccountingLedgerResult {
  jurnal: JurnalBaris[];
  totalDebit: number;
  totalKredit: number;
  selisihJurnal: number;
  coaBalances: Record<string, number>;
  rekeningBalances: Record<string, number>;
  bahanStockMap: Record<string, StockCardSummary>;
  produkStockMap: Record<string, StockCardSummary>;
  neraca: BalanceSheetSummary;
  labaRugi: IncomeStatementSummary;
  arusKas: CashFlowSummary;
}

export function resolveCoaByIdOrKode(coas: COA[], idOrKode: string): COA | undefined {
  return (
    coas.find((c) => c.id === idOrKode || c.kode === idOrKode) ||
    STANDARD_COA_LIST.find((c) => c.id === idOrKode || c.kode === idOrKode)
  );
}

export function computeStockCard(
  itemType: ItemType,
  itemId: string,
  mutasiList: MutasiStok[]
): StockCardSummary {
  const filtered = mutasiList
    .filter((m) => m.itemType === itemType && m.itemId === itemId)
    .slice()
    .sort((a, b) => {
      if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? -1 : 1;
      if (a.jenis === 'AWAL' && b.jenis !== 'AWAL') return -1;
      if (a.jenis !== 'AWAL' && b.jenis === 'AWAL') return 1;
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      return a.id < b.id ? -1 : 1;
    });

  let running = 0;
  let runningNilai = 0;
  let stokAwal = 0;
  let totalMasuk = 0;
  let totalKeluar = 0;

  const rows: StockCardRow[] = filtered.map((m) => {
    let qtyMasuk = 0;
    let qtyKeluar = 0;
    let deltaNilai = 0;

    if (m.jenis === 'AWAL') {
      qtyMasuk = Math.max(0, m.qty);
      stokAwal += qtyMasuk;
      running += qtyMasuk;
      deltaNilai = Math.abs(m.nilai);
    } else if (m.jenis === 'MASUK' || m.jenis === 'RETUR') {
      qtyMasuk = Math.max(0, m.qty);
      totalMasuk += qtyMasuk;
      running += qtyMasuk;
      deltaNilai = Math.abs(m.nilai);
    } else if (m.jenis === 'KELUAR') {
      qtyKeluar = Math.max(0, m.qty);
      totalKeluar += qtyKeluar;
      running -= qtyKeluar;
      deltaNilai = -Math.abs(m.nilai);
    } else {
      // PENYESUAIAN
      if (m.qty >= 0) {
        qtyMasuk = m.qty;
        totalMasuk += qtyMasuk;
        running += qtyMasuk;
        deltaNilai = Math.abs(m.nilai);
      } else {
        qtyKeluar = Math.abs(m.qty);
        totalKeluar += qtyKeluar;
        running -= qtyKeluar;
        deltaNilai = -Math.abs(m.nilai);
      }
    }

    runningNilai += deltaNilai;
    return {
      mutasi: { ...m, saldoBerjalan: running },
      qtyMasuk,
      qtyKeluar,
      saldoBerjalan: running,
    };
  });

  return {
    rows,
    stokAwal,
    totalMasuk,
    totalKeluar,
    saldoAkhir: running,
    nilaiAkhir: Math.max(0, runningNilai),
  };
}

export function buildAccountingLedger(
  snapshot: AppDatabaseSnapshot,
  dateFilter?: { startDate?: string; endDate?: string }
): AccountingLedgerResult {
  const coas = snapshot.coa.length > 0 ? snapshot.coa : STANDARD_COA_LIST;
  const jurnal: JurnalBaris[] = [];
  const rekeningBalances: Record<string, number> = {};

  const rekMap = new Map<string, Rekening>();
  snapshot.rekening.forEach((r) => {
    rekMap.set(r.id, r);
    rekeningBalances[r.id] = 0;
  });

  const defaultRek =
    snapshot.rekening.find((r) => r.isDefault) || snapshot.rekening[0];

  const pushPair = (
    jurnalId: string,
    tanggal: string,
    debitCoaId: string,
    kreditCoaId: string,
    nominal: number,
    keterangan: string,
    refType: string,
    refId: string
  ) => {
    const amount = Math.round(nominal);
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (dateFilter?.endDate && tanggal > dateFilter.endDate) return;
    jurnal.push(
      {
        id: `${jurnalId}-D`,
        jurnalId,
        tanggal,
        coaId: debitCoaId,
        debit: amount,
        kredit: 0,
        keterangan,
        refType,
        refId,
      },
      {
        id: `${jurnalId}-K`,
        jurnalId,
        tanggal,
        coaId: kreditCoaId,
        debit: 0,
        kredit: amount,
        keterangan,
        refType,
        refId,
      }
    );
  };

  const awalDate = '1970-01-01';

  // 1. Saldo Awal Rekening
  snapshot.rekening.forEach((rek) => {
    if (rek.saldoAwal > 0) {
      rekeningBalances[rek.id] = (rekeningBalances[rek.id] || 0) + rek.saldoAwal;
      pushPair(
        `sa-rek-${rek.id}`,
        awalDate,
        rek.coaId || '1101',
        '3101',
        rek.saldoAwal,
        `Saldo awal ${rek.nama}`,
        'SALDO_AWAL_REKENING',
        rek.id
      );
    }
  });

  // 2. Saldo Awal COA lainnya (kecuali 3101 Modal Pemilik penyeimbang, 1301/1302 yang berasal dari mutasi awal, dan rekening yg sudah dihitung)
  snapshot.saldoAwal.forEach((sa) => {
    if (!sa.nilai || sa.nilai === 0) return;
    if (sa.coaId === '3101') return;
    if (sa.rekeningId && rekMap.has(sa.rekeningId)) return;
    const coa = resolveCoaByIdOrKode(coas, sa.coaId);
    if (!coa) return;
    // Skip 1301 / 1302 if stock opening mutations exist for them to avoid double counting
    const hasBahanAwal = snapshot.mutasiStok.some(
      (m) => m.itemType === 'BAHAN' && m.jenis === 'AWAL'
    );
    const hasProdukAwal = snapshot.mutasiStok.some(
      (m) => m.itemType === 'PRODUK' && m.jenis === 'AWAL'
    );
    if (sa.coaId === '1301' && hasBahanAwal) return;
    if (sa.coaId === '1302' && hasProdukAwal) return;

    if (coa.normalBalance === 'DEBIT') {
      pushPair(
        `sa-coa-${sa.id}`,
        awalDate,
        coa.id,
        '3101',
        Math.abs(sa.nilai),
        sa.keterangan || `Saldo awal ${coa.nama}`,
        'SALDO_AWAL_COA',
        sa.id
      );
    } else {
      pushPair(
        `sa-coa-${sa.id}`,
        awalDate,
        '3101',
        coa.id,
        Math.abs(sa.nilai),
        sa.keterangan || `Saldo awal ${coa.nama}`,
        'SALDO_AWAL_COA',
        sa.id
      );
    }
  });

  // 3. Stok Awal Bahan & Produk dari MutasiStok jenis AWAL
  snapshot.mutasiStok
    .filter((m) => m.jenis === 'AWAL')
    .forEach((m) => {
      const targetCoa = m.itemType === 'BAHAN' ? '1301' : '1302';
      pushPair(
        `sa-stok-${m.id}`,
        m.tanggal || awalDate,
        targetCoa,
        '3101',
        m.nilai,
        m.keterangan || `Stok awal ${m.itemType.toLowerCase()}`,
        'STOK_AWAL',
        m.id
      );
    });

  // 4. Transaksi Kas (InputKas)
  snapshot.transaksi.forEach((tx) => {
    const rek = rekMap.get(tx.rekeningId) || defaultRek;
    const rekCoa = rek?.coaId || '1101';
    const targetCoa = resolveCoaByIdOrKode(coas, tx.coaId);
    const isMasuk =
      tx.jenis === 'MASUK' ||
      targetCoa?.tipe === 'PENDAPATAN' ||
      tx.coaId === '3101' ||
      tx.coaId === '1201';

    if (isMasuk) {
      if (rek) {
        rekeningBalances[rek.id] = (rekeningBalances[rek.id] || 0) + tx.nominal;
      }
      pushPair(
        `tx-${tx.id}`,
        tx.tanggal,
        rekCoa,
        tx.coaId,
        tx.nominal,
        tx.catatan || targetCoa?.nama || 'Pemasukan kas',
        tx.refType || 'TRANSAKSI',
        tx.refId || tx.id
      );
    } else {
      if (rek) {
        rekeningBalances[rek.id] = (rekeningBalances[rek.id] || 0) - tx.nominal;
      }
      pushPair(
        `tx-${tx.id}`,
        tx.tanggal,
        tx.coaId,
        rekCoa,
        tx.nominal,
        tx.catatan || targetCoa?.nama || 'Pengeluaran kas',
        tx.refType || 'TRANSAKSI',
        tx.refId || tx.id
      );
    }
  });

  // 5. Pembelian Bahan
  snapshot.pembelianBahan.forEach((pb) => {
    const rek = rekMap.get(pb.rekeningId) || defaultRek;
    const rekCoa = rek?.coaId || '1101';
    const dibayar = Math.min(pb.total, Math.max(0, pb.dibayar));
    const utang = Math.max(0, pb.total - dibayar);

    if (dibayar > 0) {
      if (rek) {
        rekeningBalances[rek.id] = (rekeningBalances[rek.id] || 0) - dibayar;
      }
      pushPair(
        `pb-bayar-${pb.id}`,
        pb.tanggal,
        '1301',
        rekCoa,
        dibayar,
        `Beli bahan (${pb.items.length} item)`,
        'PEMBELIAN_BAHAN',
        pb.id
      );
    }
    if (utang > 0) {
      pushPair(
        `pb-utang-${pb.id}`,
        pb.tanggal,
        '1301',
        '2101',
        utang,
        `Utang beli bahan (${pb.pemasok || 'Pemasok'})`,
        'PEMBELIAN_BAHAN',
        pb.id
      );
    }
  });

  // 6. Produksi (BOM konsumsi bahan + upah)
  snapshot.produksi.forEach((prod) => {
    const upah = Math.max(0, prod.upahProduksi || 0);
    const hppBahan = Math.max(0, prod.hppTotal - upah);
    if (hppBahan > 0) {
      pushPair(
        `prod-bahan-${prod.id}`,
        prod.tanggal,
        '1302',
        '1301',
        hppBahan,
        `Produksi ${prod.qty} pcs (bahan baku)`,
        'PRODUKSI',
        prod.id
      );
    }
    if (upah > 0) {
      const rekUpah = prod.rekeningUpahId ? rekMap.get(prod.rekeningUpahId) : undefined;
      if (rekUpah) {
        rekeningBalances[rekUpah.id] = (rekeningBalances[rekUpah.id] || 0) - upah;
        pushPair(
          `prod-upah-${prod.id}`,
          prod.tanggal,
          '1302',
          rekUpah.coaId || '1101',
          upah,
          `Upah produksi ${prod.qty} pcs`,
          'PRODUKSI',
          prod.id
        );
      } else {
        pushPair(
          `prod-upah-${prod.id}`,
          prod.tanggal,
          '1302',
          '2101',
          upah,
          `Utang upah produksi ${prod.qty} pcs`,
          'PRODUKSI',
          prod.id
        );
      }
    }
  });

  // 7. Pesanan / Penjualan & HPP Penjualan
  const produkMap = new Map(snapshot.produk.map((p) => [p.id, p]));
  const modelCostMap = new Map<string, number>();
  const bahanMap = new Map(snapshot.bahan.map((b) => [b.id, b]));
  snapshot.model.forEach((m) => {
    const bomCost = m.boms.reduce((acc, bi) => {
      const b = bahanMap.get(bi.bahanId);
      return acc + bi.qty * (b?.hargaTerakhir || 0);
    }, 0);
    modelCostMap.set(m.id, bomCost);
  });

  snapshot.pesanan.forEach((pes) => {
    const rek = pes.rekeningId ? rekMap.get(pes.rekeningId) : defaultRek;
    const rekCoa = rek?.coaId || '1101';
    const dibayar = Math.min(pes.total, Math.max(0, pes.dibayar));
    const piutang = Math.max(0, pes.total - dibayar);

    if (dibayar > 0) {
      if (rek) {
        rekeningBalances[rek.id] = (rekeningBalances[rek.id] || 0) + dibayar;
      }
      pushPair(
        `pes-tunai-${pes.id}`,
        pes.tanggal,
        rekCoa,
        '4101',
        dibayar,
        `Penjualan (${pes.items.length} item)`,
        'PESANAN',
        pes.id
      );
    }
    if (piutang > 0) {
      pushPair(
        `pes-piutang-${pes.id}`,
        pes.tanggal,
        '1201',
        '4101',
        piutang,
        `Penjualan kredit / piutang`,
        'PESANAN',
        pes.id
      );
    }

    // HPP barang terjual
    const hppPesanan = pes.items.reduce((sum, item) => {
      const p = produkMap.get(item.produkId);
      const unitHpp =
        p?.hppAwal && p.hppAwal > 0
          ? p.hppAwal
          : p?.modelId && modelCostMap.get(p.modelId)
          ? modelCostMap.get(p.modelId)!
          : Math.round(item.hargaNormal * 0.55);
      return sum + unitHpp * item.qty;
    }, 0);

    if (hppPesanan > 0) {
      pushPair(
        `pes-hpp-${pes.id}`,
        pes.tanggal,
        '5101',
        '1302',
        hppPesanan,
        `HPP penjualan`,
        'PESANAN_HPP',
        pes.id
      );
    }
  });

  // 8. Mutasi Stok Manual (selain AWAL, PEMBELIAN_BAHAN, PRODUKSI, PESANAN, OPNAME)
  snapshot.mutasiStok.forEach((m) => {
    if (
      m.jenis === 'AWAL' ||
      m.refType === 'PEMBELIAN_BAHAN' ||
      m.refType === 'PRODUKSI' ||
      m.refType === 'PESANAN' ||
      m.refType === 'OPNAME'
    ) {
      return;
    }
    const stokCoa = m.itemType === 'BAHAN' ? '1301' : '1302';
    const nilai = Math.abs(m.nilai || 0);
    if (nilai <= 0) return;

    if (
      m.jenis === 'MASUK' ||
      m.jenis === 'RETUR' ||
      (m.jenis === 'PENYESUAIAN' && m.qty > 0)
    ) {
      pushPair(
        `mut-${m.id}`,
        m.tanggal,
        stokCoa,
        '4201',
        nilai,
        m.keterangan || `Mutasi masuk ${m.itemType.toLowerCase()}`,
        'MUTASI_STOK',
        m.id
      );
    } else {
      pushPair(
        `mut-${m.id}`,
        m.tanggal,
        '5101',
        stokCoa,
        nilai,
        m.keterangan || `Mutasi keluar ${m.itemType.toLowerCase()}`,
        'MUTASI_STOK',
        m.id
      );
    }
  });

  // 9. Opname (penyesuaian stok fisik vs sistem)
  snapshot.opname.forEach((op) => {
    const nilai = Math.abs(op.nilaiSelisih || 0);
    if (nilai <= 0 || op.selisih === 0) return;
    const stokCoa = op.itemType === 'BAHAN' ? '1301' : '1302';
    if (op.selisih > 0) {
      pushPair(
        `opn-${op.id}`,
        op.tanggal,
        stokCoa,
        '4201',
        nilai,
        `Selisih lebih opname: ${op.alasan}`,
        'OPNAME',
        op.id
      );
    } else {
      pushPair(
        `opn-${op.id}`,
        op.tanggal,
        '6109',
        stokCoa,
        nilai,
        `Selisih kurang opname: ${op.alasan}`,
        'OPNAME',
        op.id
      );
    }
  });

  // 10. Penyelarasan Kas
  snapshot.penyesuaianKas.forEach((pk) => {
    if (pk.selisih === 0) return;
    const rek = rekMap.get(pk.rekeningId) || defaultRek;
    const rekCoa = rek?.coaId || '1101';
    const nominal = Math.abs(pk.selisih);
    if (rek) {
      rekeningBalances[rek.id] = (rekeningBalances[rek.id] || 0) + pk.selisih;
    }
    if (pk.selisih > 0) {
      pushPair(
        `pk-${pk.id}`,
        pk.tanggal,
        rekCoa,
        '4201',
        nominal,
        `Penyelarasan kas (+): ${pk.alasan}`,
        'PENYESUAIAN_KAS',
        pk.id
      );
    } else {
      pushPair(
        `pk-${pk.id}`,
        pk.tanggal,
        '6109',
        rekCoa,
        nominal,
        `Penyelarasan kas (-): ${pk.alasan}`,
        'PENYESUAIAN_KAS',
        pk.id
      );
    }
  });

  // Hitung saldo setiap COA
  const coaDebit: Record<string, number> = {};
  const coaKredit: Record<string, number> = {};
  const coaDebitPeriod: Record<string, number> = {};
  const coaKreditPeriod: Record<string, number> = {};

  let totalDebit = 0;
  let totalKredit = 0;

  jurnal.forEach((j) => {
    totalDebit += j.debit;
    totalKredit += j.kredit;
    coaDebit[j.coaId] = (coaDebit[j.coaId] || 0) + j.debit;
    coaKredit[j.coaId] = (coaKredit[j.coaId] || 0) + j.kredit;

    const inPeriod =
      (!dateFilter?.startDate || j.tanggal >= dateFilter.startDate || j.tanggal === awalDate) &&
      (!dateFilter?.endDate || j.tanggal <= dateFilter.endDate);
    if (inPeriod && j.tanggal !== awalDate) {
      coaDebitPeriod[j.coaId] = (coaDebitPeriod[j.coaId] || 0) + j.debit;
      coaKreditPeriod[j.coaId] = (coaKreditPeriod[j.coaId] || 0) + j.kredit;
    }
  });

  const coaBalances: Record<string, number> = {};
  coas.forEach((c) => {
    const d = coaDebit[c.id] || 0;
    const k = coaKredit[c.id] || 0;
    coaBalances[c.id] = c.normalBalance === 'DEBIT' ? d - k : k - d;
  });

  // Laba Rugi (menggunakan filter tanggal jika ada, atau semua periode non-awal)
  const usePeriod = Boolean(dateFilter?.startDate || dateFilter?.endDate);
  const getPlAmount = (c: COA) => {
    const d = usePeriod ? coaDebitPeriod[c.id] || 0 : coaDebit[c.id] || 0;
    const k = usePeriod ? coaKreditPeriod[c.id] || 0 : coaKredit[c.id] || 0;
    return c.normalBalance === 'KREDIT' ? k - d : d - k;
  };

  const pendapatan = coas
    .filter((c) => c.tipe === 'PENDAPATAN')
    .map((coa) => ({ coa, nilai: getPlAmount(coa) }))
    .filter((x) => x.nilai !== 0);
  const totalPendapatan = pendapatan.reduce((s, x) => s + x.nilai, 0);

  const hpp = coas
    .filter((c) => c.tipe === 'HPP')
    .map((coa) => ({ coa, nilai: getPlAmount(coa) }))
    .filter((x) => x.nilai !== 0);
  const totalHpp = hpp.reduce((s, x) => s + x.nilai, 0);
  const labaKotor = totalPendapatan - totalHpp;

  const bebanOperasional = coas
    .filter((c) => c.tipe === 'BEBAN' && c.grup === 'OPERASIONAL_OVERHEAD')
    .map((coa) => ({ coa, nilai: getPlAmount(coa) }))
    .filter((x) => x.nilai !== 0);
  const totalBebanOperasional = bebanOperasional.reduce((s, x) => s + x.nilai, 0);

  const bebanMarketing = coas
    .filter((c) => c.tipe === 'BEBAN' && c.grup === 'MARKETING')
    .map((coa) => ({ coa, nilai: getPlAmount(coa) }))
    .filter((x) => x.nilai !== 0);
  const totalBebanMarketing = bebanMarketing.reduce((s, x) => s + x.nilai, 0);

  const bebanLain = coas
    .filter(
      (c) =>
        c.tipe === 'BEBAN' &&
        c.grup !== 'OPERASIONAL_OVERHEAD' &&
        c.grup !== 'MARKETING'
    )
    .map((coa) => ({ coa, nilai: getPlAmount(coa) }))
    .filter((x) => x.nilai !== 0);
  const totalBebanLain = bebanLain.reduce((s, x) => s + x.nilai, 0);

  const totalBeban = totalBebanOperasional + totalBebanMarketing + totalBebanLain;
  const labaBersih = labaKotor - totalBeban;

  // Untuk Neraca selalu kumulatif (labaBerjalan kumulatif agar Neraca = 0)
  const kumulatifPendapatan = coas
    .filter((c) => c.tipe === 'PENDAPATAN')
    .reduce((s, c) => s + ((coaKredit[c.id] || 0) - (coaDebit[c.id] || 0)), 0);
  const kumulatifHpp = coas
    .filter((c) => c.tipe === 'HPP')
    .reduce((s, c) => s + ((coaDebit[c.id] || 0) - (coaKredit[c.id] || 0)), 0);
  const kumulatifBeban = coas
    .filter((c) => c.tipe === 'BEBAN')
    .reduce((s, c) => s + ((coaDebit[c.id] || 0) - (coaKredit[c.id] || 0)), 0);
  const labaBerjalanKumulatif = kumulatifPendapatan - kumulatifHpp - kumulatifBeban;

  const asetLancar = coas
    .filter((c) => c.tipe === 'ASET' && c.grup !== 'ASET_TETAP')
    .map((coa) => ({ coa, saldo: coaBalances[coa.id] || 0 }))
    .filter((x) => x.saldo !== 0);
  const asetTetap = coas
    .filter((c) => c.tipe === 'ASET' && c.grup === 'ASET_TETAP')
    .map((coa) => ({ coa, saldo: coaBalances[coa.id] || 0 }))
    .filter((x) => x.saldo !== 0);
  const totalAset =
    asetLancar.reduce((s, x) => s + x.saldo, 0) +
    asetTetap.reduce((s, x) => s + x.saldo, 0);

  const kewajiban = coas
    .filter((c) => c.tipe === 'KEWAJIBAN')
    .map((coa) => ({ coa, saldo: coaBalances[coa.id] || 0 }))
    .filter((x) => x.saldo !== 0);
  const totalKewajiban = kewajiban.reduce((s, x) => s + x.saldo, 0);

  const ekuitas = coas
    .filter((c) => c.tipe === 'EKUITAS')
    .map((coa) => ({
      coa,
      saldo:
        coa.normalBalance === 'DEBIT'
          ? -(coaBalances[coa.id] || 0) // Prive mengurangi ekuitas
          : coaBalances[coa.id] || 0,
    }))
    .filter((x) => x.saldo !== 0);
  const totalEkuitas =
    ekuitas.reduce((s, x) => s + x.saldo, 0) + labaBerjalanKumulatif;

  const totalPasiva = totalKewajiban + totalEkuitas;
  const selisihNeraca = totalAset - totalPasiva;

  // Kartu stok semua bahan & produk
  const bahanStockMap: Record<string, StockCardSummary> = {};
  snapshot.bahan.forEach((b) => {
    bahanStockMap[b.id] = computeStockCard('BAHAN', b.id, snapshot.mutasiStok);
  });
  const produkStockMap: Record<string, StockCardSummary> = {};
  snapshot.produk.forEach((p) => {
    produkStockMap[p.id] = computeStockCard('PRODUK', p.id, snapshot.mutasiStok);
  });

  // Arus Kas ringkas
  const kasAwal = snapshot.rekening.reduce((s, r) => s + (r.saldoAwal || 0), 0);
  const kasAkhir = Object.values(rekeningBalances).reduce((s, v) => s + v, 0);

  const arusMasukOperasional =
    snapshot.pesanan.reduce((s, p) => s + (p.dibayar || 0), 0) +
    snapshot.transaksi
      .filter((t) => t.jenis === 'MASUK' || t.coaId === '4101' || t.coaId === '4201' || t.coaId === '1201')
      .reduce((s, t) => s + t.nominal, 0);

  const arusKeluarMarketing = snapshot.transaksi
    .filter((t) => t.grupAkuntansi === 'MARKETING' && t.jenis !== 'MASUK')
    .reduce((s, t) => s + t.nominal, 0);

  const arusKeluarOperasional = snapshot.transaksi
    .filter(
      (t) =>
        t.grupAkuntansi === 'OPERASIONAL_OVERHEAD' && t.jenis !== 'MASUK'
    )
    .reduce((s, t) => s + t.nominal, 0);

  const arusKeluarBahan =
    snapshot.pembelianBahan.reduce((s, pb) => s + (pb.dibayar || 0), 0) +
    snapshot.produksi.reduce(
      (s, p) => s + (p.rekeningUpahId ? p.upahProduksi || 0 : 0),
      0
    );

  const arusInvestasiAset = snapshot.transaksi
    .filter((t) => t.grupAkuntansi === 'ASET_TETAP' && t.jenis !== 'MASUK')
    .reduce((s, t) => s + t.nominal, 0);

  const arusPendanaanModalPrive = snapshot.transaksi
    .filter(
      (t) => t.grupAkuntansi === 'PRIVE' || t.grupAkuntansi === 'EKUITAS'
    )
    .reduce(
      (s, t) =>
        s + (t.coaId === '3101' || t.jenis === 'MASUK' ? t.nominal : -t.nominal),
      0
    );

  return {
    jurnal,
    totalDebit,
    totalKredit,
    selisihJurnal: totalDebit - totalKredit,
    coaBalances,
    rekeningBalances,
    bahanStockMap,
    produkStockMap,
    neraca: {
      asetLancar,
      asetTetap,
      totalAset,
      kewajiban,
      totalKewajiban,
      ekuitas,
      labaBerjalan: labaBerjalanKumulatif,
      totalEkuitas,
      totalPasiva,
      selisih: selisihNeraca,
    },
    labaRugi: {
      pendapatan,
      totalPendapatan,
      hpp,
      totalHpp,
      labaKotor,
      bebanOperasional,
      totalBebanOperasional,
      bebanMarketing,
      totalBebanMarketing,
      bebanLain,
      totalBebanLain,
      totalBeban,
      labaBersih,
    },
    arusKas: {
      kasAwal,
      arusMasukOperasional,
      arusKeluarOperasional,
      arusKeluarMarketing,
      arusKeluarBahan,
      arusInvestasiAset,
      arusPendanaanModalPrive,
      kasAkhir,
    },
  };
}

export function getGrupLabel(grup: GrupCOA, mode: 'SEDERHANA' | 'LENGKAP'): string {
  if (mode === 'LENGKAP') return grup;
  switch (grup) {
    case 'OPERASIONAL_OVERHEAD':
      return 'Operasional & Overhead';
    case 'MARKETING':
      return 'Biaya Marketing';
    case 'HPP_BAHAN':
      return 'Bahan Baku / HPP';
    case 'HPP_TENAGA_KERJA':
      return 'Upah Produksi';
    case 'ASET_TETAP':
      return 'Peralatan & Mesin';
    case 'PRIVE':
      return 'Ambil Pribadi Pemilik';
    case 'PEMBAYARAN_UTANG_PIUTANG':
      return 'Bayar Utang / Terima Piutang';
    default:
      return grup.replace(/_/g, ' ');
  }
}
