import { downloadWorkbookXlsx } from '../../utils/xlsxExport';
import { periodLabel, reportDateLabel } from './userActivityReport';

const join = (...parts) => parts.filter(part => part != null && String(part).trim()).join('\n');
const dateLabel = date => {
  if (!date) return '';
  const parsed = date instanceof Date ? date : new Date(date);
  return Number.isNaN(parsed.getTime()) ? String(date) : reportDateLabel(parsed);
};
const accountContact = ({ company, contact }) => join(company,
  String(company ?? '').trim().toLowerCase() === String(contact ?? '').trim().toLowerCase() ? '' : contact);
const cleanFilename = value => String(value ?? '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

export function downloadUserActivityExcel(report) {
  const { user, period, generatedAt, leads, meetings, calls, advances, milestones } = report;
  const sheets = [
    {
      name: 'Summary',
      rows: [
        ['Sales Activity Report', user.name],
        ['Role', user.role || ''],
        ['Email', user.email || ''],
        ['User ID', user.id],
        ['Reporting period', periodLabel(period)],
        ['Generated', dateLabel(generatedAt) + ' (IST)'],
        ['Leads', leads.length],
        ['Meetings', meetings.length],
        ['Calls logged', calls.length],
        ['MOM advances', advances.length],
        ['Lead and customer milestones', milestones.length],
      ]
    },
    {
      name: 'Leads',
      rows: [
        ['Created', 'Account / contact', 'Stage', 'Value', 'Product', 'Expected close', 'Notes'],
        ...leads.map(lead => [
          dateLabel(lead.date) || 'Undated',
          accountContact(lead),
          lead.stage,
          lead.value,
          lead.product,
          dateLabel(lead.close),
          lead.notes
        ])
      ]
    },
    {
      name: 'Meetings',
      rows: [
        ['Date', 'Status', 'Account / contact', 'Location', 'Start time', 'End time', 'Products', 'Budget', 'Next step', 'Follow-up', 'Notes'],
        ...meetings.map(meeting => [
          dateLabel(meeting.date) || 'Undated',
          meeting.status,
          accountContact(meeting),
          meeting.location,
          meeting.time,
          meeting.endTime,
          meeting.minutes.map(minutes => minutes.products).filter(Boolean).join('\n'),
          meeting.minutes.map(minutes => minutes.budget).filter(Boolean).join('\n'),
          meeting.minutes.map(minutes => minutes.nextStep).filter(Boolean).join('\n'),
          meeting.minutes.map(minutes => minutes.followUp).filter(Boolean).map(dateLabel).join('\n'),
          meeting.minutes.map(minutes => minutes.notes).filter(Boolean).join('\n')
        ])
      ]
    },
    {
      name: 'Calls',
      rows: [
        ['Date', 'Time', 'Account / contact', 'Type', 'Outcome', 'Duration (minutes)', 'Subject', 'Details'],
        ...calls.map(call => [
          dateLabel(call.date) || 'Undated',
          call.time,
          accountContact(call),
          call.type,
          call.outcome,
          call.duration,
          call.subject,
          call.details
        ])
      ]
    },
    {
      name: 'Recorded progression',
      rows: [
        ['Recorded', 'Account / contact', 'Previous record date', 'Earlier next step', 'Later next step'],
        ...advances.map(advance => [
          dateLabel(advance.date) || 'Undated',
          accountContact(advance),
          dateLabel(advance.previous.date),
          advance.previous.stage.label,
          advance.stage.label
        ])
      ]
    },
    {
      name: 'Milestones',
      rows: [
        ['Record date', 'Account / contact', 'Stage / next step', 'Record source'],
        ...milestones.map(milestone => [
          dateLabel(milestone.date) || 'Undated',
          accountContact(milestone),
          milestone.stage.label,
          milestone.source
        ])
      ]
    }
  ];
  const name = cleanFilename(user.name) || 'user-' + user.id;
  const suffix = period.from ? period.from + '-to-' + period.to : 'all-time';
  downloadWorkbookXlsx(name + '-activity-' + suffix, sheets);
}
