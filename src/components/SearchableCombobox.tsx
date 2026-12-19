import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';

export interface ComboboxOption {
  id: string;
  label: string;
  sublabel?: string;
  badge?: string;
  keywords?: string[];
}

interface SearchableComboboxProps {
  label?: string;
  placeholder?: string;
  options: ComboboxOption[];
  value: string;
  onChange: (id: string) => void;
  onQueryChange?: (q: string) => void;
  onQuickAdd?: (query: string) => void;
  quickAddLabel?: string;
  allowEmpty?: boolean;
  emptyLabel?: string;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

export const SearchableCombobox: React.FC<SearchableComboboxProps> = ({
  label,
  placeholder = 'Ketik untuk mencari...',
  options,
  value,
  onChange,
  onQueryChange,
  onQuickAdd,
  quickAddLabel = 'Tambah baru',
  allowEmpty = false,
  emptyLabel = 'Semua',
  error,
  disabled = false,
  autoFocus = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.id === value),
    [options, value]
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const haystack = [
        opt.label,
        opt.sublabel || '',
        opt.badge || '',
        ...(opt.keywords || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [filtered.length, open]);

  const handleSelect = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[highlightIdx];
      if (target) handleSelect(target.id);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const renderHighlighted = (text: string) => {
    const q = query.trim();
    if (!q) return text;
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return text;
    return (
      <>
        {text.slice(0, idx)}
        <mark className="bg-teal-100 text-teal-900 rounded px-0.5">{text.slice(idx, idx + q.length)}</mark>
        {text.slice(idx + q.length)}
      </>
    );
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          {label}
        </label>
      )}
      <div
        className={`flex items-center gap-2 min-h-[44px] w-full rounded-xl border bg-white px-3 transition-colors ${
          error
            ? 'border-red-500 ring-1 ring-red-200'
            : open
            ? 'border-teal-600 ring-2 ring-teal-600/15'
            : 'border-slate-200 hover:border-slate-300'
        } ${disabled ? 'opacity-60 pointer-events-none bg-slate-50' : ''}`}
      >
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          autoFocus={autoFocus}
          disabled={disabled}
          value={open ? query : selectedOption ? selectedOption.label : query}
          placeholder={selectedOption ? selectedOption.label : placeholder}
          onFocus={() => {
            setOpen(true);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setOpen(true);
            onQueryChange?.(val);
          }}
          onKeyDown={handleKeyDown}
          className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
        />
        {(value || query) && (
          <button
            type="button"
            aria-label="Hapus pilihan"
            onClick={() => {
              setQuery('');
              if (allowEmpty) onChange('');
              onQueryChange?.('');
              inputRef.current?.focus();
            }}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          aria-label="Buka daftar"
          onClick={() => setOpen((o) => !o)}
          className="p-1 text-slate-400 hover:text-slate-700"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {error && <p className="mt-1 text-xs text-red-600 font-medium">{error}</p>}

      {open && (
        <div className="absolute z-50 mt-1.5 w-full rounded-xl border border-slate-200 bg-white shadow-xl max-h-72 overflow-y-auto py-1">
          {allowEmpty && (
            <button
              type="button"
              onClick={() => handleSelect('')}
              className={`w-full text-left px-3 py-2.5 text-sm flex items-center justify-between hover:bg-slate-50 ${
                value === '' ? 'bg-teal-50/70 text-teal-800 font-medium' : 'text-slate-700'
              }`}
            >
              <span>{emptyLabel}</span>
              {value === '' && <Check className="w-4 h-4 text-teal-700" />}
            </button>
          )}

          {filtered.length === 0 ? (
            <div className="px-3 py-3 text-xs text-slate-500">
              Tidak ada hasil cocok untuk "{query}".
            </div>
          ) : (
            filtered.map((opt, idx) => {
              const isSelected = opt.id === value;
              const isHighlighted = idx === highlightIdx;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => handleSelect(opt.id)}
                  className={`w-full text-left px-3 py-2.5 flex items-start justify-between gap-2 transition-colors ${
                    isHighlighted
                      ? 'bg-teal-50/80'
                      : isSelected
                      ? 'bg-slate-50'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {renderHighlighted(opt.label)}
                    </div>
                    {opt.sublabel && (
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        {renderHighlighted(opt.sublabel)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {opt.badge && (
                      <span className="text-[11px] font-mono-num text-slate-500">
                        {opt.badge}
                      </span>
                    )}
                    {isSelected && <Check className="w-4 h-4 text-teal-700" />}
                  </div>
                </button>
              );
            })
          )}

          {onQuickAdd && query.trim().length > 0 && (
            <div className="border-t border-slate-100 mt-1 pt-1 px-2 pb-1">
              <button
                type="button"
                onClick={() => {
                  onQuickAdd(query.trim());
                  setOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {quickAddLabel}: "{query.trim()}"
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
