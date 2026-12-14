import {
  AlertTriangle,
  ArrowRightLeft,
  BellRing,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';

export interface SheetRowDigest {
  rowNumber: number;
  key: string;
  label: string;
  hash: string;
}

export interface SheetMonitorSideInfo {
  configured: boolean;
  accessible: boolean;
  spreadsheetId: string;
  spreadsheetName: string;
  sheetName: string;
  sheetUrl: string;
  rowCount: number;
  colCount?: number;
  tabCount?: number;
  dataHash?: string;
  contentHashNoTs?: string;
  rowDigests?: SheetRowDigest[];
  errorMessage?: string;
}

export interface SheetMonitorDataUpdateEvent {
  id: string;
  timestamp: string;
  sheetName: string;
  rangeA1: string;
  summary: string;
  source: string;
}

export interface SheetMonitorSnapshot {
  status: string;
  checkedAt: string;
  signature: string;
  tempohTugasan: string;
  syncDiff: boolean;
  syncDiffType?: 'none' | 'rows' | 'content' | 'both';
  primary: SheetMonitorSideInfo;
  secondary: SheetMonitorSideInfo;
  staffDirectory?: {
    sheetName: string;
    rowCount: number;
    dataHash: string;
  };
  mirrorSheetName?: string;
  mirrorRowCount?: number;
  mirrorDataHash?: string;
  lastDataUpdate?: SheetMonitorDataUpdateEvent | null;
}

export interface AdminSheetChangeAlert {
  id: string;
  detectedAt: string;
  title: string;
  changes: string[];
  severity: 'info' | 'warning' | 'success';
  snapshot: SheetMonitorSnapshot;
}

interface AdminSheetChangePopupModalProps {
  alert: AdminSheetChangeAlert | null;
  isSyncingDual: boolean;
  onSyncDualNow: () => void;
  onDismiss: () => void;
}

export function AdminSheetChangePopupModal({
  alert,
  isSyncingDual,
  onSyncDualNow,
  onDismiss,
}: AdminSheetChangePopupModalProps) {
  if (!alert) return null;

  const { primary, secondary, syncDiff, syncDiffType, lastDataUpdate, staffDirectory } = alert.snapshot;
  const isWarning = alert.severity === 'warning' || syncDiff || (secondary.configured && !secondary.accessible);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adminSheetPopupTitle"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 border border-slate-200 shadow-2xl space-y-4 my-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isWarning ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'
              }`}
            >
              {isWarning ? <AlertTriangle className="w-5 h-5" /> : <BellRing className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>Akses Admin Sahaja</span>
                </span>
                <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                  Pemantauan Data Langsung
                </span>
              </div>
              <h3 id="adminSheetPopupTitle" className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {alert.title}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Dikesan pada: {alert.detectedAt}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup popup perubahan sheet"
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Maklumat Kemaskini Data Terkini dari Google Sheet (jika ada) */}
        {lastDataUpdate && lastDataUpdate.summary && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-indigo-900">
                Aktiviti Data Terkini ({lastDataUpdate.source || 'Google Sheet'})
              </span>
              {lastDataUpdate.rangeA1 && (
                <span className="text-[10px] font-mono font-bold bg-white border border-indigo-200 text-indigo-800 px-1.5 py-0.5 rounded">
                  {lastDataUpdate.sheetName ? `${lastDataUpdate.sheetName}!` : ''}
                  {lastDataUpdate.rangeA1}
                </span>
              )}
            </div>
            <p className="text-[11px] leading-relaxed">{lastDataUpdate.summary}</p>
          </div>
        )}

        {/* Senarai Perubahan Data & Helaian Dikesan */}
        <div
          className={`rounded-xl border p-3.5 space-y-2 text-xs ${
            isWarning ? 'bg-amber-50/70 border-amber-200 text-amber-950' : 'bg-sky-50/70 border-sky-200 text-sky-950'
          }`}
        >
          <p className="font-bold">Butiran Kemaskini Data &amp; Helaian (Google Sheets):</p>
          <ul className="list-disc pl-4 space-y-1 leading-relaxed">
            {alert.changes.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        {/* Ringkasan Status Sheet 1 & Sheet 2 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                Sheet 1 (Utama)
              </span>
              <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                {primary.rowCount} rekod
              </span>
            </div>
            <p className="text-[11px] text-slate-600 truncate" title={primary.sheetName || '-'}>
              Tab: <span className="font-semibold text-slate-800">{primary.sheetName || '-'}</span>
            </p>
            {primary.dataHash && (
              <p className="text-[10px] font-mono text-slate-500 truncate">
                Cap Data: {primary.dataHash.slice(0, 8)}
                {typeof primary.colCount === 'number' ? ` · ${primary.colCount} lajur` : ''}
              </p>
            )}
            {primary.sheetUrl && (
              <a
                href={primary.sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-800 underline"
              >
                <span>Buka Sheet 1</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Sheet 2 (Salinan)
              </span>
              {secondary.configured ? (
                secondary.accessible ? (
                  <span
                    className={`text-[11px] font-bold tabular-nums ${
                      syncDiff ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {secondary.rowCount} rekod
                    {syncDiffType === 'content' ? ' (Isi Berbeza)' : ''}
                  </span>
                ) : (
                  <span className="text-[11px] font-bold text-red-600">Tiada Akses</span>
                )
              ) : (
                <span className="text-[11px] text-slate-400">Belum Ditetap</span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 truncate" title={secondary.sheetName || '-'}>
              Tab:{' '}
              <span className="font-semibold text-slate-800">
                {secondary.configured ? secondary.sheetName || '-' : 'Tidak diaktifkan'}
              </span>
            </p>
            {secondary.configured && secondary.accessible && secondary.dataHash && (
              <p className="text-[10px] font-mono text-slate-500 truncate">
                Cap Data: {secondary.dataHash.slice(0, 8)}
                {syncDiff ? ' (Tidak Sepadan)' : ' (Sepadan ✓)'}
              </p>
            )}
            {secondary.configured && !secondary.accessible && secondary.errorMessage && (
              <p className="text-[11px] text-red-600 leading-snug">{secondary.errorMessage}</p>
            )}
            {secondary.configured && secondary.sheetUrl && (
              <a
                href={secondary.sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 underline"
              >
                <span>Buka Sheet 2</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
          </div>
        </div>

        {staffDirectory && staffDirectory.sheetName && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              Direktori <strong className="text-slate-800">{staffDirectory.sheetName}</strong>: {staffDirectory.rowCount} staf
            </span>
            {staffDirectory.dataHash && (
              <span className="font-mono text-[10px] text-slate-500">
                Hash: {staffDirectory.dataHash.slice(0, 8)}
              </span>
            )}
          </div>
        )}

        {/* Tindakan Pantas Admin */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          {secondary.configured && (
            <button
              type="button"
              disabled={isSyncingDual}
              onClick={onSyncDualNow}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold py-2.5 px-4 rounded-xl text-xs sm:text-sm shadow-sm transition-colors"
            >
              {isSyncingDual ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <ArrowRightLeft className="w-4 h-4 shrink-0" />
              )}
              <span>{isSyncingDual ? 'Menyegerakkan...' : 'Segerakkan Sheet 1 → Sheet 2'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold py-2.5 px-4 rounded-xl text-xs sm:text-sm transition-colors"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Sahkan &amp; Tutup</span>
          </button>
        </div>
      </div>
    </div>
  );
}
