export function activityDate(value) {
  if (!value) return null;
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(value + 'T00:00:00')
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateKey(date) {
  return date && [date.getFullYear(), date.getMonth(), date.getDate()].join('-');
}

const ids = values => values.filter(id => id != null && id !== '').map(String);
const plannedIds = record => ids([
  record.meetingId,
  record.meeting_id,
  record.plannedMeetingId,
  record.planned_meeting_id,
  record.plannedMeetingsId,
  record.planned_meetings_id,
  record.meeting?.id,
  record.plannedMeeting?.id,
  record.planned_meeting?.id,
  record.plannedMeetings?.id,
]);
const logIds = record => ids([record.meetingLogId, record.meeting_log_id, record.logId]);
export const savedMomId = record => String(record.momId || record.mom_id || '').trim();

function accountId(record) {
  return String(record.customerId || record.customer_id || record.accountId || record.account_id || record.customer?.id || '');
}

function companyName(record) {
  return record.companyName || record.company_name || record.customerName || record.name || '';
}

const normalizeName = value => String(value).trim().toLowerCase();

export function buildMeetingActivities(meetings, moms, customers) {
  const customersById = new Map(customers.filter(Boolean).map(customer =>
    [String(customer.id || customer.customerId || ''), customer]
  ));
  const logs = meetings.filter(Boolean).map((meeting, index) => ({
    key: 'meeting-' + (meeting.meetingLogId ?? meeting.logId ?? meeting.id ?? index),
    date: activityDate(meeting.startTime || meeting.start_time || meeting.meetingDate || meeting.meeting_date ||
      meeting.scheduledDate || meeting.scheduled_date || meeting.createdAt || meeting.createdDate || meeting.date),
    meeting,
    moms: [],
    savedMomId: savedMomId(meeting),
    logIds: [...logIds(meeting), ...ids([meeting.id])],
    plannedIds: plannedIds(meeting),
  }));

  const unmatched = [];
  moms.filter(Boolean).forEach((mom, index) => {
    const linkedLogIds = logIds(mom);
    const linkedPlannedIds = plannedIds(mom);
    const linkedIds = Array.isArray(mom.meetingIds) ? ids(mom.meetingIds) : [];
    const date = activityDate(mom.meetingDate || mom.meeting_date || mom.startTime || mom.start_time ||
      mom.createdAt || mom.createdDate || mom.created_at || mom.date);
    const id = accountId(mom);
    const customer = id ? customersById.get(id) : null;
    const name = companyName(customer || {}) || companyName(mom);
    const momId = String(mom.id || savedMomId(mom) || '');
    const result = { key: 'mom-' + (momId || index), date, mom, name };
    let candidates = momId ? logs.filter(log => log.savedMomId === momId) : [];
    if (!candidates.length) {
      candidates = logs.filter(log => linkedLogIds.some(id => log.logIds.includes(id)));
    }
    if (!candidates.length) {
      candidates = logs.filter(log => linkedPlannedIds.some(id => log.plannedIds.includes(id)));
    }
    if (!candidates.length) {
      candidates = logs.filter(log => linkedIds.some(id => log.logIds.includes(id) || log.plannedIds.includes(id)));
    }
    if (!candidates.length && !linkedLogIds.length && !linkedPlannedIds.length && !linkedIds.length) {
      candidates = logs.filter(log => {
        if (log.savedMomId || !date || dateKey(log.date) !== dateKey(date)) return false;
        const logAccountId = accountId(log.meeting);
        if (id && logAccountId) return id === logAccountId;
        return name && normalizeName(name) === normalizeName(companyName(log.meeting));
      });
    }

    const [link] = candidates;
    if (candidates.length === 1 && (link.date || date)) {
      link.moms.push(result);
      link.date ??= date;
    } else {
      unmatched.push({ key: result.key, date, meeting: null, moms: [result] });
    }
  });

  return [...logs, ...unmatched].map(activity => ({
    ...activity,
    isMomCompleted: Boolean(activity.savedMomId || activity.moms.length),
    company: (activity.meeting && companyName(activity.meeting)) || activity.moms[0]?.name || 'Client meeting',
    contact: activity.meeting?.contactPersonName || activity.meeting?.contactPerson ||
      [activity.meeting?.firstName, activity.meeting?.lastName].filter(Boolean).join(' ') ||
      activity.moms[0]?.mom.contact_person_name ||
      activity.moms[0]?.mom.contactPersonName || activity.moms[0]?.mom.contactPerson || '',
  })).sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));
}

const productKey = product => String(product?.id ?? product?.productId ?? product?.product_id ?? product?.productSuitId ?? '').trim();
const productName = product => [product?.name, product?.label, product?.productName, product?.product_name]
  .find(name => typeof name === 'string' && name.trim())?.trim();

export function buildProductNameLookup(response) {
  const products = [response, response?.data, response?.data?.data, response?.data?.content, response?.content]
    .find(Array.isArray) ?? [];
  const names = new Map();
  for (const product of products) {
    const key = productKey(product);
    const name = productName(product);
    if (key && name) names.set(key, name);
  }
  return names;
}

function pitchedProductItems(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [value];
  const text = value.trim();
  if (text.startsWith('[') && text.endsWith(']')) {
    try {
      const list = JSON.parse(text);
      if (Array.isArray(list)) return list;
    } catch {
      // Older records can contain plain comma-separated values.
    }
  }
  return text.split(',');
}

function formatPitchedProducts(value, productNames) {
  return pitchedProductItems(value).map(product => {
    if (product == null) return '';
    if (typeof product === 'object') {
      const key = productKey(product);
      return productNames?.get(key) || productName(product) || (key ? `Product #${key}` : '');
    }
    const text = String(product).trim();
    return productNames?.get(text) || (/^\d+$/.test(text) ? `Product #${text}` : text);
  }).filter(Boolean).join(', ');
}

export function getSavedMomFields(mom, productNames) {
  const pitch = mom.pitch_details || {};
  const outcome = mom.outcome || {};
  const history = mom.competition_and_history || {};
  const products = pitch.products_pitched || mom.products_pitched || mom.productsPitched || mom.product_pitch;
  return {
    notes: outcome.notes || mom.notes || mom.momDescription || mom.momDetails || mom.minutesOfMeeting,
    products: formatPitchedProducts(products, productNames),
    budget: pitch.budget ?? mom.budget,
    timeline: pitch.timeline || mom.timeline,
    leadType: pitch.lead_type || mom.lead_type || mom.leadType,
    nextStep: outcome.next_step || mom.next_step || mom.nextStep,
    followUp: outcome.follow_up_date || mom.follow_up_date || mom.followUpDate,
    blockers: history.current_blockers || mom.current_blockers || mom.currentBlockers,
  };
}
