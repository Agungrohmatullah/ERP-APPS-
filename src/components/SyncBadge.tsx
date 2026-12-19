import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import type { SyncStatus } from '../storage/syncEngine';

interface SyncBadgeProps {
  status: SyncStatus;
  onSync?: () => void;
}

const STATUS_CONFIG: Record<
  SyncStatus,
  {
    label: string;
    className: string;
    title: string;
    Icon: React.FC<{ className?: string }>;
    spin?: boolean;
  }
> = {
  idle: {
    label: 'Siap',
    className: 'border-slate-200 bg-slate-50 text-slate-600',
    title: 'Sinkronisasi Drive siap berjalan saat online',
    Icon: Cloud,
  },
  syncing: {
    label: 'Menyinkronkan',
    className: 'border-teal-200 bg-teal-50 text-teal-800',
    title: 'Sedang menyinkronkan data dengan Google Drive',
    Icon: RefreshCw,
    spin: true,
  },
  synced: {
    label: 'Tersinkron',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    title: 'Data tersinkron dengan Google Drive appDataFolder',
    Icon: CheckCircle2,
  },
  offline: {
    label: 'Offline',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
    title: 'Tidak ada koneksi internet — perubahan tersimpan lokal di browser',
    Icon: WifiOff,
  },
  error: {
    label: 'Gagal Sync',
    className: 'border-red-200 bg-red-50 text-red-700',
    title: 'Sinkronisasi gagal — klik untuk mencoba ulang',
    Icon: AlertTriangle,
  },
};

export const SyncBadge: React.FC<SyncBadgeProps> = ({ status, onSync }) => {
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.Icon;
  const clickable = Boolean(onSync && status !== 'syncing' && status !== 'offline');

  if (clickable) {
    return (
      <button
        type="button"
        onClick={onSync}
        title={cfg.title}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-85 cursor-pointer ${cfg.className}`}
      >
        <Icon className={`w-3.5 h-3.5 ${cfg.spin ? 'animate-spin' : ''}`} />
        <span>{cfg.label}</span>
      </button>
    );
  }

  return (
    <span
      title={cfg.title}
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${cfg.className}`}
    >
      <Icon className={`w-3.5 h-3.5 ${cfg.spin ? 'animate-spin' : ''}`} />
      <span>{cfg.label}</span>
    </span>
  );
};
