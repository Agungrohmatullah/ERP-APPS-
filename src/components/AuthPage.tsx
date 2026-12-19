import React from 'react';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth/useAuth';

export const AuthPage: React.FC = () => {
  const { login, isReady, isLoading, error } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-teal-700 text-white font-display font-bold flex items-center justify-center text-xl shrink-0">
            K
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">KanvasBuku</h1>
            <p className="text-xs text-slate-500">
              Pembukuan &amp; ERP Offline-First untuk UMKM
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          Masuk dengan akun Google untuk memisahkan data usaha Anda di perangkat
          ini dan menyinkronkannya langsung ke folder tersembunyi{' '}
          <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
            appDataFolder
          </span>{' '}
          di Google Drive milik Anda sendiri.
        </p>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={login}
          disabled={!isReady || isLoading}
          className="w-full h-11 inline-flex items-center justify-center gap-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="w-4 h-4 shrink-0"
          >
            <path
              fill="#FFFFFF"
              d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.04 3.06v2.54h3.3c1.93-1.78 3.04-4.4 3.04-7.53 0-.27-.02-.54-.06-.8h-.57z"
            />
            <path
              fill="#FFFFFF"
              fillOpacity="0.88"
              d="M12.17 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.54c-.91.61-2.08.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H3.03v2.62A10.17 10.17 0 0012.17 22z"
            />
            <path
              fill="#FFFFFF"
              fillOpacity="0.78"
              d="M6.43 13.75a6.12 6.12 0 010-3.5V7.63H3.03a10.17 10.17 0 000 8.74l3.4-2.62z"
            />
            <path
              fill="#FFFFFF"
              fillOpacity="0.92"
              d="M12.17 6.03c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.24 2.98 14.93 2 12.17 2A10.17 10.17 0 003.03 7.63l3.4 2.62c.81-2.42 3.07-4.22 5.74-4.22z"
            />
          </svg>
          <span>
            {isLoading
              ? 'Menghubungkan ke Google...'
              : !isReady
              ? 'Menyiapkan Login Google...'
              : 'Sign in with Google'}
          </span>
        </button>

        <div className="space-y-2.5 pt-3 border-t border-slate-100 text-xs text-slate-500">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              <strong>Privasi &amp; keamanan:</strong> KanvasBuku hanya meminta
              akses folder aplikasi tersembunyi (<span className="font-mono">drive.appdata</span>) dan tidak dapat
              melihat file Google Drive lain milik Anda. Token akses hanya
              disimpan di memori sementara dan hilang saat halaman dimuat ulang.
            </span>
          </div>
          <p className="text-[11px] text-slate-500 pl-6">
            Selama aplikasi belum diverifikasi Google (&lt;100 pengguna),
            muncul peringatan izin adalah hal normal. Klik{' '}
            <strong>Advanced → Proceed</strong> sekali untuk melanjutkan.
          </p>
        </div>
      </div>
    </div>
  );
};
