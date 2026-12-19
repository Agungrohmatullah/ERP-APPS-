/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { AppProvider, useApp } from './app/AppContext';
import { GoogleAuthProvider } from './auth/GoogleAuthProvider';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { BeliBahan } from './pages/BeliBahan';
import { Dashboard } from './pages/Dashboard';
import { LaporanPage } from './pages/Laporan';
import { MasterBahan } from './pages/MasterBahan';
import { MasterCOA } from './pages/MasterCOA';
import { MasterModelBOM } from './pages/MasterModelBOM';
import { MasterProduk } from './pages/MasterProduk';
import { MutasiProduk } from './pages/MutasiProduk';
import { OpnamePage } from './pages/Opname';
import { PanduanPencatatan } from './pages/PanduanPencatatan';
import { PengaturanPage } from './pages/Pengaturan';
import { PengeluaranCepat } from './pages/PengeluaranCepat';
import { PenyelarasanKas } from './pages/PenyelarasanKas';
import { PiutangPesanan } from './pages/PiutangPesanan';
import { ProduksiPage } from './pages/Produksi';
import { RekeningSaya } from './pages/RekeningSaya';
import { SaldoAwal } from './pages/SaldoAwal';
import { SetupWizard } from './pages/SetupWizard';
import { UploadExcel } from './pages/UploadExcel';

const AppContent: React.FC = () => {
  const { route, loading } = useApp();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-teal-700 text-white font-display font-bold flex items-center justify-center mx-auto text-lg">
            K
          </div>
          <div className="text-sm font-semibold text-slate-700">Memuat KanvasBuku...</div>
        </div>
      </div>
    );
  }

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <Dashboard />;
      case 'pengeluaran-cepat':
        return <PengeluaranCepat />;
      case 'panduan-pencatatan':
        return <PanduanPencatatan />;
      case 'master-bahan':
        return <MasterBahan />;
      case 'master-coa':
        return <MasterCOA />;
      case 'master-model':
        return <MasterModelBOM />;
      case 'master-produk':
        return <MasterProduk />;
      case 'upload-excel':
        return <UploadExcel />;
      case 'saldo-awal':
        return <SaldoAwal />;
      case 'beli-bahan':
        return <BeliBahan />;
      case 'produksi':
        return <ProduksiPage />;
      case 'mutasi-produk':
        return <MutasiProduk />;
      case 'opname':
        return <OpnamePage />;
      case 'piutang-pesanan':
        return <PiutangPesanan />;
      case 'penyelarasan-kas':
        return <PenyelarasanKas />;
      case 'laporan':
        return <LaporanPage />;
      case 'rekening-saya':
        return <RekeningSaya />;
      case 'setup-wizard':
        return <SetupWizard />;
      case 'pengaturan':
        return <PengaturanPage />;
      default:
        return <Dashboard />;
    }
  };

  return <Layout>{renderPage()}</Layout>;
};

export default function App() {
  return (
    <GoogleAuthProvider>
      <AuthGate>
        <AppProvider>
          <AppContent />
        </AppProvider>
      </AuthGate>
    </GoogleAuthProvider>
  );
}
