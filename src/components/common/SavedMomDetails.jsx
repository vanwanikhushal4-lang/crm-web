import { activityDate, getSavedMomFields } from './meetingActivity';

export default function SavedMomDetails({ entries, productNames }) {
  return entries.map(({ key, mom, date }) => {
    const { notes, products, budget, timeline, leadType, nextStep, followUp, blockers } = getSavedMomFields(mom, productNames);
    const followUpDay = activityDate(followUp);
    const fields = [
      ['Next step', nextStep],
      ['Follow-up', followUpDay?.toLocaleDateString(undefined, { dateStyle: 'medium' })],
      ['Products pitched', products],
      ['Lead type', leadType],
      ['Budget', budget],
      ['Timeline', timeline],
      ['Blockers', blockers],
    ].filter(([, value]) => value != null && value !== '');

    return (
      <div key={key} className="space-y-3 border-t border-slate-700/70 px-4 py-4 text-sm">
        {entries.length > 1 && (
          <div className="text-xs font-semibold text-slate-300">
            MOM {mom.id ? `#${mom.id}` : ''} {date && `· ${date.toLocaleDateString(undefined, { dateStyle: 'medium' })}`}
          </div>
        )}
        {notes && (
          <div>
            <h4 className="text-xs font-semibold text-slate-400">Discussion notes</h4>
            <p className="mt-1 whitespace-pre-wrap break-words text-slate-100">{notes}</p>
          </div>
        )}
        {fields.length > 0 && (
          <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
            {fields.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs font-semibold text-slate-400">{label}</dt>
                <dd className="mt-0.5 break-words text-slate-100">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {!notes && !fields.length && <p className="text-slate-400">No discussion details were saved.</p>}
      </div>
    );
  });
}
