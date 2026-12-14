import { Loader2, RefreshCw, Search, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';

export interface RosterDisplayEntry {
  uniqId: string;
  bil?: string;
  fullName: string;
}

interface RosterListModalProps {
  open: boolean;
  entries: RosterDisplayEntry[];
  sheetName: string;
  isLiveFromSheet: boolean;
  isLoading: boolean;
  onRefresh: () => void;
  onClose: () => void;
}

export function RosterListModal({
  open,
  entries,
  sheetName,
  isLiveFromSheet,
  isLoading,
  onRefresh,
  onClose,
}: RosterListModalProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (item) =>
        item.fullName.toLowerCase().includes(q) ||
        item.uniqId.toLowerCase().includes(q) ||
        (item.bil || '').toLowerCase().includes(q)
    );
  }, [entries, searchQuery]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rosterListModalTitle"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full p-4 sm:p-6 border border-slate-200 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 border border-sky-200">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="rosterListModalTitle" className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Senarai Nama &amp; UNIQ ID ({sheetName || 'ROSTER NAMA'})
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 tabular-nums">
                {entries.length} nama direkodkan &bull;{' '}
                {isLiveFromSheet ? 'Disegerakkan dari helaian ROSTER NAMA' : 'Senarai rujukan tempatan'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup senarai nama"
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Refresh Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama penuh, bil, atau UNIQ ID (cth: PPP001)..."
              className="w-full text-xs sm:text-sm pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-sky-500 focus:outline-none min-h-[40px]"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 disabled:opacity-60 border border-sky-200 px-3.5 py-2 rounded-xl transition-colors min-h-[40px] shrink-0"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <RefreshCw className="w-4 h-4 shrink-0" />
            )}
            <span>{isLoading ? 'Memuat...' : 'Muat Semula'}</span>
          </button>
        </div>

        {/* Scrollable List Body */}
        <div className="flex-1 overflow-y-auto min-h-0 border border-slate-200 rounded-xl bg-slate-50/40">
          {isLoading && entries.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Loader2 className="w-7 h-7 text-sky-600 animate-spin mx-auto" />
              <p className="text-xs sm:text-sm font-medium text-slate-600">
                Sedang membaca senarai nama daripada helaian ROSTER NAMA...
              </p>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <Users className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">Tiada nama dijumpai</p>
              <p className="text-xs text-slate-500">
                {searchQuery.trim()
                  ? `Tiada rekod sepadan dengan "${searchQuery.trim()}".`
                  : 'Tiada rekod nama dibaca daripada helaian ROSTER NAMA.'}
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 z-10">
                <tr>
                  <th className="py-2.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 w-14 text-center">
                    Bil
                  </th>
                  <th className="py-2.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 w-28 sm:w-32">
                    UNIQ ID
                  </th>
                  <th className="py-2.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Nama Penuh
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredEntries.map((item, idx) => (
                  <tr key={`${item.uniqId || 'NOID'}-${item.fullName}-${idx}`} className="hover:bg-sky-50/50 transition-colors">
                    <td className="py-2.5 px-3 text-xs text-slate-500 text-center tabular-nums font-medium">
                      {item.bil || idx + 1}
                    </td>
                    <td className="py-2.5 px-3 text-xs font-mono-tabular font-bold text-sky-800 whitespace-nowrap">
                      {item.uniqId ? (
                        <span className="inline-block bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
                          {item.uniqId}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-normal">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs sm:text-sm font-medium text-slate-800 break-words">
                      {item.fullName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 shrink-0">
          <span className="text-[11px] text-slate-500 tabular-nums">
            Memaparkan {filteredEntries.length} daripada {entries.length} nama
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] bg-slate-900 hover:bg-slate-800 text-white font-semibold py-2 px-5 rounded-xl text-xs sm:text-sm transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
