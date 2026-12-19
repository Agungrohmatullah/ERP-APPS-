import React, { useState } from 'react';
import {
  LayoutDashboard,
  Zap,
  BookOpen,
  Boxes,
  ListTree,
  Layers,
  ShoppingBag,
  FileSpreadsheet,
  Wallet,
  ShoppingCart,
  Factory,
  ArrowLeftRight,
  ClipboardCheck,
  Receipt,
  Scale,
  BarChart3,
  Landmark,
  Settings,
  Wand2,
  Download,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Info,
  LogOut,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { useAuth } from '../auth/useAuth';
import { PageRoute } from '../types/domain';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import { SyncBadge } from './SyncBadge';

interface NavItem {
  id: PageRoute;
  label: string;
  icon: React.FC<{ className?: string }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Utama',
    items: [
      { id: 'dashboard', label: 'Dasbor Usaha', icon: LayoutDashboard },
      { id: 'pengeluaran-cepat', label: 'Pengeluaran Cepat', icon: Zap },
      { id: 'panduan-pencatatan', label: 'Panduan Pencatatan', icon: BookOpen },
    ],
  },
  {
    title: 'Transaksi & Stok',
    items: [
      { id: 'beli-bahan', label: 'Beli Bahan (1 Struk)', icon: ShoppingCart },
      { id: 'produksi', label: 'Produksi (BOM)', icon: Factory },
      { id: 'piutang-pesanan', label: 'Penjualan & Piutang', icon: Receipt },
      { id: 'mutasi-produk', label: 'Mutasi Stok Produk', icon: ArrowLeftRight },
      { id: 'opname', label: 'Stok Opname', icon: ClipboardCheck },
      { id: 'penyelarasan-kas', label: 'Penyelarasan Kas', icon: Scale },
    ],
  },
  {
    title: 'Data Utama',
    items: [
      { id: 'master-produk', label: 'Produk Jadi & SKU', icon: ShoppingBag },
      { id: 'master-model', label: 'Model & Resep BOM', icon: Layers },
      { id: 'master-bahan', label: 'Master Bahan Baku', icon: Boxes },
      { id: 'master-coa', label: 'Kategori / Akun COA', icon: ListTree },
      { id: 'rekening-saya', label: 'Rekening Saya', icon: Landmark },
      { id: 'saldo-awal', label: 'Saldo Awal', icon: Wallet },
    ],
  },
  {
    title: 'Laporan & Excel',
    items: [
      { id: 'laporan', label: 'Laporan Keuangan & Stok', icon: BarChart3 },
      { id: 'upload-excel', label: 'Upload & Templat Excel', icon: FileSpreadsheet },
      { id: 'setup-wizard', label: 'Panduan Setup', icon: Wand2 },
      { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
    ],
  },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    snapshot,
    route,
    setRoute,
    toggleMode,
    exportBackupNow,
    toast,
    syncStatus,
    triggerSync,
  } = useApp();
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = (r: PageRoute) => {
    setRoute(r);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-4 py-4 border-b border-slate-200 flex items-center gap-3">
        {snapshot.infoUsaha.logoDataUrl ? (
          <img
            src={snapshot.infoUsaha.logoDataUrl}
            alt={snapshot.infoUsaha.nama}
            className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
          />
        ) : (
          <div className="w-9 h-9 rounded-xl bg-teal-700 text-white font-display font-bold flex items-center justify-center text-base shrink-0">
            K
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="font-display font-bold text-sm text-slate-900 truncate">
            KanvasBuku
          </div>
          <div className="text-xs text-slate-500 truncate">{snapshot.infoUsaha.nama}</div>
        </div>
      </div>

      {/* Mode Switch & Global Backup */}
      <div className="px-3 py-3 border-b border-slate-200 space-y-2">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
          <button
            type="button"
            onClick={() => snapshot.infoUsaha.mode !== 'SEDERHANA' && toggleMode()}
            className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              snapshot.infoUsaha.mode === 'SEDERHANA'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sederhana
          </button>
          <button
            type="button"
            onClick={() => snapshot.infoUsaha.mode !== 'LENGKAP' && toggleMode()}
            className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              snapshot.infoUsaha.mode === 'LENGKAP'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lengkap / Akuntan
          </button>
        </div>

        <button
          type="button"
          onClick={() => void exportBackupNow()}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Cadangkan Semua Data (.xlsx)</span>
        </button>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <SyncBadge status={syncStatus} onSync={() => void triggerSync()} />
        </div>

        <PWAInstallButton />
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {NAV_GROUPS.map((grp) => (
          <div key={grp.title}>
            <div className="px-2.5 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
              {grp.title}
            </div>
            <div className="space-y-0.5">
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] transition-colors text-left ${
                      active
                        ? 'bg-teal-50 text-teal-800 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-teal-700' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account & Logout Footer */}
      {user && (
        <div className="px-3 py-3 border-t border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-slate-800 truncate">
              {user.name || user.email || 'Akun Google'}
            </div>
            {user.email && (
              <div className="text-[10px] text-slate-500 truncate">{user.email}</div>
            )}
          </div>
          <button
            type="button"
            onClick={logout}
            title="Keluar dari akun Google"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:text-red-700 hover:border-red-200 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Top Header (compact <= 56px) */}
      <header className="no-print lg:hidden fixed top-0 left-0 right-0 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 z-30 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Buka menu"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display font-bold text-sm text-slate-900 truncate">
            KanvasBuku
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <SyncBadge status={syncStatus} onSync={() => void triggerSync()} />
          <button
            type="button"
            onClick={() => void exportBackupNow()}
            aria-label="Cadangkan (.xlsx)"
            title="Cadangkan (.xlsx)"
            className="flex items-center justify-center rounded-xl bg-teal-700 p-2 text-white hover:bg-teal-800 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl z-10 flex flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Tutup menu"
              className="absolute top-3 right-3 p-2 rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pt-14 lg:pt-0 pb-20 lg:pb-8 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Nav (4 primary destinations + menu) */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 z-30 grid grid-cols-5 items-center px-1">
        {(
          [
            { id: 'dashboard', label: 'Dasbor', icon: LayoutDashboard },
            { id: 'pengeluaran-cepat', label: 'Catat', icon: Zap },
            { id: 'master-produk', label: 'Produk', icon: ShoppingBag },
            { id: 'laporan', label: 'Laporan', icon: BarChart3 },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] text-[10px] font-medium transition-colors ${
                active ? 'text-teal-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center h-full min-h-[44px] text-[10px] font-medium text-slate-500"
        >
          <Menu className="w-5 h-5 mb-0.5" />
          <span>Menu</span>
        </button>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed top-16 lg:top-4 right-4 z-50 max-w-sm rounded-xl border bg-white px-4 py-3 shadow-lg flex items-start gap-2.5 border-slate-200">
          {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
          {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />}
          {toast.type === 'info' && <Info className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />}
          <span className="text-xs font-medium text-slate-800">{toast.message}</span>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};
