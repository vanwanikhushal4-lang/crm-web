import { useEffect, useId, useRef, useState } from 'react';
import { Download, FileSpreadsheet, X } from 'lucide-react';
import { loadUserActivityReport, reportDateKey } from './userActivityReport';

export default function UserActivityReportDialog({ user, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [mode, setMode] = useState('all');
  const today = reportDateKey(new Date());
  const [exportingFormat, setExportingFormat] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function download(event) {
    event.preventDefault();
    if (exportingFormat) return;
    const dialog = dialogRef.current;
    const form = event.currentTarget;
    const dates = new FormData(form);
    const format = event.nativeEvent.submitter?.value || 'pdf';
    const period = mode === 'all' ? {} : { from: dates.get('from'), to: dates.get('to') };
    if (mode === 'range' && (!period.from || !period.to || period.from > period.to)) {
      setError('Choose a start date on or before the end date.');
      return;
    }
    setExportingFormat(format);
    setError('');
    try {
      const report = await loadUserActivityReport(user, period);
      if (!dialog.open || !dialog.isConnected) return;
      if (format === 'xlsx') {
        const { downloadUserActivityExcel } = await import('./userActivityReportXlsx');
        downloadUserActivityExcel(report);
      } else {
        const { downloadUserActivityPdf } = await import('./userActivityReportPdf');
        await downloadUserActivityPdf(report);
      }
      onClose();
    } catch (failure) {
      console.error('User activity report export failed:', failure);
      setError(failure.cause ? failure.message : 'The report could not be generated. Try again.');
    } finally {
      setExportingFormat('');
    }
  }

  const dateClass = 'w-full min-w-0 rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus-visible:outline-2 focus-visible:outline-sky-400';
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#0c1220] p-5 text-slate-100 shadow-2xl backdrop:bg-slate-950/75 sm:p-6"
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-semibold">Download activity report</h2>
          <p className="mt-1 break-words text-sm text-slate-400">{user.name} · {user.role}</p>
        </div>
        <button type="button" aria-label="Close report dialog" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={download} className="space-y-4">
        <fieldset disabled={Boolean(exportingFormat)} className="space-y-3">
          <legend className="mb-2 text-sm font-medium text-slate-200">Reporting period</legend>
          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
            {[['all', 'All time'], ['range', 'Date range']].map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2.5 text-sm text-slate-200 transition has-[:checked]:border-sky-400/60 has-[:checked]:bg-sky-500/10">
                <input type="radio" name="report-period" value={value} checked={mode === value} onChange={() => setMode(value)} className="accent-sky-500" />
                {label}
              </label>
            ))}
          </div>

          {mode === 'range' && (
            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <label className="space-y-1.5 text-xs font-medium text-slate-300">
                <span>From date</span>
                <input type="date" name="from" required defaultValue={today.slice(0, 7) + '-01'} className={dateClass} />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-slate-300">
                <span>Through date</span>
                <input type="date" name="to" required defaultValue={today} className={dateClass} />
              </label>
            </div>
          )}
        </fieldset>

        {error && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-4">
          <button
            type="submit"
            name="format"
            value="pdf"
            disabled={Boolean(exportingFormat)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
          >
            <Download size={16} aria-hidden="true" />
            {exportingFormat === 'pdf' ? 'Preparing PDF…' : 'Download PDF'}
          </button>
          <button
            type="submit"
            name="format"
            value="xlsx"
            disabled={Boolean(exportingFormat)}
            className="inline-flex items-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/10 px-4 py-2.5 text-sm font-semibold text-sky-100 transition hover:bg-sky-500/20 disabled:opacity-60"
          >
            <FileSpreadsheet size={16} aria-hidden="true" />
            {exportingFormat === 'xlsx' ? 'Preparing Excel…' : 'Download Excel'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
