import React, { useMemo } from 'react';
import { Banknote, Building2, Smartphone, AlertTriangle } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { Rekening } from '../types/domain';
import { formatRupiah } from '../utils/format';

interface AccountSelectorProps {
  label?: string;
  value: string;
  onChange: (rekeningId: string) => void;
  nominalKeluar?: number;
  error?: string;
}

export const AccountSelector: React.FC<AccountSelectorProps> = ({
  label = 'Sumber Rekening',
  value,
  onChange,
  nominalKeluar = 0,
  error,
}) => {
  const { snapshot, ledger } = useApp();

  const sortedRekening = useMemo(() => {
    return snapshot.rekening.slice().sort((a, b) => {
      const freqDiff = (b.frekuensiPakai || 0) - (a.frekuensiPakai || 0);
      if (freqDiff !== 0) return freqDiff;
      return a.urutan - b.urutan;
    });
  }, [snapshot.rekening]);

  const iconFor = (tipe: Rekening['tipe']) => {
    if (tipe === 'BANK') return <Building2 className="w-4 h-4" />;
    if (tipe === 'EWALLET') return <Smartphone className="w-4 h-4" />;
    return <Banknote className="w-4 h-4" />;
  };

  return (
    <div className="w-full">
      {label && (
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-medium text-slate-700">{label}</label>
          <span className="text-xs text-slate-500">Pilih langsung kartu rekening</span>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {sortedRekening.map((rek) => {
          const saldo = ledger.rekeningBalances[rek.id] ?? 0;
          const active = rek.id === value;
          const kurang = nominalKeluar > 0 && nominalKeluar > saldo;
          return (
            <button
              key={rek.id}
              type="button"
              onClick={() => onChange(rek.id)}
              className={`min-h-[60px] text-left rounded-xl border p-3 transition-all flex items-start justify-between gap-2 ${
                active
                  ? kurang
                    ? 'border-red-500 bg-red-50/70 ring-2 ring-red-200'
                    : 'border-teal-700 bg-teal-50/60 ring-2 ring-teal-700/15'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-slate-800 font-semibold text-sm">
                  <span className={active ? 'text-teal-700' : 'text-slate-500'}>
                    {iconFor(rek.tipe)}
                  </span>
                  <span className="truncate">{rek.nama}</span>
                </div>
                <div className="mt-1 text-xs font-mono-num text-slate-600">
                  Saldo: <span className={saldo < 0 ? 'text-red-600 font-semibold' : 'font-semibold text-slate-900'}>{formatRupiah(saldo)}</span>
                </div>
                {active && kurang && (
                  <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-red-700">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>Saldo kurang</span>
                  </div>
                )}
              </div>
              <div
                className={`w-4 h-4 rounded-full border mt-0.5 shrink-0 flex items-center justify-center ${
                  active ? 'border-teal-700 bg-teal-700' : 'border-slate-300'
                }`}
              >
                {active && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
              </div>
            </button>
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-xs text-red-600 font-medium">{error}</p>}
    </div>
  );
};
